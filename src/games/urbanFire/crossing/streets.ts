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
  if (lines.some((l) => l.length > 5)) {
    const dirt = new Set<number[]>()
    lines = lines.flatMap((l) => {
      const { parts } = path(l)
      if (dirtLines?.has(l)) for (const part of parts) dirt.add(part)
      return parts
    })
    dirtLines = dirt
  }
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

// On a dirt-only elbow, carry the whole worn strip around a tangent bend.
// Keep the editor's actual node and trim only the two incident surface spans.
function surfaceNetwork(lines: number[][], dirtLines?: Set<number[]>) {
  const network = streetNetwork(lines, dirtLines)
  if (!dirtLines?.size) return network
  const lengths = new Map<Arm, number>()
  for (const [a, b] of network) {
    if (!a.dirt) continue
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    lengths.set(a, length)
    lengths.set(b, length)
  }
  for (const [a, length] of lengths) {
    const [first, b] = a.junction
    if (first !== a || a.junction.length !== 2 || !b.dirt) continue
    const dot = a.dx * b.dx + a.dy * b.dy
    if (Math.abs(dot) > 0.22) continue
    const angle = Math.acos(-dot)
    const trim = Math.min(1.55 * Math.min(a.r, b.r), length * 0.45, lengths.get(b)! * 0.45)
    const r = trim / Math.tan(angle / 2)
    if (r < Math.max(a.r, b.r) + 5) continue
    const x = a.x,
      y = a.y
    const side = Math.sign(a.dx * b.dy - a.dy * b.dx)
    const nx = -side * a.dy,
      ny = side * a.dx
    for (const end of [a, b]) {
      end.x += end.dx * trim
      end.y += end.dy * trim
      end.junction = [end]
    }
    let last = a
    const steps = 8
    for (let i = 1; i <= steps; i++) {
      const theta = (angle * i) / steps
      const u = trim - r * Math.sin(theta),
        v = r * (1 - Math.cos(theta))
      const end: Arm =
        i === steps
          ? b
          : {
              ...a,
              x: x + a.dx * u + nx * v,
              y: y + a.dy * u + ny * v,
              r: a.r + ((b.r - a.r) * i) / steps,
              junction: [],
            }
      const d = Math.hypot(end.x - last.x, end.y - last.y)
      const dx = (end.x - last.x) / d,
        dy = (end.y - last.y) / d
      const start = { ...last, dx, dy }
      const back = { ...end, dx: -dx, dy: -dy }
      last.junction.push(start)
      end.junction.push(back)
      network.push([start, back])
      last = end
    }
  }
  return network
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

// Round the outside of a change of surface without extending a blind
// street's full turning head across the other road. A through lane stays
// continuous. A lone paved approach rounds into the width of the bend.
function capDepth(a: Arm) {
  if (a.junction.length === 1)
    return a.y !== level.river.north && a.y !== level.river.south && a.x + a.r < coast ? a.r : 0
  if (a.junction.some((b) => b !== a && b.dirt === a.dirt)) return 0
  const b = a.junction[0] === a ? a.junction[1] : a.junction[0]
  if (a.dirt) return a.junction.length > 2 ? 0 : Math.min(a.r, b.r * 0.4)
  if (a.junction.length > 2) return 6
  return Math.min(a.r, 6 + (b.r - 8) * Math.abs(a.dx * b.dy - a.dy * b.dx))
}

// The miter moves linearly between the inner and outer sidewalk edges.
// Extend only the outside of a bend. On the inside the overlapping approach
// with the smallest signed distance wins, so no curb cuts across a junction.
function extension(a: Arm, side: number) {
  const inner = Math.max(0, -setback(a, side, 0, true))
  const outer = Math.max(0, -setback(a, side, sidewalk, true))
  return { inner, slope: (outer - inner) / sidewalk }
}

// A loose shoulder fans out to meet the pavement. Use the same profile
// for the curb opening under the wheels and the edge of the dirt mesh.
const opening = 14
const shoulderLength = 24
const blendLength = 32
const gridStep = 10
const sampleRange = blendLength + Math.ceil(Math.SQRT2 * gridStep)

function flare(asphalt: number) {
  return opening * Math.max(0, 1 - Math.max(0, asphalt) / shoulderLength) ** 2
}

// The contour with offset d has axes (depth + d, radius + d). Invert
// that construction for the elliptical end of a mixed bend only.
function capDistance(depth: number, radius: number, along: number, across: number) {
  if (depth === radius) return Math.hypot(along, across) - radius
  let lo = -depth,
    hi = sampleRange
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2
    if ((along / (depth + mid)) ** 2 + (across / (radius + mid)) ** 2 > 1) lo = mid
    else hi = mid
  }
  return hi
}

