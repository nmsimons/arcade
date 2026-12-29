import assert from 'node:assert/strict'
import test from 'node:test'
import { FlightClock } from '../src/games/chopperValley/graphics.ts'
import { shadowMaps } from '../src/games/chopperValley/shadowMaps.ts'

test('controller simulation keeps 60 steps per second across refresh rates and graphics profiles', () => {
  for (const handheld of [true, false]) for (const hz of [40, 60, 80, 90, 120, 144, 165, 240]) {
    const clock = new FlightClock(1 / 60)
    const frames = []
    let steps = 0
    for (let i = 0; i <= hz * 6; i++) {
      const now = i * 1000 / hz + Math.sin(i) * .08
      clock.advance(now, handheld)
      steps += clock.steps
      if (hz >= 60) assert.ok(clock.steps <= 1, 'a draw cap must not batch simulation steps')
      if (i > hz && clock.draw) frames.push(i)
    }
    const rate = handheld && (hz === 80 || hz === 120) ? 40 : Math.min(60, hz)
    assert.equal(frames.length, 5 * rate)
    for (let i = 1; i < frames.length; i++) {
      const gap = frames[i] - frames[i - 1]
      assert.ok(gap === Math.floor(hz / rate) || gap === Math.ceil(hz / rate))
    }
    assert.equal(steps, 360)
    clock.reset()
    clock.advance(10000, handheld)
    assert.ok(clock.draw)
    assert.equal(clock.steps, 0)
    clock.advance(15000, handheld)
    assert.equal(clock.steps, 6)
  }
})

test('a 120 Hz handheld moving to a 60 Hz display releases the cap', () => {
  const clock = new FlightClock(1 / 60)
  for (let i = 0; i <= 120; i++) clock.advance(i * 1000 / 120, true)
  assert.equal(clock.targetHz, 40)
  for (let i = 1; i <= 60; i++) {
    clock.advance(1000 + i * 1000 / 60, true)
    if (i > 3) assert.ok(clock.draw)
  }
  assert.equal(clock.targetHz, 60)
})

test('a missed refresh on an 80 Hz panel does not break a stable 40 fps cap', () => {
  const clock = new FlightClock(1 / 60)
  for (let i = 0; i <= 80; i++) clock.advance(i * 12.5, true)
  assert.equal(clock.targetHz, 40)
  const draws = []
  for (let i = 82; i <= 160; i++) {
    clock.advance(i * 12.5, true)
    assert.equal(clock.targetHz, 40)
    if (clock.draw) draws.push(i)
  }
  assert.equal(draws.length, 40)
  for (let i = 1; i < draws.length; i++) assert.equal(draws[i] - draws[i - 1], 2)
  for (let i = 1; i <= 90; i++) clock.advance(2000 + i * 1000 / 90, true)
  assert.equal(clock.targetHz, 60)
})

test('a small initial atlas can restore high settings without a restart or leaking textures', () => {
  const live = new Set()
  const maps = shadowMaps(8192, size => {
    const map = { size, dispose() { assert.ok(live.delete(map)) } }
    live.add(map)
    return map
  }, undefined, false)
  assert.equal(maps.landscape.size, 2048)
  maps.prepare(true, false, false)
  assert.equal(maps.near.size, 1024)
  maps.prepare(false, true, false)
  assert.equal(live.size, 1)
  maps.prepare(true, false, true)
  assert.equal(maps.landscape.size, 4096)
  assert.equal(maps.near.size, 2048)
  maps.dispose()
  assert.equal(live.size, 0)
})
