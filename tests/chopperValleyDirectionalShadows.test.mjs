import assert from 'node:assert/strict'
import test from 'node:test'
import { openGame } from '../scripts/chopper-valley/countGeometry.mjs'
import { countingContext } from '../scripts/chopper-valley/countingContext.mjs'
import { meterGeometry } from '../scripts/chopper-valley/geometryMeter.mjs'
import { eveningLight } from '../src/games/chopperValley/eveningLight.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { directionalShadows, frameTest, lightTest } from '../src/games/chopperValley/runs.ts'
import { radii } from '../src/games/chopperValley/shadowAtlas.ts'
import { eyeView, framing } from '../src/games/chopperValley/view.ts'
import { inverseFocal } from '../src/games/chopperValley/visibility.ts'

const everywhere = () => true

test('offscreen shadows must fall toward the camera and still reach the light map', () => {
  const v = framing(initialFlight(), 0, 1920, 1080, false, false, 0, 0, 1)
  const { centerX: x, centerY: y, centerZ: z } = v
  const reach = directionalShadows(v, -3, 0)
  const keep = reach(everywhere, .1)
  const distance = v.w / v.zoom
  assert.ok(!frameTest(v)(x - distance, y, z + distance / 3, 1, 1, 1))
  assert.ok(keep(x - distance, y, z + distance / 3, 1, 1, 1))
  assert.ok(!keep(x + distance, y, z + distance / 3, 1, 1, 1))
  assert.ok(!keep(x - distance, y + distance, z + distance / 3, 1, 1, 1), 'parallel to the side plane')
  const outsideMap = lightTest(x + 3 * z + 100, y, 16, -3, 0)
  assert.ok(!reach(outsideMap, .1)(x - distance, y, z + distance / 3, 1, 1, 1))
  // Each axis can reach the frame separately, but at different distances.
  assert.ok(!directionalShadows(v, -1, -1)(everywhere, .1)(x - distance, y - 3 * distance, z, 1, 1, 1))
})

test('casters covering a visible receiver survive camera turns, filter taps and depth bias', () => {
  const f = initialFlight()
  Object.assign(f, { x: 743, y: -20, z: 13, grounded: false })
  const views = [0, .6, 1].flatMap(overhead => [0, 1.68, -1.46, 3].map(rotation =>
    framing(f, .78, 1920, 1080, false, false, rotation, 0, overhead, undefined,
      { rotation: 0, tilt: 0, elevation: 5 * Math.PI / 180 })))
  views.push(eyeView(f, { rotation: 2, tilt: .1, blend: 1 }, 960, 540))
  let offscreen = 0
  for (const v of views) {
    const camera = frameTest(v)
    for (const dusk of [.1, .3, .49, .58]) {
      const { x: sx, y: sy } = eveningLight(dusk)
      const reach = directionalShadows(v, sx, sy)
      for (const size of [2048, 4096]) for (const radius of [...radii, 5]) {
        const texel = 4 * radius / size
        const keep = reach(everywhere, texel)
        for (const back of [0, 20, 200]) for (const u of [-.5, 0, .5]) for (const t of [-.48, 0, .52]) {
          // Start on the screen edge or centre and trace back toward the sun.
          const scale = (1 + back * inverseFocal(v)) / v.zoom
          const side = u * v.w * scale, down = t * v.h * scale
          const front = down * v.sin - back * v.cos
          const x = v.centerX + front * v.s + side * v.c, y = v.centerY + front * v.c - side * v.s
          const z = v.centerZ - down * v.cos - back * v.sin
          const pixel = v.project(x, y, z)
          assert.ok(Math.abs(pixel.x - (u + .5) * v.w) < .001 && Math.abs(pixel.y - (t + .48) * v.h) < .001)
          for (const rise of [-25 * texel, 0, 12, 180]) {
            // The corner of the box casts onto the outermost filter tap.
            const cx = x + sx * rise + 3 * texel + 5, cy = y + sy * rise - 3 * texel - 4, cz = z + rise + 3
            if (!camera(cx, cy, cz, 5, 4, 3)) offscreen++
            assert.ok(keep(cx, cy, cz, 5, 4, 3))
          }
        }
      }
    }
  }
  assert.ok(offscreen > 1000)
})

test('daylight and moonlight keep the short-shadow path', () => {
  const v = framing(initialFlight(), 0, 960, 540)
  for (const dusk of [0, .05, .59, .7, 1]) {
    const { x, y } = eveningLight(dusk)
    assert.equal(directionalShadows(v, x, y), undefined)
  }
})

test('the low canyon turn skips the sunlit ridge behind the camera at both atlas sizes', async () => {
  const game = await openGame()
  const spec = game.scenes.standard.find(s => s.name === 'Canyon turn at 5° at dusk')
  for (const reduced of [false, true]) {
    const scene = game.stage(spec, 1920, 1080)
    const gl = countingContext(960, 540)
    const meter = meterGeometry(gl)
    const renderer = game.createRenderer(gl, ...game.rendererFor(spec))
    try {
      let view
      for (let tick = 1; tick <= 218; tick++) view = scene.update()
      meter.frame()
      renderer.draw(scene.flight, view, 0, reduced)
      const { passes } = meter.read()
      const terrain = passes['shadow 432 m'].categories.terrain
      // Before directional culling this map alone submitted 53,904 terrain triangles.
      assert.ok(terrain > 0 && terrain < 20000, String(terrain))
      assert.equal(!!passes['actor shadow'], !reduced)
    } finally {
      renderer.dispose()
    }
  }
})
