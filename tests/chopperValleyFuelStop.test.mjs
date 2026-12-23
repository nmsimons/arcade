import assert from 'node:assert/strict'
import test from 'node:test'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { dt, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import {
  air,
  bin,
  fuelCap,
  fuelHandle,
  island,
  pumpRoof,
  pumps,
  standAtPump,
} from '../src/games/chopperValley/fillingStation.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { release, updateParking } from '../src/games/chopperValley/parking.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { centre } from '../src/games/chopperValley/townPaving.ts'
import { obstruction, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { overlap, vehicleBlocker } from '../src/games/chopperValley/vehicleContact.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'

const person = (f, id) => f.staff.find((a) => a.profile.id === id)
const carFor = (f, id) => f.parking.cars.find((c) => c.id === id)
function advance(f, seconds, check) {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    f.time += dt
    if (f.parking.mask) updateParking(f, dt)
    updateStaff(f, dt)
    check?.()
  }
}

test('the two lanes under Dale’s canopy stay open to the SUV while the roof catches the aircraft', () => {
  for (const y of [126, 131.24]) {
    const f = initialFlight(undefined, 0, true),
      x = 390
    const fuel = f.engine.fuel
    assert.equal(obstruction(island.x, y), pumpRoof.lip)
    assert.equal(walkingHeight(island.x, y, 6, f.parking), pumpRoof.lip)
    assert.equal(walkingHeight(island.x, y, 0, f.parking), 0)
    Object.assign(f.truck, { x, y, z: 0.025, c: 1, s: 0, ready: true, blend: 1, speed: 2 })
    Object.assign(f.pilot, { x, y, z: 0.025, mode: 'driving', focus: 1, yaw: 0 })
    for (let i = 0; i < 202; i++) step(f, { ...neutral(), walk: { x: 0, y: 0, throttle: 0.75 } })
    assert.ok(f.truck.x > 407 && f.truck.speed > 6)
    assert.equal(f.engine.fuel, fuel)
    assert.equal(f.engine.refuelling, false)
  }
})

test('forecourt fixtures have real collision surfaces and a clear step off', () => {
  const { parking } = initialFlight()
  assert.equal(walkingHeight(392.92, 123.88, 0, parking), 0, 'clear roadside approach')
  for (const b of [...pumps, air, bin]) {
    const f = initialFlight(),
      p = f.pilot
    const z = walkingHeight(b.x, b.y, 0, f.parking)
    assert.equal(z, b.h ?? 1.99)
    assert.equal(vehicleBlocker(f, b.x, b.y, 0), 'scenery')
    Object.assign(p, { x: b.x, y: b.y, z, mode: 'walking', focus: 1, yaw: Math.PI / 2 })
    stand(p)
    for (let i = 0; i < 83; i++) step(f, { ...neutral(), walk: { x: 0, y: 1 } })
    assert.ok(p.y > b.y + 3 && p.z < 0.04 && p.travel.mode === 'ground')
  }
})

test('Nina and Martin drive their own vehicles, work the correct pump and return to the shop once', () => {
  const f = initialFlight()
  const drivers = ['nina', 'martin'].map((id) => {
    const a = person(f, id),
      car = carFor(f, a.profile.car)
    return { a, car, work: a.trip.path.at(-1), bay: { x: car.x, y: car.y }, x: car.x, y: car.y, events: [], litres: 0 }
  })
  advance(f, 360, () => {
    let busy = 0
    for (const d of drivers) {
      const { a, car, events } = d,
        j = a.trip
      assert.ok(Math.hypot(car.x - d.x, car.y - d.y) < 0.12, 'no hidden repositioning')
      d.x = car.x
      d.y = car.y
      if (!j.fuel || j.next === j.path.length) continue
      busy++
      assert.equal(j.fuel, car.id)
      if (j.driving) {
        assert.equal(j.driving.id, car.id)
        assert.ok(f.parking.moved.includes(car))
        assert.ok(Math.hypot(a.x - car.x, a.y - car.y) < 1.6)
        if (events.at(-1) !== j.driving.phase) events.push(j.driving.phase)
        if (car.x > 340 && car.x < 379) assert.ok(Math.abs(car.y - centre(car.x) - 1.47 * Math.sign(car.c)) < 0.04)
        for (const b of f.parking.cars) if (b !== car) assert.equal(overlap(car, b), undefined)
      }
      const stage = j.path[j.next - 1].nozzle
      if (!stage) continue
      if (events.at(-1) !== stage) events.push(stage)
      const stop = standAtPump(car.id),
        tip = fuelHandle(car.id, a)
      assert.equal(car.speed, 0)
      assert.equal(car.x, stop.x)
      assert.equal(car.y, stop.y)
      assert.ok(tip.litres >= d.litres)
      d.litres = tip.litres
      if (tip.connected === 1) {
        assert.equal(j.action, car.id === 'market' ? 'Filling up with gas' : 'Filling up with diesel')
        assert.ok(Math.abs(tip.x - car.x - fuelCap.x) < 0.01)
        assert.ok(Math.abs(tip.y + 0.324 - car.y - fuelCap.y) < 0.01)
        assert.ok(Math.abs(tip.z - 0.127 - car.z - fuelCap.z) < 0.01)
        const [x, y, z] = workingPose(a, f.time).hand(1)
        assert.ok(
          Math.hypot(
            a.x + Math.cos(a.yaw) * x - Math.sin(a.yaw) * y - tip.x,
            a.y + Math.sin(a.yaw) * x + Math.cos(a.yaw) * y - tip.y,
            a.z + z - tip.z,
          ) < 0.001,
        )
      }
    }
    assert.ok(busy <= 1)
  })
  assert.equal(f.traffic.length, 0)
  for (const { a, car, events, work, bay, litres } of drivers) {
    assert.deepEqual(events, ['enter', 'road', 'exit', 'lift', 'fill', 'replace', 'enter', 'road', 'exit'])
    assert.equal(litres, car.id === 'market' ? 28.2 : 41.6)
    assert.equal(car.x, bay.x)
    assert.equal(car.y, bay.y)
    assert.equal(car.c, -1)
    assert.equal(a.trip.inside, work.lot)
    assert.equal(a.trip.action, work.action)
  }
})

test('a driver waits for a blocked road, then finishes without a collision or abandoning the car', () => {
  const f = initialFlight(),
    car = carFor(f, 'market')
  Object.assign(f.truck, { x: 363, y: centre(363) + 1.47, z: 0.025, c: 1, s: 0 })
  advance(f, 143, () => assert.equal(overlap(f.truck, car), undefined))
  assert.ok(car.x < 359 && car.x > 356)
  assert.equal(car.speed, 0)
  assert.equal(person(f, 'nina').trip.driving.phase, 'road')
  f.truck.y = 105
  advance(f, 95)
  assert.equal(car.x, 316)
  assert.equal(person(f, 'nina').trip.inside, person(f, 'nina').profile.work.lot)
})

test('a car moved before the visit stays put and one bumped at the pump disconnects', () => {
  const f = initialFlight(),
    car = carFor(f, 'market'),
    wagon = carFor(f, 'tools')
  release(f, wagon)
  wagon.x += 0.6
  advance(f, 127)
  const a = person(f, 'nina')
  assert.equal(fuelHandle('market', a).connected, 1)
  car.speed = 2.35
  advance(f, dt)
  assert.equal(fuelHandle('market', a).connected, 0)
  advance(f, 144)
  assert.ok(car.x > standAtPump('market').x + 0.5)
  assert.equal(a.trip.inside, a.profile.work.lot)
  assert.equal(wagon.x, 325.6)
  assert.equal(person(f, 'martin').trip.fuel, undefined)
})

test('the driver yields on the bend, finishes at dusk, then heads home', () => {
  const f = workingSession(storage()).flight,
    a = person(f, 'nina'),
    car = carFor(f, 'market')
  Object.assign(f.pilot, { x: 387.9, y: 126, z: 0.02, mode: 'walking', focus: 1 })
  Object.assign(f.truck, { x: island.x, y: 126.2, z: 0.025, c: 1, s: 0 })
  advance(f, 125, () => {
    const x = f.pilot.x - car.x,
      y = f.pilot.y - car.y
    assert.ok(
      Math.abs(x * car.c + y * car.s) > car.length / 2 + 0.36 || Math.abs(y * car.c - x * car.s) > car.width + 0.36,
    )
  })
  assert.equal(car.speed, 0)
  assert.ok(a.trip.driving.blocked > 5)
  f.pilot.y = 111
  advance(f, 18)
  assert.equal(fuelHandle('market', a).connected, 1)
  f.day.dusk = f.time
  advance(f, 12)
  assert.equal(a.trip.driving.phase, 'enter')
  advance(f, 145)
  assert.equal(car.x, 316)
  assert.equal(a.trip.period, 'evening')
  assert.equal(a.trip.action, 'Making supper')
  assert.equal(person(f, 'martin').trip.fuel, undefined)
})

function storage() {
  let value = JSON.stringify({ morning: firstMorning() })
  return {
    getItem: () => value,
    setItem: (_, data) => {
      value = data
    },
  }
}

test('saving after a bump preserves the driver’s walk back from the pump', () => {
  const store = storage(),
    session = workingSession(store),
    f = session.flight
  advance(f, 127)
  const a = person(f, 'nina')
  assert.equal(fuelHandle('market', a).connected, 1)
  carFor(f, 'market').speed = 2.35
  advance(f, 10)
  assert.ok(!a.trip.fuel && !a.trip.inside && a.speed > 0)
  session.save()
  const reloaded = workingSession(store),
    after = reloaded.flight,
    b = person(after, 'nina')
  assert.ok(reloaded.resumed)
  assert.equal(b.trip.next, a.trip.next)
  assert.deepEqual(
    b.trip.path.map((p) => [p.x, p.y]),
    a.trip.path.map((p) => [p.x, p.y]),
  )
  advance(after, 130)
  assert.equal(b.trip.inside, b.profile.work.lot)
  assert.ok(carFor(after, 'market').x > 399.5)
})

test('a saved journey keeps the driver, vehicle, hose and meter together and respects booked meetings', () => {
  const store = storage()
  let session = workingSession(store)
  for (const t of [91, 105, 126, 155]) {
    const f = session.flight
    advance(f, t - f.time)
    const a = person(f, 'nina'),
      car = carFor(f, 'market')
    assert.ok(a.trip.fuel && !person(f, 'martin').trip.fuel)
    session.save()
    session = workingSession(store)
    assert.ok(session.resumed)
    const after = session.flight,
      b = person(after, 'nina')
    assert.deepEqual(carFor(after, 'market'), car)
    assert.deepEqual(b.trip.driving, a.trip.driving)
    assert.equal(b.trip.next, a.trip.next)
    assert.deepEqual(fuelHandle('market', b), fuelHandle('market', a))
    if (t === 126) assert.equal(fuelHandle('market', b).connected, 1)
  }
  const f = session.flight
  advance(f, 87)
  assert.equal(carFor(f, 'market').x, 316)
  assert.equal(person(f, 'martin').trip.action, 'Packing orders')
  assert.equal(person(f, 'martin').trip.fuel, undefined)
})
