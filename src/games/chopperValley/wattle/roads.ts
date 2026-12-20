import { crossings, roads, widths, type RoadKind, type XY, type XYZ } from './plan.ts'

export type Segment = {
  name: string
  kind: RoadKind
  a: XYZ
  b: XYZ
  dx: number
  dy: number
  length: number
  offset: number
  start: XY
  end: XY
  bend: number
}
export const segments: Segment[] = []
const normal = (s: Segment): XY => [-s.dy / s.length, s.dx / s.length]
for (const { name, kind, points } of roads) {
  let offset = 0,
    last: Segment | undefined
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      length = Math.hypot(dx, dy)
    if (!length) continue
    const s: Segment = { a, b, dx, dy, name, kind, length, offset, start: [0, 0], end: [0, 0], bend: 0 }
    s.start = s.end = normal(s)
    if (last) {
      // Intersect the offset lines. Both sides of every joint use exactly
      // the same cross section, including the paint and the gravel shoulder.
      const [x, y] = normal(last),
        [u, v] = normal(s)
      const d = 1 + x * u + y * v
      s.start = last.end = [(x + u) / d, (y + v) / d]
      s.bend = Math.atan2(x * v - y * u, d - 1)
    }
    segments.push(s)
    last = s
    offset += length
  }
}

export function sample(s: Segment, along: number, side: number): XY {
  const t = along / s.length
  return [
    s.a[0] + t * s.dx + side * (s.start[0] + t * (s.end[0] - s.start[0])),
    s.a[1] + t * s.dy + side * (s.start[1] + t * (s.end[1] - s.start[1])),
  ]
}
export const town = (x: number, y: number) => x >= -113 && x <= 285 && y >= 1100 && y <= 1340
export const paved = (kind: RoadKind) => kind === 'highway' || kind === 'street'
export const marked = (s: Segment) =>
  s.kind === 'highway' || s.name === 'Snowgum Road' || s.name === 'Orchard Bridge'
type Arm = { angle: number; kind: RoadKind; half: number }
type Junction = { x: number; y: number; arms: Arm[] }
export const junctions: Junction[] = []
const ends = new Set(roads.map((r) => r.points.at(-1)))
function join(s: Segment, t: Segment, u: number, v: number) {
  const x = s.a[0] + u * s.dx,
    y = s.a[1] + u * s.dy
  let j = junctions.find((n) => Math.hypot(n.x - x, n.y - y) < 0.1)
  if (!j) {
    j = { x, y, arms: [] }
    junctions.push(j)
  }
  for (const [road, f] of [
    [s, u],
    [t, v],
  ] as const) {
    for (const sign of [-1, 1]) {
      // A branch may be surveyed just beyond the centreline. The short
      // overlap at its endpoint is still inside the through carriageway.
      const remaining = (sign === 1 ? 1 - f : f) * road.length
      if (remaining < 0.005 || (remaining < 1 && (sign === 1 ? ends.has(road.b) : road.offset === 0))) continue
      const angle = Math.atan2(road.dy * sign, road.dx * sign)
      if (!j.arms.some((a) => Math.cos(a.angle - angle) > 0.999))
        j.arms.push({ angle, kind: road.kind, half: widths[road.kind] / 2 })
    }
  }
}
// Include the through arms of T junctions, even when a junction falls
// between two survey nodes on the main road.
for (const [i, s] of segments.entries()) {
  for (let j = 0; j < i; j++) {
    const t = segments[j]
    if (s.name === t.name) continue
    const x = t.a[0] - s.a[0],
      y = t.a[1] - s.a[1],
      det = s.dx * t.dy - s.dy * t.dx
    if (Math.abs(det) < 1e-7) continue
    const u = (x * t.dy - y * t.dx) / det,
      v = (x * s.dy - y * s.dx) / det
    if (u >= -1e-7 && v >= -1e-7 && u <= 1.0000001 && v <= 1.0000001) join(s, t, u, v)
  }
}
for (const j of junctions) j.arms.sort((a, b) => a.angle - b.angle)
export function nearJunction(x: number, y: number, r: number) {
  return junctions.some((j) => Math.abs(x - j.x) < r && Math.abs(y - j.y) < r)
}

// Reflectors and safety rails are surveyed once, so the rotor, boots and
// visible objects encounter the same posts. Coordinates are local metres.
type Fixture = {
  x: number
  y: number
  angle: number
  kind: 'guide' | 'arrow' | 'giveWay' | 'lamp'
  height: number
  side: number
}
export const fixtures: Fixture[] = []
export const rails: { a: XY; b: XY }[] = []
for (const s of segments) {
  if (!marked(s)) continue
  const w = widths[s.kind] / 2
  const curve = Math.abs(s.bend) > 0.018 && s.length < 34
  const mountain = s.name === 'Gap Road' || s.name === 'Snowgum Road'
  const angle = Math.atan2(s.dy, s.dx)
  const outer = -Math.sign(s.bend)
  if (mountain && curve) {
    const offset = outer * (w + 0.83)
    const count = Math.ceil(s.length / 3.6)
    for (let k = 0; k < count; k++)
      rails.push({
        a: sample(s, (k * s.length) / count, offset),
        b: sample(s, ((k + 1) * s.length) / count, offset),
      })
  }
  const step = curve ? 25 : 54
  for (let t = Math.ceil(s.offset / step) * step - s.offset; t < s.length; t += step) {
    for (const side of [-1, 1]) {
      const [x, y] = sample(s, t, side * (w + 1.12))
      if (
        town(x, y) ||
        nearJunction(x, y, 16) ||
        crossings.some((p) => Math.abs(y - p.y) < 10 && Math.abs(x - p.x) < 51)
      )
        continue
      const arrow = mountain && curve && side === outer
      fixtures.push({ x, y, angle, kind: arrow ? 'arrow' : 'guide', height: arrow ? 1.76 : 1.03, side })
    }
  }
}
for (const j of junctions) {
  const lanes = j.arms.filter((a) => a.kind !== 'trail')
  if (lanes.length < 3) continue
  for (const arm of lanes) {
    const { angle, half } = arm
    const through = lanes.some((a) => Math.cos(a.angle - angle) < -0.97)
    if (through && (arm.kind === 'highway' || !lanes.some((a) => a.kind === 'highway'))) continue
    if (arm.kind === 'track' && !lanes.some((a) => paved(a.kind))) continue
    const d = town(j.x, j.y) ? 8.6 : 11.2
    const c = Math.cos(angle),
      s = Math.sin(angle)
    fixtures.push({
      x: j.x + c * d - s * (half + 0.72),
      y: j.y + s * d + c * (half + 0.72),
      angle,
      side: 1,
      kind: 'giveWay',
      height: 2.38,
    })
  }
}
for (const y of [1136, 1210, 1320])
  for (const x of [-87, -28, 57, 144, 207, 255]) {
    const side = x === -28 || x === 144 || x === 255 ? 1 : -1
    fixtures.push({ x, y: y + 4.02 * side, angle: 0, kind: 'lamp', height: 5.38, side })
  }

// Stripe origins also locate the pedestrian kerb ramps on both sides.
export const acrossStreet = [-96, 78, 102, 273]
export const acrossHighway = [1126, 1146, 1200, 1220, 1310, 1330]
