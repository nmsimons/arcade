import { onFreightPaving, tunnel } from './blackwood.ts'
import { onAccess, bridgeGrade } from './riversidePaving.ts'
import { bridge, lanes, throughRoads, turnouts, bridgeToe, highwaySections, trunk, roadEnd } from './roadSurvey.ts'
import { highwayHalfWidth, highwayShoulder, sealEnd, streetLevel } from './townPaving.ts'

// The same centrelines generate the painted wheel tracks. Index segments,
// not vertices, so long straight sections do not develop gaps between samples.
type Segment = {
  x: number
  y: number
  u: number
  v: number
  length2: number
  width: number
  path: number[][]
}
const grid = new Map<number, Segment[]>()
const tarmac = new Map<number, Segment[]>()
const cell = (v: number) => Math.floor(v / 12)
for (const path of [...lanes,...turnouts]) {
  const turning = turnouts.includes(path)
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [a, b] = path[i]
    const u = a - x,
      v = b - y
    const length2 = u * u + v * v
    if (!length2) continue
    const highway = highwaySections.has(path) || (path === trunk && y >= bridgeToe)
    const flare = path === lanes[12] && a > 574
    const width = turning || flare ? 3.54 : throughRoads.has(path) ? highwayHalfWidth : 1.85
    const segment = { x, y, u, v, length2, width, path }
    // Include the approach where the wheel paths merge into a junction.
    const margin = width + 4
    for (let j = cell(Math.min(x, a) - margin); j <= cell(Math.max(x, a) + margin); j++)
      for (let k = cell(Math.min(y, b) - margin); k <= cell(Math.max(y, b) + margin); k++) {
        const key = j * 512 + k
        const bucket = grid.get(key)
        if (bucket) bucket.push(segment)
        else grid.set(key, [segment])
        if (highway && x <= sealEnd) {
          const road = tarmac.get(key)
          if (road) road.push(segment)
          else tarmac.set(key, [segment])
        }
      }
  }
}

export function onDeck(x: number, y: number) {
  return Math.abs(x - bridge.x) <= bridge.width / 2 && Math.abs(y - bridge.y) <= bridge.length / 2
}

function distanceToRoad(x: number, y: number) {
  if (x > sealEnd) return Infinity
  if (y >= roadEnd) return y<=tunnel.end ? (x-tunnel.x)**2 : Infinity
  const segments = tarmac.get(cell(x) * 512 + cell(y))
  if (!segments) return Infinity
  let dist = Infinity
  for(const segment of segments) dist = Math.min(dist, distance2(x, y, segment))
  return dist
}

export function onStreet(x: number, y: number) {
  if (Math.abs(x - bridge.x) <= bridge.width / 2 && y > bridge.y + bridge.length / 2 && y <= bridgeToe) return true
  return onAccess(x, y) || onFreightPaving(x, y) || distanceToRoad(x,y) <= highwayHalfWidth ** 2
}

// A narrow gravel shoulder is graded level with the asphalt. Tyres
// blend over the lip, while an individual boot meets the top exactly.
export const nearPaving = (x:number,y:number) => onAccess(x, y) || distanceToRoad(x,y) <= (highwayShoulder+.42)**2
export function pavementHeight(x: number, y: number, stride=0) {
  const level = y < 36 && x < 40 ? streetLevel * bridgeGrade(x, y) : streetLevel
  if (onAccess(x, y)) return level
  const dist = highwayShoulder - Math.sqrt(distanceToRoad(x,y))
  if (dist>=stride) return level
  if (dist<=-stride) return 0
  const u=.5+.5*dist/stride
  return level*u*u*(3-2*u)
}

function distance2(x: number, y: number, s: Segment) {
  const dx = x - s.x,
    dy = y - s.y
  const t = Math.max(0, Math.min(1, (dx * s.u + dy * s.v) / s.length2))
  return (dx - t * s.u) ** 2 + (dy - t * s.v) ** 2
}

// Fade directional detail over the last few metres of an approach.
// Sample the other road's segments, including T joins between survey nodes.
export function laneWear(path: number[][], x: number, y: number, before?: number[][], after?: number[][]) {
  let clearance = 4
  for (const s of grid.get(cell(x) * 512 + cell(y)) ?? []) {
    if (s.path === path || s.path === before || s.path === after) continue
    clearance = Math.min(clearance, Math.sqrt(distance2(x, y, s)) - s.width)
  }
  const t = Math.max(0, clearance / 4)
  // Main-road traffic wears a continuous path across a side entrance.
  const blend = t * t * (3 - 2 * t)
  return throughRoads.has(path) ? 0.64 + 0.36 * blend : blend
}

// Fraction of tread on soft ground, with a one metre gravel shoulder.
export function verge(x: number, y: number) {
  // Compacted service apron between the hangar, pad and fuel point.
  if (x >= -14 && x <= 17 && Math.abs(y) <= 9) return 0
  if (onAccess(x, y) || onFreightPaving(x, y)) return 0
  const segments = grid.get(cell(x) * 512 + cell(y))
  let grass = 1
  if (segments)
    for (const s of segments) {
      const amount = Math.sqrt(distance2(x, y, s)) - s.width
      if (amount <= 0) return 0
      grass = Math.min(grass, amount)
    }
  return grass
}
