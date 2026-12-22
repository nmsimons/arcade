import { ease } from './gait.ts'

export const oneMph = 0.44704 // metres per second

// Local X is forward. Axles are measured from the model origin, with the
// timber lorry pivoting midway between the two rear axles.
const car = {
  rear: 1.286,
  halfTrack: 0.786,
  front: 1.228,
  lock: 0.65,
  power: 4.8,
  brakes: 8.8,
  grip: 8.4,
  top: 32,
}
export const chassis = {
  car,
  sedan: car,
  // The SUV has a short nose and the extra overhang behind the rear axle.
  pickup: { ...car, rear: 1.224, front: 1.569, halfTrack: 0.823, top: 60 * oneMph, lock: 0.71 },
  ambulance: {
    rear: 1.797,
    halfTrack: 0.903,
    front: 2.054,
    lock: 0.72,
    power: 3.6,
    brakes: 8,
    grip: 7,
    top: 29,
  },
  bus: { rear: 2.87, halfTrack: 1.05, front: 2.815, lock: 0.88, power: 2.25, brakes: 6.8, grip: 6, top: 23 },
  timber: {
    rear: 2.143,
    halfTrack: 0.887,
    front: 2.482,
    lock: 0.78,
    power: 2.55,
    brakes: 6.6,
    grip: 5.8,
    top: 24,
  },
}
export type RoadKind = keyof typeof chassis
export type DriveInput = {
  steer: number
  throttle: number
  brake: number
  accelerationLimit?: number
  traction?: { direction: number; limit: number; stuck: boolean }
}
type Contact = { grass: number; paved: boolean; slope: number; bank?: boolean }
export const createDrive = () => ({
  x: 0,
  y: 0,
  c: 1,
  s: 0,
  speed: 0,
  slide: 0,
  spin: 0,
  steer: 0,
  curvature: 0,
  distance: 0,
  turn: 0,
  frontLeft: 0,
  frontRight: 0,
  braking: false,
  pitch: 0,
  pitchRate: 0,
  roll: 0,
  rollRate: 0,
})
type Drive = ReturnType<typeof createDrive>
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

// Traffic limits its rack to the available grip. The player can turn
// the pickup's wheels beyond what the tyres can hold at any speed.
export function steeringLock(kind: RoadKind, speed: number, traction = 1) {
  const { rear, front, lock, grip } = chassis[kind]
  if (kind === 'pickup') return lock
  return Math.min(lock, Math.atan2(traction * grip * (rear + front), speed * speed))
}

export function resistance(speed: number) {
  return 0.38 + 0.004 * speed * speed
}

// As in Urban Fire, the nose can turn ahead of the direction of travel.
// Keep the velocity in chassis coordinates so an impact and a powerslide
// share one sideways speed. Impact spin rotates about the centre of mass.
function skid(d: Drive, dt: number, grip: number, loose: number, load: number, angle: number, fast: number) {
  const yaw = angle * load
  if (!d.slide && !d.spin && !yaw) return
  d.x -= d.s * d.slide * dt
  d.y += d.c * d.slide * dt
  const spin = d.spin * dt
  if (spin) {
    const c = Math.cos(spin),
      s = Math.sin(spin)
    const heading = d.c * c - d.s * s
    d.s = d.s * c + d.c * s
    d.c = heading
    d.turn += spin
    d.spin -= clamp(d.spin, grip * (0.17 + 3.45 * Math.abs(d.spin)) * dt)
  }
  const c = Math.cos(yaw + spin),
    s = Math.sin(yaw + spin)
  const forward = d.speed * c + d.slide * s
  const side = d.slide * c - d.speed * s
  // Recover faster when the driver unwinds the wheel or countersteers.
  // Redirect most of the scrubbed speed along the tyres at road pace.
  const drifting = side * yaw < 0 ? load : 0
  const rate = 1.65 + 1.8 * (loose - drifting) - 0.65 * drifting * fast
  d.slide = side - clamp(side, grip * (2.7 - 1.5 * load + rate * Math.abs(side)) * dt)
  d.speed = forward
  if (loose && forward > 0)
    d.speed = Math.sqrt(forward ** 2 + (0.82 + 0.07 * fast) * loose * (side ** 2 - d.slide ** 2))
}

