import { local, worldPoint } from './buildings/axes.ts'
import type { XY } from './buildings/interiors.ts'
import { walkAt } from './buildings/walking.ts'
import { openWalk } from './commute.ts'
import { trail, type Journey } from './errands.ts'
import type { Flight } from './flight.ts'

type Walker = Flight['staff'][number]
type Frame = XY & { c: number; s: number }
type Obstacle = Frame & { front: number; back: number; width: number }
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
const along = (p: XY, o: Frame) => (p.x - o.x) * o.c + (p.y - o.y) * o.s
const across = (p: XY, o: Frame) => (p.y - o.y) * o.c - (p.x - o.x) * o.s
const offset = (o: Frame, x: number, y: number) => ({ x: o.x + o.c * x - o.s * y, y: o.y + o.s * x + o.c * y })

function canPass(a: Walker, j: Journey, way: XY[], end: XY) {
  if (j.inside) {
    const lot = j.inside,
      floor = walkAt(lot)(j.level)
    let prior = local(lot, a.x, a.y)
    for (const q of [...way, end]) {
      const next = local(lot, q.x, q.y)
      if (!floor.clear(next) || !floor.direct(prior, next)) return false
      prior = next
    }
  } else {
    let prior = { x: a.x, y: a.y, z: a.z }
    for (const q of [...way, end]) {
      const next = trail(q.x, q.y, prior.z)
      if (!openWalk(prior, next)) return false
      prior = next
    }
  }
  return true
}

// Let a person already heading through the same doorway lead. Holding
// a little distance here keeps two people off the same stair tread.
export function walkingPace(f: Flight, a: Walker, dx: number, dy: number, pace: number) {
  for (const b of f.staff) {
    const x = b.x - a.x,
      y = b.y - a.y
    if (
      b === a ||
      Math.abs(x) > 1.6 ||
      Math.abs(y) > 1.6 ||
      Math.abs(b.z - a.z) > 1.14 ||
      b.trip?.inside !== a.trip?.inside
    )
      continue
    const lead = x * dx + y * dy
    if (lead <= 0.08 || Math.abs(y * dx - x * dy) > 0.63) continue
    const along = b.vx * dx + b.vy * dy
    const leaving =
      b.trip && b.trip.wait > 0 && b.trip.wait < 1.5 && !b.trip.deferred && b.trip.company !== 'waiting'
    if (along > 0.14 || leaving) pace = Math.min(pace, Math.max(0, along + (lead - 0.94) * 3.3))
    // When two routes meet, let whoever is already crossing take
    // the step. Braking early avoids a sudden sidestep at the corner.
    const cross = b.vy * dx - b.vx * dy
    if (Math.abs(cross) > 0.34) {
      const t = (x * dy - y * dx) / cross
      if (t > -0.18 && t < 0.8 && lead + along * t > 0 && lead + along * t > pace * t - 0.03)
        pace = Math.min(pace, Math.max(0, (lead + along * t - 0.72) * 3.2))
    }
  }
  return pace
}

// Two people can share a narrow aisle if *both* step to their right.
// Try the middle of the aisle as well as their current line. A path
// hugging a shelf can leave all the available room on one side.
function shareAisle(a: Walker, b: Walker, j: Journey, dx: number, dy: number, u: number, side: number) {
  const other = b.trip!
  const target = other.path[other.next]
  if (!target || other.wait || other.passing?.length || other.stairs !== undefined || u < 0.76) return
  const at = (x: number, y: number) => ({ x: a.x + dx * x - dy * y, y: a.y + dy * x + dx * y })
  for (const shift of [0, 0.15, -0.15, 0.3, -0.3, 0.4, -0.4]) {
    const centre = shift + 0.5 * side
    const one = [at(u - 0.42, centre + 0.344), at(u + 0.42, centre + 0.344)]
    const two = [at(u + 0.42, centre - 0.344), at(u - 0.42, centre - 0.344)]
    if (!canPass(a, j, one, j.path[j.next]) || !canPass(b, other, two, target)) continue
    j.passing = one
    other.passing = two
    return true
  }
}

