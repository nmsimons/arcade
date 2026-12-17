import test from 'node:test'
import assert from 'node:assert/strict'
import { fillSnappedRect, pixelCentre, pixelGrid, snapRect } from '../src/games/jumping/pixelGrid.ts'
import { drawLadders } from '../src/games/jumping/render.ts'
import { drawMechanism, drawProp } from '../src/games/jumping/challengeRender.ts'

// Thin artwork on the pixel grid (pixelGrid.ts): whole-pixel parts, each within half a pixel of its place.
function context(m) {
  const rects = []
  return { rects, ctx: { getTransform: () => m, fillRect: (x, y, w, h) => rects.push([x, y, w, h]), set fillStyle(_) {} } }
}
const whole = v => Math.abs(v - Math.round(v)) < 1e-6
const device = (m, [x, y, w, h]) => [m.a * x + m.e, m.d * y + m.f, m.a * w, m.d * h]

test('a snapped part is a whole number of pixels, at least one, within half a pixel of its centre', () => {
  for (const scale of [.6, .89, 1.05, 1.33, 2.1]) for (const e of [0, 13.37, -401.6]) {
    const m = { a: scale, b: 0, c: 0, d: scale, e, f: e / 7 }, { ctx, rects } = context(m)
    fillSnappedRect(ctx, 17.3, 40.7, 2.5, 2)
    const [x, y, w, h] = device(m, rects[0])
    assert.ok([x, y, w, h].every(whole) && w >= 1 && h >= 1, `${[x, y, w, h]} at ${scale}`)
    assert.ok(Math.abs(x + w / 2 - (m.a * (17.3 + 1.25) + m.e)) <= .5 + 1e-9, 'centre kept')
  }
  const turned = context({ a: .7, b: .7, c: -.7, d: .7, e: 0, f: 0 })
  fillSnappedRect(turned.ctx, 1, 2, 3, 4)
  assert.deepEqual(turned.rects[0], [1, 2, 3, 4], 'rotated, drawn as given')
})

test('a part snaps on a context turned a quarter turn or mirrored, as on an upright one', () => {
  for (const m of [{ a: 0, b: 1.3, c: -1.3, d: 0, e: 40.3, f: 7.7 }, { a: -1.3, b: 0, c: 0, d: 1.3, e: 400.6, f: 2.2 }, { a: 0, b: -1.3, c: 1.3, d: 0, e: 3.1, f: 300.9 }]) {
    const grid = pixelGrid({ getTransform: () => m })
    assert.ok(grid.square && !grid.aligned)
    const [x, y, w, h] = snapRect(grid, 17.3, 40.7, 9.5, 2)
    const corners = [[x, y], [x + w, y + h]].map(([px, py]) => [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f])
    assert.ok(corners.flat().every(whole), `${corners} for ${JSON.stringify(m)}`)
  }
})

test('a hairline is stroked through the middle of the pixel it falls in', () => {
  const grid = pixelGrid({ getTransform: () => ({ a: .89, b: 0, c: 0, d: .89, e: 10.37, f: 0 }) })
  for (const x of [0, 20, 40, 1460]) {
    const at = pixelCentre(grid, x, 'x') * .89 + 10.37
    assert.ok(Math.abs(at - Math.floor(at) - .5) < 1e-6 && Math.abs(at - (x * .89 + 10.37)) <= 1, `${x}: ${at}`)
  }
})

test("a ladder's rails and rungs land on whole pixels with an even thickness", () => {
  const m = { a: 1.05, b: 0, c: 0, d: 1.05, e: -733.4, f: 211.9 }, { ctx, rects } = context(m)
  drawLadders(ctx, { ladders: [{ x: 1200, top: 300, bottom: 700 }] })
  const parts = rects.map(r => device(m, r))
  assert.ok(parts.every(part => part.every(whole)), 'whole pixels')
  const rungs = parts.slice(2)
  assert.equal(rungs.length, 29)
  assert.equal(new Set(rungs.map(r => r[3])).size, 1, 'every rung the same thickness')
  assert.equal(new Set(parts.slice(0, 2).map(r => r[2])).size, 1, 'both rails the same width')
})

