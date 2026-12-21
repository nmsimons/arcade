import type { Flight } from './flight.ts'
import type { createStaff } from './staff.ts'
import { cross, frontDoor, rearPosition as position, handleMark, rearReach, pickupVehicle } from './boarding.ts'
import { booked, atPassengerStop } from './jobs.ts'
import { balance, stand, stepToMark, stride, steer } from './footwork.ts'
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
  getOut?: boolean
  assist?: { elapsed: number; ready: boolean; around?: boolean }
}

const crossing = cross + 0.57
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function riderDoor(r: Passenger | null) {
  return r && !r.truck && (r.mode === 'boarding' || r.mode === 'leaving') ? frontDoor(r.clock) : 0
}

export { handleMark }

export function passengerAction(f: Flight) {
  const p = f.pilot,
    r = f.rider
  if (
    f.region ||
    !f.grounded || f.bouncing || f.unattended || Math.hypot(f.vx,f.vy) > .1 ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    f.kit.transfer ||
    f.kit.place === 'hands' ||
    f.hose.place !== 'pump' || f.hose.transfer
  )
    return
  if (r) {
    if (r.assist) return
    if (r.truck) {
      if (r.mode === 'riding' && distance(p, truckStep(f.truck, 1)) < 2.5 && !r.getOut)
        return { label: 'Let out of pickup', person: r.person, open: true }
      if (r.mode === 'coming' && distance(p, r.person) < 2) return { label: 'Wait here', person: r.person }
      return
    }
    const outside = r.mode === 'coming' || r.mode === 'waiting'
    if ((outside || r.mode === 'riding') && rearReach(f, !outside) === r.side)
      return { label: outside ? 'Open door to board' : 'Open door to let out', person: r.person, open: true }
    if (outside && distance(r.person, p) < 1.6) return { label: r.mode === 'waiting' ? 'Cancel pickup' : 'Wait here', person: r.person }
    return
  }
  if (p.ballast) return
  const person = f.staff.find((a) => (!a.trip || (!a.trip.inside && a.trip.wait > 0 && a.speed < 0.1)) &&
    Math.abs(a.z - p.z) < 0.29 && distance(a, p) < 2.2 && booked(f, a.profile.id))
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
function arrival(f: Flight, a: Person) {
  const near = (a.y - f.y) * Math.cos(f.yaw) - (a.x - f.x) * Math.sin(f.yaw) > 0 ? 1 : -1
  for (const side of [near, -near]) {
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
  const away = { x: step.x - 1.3 * d.s, y: step.y + 1.3 * d.c }
  Object.assign(a, step, { z: ground, yaw: step.yaw + Math.PI })
  stand(a)
  r.ground = ground - d.z
  r.path = [clear(f, a, step, away) ? away : step]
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

export function handlePassenger(f: Flight) {
  const action = passengerAction(f)
  if (!action) return false
  const a = action.person,
    p = f.pilot,
    r = f.rider
  if (!r) {
    const truck = pickupVehicle(f, a) === 'truck'
    const route = truck ? truckArrival(f, a) : arrival(f, a)
    if (route) {
      a.trip=undefined
      a.tread=undefined
      a.crossing=false
      a.floor = (x, y) => support(x, y, f.parking)
      stand(a)
      f.rider = { person: a, truck, ...route, mode: 'coming', clock: crossing, wait: 0, ground: 0 }
      say(f, truck ? 'Meet at the pickup · Use the driver’s door' : 'Meet at the rear door')
    } else say(f, truck ? 'Park with a clear path to the passenger door' : 'Land with a clear path to the rear door')
  } else if (!action.open) {
    f.rider = null
    say(f, 'Passenger waiting')
  } else if (r.truck) {
    leaveTruck(f, r)
  } else {
    const mark = handleMark(f,r.side)
    const ground = footing(f, mark.x, mark.y, f.z)
    if (ground === undefined || Math.abs(ground-f.z) > .24) say(f,'Doorway blocked')
    else {
      p.feedback = ''
      const along = (p.x - f.x) * Math.cos(f.yaw) + (p.y - f.y) * Math.sin(f.yaw)
      r.assist = { elapsed: 0, ready: false, around: r.mode === 'waiting' && along < -0.87 }
    }
  }
  return true
}

export function assistPassenger(
  f: Flight, dt: number,
  lineUp: (f: Flight, mark: Point & { yaw: number }, dt: number) => boolean,
) {
  const r = f.rider
  if (!r?.assist) return false
  const help = r.assist
  const a = r.person
  if (!help.ready) {
    help.elapsed += dt
    const mark = handleMark(f, r.side)
    if (help.around) {
      const bend = position(f, r.side, 2.65, -0.73)
      if (lineUp(f, { ...bend, yaw: f.yaw }, dt)) help.around = false
    } else if (lineUp(f, mark, dt)) help.ready = true
    if (!help.ready && help.elapsed > 4.5) {
      r.assist = undefined
      say(f,'Move nearer the door handle')
    }
    return true
  }
  if (r.mode === 'coming') {
    // A pilot who arrives first may still step away to clear the route.
    return true
  }
  if (r.mode === 'waiting') {
    r.mode = 'boarding'
    f.staff.splice(f.staff.indexOf(a), 1)
  } else if (r.mode === 'riding') {
    const step = position(f, r.side, 1.552)
    const away = departure(f, a, r.side, step)
    const ground = footing(f, step.x, step.y, f.z)
    if (!away || ground === undefined || Math.abs(ground - f.z) > .19) {
      say(f,'Rear step blocked')
      r.assist = undefined
      return true
    }
    r.mode = 'leaving'
    r.ground = ground - f.z
    Object.assign(a, step, { z: ground, yaw: f.yaw - (r.side * Math.PI) / 2 })
    stand(a)
    r.path = [away]
  }
  return true
}

export function updatePassenger(f: Flight, dt: number) {
  const r = f.rider
  if (r?.truck && r.getOut && f.pilot.mode === 'walking') leaveTruck(f, r)
  if (!r || r.mode === 'riding' || r.mode === 'waiting') return
  const a = r.person,
    p = f.pilot
  if (r.mode === 'boarding') {
    r.clock = Math.max(0, r.clock - dt)
    if (!r.clock) {
      r.mode = 'riding'
      r.assist = undefined
      say(f, 'Passenger aboard')
    }
    return
  }
  if (r.mode === 'leaving') {
    r.clock = Math.min(crossing, r.clock + dt)
    if (r.clock < crossing) return
    f.staff.push(a)
    r.mode = 'walking'
    r.assist = undefined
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
    : Math.min(1.54, Math.sqrt(10 * (dist - (entering ? 0.18 : 0)))) * Math.max(0, facing)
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
        if (!r.assist) say(f, 'Open the rear door')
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