// Opposing walks around the same blind corner need two lines all the
// way *through* the bend. If both aim for the shared turn, the second
// one steps straight back into the first as soon as the aisle clears.
function shareCorner(a: Walker, b: Walker, j: Journey) {
  const other = b.trip!
  if (other.wait || other.stairs !== undefined || other.passing?.length) return
  const turn = j.path[j.next],
    back = other.path[other.next]
  const exit = j.path[j.next + 1],
    entry = other.path[other.next + 1]
  if (
    !back ||
    !exit ||
    !entry ||
    turn.wait ||
    back.wait ||
    turn.stairs !== undefined ||
    back.stairs !== undefined ||
    entry.lot !== j.inside ||
    exit.lot !== j.inside ||
    distance(turn, back) > 0.08
  )
    return
  const axis = (p: XY) => {
    const x = p.x - turn.x,
      y = p.y - turn.y
    if (Math.abs(x) > 1.28 && Math.abs(y) < 0.35) return { x: Math.sign(x), y: 0 }
    if (Math.abs(y) > 1.28 && Math.abs(x) < 0.35) return { x: 0, y: Math.sign(y) }
  }
  const u = axis(entry),
    v = axis(exit)
  if (!u || !v || u.x * v.x + u.y * v.y !== 0) return
  const at = (x: number, y: number) => ({ x: turn.x + u.x * x + v.x * y, y: turn.y + u.y * x + v.y * y })
  if (distance(a, at(1.4, 0)) > 0.88 || distance(b, at(0, 1.4)) > 0.88) return
  const inner = [at(0.92, 0), at(0, 0), at(0, 0.92)]
  if (!canPass(a, j, inner, exit)) return
  for (const s of [0.66, 0.58, 0.51]) {
    const outer = [at(-s, 0.91), at(-s, -s * 0.53), at(-s * 0.53, -s), at(0.91, -s)]
    if (!canPass(b, other, outer, entry)) continue
    j.next++
    other.next++
    j.passing = inner
    other.passing = outer
    return true
  }
}

// Avoid the other person a couple of steps ahead. Commit to passing
// on the right so two people walking towards each other don't dance
// from side to side. In a shop respect the real shelves and counter.
export function passWalker(f: Flight, a: Walker, j: Journey, dx: number, dy: number, remaining: number) {
  if (j.stairs !== undefined || remaining < 0.27) return
  for (const b of f.staff) {
    if (
      b === a ||
      Math.abs(b.x - a.x) > 2.55 ||
      Math.abs(b.y - a.y) > 2.55 ||
      Math.abs(b.z - a.z) > 1.42 ||
      b.trip?.inside !== j.inside
    )
      continue
    const x = b.x - a.x,
      y = b.y - a.y
    const gap = x * dx + y * dy
    if (gap < 0.22 || gap > Math.min(remaining + 0.5, 2.55)) continue
    if (j.inside && shareCorner(a, b, j)) return
    const angle = b.vx * dx + b.vy * dy
    if (angle > a.speed - 0.14 && angle > 0) continue
    if (
      j.inside &&
      angle < -b.speed * 0.97 &&
      Math.abs(y * dx - x * dy) < 0.54 &&
      gap < remaining &&
      shareAisle(a, b, j, dx, dy, gap * 0.5, y * dx - x * dy)
    )
      return
    const relative = Math.min(0.99, gap / Math.max(0.2, 1.43 - angle))
    const side = (y + b.vy * relative) * dx - (x + b.vx * relative) * dy
    if (Math.abs(side) > 0.7 || (Math.abs(b.vy * dx - b.vx * dy) > 0.72 && !j.door)) continue
    const dest = j.path[j.next]
    let next = j.next
    if (distance(dest, b) < 0.8 && !b.speed) {
      const after = j.path[next + 1]
      if (!after || dest.action || dest.climb || dest.cab || dest.stairs !== undefined || after.lot !== dest.lot)
        continue
      next++
    }
    const target = j.path[next]
    const meeting = Math.min(gap, Math.max(0.48, 1.52 * relative))
    const preferred = side > 0.22 ? -1 : 1
    for (const sign of [preferred, -preferred]) {
      const across = side + sign * (angle < -0.1 ? 0.72 : 0.88)
      const via = (u: number) => ({ x: a.x + dx * u - dy * across, y: a.y + dy * u + dx * across })
      const way = [via(Math.max(0.12, meeting - 0.58)), via(meeting + 0.62)]
      // A short alcove in a furnished room can fit a single side
      // step even when the usual two-stride passing line won't fit.
      if (canPass(a, j, way, target)) j.passing = way
      else if (j.inside && canPass(a, j, [via(meeting)], target)) j.passing = [via(meeting)]
      else continue
      j.next = next
      return
    }
    if (j.inside && !b.speed && b.trip?.wait && b.trip.wait > 1.55) {
      const lot = j.inside
      const path = walkAt(lot)(j.level).route(
        local(lot, a.x, a.y),
        local(lot, target.x, target.y),
        0.15,
        local(lot, b.x, b.y),
      )
      if (path.length > 1) {
        j.next = next
        j.passing = path.slice(0, -1).map((p) => worldPoint(lot, p.x, p.y))
        return
      }
    }
  }
}

