import assert from 'node:assert/strict'
import { tunnel } from '../src/games/chopperValley/blackwood.ts'
import test from 'node:test'
import { chassis, createDrive, drive, steeringLock } from '../src/games/chopperValley/driving.ts'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import { updateTraffic } from '../src/games/chopperValley/traffic.ts'
import { bridge, ground, obstruction } from '../src/games/chopperValley/valley.ts'

const dt = 1 / 60
const world = (x = 0, y = 0, z = 25) => ({ traffic: createTraffic(), time: 0, x, y, z })
function advance(f, frames) {
  for (let i = 0; i < frames; i++) {
    f.time += dt
    updateTraffic(f, dt)
  }
}

test('the shared controls steer about the rear axle, coast, stop and reverse without a route', () => {
  const d = createDrive()
  const input = { steer: 0, throttle: 1, brake: 0 }
  for (let i = 0; i < 90; i++) drive(d, 'car', input, dt)
  assert.ok(d.speed > 5 && d.pitch > 0 && d.y === 0)
  const speed = d.speed
  input.throttle = 0
  input.steer = 1
  for (let i = 0; i < 30; i++) {
    const { x, y, c, s } = d
    drive(d, 'car', input, dt)
    const lateral =
      (d.y - y - chassis.car.rear * (d.s - s)) * (c + d.c) -
      (d.x - x - chassis.car.rear * (d.c - c)) * (s + d.s)
    assert.ok(Math.abs(lateral) < 1e-10)
  }
  assert.ok(d.frontLeft > d.frontRight && d.turn > 0)
  assert.ok(d.roll > 0 && d.s > 0 && d.speed < speed && d.speed > speed * 0.9)
  assert.ok(steeringLock('car', 24) < steeringLock('car', 4) * 0.2)
  input.brake = 1
  input.steer = 0
  for (let i = 0; i < 15; i++) drive(d, 'car', input, dt)
  assert.ok(d.pitch < 0 && d.braking)
  for (let i = 0; i < 90; i++) drive(d, 'car', input, dt)
  assert.equal(d.speed, 0)
  const { x, y, c, s } = d
  input.throttle = -1
  for (let i = 0; i < 15; i++) drive(d, 'car', input, dt)
  assert.deepEqual([d.x, d.y], [x, y])
  input.brake = 0
  input.steer = 1
  for (let i = 0; i < 60; i++) drive(d, 'car', input, dt)
  assert.ok(d.speed < 0 && d.s * c - d.c * s < 0)
})

test('the pickup reaches and holds 60 mph on level road, including a limit on sideways speed', () => {
  const d = createDrive()
  const input = { throttle: 1, brake: 0, steer: 0 }
  const mph = () => Math.hypot(d.speed, d.slide) * 3600 / 1609.344
  for (let i = 0; i < 18 * 60; i++) {
    if (i === 15 * 60) input.steer = 1
    drive(d, 'pickup', input, dt)
    assert.ok(mph() <= 60 + 1e-8)
    if (i > 14 * 60 && !input.steer) assert.ok(mph() > 59.99)
  }
  // At full lock most of the momentum is now sideways.
  assert.ok(-d.slide > d.speed && d.speed > 0 && Math.hypot(d.speed, d.slide) > 20)
  input.steer = 0
  input.brake = 1
  for (let i = 0; i < 4 * 60; i++) drive(d, 'pickup', input, dt)
  assert.equal(mph(), 0)
})

test('at 60 mph the pickup can flick from one full lock to the other through a deep slide', () => {
  const { top, lock } = chassis.pickup
  for (const hz of [30, 60, 120]) {
    for (const paved of [false, true]) {
      const d = { ...createDrive(), speed: top }
      function hold(steer, seconds) {
        for (let i = 0; i < Math.round(seconds * hz); i++) {
          drive(d, 'pickup', { steer, throttle: 1, brake: 0 }, 1 / hz, { paved, grass: 0, slope: 0 })
          assert.ok(Math.hypot(d.speed, d.slide) <= top + 1e-8)
        }
      }
      hold(0.1, 0.5)
      assert.ok(d.turn < 0.03 && d.slide === 0)
      hold(1, 1)
      assert.ok(d.steer > lock * 0.99 && d.turn > 2.1)
      assert.ok(-d.slide > d.speed && d.speed > 0)
      hold(-1, 0.3)
      assert.ok(d.steer < -lock * 0.9 && Math.abs(d.slide) < 5)
      hold(-1, 0.7)
      assert.ok(d.steer < -lock * 0.99 && Math.abs(d.turn) < 0.3)
      assert.ok(d.slide > d.speed && d.speed > 0)
    }
  }
})

