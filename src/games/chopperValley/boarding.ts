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

export function pickupVehicle(f: Flight, person: Flight['staff'][number]) {
  const heli = Math.hypot(person.x - f.x, person.y - f.y)
  const truck = Math.hypot(person.x - f.truck.x, person.y - f.truck.y)
  const canFly = heli < 21 && Math.abs(person.z - f.z) < 0.31
  if (f.day && truck < 45 && Math.abs(person.z - f.truck.z) < 0.4 && (!canFly || truck < heli))
    return 'truck'
  if (canFly) return 'heli'
}

// A selects the slider along the whole rear cabin. Keep the forward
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

// Leave the step to the guest. The pilot stands beside the forward
// jamb, slightly turned towards the latch on the same side as the seat.
export function handleMark(f: Flight, side: number) {
  return { ...rearPosition(f, side, 1.615, .055), yaw: f.yaw - side * (Math.PI/2 + .41) }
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
