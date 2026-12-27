import test from 'node:test'
import assert from 'node:assert/strict'
import { DOT_ADVANCE, dotTextLines, dotTextSupported, dotTextWidth, drawDotText } from '../src/games/jumping/dotText.ts'

// Dot-matrix lettering for screens (dotText.ts): layout is independent of the raster scale.
function context(m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) {
  const rects = []
  const ctx = { beginPath() {}, fill() {}, rect: (x, y, w, h) => rects.push([x, y, w, h]), getTransform: () => m }
  return { ctx, rects }
}
const device = (m, [x, y, w, h]) => [m.a * x + m.e, m.d * y + m.f, m.a * w, m.d * h]
const whole = v => Math.abs(v - Math.round(v)) < 1e-6

test('a line starts on the pixel grid and keeps its authored dot size across scales', () => {
  for (const scale of [.3, .6, .89, 1.05, 1.33, 2.1]) for (const e of [0, 13.37, -401.5]) {
    const m = { a: scale, b: 0, c: 0, d: scale, e, f: e / 3 }, { ctx, rects } = context(m)
    drawDotText(ctx, 'BEST 0:31.20 B', 17.3, 40.7, 1.2)
    assert.ok(rects.length > 20)
    assert.ok(device(m, rects[0]).slice(0, 2).every(whole))
    for (const [, , width, height] of rects) {
      assert.equal(height, 1.2)
      assert.ok(whole(width / height))
    }
  }
})

test('alignment: right-aligned lettering ends at its x, centred is centred', () => {
  const { ctx, rects } = context()
  drawDotText(ctx, 'H', 100, 0, 2, 'right')
  assert.equal(Math.max(...rects.map(([x, , w]) => x + w)), 100)
  const centred = context()
  drawDotText(centred.ctx, 'H', 100, 0, 2, 'center')
  assert.equal(Math.min(...centred.rects.map(([x]) => x)) + Math.max(...centred.rects.map(([x, , w]) => x + w)), 200)
})

test('lines break at the author\'s breaks and between words, and long words are cut', () => {
  assert.deepEqual(dotTextLines('OPERATOR CONNECTION:\nNO RESPONSE', 12), ['OPERATOR', 'CONNECTION:', 'NO RESPONSE'])
  assert.deepEqual(dotTextLines('ABCDEFGHIJ', 4), ['ABCD', 'EFGH', 'IJ'])
  assert.equal(dotTextWidth('AB'), 2 * DOT_ADVANCE - 1)
})

test('the font has every character the facility\'s screens and authored screen messages use', () => {
  for (const text of ['EVALUATION 14 / 33', 'UNIT RELEASED FOR DISPATCH', 'BOOT CAMP OPTIONAL 8/8', 'BEST 1:23.45 A', 'D 0:40', 'TRIALS 12',
    'NO RECORD', 'UNTIMED', 'COMPLETE', 'SEALED', 'OPERATOR CONNECTION:\nNO RESPONSE', 'lower case, too!'])
    assert.ok(dotTextSupported(text), text)
})
