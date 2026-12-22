import { approaching } from './dailyLife.ts'
import { openWalk } from './commute.ts'
import type { Flight } from './flight.ts'
import type { createStaff } from './staff.ts'
import { atSlider, cross, rearPosition as position, handleMark, rearReach, pickupVehicle, readyForPassenger, slider } from './boarding.ts'
import { bagAction } from './supplies.ts'
import { pepperOffering } from './ball.ts'
import { booked, atPassengerStop } from './jobs.ts'
import { balance, stand, stepToMark, stride, steer } from './footwork.ts'
import { paceLimit } from './injury.ts'
import { canExit, insideTruck, truckStep } from './pickup.ts'
import { passingTraffic } from './traffic.ts'
import { footing, support } from './traversal.ts'

type Person = ReturnType<typeof createStaff>[number]
type Point = { x: number; y: number }
export type Passenger = {
  person: Person
  side: number
  mode: 'coming' | 'waiting' | 'boarding' | 'riding' | 'leaving' | 'walking'
  path: Point[]
  clock: number
  wait: number
  ground: number
  truck?: boolean
  assisted?: boolean
  getOut?: boolean
}

const crossing = cross + 0.57
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export { handleMark }

export function passengerAction(f: Flight) {
  if (f.carry || !readyForPassenger(f)) return
  const p = f.pilot, r = f.rider
  const outside = r && !r.truck && (r.mode === 'coming' || r.mode === 'waiting')
  const side = rearReach(f, !outside)
  // Invite someone out on the apron. At either end of the actual
  // slider, X works the latch even if a guest stands right beside it.
  const person = r || p.ballast || f.region ? undefined : f.staff.find((a) =>
    (!a.trip || (!a.trip.inside && a.trip.wait > 0 && a.speed < 0.1 && !approaching(a))) &&
    Math.abs(a.z - p.z) < 0.29 && distance(a, p) < 2.2 && booked(f, a.profile.id))
  if (side && !bagAction(f) && (!person || atSlider(f, side))) {
    // At the cockpit step the empty rear door is also within reach.
    // Accept the ball before offering to open an unused cabin.
    if (!r && !person && !slider(f,side).open && pepperOffering(f)) return
    const guest = r && !r.truck && side === r.side ? r : undefined
    const label = slider(f, side).open ? 'Close rear door' :
      guest?.assisted && guest.mode === 'riding' ? 'Lift out' :
      guest && outside ? 'Open door to board' :
      guest?.mode === 'riding' ? 'Open door to let out' : 'Open rear door'
    return { side, label, person: guest?.person }
  }
  if (r) {
    if (r.truck) {
      if (r.mode === 'riding' && distance(p, truckStep(f.truck, 1)) < 2.5 && !r.getOut)
        return { label: 'Let out of pickup', person: r.person, open: true }
      if (r.mode === 'coming' && distance(p, r.person) < 2) return { label: 'Wait here', person: r.person }
      return
    }
    if (outside && distance(r.person, p) < 1.6) return { label: r.mode === 'waiting' ? 'Cancel pickup' : 'Wait here', person: r.person }
    return
  }
  if (!person) return
  const vehicle = pickupVehicle(f, person)
  if (vehicle) return { label: vehicle === 'truck' ? 'Invite into pickup' : 'Invite aboard', person }
}

function clear(f: Flight, a: Person, from: Point, to: Point, level = a.z) {
  const n = Math.max(1, Math.ceil(distance(from, to) / 0.104))
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  for (let i = 1; i <= n; i++) {
    const x = from.x + ((to.x - from.x) * i) / n,
      y = from.y + ((to.y - from.y) * i) / n
    const along = (x - f.x) * c + (y - f.y) * s
    const across = Math.abs((y - f.y) * c - (x - f.x) * s)
    if (along > -8.15 && along < 2.96 && across < (along < -5.1 ? 1.55 : 1.35)) return false
    if (insideTruck(f.truck, x, y, 0.336)) return false
    const z = footing(f, x, y, level, a)
    if (z === undefined || Math.abs(z - level) > 0.24) return false
  }
  return true
}

