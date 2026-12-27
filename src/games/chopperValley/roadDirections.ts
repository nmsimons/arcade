import { tunnel } from './blackwood.ts'
import type { XY } from './buildings/interiors.ts'
import { lanes, throughRoads, trunk, trunkLaneOffset } from './roadSurvey.ts'

type Node = XY & { lane: number[][]; links: Node[] }
type Step = { at: Node; next?: Step; left: number }
type Driver = XY & { c: number; s: number; speed: number }
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

function nearest(nodes: Node[], p: XY, except?: number[][], car?: Driver, last?: Step) {
  const before = last && distance(p, last.at) < 6 ? last : undefined
  const leaving = before && ahead(before, 9).lane
  let best: Node | undefined, gap = Infinity
  for (const n of nodes) {
    let d = (p.x - n.x) ** 2 + (p.y - n.y) ** 2
    if (d >= gap || n.lane === except) continue
    // Passing a side street in the outside lane isn't a turn into it.
    if (car && d < 36) {
      const dx = n.links[0].x - n.x, dy = n.links[0].y - n.y
      d += 9 * (car.c * dy - car.s * dx) ** 2 / Math.max(.001, dx * dx + dy * dy)
      if (before && n.lane !== before.at.lane && n.lane !== leaving) d += 16
    }
    if (d < gap) {
      gap = d
      best = n
    }
  }
  return best!
}

// Follow the same surveyed curves as the tire tracks. Join only at lane
// ends, so adjacent driveways and the bends up to the cabin stay separate.
function roads() {
  const nodes: Node[] = [], ends: Node[] = []
  function link(a: Node, b: Node) {
    if (a.links.includes(b)) return
    a.links.push(b)
    b.links.push(a)
  }
  for (const lane of lanes) {
    let prev: Node | undefined
    const line = lane === trunk ? [...lane, [tunnel.x, tunnel.back]] : lane
    for (const [x, y] of line) {
      const from = prev
      const steps = from ? Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / 2)) : 1
      for (let i = 1; i <= steps; i++) {
        const at: Node = { x, y, lane, links: [] }
        if (from && i < steps) {
          at.x = from.x + (x - from.x) * i / steps
          at.y = from.y + (y - from.y) * i / steps
        }
        if (prev) link(prev, at)
        else ends.push(at)
        nodes.push(at)
        prev = at
      }
    }
    ends.push(prev!)
  }
  for (const end of ends) {
    const join = nearest(nodes, end, end.lane)
    if (distance(end, join) <= 2) link(end, join)
  }
  return nodes
}

// A single backwards search gives the next step from every approach,
// including a missed turn. Reuse it until the destination moves.
function directions(stop: Node) {
  const steps = new Map<Node, Step>([[stop, { at: stop, left: 0 }]])
  const open = new Set([stop])
  while (open.size) {
    let first: Step | undefined
    for (const n of open) {
      const step = steps.get(n)!
      if (!first || step.left < first.left) first = step
    }
    const next = first!
    open.delete(next.at)
    for (const n of next.at.links) {
      const left = next.left + distance(n, next.at)
      if (left >= (steps.get(n)?.left ?? Infinity)) continue
      steps.set(n, { at: n, next, left })
      open.add(n)
    }
  }
  return steps
}

function ahead(step: Step, meters: number) {
  const until = step.left - meters
  while (step.next && step.left > until) step = step.next
  return step.at
}

function maneuver(start: Step, car: Driver) {
  const first = ahead(start, 5)
  const dx = first.x - start.at.x, dy = first.y - start.at.y
  if (car.c * dx + car.s * dy < -.7 * Math.hypot(dx, dy)) return { cue: 'Turn around', gap: 0 }
  for (let step = start; step.next; step = step.next) {
    const gap = start.left - step.left
    if (gap > (throughRoads.has(start.at.lane) ? 80 : 35)) break
    if (step.next.at.lane === step.at.lane || step.next.left < 3) continue
    const before = ahead(start, gap - 6), after = ahead(step.next, 6)
    const x = gap < 3 ? car.c : step.at.x - before.x
    const y = gap < 3 ? car.s : step.at.y - before.y
    const u = after.x - step.next.at.x, v = after.y - step.next.at.y
    const turn = Math.atan2(x * v - y * u, x * u + y * v)
    if (Math.abs(turn) < .62) continue
    const cue = gap <= 8 ? turn > 0 ? 'Turn right' : 'Turn left' :
      (turn > 0 ? 'Right' : 'Left') + ' in ' + Math.round(gap) + ' m'
    return { gap, cue }
  }
}

let network: Node[] | undefined
const routes = new WeakMap<Driver, { goal: XY; stop: Node; steps: Map<Node, Step>; last?: Step }>()
export function roadDirections(car: Driver, goal: XY) {
  if (distance(car, goal) < 7) return
  const nodes = network ??= roads()
  let route = routes.get(car)
  if (!route || distance(goal, route.goal) > 3) {
    const stop = nearest(nodes, goal)
    if (distance(stop, goal) > 36) return
    route = { goal: { x: goal.x, y: goal.y }, stop, steps: directions(stop) }
    routes.set(car, route)
  }
  const at = nearest(nodes, car, undefined, car, route.last), start = route.steps.get(at)
  route.last = start
  if (!start || start.left < 4) return
  const offset = distance(at, car), end = distance(route.stop, goal)
  const meters = offset + start.left + end
  if (offset > 6) {
    if (offset > 48 || distance(car, goal) < offset + end + 7) return
    return { aim: at, cue: 'Join road', meters }
  }
  const speed = Math.abs(car.speed)
  const turn = maneuver(start, car)
  // Announce a junction early, but don't point across the curb or the
  // divider between adjacent driveways while the car is still approaching.
  const lead = Math.min(throughRoads.has(at.lane) ? 24 : 11, 7 + speed * .68, turn ? Math.max(4, turn.gap) : Infinity)
  const next = ahead(start, lead)
  // Follow the same right-hand lane as traffic through the bend onto
  // the bridge. Carrying a wide approach forward can aim at a rail.
  if (at.lane === trunk && next.lane === trunk) {
    const dx = next.x - at.x, dy = next.y - at.y
    const scale = trunkLaneOffset / Math.max(1, Math.hypot(dx, dy))
    return { aim: { x: next.x - dy * scale, y: next.y + dx * scale }, cue: turn?.cue, meters }
  }
  // Ease back toward the middle of the narrower lanes and driveways.
  const keep = Math.min(1, (throughRoads.has(at.lane) ? 1.4 : .7) / Math.max(.01, offset), start.left / lead)
  const aim = { x: next.x + (car.x - at.x) * keep, y: next.y + (car.y - at.y) * keep }
  return { aim, cue: turn?.cue, meters }
}