function blocks(p: XY, o: Obstacle) {
  return along(p, o) > o.back && along(p, o) < o.front && Math.abs(across(p, o)) < o.width
}

// The waiting distance leaves room for people to turn around. The
// smaller inner margin protects the actual skids, cabin and tail.
export function landingLane(f: Flight, x: number, y: number, inner = false) {
  const dx = x - f.x, dy = y - f.y
  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) return false
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const u = dx * c + dy * s, v = Math.abs(dy * c - dx * s)
  if (inner) return u > f.aircraft.tail - .55 && u < f.aircraft.nose + .38 &&
    v < (u < f.aircraft.aft - .38 ? .88 : 1.52)
  return u > -7.7 && u < 3.5 && v < (u < -2.4 ? 1.2 : 2.2)
}

// Step to the nearest clear side, or past the nose if that's closer.
// Check the whole route, including the people sharing this landing site.
export function stepClear(f: Flight, a: Walker) {
  const ship = { x: f.x, y: f.y, c: Math.cos(f.yaw), s: Math.sin(f.yaw) }
  const u = along(a, ship), v = across(a, ship)
  const side = u < -2.7 ? 1.58 : 2.55
  const spots = [offset(ship, u, side), offset(ship, u, -side),
    offset(ship, 3.86, v), offset(ship, -8.06, v)]
  spots.sort((p, q) => distance(p, a) - distance(q, a))
  for (const p of spots) {
    const length = distance(a, p)
    if (length > 3.8 || !openWalk(a, trail(p.x, p.y, a.z), f.parking, true)) continue
    const dx = (p.x - a.x) / length, dy = (p.y - a.y) / length
    if (f.staff.some(b => {
      if (b === a || Math.abs(b.z - a.z) > 1.7) return false
      const x = b.x - a.x, y = b.y - a.y
      const t = Math.max(0, Math.min(length, x * dx + y * dy))
      return Math.hypot(x - t * dx, y - t * dy) < .65
    })) continue
    return p
  }
}
function outsideSegment(a: XY, b: XY, o: Obstacle) {
  const ax = along(a, o),
    ay = across(a, o),
    dx = along(b, o) - ax,
    dy = across(b, o) - ay
  const clip = (s: number, d: number, l: number, h: number) => {
    if (Math.abs(d) < 0.00001) return s < l || s > h ? [2, 2] : [0, 1]
    return d > 0 ? [(l - s) / d, (h - s) / d] : [(h - s) / d, (l - s) / d]
  }
  const [x1, x2] = clip(ax, dx, o.back, o.front),
    [y1, y2] = clip(ay, dy, -o.width, o.width)
  return Math.max(0, x1, y1) >= Math.min(1, x2, y2)
}

// Leave by the nearest side if a moving obstacle has already entered
// the extra walking clearance. Don't escape through the other side.
function avoids(a: XY, b: XY, o: Obstacle) {
  if (!blocks(a, o)) return outsideSegment(a, b, o)
  const x = along(a, o),
    y = across(a, o)
  const gap = Math.min(o.front - x, x - o.back, o.width - Math.abs(y))
  if (gap === o.front - x) return along(b, o) > o.front
  if (gap === x - o.back) return along(b, o) < o.back
  return Math.sign(y) * across(b, o) > o.width
}

