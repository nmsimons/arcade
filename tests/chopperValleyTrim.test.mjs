import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { helicopter, LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { fleetModels } from '../src/games/chopperValley/life.ts'
import { bagModel } from '../src/games/chopperValley/medicalBag.ts'

function extent(data, axis, paint, include) {
  const points = []
  for (let i = 0; i < data.length; i += 5) {
    if (data[i + 3] === paint && include(data[i], data[i + 1], data[i + 2])) points.push(data[i + axis])
  }
  assert.ok(points.length, `Missing trim or backing in colour ${paint.toString(16)}`)
  return [Math.min(...points), Math.max(...points)]
}

test('the SUV has two glazed rows, working doors and a spare on the wide cargo door at the back', () => {
  const { pickup } = fleetModels(Mesh)
  for (const { data } of [pickup.body, pickup.closed, pickup.distant]) {
    const [back, front] = extent(data, 0, 0xfff6df, (x,y,z) => z > 1.84)
    assert.ok(back < -2 && front > .65)
  }
  for (const face of ['left','right']) {
    const doors = pickup.glazing.leaves.filter(leaf => leaf.face === face)
    assert.equal(doors.length, 2)
    assert.ok(doors[0].start > doors[1].end)
    for (const { panel, motion } of doors) {
      assert.equal(motion, 'hinge')
      const [sill, rail] = extent(panel.data, 2, 0x426374, () => true)
      assert.ok(sill > 1 && rail > 1.7)
    }
  }
  const gates = pickup.leaves.filter(leaf => leaf.face === 'rear')
  assert.deepEqual(gates.map(g => g.motion), ['hinge','reverse'])
  const wheel = pickup.gear.wheels.find(w => w.y > 0)
  const [low, high] = extent(gates[0].panel.data, 2, 0x202327, () => true)
  assert.ok(Math.abs(high - low - 2 * wheel.r) < 1e-6)
  const paint = data => data.filter((_, i) => i % 5 === 3)
  const rim = paint(wheel.mesh.data)
  const door = paint(gates[0].panel.data)
  const start = door.indexOf(rim[0])
  assert.deepEqual(door.slice(start, start + rim.length), rim, 'spare has a different rim')
  assert.equal(gates[0].start, gates[1].end)
})

test('the SUV suitcase lid covers the body and sits below the leather straps', () => {
  const { data } = fleetModels(Mesh).luggage
  const [, body] = extent(data, 2, 0xa95728, () => true)
  const [rim, lid] = extent(data, 2, 0xd8833d, () => true)
  const [, straps] = extent(data, 2, 0x593623, (x, y) => y > .5)
  assert.ok(body >= rim && body < lid)
  assert.ok(lid < straps)
})

test('step trim ends inside the rubber tread on both skids', () => {
  const f = Object.assign(initialFlight(), { yaw: 0 })
  const stream = new LiveMesh()
  const mesh = helicopter(f, 0, undefined, stream).subarray(stream.aircraftStart, stream.shadowLength)
  for (const side of [-1, 1]) {
    const step = (x, y, z) => side * y > 1.2 && z > 0.4 && z < 0.47
    const [rear, front] = extent(mesh, 0, 0x1a2529, step)
    const [start, end] = extent(mesh, 0, 0xa4aca8, step)
    assert.ok(start > rear && end < front)
  }
})

test('both medical bag straps stand clear of the fabric on each face', () => {
  const { data } = bagModel(Mesh)
  for (const side of [-1, 1]) {
    const half = (x, y) => side * y > 0
    const [back, front] = extent(data, 0, 0xd63426, half)
    const [start, end] = extent(data, 0, 0xffbc44, half)
    assert.ok(start < back && end > front)
  }
})
