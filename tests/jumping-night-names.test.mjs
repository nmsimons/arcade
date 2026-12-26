import test from 'node:test'
import assert from 'node:assert/strict'
import { NIGHT_SIGN_COLOR, bulkheadSign, courseDoorSign } from '../src/games/jumping/hub.ts'
import { WALL_TEXT_COLOR, drawWallTexts } from '../src/games/jumping/wallText.ts'

const luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05) }
/** The inks a sign is lettered in, and the exposures the room gives them. */
function lettered(texts, night) {
  const inks = [], exposures = [], state = { fillStyle: '' }
  const ctx = new Proxy({ getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), measureText: text => ({ width: text.length * 8, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }), fillText: () => inks.push(state.fillStyle) }, {
    get: (target, key) => key in target ? target[key] : key in state ? state[key] : () => {},
    set: (target, key, value) => { if (key in state) state[key] = value; else target[key] = value; return true },
  })
  drawWallTexts(ctx, texts, night, (_ctx, exposure, draw) => { exposures.push(exposure); draw() })
  return { inks: new Set(inks), exposures: new Set(exposures) }
}

test('door names in a night hub are lettered in a light ink at full strength, and by day in the facility ink', () => {
  const door = { id: 'a', x: 600, y: 920, course: 'c' }, bulkhead = { id: 'b', x: 900, y: 920, to: 'w' }
  const signs = [courseDoorSign(door, 'Full Tilt'), bulkheadSign(bulkhead, 'Freight')]
  assert.deepEqual(lettered(signs, true), { inks: new Set([NIGHT_SIGN_COLOR]), exposures: new Set([1]) })
  assert.deepEqual(lettered(signs, false).inks, new Set([WALL_TEXT_COLOR]))
  // The brightest a lamp made the wall behind a name in the game's night hubs (December 25, 2026).
  assert.ok(contrast(NIGHT_SIGN_COLOR, '#5e5f5d') >= 3)
  assert.ok(contrast(WALL_TEXT_COLOR, '#5e5f5d') < 3, 'which the day ink does not reach')
})

test('other official lettering in a night room keeps its ink', () => {
  const text = { x: 100, y: 100, w: 200, h: 60, text: 'TARGETS', fontSize: 20, align: 'left', style: 'official' }
  assert.deepEqual(lettered([text], true).inks, new Set([WALL_TEXT_COLOR]))
})
