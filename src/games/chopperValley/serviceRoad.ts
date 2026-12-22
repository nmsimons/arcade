import { trail, type Journey, type Point } from './errands.ts'
import type { Flight } from './flight.ts'
import { bays } from './motorPool.ts'
import { place, release, type Parked } from './parking.ts'
import { truckStep } from './pickup.ts'
import { crossingTime } from './pilot.ts'
import { lanes } from './roadSurvey.ts'
import type { DriveId } from './story/stations.ts'
import { cabPose } from './truckCab.ts'
import { walkingHeight } from './valley.ts'

type Person = Flight['staff'][number]
export type Driving = {
  id: DriveId
  phase: 'enter' | 'road' | 'exit'
  time: number
  speed: number
  steer: number
  turn: number
  braking: boolean
  distance: number
  blocked: number
  interrupted?: boolean
}

// Reverse parked, nose towards the access track. Ease out of the bay
// and pick up the actual pair of tyre marks, stopping before the steps.
function valveTrack() {
  const bay = bays.find((b) => b.id === 'hydro')!
  const points = lanes[7].slice(0, 56).map(([x, y], i) => {
    const t = Math.min(1, i / 11)
    return { x, y: bay.y + (y - bay.y) * t * t * (3 - 2 * t), distance: 0 }
  })
  for (let i = 1; i < points.length; i++) {
    const p = points[i],
      before = points[i - 1]
    p.distance = before.distance + Math.hypot(p.x - before.x, p.y - before.y)
  }
  const length = points.at(-1)!.distance
  function at(d: number) {
    d = Math.max(0, Math.min(length, d))
    let i = 1
    while (points[i].distance < d) i++
    const a = points[i - 1],
      b = points[i]
    const t = (d - a.distance) / (b.distance - a.distance)
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  }
  function sample(d: number) {
    const a = at(d - 1.6),
      b = at(d + 1.6)
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    return { ...at(d), c: Math.cos(angle), s: Math.sin(angle), angle }
  }
  return { length, sample }
}
let track: ReturnType<typeof valveTrack> | undefined
const access = () => (track ??= valveTrack())
export function cabStops(cab: DriveId) {
  const road = access()
  const step = (d: number): Point => {
    const door = truckStep(road.sample(d), -1)
    return { ...trail(door.x, door.y), cab }
  }
  const from = truckStep({ ...bays.find((b) => b.id === cab)!, s: 0 }, -1)
  return [{ ...trail(from.x, from.y), cab }, step(road.length)]
}

function doorClear(f: Flight, person: Person, car: Parked) {
  const door = truckStep(car, -1)
  const clear = (p: { x: number; y: number; z: number }, distance: number) =>
    Math.abs(p.z - car.z) > 1.86 || Math.hypot(p.x - door.x, p.y - door.y) > distance
  return (
    clear(f.pilot, 1.43) &&
    clear(f.truck, 3.12) &&
    clear(f, 3.36) &&
    f.staff.every((a) => a === person || clear(a, 1.15))
  )
}

function advance(f: Flight, car: Parked, driver: Driving, dt: number) {
  const { sample, length } = access()
  const { speed, distance } = driver
  // Brake for a walker or a parked aircraft before the bumper reaches
  // them. Never drag an obstructed truck back onto an authored spline.
  const ahead = (p: { x: number; y: number; z: number }, radius: number) => {
    const dx = p.x - car.x,
      dy = p.y - car.y
    const u = dx * car.c + dy * car.s
    if (Math.abs(p.z - car.z) > 2.4 || u < -2 - radius || Math.abs(dy * car.c - dx * car.s) > 1.17 + radius)
      return Infinity
    return Math.max(0, u - radius - 2.76)
  }
  let room = Math.min(length - distance, ahead(f.pilot, 0.47), ahead(f.truck, 2.4), ahead(f, 3.65))
  for (const a of f.staff) if (a.trip?.driving !== driver) room = Math.min(room, ahead(a, 0.4))
  const goal = Math.min(5.4, Math.sqrt(Math.max(0, room) * 6))
  const v = Math.max(speed - dt * 4.6, Math.min(speed + dt * 2.3, goal))
  const d = Math.min(distance + v * dt, distance + room)
  const next = sample(d),
    after = sample(d + 1.5)
  const bend = after.angle - next.angle
  const steer = Math.atan((2.79 * Math.atan2(Math.sin(bend), Math.cos(bend))) / 1.5)
  const turn = next.angle - Math.atan2(car.s, car.c)
  driver.steer += Math.min(1, dt * 7) * (steer - driver.steer)
  if (d > distance && place(f, car, next.x, next.y, next.c, next.s)) {
    driver.turn += Math.atan2(Math.sin(turn), Math.cos(turn))
    driver.distance = d
    driver.blocked = 0
  } else driver.blocked += dt
  car.speed = driver.speed = driver.distance > distance && d < length ? v : 0
  driver.braking = car.speed < speed || !car.speed
  if (driver.blocked > 5) driver.interrupted = true
  return driver.distance >= length || driver.interrupted
}

function seat(a: Person, car: Parked, d: Driving) {
  const { x, y, yaw } = cabPose(-1, cabClock(d), d.phase === 'enter', 0, 0, undefined, undefined, false, 0, false, true)
  a.x = car.x + x * car.c - y * car.s
  a.y = car.y + y * car.c + x * car.s
  a.z = car.z
  a.yaw = Math.atan2(car.s, car.c) + yaw
}
export function cabClock(d: Driving) {
  return d.phase === 'enter' ? crossingTime - d.time : d.phase === 'exit' ? d.time : 0
}

// The driver stays on the roster. During the transfer and journey the
// vehicle draws that person's rig once, using the pilot's cab contacts.
export function driveToWork(f: Flight, a: Person, j: Journey, dt: number) {
  const from = j.path[j.next - 1],
    id = from.cab!
  const car = f.parking.cars.find((c) => c.id === id)!
  let d = j.driving
  if (!d) {
    const step = truckStep(car, -1)
    if (a.profile.car !== id || Math.hypot(a.x - step.x, a.y - step.y) > 0.12 || car.speed) return 'walk'
    if (!doorClear(f, a, car)) return j.elapsed > 4 ? 'walk' : undefined
    release(f, car)
    d = j.driving = {
      id,
      phase: 'enter',
      time: 0,
      speed: 0,
      steer: 0,
      turn: 0,
      braking: false,
      distance: 0,
      blocked: 0,
    }
  }
  if (car.speed !== d.speed || car.slide || car.spin) {
    d.interrupted = true
    d.speed = 0
  }
  if (d.phase === 'road') {
    if (d.interrupted || advance(f, car, d, dt)) {
      if (!car.speed && !car.slide && !car.spin && doorClear(f, a, car)) d.phase = 'exit'
    }
  } else {
    d.time = Math.min(crossingTime, d.time + dt)
    if (d.time === crossingTime && d.phase === 'enter') {
      d.phase = 'road'
      d.time = 0
    }
  }
  seat(a, car, d)
  if (d.phase === 'exit' && d.time === crossingTime) {
    a.z = walkingHeight(a.x, a.y, car.z, f.parking, 0.27)
    j.driving = undefined
    // The sill is a step inside the walking clearance. Step out from
    // the door before turning to pass the front wheel.
    j.passing = [{ x: a.x + car.s * 0.94, y: a.y - car.c * 0.94 }]
    return d.interrupted ? 'walk' : 'done'
  }
}
