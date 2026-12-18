import { clamp, distance } from '../navigation.ts'
import type { Vector2 } from '../types'
import { order, type Operation } from './operation.ts'
import { level, site, spans, type Region } from './region.ts'
import { streetNetwork } from './streets.ts'

type Junction = Vector2 & { roads: Junction[]; cost: number; next?: Junction }
type Link = [Junction, Junction]

function network(region: Region, east: boolean) {
  const river = level.river
  const bridges = spans
    .filter(([x]) => east || x !== river.east)
    .map(([x, width]) => [x, river.north, x, river.south, width])
  const nodes = new Map<string, Junction>()
  const node = ({ x, y }: Vector2) => {
    const key = Math.round(x * 100) + ',' + Math.round(y * 100)
    if (!nodes.has(key)) nodes.set(key, { x, y, roads: [], cost: Infinity })
    return nodes.get(key)!
  }
  const links: Link[] = streetNetwork([...region.lines, ...bridges]).map(([a, b]) => {
    const u = node(a),
      v = node(b)
    u.roads.push(v)
    v.roads.push(u)
    return [u, v]
  })
  return links
}

// Snap to a road rather than a junction. A single street can stretch for
// several blocks, with the destination partway along it.
function nearest(links: Link[], pos: Vector2) {
  let edge = links[0],
    point = pos,
    best = Infinity
  for (const pair of links) {
    const [a, b] = pair,
      dx = b.x - a.x,
      dy = b.y - a.y
    const fraction = clamp(((pos.x - a.x) * dx + (pos.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1)
    const x = a.x + dx * fraction,
      y = a.y + dy * fraction
    const d = (pos.x - x) ** 2 + (pos.y - y) ** 2
    if (d < best) {
      best = d
      edge = pair
      point = { x, y }
    }
  }
  return { edge, point }
}

// Compute the next turn from each junction only when the orders or the
// bridge change. Driving a different street immediately picks up its route.
function plan(region: Region, east: boolean, goal: Vector2) {
  const links = network(region, east)
  const end = nearest(links, goal)
  const queue = [...end.edge]
  for (const node of queue) node.cost = distance(node, end.point)
  for (const node of queue) {
    for (const neighbor of node.roads) {
      const cost = node.cost + distance(node, neighbor)
      if (cost >= neighbor.cost) continue
      neighbor.cost = cost
      neighbor.next = node
      queue.push(neighbor)
    }
  }
  return (pos: Vector2) => {
    const start = nearest(links, pos)
    if (start.edge === end.edge) return [start.point, end.point]
    const [a, b] = start.edge
    let node: Junction | undefined = a.cost + distance(start.point, a) < b.cost + distance(start.point, b) ? a : b
    if (!Number.isFinite(node.cost)) return []
    const points: Vector2[] = [start.point]
    while (node) {
      points.push(node)
      node = node.next
    }
    points.push(end.point)
    return points
  }
}

const plans = new WeakMap<Region, { key: string; route: ReturnType<typeof plan> }>()
export function destination(target: ReturnType<typeof order>['target']) {
  // Keep leading through the lock gates instead of pointing back at
  // the checkpoint on the north bank while the jeep is crossing.
  return target === 'west' ? { x: level.river.locks, y: level.river.south + 40 } : site(target)
}
export function directions(s: Operation) {
  const { target } = order(s)
  const goal = destination(target)
  const east = s.progress.route === 'east'
  const key = target + east
  let entry = plans.get(s.region)
  if (!entry || entry.key !== key) {
    entry = { key, route: plan(s.region, east, goal) }
    plans.set(s.region, entry)
  }
  return entry.route(s.jeep.pos)
}
