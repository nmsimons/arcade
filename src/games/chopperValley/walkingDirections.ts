import { local, worldPoint } from './buildings/axes.ts'
import { exitGoal } from './buildings/exitGoal.ts'
import type { XY } from './buildings/interiors.ts'
import type { Lot } from './buildings/inventory.ts'
import { inside, landing, walkAt } from './buildings/walking.ts'
import { openWalk, outdoorBends } from './commute.ts'
import type { Point } from './errands.ts'
import type { Flight } from './flight.ts'
import type { Goal } from './goals.ts'

type Destination = Goal['site'] & Pick<Goal, 'door' | 'subject' | 'vehicles'>
type Walk = { from: XY; to: XY; path: XY[] }
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

// Use the same doors and stairs as the glowing interaction marker. A
// destination on a desk or a cot can only be approached up to its edge.
const rooms = new WeakMap<Flight, Walk & { lot: Lot; level: number }>()
function indoors(f: Flight, lot: Lot, goal: Destination) {
  const level = f.rooms!.level, nav = walkAt(lot, f.day)(level)
  const from = local(lot, f.pilot.x, f.pilot.y)
  let to = local(lot, goal.x, goal.y)
  let cue: string | undefined
  const here = inside(nav.floor, to)
  const floor = here ? Math.round((goal.z - lot.z) / nav.floor.height) : 0
  if (floor !== level && nav.floor.stair) {
    const dir = Math.sign(floor - level)
    to = landing(nav.floor, dir)
    cue = dir > 0 ? 'Upstairs' : 'Downstairs'
    if (distance(from, to) < .7 || f.pilot.tread?.(f.pilot.x, f.pilot.y)) {
      const far = landing(nav.floor, -dir)
      return { aim: worldPoint(lot, far.x, far.y), cue }
    }
  } else if (!here) {
    const exit = exitGoal(f, goal)?.exit
    if (!exit) return
    to = { x: exit.x, y: exit.y + Math.sign(exit.y) * .65 }
    cue = 'Exit'
  }
  let walk = rooms.get(f)
  if (!walk || walk.lot !== lot || walk.level !== level || distance(walk.from, from) > .26 ||
      distance(walk.to, to) > .25 || (walk.path.length > 1 && distance(walk.path[0], from) < .18)) {
    walk = { lot, level, from, to, path: nav.route(from, to, 1.5) }
    rooms.set(f, walk)
  }
  // A shortest path hugs the inside corner. Stay in the middle of a
  // hallway until the turn so a carried patient clears the door frame.
  if (f.rooms?.name === 'Hallway') {
    for (const door of nav.floor.doors) {
      if (!door.side || (to.x - door.x) * (from.x - door.x) >= 0) continue
      const turn = { x: nav.floor.entry.x, y: door.y }
      if (Math.abs(from.y - door.y) < .45 || !nav.direct(from, turn) || !nav.direct(turn, to)) continue
      return { aim: worldPoint(lot, turn.x, turn.y), cue: 'Follow hall' }
    }
  }
  const bend = walk.path[0]
  const aim = bend && distance(from, bend) > .09 ? bend : to
  return { aim: worldPoint(lot, aim.x, aim.y), cue: walk.path.length > 1 ? 'Follow hall' : cue }
}

function entry(lot: Lot, goal: XY, p: XY) {
  const { floor } = walkAt(lot)(0)
  const target = local(lot, goal.x, goal.y)
  const door = floor.doors.find(d => d.outside && distance(d, target) < .45)
  const outside = door && door.y < 0 ? floor.rear : floor.entry
  const q = worldPoint(lot, outside.x, outside.y)
  const through = door ?? floor.doors.find(d => d.outside && d.y > 0 && Math.abs(d.x - outside.x) < .1)
  if (through && distance(p, q) < 1.7) return { ...worldPoint(lot, through.x, through.y), z: lot.z }
  return { ...q, z: lot.z }
}

// Keep a route while walking along it. Rejoin at a visible corner, or
// replan from the new position after a shortcut or a change of jobs.
type Path = { from: Point; goal: Point; bends: Point[] }
const paths = new WeakMap<Flight, Path>()
const spot = (p: Point) => ({ x: p.x, y: p.y, z: p.z })
function outside(f: Flight, goal: Point) {
  const p = f.pilot
  let walk = paths.get(f)
  if (!walk || distance(walk.goal, goal) > .9 || Math.abs(walk.goal.z - goal.z) > .65 ||
      distance(walk.from, p) > 5 && (!walk.bends.length || distance(p, walk.bends[0]) + 2 > distance(walk.from, walk.bends[0]))) {
    const from = spot(p), to = spot(goal)
    walk = { from, goal: to, bends: outdoorBends(from, to) ?? [] }
    paths.set(f, walk)
  }
  const bends = walk.bends
  while (bends.length) {
    const near = distance(p, bends[0])
    const next = bends[1] ?? goal
    if (near > .7 && (near > 3 || bends[0].crossing || bends[0].climb || distance(p, next) > 26 ||
        !openWalk(spot(p), next, f.parking, true))) break
    walk.from = bends.shift()!
  }
  return bends
}

export function walkingDirections(f: Flight, goal: Destination) {
  const p = f.pilot
  if (p.travel.mode !== 'ground' || p.rappel || f.mine.inside) return
  const target = goal.vehicles === 'truck' ? f.truck : goal.vehicles === 'helicopter' ? f : goal
  const lot = f.rooms?.showing?.lot
  if (lot && f.rooms?.name) return indoors(f, lot, target)
  const door = goal.door ?? (goal.subject && f.staff.find(a => a === goal.subject)?.trip?.inside)
  const to = door ? entry(door, goal, p) : target
  const last = target === f.truck ? 'SUV' : target === f ? 'Helicopter' : door ? 'Entrance' : undefined
  if (distance(p, to) < 2) return { aim: to, cue: last }
  const bends = outside(f, to)
  const aim = bends[0] ?? to
  let cue = last
  if (bends.length) {
    const after = bends[1] ?? to
    const x = aim.x - p.x, y = aim.y - p.y, u = after.x - aim.x, v = after.y - aim.y
    const turn = Math.atan2(x * v - y * u, x * u + y * v)
    cue = bends[0].crossing ? 'Crosswalk' : bends[0].climb ? 'Climb' :
      Math.abs(turn) > .65 ? (turn > 0 ? 'Right' : 'Left') + ' in ' + Math.round(distance(p, aim)) + ' m' : 'Follow path'
  }
  return { aim, cue }
}
