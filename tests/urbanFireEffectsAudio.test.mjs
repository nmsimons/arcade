import test from 'node:test'
import assert from 'node:assert/strict'
import { durations, effectRate, motorSettings, renderEffect } from '../src/games/urbanFire/effectsAudio.ts'

test('the sound bank is repeatable, bounded and independent of game randomness', () => {
  const original = Math.random
  Math.random = () => {
    throw new Error('Audio changed the gameplay random stream')
  }
  try {
    for (const [name, seconds] of Object.entries(durations)) {
      const clip = renderEffect(name)
      assert.equal(clip.length, Math.round(seconds * effectRate))
      assert.deepEqual(clip, renderEffect(name))
      assert.ok(clip.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.901))
      assert.ok(clip.reduce((sum, v) => sum + v * v, 0) / clip.length > 0.004, name)
      if (!['engine', 'rotor', 'gravel', 'workshop'].includes(name)) {
        assert.equal(Math.abs(clip[0]), 0)
        assert.equal(Math.abs(clip.at(-1)), 0)
      }
    }
  } finally {
    Math.random = original
  }
})

test('throttle loads the motor and shifts have hysteresis in both directions', () => {
  const idle = motorSettings(0, 0, false)
  const loaded = motorSettings(0, 1, false)
  assert.ok(loaded.rate > idle.rate && loaded.volume > idle.volume)
  const low = motorSettings(81, 1, false)
  const high = motorSettings(84, 1, low.high)
  assert.ok(!low.high && high.high && high.rate < low.rate)
  assert.ok(motorSettings(72, 1, high.high).high)
  assert.ok(!motorSettings(65, 1, high.high).high)
  assert.deepEqual(low, motorSettings(-81, 1, false))
})