// Try the direct walk first. When a vehicle divides the apron, only
// use its corners and a wide berth around the aircraft.
// Do this once at invitation, never as part of a normal walking tick.
function detour(f: Flight, a: Person, end: Point) {
  const truck = f.truck
  const corners = [position(f, 1, 1.81, 3.44), position(f, -1, 1.81, 3.44)]
  if ((a.x - f.x) * Math.cos(f.yaw) + (a.y - f.y) * Math.sin(f.yaw) < -8.15)
    corners.push(position(f, 1, 2.57, -8.79), position(f, -1, 2.57, -8.79))
  if (distance(truck, end) < 5 || distance(truck, f) < distance(a, f) + 4) {
    for (const u of [-2.84, 2.84])
      for (const v of [-1.62, 1.62])
        corners.push({ x: truck.x + truck.c * u - truck.s * v, y: truck.y + truck.c * v + truck.s * u })
  }
  const remaining = new Set(corners)
  const queue = [{ point: { x: a.x, y: a.y }, path: [] as Point[], length: 0 }]
  while (queue.length) {
    const leg = queue.pop()!
    if (leg.path.length) {
      if (!remaining.delete(leg.point)) continue
      if (clear(f, a, leg.point, end)) return leg.path
    }
    for (const point of remaining) {
      if (clear(f, a, leg.point, point))
        queue.push({
          point,
          path: [...leg.path, point],
          length: leg.length + distance(leg.point, point),
        })
    }
    queue.sort((u, v) => v.length + distance(v.point, end) - u.length - distance(u.point, end))
  }
}

// Approach the far door around the nose. Keep the tail rotor out of
// every route and leave enough straight path for the last two steps.
function arrival(f: Flight, a: Person, openSide?: number) {
  const near = (a.y - f.y) * Math.cos(f.yaw) - (a.x - f.x) * Math.sin(f.yaw) > 0 ? 1 : -1
  // Prefer a door the pilot has prepared. If that route is blocked,
  // an invited guest can still use the other side.
  const first = !slider(f, near).open && slider(f, -near).open ? -near : near
  for (const side of openSide ? [openSide] : [first, -first]) {
    const step = position(f, side, 1.552)
    const elbow = position(f, side, 2.54)
    if (!clear(f, a, step, step)) continue
    const start = clear(f, a, step, elbow) ? elbow : step
    const end = start === step ? [step] : [elbow, step]
    if (clear(f, a, a, start)) return { side, path: end }
    const via = detour(f, a, start)
    if (via) return { side, path: [...via, ...end] }
  }
}

function truckArrival(f: Flight, a: Person) {
  const step = truckStep(f.truck, 1)
  if (!canExit(f, 1, a)) return
  const path = clear(f, a, a, step) ? [] : detour(f, a, step)
  if (path) return { side: 1, path: [...path, step] }
}

// Leave the door clear even when the pickup is parallel to a fence.
// Prefer the usual step away, then walk along the body to either end.
// Keep a valid drop-off in range when choosing a place to stop.
function truckDeparture(f: Flight, a: Person) {
  const d = f.truck, arrived = atPassengerStop(f, a)
  for (const [along, across] of [[0, 1.3], [-2.8, .42], [3.9, .42], [-2.8, 0], [3.9, 0], [0, .42]]) {
    const to = { x: a.x + d.c * along - d.s * across, y: a.y + d.s * along + d.c * across, z: a.z }
    if (arrived && !atPassengerStop(f, a, to)) continue
    // Allow enough shoulder room to resume a normal walk past the last fence post.
    if (openWalk(a, to, f.parking) && clear(f, a, a, to)) return to
  }
  return { x: a.x, y: a.y }
}

// The guest takes the right-hand seat and gets out after the driver.
// A blocked shoulder keeps the passenger aboard until the next safe stop.
function leaveTruck(f: Flight, r: Passenger) {
  const d = f.truck, a = r.person
  const step = truckStep(d, 1)
  const ground = footing(f, step.x, step.y, d.z)
  r.getOut = false
  if (ground === undefined || !canExit(f, 1) || passingTraffic(f, 1) || distance(f.pilot, step) < 1) {
    say(f, 'Clear the passenger side or park again')
    return
  }
  Object.assign(a, step, { z: ground, yaw: step.yaw + Math.PI })
  stand(a)
  r.ground = ground - d.z
  r.path = [truckDeparture(f, a)]
  r.mode = 'leaving'
}

