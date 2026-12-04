import test from 'node:test'
import assert from 'node:assert/strict'
import { DOT_ADVANCE, dotSize, dotTextLines, dotTextSupported, dotTextWidth, drawDotText } from '../src/games/jumping/dotText.ts'

// Dot-matrix lettering for screens (dotText.ts): square dots on whole device pixels when the screen is upright.
function context(m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) {
  const rects = []
  const ctx = { beginPath() {}, fill() {}, rect: (x, y, w, h) => rects.push([x, y, w, h]), getTransform: () => m }
  return { ctx, rects }
}
const device = (m, [x, y, w, h]) => [m.a * x + m.e, m.d * y + m.f, m.a * w, m.d * h]
const whole = v => Math.abs(v - Math.round(v)) < 1e-6

test('upright, every dot is a whole number of device pixels on the pixel grid, whatever the zoom and camera fraction', () => {
  for (const scale of [.6, .89, 1.05, 1.33, 2.1]) for (const e of [0, 13.37, -401.5]) {
    const m = { a: scale, b: 0, c: 0, d: scale, e, f: e / 3 }, { ctx, rects } = context(m)
    const dot = dotSize(ctx, 1.2)
    assert.ok(whole(dot * scale) && dot * scale >= 1, `dot ${dot * scale} px at ${scale}`)
    drawDotText(ctx, 'BEST 0:31.20 B', 17.3, 40.7, dot)
    assert.ok(rects.length > 20)
    for (const r of rects) assert.ok(device(m, r).every(whole), `${device(m, r)} at ${scale}, ${e}`)
  }
})

test('a dot shrinks a whole pixel at a time to fit its line, never below one pixel', () => {
  const { ctx } = context({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 })
  assert.equal(dotSize(ctx, 1.5), 1.5, '3 px')
  assert.equal(dotSize(ctx, 1.5, 100, dotTextWidth('ABCDEFGHIJKLMNO')), 1, 'down to 2 px to fit 89 dots in 100 units')
  assert.equal(dotSize(ctx, 1.5, 10, 89), .5, 'never below a pixel')
  // Rotated, dots keep their world size and only fit.
  const turned = context({ a: .7, b: .7, c: -.7, d: .7, e: 0, f: 0 })
  assert.equal(dotSize(turned.ctx, 1.2), 1.2)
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
