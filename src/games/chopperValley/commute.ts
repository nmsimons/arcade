import { local } from './buildings/axes.ts'
import { landing, walkAt } from './buildings/walking.ts'
import { localPoint, roomWalk, trail, visit, type Point } from './errands.ts'
import type { Flight } from './flight.ts'
import { onVillageRoad, zebra } from './townPaving.ts'
import { waterLevel } from './lake.ts'
import { deckHeight, nearbyTrees, walkingHeight } from './valley.ts'
import { walkingRoutes } from './walkways.ts'
import { stations } from './destinations.ts'
import type { StationId } from './story/stations.ts'

const marks = new Map<StationId, Point>()
export function stationPoint(id: StationId) {
  const known = marks.get(id)
  if (known) return known
  const p = stations[id]
  const mark = p.lot ? localPoint(p.lot, p.level!, p) : trail(p.x, p.y, p.height)
  marks.set(id, mark)
  return mark
}

type Node = { point: Point; links: Map<Node, number> }
const separation = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
function network() {
  const nodes = new Map<string, Node>()
  function node(point: Point) {
    const key = point.x + ',' + point.y
    if (!nodes.has(key)) nodes.set(key, { point, links: new Map() })
    return nodes.get(key)!
  }
  for (const route of walkingRoutes()) {
    let previous: Node | undefined
    for (const point of route) {
      const next = node(point)
      if (previous && previous !== next) {
        const d = separation(previous.point, point)
        previous.links.set(next, d)
        // Climb up the cracks, walk back down the switchbacks.
        if (typeof point.climb !== 'number' || previous.point.climb !== point.climb) next.links.set(previous, d)
      }
      previous = next
    }
  }
  return [...nodes.values()]
}
let junctions: Node[] | undefined
type Entrance = { node: Node; turn?: Point }
const links = new WeakMap<Point, Entrance>()
// The final few metres from a path to a veranda or a parked helicopter
// must also be clear. Never cut straight across a building or the water.
export function openWalk(a: Point, b: Point, parking?: Flight['parking'], avoidRoad = false) {
  const n = Math.ceil(separation(a, b) / 0.22)
  let z = a.z
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      y = a.y + ((b.y - a.y) * i) / n
    const h = walkingHeight(x, y, z, parking, 0.27)
    // A zero deck means no obstacle, even below the airfield datum.
    if (
      (avoidRoad && onVillageRoad(x, y)) ||
      Math.abs(h - z) > 0.31 ||
      h <= waterLevel(x, y) + 0.02 ||
      deckHeight(x, y, 0.32, true, parking) > Math.max(0, h + 0.29) ||
      nearbyTrees(x, y).some((t) => (x - t.x) ** 2 + (y - t.y) ** 2 < 0.62 ** 2)
    )
      return false
    z = h
  }
  return Math.abs(z - b.z) < 0.31
}
function join(p: Point) {
  const known = links.get(p)
  if (known) return known
  const nodes = (junctions ??= network())
  const nearest = nodes
    .filter(({ point: q }) => Math.abs(q.x - p.x) < 55 && Math.abs(q.y - p.y) < 55)
    .sort((a, b) => separation(p, a.point) - separation(p, b.point))
  if (!nearest.length) return
  let node = nearest.find(({ point: q }) => openWalk(p, q))
  let turn
  // An actual cabin exit can be behind a fence, a shed or the pump.
  // Search outwards for a clear bend, without adding temporary points
  // to the shared paths or running the search again on every step.
  if (!node) {
    outer: for (const distance of [1.3, 3, 6, 10, 15, 21])
      for (let i = 0; i < 24; i++) {
        const angle = (i * Math.PI) / 12
        const corner = trail(p.x + Math.cos(angle) * distance, p.y + Math.sin(angle) * distance, p.z)
        if (!openWalk(p, corner)) continue
        node = nearest.find(({ point: q }) => openWalk(corner, q))
        if (node) {
          turn = corner
          break outer
        }
      }
  }
  if (!node) return
  const link = { node, turn }
  links.set(p, link)
  return link
}

