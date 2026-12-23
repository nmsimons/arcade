import { trail, type Journey, type Point } from './errands.ts'
import { visit, visitDuration } from './boarding.ts'
import { carStep, fuelRoute } from './fuelStop.ts'
import { ease } from './gait.ts'
import type { CustomerCar } from './fillingStation.ts'
import { overlap } from './vehicleContact.ts'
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
  id: DriveId | CustomerCar
  phase: 'enter' | 'road' | 'exit'
  time: number
  speed: number
  steer: number
  turn: number
  braking: boolean
  distance: number
  blocked: number
  signal?: number
  interrupted?: boolean
}

// Reverse parked, nose towards the access track. Ease out of the bay
// and pick up the actual pair of tyre marks, stopping before the steps.
function valveTrack() {
  const bay = bays.find((b) => b.id === 'hydro')!
  return lanes[7].slice(0, 56).map(([x, y], i) => {
    const t = Math.min(1, i / 11)
    return { x, y: bay.y + (y - bay.y) * t * t * (3 - 2 * t) }
  })
}

// Both the hydro truck and the town cars travel in metres along their
// surveyed paths. Look either side of the axle to smooth changes of heading.
function makeTrack(id: Driving['id'], outbound: boolean) {
  const town = id !== 'hydro'
  const route = town ? fuelRoute(id, outbound) : valveTrack()
  let length = 0
  const points = route.map(({ x, y }, i) => {
    if (i) length += Math.hypot(x - route[i - 1].x, y - route[i - 1].y)
    return { x, y, distance: length }
  })
  function at(d: number) {
    if (d <= 0) return points[0]
    if (d >= length) return points.at(-1)!
    let lo = 0, hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid].distance < d) lo = mid
      else hi = mid
    }
    const a = points[lo], b = points[hi]
    const t = (d - a.distance) / (b.distance - a.distance)
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  }
  function sample(d: number) {
    const { x, y } = at(d)
    // A local parks square to the pump or the bay for the door handoff.
    if (town && (d <= 0 || d >= length)) {
      const west = (d <= 0) === outbound
      return { x, y, c: west ? -1 : 1, s: 0, angle: west ? Math.PI : 0 }
    }
    const radius = town ? Math.min(.78, d, length - d) : 1.6
    const a = at(d - radius), b = at(d + radius)
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    return { x, y, c: Math.cos(angle), s: Math.sin(angle), angle }
  }
  return { length, sample }
}

const tracks = new Map<string, ReturnType<typeof makeTrack>>()
function track(id: Driving['id'], outbound: boolean) {
  const key = id + outbound
  if (!tracks.has(key)) tracks.set(key, makeTrack(id, outbound))
  return tracks.get(key)!
}

export function cabStops(cab: DriveId) {
  const road = track(cab, false)
  const step = (d: number): Point => {
    const door = truckStep(road.sample(d), -1)
    return { ...trail(door.x, door.y), cab }
  }
  const from = truckStep({ ...bays.find((b) => b.id === cab)!, s: 0 }, -1)
  return [{ ...trail(from.x, from.y), cab }, step(road.length)]
}

const stepAt = (car: Parked) => car.tray ? truckStep(car, -1) : carStep(car)
function doorClear(f: Flight, person: Person, car: Parked) {
  const door = stepAt(car)
  const clear = (p: { x: number; y: number; z: number }, distance: number) =>
    Math.abs(p.z - car.z) > 1.86 || Math.hypot(p.x - door.x, p.y - door.y) > distance
  return (
    clear(f.pilot, 1.43) &&
    clear(f.truck, 3.12) &&
    clear(f, 3.36) &&
    f.staff.every((a) => a === person || clear(a, 1.15))
  )
}

// The front corner swings well outside the tyre marks on the two
// turnarounds. Sweep the actual car along the bend so it can wait for a
// pedestrian, but still pull in beside a parked SUV.
function streetClearance(f: Flight, car: Parked, driver: Driving, road: ReturnType<typeof makeTrack>) {
  const remaining = road.length - driver.distance
  const near = (p: { x: number; y: number; z: number }) =>
    Math.abs(p.x - car.x) < 15 && Math.abs(p.y - car.y) < 15 && Math.abs(p.z - car.z) < 2.4
  const people: Pick<Person, 'x' | 'y'>[] = []
  if (near(f.pilot)) people.push(f.pilot)
  if (f.pepper && near(f.pepper)) people.push(f.pepper)
  if (f.dog && near(f.dog)) people.push(f.dog)
  for (const a of f.staff) if (a.trip?.driving !== driver && near(a)) people.push(a)
  const vehicles = f.parking.cars.filter(b => b !== car && near(b))
  const traffic = f.traffic.filter(near)
  const truck = near(f.truck)
  if (!truck && !people.length && !vehicles.length && !traffic.length) return remaining
  const probe = { ...car }
  const stride = .36
  for (let d = stride; d < Math.min(remaining, 9) + stride; d += stride) {
    const p = road.sample(driver.distance + d)
    Object.assign(probe, p)
    if ((truck && overlap(f.truck, probe)) || vehicles.some(b => overlap(probe, b)) || traffic.some(b => overlap(b, probe)))
      return Math.max(0, d - 2 * stride)
    for (const a of people) {
      const x = a.x - p.x, y = a.y - p.y
      if (Math.abs(x * p.c + y * p.s) < car.length / 2 + .48 && Math.abs(y * p.c - x * p.s) < car.width + .5)
        return Math.max(0, d - 2 * stride)
    }
  }
  return remaining
}

