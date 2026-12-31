import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GameCamera } from '../src/games/jumping/camera.ts'
import { createJumpController } from '../src/games/jumping/input.ts'
import { createJumpTouch } from '../src/games/jumping/touchInput.ts'
import { createPlayer } from '../src/games/jumping/model.ts'

for (const name of ['Range', 'Which Way Is Down']) {
  test(name + ' fits on a small tablet while held, with a stable scene scale and exact return', () => {
    const level = JSON.parse(readFileSync(new URL('../public/levels/jumping/' + name + '.jump-level.json', import.meta.url), 'utf8'))
    for (const [width, height] of [[1024, 768], [1133, 744], [1024, 640]]) {
      const p = createPlayer(level.entrance), camera = new GameCamera()
      const frame = pressure => camera.view(width, height, p, level, true, 1 / 60, pressure)
      const near = frame(0), first = frame(1)
      for (let i = 0; i < 30; i++) frame(1)
      const far = frame(1)
      assert.ok(near.zoom > first.zoom && first.zoom > far.zoom)
      assert.ok(far.x <= 0 && far.y <= 0)
      assert.ok(far.x + width / far.zoom >= level.width && far.y + height / far.zoom >= level.height)
      assert.equal(camera.restZoom, near.zoom)
      assert.deepEqual(frame(1), far)
      for (let i = 0; i < 30; i++) frame(.5)
      assert.ok(Math.abs(frame(.5).zoom - (near.zoom + far.zoom) / 2) < 1e-9)
      for (let i = 0; i < 30; i++) frame(0)
      assert.deepEqual(frame(0), near)
      const touch = camera.view(width, height, p, level, true, 1, 1, true)
      assert.ok(-touch.y * touch.zoom >= 63.99, 'below Pause')
      assert.ok((level.height - touch.y) * touch.zoom <= height - 115.99, 'above Fire and Shove')
      assert.ok(touch.x <= 0 && touch.x + width / touch.zoom >= level.width)
    }
  })
}

test('large rooms keep the player legible, and changing levels clears the pullback', () => {
  const p = createPlayer({ x: 5000, y: 1000 }), camera = new GameCamera()
  const level = { width: 10000, height: 2000 }
  for (const [w, h] of [[640, 320], [1920, 1080]]) {
    const normal = camera.view(w, h, p, level, true)
    const wide = camera.view(w, h, p, level, true, 1, 1)
    assert.ok(wide.zoom >= .41 && wide.zoom >= normal.zoom / 2 && wide.zoom < normal.zoom)
    assert.deepEqual(camera.view(w, h, p, { ...level }, true), normal)
  }
})

test('LT is analog below the button threshold, independent of RT and gated after pause', () => {
  const pad = { index: 0, id: 'survey', mapping: 'standard', connected: true, axes: [0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
  const reader = createJumpController()
  const sample = (screen = 'playing') => reader.sample([pad], screen, 0)
  sample()
  pad.buttons[6].value = .03
  assert.equal(sample().zoom, 0)
  pad.buttons[6].value = .3
  pad.buttons[7].value = 1
  pad.axes[0] = 1
  const partial = sample()
  assert.ok(partial.zoom > 0 && partial.zoom < .5 && partial.use && partial.move === 1)
  pad.buttons[6].value = 1
  assert.equal(sample().zoom, 1)
  assert.equal(sample('paused').zoom, 0)
  assert.equal(sample().zoom, 0)
  pad.buttons[6].value = 0
  sample()
  pad.buttons[6].value = 1
  assert.equal(sample().zoom, 1)
  assert.equal(reader.sample([], 'playing', 50).zoom, 0)
})

test('holding Zoom out leaves both gesture slots free and clears on reset', () => {
  const touch = createJumpTouch()
  touch.startZoom(7)
  assert.ok(touch.down(8, 100, 200, 0, 1024))
  assert.ok(touch.down(9, 800, 200, 0, 1024))
  touch.stopZoom(8)
  assert.equal(touch.zooming, true)
  touch.stopZoom(7)
  assert.equal(touch.zooming, false)
  assert.ok(touch.has(8) && touch.has(9))
  touch.startZoom(10)
  touch.reset()
  assert.equal(touch.zooming, false)
})
