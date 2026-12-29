import type { Flight } from './flight.ts'
import { ease, patrol } from './gait.ts'

// A round trip begins and ends in the seat. Cross the sill one foot at
// a time, walk out, turn on planted feet, then approach the same doorway.
// Use the same patrol clock on both legs, including acceleration and braking.
const stride = 0.62
const steps = 4
const beat = 0.54
export const walk = (steps + 1) * beat
const turn = 5 * beat
export const cross = 2.24
export const returnStart = cross + walk + turn
export const visitDuration = returnStart + walk + cross

// The pose and sound follow the same boot contacts, reversed on boarding.
export const bootTimes = {
  lead: { leaveSeat: 0.52, step: 1.08, leaveStep: 1.21, ground: 1.81 },
  trail: { leaveSeat: 0.76, step: 1.38, leaveStep: 1.56, ground: 2.16 },
}

// Sole contacts on the front step while facing the cabin.
export const tread = { lead: -.054, trail: .347, across: 1.166, height: .462 }

export const cabBootTimes = {
  lead: { leaveSeat: 0.44, step: 1.02, leaveStep: 1.18, ground: 1.86 },
  trail: { leaveSeat: 0.81, step: 1.36, leaveStep: 1.62, ground: 2.28 },
}

// Leave time to reach the latch from either side before the hinge swings.
export const frontDoor = (time: number) => ease((time - 0.22) / 0.53) * (1 - ease((time - 2.06) / 0.55))

export function rearPosition(f: Flight, side: number, across: number, along = -0.95) {
  return {
    x: f.x + along * Math.cos(f.yaw) - side * across * Math.sin(f.yaw),
    y: f.y + along * Math.sin(f.yaw) + side * across * Math.cos(f.yaw),
  }
}

// The skids, the tail and the sweep of its rotor. Nobody plans a route
// through here, though the helicopter can land over someone waiting.
export function underAircraft(f: Flight, x: number, y: number) {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const along = (x - f.x) * c + (y - f.y) * s
  const across = Math.abs((y - f.y) * c - (x - f.x) * s)
  return along > -8.15 && along < 2.96 && across < (along < -5.1 ? 1.55 : 1.35)
}

// Both vehicles carry three fares. A door and a seat are separate:
// the whole party can file through one slider on the utility aircraft.
export const passengerCapacity = 3
export const benchPitch = .632

export function riderFor(f: Flight, id: string) {
  return f.riders.find(r => r.person.profile.id === id)
}

export function rearSeat(f: Flight, side: number) {
  return f.riders.find(r => !r.truck && (r.seat ?? r.side) === side && r.mode !== 'walking')
}

export function atStep(f: Flight, side: number) {
  return f.riders.find(r => !r.truck && r.side === side && (r.mode === 'boarding' || r.mode === 'leaving'))
}

type Passenger = Flight['riders'][number]

export function slideAcross(r: Passenger, from: number, to: number) {
  r.seat = to
  if (from !== to) r.slide = { from, to, time: 0, duration: .54 * Math.abs(from - to) }
}

// Plan without moving anybody. A walk-up party and a rescue on the
// pilot line both need the seat beside their slider. Keep the seating
// order and never ask a patient to shuffle across the bench.
export function rearBench(occupied: Passenger[], side: number) {
  if (occupied.length >= passengerCapacity ||
      occupied.some(r => r.truck || r.mode !== 'riding' || r.getOut || r.slide)) return
  const seated = occupied.slice().sort((u, v) => side * ((u.seat ?? u.side) - (v.seat ?? v.side)))
  if (seated.some((r, i) => r.assisted && r.side !== (i - 1) * side)) return
  return () => seated.forEach((r, i) => {
    slideAcross(r, r.seat ?? r.side, (i - 1) * side)
    r.side = -side
  })
}

export function takeSeat(f: Flight, passenger: Passenger) {
  if (f.riders.length >= passengerCapacity) throw Error('No passenger seats available')
  f.riders.push(passenger)
}

export function releaseSeat(f: Flight, passenger: NonNullable<Flight['rider']>) {
  const i = f.riders.indexOf(passenger)
  if (i >= 0) f.riders.splice(i, 1)
}

export function readyToTravel(f: Flight, road = false) {
  return f.riders.every(r => !!r.truck === road && r.mode === 'riding' && !r.slide &&
    (!r.group || r.group.every(id => riderFor(f, id))))
}

// The pilot can sit down while SUV guests are still on their way. Keep the
// wheels still until everyone due to get in or out has finished with a door.
export const roadGuest = (f: Flight) =>
  f.riders.find(r => r.truck && r.mode !== 'walking' && (r.mode !== 'riding' || r.getOut))

// Someone using either right-hand door needs the ground beside the other.
export const rightDoorsBusy = (f: Flight) =>
  f.riders.some(r => r.truck && r.side > 0 && r.mode !== 'walking' && (r.front || r.mode !== 'riding'))