function distances(network: [Arm, Arm][], baking = false) {
  const range = baking ? sampleRange : shoulderLength
  const segments = network.map(([a, b]) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const radius = a.r + range
    const width = length + 6 * (a.r + sidewalk)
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
      head: capDepth(a),
      tail: capDepth(b),
    }
  })
  const near = createWallIndex(segments)
  return (p: Vector2) => {
    let asphalt = Infinity,
      dirt = Infinity,
      radius = 0
    for (const { a, length, start, end, head, tail } of near(p, 0)) {
      const x = p.x - a.x,
        y = p.y - a.y
      const across = y * a.dx - x * a.dy
      let edge = Math.abs(across) - a.r
      if (edge > range) continue
      const along = x * a.dx + y * a.dy
      if (along < 0 || along > length) {
        const beyond = along < 0 ? -along : along - length
        const cap = along < 0 ? head : tail
        if (cap) {
          if (beyond > cap + range) continue
          edge = capDistance(cap, a.r, beyond, across)
        } else {
          const miter = (along < 0 ? start : end)[across < 0 ? 0 : 1]
          if (beyond > miter.inner + Math.max(edge, 0) * miter.slope) continue
          if (!a.dirt) edge = Math.max(edge, beyond - miter.inner)
        }
      } else {
        if (head) edge = Math.max(edge, -head - along)
        if (tail) edge = Math.max(edge, along - length - tail)
      }
      if (a.dirt) {
        if (edge < dirt) {
          dirt = edge
          radius = a.r
        }
      } else {
        if (!baking && edge <= 0) return { asphalt: 0, dirt: Infinity, radius: 0 }
        asphalt = Math.min(asphalt, edge)
      }
    }
    const extra = flare(asphalt)
    return { asphalt, dirt: dirt - extra, radius: radius + extra }
  }
}

export function streetDistance(lines: number[][], dirtLines?: Set<number[]>) {
  return distances(surfaceNetwork(lines, dirtLines))
}

// Measure both wheel paths from one tangent arc. In the local frame the
// straight sections meet at (0,0) and the arc center lies at (r,r).
// At a T, the two sides of the worn lane lead toward opposite exits.
function wheelTurn(junction: Arm[]) {
  const dirt = junction.filter((a) => a.dirt)
  const lane = dirt[0]
  if (!lane || junction.length > 3) return
  const exit = dirt[1] ?? junction.find((a) => !a.dirt)
  if (!exit) return
  const fork = junction.length === 3 && dirt.length === 1
  const perpendicular = (a: Arm) => Math.abs(a.dx * lane.dx + a.dy * lane.dy) <= 0.22
  if (!perpendicular(exit) || (fork && junction.some((a) => a !== lane && !perpendicular(a)))) return
  const side = Math.sign(lane.dx * exit.dy - lane.dy * exit.dx)
  const r = exit.dirt ? Math.min(lane.r, exit.r) * 1.55 : exit.r + Math.min(48, lane.r * 1.6)
  return {
    radius: r,
    across(px: number, py: number, straight: number) {
      const dx = px - lane.x,
        dy = py - lane.y
      const x = dx * lane.dx + dy * lane.dy
      const y = side * (dy * lane.dx - dx * lane.dy)
      // Ease back to the actual lane on a curved dirt approach.
      const t = exit.dirt ? 0 : Math.min(1, Math.max(0, (x - exit.r) / (r - exit.r)))
      const lateral = y + t * t * (Math.sign(y) * straight - y)
      const offset = r - Math.hypot(Math.max(0, r - x), Math.max(0, r - (fork ? Math.abs(lateral) : lateral)))
      return fork ? Math.max(0, offset) : offset
    },
  }
}

