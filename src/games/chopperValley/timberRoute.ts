import type { Site } from './region.ts'

type Point = Pick<Site, 'x' | 'y'>

// Fly south of the first ridge, turn east and follow the snow through
// both saddles. These are bearings, never checkpoints. The same bends
// give the chart, the quote and the wind corridor the actual flying route.
const inbound = [
  { name: 'Ridge approach', x: 668, y: 370, z: 150 },
  { name: 'First ridge', x: 842, y: 465, z: 150 },
  { name: 'Snow pass', x: 1068, y: 376, z: 150 },
  { name: 'North saddle', x: 1146, y: 380, z: 150 },
  { name: 'South turn', x: 1175, y: 413, z: 150 },
  { name: 'Snowfield', x: 1194, y: 493, z: 150 },
  { name: 'High saddle', x: 1212, y: 532, z: 150 },
  { name: 'Timber gap', x: 1266, y: 554, z: 150 },
]
const outbound = [...inbound].reverse()
const inside = (p: Point) => p.x > 1190 && p.y > 540
export const crossesPass = (a: Point, b: Point) => inside(a) !== inside(b)
const inPass = (p: Point) => p.x >= 650 && p.x <= 1310 && p.y >= 320 && p.y <= 570
export const passBearing = (p: Point) => inbound.some(b => b === p)

// Advance just before the turn so a pilot following the bearing can
// round it at cruise speed. Project onto the direction of travel to
// allow a wide turn or a reversal without saving any extra progress.
export function timberBends(from: Point, to: Point) {
  const entering = inside(to)
  if (entering && inside(from)) return []
  if (!entering && !inside(from) && (!inPass(from) || to.x > 700)) return []
  const route = entering ? inbound : outbound
  const next = route.findIndex((bend, i) => {
    // From the pools the last bend is almost due north. Turning west
    // any earlier would cut across the headwall above the trestle.
    if (!entering && i === 0) return from.y > 570 || from.x > 1282
    const a = route[i - 1] ?? bend, b = route[i + 1] ?? bend
    const dx = b.x - a.x, dy = b.y - a.y
    const lead = bend.x < 1100 ? 30 : 16
    return (bend.x - from.x) * dx + (bend.y - from.y) * dy > lead * Math.hypot(dx, dy)
  })
  return next < 0 ? [] : route.slice(next)
}

export function flightPath(stops: Site[]) {
  return stops.flatMap((stop, i) => i && crossesPass(stops[i - 1], stop)
    ? [...(inside(stop) ? inbound : outbound), stop] : [stop])
}

// The instrument shows clearance above the changing terrain. Refer to
// the ceiling instead of asking the pilot to hold a ground-relative height.
export function passHint(bend: Point & { name: string }, altitude: number) {
  const climb = altitude < 146 ? 'Climb to the flight ceiling' : 'Stay high'
  return climb + (bend.x < 900 ? ' · Cross south of the ridge' : ' · Follow the snow to ' + bend.name)
}
