import assert from 'node:assert/strict'
import test from 'node:test'
import { airfield, planes } from '../src/games/chopperValley/airfield.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { LiveMesh, helicopter } from '../src/games/chopperValley/geometry.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { fuelTank } from '../src/games/chopperValley/hose.ts'
import { dam } from '../src/games/chopperValley/lake.ts'
import { walkingFloor } from '../src/games/chopperValley/pilotClearance.ts'
import { generator, overCargo } from '../src/games/chopperValley/tether.ts'
import { deckHeight, obstruction, skiff } from '../src/games/chopperValley/valley.ts'

function approach(region, x, y, yaw, dropFrom) {
  const f = initialFlight(region), p = f.pilot
  const z = dropFrom ?? walkingFloor(f, x, y, 0)
  Object.assign(p, { mode: 'walking', focus: 1, x, y, z, yaw })
  stand(p, true)
  if (dropFrom !== undefined)
    Object.assign(p.travel, { mode: 'air', start: { x, y, z }, launchZ: z, freeFall: true })
  const tick = (x = 0, y = 0, jump = false) => step(f, { ...neutral(), walk: { x, y, jump } })
  return { f, p, tick }
}

test('only an unprotected drop of more than ten metres from the apex ends a flight', () => {
  for (const [height, upward, end] of [[9.99, 0, false], [10, 0, false], [10.001, 0, true], [9.9, 2, true]]) {
    const { f, p, tick } = approach(undefined, -40, 0, 0, height)
    p.travel.vz = upward
    for (let i = 0; i < 180 && p.travel.mode !== 'ground'; i++) {
      assert.ok(!f.fall)
      tick()
    }
    assert.equal(p.z, 0)
    assert.equal(!!f.fall, end, [height, upward].join(' '))
    assert.ok(!f.crash && !f.impact)
    for (let i = 0; i < 160; i++) tick()
    assert.equal(f.stopped, end ? 'Long fall' : '')
  }
})

test('a fatal landing folds, tips sideways and stays down until the dream fade', () => {
  const mesh = new LiveMesh()
  for (const yaw of [0, 1.84]) {
    const { f, p, tick } = approach(undefined, -40, 0, yaw, 14)
    for (let i = 0; i < 180 && !f.fall; i++) tick()
    assert.ok(f.fall)
    const heights = []
    let settled
    for (let i = 0; i <= 71; i++) {
      helicopter(f, 0, undefined, mesh)
      const { buffer, head, bodyStart, pilotEnd } = mesh
      let foot = Infinity
      for (let j = bodyStart + 2; j < pilotEnd; j += 5) foot = Math.min(foot, buffer[j] - p.z)
      assert.ok(foot > -.006 && foot < .031, 'contact at frame ' + i + ' was ' + foot)
      heights.push(head[2] - p.z)
      if (i === 54) settled = buffer.slice(bodyStart, pilotEnd)
      if (i === 71) assert.deepEqual(buffer.slice(bodyStart, pilotEnd), settled)
      tick(1, 1, true)
    }
    assert.ok(heights[0] > 1.47 && heights[10] < 1.07 && heights[10] > .8)
    assert.ok(heights[54] < .32 && Math.hypot(mesh.head[0] - p.x, mesh.head[1] - p.y) > .88)
    assert.ok(!f.stopped)
  }
})

test('one jump onto stacked boards, parked vehicles and a plane leaves a walkable way back down', () => {
  // Region, target, outward direction, jump frame, stop frame, top and ground.
  for (const [region, x, y, u, v, jump, stop, top, ground] of [
    [undefined, -6.6, -78.1, 1, 0, 1, 57, 1.35, 0],
    [undefined, -6.8, -64.6, 1, 0, 10, 57, 1.65, 0],
    [airfield, planes[0].x + 3.1, -8, 0, 1, 16, 56, 2.23, 0],
    [airfield, -35, -12.2, 1, 0, 16, 56, 1.49, 0],
  ]) {
    const label = [x, y].join(' ')
    const { p, tick } = approach(region, x + 4.5 * u, y + 4.5 * v, Math.atan2(-v, -u))
    for (let i = 0; i < 110; i++)
      tick(i < stop ? -0.5 * u : 0, i < stop ? -0.5 * v : 0, i >= jump && i <= jump + 18)
    assert.equal(p.travel.mode, 'ground', label)
    assert.ok(Math.hypot(p.x - x, p.y - y) < 0.5 && Math.abs(p.z - top) < 0.01, label)
    assert.ok(p.feet.every(foot => Math.abs(foot.z - top) < 0.01), label)
    for (let i = 0; i < 100; i++) tick(0.29 * u, 0.29 * v)
    assert.ok((p.x - x) * u + (p.y - y) * v > 4, label)
    assert.equal(p.z, ground, label)
    assert.equal(p.travel.mode, 'ground', label)
  }
})