// Sample just the contact strip at mixed nodes, including adjacent chords
// on a curve. Bake it once into the existing packed dirt material.
function approaches(network: [Arm, Arm][], { cell, vertex }: Pick<Mesh, 'cell' | 'vertex'>) {
  const sample = distances(network, true)
  const step = gridStep
  const seen = new Set<number>()
  type Turn = ReturnType<typeof wheelTurn>
  function point(x: number, y: number, turn: Turn) {
    const { asphalt, dirt, radius } = sample({ x, y })
    const straight = radius + Math.min(sampleRange, dirt)
    const across = turn ? turn.across(x, y, straight) : straight
    return { x, y, asphalt: Math.min(sampleRange, asphalt), dirt: Math.min(sampleRange, dirt), across, radius }
  }
  type Point = ReturnType<typeof point>
  function emit(p: Point, curved: boolean, z: number) {
    // Blue stores signed distance in quarters of a unit. Zero is reserved
    // for untracked dirt, 255 for full wear away from the pavement.
    // Curved ruts follow a separate path from the verge. Encode signed
    // verge distance above the range reserved for normal road radii.
    const green = curved ? 240 + p.dirt : p.radius
    const depth = Math.max(1, Math.min(255, Math.round(127 + p.asphalt * 4)))
    vertex(
      [p.x, p.y, z],
      (Math.max(0, Math.min(255, Math.round(128 + p.across))) << 16) | (Math.round(green) << 8) | depth,
      7,
    )
  }
  function triangle(a: Point, b: Point, c: Point, curved: boolean) {
    if (Math.min(a.asphalt, b.asphalt, c.asphalt) > (curved ? sampleRange : blendLength)) return
    // Only the wheel paths should carry a trace of dust over the inner
    // asphalt mask. Leave the rest of the paved street uninterrupted.
    const carry =
      curved && Math.max(a.across, b.across, c.across) >= -18 && Math.min(a.across, b.across, c.across) <= 18
    if (Math.max(a.asphalt, b.asphalt, c.asphalt) < (carry ? -29 : -9)) return
    const z = carry ? 0.65 : 0.615
    // Clip to the flared shoulder so no rectangular patch covers a sidewalk.
    if (Math.min(a.dirt, b.dirt, c.dirt) > 4) return
    const poly = []
    let prev = c
    for (const p of [a, b, c]) {
      const inside = p.dirt <= 4
      const wasInside = prev.dirt <= 4
      if (inside !== wasInside) {
        const t = (4 - prev.dirt) / (p.dirt - prev.dirt)
        poly.push({
          x: prev.x + t * (p.x - prev.x),
          y: prev.y + t * (p.y - prev.y),
          radius: prev.radius + t * (p.radius - prev.radius),
          across: prev.across + t * (p.across - prev.across),
          dirt: 4,
          asphalt: prev.asphalt + t * (p.asphalt - prev.asphalt),
        })
      }
      if (inside) poly.push(p)
      prev = p
    }
    for (let i = 2; i < poly.length; i++) {
      emit(poly[0], curved, z)
      emit(poly[i - 1], curved, z)
      emit(poly[i], curved, z)
    }
  }
  for (const pair of network)
    for (const a of pair) {
      if (a.junction[0] !== a || !a.junction.some((b) => b.dirt !== a.dirt)) continue
      const turn = wheelTurn(a.junction)
      const reach = turn
        ? Math.max(turn.radius + gridStep, ...a.junction.map((b) => b.r + opening + gridStep))
        : 2 * Math.max(...a.junction.map((b) => b.r)) + sampleRange
      cell(a.x, a.y, 'approach')
      // Reuse each row of samples. Overlapping junctions share world grid
      // coordinates, so even very short curve segments get one join.
      const left = step * Math.floor((a.x - reach) / step)
      const top = step * Math.floor((a.y - reach) / step)
      function row(y: number) {
        const points = []
        for (let x = left; x < a.x + reach + step; x += step) points.push(point(x, y, turn))
        return points
      }
      let upper = row(top)
      for (let y = top; y < a.y + reach; y += step) {
        const lower = row(y + step)
        for (let i = 1; i < upper.length; i++) {
          const key = y * (level.width + 512) + upper[i].x
          if (seen.has(key)) continue
          seen.add(key)
          triangle(upper[i - 1], upper[i], lower[i], !!turn)
          triangle(upper[i - 1], lower[i], lower[i - 1], !!turn)
        }
        upper = lower
      }
    }
}

