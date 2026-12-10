import test from 'node:test'
import assert from 'node:assert/strict'
import { DOT_ADVANCE, dotSize, dotTextLines, dotTextSupported, dotTextWidth, drawDotText } from '../src/games/jumping/dotText.ts'

// Dot-matrix lettering for screens (dotText.ts): dots that keep their world size at every zoom, their runs' edges on
// whole device pixels when the screen is upright.
function context(m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) {
  const rects = []
  const ctx = { beginPath() {}, fill() {}, rect: (x, y, w, h) => rects.push([x, y, w, h]), getTransform: () => m }
  return { ctx, rects }
}
const device = (m, [x, y, w, h]) => [m.a * x + m.e, m.d * y + m.f, m.a * w, m.d * h]
const whole = v => Math.abs(v - Math.round(v)) < 1e-6
const SCALES = [.6, .89, 1.05, 1.33, 1.6, 2.1, 2.53]

test('a dot keeps its world size at every zoom, so lettering never jumps in size as the camera zooms', () => {
  // December 10, 2026: the dot was rounded to whole pixels, so at 1.05 a 1.4 dot drew 1 pixel and at 1.1 two, and
  // a screen's lettering, a placard's cabinet and a message's wrapping doubled across that step.
  for (const scale of SCALES.filter(scale => 1.4 * scale >= 1)) {
    const { ctx } = context({ a: scale, b: 0, c: 0, d: scale, e: 7.3, f: -2.1 })
    assert.equal(dotSize(ctx, 1.4), 1.4, `at ${scale}`)
    assert.equal(dotSize(ctx, 1.5, 100, dotTextWidth('ABCDEFGHIJKLMNO')), 100 / 89, `fitted to its line at ${scale}`)
  }
  // Far out, a dot is never under a pixel, so the lettering stays legible.
  const far = context({ a: .5, b: 0, c: 0, d: .5, e: 0, f: 0 })
  assert.equal(dotSize(far.ctx, 1.4), 2)
  // Rotated, dots keep their world size and only fit.
  const turned = context({ a: .7, b: .7, c: -.7, d: .7, e: 0, f: 0 })
  assert.equal(dotSize(turned.ctx, 1.2), 1.2)
})

test('upright, every run of dots sits on whole device pixels, within a pixel of its place and at least a pixel big', () => {
  for (const scale of SCALES) for (const e of [0, 13.37, -401.5]) {
    const m = { a: scale, b: 0, c: 0, d: scale, e, f: e / 3 }, { ctx, rects } = context(m)
    const dot = dotSize(ctx, 1.4), left = 17.3, top = 40.7
    drawDotText(ctx, 'BEST 0:31.20 B', left, top, dot)
    assert.ok(rects.length > 20)
    for (const r of rects) {
      const [x, y, w, h] = device(m, r)
      assert.ok([x, y, w, h].every(whole), `${[x, y, w, h]} at ${scale}, ${e}`)
      assert.ok(w >= 1 - 1e-9 && h >= 1 - 1e-9, `at least a pixel at ${scale}`)
    }
    // The line as a whole is where and as big as its dots say, to within a pixel.
    const px = v => v * scale
    const x0 = Math.min(...rects.map(r => r[0])), x1 = Math.max(...rects.map(r => r[0] + r[2]))
    const y0 = Math.min(...rects.map(r => r[1])), y1 = Math.max(...rects.map(r => r[1] + r[3]))
    assert.ok(Math.abs(px(x0 - left)) <= 1 && Math.abs(px(y0 - top)) <= 1, `starts in place at ${scale}`)
    assert.ok(Math.abs(px(x1 - x0 - dotTextWidth('BEST 0:31.20 B') * dot)) <= 1, `as wide as its dots at ${scale}`)
    assert.ok(Math.abs(px(y1 - y0 - 7 * dot)) <= 1, `as tall as its dots at ${scale}`)
  }
})

test('a run of dots is the same pixels wherever its line starts on the grid', () => {
  const m = { a: 1.33, b: 0, c: 0, d: 1.33, e: 0, f: 0 }
  const at = x => { const { ctx, rects } = context(m); drawDotText(ctx, 'GRADE A', x / 1.33, 0, 1.4); return rects.map(([rx, , w]) => [Math.round((rx - x / 1.33) * 1.33), Math.round(w * 1.33)]) }
  assert.deepEqual(at(0), at(37))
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
