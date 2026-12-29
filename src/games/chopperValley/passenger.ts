import { rememberMeeting } from './conversation.ts'
import { openWalk, outdoorBends } from './commute.ts'
import { trail } from './errands.ts'
import { focusJob, offDuty, otherBooking, type Booking } from './daybook.ts'
import { onHold } from './extraWork.ts'
import type { Flight } from './flight.ts'
import { nearbyPerson, type createStaff } from './staff.ts'
import { atSlider, atStep, cross, passengerCapacity, rearPosition as position, handleMark, rearReach, pickupVehicle, readyForPassenger, rearBench, rearSeat, releaseSeat, riderFor, slideAcross, slider, takeSeat, underAircraft } from './boarding.ts'
import { bagAction } from './supplies.ts'
import { pepperOffering } from './ball.ts'
import { booked, atPassengerStop, order, shopping } from './jobs.ts'
import { springPickup, stationStop, visitingOffice, walkToAircraft } from './timberTrips.ts'
import { searching } from './lineSurvey.ts'
import { balance, stand, stepToMark, stride, steer } from './footwork.ts'
import { paceLimit } from './injury.ts'
import { canExit, insideTruck, truckStep } from './pickup.ts'
import { passingTraffic } from './traffic.ts'
import { footing, support } from './traversal.ts'
import { beside, firstLook } from './arrivalGuide.ts'
import type { WorkingFlight } from './workingDay.ts'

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
  // Shared booking, individual door, seat and animation clock.
  group?: string[]
  front?: boolean
  seat?: number
  // Negative is braced against the seat, positive is turned to the glass.
  outlook?: number
  slide?: { from: number; to: number; time: number; duration: number }
  // A place in line lasts until the passenger ahead clears the sill.
  queue?: number
  assisted?: boolean
  getOut?: boolean
}

const crossing = cross + 0.57
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export { handleMark }

// When both parties are close, prefer the focused job. Walking up to
// the other party is enough when they're the only one in reach.
function rideOffer(f: Flight) {
  const day = f.day
  if (!day || f.region || f.pilot.ballast || offDuty(day) || day.invitation) return
  const main = invitation(f, day.jobs[day.selected])
  if (main) return main
  const second = otherBooking(day)
  if (second !== undefined) return invitation(f, day.jobs[second])
}

function invitation(f: Flight, job?: Booking) {
  if (!job || job.offer || job.rescue || job.paid || searching(job) || onHold(f, job)) return
  if (shopping(f, job)) return
  const task = order(job)
  if (task.kind !== 'passenger') return
  if (job.id === firstLook && !beside(f as WorkingFlight)) return
  const waiting = task.party.filter(id => !riderFor(f, id))
  if (!waiting.length) return
  const person = waiting.map(id => nearbyPerson(f, id)).find(a => a && distance(a, f.pilot) <= 2.62)
  if (!person || (stationStop(job) && visitingOffice(person))) return
  const invite = waiting.length === 3 ? 'Invite all three' : waiting.length === 2 ? 'Invite both' : 'Invite'
  const label = invite + (pickupVehicle(f, person, task) === 'truck' ? ' into SUV' : ' aboard')
  return { person, booking: job, label }
}

// The passenger on the sill has priority. A party waiting for a door
// can use it even if the first person is headed to the far window.
function atDoor(f: Flight, side: number) {
  if (!side) return
  return atStep(f, side) ??
    f.riders.find(r => !r.truck && r.side === side && (r.mode === 'waiting' || r.mode === 'coming')) ??
    rearSeat(f, side) ??
    f.riders.find(r => !r.truck && r.mode === 'riding' && r.side === side)
}

type PassengerAction = { label: string } & (
  | { side: number; person?: Person; booking?: never; open?: never }
  | { side?: never; person: Person; booking?: Booking; open?: boolean }
)

