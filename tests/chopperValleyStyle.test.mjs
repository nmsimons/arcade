import test from 'node:test'
import assert from 'node:assert/strict'
import { lots, pads } from '../src/games/chopperValley/wattle/plan.ts'
import { tileSize } from '../src/games/chopperValley/wattle/survey.ts'
import { tile } from '../src/games/chopperValley/wattle/scenery.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'

test('rooftop landing letters cut away with the hospital and mill', () => {
  for (const id of ['hospital', 'sawmill']) {
    const lot = lots.find((l) => l.id === id)
    const pad = pads.find((p) => p.x === lot.x && p.y === lot.y)
    const mesh = tile(Math.floor(lot.x / tileSize), Math.floor(lot.y / tileSize))
    const [start, end] = mesh.facades.get(lot)
    let vertices = 0
    for (let k = 0; k < mesh.data.length; k += 5) {
      if (
        mesh.data[k + 3] !== 0xfff7da ||
        Math.abs(mesh.data[k + 2] - pad.z - 0.083) > 0.001 ||
        Math.abs(mesh.data[k] - pad.x) > 3 ||
        Math.abs(mesh.data[k + 1] - pad.y) > 3
      )
        continue
      assert.ok(k / 5 >= start && k / 5 < end, id)
      vertices++
    }
    assert.equal(vertices, 18, id)
  }
})

test('pedestrians continue walking during a high pass', () => {
  const f = initialFlight()
  f.z = 140
  const a = f.staff.find((p) => p.index === 11)
  const { x, y } = a
  for (let i = 0; i < 120; i++) updateStaff(f, 1 / 120)
  assert.ok(Math.hypot(a.x - x, a.y - y) > 0.25)
})
