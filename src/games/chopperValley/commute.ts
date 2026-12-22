import { local } from './buildings/axes.ts'
import { landing, walkAt } from './buildings/walking.ts'
import { localPoint, roomWalk, trail, visit, type Point } from './errands.ts'
import type { Flight } from './flight.ts'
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
export function openWalk(a: Point, b: Point, parking?: Flight['parking']) {
  const n = Math.ceil(separation(a, b) / 0.22)
  let z = a.z
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      y = a.y + ((b.y - a.y) * i) / n
    const h = walkingHeight(x, y, z, parking, 0.27)
    // A zero deck means no obstacle, even below the airfield datum.
    if (
      Math.abs(h - z) > 0.31 ||
      h <= waterLevel(x) + 0.02 ||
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
  if (!node) throw Error('No path to ' + p.x + ', ' + p.y)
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
  for (let node: Node | undefined = end; node; node = previous.get(node)) path.push(node.point)
  return path.reverse()
}
function outdoors(a: Point, b: Point) {
  if (separation(a, b) < 10 && openWalk(a, b)) return []
  const start = join(a),
    end = join(b)
  const path = between(start.node, end.node)
  if (start.turn) path.unshift(start.turn)
  if (end.turn) path.push(end.turn)
  // Keep the important points (a kerb, stair, ladder, or door) even
  // when a traveller starts partway along a segment of the path.
  const skip = (p: Point, via: Point, next: Point) =>
    !via.lot &&
    !via.climb &&
    !via.crossing &&
    (separation(p, via) < 0.06 ||
      (next && !next.climb && separation(p, next) < separation(via, next) && openWalk(p, next)))
  if (path.length && skip(a, path[0], path[1])) path.shift()
  if (path.length && skip(b, path.at(-1)!, path.at(-2)!)) path.pop()
  return path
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
  const a = entrance(from),
    b = entrance(to)
  return [...a.slice().reverse(), ...outdoors(a[0], b[0]), ...b]
}