test('pickup slides build progressively and countersteering catches the tail sooner than centring', () => {
  for (const hz of [30, 60, 120]) {
    function turn(d, steer, seconds) {
      for (let i = 0; i < seconds * hz; i++)
        drive(d, 'pickup', { throttle: 1, brake: 0, steer }, 1 / hz)
      return d
    }
    const start = () => ({ ...createDrive(), speed: 12.5 })
    assert.equal(turn(start(), 0.3, 1).slide, 0)
    const bend = turn(start(), 0.75, 1)
    const hard = turn(start(), 1, 1)
    const slip = Math.atan2(-hard.slide, hard.speed)
    assert.ok(bend.slide < -1 && bend.slide > hard.slide)
    assert.ok(slip > 0.35 && slip < 0.6 && hard.turn > 0.9)
    const caught = turn({ ...hard }, -1, 0.3)
    turn(hard, 0, 0.3)
    assert.ok(Math.abs(caught.slide) < 0.8 && hard.slide < -1)
    turn(hard, 0, 0.6)
    assert.equal(hard.slide, 0)
    assert.ok(hard.speed > 12.5)
  }
})

test('a sedan brakes before steering, loads the outside wheels and accelerates out of the turn', () => {
  const f = world(),
    car = f.traffic.find((c) => c.kind === 'sedan')
  const cruising = car.speed
  // Approach the turning head beyond the last bend at Canyon Camp.
  while(car.x<576 && f.time<45)advance(f,1)
  assert.ok(car.braking && car.pitch < 0 && car.speed < cruising && Math.abs(car.steer) < 0.1)
  while(car.c>0 && f.time<50)advance(f,1)
  assert.ok(car.speed < cruising * 0.68 && car.steer < -0.3 && car.roll < -0.02)
  while(car.x>566 && f.time<56)advance(f,1)
  assert.ok(car.speed > cruising * 0.97 && car.c < -0.97 && !car.braking && Math.abs(car.steer) < 0.05)
})

test('drivers see a low aircraft beyond a bend, queue without creeping, then leave in order', () => {
  const f = world(590, 68, 0.3)
  advance(f, 60 * 65)
  const queue = f.traffic.slice(0, 5)
  assert.ok(queue.every((c) => c.speed === 0 && c.braking))
  const stopped = queue.map((c) => [c.x, c.y])
  advance(f, 120)
  assert.deepEqual(
    queue.map((c) => [c.x, c.y]),
    stopped,
  )
  for (const car of queue) {
    assert.ok(Math.hypot(f.x - car.x, f.y - car.y) > car.length * 0.5 + 5)
    for (const other of queue)
      if (other !== car)
        assert.ok(Math.hypot(car.x - other.x, car.y - other.y) > (car.length + other.length) * 0.5 + 1)
  }
  f.z = 25
  advance(f, 20)
  assert.ok(queue.some((c) => c.speed > 0) && queue.some((c) => c.speed === 0))
  advance(f, 60 * 14)
  assert.ok(queue.every((c) => c.speed > 1))
})

test('a late road landing does not draw a car through the skids and a high pass leaves traffic alone', () => {
  const f = world(362, 121, 0)
  const sedan = f.traffic.find((c) => c.kind === 'sedan')
  advance(f, 120)
  assert.equal(sedan.speed, 0)
  assert.ok(sedan.x + sedan.length * 0.5 <= f.x - 1.3)
  const high = world(bridge.x, bridge.y, 12),
    clear = world()
  advance(high, 600)
  advance(clear, 600)
  assert.deepEqual(high.traffic, clear.traffic)
})

