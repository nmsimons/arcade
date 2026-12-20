import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'

function pitch(lever, forward, speed, n) {
  const f = { ...initialFlight(), yaw: 0, z: 66, cushion: 0, grounded: false, lever, vx: speed }
  for (let i = 0; i < 120; i++) step(f, { ...neutral(), forward }, 0, n)
  return f
}

test('pushing forward dives at partial collective and levelling the disc pulls out smoothly', () => {
  for (const passengers of [0, 3]) {
    for (const speed of [0, 14, 31]) {
      let last = -Infinity
      for (const lever of [0.4, 0.54, 0.7, 0.8, 0.9, 0.95]) {
        const f = pitch(lever, 1, speed, passengers)
        assert.ok(f.vz < -0.16 && f.vz > last)
        assert.ok(f.vx > pitch(lever, 0, speed, passengers).vx)
        last = f.vz
      }
    }
    const f = pitch(0.7, 0.75, 14, passengers)
    assert.ok(f.vz < -1.5)
    const v = f.vz
    for (let i = 0; i < 135; i++) {
      const prev = f.vz
      step(f, { ...neutral(), collectiveTarget: 1 }, 0, passengers)
      assert.ok(Math.abs(f.vz - prev) < 0.21)
      if (!i) assert.ok(f.vz < v + 0.1)
    }
    assert.ok(f.vz > 1)
  }
})