// A stopped truck can be nose to nose with a second one, and either
// one may have stopped on a bend the walker was trying to reach.
function detour(a: Walker, j: Journey, objects: Obstacle[]) {
  if (!objects.length) return
  let i = j.next
  while (i < j.path.length && objects.some((o) => blocks(j.path[i], o))) {
    const p = j.path[i]
    if (p.action || p.crossing || p.lot || p.climb || p.cab) return
    i++
  }
  const end = j.path[i]
  if (!end) return
  if (i === j.next && !j.passing?.length && objects.every((o) => outsideSegment(a, end, o))) return
  const points: XY[] = [a, end]
  for (const o of objects)
    for (const x of [o.back - 0.33, o.front + 0.33])
      for (const y of [-o.width - 0.33, o.width + 0.33]) {
        const point = offset(o, x, y)
        if (!objects.some((o) => blocks(point, o))) points.push(point)
      }
  const bends = clearBends(points, (p, q) => objects.every((o) => avoids(p, q, o)) &&
    openWalk(trail(p.x, p.y, a.z), trail(q.x, q.y, a.z)))
  if (bends) {
    j.passing = bends
    j.next = i
  }
}

// The first two points are the start and finish. Test the other corners
// only as needed, returning just the intervening bends on the shortest walk.
export function clearBends<T extends XY>(points: T[], open: (a: T, b: T) => boolean) {
  const end = points[1]
  const via = points.map(() => -1)
  const cost = points.map(() => Infinity)
  const todo = new Set([0])
  cost[0] = 0
  while (todo.size) {
    let best = -1,
      score = Infinity
    for (const index of todo) {
      const length = cost[index] + distance(points[index], end)
      if (length < score) {
        score = length
        best = index
      }
    }
    if (best === 1) {
      const path: T[] = []
      for (let index = via[1]; index > 0; index = via[index]) path.push(points[index])
      return path.reverse()
    }
    todo.delete(best)
    const p = points[best]
    for (let n = 1; n < points.length; n++) {
      const q = points[n],
        length = cost[best] + distance(p, q)
      if (length >= cost[n] || !open(p, q)) continue
      cost[n] = length
      via[n] = best
      todo.add(n)
    }
  }
}

export function goAround(f: Flight, a: Walker, j: Journey) {
  if (j.inside || !j.path[j.next]) return
  const nearby: Obstacle[] = []
  const load = f.cargo ?? f.stagedCargo
  if (load && Math.abs(a.z - load.z) < 1.75 && distance(a, load) < 12)
    nearby.push({ x: load.x, y: load.y, c: 1, s: 0, back: -1.58, front: 1.58, width: 1.18 })
  const p = f.pilot
  if (p.mode === 'walking' && p.speed < 0.24 && Math.abs(a.z - p.z) < 1.7 && distance(a, p) < 9)
    nearby.push({ x: p.x, y: p.y, c: 1, s: 0, back: -1, front: 1, width: 1 })
  const d = f.truck
  if (Math.abs(d.speed) < 0.24 && Math.abs(d.z - a.z) < 1.7 && distance(d, a) < 11)
    nearby.push({ x: d.x, y: d.y, c: d.c, s: d.s, back: -3, front: 3, width: 1.74 })
  if (f.parking?.mask)
    for (const car of f.parking.moved) {
      if (Math.abs(a.z - car.z) > 1.7 || distance(car, a) > car.length / 2 + 9) continue
      const front = car.length / 2 + 0.58
      nearby.push({ x: car.x, y: car.y, c: car.c, s: car.s, back: -front, front, width: car.width + 0.57 })
    }
  if (f.z - a.z < 2.3 && distance(f, a) < 15) {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw)
    // The tail boom is narrower than the cabin. Match the two walking
    // clearances, including when the pedestrian is already beside it.
    nearby.push({ x: f.x, y: f.y, c, s, back: -7.75, front: -2.39, width: 1.25 })
    nearby.push({ x: f.x, y: f.y, c, s, back: -2.45, front: 3.6, width: 2.27 })
  }
  detour(a, j, nearby)
}