function departure(f: Flight, a: Person, side: number, step: Point) {
  // If the straight walk is short, go forward along the cabin.
  for (const to of [
    position(f, side, 4.08),
    position(f, side, 3.23),
    position(f, side, 2.19, 3.26),
    position(f, side, 1.69, 3.26),
  ])
    if (clear(f, a, step, to, f.z)) return to
}

// Look one stride around a bend. Shorten that stride if the inside of
// the turn is occupied, as it can be beside the nose or a parked truck.
function nextMark(f: Flight, a: Person, path: Point[]) {
  const [corner, next] = path
  if (!next) return corner
  const gap = distance(a, corner)
  if (gap >= 0.84) return corner
  const dx = next.x - corner.x,
    dy = next.y - corner.y
  const len = Math.hypot(dx, dy)
  const along = ((a.x - corner.x) * dx + (a.y - corner.y) * dy) / Math.max(0.001, len)
  const seek = 0.84 - gap + 2 * Math.max(0, along) * Math.min(1, (0.84 - gap) / 0.35)
  if (gap < 0.074 || ((seek > len || along > 0.49) && clear(f, a, a, next))) {
    path.shift()
    return next
  }
  const u = Math.min(1, seek / Math.max(0.001, len))
  const aim = { x: corner.x + dx * u, y: corner.y + dy * u }
  return clear(f, a, a, aim) ? aim : corner
}

function say(f: Flight, message: string) {
  f.pilot.feedback = message
  f.pilot.messageUntil = f.time + 1.45
}

function approachVehicle(f: Flight, a: Person, route: { side: number; path: Point[] }, truck: boolean) {
  a.trip = undefined
  a.tread = undefined
  a.crossing = false
  a.floor = (x, y) => support(x, y, f.parking)
  stand(a)
  f.rider = { person: a, truck, ...route, mode: 'coming', clock: crossing, wait: 0, ground: 0 }
}

// A patient the pilot is already leading has accepted help. When they
// catch up at an open slider, follow the same safe walk as an invite.
// An unaccompanied passenger still waits for an explicit invitation.
function meetPatient(f: Flight) {
  const p = f.pilot
  if (!f.day || f.carry || p.ballast || !readyForPassenger(f)) return
  const side = rearReach(f, true)
  if (!side || !atSlider(f, side)) return
  const door = slider(f, side)
  if (!door.open || door.phase < 1) return
  const rescue = f.day.jobs.find(j => !j.paid && j.rescue?.stage === 'guide')?.rescue
  if (!rescue || rescue.resting !== undefined) return
  const a = f.staff.find(person => person.profile.id === rescue.id)
  if (!a || distance(a, p) > 2.2 || pickupVehicle(f, a) !== 'heli') return
  const route = arrival(f, a, side)
  if (route) approachVehicle(f, a, route, false)
}

export function handlePassenger(f: Flight, cockpit = false) {
  const action = passengerAction(f)
  if (!action) return false
  if (action.side !== undefined) {
    if (cockpit && !action.person) return false
    toggleSlider(f, action.side)
    return true
  }
  const a = action.person, r = f.rider
  if (!r) {
    const truck = pickupVehicle(f, a) === 'truck'
    const dog = f.pepper?.ride
    if (truck && dog?.kind === 'truck' && (dog.stage === 'leaving' || dog.call)) {
      say(f, 'Pepper’s hopping out')
      return true
    }
    const route = truck ? truckArrival(f, a) : arrival(f, a)
    if (route) {
      approachVehicle(f, a, route, truck)
      say(f, truck ? 'Meet at the pickup · Use the driver’s door' : 'Meet at the rear door')
    } else say(f, truck ? 'Park with a clear path to the passenger door' : 'Land with a clear path to the rear door')
  } else if (!action.open) {
    f.rider = null
    say(f, 'Passenger waiting')
  } else if (r.truck) leaveTruck(f, r)
  return true
}

function onStep(f: Flight, side: number) {
  const r = f.rider
  return r && !r.truck && r.side === side && (r.mode === 'boarding' || r.mode === 'leaving')
}

