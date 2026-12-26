import assert from 'node:assert/strict'
import test from 'node:test'
import { instrumentScale } from '../src/games/chopperValley/instrumentScale.ts'
import { finderPlace } from '../src/games/chopperValley/wayFinder.ts'

test('the way finder keeps one place on foot, at the wheel and in the air', () => {
  for (const [w, h] of [[985, 600], [1280, 768], [1920, 1080]])
    assert.deepEqual(finderPlace(w, h, true), finderPlace(w, h, false))
})

test('the way finder clears the flight instruments and the window edge at every size', () => {
  for (const w of [600, 760, 850, 985, 1280, 1920]) for (const h of [480, 510, 600, 900]) for (const flying of [false, true]) {
    const { x, y, half } = finderPlace(w, h, flying)
    assert.ok(x + 98 < w && x > w / 2 && y + half < h && y > h / 2)
    const size = instrumentScale(w, h)
    if (flying) assert.ok(x - 98 > w / 2 + 271 * size || y + half < h - 90 * size, w + ' by ' + h)
  }
})