test('every road vehicle drives a full circuit with continuous heading and clear ground', () => {
  const f = world()
  const cars = f.traffic
  const samples = cars.map(({ station, c, s }) => ({ station, c, s, wrapped: false }))
  for (let tick = 0; tick < 60 * 360; tick++) {
    advance(f, 1)
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i],
        p = samples[i]
      assert.ok(
        car.c * p.c + car.s * p.s > 0.999 && (car.speed > 1 || (car.y > 530 && car.speed >= 0)) && Math.abs(car.c ** 2 + car.s ** 2 - 1) < 1e-8,
      )
      if (car.station < p.station - 10) p.wrapped = true
      p.c = car.c
      p.s = car.s
      p.station = car.station
      if (tick % 6 === 0 && car.y < tunnel.end) {
        assert.ok(Math.abs(ground(car.x, car.y, car.z) - car.z) < 0.1)
        for (const end of [-0.5, 0, 0.5]) {
          const y = car.y + car.s * end * car.length
          if (y < tunnel.end - 1) assert.equal(obstruction(car.x + car.c * end * car.length, y, 1), 0)
        }
      }
    }
  }
  assert.ok(samples.every((p) => p.wrapped))
})

test('wheel contacts in the baked meshes agree with steering geometry on every chassis', async () => {
  const { fleetModels } = await import('../src/games/chopperValley/life.ts')
  const { Mesh } = await import('../src/games/chopperValley/geometry.ts')
  const models = fleetModels(Mesh)
  for (const [kind, spec] of Object.entries(chassis)) {
    const { wheels, wheelbase } = models[kind].gear
    assert.equal(wheels.length, kind === 'timber' ? 6 : 4)
    assert.ok(Math.abs(wheelbase - spec.rear - spec.front) < 1e-6)
    for (const { x, y, mesh } of wheels) {
      assert.ok(Math.abs(Math.abs(y) - spec.halfTrack) < 1e-6)
      if (x > 0) assert.ok(Math.abs(x - spec.front) < 1e-6)
      assert.ok(mesh.data.length > 0 && mesh.data.every(Number.isFinite))
    }
  }
})

test('opposing bridge queues keep bumper clearance, then pass each other as the aircraft lifts', () => {
  const f = world(bridge.x, bridge.y, bridge.height)
  advance(f, 120 * 60)
  const waiting = f.traffic.filter((car) => car.speed === 0 && Math.abs(car.y - bridge.y) < 100)
  assert.ok(waiting.length >= 6)
  for (const car of waiting) {
    assert.ok(car.braking && car.door === 0)
    assert.ok(Math.abs(car.y - bridge.y) - car.length / 2 > 6)
  }
  f.z = 30
  for (let i = 0; i < 18 * 60; i++) {
    advance(f, 1)
    for (const car of waiting) {
      if (Math.abs(car.y - bridge.y) > bridge.length / 2) continue
      const halfWidth = car.kind === 'timber' ? 1.02 : 0.89
      assert.ok(Math.abs(car.x - bridge.x) + halfWidth < bridge.width / 2)
      for (const other of waiting) {
        if (other === car) continue
        const gap = Math.abs(other.y - car.y) - (other.length + car.length) / 2
        if (gap < 0) assert.ok(Math.abs(other.x - car.x) > halfWidth + 1.02)
        if (Math.abs(other.x - car.x) < 1) assert.ok(gap > 1.5)
      }
    }
  }
  assert.ok(waiting.every((car) => car.speed > 7 && (car.y - bridge.y) * car.s > 0))
})

test('road drivers sit on the left and use that door, with bus riders boarding on the right', async () => {
  const { fleetModels } = await import('../src/games/chopperValley/life.ts')
  const { Mesh } = await import('../src/games/chopperValley/geometry.ts')
  const models = fleetModels(Mesh)
  for (const model of [
    models.bus,
    models.ambulance,
    models.timber,
    models.freight,
    models.car,
    models.sedan,
    ...models.wagons,
    ...models.saloons,
  ]) {
    // A separate driver mesh leaves the seat when the door opens. Check
    // the whole person on the left, independent of their jacket colour.
    const driver = model.driver(model === models.bus ? 48 : 32).data
    assert.ok(driver.length > 0 && driver.every((value, i) => i % 5 !== 1 || value < 0))
    assert.equal(model.leaves[model.door].face, model === models.bus ? 'right' : 'left')
  }
})
