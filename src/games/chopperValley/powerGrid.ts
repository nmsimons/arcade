// Blackwood only. Keep the survey independent of the meshes. In particular,
// a wire is a series of suspended segments, never a column down to the road.
import type { Point } from './flight.ts'
import { dam } from './lake.ts'
import { terrainHeight } from './relief.ts'
import { track } from './roadSurvey.ts'
import { centre } from './townPaving.ts'

type Footing = { x: number; y: number; w: number; d: number; h: number }
export const powerFootings: Footing[] = []

// The penstocks feed the turbines below the dam. Station service to the
// crest and the link out through the pass are buried.
export const switchyards = [
  { x: -642, y: 72, side: 1, access: [[-642, 67], [-642, 63], [-644, 59.4]] },
  { x: 9, y: 611, side: -1, access: [[16, 608.7], [23, 608.7], [30, 607]] },
]
type GeneratorSite = {
  site: string; x: number; y: number; z: number; size: number
  batteryBank?: boolean; path?: number[][]
}
export const standby: GeneratorSite[] = [
  { site: 'Logging camp', x: -1, y: -498, z: 0, size: 1.25 },
  { site: 'Canyon camp', x: 648, y: 61, z: 0, size: 1, path: [[645, 58.6], [637, 58.7]] },
  { site: 'Fire lookout', x: -172, y: -124, z: terrainHeight(-172, -124), size: .72, path: [[-173.5, -119]] },
  { site: 'Lake shore', x: -1096, y: -281, z: 26, size: 1.12, batteryBank: true, path: [[-1097, -274]] },
  { site: 'South cove', x: -1251, y: 250, z: 25, size: 1.06, batteryBank: true, path: [[-1253, 245], [-1253, 240]] },
  ...[-1, 1].map(s => ({ site: 'Gate hoist', x: dam.x + 1.12, y: dam.y + s * 32.3, z: dam.crest, size: .73 })),
]
for (const { x, y, z, size, batteryBank } of standby) {
  powerFootings.push({ x, y, w: 1.22 * size, d: .81 * size, h: z + 2.17 * size })
  if (batteryBank) powerFootings.push({ x: x + 2.31 * size, y, w: 1.09 * size, d: .81 * size, h: z + 2.17 * size })
}

// Leave the freight landing and the turning head outside the compound.
export const fences: Footing[] = []
for (const { x, y, side } of switchyards) {
  // The gate faces the nearest track.
  fences.push(
    { x: x - 7, y, w: .09, d: 5, h: 2.12 },
    { x, y: y + 5, w: 7, d: .09, h: 2.12 },
  )
  if (side === 1) fences.push(
    { x: x + 7, y, w: .09, d: 5, h: 2.12 },
    ...[-1, 1].map(s => ({ x: x + s * 4.5, y: y - 5, w: 2.5, d: .09, h: 2.12 })),
  )
  else fences.push(
    { x, y: y - 5, w: 7, d: .09, h: 2.12 },
    { x: x + 7, y: y - 4.5, w: .09, d: .5, h: 2.12 },
    { x: x + 7, y: y + 2.2, w: .09, d: 2.8, h: 2.12 },
  )
  powerFootings.push(
    { x: x - side * 1.2, y, w: 1.86, d: 2.1, h: 3.38 },
    { x: x - side * 5, y, w: .67, d: 1.58, h: 2.1 },
  )
}
powerFootings.push(...fences)

type Station = [x: number, y: number, fittings?: { transformer?: boolean; crossing?: boolean }]
const [hydro, pass] = switchyards
// Take the level ground west of both spurs. Turn southeast across the
// flats, then run along the south foot of the hills to the tunnel.
const exportRoute: Station[] = [
  [hydro.x + 4, hydro.y], [-590, 148], [-590, 280], [-590, 412],
  [-505, 540], [-372, 617], [-265, 615], [-140, 613], [pass.x - 4, pass.y],
]
// Serve the farm from the east verge, then dogleg past the grain silo.
// Take the outside of the East field bend to keep the approach open.
const service = { transformer: true }
const townRoute: Station[] = [
  [pass.x + 12, pass.y], [track(579) - 5.2, 579, { crossing: true }],
  ...[538, 499, 456, 410, 365, 322, 278, 235, 192].map((y): Station =>
    [track(y) - 5.2, y, y === 499 ? service : undefined]),
  [track(153) + 5.2, 153, { crossing: true }], [36.2, 114, service], [22, 69, { crossing: true }],
  [36.2, 36, { transformer: true, crossing: true }],
  [52, 3, { crossing: true }], [76, -2], [118, 3, { transformer: true, crossing: true }],
  [145, 12], [181, 33], [215, 63], [241, 91], [270, 114],
  [306, 112, service], [342, centre(342) - 5.1], [377, centre(377) - 5.1], [411, centre(411) - 5.1, service],
]