export function passengerAction(f: Flight): PassengerAction | undefined {
  if (f.carry || !readyForPassenger(f, true)) return
  const offer = rideOffer(f)
  if (offer) return offer
  if (f.rooms?.cut) return
  const p = f.pilot
  // Leave the starboard slider shut while Bo has the service panel
  // open behind it. The other side and the cockpit remain accessible.
  const service = f.day?.shift?.service
  const doorSide = rearReach(f, false)
  const side = service && service.stage !== 'ready' && doorSide > 0 ? 0 : doorSide
  const guest = atDoor(f, side)
  const outside = guest && (guest.mode === 'coming' || guest.mode === 'waiting')
  // Rescues have their own approach and assistance rules. Preserve the
  // stationary visitor interaction on free flights without a job board.
  const person = f.riders.length >= passengerCapacity || f.riders.some(r => r.mode !== 'riding') || p.ballast || f.region ? undefined : f.staff.find((a) =>
    !riderFor(f, a.profile.id) &&
    (!a.trip || (!a.trip.inside && a.trip.wait > 0 && a.speed < 0.1)) &&
    Math.abs(a.z - p.z) < 0.29 && distance(a, p) < 2.2 &&
    (!f.day || f.day.jobs.some(j => j.rescue?.id === a.profile.id)) && booked(f, a.profile.id))
  if (side && (outside || rearReach(f, true)) && !bagAction(f) && (!person || atSlider(f, side))) {
    // At the cockpit step the empty rear door is also within reach.
    // Accept the ball before offering to open an unused cabin.
    if (!guest && !person && !slider(f,side).open && pepperOffering(f)) return
    const label = slider(f, side).open ? 'Close rear door' :
      guest?.assisted && guest.mode === 'riding' ? 'Lift out' :
      guest && outside ? 'Open door to board' :
      guest?.mode === 'riding' ? 'Open door to let out' : 'Open rear door'
    return { side, label, person: guest?.person }
  }
  let nearest, reach = 2.16
  for (const r of f.riders) {
    if (r.truck && r.mode === 'riding' && !r.getOut) {
      const gap = distance(p, truckStep(f.truck, r.side, !r.front))
      if (gap < reach) {
        reach = gap
        nearest = r
      }
    }
    if ((r.mode === 'coming' || r.mode === 'waiting') && distance(r.person, p) < 1.6)
      return { label: r.mode === 'waiting' ? 'Cancel pickup' : 'Wait here', person: r.person }
  }
  if (nearest) return { label: 'Let out of SUV', person: nearest.person, open: true }
  if (!person) return
  const vehicle = pickupVehicle(f, person)
  if (vehicle) return { label: vehicle === 'truck' ? 'Invite into SUV' : 'Invite aboard', person }
}

// A free-flight visitor is only offering a ride when the same action
// that drives the prompt can invite them aboard.
export function freeFlightGuest(f: Flight) {
  if (f.day || f.region || f.pilot.mode !== 'walking') return
  const action = passengerAction(f)
  const a = action?.person
  if (a && action.side === undefined && !riderFor(f, a.profile.id)) return { site: a, subject: a, radius: 0 }
}

function clear(f: Flight, a: Person, from: Point, to: Point, level = a.z, leaving = false) {
  const n = Math.max(1, Math.ceil(distance(from, to) / 0.104))
  for (let i = 1; i <= n; i++) {
    const x = from.x + ((to.x - from.x) * i) / n,
      y = from.y + ((to.y - from.y) * i) / n
    if (!leaving && underAircraft(f, x, y)) return false
    if (insideTruck(f.truck, x, y, 0.336)) return false
    const z = footing(f, x, y, level, a)
    if (z === undefined || Math.abs(z - level) > 0.24) return false
    // Judge the rise of each step. Measuring from the start of a long
    // bend can reject the very same slope halfway round the turn.
    level = z
  }
  return true
}

