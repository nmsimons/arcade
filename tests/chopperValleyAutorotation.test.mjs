import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { createInput } from '../src/games/chopperValley/input.ts'

const airborne = () => ({ ...initialFlight(), yaw: 0, z: 60, grounded: false, cushion: 0, lever: 0 })

test('releasing collective preserves cyclic in every direction while the aircraft descends', () => {
  for (const load of [0, 3]) {
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const f = airborne()
      const sample = createInput()
      const pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => ({ value: 0 })) }
      const keys = new Set()
      const tick = () => step(f, sample(keys, f.lever, pad), 0, load)
      pad.buttons[7].value = 0.5
      f.lever = 0.54
      tick()
      pad.buttons[7].value = 0
      pad.axes[0] = y
      pad.axes[1] = -x
      tick()
      assert.equal(f.lever, 0)
      assert.ok(f.vx * x + f.vy * y > 0)
      for (let i = 1; i < 60; i++) tick()
      assert.ok(f.vx * x + f.vy * y > 1.2 && f.vz < -5)
      assert.ok(f.rpm > 0.9 && f.lever === 0)
      pad.axes.fill(0)
      pad.buttons[7].value = 1
      for (let i = 0; i < 180; i++) tick()
      assert.ok(f.vz > 0 && !f.crash)
    }
  }
})

test('cyclic can brake and bank at zero collective without moving a parked aircraft', () => {
  const coast = { ...airborne(), vx: 12 }
  const brake = { ...airborne(), vx: 12 }
  const bank = { ...airborne(), vx: 12 }
  const parked = { ...initialFlight(), lever: 0 }
  for (let i = 0; i < 60; i++) {
    step(coast, neutral())
    step(brake, { ...neutral(), forward: -1 })
    step(bank, { ...neutral(), right: 1 })
    step(parked, { ...neutral(), right: 1 })
  }
  assert.ok(brake.vx < coast.vx - 1)
  assert.ok(bank.vy > 1 && bank.yaw > 0.08)
  assert.equal(bank.vz, coast.vz)
  assert.ok(parked.grounded && parked.x === 0 && parked.y === 0)
})