export type Support = {
  x: number; y: number; z: number; kind: 'tower' | 'pole' | 'gantry'
  at: (across: number, up: number, along?: number) => Point
  taps: Point[]; frame: Member[]
  transformer: boolean; riser: boolean; terminal: boolean
}
export type Member = { a: Point; b: Point; radius: number; kind: Support['kind'] | 'power line' | 'transformer' }
export type Span = {
  wires: Point[][]; balls: Point[]; high: boolean; start: Support; end: Support
  wireRadius: number; ballRadius: number
}
export const supports: Support[] = []
export const spans: Span[] = []
export const piers: Footing[] = []

// A single lookup covers the entire disc or ten metres of swinging
// tether. Use the same bins to trim the tree line after forest seeding.
const bins = new Map<number, Member[]>()
const index = (x: number) => Math.floor(x / 24)
export function nearGrid(x: number, y: number) {
  return bins.get(index(x) * 512 + index(y))
}
function member(a: Point, b: Point, radius: number, kind: Member['kind']) {
  const item = { a, b, radius, kind }
  const pad = 14 + radius
  for (let i = index(Math.min(a[0], b[0]) - pad); i <= index(Math.max(a[0], b[0]) + pad); i++)
    for (let j = index(Math.min(a[1], b[1]) - pad); j <= index(Math.max(a[1], b[1]) + pad); j++) {
      const key = i * 512 + j
      if (!bins.has(key)) bins.set(key, [])
      bins.get(key)!.push(item)
    }
  return item
}

function support(route: Station[], i: number, high: boolean): Support {
  const [x, y, fittings] = route[i]
  const [ax, ay] = route[Math.max(0, i - 1)], [bx, by] = route[Math.min(route.length - 1, i + 1)]
  const gantry = high && (i === 0 || i === route.length - 1)
  const kind = !high ? 'pole' : gantry ? 'gantry' : 'tower'
  const angle = gantry ? 0 : Math.atan2(by - ay, bx - ax)
  const c = Math.cos(angle), s = Math.sin(angle), z = terrainHeight(x, y)
  const at = (u: number, h: number, v = 0): Point => [x - s * u + c * v, y + c * u + s * v, z + h]
  const frame: Member[] = []
  const beam = (a: Point, b: Point, r: number, live = false) => frame.push(member(a, b, r, live ? 'power line' : kind))
  const foot = (p: Point, w: number, h: number) => powerFootings.push({ x: p[0], y: p[1], w, d: w, h })
  const riser = !high && i === 0
  const transformer = !!fittings?.transformer
  const terminal = gantry && i > 0
  let taps: Point[]
  if (gantry) {
    for (const sign of [-1, 1]) {
      foot(at(sign * 3.9, 0), .22, 10)
      beam(at(sign * 3.9, 0), at(sign * 3.9, 10), .19)
    }
    beam(at(-4.1, 9.85), at(4.1, 9.85), .22)
    taps = [-1, 0, 1].map(t => at(t * 3, 8.75))
    const dir = i === 0 ? -1 : 1
    for (const t of [-1, 0, 1]) {
      beam(at(t * 3, 8.75), at(t * 3, 9.85), .12)
      beam(at(t * 3, 8.75), at(t * 1.32, 4.38, dir * 4.6), .055, true)
      beam(at(t * 1.32, 4.38, dir * 4.6), at(t * 1.32, 3.3, dir * 4.6), .16)
      // At the pass a second set of tails feeds the underground export
      // cable. The transformer next to it serves the local feeder.
      if (terminal) {
        beam(at(t * 3, 8.75), at(t * 2.45, 4.2), .055, true)
        beam(at(t * 2.45, 4.2), at(t * 2.45, 0), .15)
        foot(at(t * 2.45, 0), .24, 4.2)
      }
    }
  } else if (high) {
    // Four independent concrete piers seat the lattice on the actual
    // slope. Carry each brace through to collision, including the arms.
    const sections = [[0, 2.08], [5, 1.61], [10, 1.19], [15, .86], [19, .65], [23, .54], [26, .28]]
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const base = at(u * 2.08, 0, v * 2.08)
      const h = terrainHeight(base[0], base[1]) + .58
      piers.push({ x: base[0], y: base[1], w: .43, d: .43, h })
      let last: Point = [base[0], base[1], h - .18]
      for (const [level, w] of sections.slice(1)) {
        const corner = at(u * w, level, v * w)
        const other = at(-u * w, level, v * w)
        beam(last, corner, .14)
        beam(last, other, .079)
        beam(last, at(u * w, level, -v * w), .079)
        beam(corner, u === v ? other : at(u * w, level, -v * w), .092)
        last = corner
      }
    }
    for (const sign of [-1, 1]) {
      const tip = at(sign * 5, 23)
      beam(at(0, 23), tip, .18)
      beam(at(sign * .4, 25), tip, .11)
      beam(at(sign * .65, 20), tip, .11)
      beam(tip, at(sign * 5, 21.65), .14)
      beam(at(sign * 2.6, 21.34), at(sign * 2.6, 24.04), .075)
      beam(at(sign * 2.6, 23), at(sign * .4, 25), .075)
    }
    beam(at(0, 25.8), at(0, 27), .18)
    taps = [at(-5, 21.65), at(0, 27), at(5, 21.65)]
  } else {
    foot(at(0, 0), .18, z + 11.65)
    member(at(0, 0), at(0, 11.65), .16, 'pole')
    member(at(-1.68, 10.8), at(1.68, 10.8), .13, 'pole')
    for (const t of [-1, 1]) beam(at(0, 9.85), at(t * 1.26, 10.8), .046)
    taps = [at(-1.42, 11.18), at(0, 12), at(1.42, 11.18)]
    for (const t of [-1, 0, 1]) member(at(t * 1.42, t ? 10.8 : 11.65), taps[t + 1], .09, 'pole')
    if (riser) beam(at(-.85, 9.07, -.38), at(.85, 9.07, -.38), .084)
    if (riser) for (const t of [-1, 0, 1]) {
      beam(taps[t + 1], at(t * .62, 9.7, -.38), .038, true)
      beam(at(t * .62, 9.7, -.38), at(t * .62, 9.08, -.38), .092)
      beam(at(t * .62, 9.08, -.38), at(.13 * t, 8.52, -.23), .048)
      beam(at(.13 * t, 8.52, -.23), at(.13 * t, 0, -.23), .053)
    }
    if (transformer) {
      member(at(0, 8.39, .5), at(0, 8.81, .5), .39, 'transformer')
      member(at(0, 9.2, .5), at(0, 9.44, .5), .09, 'transformer')
      beam(at(0, 9.44, .5), at(-.76, 10.29, .3), .034, true)
      beam(at(-.76, 10.29, .3), at(-.98, 10.78, .3), .079)
      beam(at(-.98, 10.78, .3), taps[0], .032, true)
    }
  }
  return { x, y, z, kind, at, taps, frame, transformer, riser, terminal }
}

