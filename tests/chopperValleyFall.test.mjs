import { airport } from '../src/games/chopperValley/airport.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { walkingHeight } from '../src/games/chopperValley/valley.ts'
import { support } from '../src/games/chopperValley/traversal.ts'
import { footCamera, framing, groundFollow, orbitPilot } from '../src/games/chopperValley/view.ts'
import { falling } from '../src/games/chopperValley/fall.ts'

function onRoof(x, y, yaw, training = false) {
  const f = initialFlight(training ? airport : undefined)
  const p = f.pilot
  p.parking = f.parking
  Object.assign(p, { x, y, yaw, z: support(x, y,f.parking), mode: 'walking', focus: 1 })
  stand(p)
  return { f, p, t: p.travel }
}

test('a step off the climbing wall keeps both axes of the last stride until the ground takes the load', () => {
  for (const [yaw, pace] of [
    [0, 1],
    [-0.33, 1],
    [0.33, 0.6],
  ]) {
    const { f, p, t } = onRoof(16, 23.6, yaw, true)
    let left
    for (let i = 0; i < 190; i++) {
      const x = p.x,
        y = p.y,
        vz = t.vz
      const walk = left ? { x: 0, y: 0 } : { x: Math.cos(yaw) * pace, y: Math.sin(yaw) * pace }
      step(f, { ...neutral(), walk })
      if (!left && t.mode === 'air') {
        assert.ok(Math.abs(60 * (p.x - x) - p.vx) < 1e-6)
        assert.ok(Math.abs(60 * (p.y - y) - p.vy) < 1e-6)
        left = { x: p.x, y: p.y, z: p.z, speed: p.speed, frame: i }
      } else if (left) {
        const seconds = (i - left.frame) / 60
        const travelled = Math.hypot(p.x - left.x, p.y - left.y)
        assert.ok(travelled > left.speed * seconds * 0.95 && travelled <= left.speed * seconds + 1e-6)
        if (t.mode === 'ground') {
          const surface = walkingHeight(p.x, p.y, 0, f.parking)
          assert.ok(Math.abs(seconds - Math.sqrt((2 * (left.z - surface)) / 9.81)) < 0.022)
          assert.ok(-vz > 12 && p.z === surface && t.impact > 0.2)
          break
        }
        assert.ok(t.vz < vz && (vz - t.vz) * 60 < 9.82)
        assert.ok(Math.abs(p.z - left.z + 4.905 * seconds ** 2) < 0.16)
      }
    }
    assert.ok(left && t.mode === 'ground')
  }
})

test('a long drop accelerates past 14 m/s and approaches a terminal speed without hitting a hard limit', () => {
  for (const rate of [30, 60, 120]) {
    const p = initialFlight().pilot
    let z = 0,
      last = 0
    for (let i = 1; i <= 20 * rate; i++) {
      z += falling(p, 1 / rate)
      assert.ok(p.travel.vz < last)
      last = p.travel.vz
      if (i === rate) assert.ok(Math.abs(z + 4.905) < 0.04)
      if (i === 2 * rate) assert.ok(last < -18)
    }
    assert.ok(last < -54 && last > -55)
  }
})

test('Follow holds its bearing through the rim pivot and tracks the released pilot down', () => {
  const { f, p, t } = onRoof(-9.6, -72, 0)
  const camera = footCamera(-Math.PI / 2),
    follow = groundFollow()
  const standing = framing(f, 0, 1140, 680, false, false, camera.rotation).centerZ - p.z
  let dropped = false
  for (let i = 0; i < 182; i++) {
    const walk = { x: 0, y: 0, orbit: 0, tilt: 0, drop: i === 0 || i === 88 }
    step(f, { ...neutral(), walk })
    const before = camera.rotation
    orbitPilot(camera, f, walk, true, 1 / 60)
    assert.ok(Math.abs(camera.rotation - before) < 0.032)
    const v = framing(f, 0, 1140, 680, false, false, camera.rotation, camera.tilt, 0, follow)
    if (t.mode === 'air') {
      dropped = true
      assert.equal(v.rotation, -Math.PI / 2)
      assert.ok(v.project(p.x, p.y, p.z).y < 590)
    }
    if (dropped && t.mode === 'ground' && t.landing === 1) assert.ok(v.centerZ > p.z + standing + .7)
  }
  assert.ok(
    dropped &&
      t.mode === 'ground' &&
      Math.abs(
        p.z + standing - framing(f, 0, 1140, 680, false, false, camera.rotation, camera.tilt, 0, follow).centerZ,
      ) < 0.01,
  )
})