// A building or fence can divide the yard even with both doors clear.
// Combine the surveyed bends with the vehicle corners. Recheck each
// candidate leg against the actual people and vehicles present today.
function detour(f: Flight, a: Person, end: Point, from: Point = a) {
  const truck = f.truck
  const corners: Point[] = []
  const bends = outdoorBends({ x: a.x, y: a.y, z: a.z }, trail(end.x, end.y, a.z))
  for (const b of bends ?? []) {
    if (!b.climb && !b.lot && Math.abs(b.z - a.z) < .55 && distance(a, b) + distance(b, end) < distance(a, end) + 26)
      corners.push({ x: b.x, y: b.y })
  }
  if (distance(f, end) < 6 || distance(f, a) < distance(a, end) + 9) {
    corners.push(position(f, 1, 1.81, 3.44), position(f, -1, 1.81, 3.44))
    if ((a.x - f.x) * Math.cos(f.yaw) + (a.y - f.y) * Math.sin(f.yaw) < -8.15)
      corners.push(position(f, 1, 2.57, -8.79), position(f, -1, 2.57, -8.79))
  }
  if (distance(truck, end) < 5 || distance(truck, f) < distance(a, f) + 4) {
    for (const u of [-2.84, 2.84])
      for (const v of [-1.62, 1.62])
        corners.push({ x: truck.x + truck.c * u - truck.s * v, y: truck.y + truck.c * v + truck.s * u })
  }
  const remaining = new Set(corners)
  const queue = [{ point: { x: from.x, y: from.y }, path: [] as Point[], length: 0 }]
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

// A straight-in landing can leave the tail over the person waiting.
// Step out from beside it first, on the side nearer the door.
function walkTo(f: Flight, a: Person, end: Point) {
  if (!underAircraft(f, a.x, a.y)) return clear(f, a, a, end) ? [] : detour(f, a, end)
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const along = (a.x - f.x) * c + (a.y - f.y) * s
  const near = (end.y - f.y) * c - (end.x - f.x) * s > 0 ? 1 : -1
  for (const side of [near, -near]) {
    const out = position(f, side, 1.81, along)
    if (!clear(f, a, a, out, a.z, true)) continue
    const via = clear(f, a, out, end) ? [] : detour(f, a, end, out)
    if (via) return [out, ...via]
  }
}

// Approach the far door around the nose. Keep the tail rotor out of
// every route and leave enough straight path for the last two steps.
function arrival(f: Flight, a: Person, side: number) {
  const step = position(f, side, 1.552)
  const elbow = position(f, side, 2.54)
  if (!clear(f, a, step, step)) return
  const start = clear(f, a, step, elbow) ? elbow : step
  const end = start === step ? [step] : [elbow, step]
  const via = walkTo(f, a, start)
  if (via) return { side, path: [...via, ...end] }
}

function truckArrival(f: Flight, a: Person, side: number, front: boolean) {
  if (!canExit(f, side, a, !front)) return
  const step = truckStep(f.truck, side, !front)
  const path = walkTo(f, a, step)
  if (path) return { side, front, path: [...path, step] }
}

// Leave the door clear even when the pickup is parallel to a fence.
// Prefer the usual step away, then walk along the body to either end.
// Keep a valid drop-off in range when choosing a place to stop.
function truckDeparture(f: Flight, a: Person, side: number) {
  const d = f.truck, arrived = atPassengerStop(f, a)
  for (const [along, across] of [[0, 1.3], [-2.8, .42], [4.85, .42], [-2.8, 0], [4.85, 0], [0, .42]]) {
    const to = { x: a.x + d.c * along - d.s * across * side, y: a.y + d.s * along + d.c * across * side, z: a.z }
    if (arrived && !atPassengerStop(f, a, to)) continue
    // Allow enough shoulder room to resume a normal walk past the last fence post.
    if (openWalk(a, to, f.parking) && clear(f, a, a, to)) return to
  }
  return { x: a.x, y: a.y }
}

// The driver's door opens beside the left rear one. Let the pilot through.
const pilotAtDoor = (f: Flight, side: number) => side === f.truck.side &&
  (f.pilot.mode === 'toTruck' || f.pilot.mode === 'mounting' || f.pilot.mode === 'dismounting')

// A fare uses its own door once the driver has stepped clear.
// A blocked shoulder keeps the passenger aboard until the next safe stop.
function leaveTruck(f: Flight, r: Passenger) {
  const d = f.truck, a = r.person
  if (pilotAtDoor(f, r.side)) return
  const neighbour = f.riders.find(o => o !== r && o.truck && o.side === r.side)
  if (neighbour?.mode === 'leaving' ||
      (neighbour?.mode === 'walking' && distance(neighbour.person, truckStep(d, r.side)) < 1.02)) return
  const step = truckStep(d, r.side, !r.front)
  const floor = d.z + (step.x - d.x) * (d.c * d.slope - d.s * d.grade) +
    (step.y - d.y) * (d.s * d.slope + d.c * d.grade)
  const ground = footing(f, step.x, step.y, floor)
  r.getOut = false
  if (ground === undefined || !canExit(f, r.side, undefined, !r.front) || passingTraffic(f, r.side) || distance(f.pilot, step) < .77) {
    say(f, 'Clear the passenger side or park again')
    return
  }
  Object.assign(a, step, { z: ground, yaw: step.yaw + Math.PI })
  stand(a)
  r.ground = ground - d.z
  r.path = [truckDeparture(f, a, r.side)]
  r.mode = 'leaving'
}

function departure(f: Flight, a: Person, side: number, step: Point) {
  // If the straight walk is short, go forward along the cabin.
  for (const to of [
    position(f, side, 4.08),
    position(f, side, 4.04, -2.08),
    position(f, side, 4.04, .18),
    position(f, side, 3.23),
    position(f, side, 2.19, 3.26),
    position(f, side, 1.69, 3.26),
  ])
    if (clear(f, a, step, to, f.z)) {
      const dx = to.x - step.x, dy = to.y - step.y
      const u = Math.min(1, Math.max(0, ((f.pilot.x - step.x) * dx + (f.pilot.y - step.y) * dy) / (dx * dx + dy * dy)))
      if (Math.hypot(step.x + u * dx - f.pilot.x, step.y + u * dy - f.pilot.y) >= .8) return to
    }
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

export function leaveErrand(f: Flight, a: Person) {
  a.trip = undefined
  a.tread = undefined
  a.crossing = false
  a.floor = (x, y) => support(x, y, f.parking)
  stand(a)
}

type Route = Pick<Passenger, 'side' | 'path' | 'seat' | 'front' | 'queue'>

// Plan against the stationary world, then yield to the other walkers
// on the way. A party forms a single line at the nearest usable slider.
function cabinRoutes(f: Flight, people: Person[], occupied: Passenger[], requested?: number) {
  const a = people[0]
  const near = (a.y - f.y) * Math.cos(f.yaw) - (a.x - f.x) * Math.sin(f.yaw) > 0 ? 1 : -1
  const first = !slider(f, near).open && slider(f, -near).open ? -near : near
  for (const side of requested ? [requested] : [first, -first]) {
    const makeRoom = rearBench(occupied, side)
    if (!makeRoom) continue
    const routes: Route[] = []
    for (const person of people) {
      const route = arrival(f, person, side)
      if (!route) break
      routes.push(route)
    }
    if (routes.length !== people.length) continue
    const order = routes.map((route, i) => {
      let previous: Point = people[i], length = 0
      for (const mark of route.path) {
        length += distance(previous, mark)
        previous = mark
      }
      return { route, length }
    }).sort((a, b) => a.length - b.length)
    makeRoom()
    order.forEach(({ route }, i) => {
      route.queue = i
      route.seat = i === order.length - 1 ? side : (i + occupied.length - 1) * side
    })
    return routes
  }
}

// A short wheelbase between the two steps makes crossing routes
// awkward. Compare the handful of possible arrangements before anyone
// starts walking. Reserve the front for Pepper until it is needed.
function roadRoutes(f: Flight, people: Person[], occupied: Passenger[]) {
  const seats = [{ side: 1, front: false }, { side: -1, front: false }, { side: 1, front: true }]
    .filter(seat => !occupied.some(r => r.side === seat.side && !!r.front === seat.front))
  const choices = people.map(person => seats.map(({ side, front }) => truckArrival(f, person, side, front)))
  let best: Route[] | undefined, shortest = Infinity
  function fit(routes: Route[], used: number, length: number) {
    if (length >= shortest) return
    if (routes.length === people.length) {
      best = routes
      shortest = length
      return
    }
    choices[routes.length].forEach((route, i) => {
      if (!route || used & (1 << i)) return
      let cost = length + (route.front ? 100 : route.side < 0 ? 12 : 0)
      let from: Point = people[routes.length]
      for (const mark of route.path) {
        cost += distance(from, mark)
        from = mark
      }
      fit([...routes, route], used | (1 << i), cost)
    })
  }
  fit([], 0, 0)
  return best
}

function inviteParty(f: Flight, people: Person[], truck: boolean, group?: string[], side?: number) {
  const occupied = f.riders.filter(r => !people.includes(r.person))
  if (!people.length || occupied.length + people.length > passengerCapacity ||
      occupied.some(r => !!r.truck !== truck || r.mode !== 'riding' || r.getOut || r.slide)) return false
  const yard = people.length === 1 ? f : { ...f, staff: f.staff.filter(a => !people.includes(a)) }
  const routes = truck ? roadRoutes(yard, people, occupied) : cabinRoutes(yard, people, occupied, side)
  if (!routes) return false
  people.forEach((person, i) => {
    leaveErrand(f, person)
    const passenger: Passenger = {
      person, truck, group, ...routes[i], mode: 'coming', clock: crossing, wait: 0, ground: 0,
    }
    const transfer = riderFor(f, person.profile.id)
    if (transfer) Object.assign(transfer, passenger, { front: false, group: transfer.group })
    else takeSeat(f, passenger)
  })
  return true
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
  if (!a || riderFor(f, rescue.id) || distance(a, p) > 2.2 || pickupVehicle(f, a) !== 'heli') return
  inviteParty(f, [a], false, undefined, side)
}

// The invitation lasts through a doorway, a blocked passenger step or a
// trip to fetch the vehicle. It never locks the pilot out of the controls.
function collectGuest(f: Flight) {
  const day = f.day
  const invite = day?.invitation
  if (!day || !invite || f.time < invite.retry) return
  const job = day.jobs.find(j => j.id === invite.id)
  if (!job || job.paid) {
    delete day.invitation
    return
  }
  const task = order(job)
  const { party } = task
  const waiting = party.filter(id => !riderFor(f, id))
  if (!waiting.length) {
    delete day.invitation
    return
  }
  invite.retry = f.time + .58
  if (!readyForPassenger(f) || f.carry || f.pilot.ballast) return
  const guests: Person[] = []
  for (const id of waiting) {
    const person = f.staff.find(p => p.profile.id === id)
    // Finish the last stair, crossing or doorway together.
    if (!person || person.trip?.inside || person.trip?.driving || person.trip?.climbing !== undefined || person.crossing) return
    guests.push(person)
  }
  // Let a group converge while their vehicle is out of reach, without
  // stopping them on opposite sides of town or requiring a fixed mark.
  const vehicle = pickupVehicle(f, guests[0], task, guests)
  if (guests.length > 1 && !vehicle) return
  const truck = vehicle === 'truck'
  if (vehicle && inviteParty(f, guests, truck, party.length > 1 ? party : undefined)) {
    delete day.invitation
    say(f, truck ? 'Leave the passenger doors clear' : 'Meet at the rear door')
    return
  }
  if (springPickup(job) && walkToAircraft(f, guests[0])) return
  for (const a of guests) if (a.trip && !a.trip.door) leaveErrand(f, a)
}

function cancelApproach(f: Flight, r: Passenger) {
  for (const guest of f.riders.slice()) {
    if (guest !== r && !r.group?.includes(guest.person.profile.id)) continue
    if (guest === r || guest.mode === 'coming' || guest.mode === 'waiting') releaseSeat(f, guest)
  }
  say(f, 'Passenger waiting')
}

export function handlePassenger(f: Flight, cockpit = false) {
  const action = passengerAction(f)
  if (!action) return false
  if (action.booking && f.day) {
    focusJob(f.day, f.day.jobs.indexOf(action.booking))
    const task = order(action.booking)
    for (const id of task.party) rememberMeeting(f, id)
    f.day.invitation = { id: action.booking.id, retry: f.time }
    collectGuest(f)
    return true
  }
  if (action.side !== undefined) {
    if (cockpit && !action.person) return false
    toggleSlider(f, action.side)
    return true
  }
  const a = action.person, r = riderFor(f, a.profile.id)
  if (!r) {
    const truck = pickupVehicle(f, a) === 'truck'
    if (inviteParty(f, [a], truck)) {
      say(f, truck ? 'Keep the rear door clear' : 'Meet at the rear door')
    } else say(f, truck ? 'Park with a clear path to the passenger door' : 'Land with a clear path to the rear door')
  } else if (!action.open) cancelApproach(f, r)
  else if (r.truck) {
    for (const guest of f.riders)
      if (guest === r || r.group?.includes(guest.person.profile.id)) guest.getOut = guest.mode === 'riding'
  }
  return true
}

function toggleSlider(f: Flight, side: number) {
  const p = f.pilot, r = atDoor(f, side), door = slider(f, side)
  p.feedback = ''
  // Reverse a slide from its current position. A second press on the
  // way to the handle simply cancels the approach.
  if (f.sliders.handle) {
    if (f.sliders.handle.time < 0) f.sliders.handle = null
  } else if (!atStep(f, side)) {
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
  // A fresh opening invites only this booking out. Nobody follows a
  // neighbouring fare off the aircraft, even at a shared landing site.
  for (const guest of f.riders) {
    if (guest.truck || guest.mode !== 'riding') continue
    if (!door.open && guest.side === side) guest.getOut = false
    if (!door.open || !r || r.mode !== 'riding' || r.slide) continue
    if (guest !== r && !r.group?.includes(guest.person.profile.id)) continue
    guest.side = side
    guest.getOut = true
    guest.wait = 0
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
    for (const r of f.riders) if (!r.truck && r.side === side) r.getOut = false
  }
  if (atStep(f, side)) {
    // Also covers saved games from before the sliders had their own state.
    door.phase = 1
    return
  }
  if (handle?.side === side && handle.time < .2) return
  door.phase = Math.max(0, Math.min(1, door.phase + (door.open ? dt : -dt) / .53))
}

function crossRearStep(f: Flight, r: Passenger) {
  const door = slider(f, r.side)
  if (!door.open || door.phase < 1 || atStep(f, r.side) || f.riders.some(o => o.slide)) return
  const a = r.person
  if (r.mode === 'waiting') {
    r.mode = 'boarding'
    f.staff.splice(f.staff.indexOf(a), 1)
  } else if (r.mode === 'riding' && r.getOut && !r.assisted) {
    const seat = r.seat ?? r.side
    if (seat !== r.side) {
      if (f.riders.some(o => !o.truck && o.mode === 'riding' && (o.seat ?? o.side) * r.side > seat * r.side)) return
      slideAcross(r, seat, r.side)
      return
    }
    const step = position(f, r.side, 1.552)
    // Let the first walker clear the apron before choosing another
    // stopping place, so the second guest never aims through the pilot.
    if (f.riders.some(o => o.mode === 'walking' && o.side === r.side && distance(o.person, step) < 2.1)) return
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

// A stop is for the people whose trip ends here. Otherwise a stop by
// the aircraft is a transfer. Other errands leave passengers in their seats.
function unloadTruck(f: Flight) {
  f.truck.unload = false
  const here = (r: Passenger) => atPassengerStop(f, r.person, f.truck)
  const transfer = !f.riders.some(here) && distance(f.truck, f) < 21 && Math.abs(f.truck.z - f.z) < .31
  for (const r of f.riders)
    if (r.truck && r.mode === 'riding') r.getOut = !!here(r) || transfer || !booked(f, r.person.profile.id) || !f.day
}

function transferPassengers(f: Flight) {
  if (f.riders.some(r => !r.truck || r.mode !== 'walking')) return
  const people = f.riders.map(r => r.person)
  if (people.some(a => atPassengerStop(f, a) || distance(a, f) >= 21 || Math.abs(a.z - f.z) >= .31)) return
  if (inviteParty(f, people, false)) say(f, 'Changing to the helicopter · Meet at the rear door')
}

// Once the SUV has stopped at the kerb, anyone whose ride ends there climbs
// out. The driver can stay at the wheel. A patient still waits for a hand.
const parked = new WeakMap<Flight, number>()
function dropAtKerb(f: Flight, dt: number) {
  const d = f.truck
  const guests = f.day && f.pilot.mode === 'driving' && Math.hypot(d.speed, d.slide) < .1
    ? f.riders.filter(r => r.truck && r.mode === 'riding' && !r.getOut && !r.person.injury && atPassengerStop(f, r.person, d)) : []
  if (!guests.length) {
    parked.delete(f)
    return
  }
  const time = (parked.get(f) ?? 0) + dt
  // With a car passing or the door against a wall, try again shortly.
  parked.set(f, time < .5 ? time : -1)
  if (time >= .5) for (const r of guests) r.getOut = true
}

export function updatePassenger(f: Flight, dt: number) {
  moveSlider(f, -1, dt)
  moveSlider(f, 1, dt)
  dropAtKerb(f, dt)
  if (f.truck.unload && f.pilot.mode === 'walking') unloadTruck(f)
  if (f.day?.invitation) collectGuest(f)
  if (f.riders.length < passengerCapacity && (f.sliders.left.open || f.sliders.right.open)) meetPatient(f)
  // Leaving a seat removes that record. Advance the next guest once.
  for (let i = 0; i < f.riders.length;) {
    const guest = f.riders[i]
    advance(f, guest, dt)
    if (f.riders[i] === guest) i++
  }
}

// Both doors on the kerb side need the same patch of ground. Whoever
// reaches the steps first boards first. The next person brakes a stride
// short of either mark, leaving the sweep of the rear door clear.
function spaceAtTruck(f: Flight, r: Passenger) {
  if (pilotAtDoor(f, r.side))
    return Math.min(distance(r.person, truckStep(f.truck, r.side, true)), distance(r.person, truckStep(f.truck, r.side, false))) - 1.03
  const other = f.riders.find(o => o !== r && o.truck && o.side === r.side)
  if (!other || (other.mode !== 'boarding' && other.mode !== 'coming')) return Infinity
  const step = truckStep(f.truck, r.side, !r.front)
  const next = truckStep(f.truck, r.side, !other.front)
  const gap = Math.min(distance(r.person, step), distance(r.person, next))
  if (other.mode === 'coming') {
    const theirGap = Math.min(distance(other.person, step), distance(other.person, next))
    if (gap < theirGap || (gap === theirGap && !r.front)) return Infinity
  } else if (other.clock < .56) return Infinity
  return gap - 1.03
}

// Paths are ranked before anyone starts walking. A tighter turn or a
// pause for the pilot can reverse the order at the step. Let the person
// physically blocking the queue take the earlier seat and slide across.
function yieldPlace(f: Flight, r: Passenger, x: number, y: number) {
  if (r.mode !== 'coming' || r.truck || r.queue === undefined) return
  const step = r.path[r.path.length - 1]
  for (const other of f.riders) {
    if (other.mode !== 'coming' || other.truck || other.side !== r.side ||
        other.queue === undefined || other.queue <= r.queue) continue
    const a = other.person
    if (Math.hypot(a.x - x, a.y - y) > .54 || distance(a, step) + .2 >= distance(r.person, step)) continue
    const { seat, queue } = r
    r.seat = other.seat
    r.queue = other.queue
    other.seat = seat
    other.queue = queue
    r.wait = 0
    return
  }
}

function advance(f: Flight, r: Passenger, dt: number) {
  if (r.slide) {
    r.slide.time += dt
    if (r.slide.time >= r.slide.duration) r.slide = undefined
    return
  }
  if (r.truck && r.getOut) leaveTruck(f, r)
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
      if (!r.truck) slideAcross(r, r.side, r.seat ?? r.side)
      if (f.riders.every(o => o.mode === 'riding')) say(f, f.riders.length > 1 ? 'Everyone aboard' : 'Passenger aboard')
    }
    return
  }
  if (r.mode === 'leaving') {
    r.clock = Math.min(crossing, r.clock + dt)
    if (r.clock < crossing) return
    f.staff.push(a)
    r.mode = 'walking'
    if (r.truck) transferPassengers(f)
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
  let target = done
    ? 0
    : Math.min(1.54, paceLimit(a.injury), Math.sqrt(10 * (dist - (entering ? 0.18 : 0)))) * Math.max(0, facing)
  const roomAtDoor = r.truck && r.mode === 'coming' ? spaceAtTruck(f, r) : Infinity
  if (roomAtDoor < 1) target = Math.min(target, Math.sqrt(10 * Math.max(0, roomAtDoor)))
  if (r.queue && !r.truck && r.mode === 'coming') {
    let ahead = 0
    for (const other of f.riders) {
      if (!other.truck && other.side === r.side && (other.queue ?? 0) < r.queue &&
          (other.mode === 'coming' || other.mode === 'waiting' || other.mode === 'boarding')) ahead++
    }
    if (ahead) {
      const left = distance(a, r.path[r.path.length - 1]) - ahead * .99
      target = Math.min(target, Math.sqrt(10 * Math.max(0, left)))
    }
  }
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
  const x = a.x + dx * ahead, y = a.y + dy * ahead
  const blocked = yielding || footing(f, x, y, a.z, a) === undefined
  r.wait = blocked && !yielding ? r.wait + dt : 0
  if (r.wait > .2 && f.riders.length > 1) yieldPlace(f, r, x, y)
  // A guest with a booking keeps their place in the queue. If the way
  // out is blocked after a ride, let them wait on the safe step instead.
  if (r.wait > 5 && (!f.day || r.mode === 'walking')) {
    cancelApproach(f, r)
    return
  }
  if (entering && done && !blocked && roomAtDoor > 0 && pace < 0.33) {
    const mark = r.truck ? truckStep(f.truck, r.side, !r.front) : { ...to, yaw: f.yaw - (r.side * Math.PI) / 2 }
    if (stepToMark(a, mark, dt, (x, y) => footing(f, x, y, a.z, a))) {
      if (r.truck) {
        if (passingTraffic(f, r.side)) return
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
  if (done && !blocked && r.mode === 'walking' && !a.feet.some(b => b.start)) {
    // Keep the party together until the last guest has had an opportunity
    // to transfer. Earlier walkers can clear their doors in the meantime.
    if (r.truck && f.riders.some(o => o.truck && (o.mode === 'leaving' || o.getOut))) return
    releaseSeat(f, r)
  }
}
