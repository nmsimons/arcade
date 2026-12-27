import assert from 'node:assert/strict'
import test from 'node:test'
import { openGame } from '../scripts/chopper-valley/countGeometry.mjs'
import { countingContext } from '../scripts/chopper-valley/countingContext.mjs'
import { meterGeometry } from '../scripts/chopper-valley/geometryMeter.mjs'
import { landscape } from '../src/games/chopperValley/geometry.ts'
import { terrainTolerance, distantTerrain } from '../src/games/chopperValley/distantTerrain.ts'
import { nearestScale, rangeList } from '../src/games/chopperValley/runs.ts'
import { sceneryBlocks } from '../src/games/chopperValley/sceneryBlocks.ts'
import { mirrorScale, waterMirror, waterPlane } from '../src/games/chopperValley/waterMirror.ts'

test('simplified survey grids keep ridges, join without cracks and reject mixed terrain', () => {
  for (const step of [1, 2]) {
    const vertices = []
    function corner(x, y) {
      const ridge = x === 5 * step && (y === 4 * step || y === 7 * step)
      vertices.push(x, y, ridge ? 10 : 0, 0, 1)
    }
    for (let y = 0; y < 32; y += step) for (let x = 0; x < 32; x += step) {
      corner(x, y); corner(x + step, y); corner(x + step, y + step)
      corner(x + step, y + step); corner(x, y + step); corner(x, y)
    }
    const data = new Float32Array(vertices)
    const simplify = () => distantTerrain(data, 0, data.length / 5, { x: 16, y: 16, dx: 16, dy: 16 })
    const indices = simplify()
    assert.ok(indices.length < data.length / 5)
    const points = indices.map(i => data[i * 5] + 33 * data[i * 5 + 1])
    for (const y of [4, 7]) assert.ok(points.includes((5 + 33 * y) * step))

    // Cancel each internal edge against the opposite edge of its neighbour.
    const boundary = new Set()
    function edge(a, b) {
      if (!boundary.delete(b + ',' + a)) {
        assert.ok(!boundary.has(a + ',' + b))
        boundary.add(a + ',' + b)
      }
    }
    for (let i = 0; i < points.length; i += 3) {
      const a = points[i], b = points[i + 1], c = points[i + 2]
      edge(a, b); edge(b, c); edge(c, a)
    }
    for (let i = 0; i < 32; i += step) {
      edge(i + step, i)
      edge(32 + 33 * (i + step), 32 + 33 * i)
      edge(33 * 32 + i, 33 * 32 + i + step)
      edge(33 * i, 33 * (i + step))
    }
    assert.equal(boundary.size, 0)
    data[4] = 2
    assert.equal(simplify(), undefined)
  }
})

test('only distant dry tiles switch to the smaller mesh in the cabin reflection', async () => {
  const game = await openGame()
  const scene = game.stage(game.scenes.standard.find(s => s.name === 'Cabin orbit'), 1920, 1080)
  let view
  for (let i = 0; i < 108; i++) view = scene.update()
  const { blocks, water } = sceneryBlocks(landscape())
  const { x, y, z } = scene.flight.pilot
  const plane = waterPlane(water, view, x, y, z)
  const near = nearestScale(plane.reflected, mirrorScale / 2)
  const ordinary = blocks.map(b => ({ ...b, cells: b.cells.map(c => ({ ...c, distant: undefined })) }))
  function draw(terrain, scale, height = plane.height, group = true) {
    const gl = countingContext(960, 540, false), draws = []
    gl.drawArrays = (_, first, count) => draws.push([first, count])
    const ranges = rangeList(gl)
    if (!group) ranges.addDistant = ranges.add
    const mirror = waterMirror(gl, {}, {}, terrain, ranges)
    mirror.landscape({ ...plane, height }, scale)
    mirror.dispose()
    return draws
  }
  // Combining dry tiles must preserve the same triangles, including gaps
  // left by culling. The mixed cells between them keep their own draw order.
  const grouped = draw(blocks, near), separate = draw(blocks, near, plane.height, false)
  const triangles = draws => draws.flatMap(([first, count]) =>
    Array.from({ length: count / 3 }, (_, i) => first + i * 3)).sort((a, b) => a - b)
  assert.ok(grouped.length < separate.length)
  assert.deepEqual(triangles(grouped), triangles(separate))
  const vertices = terrain => draw(terrain, near).reduce((sum, [, count]) => sum + count, 0)
  assert.ok(vertices(blocks) < vertices(ordinary))
  const close = () => 1 / terrainTolerance
  assert.deepEqual(draw(blocks, close), draw(ordinary, close))
  assert.deepEqual(draw(blocks, near, 10000), draw(ordinary, near, 10000))
})

test('the main camera uses the art pixel scale for distant land and keeps the shadow geometry', async () => {
  const game = await openGame()
  const orbit = game.scenes.standard.find(s => s.name === 'Cabin orbit')
  function terrainAt(width, height) {
    const gl = countingContext(width, height)
    const meter = meterGeometry(gl)
    const renderer = game.createRenderer(gl)
    const scene = game.stage(orbit, 1920, 1080)
    function sample() {
      const view = scene.update()
      meter.frame()
      renderer.draw(scene.flight, view)
      const { passes } = meter.read()
      return Object.fromEntries(Object.entries(passes).map(([key, pass]) => [key, pass.categories.terrain]))
    }
    try {
      const start = sample()
      // At tick 108 the camera looks along the river to the dense survey.
      for (let i = 2; i < 108; i++) scene.update()
      return { start, river: sample() }
    } finally {
      renderer.dispose()
    }
  }
  const normal = terrainAt(960, 540), fine = terrainAt(1920, 1080)
  assert.equal(normal.start.colour, fine.start.colour)
  assert.ok(normal.river.colour < fine.river.colour * .95)
  for (const pass in fine.river) if (pass.includes('shadow')) {
    assert.equal(normal.river[pass], fine.river[pass], pass)
  }
})
