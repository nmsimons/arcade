import { path } from './curves.ts'
import type { Mesh, Vertex } from './mesh'
import level from './the-crossing.json' with { type: 'json' }
import { createWallIndex } from '../spatial.ts'
import type { Vector2 } from '../types'

export const coast = level.width - 570
export const sidewalk = 10

type Arm = { dirt: boolean; x: number; y: number; dx: number; dy: number; r: number; junction: Arm[] }

// Split centerlines at every crossing, including T-junctions in the middle of
// a street. Each arm points away from a shared node, sorted clockwise.
export function streetNetwork(lines: number[][], dirtLines?: Set<number[]>) {
  if (lines.some((l) => l.length > 5)) lines = lines.flatMap((l) => path(l).parts)
  const nodes = new Map<string, Arm[]>()
  const segments: [Arm, Arm][] = []
  function arm(x: number, y: number, dx: number, dy: number, r: number, dirt: boolean) {
    const key = Math.round(x * 100) + ',' + Math.round(y * 100)
    const junction = nodes.get(key) ?? []
    const item = { x, y, dx, dy, r, junction, dirt }
    junction.push(item)
    nodes.set(key, junction)
    return item
  }
  for (const line of lines) {
    const [x, y, u, v, w] = line,
      dirt = dirtLines?.has(line) ?? false
    const dx = u - x,
      dy = v - y,
      length = Math.hypot(dx, dy)
    const cuts = new Set([0, 1])
    for (const [a, b, c, d] of lines) {
      const ex = c - a,
        ey = d - b,
        det = dx * ey - dy * ex
      if (!det) continue
      const t = ((a - x) * ey - (b - y) * ex) / det
      const s = ((a - x) * dy - (b - y) * dx) / det
      if (s >= -1e-8 && s <= 1 + 1e-8 && t > 1e-8 && t < 1 - 1e-8) cuts.add(t)
    }
    const stops = [...cuts].sort((a, b) => a - b)
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i]
      if (b - a < 1e-8) continue
      segments.push([
        arm(x + dx * a, y + dy * a, dx / length, dy / length, w / 2, dirt),
        arm(x + dx * b, y + dy * b, -dx / length, -dy / length, w / 2, dirt),
      ])
    }
  }
  for (const j of nodes.values()) j.sort((a, b) => Math.atan2(a.dy, a.dx) - Math.atan2(b.dy, b.dx))
  return segments
}

// Distance down this edge to its intersection with the neighboring curb.
// A two-way bend has one positive and one negative offset, a true miter.
function setback(a: Arm, side: number, extra: number, sameSurface = false) {
  const j =
    sameSurface && a.junction.some((t) => t.dirt !== a.dirt) ? a.junction.filter((t) => t.dirt === a.dirt) : a.junction
  if (j.length === 1) return 0
  const b = j[(j.indexOf(a) + side + j.length) % j.length]
  const cross = a.dx * b.dy - a.dy * b.dx,
    dot = a.dx * b.dx + a.dy * b.dy
  if (Math.abs(cross) < 0.0001) return 0
  // A shallow fork can put the theoretical curb intersection far outside the map.
  const limit = 3 * Math.max(a.r, b.r)
  return Math.max(-limit, Math.min(limit, (side * (b.r + extra + (a.r + extra) * dot)) / cross))
}

function rounded(a: Arm) {
  return a.junction.length === 1 && a.y !== level.river.north && a.y !== level.river.south && a.x + a.r < coast
}

// The miter moves linearly between the inner and outer sidewalk edges.
// Extend only the outside of a bend. On the inside the overlapping approach
// with the smallest signed distance wins, so no curb cuts across a junction.
function extension(a: Arm, side: number) {
  const inner = Math.max(0, -setback(a, side, 0))
  const outer = Math.max(0, -setback(a, side, sidewalk))
  return { inner, slope: (outer - inner) / sidewalk }
}

// Zero is paved. Negative distances measure depth inside an unpaved
// lane. Positive values are distances to a raised curb, if present.
export function streetDistance(lines: number[][], dirtLines?: Set<number[]>) {
  const segments = streetNetwork(lines, dirtLines).map(([a, b]) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const radius = a.r + sidewalk
    const width = length + 6 * radius
    return {
      x: (a.x + b.x - width) / 2,
      y: (a.y + b.y) / 2 - radius,
      width,
      height: 2 * radius,
      angle: Math.atan2(a.dy, a.dx),
      a,
      length,
      start: [extension(a, -1), extension(a, 1)],
      end: [extension(b, 1), extension(b, -1)],
      head: rounded(a),
      tail: rounded(b),
    }
  })
  const near = createWallIndex(segments)
  return (p: Vector2) => {
    let closest = Infinity
    for (const { a, length, start, end, head, tail } of near(p, 0)) {
      const x = p.x - a.x,
        y = p.y - a.y
      const across = y * a.dx - x * a.dy
      let edge = Math.abs(across) - a.r
      if (edge > sidewalk) continue
      const along = x * a.dx + y * a.dy
      if (along < 0 || along > length) {
        const beyond = along < 0 ? -along : along - length
        if (along < 0 ? head : tail) edge = Math.hypot(beyond, across) - a.r
        else {
          const miter = (along < 0 ? start : end)[across < 0 ? 0 : 1]
          if (beyond > miter.inner + Math.max(edge, 0) * miter.slope) continue
        }
      }
      if (a.dirt) {
        if (edge <= 0) closest = Math.min(closest, edge)
        continue
      }
      if (edge <= 0) return 0
      closest = Math.min(closest, edge)
    }
    return closest
  }
}

