/**
 * Whether a lamp's light reaches anything the 3D renderer reads it at (docs/jumping-3d-perf-laptop.md, the lamp pass).
 *
 * A lamp's cone runs until terrain stops it, so a lamp across the level can face the view and still send it no light:
 * rock between them shadows every ray. Such a lamp costs a full mask pass and a turn of every lit pixel's loop, and
 * adds nothing to any surface that reads its mask. (Matter in the air, dust and spray, reads no mask: it takes the
 * lamp's cone whatever stands between, so such a lamp stays in the lamp uniforms for it, unmasked: gl3d.ts
 * Frame3DPlan.unmasked.) This decides it exactly, from the same exit edges the lamp's mask is drawn from
 * (lightingGpuShadows.ts): a region is dark for a lamp when every ray from the lamp into it crosses one of those edges
 * before the region begins. The region is everything the lamp's mask is read at with its cone above zero, grown by
 * what the mask's rasterization and filtering can carry (readRegion), so a lamp that lights even one sample is kept.
 */

/** x, y pairs round a convex polygon. */
export type Polygon = number[]

/** The lamp mask's placement (frame3d.ts): its world rectangle, its size in texels, and texels per world unit. */
export interface MaskPlacement { x: number; y: number; w: number; h: number; width: number; height: number; zoom: number }

/**
 * Whether a lamp sends no light into the view: every place its mask can be read at with its cone above zero is
 * beyond `blockers` (the opaque exit edges its field's shadows were drawn from). Each margin is what the shaders
 * (gl3d.ts) can carry a read past what is seen:
 * - a read sits up to 0.75 off its surface (maskAt), and a ball's light is read at its centre and at points inside it
 *   (so up to twice `ball`, the largest ball's radius, off what is seen);
 * - a ball takes a lamp up to its radius outside the wedge (strongestLamp), and the glow half a device pixel outside
 *   it (the air program, `edgePixel` world units);
 * - a surface can be seen, and read, beyond the mask (a ball, or a solid nearer than the cut or deeper than the wall):
 *   the sampler takes the mask's edge texel there, wherever that is from the wedge;
 * - a texel's value is read up to 1.25 texels away (a loose thing's neighbours), filtered over one more, holds what
 *   its samples cover, and is placed at most one texel off (the mask's texels are its rectangle stretched to whole
 *   texels): five texels in all.
 */
export function lampDark(light: { x: number; y: number; direction: number; spread: number }, blockers: ArrayLike<number>,
  mask: MaskPlacement, seen: readonly [number, number, number, number], ball: number, edgePixel: number) {
  const region = lampReads(light, mask, seen, ball, edgePixel)
  return !!blockers.length && regionDark(light.x, light.y, region, blockers)
}

/**
 * Every place a lamp's mask is sampled at with its cone above zero, as lampDark grows it: a convex polygon over the
 * mask and its margin, empty when the cone meets nothing seen. `seen` (x0, y0, x1, y1) bounds where a surface lit by
 * lamps can be seen: the room (no lamp lights outside it), as far as the view shows it at any depth drawn. Reads
 * beyond the mask count at the edge texel the sampler clamps them to.
 */
export function lampReads(light: { x: number; y: number; direction: number; spread: number }, mask: MaskPlacement,
  seen: readonly [number, number, number, number], ball: number, edgePixel: number): Polygon {
  const grow = 5 / mask.zoom, off = 2 * ball + .75
  const angle = light.direction * Math.PI / 180, half = light.spread * Math.PI / 360
  const widen = Math.max(ball, edgePixel) + .75 + off
  if (seen[0] > seen[2] || seen[1] > seen[3]) return []
  const reads = readRegion(light.x, light.y, Math.cos(angle), Math.sin(angle), half, widen,
    { x0: seen[0] - off, y0: seen[1] - off, x1: seen[2] + off, y1: seen[3] + off })
  if (reads.length < 6) return []
  // Where the sampler takes them: clamped to the mask's texels. Clamping is affine within each of the nine cells the
  // mask's edges cut the plane into, so the hull of the clamped corners of the reads' pieces holds them all.
  const x0 = mask.x, y0 = mask.y, x1 = mask.x + Math.max(mask.w, mask.width / mask.zoom), y1 = mask.y + Math.max(mask.h, mask.height / mask.zoom)
  const points: number[] = [...reads]
  const n = reads.length / 2
  for (let i = 0; i < n; i++) {
    const ax = reads[i * 2], ay = reads[i * 2 + 1], j = (i + 1) % n, bx = reads[j * 2], by = reads[j * 2 + 1]
    for (const x of [x0, x1]) if ((ax - x) * (bx - x) < 0) points.push(x, ay + (by - ay) * (x - ax) / (bx - ax))
    for (const y of [y0, y1]) if ((ay - y) * (by - y) < 0) points.push(ax + (bx - ax) * (y - ay) / (by - ay), y)
  }
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) if (contains(reads, x, y)) points.push(x, y)
  // Each clamped, then grown by the texels' reach on every side.
  const grown: number[] = []
  for (let i = 0; i < points.length; i += 2) {
    const x = Math.min(x1, Math.max(x0, points[i])), y = Math.min(y1, Math.max(y0, points[i + 1]))
    grown.push(x - grow, y - grow, x + grow, y - grow, x + grow, y + grow, x - grow, y + grow)
  }
  return hull(grown)
}

