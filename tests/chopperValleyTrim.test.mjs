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

test('tray caps meet the painted sides at a seam and stay off the moving tailgate', () => {
  const { pickup } = fleetModels(Mesh)
  for (const { data } of [pickup.body, pickup.closed, pickup.distant]) {
    for (const side of [-1, 1]) {
      const rail = (x, y, z) => x < -1 && side * y > 0.82 && z > 1
      const [, top] = extent(data, 2, 0xd44b21, rail)
      const [bottom] = extent(data, 2, 0xd1c4a4, rail)
      assert.equal(top, bottom)
    }
  }
  const gate = pickup.leaves.find((leaf) => leaf.motion === 'drop')
  const [left, right] = extent(gate.panel.data, 0, 0xd1c4a4, () => true)
  assert.ok(left >= -0.17 && right <= 0.17, 'only the central latch should move with the gate')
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