// Search only when the destination changes. This is a sparse network
// of hundreds of junctions, not a grid covering the whole valley.
function between(start: Node, end: Node) {
  const previous = new Map<Node, Node>()
  const distance = new Map([[start, 0]])
  const next = new Map([[start, 0]])
  while (next.size) {
    let at: Node | undefined,
      best = Infinity
    for (const [node, cost] of next)
      if (cost < best) {
        at = node
        best = cost
      }
    if (!at || at === end) break
    next.delete(at)
    for (const [via, length] of at.links) {
      const cost = distance.get(at)! + length
      if (cost >= (distance.get(via) ?? Infinity)) continue
      distance.set(via, cost)
      previous.set(via, at)
      next.set(via, cost + separation(via.point, end.point))
    }
  }
  const path: Point[] = []
  if (start !== end && !previous.has(end)) return
  for (let node: Node | undefined = end; node; node = previous.get(node)) path.push(node.point)
  return path.reverse()
}
// Use the surveyed walk for long journeys. Within a yard, take the
// longest clear stride towards the destination instead of walking back
// to a junction just to turn around. Preserve each side of a crossing,
// every ladder and the points that lead through a building.
function acrossYard(a: Point, b: Point) {
  return Math.abs(a.z - b.z) < .55 && separation(a, b) <= 26 && openWalk(a, b, undefined, true)
}

function simplify(path: Point[]) {
  const walk: Point[] = []
  let start = 0
  while (start < path.length - 1) {
    const a = path[start]
    let last = start + 1
    for (let i = last; i < path.length - 1; i++) {
      const p = path[i]
      if (p.crossing || p.climb || p.lot || p.cab || separation(a, p) > 28) break
      last = i + 1
    }
    while (last > start + 1 && !acrossYard(a, path[last])) last--
    if (last < path.length - 1) walk.push(path[last])
    start = last
  }
  return walk
}

// A vehicle can park off the surveyed network. Offer its passenger
// the same bends around buildings as a regular walk, when reachable.
export function outdoorBends(a: Point, b: Point) {
  if (acrossYard(a, b)) return []
  const start = join(a),
    end = join(b)
  if (!start || !end) return
  const path = between(start.node, end.node)
  if (!path) return
  if (start.turn) path.unshift(start.turn)
  if (end.turn) path.push(end.turn)
  return simplify([a, ...path, b])
}

// A long, open walk can wander half a step. Vary the line by location
// and direction so the return walk and a restored save are repeatable.
function openStretch(a: Point, b: Point) {
  if (a.lot || b.lot || a.cab || b.cab || a.climb || b.climb || (a.crossing && b.crossing)) return
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy)
  if (length < 5 || Math.abs(a.z - b.z) > .55) return
  const bias = Math.sin(a.x * .73 + a.y * 1.21 + b.x * .38 + b.y * .51)
  const width = Math.min(.48, length * .048) * (.7 + .3 * Math.abs(bias))
  const points: Point[] = []
  for (let i = 1; i < 6; i++) {
    const t = i / 6
    const side = (bias < 0 ? -width : width) * Math.sin(Math.PI * t) ** 2 / length
    const p = trail(a.x + t * dx - side * dy, a.y + t * dy + side * dx, a.z)
    if (!acrossYard(points.at(-1) ?? a, p)) return
    points.push(p)
  }
  if (acrossYard(points.at(-1)!, b)) return points
}

// Plan once, keeping the surveyed line wherever a curve would clip
// furniture, cross a road or leave the walking surface.
export function roundTurns(path: Point[]) {
  if (path.length < 2) return path
  const result = [path[0]]
  for (let i = 1; i < path.length; i++) {
    const bend = i + 1 < path.length ? turn(path[i - 1], path[i], path[i + 1]) : undefined
    const stretch = openStretch(result.at(-1)!, bend?.[0] ?? path[i])
    if (stretch) result.push(...stretch)
    if (bend) result.push(...bend)
    else result.push(path[i])
  }
  return result
}