/** Whether the convex `poly` holds (x, y), on its edge included. */
function contains(poly: Polygon, x: number, y: number) {
  const n = poly.length / 2
  let sign = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, c = cross(poly[j * 2] - poly[i * 2], poly[j * 2 + 1] - poly[i * 2 + 1], x - poly[i * 2], y - poly[i * 2 + 1])
    if (c !== 0) { if (sign && Math.sign(c) !== sign) return false; sign = Math.sign(c) }
  }
  return true
}

/** The convex hull of x, y pairs, counterclockwise (Andrew's monotone chain). */
function hull(xy: number[]): Polygon {
  const order = Array.from({ length: xy.length / 2 }, (_, i) => i).sort((a, b) => xy[a * 2] - xy[b * 2] || xy[a * 2 + 1] - xy[b * 2 + 1])
  const chain = (indices: number[]) => {
    const out: number[] = []
    for (const i of indices) {
      while (out.length >= 2) {
        const a = out[out.length - 2], b = out[out.length - 1]
        if (cross(xy[b * 2] - xy[a * 2], xy[b * 2 + 1] - xy[a * 2 + 1], xy[i * 2] - xy[a * 2], xy[i * 2 + 1] - xy[a * 2 + 1]) > 0) break
        out.pop()
      }
      out.push(i)
    }
    out.pop()
    return out
  }
  return [...chain(order), ...chain([...order].reverse())].flatMap(i => [xy[i * 2], xy[i * 2 + 1]])
}

/**
 * Where a lamp's mask can be read with its cone above zero: its wedge with each edge pushed out by `widen`, inside
 * `box` ({x0, y0, x1, y1}). A wedge as wide as a half turn or wider is not convex, so the box alone stands for it.
 * Empty when they do not meet.
 */
export function readRegion(lx: number, ly: number, aimX: number, aimY: number, halfAngle: number, widen: number,
  box: { x0: number; y0: number; x1: number; y1: number }): Polygon {
  let poly: Polygon = [box.x0, box.y0, box.x1, box.y0, box.x1, box.y1, box.x0, box.y1]
  if (halfAngle >= Math.PI / 2) return poly
  const s = Math.sin(halfAngle), c = Math.cos(halfAngle)
  // The shader's interior: t sin(half) - |r| cos(half), for t along the aim and r across it, is the distance inside
  // the nearer edge. Each side's edge is one half-plane: t s - side r c >= -widen.
  for (const side of [1, -1]) {
    const nx = aimX * s - side * -aimY * c, ny = aimY * s - side * aimX * c
    poly = clipHalfPlane(poly, nx, ny, -(nx * lx + ny * ly) + widen)
    if (poly.length < 6) return []
  }
  return poly
}

/** The part of `poly` where nx x + ny y + k >= 0. */
function clipHalfPlane(poly: Polygon, nx: number, ny: number, k: number): Polygon {
  const out: Polygon = [], n = poly.length / 2
  for (let i = 0; i < n; i++) {
    const ax = poly[i * 2], ay = poly[i * 2 + 1], j = (i + 1) % n, bx = poly[j * 2], by = poly[j * 2 + 1]
    const da = nx * ax + ny * ay + k, db = nx * bx + ny * by + k
    if (da >= 0) out.push(ax, ay)
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push(ax + (bx - ax) * t, ay + (by - ay) * t) }
  }
  return out
}

const wrap = (a: number) => a > Math.PI ? a - 2 * Math.PI : a <= -Math.PI ? a + 2 * Math.PI : a
const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx
/** How far along the ray from (lx, ly) at angle `a` the line through (ax, ay) and (bx, by) lies. */
function along(lx: number, ly: number, a: number, ax: number, ay: number, bx: number, by: number) {
  const ux = Math.cos(a), uy = Math.sin(a), sx = bx - ax, sy = by - ay
  return cross(ax - lx, ay - ly, sx, sy) / cross(ux, uy, sx, sy)
}

