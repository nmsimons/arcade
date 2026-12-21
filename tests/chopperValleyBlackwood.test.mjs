import test from 'node:test'
import assert from 'node:assert/strict'
import {
  freightPad,
  tunnel,
  tunnelLight,
  warehouse,
  dock,
  office,
} from '../src/games/chopperValley/blackwood.ts'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import { updateTraffic } from '../src/games/chopperValley/traffic.ts'
import { ground, streetGround, obstruction, pads, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { streetLevel } from '../src/games/chopperValley/townPaving.ts'
import { onStreet, verge } from '../src/games/chopperValley/roadSurface.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { free } from '../src/games/chopperValley/vehicleContact.ts'

const dt = 1 / 60
const world = () => ({ time: 0, x: 0, y: 0, z: 40, traffic: createTraffic() })
function tick(f) {
  f.time += dt
  updateTraffic(f, dt)
}

test('the gate stays red until the last bumper clears, including an overrun into the next window', () => {
  const last = { y: tunnel.stop + 1, s: -1, length: 7 }
  assert.equal(tunnelLight(1, [], true), 'green')
  assert.equal(tunnelLight(12, [], true), 'amber')
  assert.equal(tunnelLight(15, [], true), 'red')
  assert.equal(tunnelLight(15, []), 'red')
  assert.equal(tunnelLight(24, [last]), 'red')
  last.y -= 5
  assert.equal(tunnelLight(24, [last]), 'green')
  assert.equal(tunnelLight(24, [], false, { x: tunnel.x, y: tunnel.mouth, z: 0 }), 'red')
})

test('Blackwood alternates convoys, lets cars pass a delivery and sends the same truck north', () => {
  const f = world()
  const truck = f.traffic.find((c) => c.freight && c.y > tunnel.end && c.y < tunnel.farStop)
  const events = new Set()
  const passage = []
  for (let i = 0; i < 120 * 60; i++) {
    tick(f)
    const near = f.traffic.filter((c) => c.y > 530 && c.y < tunnel.farStop + 5)
    const inside = near.filter((c) => c.y + c.length / 2 > tunnel.stop && c.y - c.length / 2 < tunnel.farStop)
    const direction = Math.sign(inside[0]?.s ?? 0)
    assert.ok(inside.every((c) => Math.sign(c.s) === direction))
    if (direction && direction !== passage.at(-1)) passage.push(direction)
    for (const c of near) {
      if (c.y > tunnel.mouth && c.y < tunnel.end) {
        assert.ok(Math.abs(c.x - tunnel.x) < 0.24)
        assert.ok(c.speed > 1)
      }
      if (c.s > 0 && c.y > 600 && !c.speed) {
        assert.ok(c.y + c.length / 2 < tunnel.stop)
        assert.equal(c.door, 0)
        events.add('queue')
      }
      if (c !== truck && !truck.speed && c.y < warehouse.y && c.y > warehouse.y - 3 && c.s < 0 && c.x < 36)
        events.add('pass')
    }
    if (truck.door > 0) {
      assert.ok(Math.abs(truck.y - warehouse.y) < 0.5 && Math.abs(truck.x - 45) < 0.25)
      events.add('visit')
    }
    if (truck.y < 500 && truck.s < 0 && truck.speed > 5) events.add('depart')
  }
  assert.deepEqual(passage.slice(0, 4), [-1, 1, -1, 1])
  assert.deepEqual(events, new Set(['queue', 'pass', 'visit', 'depart']))
})

test('an aircraft holding the shared lane delays the next convoy, then both queues recover', () => {
  const f = { ...world(), x: tunnel.x, y: 633, z: 0 }
  for (let i = 0; i < 32 * 60; i++) tick(f)
  assert.equal(tunnelLight(f.time, f.traffic), 'red')
  assert.ok(f.traffic.some((c) => !c.speed && c.s < 0 && c.y > 639 && c.y < 646))
  const next = f.traffic.find((c) => !c.speed && c.s > 0 && c.y > 606 && c.y < tunnel.stop)
  assert.ok(next)
  f.z = 40
  for (let i = 0; i < 60 * 60; i++) tick(f)
  assert.ok(next.distance > 120)
})

test('a truck can reach the gallery under the ridge and the freight yard has solid decks', () => {
  const f = initialFlight(undefined, pads.indexOf(freightPad))
  assert.equal(f.yaw, Math.PI / 2)
  for (let y = 532; y < tunnel.end - 1; y++) {
    assert.equal(streetGround(tunnel.x, y), streetLevel)
    assert.ok(onStreet(tunnel.x, y))
    assert.equal(verge(tunnel.x, y), 0)
    for (const dx of [-1, 1]) assert.ok(free(f, tunnel.x + dx, y, 0))
  }
  assert.ok(ground(tunnel.x, 655) >= tunnel.roof)
  assert.equal(walkingHeight(tunnel.x, 655, 0, f.parking), streetLevel)
  assert.ok(!free(f, tunnel.x + 3, 655, 0))
  assert.ok(!free(f, tunnel.x, tunnel.end, 0))
  for (const b of [warehouse, dock, office]) {
    assert.equal(obstruction(b.x, b.y), b.h)
    assert.equal(walkingHeight(b.x, b.y, b.h, f.parking), b.h)
  }
})

test('the pickup drives into the gallery and can back out from the map boundary', () => {
  const f = initialFlight()
  // Join behind the first outbound convoy, just past the merge.
  for (let i = 0; i < 35 * 60; i++) step(f, neutral())
  const start = { x: tunnel.x, y: 632 }
  Object.assign(f.pilot, start, { mode: 'driving', focus: 1 })
  Object.assign(f.truck, start, { c: 0, s: 1, blend: 1, ready: true })
  let furthest = start.y
  for (let i = 0; i < 620; i++) {
    step(f, { ...neutral(), walk: { x: 0, y: 0, throttle: i < 310 ? 0.6 : -0.8 } })
    furthest = Math.max(furthest, f.truck.y)
    assert.ok(f.truck.z < 0.05)
  }
  assert.ok(furthest > tunnel.end - 3 && furthest < tunnel.end - 2)
  assert.ok(f.truck.y < tunnel.mouth && f.truck.speed < 0)
})
