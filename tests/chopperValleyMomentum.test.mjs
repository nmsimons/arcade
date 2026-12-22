import { createTraffic, impactTraffic } from './helpers/chopper-valley-traffic.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { contact } from '../src/games/chopperValley/vehicleContact.ts'
import { mainStreet } from '../src/games/chopperValley/district.ts'
import { obstruction, deckHeight, bays } from '../src/games/chopperValley/valley.ts'
import { combustion } from '../src/games/chopperValley/motor.ts'
import { pickupRpm } from '../src/games/chopperValley/v8.ts'
import { chassis, oneMph } from '../src/games/chopperValley/driving.ts'

function approach(x, y, yaw, speed, traffic=createTraffic()) {
  const f = { ...initialFlight(), traffic },
    d = f.truck
  Object.assign(d, { x, y, c: Math.cos(yaw), s: Math.sin(yaw), speed, ready: true, blend: 1 })
  Object.assign(f.pilot, { mode: 'driving', x, y, z: d.z, focus: 1, yaw })
  const tick = (throttle = 0) => step(f, { ...neutral(), walk: { x: 0, y: 0, across: 0, throttle } })
  return { f, d, tick }
}

test('a rear impact accelerates the saloon and both drivers keep rolling', () => {
  const { f, d, tick } = approach(317.06, 122.5, 0, 21,impactTraffic())
  const a = f.traffic.find((c) => c.kind === 'sedan')
  const start = a.speed
  for (let i = 0; i < 50 && d.bumpTime < 0; i++) tick(1)
  assert.ok(d.metal && d.bump > 0.55)
  assert.ok(a.speed > start + 4 && d.speed > 9 && a.speed > d.speed)
  const x = d.x
  for (let i = 0; i < 55; i++) {
    tick()
    assert.ok(a.x - d.x >= 4.159)
  }
  assert.ok(d.x > x + 6)
})

test('vehicle contact conserves linear momentum, accounts for weight and does not kick twice', () => {
  for (const kind of ['sedan', 'bus', 'timber']) {
    const { f, d } = approach(0, 0, 0, 12)
    const a = f.traffic.find((c) => c.kind === kind)
    Object.assign(a, { x: a.length / 2 + 2.15, y: 0, c: 1, s: 0, z: 0, speed: 0 })
    const mass = { sedan: 0.77, bus: 5.6, timber: 8 }[kind]
    contact(d, a)
    assert.ok(Math.abs(d.speed + mass * a.speed - 12) < 1e-6)
    assert.ok(d.speed ** 2 + mass * a.speed ** 2 < 144)
    assert.ok(kind === 'sedan' ? d.speed > 5 : a.speed < 2.3)
    assert.equal(d.spin, 0)
    assert.equal(a.spin, 0)
    const after = d.speed
    contact(d, a)
    assert.equal(d.speed, after)
  }
})

test('a side strike displaces the other driver before the tyres recover and the lane follower resumes', () => {
  const { f, d, tick } = approach(328.56, 117, 1.6, 17,impactTraffic())
  const a = f.traffic.find((c) => c.kind === 'sedan')
  const start = a.y
  let rotation = 0
  for (let i = 0; i < 90; i++) {
    tick()
    rotation = Math.max(rotation, Math.abs(a.spin))
  }
  assert.ok(d.metal && rotation > 0.35 && a.y > start + 0.65)
  for (let i = 0; i < 510; i++) tick()
  assert.ok(a.speed > 2 && Math.hypot(a.spin, a.slide) < 0.02)
})

test('handbrakes hold a light tap but a hard shove clears the bay and moves the roof and hull', () => {
  const tap = approach(298, 116.5, -Math.PI / 2, 1.8)
  for (let i = 0; i < 90; i++) tap.tick()
  const parked = tap.f.parking.moved[0]
  assert.ok(tap.d.metal)
  assert.deepEqual([parked.x, parked.y, parked.s], [298, 113.25, 0])

  const { f, d, tick } = approach(293.64, 113.25, 0, 10)
  for (let i = 0; i < 10 && !d.metal; i++) tick()
  const car = f.parking.moved[0]
  assert.ok(car.speed * car.c - car.slide * car.s > d.speed && d.speed > 4)
  for (let i = 0; i < 180; i++) tick()
  assert.ok(car.x > 302 && car.x < 303 && !car.speed)
  for (const [x, occupied] of [
    [298, false],
    [car.x, true],
  ]) {
    assert.equal(obstruction(x, 113.25, 0, f.parking) > 1, occupied)
    assert.equal(deckHeight(x, 113.25, 0, false, f.parking) > 1, occupied)
  }
  const stop = car.x
  for (let i = 0; i < 120; i++) tick()
  assert.equal(car.x, stop)
  assert.ok(obstruction(298, 113.25, 0, initialFlight().parking) > 1)
})

test('a parked fire engine slides less than a saloon and a corner hit turns the body clear of the wall', () => {
  const bay = bays.find((b) => b.id === 'engine')
  const heavy = approach(bay.x - bay.length / 2 - 2.36, bay.y, 0, 10)
  const corner = approach(299.55, 118, -Math.PI / 2, 13)
  const face=mainStreet.bakery.y+mainStreet.bakery.d/2
  for (let i = 0; i < 180; i++) {
    heavy.tick()
    corner.tick()
    const car = corner.f.parking.moved[0]
    if (car) assert.ok(car.z < 0.16 && car.y - Math.abs(car.s) * 2 - Math.abs(car.c) * car.width > face + .34)
  }
  const engine = heavy.f.parking.moved[0]
  assert.ok(engine.x > bay.x + .15 && engine.x < bay.x + 1)
  assert.ok(Math.abs(corner.f.parking.moved[0].s) > 0.25)
})

test('a shunted car can move a second parked car and both settle without passing through each other', () => {
  const { f, tick } = approach(311.64, 113.25, 0, 16)
  for (let i = 0; i < 210; i++) tick()
  const [first, second] = f.parking.moved
  assert.ok(first.x > 322 && second.x > 326)
  assert.ok(second.x - first.x >= 3.99)
  assert.equal(Math.abs(first.speed) + Math.abs(second.speed), 0)
  assert.ok(bays.length <= 32)
})

test('the V8 drops revs on both upshifts and keeps pulling to 60 mph', () => {
  for (const [speed, gear] of [[7.5, 1], [14.5, 2]]) {
    assert.ok(pickupRpm(speed, gear, 1) - pickupRpm(speed, gear + 1, 1) > 500)
  }
  assert.ok(pickupRpm(chassis.pickup.top, 3, 1) > pickupRpm(50 * oneMph, 3, 1) + 400)
  assert.ok(pickupRpm(0, 1, 0) < pickupRpm(0, 1, 1))
  assert.ok(pickupRpm(-5, -1, 1) < pickupRpm(5, 1, 1))
})

test('the two exhaust registers are centred and have no click at the loop boundary', () => {
  for (const loaded of [false, true]) {
    const data = combustion(22050, loaded)
    assert.ok(data.every(Number.isFinite))
    assert.ok(Math.abs(data.at(-1) - data[0]) < 0.18)
    assert.ok(Math.abs(data.reduce((a, b) => a + b, 0) / data.length) < 0.05)
    assert.ok(data.reduce((a, b) => a + b * b, 0) / data.length > 0.025)
  }
})