export function pickupVehicle(
  f: Flight,
  person: Flight['staff'][number],
  trip?: { flight: boolean; charter: boolean },
  party = [person],
) {
  const range = (a: typeof person, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
  const canFly = f.aircraft.rearSeats && party.every(a => range(a, f) < 21 && Math.abs(a.z - f.z) < .31)
  const canDrive = f.day && party.every(a => range(a, f.truck) < 45 && Math.abs(a.z - f.truck.z) < .4)
  // A charter is flown from pickup. For other remote trips the SUV
  // can still ferry guests to an aircraft parked away from them.
  if (trip?.charter || f.day?.jobs.some(j => j.rescue?.call === 'sar' && j.rescue.id === person.profile.id))
    return canFly && !f.rider?.truck ? 'heli' : undefined
  // A second invitation is for the vehicle the first guest is using.
  if (f.rider) return f.rider.truck ? (canDrive ? 'truck' : undefined) : (canFly ? 'heli' : undefined)
  if (trip?.flight && canFly) return 'heli'
  if (canDrive && (!canFly || range(person, f.truck) < range(person, f)))
    return 'truck'
  if (canFly) return 'heli'
}

export function readyForPassenger(f: Flight, allowIndoorInvite = false) {
  return f.grounded && !f.crash && !f.bouncing && !f.unattended && Math.hypot(f.vx, f.vy) <= .1 &&
    f.pilot.mode === 'walking' && f.pilot.travel.mode === 'ground' && !f.pilot.rappel && (allowIndoorInvite || !f.rooms?.cut) &&
    !f.kit.transfer && f.kit.place !== 'hands' && f.hose.place === 'pump' && !f.hose.transfer
}

// X selects the slider along the whole rear cabin. Keep the forward
// step free for E to enter the cockpit when somebody is already aboard.
export function rearReach(f: Flight, unloading: boolean) {
  if (!f.aircraft.rearSeats) return 0
  const dx = f.pilot.x - f.x, dy = f.pilot.y - f.y
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const along = dx * c + dy * s, across = dy * c - dx * s
  if (Math.abs(f.pilot.z - f.z) > 0.4 || Math.abs(across) < 1 ||
      Math.abs(across) > 3.35 || along < -2.55 || along > (unloading ? 0.54 : 1.55)) return 0
  return Math.sign(across)
}

// Face the centre of the opening with room to turn a patient. For an
// unassisted passenger, leave them the step and stand by the latch.
export const transferDistance = 2.1
export function handleMark(f: Flight, side: number) {
  if (f.carry) return { ...rearPosition(f, side, transferDistance), yaw: f.yaw - side * Math.PI / 2 }
  const across = rearSeat(f, side)?.assisted ? 1.705 : 1.615
  return { ...rearPosition(f, side, across, .055), yaw: f.yaw - side * (Math.PI/2 + .41) }
}

// The handle and the step are closer than the surrounding invitation
// area. At either end of the slider the pilot can work the latch.
export function atSlider(f: Flight, side: number) {
  const p = f.pilot
  const grip = handleMark(f, side), step = rearPosition(f, side, 1.55)
  return Math.hypot(p.x - grip.x, p.y - grip.y) < 1.25 ||
    Math.hypot(p.x - step.x, p.y - step.y) < 1.25
}

// The latches belong to the aircraft. A guest can arrive at an already
// open door, and opening one side never moves the other side.
export function rearDoors() {
  return {
    left: { open: false, phase: 0 },
    right: { open: false, phase: 0 },
    handle: null as { side: number; elapsed: number; time: number; around: boolean } | null,
  }
}

export function slider(f: Flight, side: number) {
  return side > 0 ? f.sliders.right : f.sliders.left
}

export function rearOpening(f: Flight, side: number) {
  return ease(slider(f, side).phase)
}

export const trafficWait = 5
export function visit(time: number) {
  if (!(time >= 0 && time < visitDuration)) return
  const entering = time >= returnStart
  const age = Math.min(time, visitDuration - time)
  const progress = ease((age - 0.51) / (cross - 0.51))
  const gait = age >= cross ? patrol(time - cross, stride * steps, 2) : undefined
  const distance = gait ? gait.along + (stride * steps) / 2 : 0
  const open = ease(age / 0.59) * (1 - ease((age - cross) / 0.57))
  return { entering, progress, gait, distance, open }
}
export type Visit = NonNullable<ReturnType<typeof visit>>

// A driver with equipment walks round from the cab, works the locker
// while stationary, then retraces the route and takes the same seat.
export function equipmentVisit(time: number) {
  const arrival = cross + walk
  const pause = 2.86
  const held = Math.max(0, Math.min(time - arrival, pause))
  const user = visit(time - held)
  const open = ease(held / 0.7) * ease((pause - held) / 0.7)
  return { user, open }
}
