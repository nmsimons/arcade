import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { cattleModels, drawCattle } from '../src/games/chopperValley/cattle.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { framing } from '../src/games/chopperValley/view.ts'

function paddock() {
  const f = initialFlight()
  const { cows } = f.wildlife.herds[0]
  cows.length = 1
  Object.assign(f.truck, { x: -14, y: 96 })
  return { f, d: f.truck, b: cows[0] }
}

function clearance(d, b) {
  const x = b.x - d.x, y = b.y - d.y
  return Math.hypot(
    Math.max(0, Math.abs(x * d.c + y * d.s) - 2.25),
    Math.max(0, Math.abs(y * d.c - x * d.s) - 1),
  )
}

test('a grazing cow clears a rotated pickup bed and stays clear of the parked truck', () => {
  const { f, d, b } = paddock()
  Object.assign(d, { c: 0.6, s: -0.8 })
  Object.assign(b, { x: d.x - 2 * d.c, y: d.y - 2 * d.s, heading: 0.55 })
  for (let i = 0; i < 720; i++) {
    step(f, neutral())
    assert.ok(clearance(d, b) >= 1.55)
  }
  assert.equal(d.x, -14)
  assert.equal(d.y, 96)
})

test('driving and reversing leave room for an animal to turn and lift its head', () => {
  for (const direction of [-1, 1]) {
    const { f, d, b } = paddock()
    const start = d.x
    Object.assign(b, { x: d.x + 4 * direction, y: d.y, heading: direction > 0 ? Math.PI : 0 })
    Object.assign(d, { speed: 7 * direction, ready: true, blend: 1 })
    Object.assign(f.pilot, { mode: 'driving', focus: 1, x: d.x, y: d.y, z: d.z })
    for (let i = 0; i < 150; i++) {
      step(f, { ...neutral(), walk: { x: 0, y: 0, throttle: direction } })
      assert.ok(clearance(d, b) >= 1.55)
      if (i === 15) assert.equal(b.alert, 1)
    }
    assert.ok((d.x - start) * direction > 2)
  }
})

test('a neighbour cannot push a cow through the pickup beside a fence', () => {
  const { f, d, b } = paddock()
  const { pen, cows } = f.wildlife.herds[0]
  Object.assign(d, { y: pen.north + 2.56 })
  Object.assign(b, { x: d.x, y: pen.north + 0.009, timer: 10 })
  cows.push({ ...b, x: b.x + 1.4, y: pen.north })
  for (let i = 0; i < 60; i++) {
    step(f, neutral())
    for (const cow of cows) {
      assert.ok(cow.y >= pen.north)
      assert.ok(clearance(d, cow) >= 1.55)
    }
  }
  assert.ok(cows[1].x - b.x > 2)
})

test('the muzzle reaches the grass ahead of the forelegs and stays within turning room', () => {
  const { f, b } = paddock()
  const models = cattleModels(Mesh)
  Object.assign(b, { x: 0, y: 0, heading: 0, seed: 0 })
  const v = framing(f, 0, 800, 500, false)
  let lowest = Infinity
  for (let i = 0; i < 120; i++) {
    f.time = i / 20
    b.alert = Math.max(0, (i - 99) / 20)
    b.grazing = 1 - b.alert
    const m = new Mesh()
    drawCattle(m, f, v, models)
    for (let j = 0; j < m.data.length; j += 5) {
      const x = m.data[j], y = m.data[j + 1], z = m.data[j + 2]
      assert.ok(Math.hypot(x, y) < 1.55)
      if (x > 0.8) lowest = Math.min(lowest, z)
    }
  }
  assert.ok(lowest >= 0 && lowest < 0.03, String(lowest))
})