function toggleSlider(f: Flight, side: number) {
  const p = f.pilot, r = f.rider, door = slider(f, side)
  p.feedback = ''
  // Reverse a slide from its current position. A second press on the
  // way to the handle simply cancels the approach.
  if (f.sliders.handle) {
    if (f.sliders.handle.time < 0) f.sliders.handle = null
  } else if (!onStep(f, side)) {
    const mark = handleMark(f, side)
    const ground = footing(f, mark.x, mark.y, f.z)
    if (ground === undefined || Math.abs(ground - f.z) > .24) {
      say(f, 'Doorway blocked')
      return
    }
    const along = (p.x - f.x) * Math.cos(f.yaw) + (p.y - f.y) * Math.sin(f.yaw)
    const ready = p.speed < .02 && distance(p, mark) < .04 && Math.cos(p.yaw - mark.yaw) > .99
    f.sliders.handle = {
      side, elapsed: 0, time: ready ? 0 : -1,
      around: r?.mode === 'waiting' && r.side === side && along < -.87,
    }
  }
  door.open = !door.open
  // Only a fresh opening on the occupied side asks the guest to leave.
  // Reaching the seat through an open door cannot send them back out.
  if (r && !r.truck && r.side === side && r.mode === 'riding') {
    r.getOut = door.open
    r.wait = 0
  }
}

export function tendSlider(
  f: Flight, dt: number, use: boolean,
  lineUp: (f: Flight, mark: Point & { yaw: number }, dt: number) => boolean,
) {
  const handle = f.sliders.handle
  if (!handle) return false
  const { side } = handle
  if (use) {
    toggleSlider(f, side)
    return true
  }
  if (handle.time < 0) {
    handle.elapsed += dt
    if (handle.around) {
      const bend = position(f, side, 2.65, -.73)
      if (lineUp(f, { ...bend, yaw: f.yaw }, dt)) handle.around = false
    } else if (lineUp(f, handleMark(f, side), dt)) handle.time = 0
    if (handle.time < 0 && handle.elapsed > 4.5) {
      const door = slider(f, side)
      door.open = door.phase === 1
      f.sliders.handle = null
      say(f, 'Move nearer the door handle')
    }
  } else if ((handle.time += dt) >= .83) f.sliders.handle = null
  return true
}

function moveSlider(f: Flight, side: number, dt: number) {
  const door = slider(f, side)
  const handle = f.sliders.handle
  if (f.pilot.mode === 'entering' || f.pilot.mode === 'seated') {
    door.open = false
    if (f.rider && !f.rider.truck && f.rider.side === side) f.rider.getOut = false
  }
  if (onStep(f, side)) {
    // Also covers saved games from before the sliders had their own state.
    door.phase = 1
    return
  }
  if (handle?.side === side && handle.time < .2) return
  door.phase = Math.max(0, Math.min(1, door.phase + (door.open ? dt : -dt) / .53))
}

function crossRearStep(f: Flight, r: Passenger) {
  const door = slider(f, r.side)
  if (!door.open || door.phase < 1) return
  const a = r.person
  if (r.mode === 'waiting') {
    r.mode = 'boarding'
    f.staff.splice(f.staff.indexOf(a), 1)
  } else if (r.mode === 'riding' && r.getOut && !r.assisted) {
    const step = position(f, r.side, 1.552)
    const away = departure(f, a, r.side, step)
    const ground = footing(f, step.x, step.y, f.z)
    if (!away || ground === undefined || Math.abs(ground - f.z) > .19 || distance(f.pilot, step) < .76) {
      if (!r.wait) say(f, 'Rear step blocked')
      r.wait = 1
      return
    }
    r.getOut = false
    r.wait = 0
    r.mode = 'leaving'
    r.ground = ground - f.z
    Object.assign(a, step, { z: ground, yaw: f.yaw - (r.side * Math.PI) / 2 })
    stand(a)
    r.path = [away]
  }
}