test('a vertical landing on a trough, delivery or fuel tank stops above ground and allows a walk off', () => {
  for (const [region, x, y, height, direction] of [
    [undefined, -27, 107, 0.78, 1],
    [undefined, 338.5, 100.65, 0.95, -1],
    ...[undefined, airfield].map(r => [r, fuelTank.x, fuelTank.y, 2.11, -1]),
  ]) {
    const label = [region?.name, x, y].join(' ')
    const { p, tick } = approach(region, x, y, direction * Math.PI / 2, height + 1.8)
    for (let i = 0; i < 96; i++) tick()
    assert.equal(p.travel.mode, 'ground', label)
    assert.ok(Math.abs(p.z - height) < 0.01, label)
    for (let i = 0; i < 160; i++) tick(0, 0.37 * direction)
    assert.ok((p.y - y) * direction > 4.25, label)
    assert.equal(p.travel.mode, 'ground', label)
    assert.equal(p.z, 0, label)
  }
  for (const check of [obstruction, airfield.obstruction])
    assert.equal(check(fuelTank.x, fuelTank.y, 0), fuelTank.h)
})

test('a drop directly onto a fence, tree or bridge post slides to a clear side without snapping', () => {
  for (const [region, x, y, u, v, z] of [
    [undefined, 15.8, 3, 0, -1, 0],
    [undefined, -111.5, 81.4, 0, -1, 0],
    [undefined, 21.11, 2.968, 1, 0, 0.6],
    [undefined, dam.x - 2.2, dam.y, 1, 0, dam.crest],
    [airfield, 15, 3, 0, -1, 0],
  ]) {
    const label = [x, y].join(' ')
    const barrier = region?.walkingBarrier ?? ((x, y, m) => deckHeight(x, y, m, true))
    const { p, tick } = approach(region, x, y, Math.atan2(v, u), barrier(x, y, 0) + 1.8)
    for (let i = 0; i < 100; i++) {
      const a = p.x, b = p.y
      tick()
      assert.ok(Math.hypot(p.x - a, p.y - b) < 0.18, label)
    }
    assert.equal(p.travel.mode, 'ground', label)
    assert.equal(p.z, z, label)
    assert.ok(barrier(p.x, p.y, 0.25) <= p.z + 0.28, label)
    const a = p.x, b = p.y
    for (let i = 0; i < 52; i++) tick(0.37 * u, 0.37 * v)
    assert.ok((p.x - a) * u + (p.y - b) * v > 1.8, label)
  }
})

test('dropping beside a camper or freight worker leaves room to continue walking', () => {
  for (const [x, y, u, v, id] of [
    [633.4, 23.452, -0.71, 0.71, 'lou'],
    [643.548, 21.6, -1, 0, 'doug'],
    [50.718, 562.57, 1, 0, 'mel'],
  ]) {
    const { f, p, tick } = approach(undefined, x, y, Math.atan2(v, u))
    const person = f.staff.find(a => a.profile.id === id)
    assert.ok(person && Math.hypot(person.x - x, person.y - y) < 0.8, id)
    const top = p.z
    for (let i = 0; i < 60; i++) {
      tick(0.39 * u, 0.39 * v)
      if (p.travel.mode === 'ground') assert.ok(Math.hypot(p.x - person.x, p.y - person.y) >= 0.53, id)
    }
    assert.equal(p.travel.mode, 'ground', id)
    assert.ok(p.z < top - 1 && Math.hypot(p.x - x, p.y - y) > 1.5, id)
  }
})

test('a jump into the generator rigging clears the load before and after accepting the job', () => {
  for (const slot of ['stagedCargo', 'cargo']) {
    const { f, p, tick } = approach(undefined, 4.2, -71.5, -Math.PI / 2)
    const load = generator({ x: 4.2, y: -76, z: 0 }, { x: 8, y: -510, z: 0 })
    f[slot] = load
    let crossed = false
    for (let i = 0; i < 100; i++) {
      tick(0, -0.5, i >= 16 && i <= 34)
      if (overCargo(load, p.x, p.y, 0.24)) {
        crossed = true
        assert.ok(p.z >= 1.55)
      }
    }
    assert.ok(crossed)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.z, 0)
    assert.ok(!overCargo(load, p.x, p.y, 0.24))
    const y = p.y
    for (let i = 0; i < 65; i++) tick(0, 0.32)
    assert.ok(p.y > y + 2)
  }
})

test('the moored skiff supports a landing and a step into the water', () => {
  const { p, tick } = approach(undefined, skiff.x, skiff.y, -Math.PI / 2, 2)
  for (let i = 0; i < 96; i++) tick()
  assert.equal(p.travel.mode, 'ground')
  assert.equal(p.z, -0.525)
  for (let i = 0; i < 130; i++) tick(0, -0.37)
  assert.equal(p.travel.mode, 'swim')
  assert.ok(p.y < skiff.y - skiff.d - 1)
})
