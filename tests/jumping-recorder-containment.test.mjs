import assert from 'node:assert/strict'
import test from 'node:test'
import { GlRecorder } from '../src/games/jumping/webgl/recorder.ts'
import { flatten } from '../src/games/jumping/webgl/geometry.ts'

// Stabilization item 3 (docs/jumping-3d-stabilization.md): one piece of art the recorder cannot take is left out of the
// recording, and everything else in it is kept. `unsupported` is the recording's diagnostic history (the first reason,
// which today's WebGL renderer still falls back whole on); it is not whether the next operation may be drawn.

const fills = recorder => recorder.ops.filter(op => op.kind === 'fill')
const corner = op => flatten(op.commands, .1)[0].points.slice(0, 2)

for (const [name, view] of [['a frame', { x: 0, y: 0, zoom: 1, width: 400, height: 300 }], ['a retained layer', undefined]]) {
  test(`in ${name}, art after an unsupported gradient is still recorded, with its clip, transform and paint`, () => {
    const recorder = new GlRecorder(1, view), ctx = recorder.asContext()
    ctx.fillStyle = '#ff0000'; ctx.fillRect(10, 10, 20, 20)
    ctx.save()
    ctx.beginPath(); ctx.rect(0, 0, 200, 200); ctx.clip()
    ctx.translate(50, 0); ctx.globalAlpha = .5
    const gas = ctx.createRadialGradient(0, 0, 0, 0, 0, 10)
    gas.addColorStop(0, '#fff'); ctx.fillStyle = gas
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
    ctx.fillRect(60, 10, 20, 20)
    // A figure: a closed outline, drawn and outlined.
    ctx.fillStyle = '#00ff00'; ctx.beginPath(); ctx.moveTo(100, 100); ctx.lineTo(140, 100); ctx.lineTo(120, 140); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = '#0000ff'; ctx.lineWidth = 2; ctx.stroke()

    assert.equal(recorder.unsupported, 'gradient')
    // The gradient's fill is omitted (not drawn clear, not black); the clip it was in opens and closes around nothing.
    assert.deepEqual(recorder.ops.map(op => op.kind), ['fill', 'clip', 'unclip', 'fill', 'fill', 'stroke'])
    const [first, second, figure] = fills(recorder)
    assert.deepEqual(corner(first), [10, 10])
    // Restored: no translation, full alpha, the red paint, outside every clip.
    assert.deepEqual(corner(second), [60, 10])
    assert.equal(second.alpha, 1); assert.equal(second.depth, 0)
    assert.deepEqual(second.paint, { kind: 'color', rgba: [1, 0, 0, 1] })
    assert.deepEqual(figure.paint, { kind: 'color', rgba: [0, 1, 0, 1] })
    assert.equal(recorder.ops.at(-1).style.width, 2)
  })
}

test('art on another plane after an unsupported operation is recorded on that plane', () => {
  const recorder = new GlRecorder(1, { x: 0, y: 0, zoom: 1, width: 400, height: 300 }), ctx = recorder.asContext()
  recorder.setPlane(0, { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
  ctx.fillStyle = '#ff0000'; ctx.fillRect(10, 10, 20, 20)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillRect(40, 10, 20, 20); ctx.restore()
  recorder.setPlane(1, { a: .8, b: 0, c: 0, d: .8, e: 20, f: 10 })
  ctx.fillRect(10, 10, 20, 20)
  assert.equal(recorder.unsupported, 'composite lighter')
  assert.deepEqual(fills(recorder).map(op => op.plane), [0, 1])
})

test('each unsupported operation is omitted on its own, and every distinct reason is kept once for diagnostics', () => {
  const recorder = new GlRecorder(1, { x: 0, y: 0, zoom: 1, width: 400, height: 300 }), ctx = recorder.asContext()
  ctx.fillStyle = ctx.createLinearGradient(0, 0, 1, 1); ctx.fillRect(0, 0, 10, 10)
  ctx.fillStyle = ctx.createLinearGradient(0, 0, 1, 1); ctx.fillRect(0, 0, 10, 10)
  // A path made with arcTo is not drawn half made; the next path is.
  ctx.fillStyle = '#123456'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arcTo(10, 0, 10, 10, 5); ctx.lineTo(0, 10); ctx.fill()
  ctx.beginPath(); ctx.rect(20, 20, 5, 5); ctx.fill()
  ctx.filter = 'blur(2px)'; ctx.fillRect(30, 30, 5, 5); ctx.filter = 'none'
  ctx.fillRect(40, 40, 5, 5)
  assert.deepEqual(fills(recorder).map(corner), [[20, 20], [40, 40]])
  assert.equal(recorder.unsupported, 'gradient')
  assert.deepEqual([...recorder.reasons], ['gradient', 'arcTo', 'filter'])
})

test('a text whose paint cannot be recorded is omitted, and text after it is kept', () => {
  const recorder = new GlRecorder(1, { x: 0, y: 0, zoom: 1, width: 400, height: 300 }), ctx = recorder.asContext()
  ctx.fillStyle = ctx.createLinearGradient(0, 0, 1, 1); ctx.fillText('A', 10, 10)
  ctx.fillStyle = '#000'; ctx.fillText('B', 20, 10)
  assert.deepEqual(recorder.ops.filter(op => op.kind === 'text').map(op => op.text), ['B'])
})