export function streets({ quad, cell, vertex }: Mesh, lines: number[][], dirtLines?: Set<number[]>) {
  const [ox, oy] = level.cityOrigin
  function corner(a: Arm, d: number, offset: number, z: number): [number, number, number] {
    return [a.x + a.dx * d - a.dy * offset, a.y + a.dy * d + a.dx * offset, z]
  }
  function edge(a: Arm, side: number, extra: number, z: number) {
    return corner(a, setback(a, side, extra, z !== 0.6), side * (a.r + extra), z)
  }
  function stripe(a: Arm, from: number, to: number, lo: number, hi: number, color: number) {
    quad(corner(a, from, lo, 0.7), corner(a, to, lo, 0.7), corner(a, to, hi, 0.7), corner(a, from, hi, 0.7), color)
  }
  // Finish blind streets with a turning head. Only bridges and the ferry
  // need a flush seam between the asphalt and the deck.
  function cap(a: Arm, extra: number, z: number, color: number) {
    if (!rounded(a)) return
    const r = a.r + extra
    function rim(i: number) {
      const theta = (i * Math.PI) / 10
      return corner(a, -r * Math.sin(theta), r * Math.cos(theta), z)
    }
    for (let i = 0; i < 10; i += 2) quad([a.x, a.y, z], rim(i), rim(i + 1), rim(i + 2), color)
  }
  function clearance(a: Arm) {
    if (a.junction.length === 2) return 1
    if (a.junction.length < 3) return 12
    const stop = Math.max(setback(a, 1, 0), setback(a, -1, 0), 0)
    if (a.x >= ox && a.x <= ox + 1600 && a.y >= oy && a.y <= oy + 1100) {
      for (let i = -a.r + 9; i < a.r - 9; i += 11) stripe(a, stop + 3, stop + 10, i, i + 4, 0xbdbca1)
    }
    return stop + 18
  }
  // Encode signed lateral distance in red and the half-width in green.
  // Interpolating across the miters carries the tire ruts around bends.
  function track(a: Arm, b: Arm) {
    const z = 0.45
    const paint = (d: number, r: number, wear = 255) => (Math.round(128 + d) << 16) | (Math.round(r) << 8) | wear
    function end(n: Arm, side: number): [Vertex, number] {
      const radius = n.r + 4
      const p = edge(n, side, 4, z)
      return [p, paint(side * radius, n.r)]
    }
    const l = end(a, -1),
      r = end(a, 1),
      u = end(b, -1),
      v = end(b, 1)
    u[1] = r[1]
    v[1] = l[1]
    for (const [p, c] of [l, r, u, l, u, v]) vertex(p, c, 7)
    for (const n of [a, b]) {
      const branches = n.junction.filter((t) => t.dirt)
      if (branches.length === 2 || branches[0] !== n) continue
      if (branches.length === 1 && n.junction.length > 1) continue
      // Worn earth fills the entire junction, with no circular tire marks.
      for (const arm of branches) {
        const l = edge(arm, -1, 4, z),
          r = edge(arm, 1, 4, z)
        for (const pt of [l, r, [arm.x, arm.y, z] as Vertex]) vertex(pt, paint(0, n.r, 0), 7)
      }
      if (branches.length !== 1) continue
      const radius = n.r + 4
      for (let i = 0; i < 10; i++) {
        vertex([n.x, n.y, z], paint(0, n.r, 0), 7)
        for (const j of [i, i + 1]) {
          const theta = (Math.PI * j) / 10
          vertex(corner(n, -radius * Math.sin(theta), radius * Math.cos(theta), z), paint(radius, n.r, 0), 7)
        }
      }
    }
  }
  for (const [a, b] of streetNetwork(lines, dirtLines)) {
    cell(a.x, a.y, 'road')
    if (a.dirt) {
      track(a, b)
      continue
    }
    for (const [extra, z, color] of [
      [sidewalk, 0.3, 0x999c86],
      [4, 0.36, 0xc6bea4],
      [2, 0.4, 0x535e56],
      [0, 0.5, 0x374447],
      // Where a curve meets a shallow branch the inside miter can run
      // past the next chord. Mask any stray paint inside the travel lane.
      [-7.4, 0.63, 0x374447],
    ]) {
      const l = edge(a, -1, extra, z),
        r = edge(a, 1, extra, z)
      const u = edge(b, -1, extra, z),
        v = edge(b, 1, extra, z)
      quad(l, r, u, v, color)
      cap(a, extra, z, color)
      cap(b, extra, z, color)
      // Fill the shared center exactly once per approach. Lane markings end
      // at the curb intersections, leaving the polygon between them clear.
      if (a.junction.length >= 3) quad(l, r, [a.x, a.y, z], l, color)
      if (b.junction.length >= 3) quad(u, v, [b.x, b.y, z], u, color)
    }
    for (const side of [-1, 1]) {
      quad(
        edge(a, side, -6, 0.6),
        edge(b, -side, -6, 0.6),
        edge(b, -side, -7.4, 0.6),
        edge(a, side, -7.4, 0.6),
        0x79807a,
      )
    }
    const start = clearance(a),
      end = Math.hypot(a.x - b.x, a.y - b.y) - clearance(b)
    const count = Math.max(1, Math.round((end - start) / 38))
    if (end - start < 16) continue
    for (let i = 0; i < count; i++) {
      const d = start + ((end - start) * (i + 0.5)) / count
      stripe(a, d - 8, d + 8, -1, 1, 0x958563)
    }
  }
}
