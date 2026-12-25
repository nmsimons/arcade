import assert from 'node:assert/strict'
import test from 'node:test'
import { bladeFinish } from '../src/games/chopperValley/finishes.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { idleCollectiveRaised, powerHint } from '../src/games/chopperValley/engine.ts'
import { helicopter, LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { airfield } from '../src/games/chopperValley/airfield.ts'

const run = (f, frames, power = false, input = {}) => {
  for (let i = 0; i < frames; i++) step(f, { ...neutral(), power, ...input })
}

test('a rotor trapped between two walls can settle on dry skids and shut down normally', () => {
  const f = initialFlight()
  f.ground = (_, y) => Math.abs(y) > 4 ? 6 : 0
  Object.assign(f, { yaw: 0, z: .05, grounded: false })
  run(f, 1)
  assert.equal(f.impact?.surface, 'metal')
  const strike = f.impact
  assert.equal(f.grounded, false)
  run(f, 120, false, { collectiveTarget: 0 })
  assert.ok(f.grounded && !f.softLanding)
  assert.equal(f.impact, strike)
  assert.equal(f.z, 0)
  run(f, 1, true)
  assert.equal(f.engine.stage, 'cooling')
  run(f, 480, true)
  assert.equal(f.engine.stage, 'off')
  assert.ok(f.grounded && !f.crash)
})

test('a cold start needs sustained ignition and a distinct governor tap in Blackwood and flight school', () => {
  for (const region of [undefined, airfield]) {
    const f = initialFlight(region, 0, true)
    const z = f.z
    const parked = f.phase
    run(f, 100, false, { collectiveTarget: 1, forward: 1 })
    assert.equal(f.phase, parked)
    assert.equal(f.lever, 0)
    run(f, 40, true)
    assert.ok(f.engine.turbine > 0 && !f.rpm)
    run(f, 60)
    assert.equal(f.engine.stage, 'off')
    assert.equal(f.engine.turbine, 0)
    run(f, 92, true)
    assert.equal(f.engine.stage, 'ignition')
    assert.ok(f.rpm > 0 && f.rpm < 0.2)
    run(f, 200, true)
    assert.equal(f.engine.stage, 'idle')
    assert.equal(f.rpm, 0.52)
    assert.equal(f.z, z)
    run(f, 5)
    run(f, 8, true)
    run(f, 45)
    assert.ok(f.engine.stage === 'spooling' && f.rpm > 0.6 && f.rpm < 1)
    run(f, 60)
    assert.equal(f.engine.stage, 'running')
    assert.equal(f.rpm, 1)
    run(f, 110, false, { collectiveTarget: 1 })
    assert.ok(!f.grounded && f.z > z)
    run(f, 40, true)
    assert.equal(f.engine.stage, 'running')
  }
})

test('idle collective slows the rotor without liftoff and blocks a governor tap until unloaded', () => {
  for (const region of [undefined, airfield]) {
    const f = initialFlight(region, 0, true)
    const z = f.z
    run(f, 90, true)
    run(f, 115)
    assert.equal(f.engine.stage, 'idle')
    assert.equal(idleCollectiveRaised(f), false)
    const pull = { collectiveTarget: 1 }
    run(f, 1, false, pull)
    assert.ok(idleCollectiveRaised(f))
    assert.match(powerHint(f, true), /Low rotor RPM/)
    assert.ok(f.rpm < 0.52 && f.rpm > 0.51)
    run(f, 120, false, { collectiveTarget: 0.5 })
    const partial = f.rpm
    assert.ok(partial < 0.52 && partial > 0.35)
    run(f, 150, false, pull)
    assert.equal(f.lever, 1)
    assert.ok(f.rpm < partial && f.rpm > 0.25 && f.rpm < 0.31)
    const phase = f.phase
    run(f, 6, true, pull)
    run(f, 54, false, pull)
    assert.ok(Math.abs(f.phase - phase - 35 * f.rpm) < 1e-6)
    assert.equal(f.engine.stage, 'idle')
    assert.equal(f.engine.turbine, 0.62)
    assert.ok(f.grounded && f.z === z && f.vz === 0 && !f.crash)
    run(f, 1, false, { collectiveTarget: 0 })
    assert.equal(idleCollectiveRaised(f), false)
    assert.ok(f.rpm < partial)
    run(f, 120)
    assert.equal(f.rpm, 0.52)
    assert.equal(f.engine.stage, 'idle')
    run(f, 6, true)
    run(f, 100)
    assert.equal(f.engine.stage, 'running')
    assert.equal(f.lever, 0)
  }
})

test('keyboard collective holds at idle, lowers with S and cannot prevent fuel cutoff', () => {
  const f = initialFlight(undefined, 0, true)
  run(f, 90, true)
  run(f, 115)
  run(f, 90, false, { lever: 1 })
  const raised = f.lever
  run(f, 60)
  assert.equal(f.lever, raised)
  assert.ok(idleCollectiveRaised(f))
  run(f, 100, false, { lever: -1 })
  assert.equal(f.lever, 0)
  assert.equal(idleCollectiveRaised(f), false)
  run(f, 120, false, { lever: 1 })
  run(f, 60, true)
  assert.equal(f.engine.stage, 'stopping')
  assert.equal(f.lever, 0)
  assert.equal(idleCollectiveRaised(f), false)
})

test('shutdown unloads the rotor before cutting fuel and coasts to a real stop', () => {
  const f = initialFlight()
  run(f, 4, true)
  assert.equal(f.engine.stage, 'running')
  run(f, 10, false, { collectiveTarget: 0 })
  run(f, 64, true)
  assert.ok(f.rpm > 0.52 && f.rpm < 1)
  run(f, 90)
  assert.equal(f.engine.stage, 'idle')
  run(f, 57, true)
  assert.equal(f.engine.stage, 'stopping')
  const angle = f.phase
  run(f, 65)
  assert.equal(f.engine.turbine, 0)
  assert.ok(f.rpm > 0 && f.phase > angle)
  run(f, 180)
  assert.equal(f.engine.stage, 'off')
  assert.equal(f.rpm, 0)
  const stopped = f.phase
  run(f, 120)
  assert.equal(f.phase, stopped)
  const mesh = new LiveMesh()
  helicopter(f, 0, undefined, mesh)
  assert.equal(mesh.shadowLength, mesh.solidLength)
  for (let i = mesh.aircraftStart + 4; i < mesh.solidLength; i += 5)
    assert.notEqual(Math.floor(mesh.buffer[i]), 7)
})

test('four solid parked blades droop at the tips and straighten by idle', () => {
  const f = initialFlight(undefined, 0, true)
  const mesh = new LiveMesh()
  const parked = f.phase
  assert.ok(Math.abs(Math.sin(2 * parked)) > 0.8)
  for (const rpm of [0, 0.52, 1]) {
    f.rpm = rpm
    const a = helicopter(f, 0, undefined, mesh)
    for (let blade = 0; blade < 4; blade++) {
      const angle = f.yaw + parked + blade * Math.PI / 2
      const c = Math.cos(angle), s = Math.sin(angle)
      const chord = [], tips = []
      for (let i = mesh.aircraftStart; i < mesh.solidLength; i += 5) {
        if (Math.floor(a[i + 4]) !== bladeFinish || a[i + 2] < 2.8) continue
        const radius = c * a[i] + s * a[i + 1]
        if (radius > 3 && radius < 4) chord.push(c * a[i + 1] - s * a[i])
        if (radius > 5.4) {
          tips.push(a[i + 2])
          assert.equal(a[i + 3], 0xfff0c9)
          if (!rpm) assert.ok(a[i + 4] > bladeFinish + .55)
        }
      }
      assert.ok(chord.length && tips.length)
      const width = Math.max(...chord) - Math.min(...chord)
      assert.ok(rpm ? width < 0.2 : width > 0.3)
      assert.ok(rpm ? Math.min(...tips) > 3.07 : Math.max(...tips) < 2.95)
    }
  }
})