/**
 * Whether every ray from the lamp at (lx, ly) into the convex `region` crosses one of `blockers` (segments, four
 * numbers each: ax, ay, bx, by) strictly before it reaches the region. A region holding the lamp is never dark.
 * Conservative: when it cannot be sure, the region is lit.
 */
export function regionDark(lx: number, ly: number, region: Polygon, blockers: ArrayLike<number>): boolean {
  const n = region.length / 2
  if (n < 3) return true
  // Which way the polygon winds, then whether the lamp is inside or on it.
  let area = 0
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += cross(region[i * 2], region[i * 2 + 1], region[j * 2], region[j * 2 + 1]) }
  if (area === 0) return true
  const wind = Math.sign(area)
  let inside = true
  let cx = 0, cy = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = region[i * 2], ay = region[i * 2 + 1]
    cx += ax; cy += ay
    if (wind * cross(region[j * 2] - ax, region[j * 2 + 1] - ay, lx - ax, ly - ay) < 0) inside = false
  }
  if (inside) return false
  // Angles are taken from the direction to the region's centre, so the region's span (under a half turn, the lamp
  // being outside it) never wraps.
  const ref = Math.atan2(cy / n - ly, cx / n - lx)
  const angle = (x: number, y: number) => wrap(Math.atan2(y - ly, x - lx) - ref)
  // The near side: the edges the lamp faces, each over its span of angles.
  const near: { lo: number; hi: number; ax: number; ay: number; bx: number; by: number }[] = []
  let from = Infinity, to = -Infinity
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = region[i * 2], ay = region[i * 2 + 1], bx = region[j * 2], by = region[j * 2 + 1]
    if (wind * cross(bx - ax, by - ay, lx - ax, ly - ay) >= 0) continue
    const a0 = angle(ax, ay), a1 = angle(bx, by), lo = Math.min(a0, a1), hi = Math.max(a0, a1)
    if (hi - lo >= Math.PI) return false
    near.push({ lo, hi, ax, ay, bx, by })
    from = Math.min(from, lo); to = Math.max(to, hi)
  }
  if (!near.length) return false
  // Each blocker covers the angles where it lies nearer the lamp than the near side does.
  const covered: number[] = []
  for (let k = 0; k + 3 < blockers.length; k += 4) {
    const sx0 = blockers[k], sy0 = blockers[k + 1], sx1 = blockers[k + 2], sy1 = blockers[k + 3]
    // A blocker through the lamp, or seen edge on, covers nothing.
    if (cross(sx1 - sx0, sy1 - sy0, lx - sx0, ly - sy0) === 0) continue
    const b0 = angle(sx0, sy0), b1 = angle(sx1, sy1)
    let lo = Math.min(b0, b1), hi = Math.max(b0, b1)
    // Its span runs the short way round (under a half turn): the long way means it crosses the half turn behind.
    const spans = hi - lo > Math.PI ? [[-Math.PI, lo], [hi, Math.PI]] : [[lo, hi]]
    for (const [slo, shi] of spans) {
      if (shi < from || slo > to) continue
      for (const e of near) {
        lo = Math.max(slo, e.lo); hi = Math.min(shi, e.hi)
        if (lo > hi) continue
        const gap = (a: number) => along(lx, ly, a + ref, e.ax, e.ay, e.bx, e.by) - along(lx, ly, a + ref, sx0, sy0, sx1, sy1)
        const g0 = gap(lo), g1 = gap(hi)
        if (g0 > 0 && g1 > 0) covered.push(lo, hi)
        else if (g0 > 0 || g1 > 0) {
          // The two lines cross once in between: the blocker is nearer on one side of where they meet.
          const ex = e.bx - e.ax, ey = e.by - e.ay, bx = sx1 - sx0, by = sy1 - sy0, d = cross(ex, ey, bx, by)
          if (d === 0) continue
          const t = cross(sx0 - e.ax, sy0 - e.ay, bx, by) / d
          const meet = Math.min(hi, Math.max(lo, angle(e.ax + ex * t, e.ay + ey * t)))
          if (g0 > 0) covered.push(lo, meet); else covered.push(meet, hi)
        }
      }
    }
  }
  // Dark only when the covered spans leave no angle of the near side open.
  const order = Array.from({ length: covered.length / 2 }, (_, i) => i).sort((a, b) => covered[a * 2] - covered[b * 2])
  let reach = from
  for (const i of order) {
    if (covered[i * 2] > reach) return false
    reach = Math.max(reach, covered[i * 2 + 1])
    if (reach >= to) return true
  }
  return reach >= to
}

