import type { Flight } from './flight.ts'
import { contact, free } from './vehicleContact.ts'
import { bays, ground, streetGround } from './valley.ts'
import { nearPaving } from './roadSurface.ts'

export function createParking(truck?: ReturnType<typeof import('./pickup.ts').pickup>, training = false) {
  const cars = bays.filter(bay => bay.training === training).map((bay) => ({
    ...bay,
    s: 0,
    z: bay.tray ? 0.01 : 0.007,
    grade: 0,
    slope: 0,
    speed: 0,
    slide: 0,
    spin: 0,
    pitch: 0,
    roll: 0,
    pitchRate: 0,
    rollRate: 0,
  }))
  return { cars, moved: [] as typeof cars, mask: 0, truck, training, washedOut: false, campRows: 4,
    upgrades: {} as { gym?: true; helipad?: true; swing?: true; ceremony?: true; shelter?: true; lodge?: true } }
}
export type Parking = ReturnType<typeof createParking>
export type Parked = Parking['cars'][number]

export function release(f: Flight, car: Parked) {
  const bit = 1 << car.index
  if (f.parking.mask & bit) return
  f.parking.mask |= bit
  f.parking.moved.push(car)
}

// Blend onto the crown of the road over a tyre contact patch.
function tread(x: number, y: number) {
  if (nearPaving(x, y)) return streetGround(x, y, 0.32) + 0.007
  return ground(x, y) + 0.007
}
export function place(f: Flight, car: Parked, x: number, y: number, c = car.c, s = car.s) {
  const half = car.length / 2
  for (const a of f.staff) {
    if (Math.abs(a.z - car.z) > 1.7 || a.trip?.driving?.id===car.id) continue
    const u = a.x - x,
      v = a.y - y
    if (Math.abs(u * c + v * s) < half + 0.31 && Math.abs(v * c - u * s) < car.width + 0.31) return false
  }
  const n = Math.ceil((half - 0.3) / 0.56)
  for (let i = -n; i <= n; i++) {
    const a = ((half - 0.3) * i) / n
    for (let j = -2; j <= 2; j++) {
      const b = ((car.width - 0.3) * j) / 2
      const px = x + a * c - b * s,
        py = y + a * s + b * c
      // Ground also contains roofs. Check the full perimeter before
      // sampling wheel heights so a tyre cannot climb onto a building.
      if (Math.abs(i) === n || Math.abs(j) === 2) {
        const u = (half * i) / n,
          v = (car.width * j) / 2
        if (Math.abs(ground(x + u * c - v * s, y + u * s + v * c) - car.z) > 0.38) return false
      }
      if (!free(f, px, py, car.z)) return false
    }
  }
  const l = half * 0.64,
    w = car.width * 0.86
  const h = (u: number, v: number) => tread(x + u * c - v * s, y + u * s + v * c)
  const a = h(l, w),
    b = h(l, -w),
    d = h(-l, w),
    e = h(-l, -w)
  if (Math.max(a, b, d, e) - Math.min(a, b, d, e) > 0.42) return false
  car.z = (a + b + d + e) / 4
  car.slope = (a + b - d - e) / (4 * l)
  car.grade = (a + d - b - e) / (4 * w)
  car.x = x
  car.y = y
  car.c = c
  car.s = s
  return true
}
function settle(car: Parked) {
  car.speed = car.slide = car.spin = 0
}
function move(f: Flight, car: Parked, dt: number) {
  car.pitchRate -= dt * (165 * car.pitch + 15 * car.pitchRate)
  car.rollRate -= dt * (180 * car.roll + 14 * car.rollRate)
  car.pitch += dt * car.pitchRate
  car.roll += dt * car.rollRate
  if (!car.speed && !car.slide && !car.spin) return
  // Locked wheels dissipate the velocity in world space. Spinning
  // changes the car's heading without steering the skid.
  const dx = car.c * car.speed - car.s * car.slide,
    dy = car.s * car.speed + car.c * car.slide
  const a = car.spin * dt,
    c = Math.cos(a),
    s = Math.sin(a)
  if (!place(f, car, car.x + dx * dt, car.y + dy * dt, car.c * c - car.s * s, car.c * s + car.s * c)) {
    car.pitchRate -= car.speed * 0.12
    car.rollRate -= car.slide * 0.14
    settle(car)
    return
  }
  const speed = Math.hypot(dx, dy)
  const drag = 4.8 + (1.9 * Math.abs(car.slide)) / Math.max(0.01, speed)
  const scale = Math.max(0, 1 - (drag * dt) / Math.max(0.01, speed))
  car.speed = (dx * car.c + dy * car.s) * scale
  car.slide = (dy * car.c - dx * car.s) * scale
  car.spin = Math.sign(car.spin) * Math.max(0, Math.abs(car.spin) * (1 - 2.3 * dt) - 0.65 * dt)
}

type Striker = Flight['truck'] | Flight['traffic'][number] | Parked
type ShiftTruck = (dx: number, dy: number) => void
function collide(f: Flight, d: Striker, car: Parked, shiftTruck?: ShiftTruck) {
  const hit = contact(d, car)
  if (!hit) return
  const { nx, ny, gap, split, closing } = hit
  if (closing > 0) release(f, car)
  const depth = gap + 0.001
  let push = depth * (1 - split)
  if (push && !place(f, car, car.x + nx * push, car.y + ny * push)) {
    push = 0
    settle(car)
  }
  const back = depth - push
  if ('index' in d) {
    if (!place(f, d, d.x - nx * back, d.y - ny * back)) settle(d)
  } else if (shiftTruck) {
    shiftTruck(-nx * back, -ny * back)
  } else {
    d.x -= nx * back
    d.y -= ny * back
  }
  return closing
}

export function parkedContact(f: Flight, shiftTruck: ShiftTruck) {
  let impact = 0
  for (const car of f.parking.cars) impact = Math.max(impact, collide(f, f.truck, car, shiftTruck) ?? 0)
  return impact
}

export function updateParking(f: Flight, dt: number) {
  for (const car of f.parking.moved) {
    // A vehicle under power is advanced by its driver. An impact
    // changes its velocity and hands it back to the normal skid solver.
    const driver = f.staff.find(a=>a.trip?.driving?.id===car.id)?.trip?.driving
    if(driver && car.speed===driver.speed && !car.spin && !car.slide)continue
    move(f, car, dt)
  }
  for (const car of f.parking.moved) {
    if (car.speed || car.slide || car.spin)
      for (const other of f.parking.cars) if (other !== car) collide(f, car, other)
    for (const driver of f.traffic) collide(f, driver, car)
  }
}