test("a ladder's rungs end exactly at its rails' outer edges wherever the camera sits", () => {
  for (const scale of [.7, .875, 1.05, 1.25, 1.75, 2.5]) for (let i = 0; i < 40; i++) {
    const m = { a: scale, b: 0, c: 0, d: scale, e: i * .137, f: 0 }, { ctx, rects } = context(m)
    drawLadders(ctx, { ladders: [{ x: 300 + i * .29, top: 2, bottom: 60 }] })
    const [railLeft, railRight, ...rungs] = rects.map(r => device(m, r))
    const left = railLeft[0], right = railRight[0] + railRight[2]
    for (const [x, , w] of rungs) assert.ok(Math.abs(x - left) < 1e-6 && Math.abs(x + w - right) < 1e-6, `rung ${x}..${x + w} vs rails ${left}..${right} at ${scale}, ${i}`)
  }
})

/** A context that tracks its transform through translate, rotate, save and restore, and records filled rectangles. */
function transformingContext(start) {
  let m = { ...start }
  const stack = [], rects = [], paths = []
  const multiply = (n) => {
    m = { a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b, c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d, e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f }
  }
  const toDevice = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]
  const deviceRect = (x, y, w, h) => { const [x0, y0] = toDevice(x, y), [x1, y1] = toDevice(x + w, y + h); return [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)] }
  const ctx = {
    getTransform: () => ({ ...m }), save: () => stack.push({ ...m }), restore: () => { m = stack.pop() },
    translate: (x, y) => multiply({ a: 1, b: 0, c: 0, d: 1, e: x, f: y }),
    rotate: (t) => multiply({ a: Math.cos(t), b: Math.sin(t), c: -Math.sin(t), d: Math.cos(t), e: 0, f: 0 }),
    fillRect: (...r) => rects.push(deviceRect(...r)), rect: (...r) => paths.push(deviceRect(...r)),
    beginPath() {}, fill() {}, clip() {}, moveTo() {}, arc() {}, roundRect() { paths.push(null) },
    set fillStyle(_) {},
  }
  return { ctx, rects, paths }
}

test('lift slots leave equal margins on both ends of the moving face', () => {
  for (const [w, count] of [[140, 8], [160, 9], [180, 10], [185, 11]]) {
    const { ctx, rects } = transformingContext({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
    const x = 700.25
    drawMechanism(ctx, { x, y: 40, definition: { kind: 'lift', w, h: 20 } }, [2, 2, 2, 2])
    assert.equal(rects.length, count)
    const [last, , width] = rects.at(-1)
    assert.equal(rects[0][0] - x, x + w - (last + width), `width ${w}`)
    for (let i = 1; i < count; i++) assert.equal(rects[i][0] - rects[i - 1][0], 16)
  }
})

test("a resting crate's face, bevels and seams land on whole pixels at any quarter turn", () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) for (const weight of [undefined, 'heavy']) {
    const { ctx, rects, paths } = transformingContext({ a: 1.26, b: 0, c: 0, d: 1.26, e: -301.4, f: 77.3 })
    drawProp(ctx, { kind: 'box', weight, x: 410.3, y: 220.45, size: 80, angle, vx: 0, vy: 0, angularVelocity: 0, grounded: true })
    assert.ok(paths.length === 2 && paths.every(Boolean), 'the face is a notched pair of rectangles')
    for (const part of [...paths, ...rects]) assert.ok(part.every(v => Math.abs(v - Math.round(v)) < 1e-6), `${part} at ${angle}`)
  }
  const tumbling = transformingContext({ a: 1.26, b: 0, c: 0, d: 1.26, e: 0, f: 0 })
  drawProp(tumbling.ctx, { kind: 'box', x: 410, y: 220, size: 80, angle: .4, vx: 0, vy: 0, angularVelocity: 0, grounded: false })
  assert.deepEqual(tumbling.paths, [null], 'a tumbling crate keeps its rounded face')
})