function advance(f: Flight, car: Parked, driver: Driving, dt: number, outbound: boolean) {
  const road = track(driver.id, outbound)
  const { sample, length } = road
  const { speed, distance } = driver
  // Brake before reaching a parked aircraft. The hydro truck follows
  // its gently curving track, with no street traffic to negotiate.
  const ahead = (p: { x: number; y: number; z: number }, radius: number) => {
    const dx = p.x - car.x,
      dy = p.y - car.y
    const u = dx * car.c + dy * car.s
    if (Math.abs(p.z - car.z) > 2.4 || u < -2 - radius || Math.abs(dy * car.c - dx * car.s) > 1.17 + radius)
      return Infinity
    return Math.max(0, u - radius - 2.76)
  }
  let room = Math.min(length - distance, ahead(f, 3.65))
  let limit = 5.4
  if (driver.id === 'hydro') {
    room = Math.min(room, ahead(f.pilot, .47), ahead(f.truck, 2.4))
    for (const a of f.staff) if (a.trip?.driving !== driver) room = Math.min(room, ahead(a, .4))
  } else {
    room = Math.min(room, streetClearance(f, car, driver, road))
    limit = distance < 15 || length - distance < 17 ? 3.15 : 6.6
    driver.signal = distance < 11 ? -1 : length - distance < 24 && length - distance > 4 ? 1 : 0
  }
  const goal = Math.min(limit, Math.sqrt(Math.max(0, room) * 6))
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
  // Give someone blocking Main Street time to move on. Leaving the
  // car in a live lane turns a temporary queue into a permanent one.
  if (driver.id === 'hydro' && driver.blocked > 5) driver.interrupted = true
  return driver.distance >= length || driver.interrupted
}

function seat(a: Person, car: Parked, d: Driving) {
  const { x, y, yaw } = d.id === 'hydro'
    ? cabPose(-1, cabClock(d), d.phase === 'enter', 0, 0, undefined, undefined, false, 0, false, true)
    : carSeat(d)
  a.x = car.x + x * car.c - y * car.s
  a.y = car.y + y * car.c + x * car.s
  a.z = car.z
  a.yaw = Math.atan2(car.s, car.c) + yaw
}
export function cabClock(d: Driving) {
  return d.phase === 'enter' ? crossingTime - d.time : d.phase === 'exit' ? d.time : 0
}

export function carVisit(d: Driving) {
  const time = cabClock(d)
  const person = visit(d.phase === 'enter' ? visitDuration - time : time)
  if (person) {
    // Pause on the sill while the door closes. The next stride belongs
    // to the resident's own itinerary.
    person.gait = undefined
    person.distance = 0
  }
  return person
}

function carSeat(d: Driving) {
  const t = carVisit(d)?.progress ?? 0
  const shift = ease(t/.62), across = ease((t-.42)/.58)
  const side = d.id === 'market' ? -.3665 : -.3485
  return {
    x: .025 + (.243 - .84*across - .025)*shift,
    y: side + (-.21 - 1.209*t - side)*shift,
    yaw: (d.phase === 'enter' ? 1 : -1)*Math.PI/2*ease(t/.48),
  }
}

// The driver stays on the roster. During the transfer and journey the
// vehicle draws that person's rig once, using the pilot's cab contacts.
export function driveLeg(f: Flight, a: Person, j: Journey, dt: number) {
  const from = j.path[j.next - 1],
    id = from.cab!
  const car = f.parking.cars.find((c) => c.id === id)!
  let d = j.driving
  if (!d) {
    const step = stepAt(car)
    if (a.profile.car !== id || Math.hypot(a.x - step.x, a.y - step.y) > 0.12 || car.speed) return 'walk'
    if (!doorClear(f, a, car)) return !j.fuel && j.elapsed > 4 ? 'walk' : undefined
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
    if (d.interrupted || advance(f, car, d, dt, !!j.path[j.next+1]?.nozzle)) {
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
    if (!j.fuel || d.interrupted) j.passing = [{ x: a.x + car.s * 0.94, y: a.y - car.c * 0.94 }]
    return d.interrupted ? 'walk' : 'done'
  }
}
