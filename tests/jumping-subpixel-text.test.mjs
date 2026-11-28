import test from 'node:test'
import assert from 'node:assert/strict'
import { splitOffset } from '../src/games/jumping/subpixelRaster.ts'
import { textPlacement } from '../src/games/jumping/webgl/sprites.ts'

// Lettering must move with its wall. Canvas puts a text's baseline on a whole pixel, so text drawn straight into a
// frame jumped a pixel at a time while the wall slid smoothly and shifted against it as the camera moved. Both
// renderers now draw text once on whole pixels and place it at its exact position (subpixelRaster.ts, sprites.ts).

test('a cached raster is drawn on whole pixels and placed with the fraction it left out', () => {
  for (const value of [0, .25, 3.5, 17.875, -2.3, -0.01]) {
    const { whole, fraction } = splitOffset(value)
    assert.equal(whole, Math.floor(value))
    assert.ok(fraction >= 0 && fraction < 1)
    assert.ok(Math.abs(whole + fraction - value) < 1e-12, `${value} is placed exactly`)
  }
})

test('a WebGL text sprite lands at its text\'s exact position, so it moves as smoothly as the camera', () => {
  const offset = { x: -5, y: -19 }
  const at = textPlacement(offset, 100, 40)
  for (const shift of [.1, .25, .37, .5, .75, .99]) {
    const moved = textPlacement(offset, 100 + shift, 40 + shift / 2)
    assert.ok(Math.abs(moved.x - at.x - shift) < 1e-12 && Math.abs(moved.y - at.y - shift / 2) < 1e-12, `moves by ${shift}, not a whole pixel`)
  }
})