function circuit(route: Station[], high: boolean) {
  const wireRadius = high ? .026 : .016, ballRadius = high ? .52 : .39
  let start: Support | undefined
  for (let i = 0; i < route.length; i++) {
    const end = support(route, i, high)
    supports.push(end)
    if (start) {
      const distance = Math.hypot(end.x - start.x, end.y - start.y)
      const sag = distance * .031, n = high ? 16 : 8
      const wires = start.taps.map((a, j) => {
        const b = end.taps[j]
        const points = Array.from({ length: n + 1 }, (_, k): Point => {
          const t = k / n
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t - 4 * sag * t * (1 - t)]
        })
        for (let k = 1; k <= n; k++) member(points[k - 1], points[k], wireRadius, 'power line')
        return points
      })
      // Mark high spans, road crossings and the departures from
      // East field and the depot. Leave ordinary street spans quiet.
      const balls = high ? [wires[1][4], wires[1][8], wires[1][12]]
        : route[i][2]?.crossing ? [wires[1][4]] : []
      for (const p of balls) member(p, p, ballRadius, 'power line')
      spans.push({ start, end, wires, balls, high, wireRadius, ballRadius })
    }
    start = end
  }
}
circuit(exportRoute, true)
circuit(townRoute, false)
powerFootings.push(...piers)
for (const { x, y, side } of switchyards) {
  const axis = x - side * 2.11
  member([axis, y - 1.7, 3.72], [axis, y + 1.7, 3.72], .36, 'transformer')
}

// Keep the sweep in time order. Within one instant a live wire takes
// precedence over a glancing hit on the pole or crossarm that carries it.
for (const local of bins.values())
  local.sort((a, b) => Number(b.kind === 'power line') - Number(a.kind === 'power line'))

export function inPowerClearing(x: number, y: number, top: number) {
  for (const p of standby) {
    const extra = p.batteryBank ? 2.2 * p.size : 0
    if (x > p.x - 4 && x < p.x + 4 + extra && y > p.y - (p.batteryBank ? 7 : 4) && y < p.y + 6) return true
  }
  for (const p of switchyards) if (Math.abs(x - p.x) < 10 && Math.abs(y - p.y) < 8) return true
  const local = nearGrid(x, y)
  if (!local) return false
  for (const { a, b } of local) {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    if (top + 2 > a[2] + (b[2] - a[2]) * t && (x - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2 < 3.4 ** 2)
      return true
  }
  return false
}
