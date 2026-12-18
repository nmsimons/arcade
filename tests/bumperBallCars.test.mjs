import assert from 'node:assert/strict'
import test from 'node:test'
import { MODELS, PICKUP, RACER, ROADSTER } from '../src/games/bumperBall/cars.ts'
import { driveMatch, kickoff } from '../src/games/bumperBall/match.ts'
import { stepPhysics } from '../src/games/bumperBall/physics.ts'

const quiet = { bump() {}, wallBounce() {}, kick() {}, boost() {} }
const forward = { turn: 0, forward: 1, reverse: 0, boost: false }
const dt = 1 / 60

test('the stock handling is preserved and each car reaches its advertised speed under sustained throttle', () => {
  assert.equal(ROADSTER.drag, .97)
  assert.equal(ROADSTER.acceleration, 350)
  assert.equal(ROADSTER.cooldown, 3)
  assert.deepEqual(kickoff().vehicle2, kickoff(0, 'Classic', ROADSTER).vehicle2)
  for (const key of ['weight', 'acceleration', 'speed', 'cooldown']) {
    assert.equal(new Set(MODELS.map(model => model[key])).size, 3)
  }
  for (const model of MODELS) {
    const m = kickoff(0, 'Classic', model)
    const player = m.vehicle2
    player.pos = { x: 1500, y: 915 }
    driveMatch(m, forward, dt, quiet)
    assert.ok(Math.abs(player.vel.x + model.acceleration * dt * model.drag) < 1e-6)
    for (let i = 1; i < 300; i++) driveMatch(m, forward, dt, quiet)
    assert.ok(Math.abs(-player.vel.x - model.speed) < .1)
  }
})

test('chassis recharge starts after the burst on a diagonal restart', () => {
  for (const model of MODELS) {
    const m = kickoff(1, 'Keeper', model)
    const input = { ...forward, forward: 0, boost: true }
    driveMatch(m, input, dt, quiet)
    assert.equal(m.boost.cooldownRemaining, model.cooldown)
    driveMatch(m, { ...input, boost: false }, 1 - dt, quiet)
    assert.ok(Math.abs(m.boost.cooldownRemaining - (model.cooldown - .5)) < 1e-8)
    assert.equal(m.ai.boost.cooldown, ROADSTER.cooldown)
  }
})

test('the heavier car gives up less ground to another car and kicks harder with less recoil', () => {
  const sample = (model, ball) => {
    const m = kickoff(0, 'Classic', model)
    const target = ball ? m.ball : m.vehicle1
    m.vehicle2.pos = { x: 400, y: 810 }
    m.vehicle2.vel.x = -100 / model.drag
    target.pos = { x: ball ? 355 : 370, y: 810 }
    stepPhysics(m, dt)
    return { imparted: -target.vel.x, retained: -m.vehicle2.vel.x }
  }
  for (const ball of [true, false]) {
    const [light, stock, heavy] = [RACER, ROADSTER, PICKUP].map(model => sample(model, ball))
    for (const key of ['imparted', 'retained']) assert.ok(light[key] < stock[key] && stock[key] < heavy[key])
  }
})