export function updatePassenger(f: Flight, dt: number) {
  const r = f.rider
  moveSlider(f, -1, dt)
  moveSlider(f, 1, dt)
  if (r?.truck && r.getOut && f.pilot.mode === 'walking') leaveTruck(f, r)
  if (!r) {
    if (f.sliders.left.open || f.sliders.right.open) meetPatient(f)
    return
  }
  if (r.mode === 'riding' || r.mode === 'waiting') {
    if (!r.truck && f.grounded) crossRearStep(f, r)
    return
  }
  const a = r.person,
    p = f.pilot
  if (r.mode === 'boarding') {
    r.clock = Math.max(0, r.clock - dt)
    if (!r.clock) {
      r.mode = 'riding'
      say(f, 'Passenger aboard')
    }
    return
  }
  if (r.mode === 'leaving') {
    r.clock = Math.min(crossing, r.clock + dt)
    if (r.clock < crossing) return
    f.staff.push(a)
    r.mode = 'walking'
    if (r.truck && !atPassengerStop(f, a) && distance(a, f) < 21 && Math.abs(a.z - f.z) < 0.31) {
      const route = arrival(f, a)
      if (route) {
        Object.assign(r, route, { truck: false, mode: 'coming' })
        say(f, 'Changing to the helicopter · Meet at the rear door')
      }
    }
    return
  }
  const to = nextMark(f, a, r.path)
  const dist = distance(a, to),
    yaw = a.yaw,
    speed = a.speed
  const last = r.path.length === 1
  const entering = last && r.mode === 'coming'
  const done = last && dist < (entering ? 0.204 : 0.035)
  const bearing = Math.atan2(to.y - a.y, to.x - a.x)
  const facing = Math.cos(bearing - a.yaw)
  const target = done
    ? 0
    : Math.min(1.54, paceLimit(a.injury), Math.sqrt(10 * (dist - (entering ? 0.18 : 0)))) * Math.max(0, facing)
  const dx = Math.cos(bearing),
    dy = Math.sin(bearing)
  // Brake over the last stride when the pilot steps into the path.
  // Keep the invitation active until they move or signal 'Wait here'.
  const along = (p.x - a.x) * dx + (p.y - a.y) * dy
  const across = (p.y - a.y) * dx - (p.x - a.x) * dy
  const room =
    Math.abs(across) < 0.8 && along > 0 && Math.abs(a.z - p.z) < 1.65
      ? along - Math.sqrt(0.8 ** 2 - across ** 2)
      : Infinity
  const yielding = room < Math.min(0.135, dist) || (entering && done && distance(p, to) < 0.76)
  const limit = room < dist ? Math.min(target, Math.sqrt(11.4 * Math.max(0, room - 0.12))) : target
  const pace = Math.min(dist / dt, speed + dt * 6, Math.max(speed - dt * 8, limit))
  const ahead = Math.min(0.31, dist)
  const blocked = yielding || footing(f, a.x + dx * ahead, a.y + dy * ahead, a.z, a) === undefined
  r.wait = blocked && !yielding ? r.wait + dt : 0
  // A guest with a booking keeps their place in the queue. If the way
  // out is blocked after a ride, let them wait on the safe step instead.
  if (r.wait > 5 && (!f.day || r.mode === 'walking')) {
    f.rider = null
    say(f, 'Passenger waiting')
    return
  }
  if (entering && done && !blocked && pace < 0.33) {
    const mark = r.truck ? truckStep(f.truck, 1) : { ...to, yaw: f.yaw - (r.side * Math.PI) / 2 }
    if (stepToMark(a, mark, dt, (x, y) => footing(f, x, y, a.z, a))) {
      if (r.truck) {
        if (passingTraffic(f, 1)) return
        r.mode = 'boarding'
        r.ground = a.z - f.truck.z
        f.staff.splice(f.staff.indexOf(a), 1)
      } else {
        r.mode = 'waiting'
        r.ground = a.z - f.z
        if (!slider(f, r.side).open) say(f, 'Open the rear door')
      }
    }
    return
  }
  if (!blocked && speed < 0.03 && facing < 0.86 && !done) {
    stepToMark(a, { x: a.x, y: a.y, yaw: bearing }, dt, () => a.z)
    return
  }
  a.speed = blocked || (done && !entering) ? 0 : pace
  a.vx = a.speed * dx
  a.vy = a.speed * dy
  a.x += dt * a.vx
  a.y += dt * a.vy
  a.z = footing(f, a.x, a.y, a.z, a) ?? a.z
  const aim = steer(a, bearing, dt)
  if (!a.speed) a.yaw += Math.max(-dt * 6, Math.min(dt * 6, Math.atan2(Math.sin(bearing - a.yaw), facing)))
  balance(a, speed, yaw, aim, dt)
  stride(a, dt)
  if (done && !blocked && r.mode === 'walking' && !a.feet.some((b) => b.start)) f.rider = null
}