export function streets({ quad, cell, vertex }: Mesh, lines: number[][], dirtLines?: Set<number[]>) {
  const [ox, oy] = level.cityOrigin
  function corner(a: Arm, d: number, offset: number, z: number): [number, number, number] {
    return [a.x + a.dx * d - a.dy * offset, a.y + a.dy * d + a.dx * offset, z]
  }
  function edge(a: Arm, side: number, extra: number, z: number) {
    return corner(a, setback(a, side, extra, true), side * (a.r + extra), z)
  }
  function paintEdge(a: Arm, side: number, extra: number) {
    const j = a.junction
    const neighbor = j[(j.indexOf(a) + side + j.length) % j.length]
    let d = setback(a, side, extra, true)
    if (neighbor.dirt) d = Math.max(d, 18, setback(a, side, extra) + opening)
    return corner(a, d, side * (a.r + extra), 0.6)
  }
  function stripe(a: Arm, from: number, to: number, lo: number, hi: number, color: number) {
    quad(corner(a, from, lo, 0.7), corner(a, to, lo, 0.7), corner(a, to, hi, 0.7), corner(a, from, hi, 0.7), color)
  }
  // Finish blind streets with a turning head. Only bridges and the ferry
  // need a flush seam between the asphalt and the deck.
  function cap(a: Arm, extra: number, z: number, color: number) {
    const depth = capDepth(a)
    if (!depth || depth + extra <= 0) return
    const r = a.r + extra
    function rim(i: number) {
      const theta = (i * Math.PI) / 10
      return corner(a, -(depth + extra) * Math.sin(theta), r * Math.cos(theta), z)
    }
    for (let i = 0; i < 10; i += 2) quad([a.x, a.y, z], rim(i), rim(i + 1), rim(i + 2), color)
  }
  function clearance(a: Arm) {
    if (a.junction.length === 2) return a.junction.some((b) => b.dirt) ? 18 : 1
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

      // Worn earth fills the entire junction, with no circular tire marks.
      for (const arm of branches) {
        const l = edge(arm, -1, 4, z),
          r = edge(arm, 1, 4, z)
        for (const pt of [l, r, [arm.x, arm.y, z] as Vertex]) vertex(pt, paint(0, n.r, 0), 7)
      }
      if (branches.length !== 1) continue
      const radius = n.r + 4
      const depth = capDepth(n)
      if (!depth) continue
      for (let i = 0; i < 10; i++) {
        vertex([n.x, n.y, z], paint(0, n.r, 0), 7)
        for (const j of [i, i + 1]) {
          const theta = (Math.PI * j) / 10
          vertex(corner(n, -(depth + 4) * Math.sin(theta), radius * Math.cos(theta), z), paint(radius, n.r, 0), 7)
        }
      }
    }
  }
  const network = surfaceNetwork(lines, dirtLines)
  if (dirtLines?.size) approaches(network, { cell, vertex })
  for (const [a, b] of network) {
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
      const start = paintEdge(a, side, -6),
        end = paintEdge(b, -side, -6)
      // A curb opening can consume the entire chord on a tight curve.
      if ((end[0] - start[0]) * a.dx + (end[1] - start[1]) * a.dy > 0)
        quad(start, end, paintEdge(b, -side, -7.4), paintEdge(a, side, -7.4), 0x79807a)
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