function turn(a: Point, b: Point, c: Point) {
  if (b.action || b.wait || b.chair || [a, b, c].some(p =>
    p.stairs !== undefined || p.cab || p.climb || (b.lot && p.lot && (p.lot !== b.lot || p.level !== b.level))
  )) return
  const doorway = b.lot && (!a.lot || !c.lot)
  if (doorway && b.level) return
  // Finish turning before the kerb. Only the straight between the
  // two approaches can claim the crossing or yield to a car.
  if (b.crossing && !!a.crossing === !!c.crossing) return
  const limit = b.crossing ? Math.abs(b.y - zebra.y) - zebra.approach - .15 : b.lot ? .95 : 2.35
  const dx = a.x - b.x, dy = a.y - b.y, ex = c.x - b.x, ey = c.y - b.y
  const entry = Math.hypot(dx, dy), exit = Math.hypot(ex, ey)
  const radius = Math.min(entry * .45, exit * .45, limit)
  if (radius < .22 || (dx * ex + dy * ey) / (entry * exit) < -.94) return
  const lot = b.lot, floor = lot && walkAt(lot)(b.level ?? 0)
  for (const reach of [radius, radius * .65, radius * .32, radius * .16]) {
    if (reach < .08) break
    const bend: Point[] = []
    const steps = reach > .8 ? 8 : 4
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const u = (1 - t) ** 2 * reach / entry, v = t * t * reach / exit
      const x = b.x + dx * u + ex * v, y = b.y + dy * u + ey * v
      const p = lot ? localPoint(lot, b.level ?? 0, local(lot, x, y)) : trail(x, y, b.z)
      const prev = bend.at(-1)
      if (lot && floor) {
        const here = local(lot, x, y)
        if (!floor.clear(here) || (prev && !floor.direct(local(lot, prev.x, prev.y), here))) break
        if (doorway && prev && !acrossYard(prev, p)) break
      } else if (prev && !acrossYard(prev, p)) break
      if (b.crossing && i === (a.crossing ? 0 : steps)) p.crossing = true
      bend.push(p)
    }
    if (bend.length === steps + 1) return bend
  }
}

const entries = new WeakMap<Point, Point[]>()
function entrance(p: Point) {
  if (!p.lot) return [p]
  if (!entries.has(p)) {
    const path = visit(p.lot, p.level ?? 0, local(p.lot, p.x, p.y))
    path[path.length - 1] = p
    entries.set(p, path)
  }
  return entries.get(p)!
}
function indoors(from: Point, to: Point): Point[] {
  const lot = from.lot!,
    level = from.level ?? 0
  const start = local(lot, from.x, from.y),
    end = local(lot, to.x, to.y)
  if (level === to.level) return roomWalk(lot, level, start, end)
  if (level > to.level!) return indoors(to, from).reverse()
  // Join the stairs at the lower landing. Going via the front door
  // would send a shopkeeper outside on the way up to their own flat.
  const path = entrance(to)
  const index = path.findIndex((p) => p.stairs === level)
  return [...roomWalk(lot, level, start, landing(walkAt(lot)(level).floor, 1)), ...path.slice(index)]
}
export function commute(from: Point, to: Point): Point[] {
  if (separation(from, to) < 0.001) return [to]
  if (from.lot && from.lot === to.lot) return indoors(from, to)
  // The loading bay is behind Dispatch. Keep the front aisle and
  // the narrow turn onto the parcel bench free on both legs.
  const worker = from.lot ? from : to
  const yard = from.lot ? to : from
  const cases = stations.cases
  if (worker.lot === stations.manifest.lot && worker.level === 0 && yard.x === cases.x && yard.y === cases.y) {
    const lot = worker.lot!
    const path = roomWalk(lot, 0, local(lot, worker.x, worker.y), walkAt(lot)(0).floor.rear)
    const bends = outdoorBends(path.at(-1)!, yard)
    if (bends) {
      path[0] = worker
      path.push(...bends, yard)
      return from.lot ? path : path.reverse()
    }
  }
  const a = entrance(from),
    b = entrance(to)
  const bends = outdoorBends(a[0], b[0])
  if (!bends) throw Error('No path from ' + from.x + ', ' + from.y + ' to ' + to.x + ', ' + to.y)
  return [...a.slice().reverse(), ...bends, ...b]
}
