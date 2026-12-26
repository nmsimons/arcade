import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { WorldRenderer } from '../src/games/jumping/worldRenderer.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'

// The power-down warning's glow, as Canvas draws it. The WebGL renderers' is checked in tests/browser/jumpingReadability.dev.spec.mjs.
const VIEW = { x: 0, y: 0, width: 900, height: 460, zoom: .5 }
/** The border glow's bands in one frame Canvas drew: each fillRect in its red, on the canvas, with the opacity in force. */
function border(run, view = VIEW) {
  const bands = [], state = { fillStyle: '', globalAlpha: 1 }; let m = [1, 0, 0, 1, 0, 0]
  const ctx = new Proxy({ canvas: { width: view.width, height: view.height }, setTransform: (...next) => { m = next },
    fillRect: (x, y, w, h) => { if (state.fillStyle === '#d6483a') bands.push({ x: x * m[0] + m[4], y: y * m[3] + m[5], w: w * m[0], h: h * m[3], alpha: state.globalAlpha }) } }, {
    get: (target, key) => key in target ? target[key] : key in state ? state[key] : () => {},
    set: (target, key, value) => { if (key in state) state[key] = value; else target[key] = value; return true },
  })
  const lighting = { advance: () => ({}), render: () => ({}) }
  new WorldRenderer(lighting, null, 'off').render(ctx, run, {}, view, 0)
  return bands
}

const near = (a, b) => Math.abs(a - b) < 1e-6
/** blankTrial's D deadline is 60 seconds: a run `remaining` seconds short of it. */
function warned(remaining) {
  const run = createRun(blankTrial())
  run.elapsed = 60 - remaining - STEP; stepRun(run, NEUTRAL_INPUT)
  return run
}

test('the glow frames the view wherever the camera is, not the level, whose border is out of sight in a big one', () => {
  const run = warned(8)
  for (const view of [VIEW, { x: 3120.5, y: 1410, width: 1280, height: 800, zoom: 1.25 }]) {
    const bands = border(run, view), { width, height } = view
    assert.ok(bands.some(band => near(band.x, 0) && near(band.y, 0) && near(band.w, width)), 'along the top of the view')
    assert.ok(bands.some(band => near(band.x, 0) && band.h > height / 2), 'its left side')
    assert.ok(bands.some(band => near(band.x + band.w, width) && band.h > height / 2), 'its right side')
    assert.ok(bands.some(band => near(band.y + band.h, height) && near(band.w, width)), 'and its bottom')
    assert.ok(bands.every(band => band.x > -1e-6 && band.y > -1e-6 && band.x + band.w < width + 1e-6 && band.y + band.h < height + 1e-6), 'inside the view')
  }
})

test('it swells on each beat, settles between, and goes when the power does', () => {
  assert.deepEqual(border(warned(12)), [], 'no warning yet')
  const run = warned(8), strongest = () => Math.max(...border(run).map(band => band.alpha)), opening = strongest()
  for (let i = 0; i < 72; i++) stepRun(run, NEUTRAL_INPUT)
  const settled = strongest()
  assert.ok(settled > 0 && settled < opening * .6, `${opening} then ${settled}`)
  while (!run.failed) stepRun(run, NEUTRAL_INPUT)
  assert.deepEqual(border(run), [])
})