// Signed throttle includes reverse. Brake always wins and holds at zero.
// Only the driver knows about roads, traffic or the aircraft.
export function drive(d: Drive, kind: RoadKind, input: DriveInput, dt: number, contact?: Contact) {
  if (dt <= 0) return 0
  const spec = chassis[kind]
  const v = d.speed,
    speed = Math.abs(v)
  const throttle = clamp(input.throttle, 1)
  const terrain = input.traction
  const reversing = throttle * v < 0 && !terrain?.stuck
  let brake = Math.max(reversing ? Math.abs(throttle) : 0, Math.min(1, input.brake))
  const limit = throttle < 0 ? 7 : spec.top
  const power = spec.power * (throttle < 0 ? 0.68 : 1)
  const grass = contact?.grass ?? 0
  const grip = (contact?.paved ? 1.12 : 1) - grass * 0.32
  // Let the grade load the engine without rolling away at rest.
  // Low range has enough pull to climb back out of a gravel bank.
  const hill = (contact?.slope ?? 0) * (contact?.bank ? 2.2 : 6.8) * Math.min(1, speed)
  // Closed-throttle engine braking on the pickup. Ease out of it over
  // the first part of trigger travel for fine control in a queue.
  const lift = kind === 'pickup' ? Math.max(0, 1 - Math.abs(throttle) / 0.23) * (1 - brake) : 0
  const drag = resistance(speed) + grass * (0.38 + speed * 0.115) + lift * lift * (1.32 + 0.065 * speed)
  // The pickup's taller gears keep enough pull to overcome road drag
  // all the way to the limiter. Reverse still runs out of revs as before.
  const minPull = kind === 'pickup' && throttle > 0 ? 0.85 : 0
  const force = power * Math.max(minPull, 1 - (speed / limit) ** 2) * (1 - grass * 0.18)
  let push = brake > 0 ? 0 : throttle * force
  if (input.accelerationLimit !== undefined) {
    // An upper bound can ease off the accelerator, never add throttle.
    const budget = input.accelerationLimit + hill + drag
    push = Math.min(push, Math.max(0, budget))
    brake = Math.max(brake, Math.min(1, -budget / (spec.brakes * grip)))
  }
  const rolling = v + (push - hill) * dt
  d.speed = rolling - clamp(rolling, (drag + brake * spec.brakes * grip) * dt)
  if (terrain && (terrain.stuck || d.speed * terrain.direction > terrain.limit))
    d.speed = terrain.direction * terrain.limit || 0
  // Carry lateral speed into the handling model even when the nose is
  // well across the road. Otherwise a deep slide feels like parking.
  const pace = kind === 'pickup' ? Math.hypot(v, d.slide) : 0
  if (kind === 'pickup') {
    // Limit road speed without changing the direction of a slide.
    const nextPace = Math.hypot(d.speed, d.slide)
    if (nextPace > spec.top) {
      d.speed *= spec.top / nextPace
      d.slide *= spec.top / nextPace
    }
  }
  d.braking = brake > (d.braking ? 0.008 : 0.055)
  const target = steeringLock(kind, d.speed, grip) * clamp(input.steer, 1)
  const wheelMove = (target - d.steer) * Math.min(1, 12 * dt)
  // Wind on gently in the yard but let the driver flick from lock to lock at speed.
  const rackRate = spec.power * 0.28 + 1.15 + 0.04 * pace * pace
  d.steer += clamp(wheelMove, dt * rackRate)

  // Integrate the rear axle, then put the vehicle origin back in front
  // of it. The nose swings out and the rear wheels cut inside a turn.
  const travel = (v + d.speed) * 0.5 * dt
  const maxCurve = (grip * spec.grip) / Math.max(1, v * v)
  const applied = force > 0 ? Math.abs(push / force) : 0
  const wheelbase = spec.front + spec.rear
  const fast = ease((pace - 12) / 14)
  let curvature: number
  let loose = 0, load = 0
  if (kind === 'pickup') {
    // At parking speed the wheels trace their actual arc. At road speed
    // keep small inputs precise and use the outer rack to swing the tail.
    const rack = d.steer / spec.lock
    loose = ease((v - 5) / 6)
    load = loose * ease((Math.abs(rack) - 0.15) / 0.78)
    const planted = Math.tan(rack * Math.min(spec.lock, Math.atan(maxCurve * wheelbase))) / wheelbase
    const swing = planted * v / 16 + rack * 0.085 * fast
    curvature = planted + load * swing * (0.66 + 0.34 * applied)
  } else curvature = clamp(Math.tan(d.steer) / wheelbase, maxCurve)
  if (terrain?.stuck) curvature = 0
  d.curvature = curvature
  const angle = travel * curvature
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  const c = d.c * cos - d.s * sin,
    s = d.s * cos + d.c * sin
  d.x += 0.5 * travel * (d.c + c) + spec.rear * (c - d.c)
  d.y += 0.5 * travel * (d.s + s) + spec.rear * (s - d.s)
  d.c = c
  d.s = s
  // Integrate wheel travel in the simulation so coming into view never
  // resets the hubs. The outside wheel travels farther on every bend.
  d.distance += travel
  d.turn += angle
  const side = curvature * spec.halfTrack
  const lateral = curvature * (spec.rear + spec.front)
  d.frontLeft += travel * Math.sqrt((1 + side) ** 2 + lateral ** 2)
  d.frontRight += travel * Math.sqrt((1 - side) ** 2 + lateral ** 2)

  // The sprung body settles independently of tyres and steering.
  const pitch = clamp(((d.speed - v) / dt) * 0.008, 0.105 / spec.rear)
  const roll = clamp(v * v * curvature * 0.014, 0.087)
  d.pitchRate += ((pitch - d.pitch) * 172 - d.pitchRate * 17) * dt
  d.rollRate += ((roll - d.roll) * 118 - d.rollRate * 14) * dt
  d.pitch += d.pitchRate * dt
  d.roll += d.rollRate * dt
  const bite = kind === 'pickup' ? (contact?.paved ? 1.36 : 1 - grass * 0.25) : 1.67
  skid(d, dt, bite, loose, load, angle, fast)
  return applied
}
