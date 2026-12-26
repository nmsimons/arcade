import assert from 'node:assert/strict'
import test from 'node:test'
import { openGame } from '../scripts/chopper-valley/countGeometry.mjs'
import { countingContext } from '../scripts/chopper-valley/countingContext.mjs'
import { meterGeometry } from '../scripts/chopper-valley/geometryMeter.mjs'
import { hayRoll, vegetable } from '../src/games/chopperValley/crops.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { sceneryBlocks } from '../src/games/chopperValley/sceneryBlocks.ts'
import { vegetables } from '../src/games/chopperValley/valley.ts'

test('a distant field keeps the geometry before, between and after crops in draw order', () => {
  const m = new Mesh()
  const mark = x => m.sheet(x, 0, 0, 1, 1, 0x123456)
  mark(-5)
  hayRoll(m, -3, 0)
  mark(0)
  hayRoll(m, 3, 0)
  mark(5)
  const original = Float32Array.from(m.data)
  const { blocks, data } = sceneryBlocks([{ x: 0, y: 0, detail: 0, m }])
  const cell = blocks[0].cells[0]
  const { first, end, runs } = cell.crops
  assert.equal(first, runs.first)
  assert.equal(end, runs.end)
  assert.deepEqual(data.subarray(cell.start * 5, cell.end * 5), original)
  const simple = data.subarray(first * 5, end * 5)
  assert.equal(simple.length / 15, 3 * 2 + 2 * 32)
  for (let i = 0; i < 3; i++) {
    const near = i * (160 + 2) * 15, far = i * (32 + 2) * 15
    assert.deepEqual(simple.subarray(far, far + 30), original.subarray(near, near + 30))
  }
})

test('the four distant leaves stay rooted inside each plant’s original reach', () => {
  for (const plant of vegetables) {
    const m = new Mesh(), marks = new Mesh()
    vegetable((x, y, detail) => detail ? marks : m, plant)
    const { data } = m.distantCrops.mesh
    assert.equal(data.length, 4 * 15)
    assert.equal(m.distantCrops.through, m.data.length)
    const reach = (plant.crop === 'cabbage' ? .48 : 1) * plant.size
    for (let i = 0; i < data.length; i += 15) {
      assert.equal(data[i + 2], 0)
      assert.ok(Math.hypot(data[i] - plant.x, data[i + 1] - plant.y) <= reach)
      assert.ok(data[i + 12] > 0)
    }
  }
})

test('the canyon camera resolves crop detail in art pixels independently of its shadows', async () => {
  const game = await openGame()
  const spec = game.scenes.standard.find(s => s.name === 'Canyon turn at 5°')
  const render = ratio => {
    const scene = game.stage(spec, 1920, 1080)
    const gl = countingContext(1920 * ratio, 1080 * ratio)
    const meter = meterGeometry(gl)
    const renderer = game.createRenderer(gl)
    try {
      let view
      for (let tick = 1; tick <= 84; tick++) view = scene.update()
      meter.frame()
      renderer.draw(scene.flight, view)
      return meter.read().passes
    } finally {
      renderer.dispose()
    }
  }
  const normal = render(.5), fine = render(1)
  for (const category of ['structures', 'plants']) {
    assert.ok(normal.colour.categories[category] < fine.colour.categories[category] * .85)
  }
  for (const key of Object.keys(fine)) if (key.includes('shadow')) {
    assert.equal(normal[key].categories.structures, fine[key].categories.structures)
    assert.equal(normal[key].categories.plants, fine[key].categories.plants)
  }
})
