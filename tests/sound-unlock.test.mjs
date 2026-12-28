import test from 'node:test'
import assert from 'node:assert/strict'
import { SoundUnlock } from '../src/games/soundUnlock.ts'

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const playback = new SoundUnlock()
  const ctx = new EventTarget()
  let attempts = 0, shown = false
  ctx.state = 'suspended'
  ctx.resume = () => { attempts++; return Promise.reject(new Error('Gesture required')) }
  const state = next => { ctx.state = next; ctx.dispatchEvent(new Event('statechange')) }
  const observe = () => playback.watch(value => { shown = value })
  return { ctx, playback, observe, state, shown: () => shown, attempts: () => attempts }
}

test('a slow device start never flashes the prompt and a later interruption can recover', t => {
  const { ctx, playback, observe, state, shown, attempts } = setup(t)
  const stop = observe()
  playback.resume(ctx)
  t.mock.timers.tick(300)
  assert.equal(shown(), false)
  state('running')
  t.mock.timers.tick(500)
  assert.equal(shown(), false)
  state('interrupted')
  t.mock.timers.tick(350)
  assert.equal(shown(), true)
  playback.retry()
  assert.equal(attempts(), 2)
  state('running')
  assert.equal(shown(), false)
  stop()
})

test('a held controller does not flood a blocked context, but each retry can start it', async t => {
  const { ctx, playback, observe, shown, attempts } = setup(t)
  playback.resume(ctx)
  const stop = observe()
  for (let i = 0; i < 50; i++) {
    await Promise.resolve()
    playback.resume(ctx)
    t.mock.timers.tick(10)
  }
  assert.equal(attempts(), 1)
  assert.equal(shown(), true)
  playback.retry()
  assert.equal(attempts(), 2)
  assert.equal(shown(), true)
  stop()
})

test('leaving play cancels the timer and a closed or replaced context cannot raise a prompt', t => {
  const { ctx, playback, observe, state, shown } = setup(t)
  const stop = observe()
  playback.resume(ctx)
  stop()
  t.mock.timers.tick(500)
  assert.equal(shown(), false)
  const again = observe()
  t.mock.timers.tick(350)
  assert.equal(shown(), true)
  state('closed')
  assert.equal(shown(), false)
  const next = Object.assign(new EventTarget(), { state: 'running' })
  playback.resume(next)
  state('suspended')
  t.mock.timers.tick(500)
  assert.equal(shown(), false)
  playback.reset()
  again()
})
