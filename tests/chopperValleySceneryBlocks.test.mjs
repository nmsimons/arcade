import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { landscape } from '../src/games/chopperValley/geometry.ts'
import { sceneryBlocks, visitScenery } from '../src/games/chopperValley/sceneryBlocks.ts'
import { sceneIndex } from '../scripts/chopper-valley/bake.mjs'
import { liveSceneryKeys, readScenery } from '../src/games/chopperValley/installedScenery.ts'
import { dam, poolEdge } from '../src/games/chopperValley/lake.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { waterPlane } from '../src/games/chopperValley/waterMirror.ts'
import { eyeView, framing } from '../src/games/chopperValley/view.ts'

function drawn(blocks, view, bank, light) {
  const result = []
  visitScenery(blocks, view, bank, light, (cell, foreground) => {
    result.push(cell.start, cell.end, foreground)
  })
  return result
}

test('the installed Blackwood mesh preserves the authored ranges, water, foreground triangles and shared fades', () => {
  const source = sceneryBlocks(landscape())
  const index = sceneIndex(source)
  assert.throws(() => readScenery(index, new Float32Array()), /Incomplete scenery/)
  const copy = readScenery(index, source.data)
  assert.deepEqual(copy.water, source.water)
  // This includes the bit patterns of every run boundary and bank mask.
  assert.ok(sceneIndex(copy) === index)
  const groups = new Map(liveSceneryKeys.map(key => [key, key]))
  for (const [i, part] of source.parts.entries()) {
    const restored = copy.parts[i]
    assert.deepEqual(restored.xyz, part.xyz)
    if (!groups.has(part.key)) groups.set(part.key, restored.key)
    assert.equal(restored.key, groups.get(part.key))
  }
  assert.equal(new Set(groups.values()).size, groups.size)
})

test('Blackwood skips whole blocks without losing or reordering cells in either shadow map or the camera', () => {
  const cells = landscape()
  const order = [...cells].sort((a, b) => {
    if (a.detail || b.detail) return a.detail - b.detail || a.x - b.x || a.y - b.y
    const strip = Math.floor(a.x / 96), other = Math.floor(b.x / 96)
    if (strip !== other) return strip - other
    return a.y - b.y || (a.y % 64 === 0 ? a.x - b.x : b.x - a.x)
  })
  const { blocks, data } = sceneryBlocks(cells)
  assert.ok(blocks.every(block => block.cells.length <= 16))
  // Give each cell its own exact box for a reference scan with no neighbours.
  const individual = blocks.flatMap(({ detail, cells }) => cells.map(cell => ({ ...cell, detail, cells: [cell] })))
  assert.equal(individual.length, cells.length)
  let offset = 0
  for (const [i, { detail, m }] of order.entries()) {
    const cell = individual[i]
    assert.equal(cell.detail, detail)
    assert.equal(cell.start * 5, offset)
    assert.ok(m.data.every((n, j) => data[offset + j] === Math.fround(n)), 'retain vertex order within each cell')
    offset += m.data.length
    assert.equal(cell.end * 5, offset)
  }
  // Simpler copies for a distance follow every original corner.
  for (const { cells } of blocks) for (const cell of cells) for (const list of cell.lists) if (list) {
    assert.ok(list.first * 5 >= offset && list.end * 5 <= data.length)
    assert.ok(list.end - list.first < cell.end - cell.start)
  }
  let tested = 0
  const counted = blocks.map(block => ({
    ...block,
    get cells() {
      tested += block.cells.length
      return block.cells
    },
  }))
  const f = initialFlight()
  let sawBank = false, sawCloseShadow = false
  for (const [x, y, z, pitch, zoom, overhead = 0] of [
    [313, 118, 12, 35, 0], // Main Street
    [663, 272, 102, 5, 0.85], // Low across the ridge
    [743, -20, 13, 5, 0.78], // Box Canyon
    [992, -109, 102, 5, 0.55], // Granite Crown
    [0, 0, 145, 35, 0], // Survey scale
    [663, 272, 102, 35, 0.85, 0.5], // Halfway into overhead view
    [313, 118, 12, 35, 0, 1], // Orthographic, with no foreground correction
  ]) {
    Object.assign(f, { x, y, z, grounded: false })
    for (const angle of [0, 0.61, 1.57, -2.41]) {
      const look = { rotation: 0, tilt: 0, elevation: pitch * Math.PI / 180 }
      const v = framing(f, zoom, 1140, 680, false, false, angle, 0, overhead, undefined, look)
      const bank = overhead === 1 ? undefined : z - v.clearance
      for (const light of [
        undefined,
        { x: v.centerX, y: v.centerY, radius: v.shadowRadius + 17, sunX: 0.022, sunY: -0.009 },
        { x: x + z, y: y - 0.1 * z, radius: 5, sunX: -1, sunY: 0.1 },
      ]) {
        tested = 0
        const expected = drawn(individual, v, bank, light)
        if (light || overhead === 1) assert.ok(!expected.includes(true), 'only a perspective camera needs the near bank replay')
        else sawBank ||= expected.includes(true)
        // At altitude the small shadow footprint can miss the terrain entirely.
        if (light?.radius === 5 && expected.length) sawCloseShadow = true
        assert.deepEqual(drawn(counted, v, bank, light), expected, [x, y, angle, overhead, light?.radius].join(','))
        if (x === 313) assert.ok(tested + blocks.length < cells.length / 2, 'skip distant scenery over town')
      }
    }
  }
  assert.ok(sawBank && sawCloseShadow)
})

test('a low look across water reflects the right level and eases out at the dam', () => {
  const { water } = sceneryBlocks(landscape())
  const f = initialFlight()
  const across = (x, y, z, rotation, tilt = 0) => {
    Object.assign(f.pilot, { mode: 'walking', x, y, z, yaw: -Math.PI / 2 - rotation, focus: 1 })
    stand(f.pilot)
    const view = eyeView(f, { rotation, tilt, blend: 1 }, 960, 540)
    const plane = waterPlane(water, view, x, y, z)
    if (plane) {
      assert.equal(plane.reflected.sin, -view.sin)
      assert.equal(plane.reflected.centerZ, 2 * plane.height - view.centerZ)
    }
    return plane
  }
  assert.equal(across(1.28, -18.96, .18, 0, .1).height, -1)
  assert.equal(across(-1127, -243, 23.72, Math.PI).height, dam.pool)
  assert.equal(across(0, 0, 0, Math.PI), undefined, 'facing away from the river')
  assert.equal(across(20, 156, 0, 0), undefined, 'in town')
  assert.equal(across(1.28, -18.96, .18, 0, .62), undefined, 'looking down')
  assert.equal(across(0, 0, 40, 0), undefined, 'at altitude')
  const upper = across(poolEdge - 3, dam.y, dam.pool, Math.PI / 2)
  const lower = across(poolEdge + 3, dam.y, -1, -Math.PI / 2)
  assert.equal(upper.height, dam.pool)
  assert.equal(lower.height, -1)
  assert.equal(upper.strength, lower.strength)
  assert.ok(upper.strength > 0 && upper.strength < .5)
  assert.equal(across(poolEdge, dam.y, dam.pool, Math.PI / 2), undefined)
})
