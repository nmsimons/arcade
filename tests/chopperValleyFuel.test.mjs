import assert from 'node:assert/strict'
import test from 'node:test'
import { clearance, initialFlight, neutral, step, hoverBlocker } from '../src/games/chopperValley/flight.ts'
import { tankLitres, reserveLitres, criticalLitres, fuelHint } from '../src/games/chopperValley/engine.ts'
import {
  filler, hoseAction, interlock, pump, reach, fromPump, fuelTank, reelOutlet, stowedLoop, nozzle,
} from '../src/games/chopperValley/hose.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { airfield } from '../src/games/chopperValley/airfield.ts'

function run(f, frames, controls = {}, wind = 0, passengers = 0) {
  for (let i = 0; i < frames; i++) step(f, { ...neutral(), ...controls }, wind, passengers)
}
function hover() {
  return Object.assign(initialFlight(), { grounded: false, autoHover: true, z: 60, lever: 0.54, cushion: 0 })
}

test('fuel follows turbine state and collective, even in auto-hover with the pilot outside', () => {
  const idle = initialFlight(undefined, 0, true)
  run(idle, 36, { power: true })
  assert.equal(idle.engine.fuel, tankLitres)
  run(idle, 180, { power: true })
  assert.equal(idle.engine.stage, 'idle')
  const before = idle.engine.fuel
  run(idle, 60)
  const burn = before - idle.engine.fuel
  const held = hover()
  run(held, 1)
  run(held, 1, { vehicle: true })
  run(held, 58)
  const full = initialFlight()
  full.lever = 1
  run(full, 60, { collectiveTarget: 1 })
  assert.ok(burn > 0 && burn < tankLitres - held.engine.fuel)
  assert.ok(held.engine.fuel > full.engine.fuel && held.engine.fuel < tankLitres)
  assert.ok(Math.abs(tankLitres - full.engine.fuel - 16 / 60) < 1e-8)
  assert.ok(held.autoHover && !held.unattended)
  assert.notEqual(held.pilot.mode, 'seated')
})

test('reserve and critical alerts precede loss of power and an empty tank blocks restart', () => {
  const f = hover()
  for (const [threshold, message] of [[reserveLitres, /Low fuel/], [criticalLitres, /Fuel critical/]]) {
    f.engine.fuel = threshold + 0.001
    run(f, 1)
    assert.match(fuelHint(f, false, false), message)
    run(f, 310)
    assert.equal(fuelHint(f, false, false), '')
  }
  f.engine.fuel = 0.001
  run(f, 1)
  assert.equal(f.engine.fuel, 0)
  assert.equal(f.engine.stage, 'flameout')
  assert.ok(!f.autoHover && !f.hoverAnchor && hoverBlocker(f))
  run(f, 50, { power: true, refuel: true, toggleHover: true, collectiveTarget: 0, right: 1 })
  assert.ok(!f.autoHover && f.vz < 0 && f.vx > 0 && !f.engine.fuel)
  const pad = initialFlight()
  pad.engine.fuel = 0.00001
  run(pad, 390)
  run(pad, 180, { power: true })
  assert.equal(pad.engine.stage, 'off')
  assert.equal(pad.rpm, 0)
})

function standAt(f, mark) {
  Object.assign(f.pilot, mark, { z: 0, mode: 'walking', focus: 1 })
  stand(f.pilot)
}

function useHose(f, frames = 115) {
  run(f, 1, { interact: true })
  run(f, frames - 1)
}

test('both pumps allow partial fills, click off at capacity and require returning the nozzle', () => {
  for (const region of [undefined, airfield]) {
    const f = initialFlight(region, 0, true)
    f.engine.fuel = 0
    run(f, 120, { refuel: true, power: true })
    assert.equal(f.engine.stage, 'off')
    assert.equal(f.engine.fuel, 0)
    standAt(f, pump)
    assert.equal(hoseAction(f), 'take')
    useHose(f)
    assert.equal(f.hose.place, 'hands')
    standAt(f, filler(f))
    assert.equal(hoseAction(f), 'connect')
    useHose(f)
    assert.equal(f.hose.place, 'connected')
    assert.ok(f.engine.refuelling && f.engine.fuel > 0 && f.engine.fuel < tankLitres)
    const partial = f.engine.fuel
    useHose(f)
    assert.equal(f.hose.place, 'hands')
    assert.equal(f.engine.fuel, partial)
    run(f, 1, { vehicle: true })
    assert.equal(f.pilot.mode, 'walking')
    useHose(f, 800)
    assert.equal(f.engine.fuel, tankLitres)
    assert.ok(!f.engine.refuelling)
    assert.equal(hoseAction(f), 'disconnect')
    useHose(f)
    standAt(f, pump)
    useHose(f)
    assert.equal(f.hose.place, 'pump')
    assert.equal(f.hose.line.length, 0)
  }
})

test('the safety interlock rejects idle and the last coasting turn, and rechecks while pumping', () => {
  const f = initialFlight(undefined, 0, true)
  standAt(f, filler(f))
  f.hose.place = 'hands'
  f.engine.fuel = 100
  f.engine.stage = 'idle'
  f.rpm = 0.52
  assert.match(interlock(f), /Shut down/)
  useHose(f)
  assert.equal(f.hose.place, 'hands')
  assert.ok(f.engine.fuel < 100)
  const before = f.engine.fuel
  f.engine.stage = 'stopping'
  f.rpm = 0.0001
  assert.match(interlock(f), /rotors/)
  useHose(f)
  assert.equal(f.rpm, 0)
  assert.equal(f.hose.place, 'hands')
  assert.equal(f.engine.fuel, before)
  useHose(f)
  assert.ok(f.engine.refuelling)
  const part = f.engine.fuel
  f.rpm = 0.003
  run(f, 1)
  assert.equal(f.engine.fuel, part)
  assert.ok(!f.engine.refuelling)
  f.engine.stage = 'starting'
  run(f, 1, { power: true })
  assert.equal(f.engine.fuel, part)
  assert.ok(!f.engine.refuelling)
})

test('the stowed hose runs from the reel guide to the swivel under the nozzle', () => {
  const tip = nozzle(initialFlight(undefined, 0, true))
  assert.deepEqual(stowedLoop[0], [fuelTank.x + reelOutlet[0], fuelTank.y + reelOutlet[1], reelOutlet[2]])
  const [x, y, z] = stowedLoop.at(-1)
  assert.ok(Math.hypot(x - tip.x + 0.11 * Math.cos(tip.yaw), y - tip.y + 0.11 * Math.sin(tip.yaw), z - tip.z + 0.12) < 1e-6)
})

test('the hose pays out to its limit, follows the hand and stays on the apron', () => {
  const f = initialFlight(airfield, 0, true)
  standAt(f, pump)
  f.kit.place = 'hands'
  assert.equal(hoseAction(f), undefined)
  f.kit.place = 'ground'
  useHose(f)
  run(f, 600, { walk: { x: 1, y: 0, jump: true } })
  assert.equal(f.pilot.travel.mode, 'ground')
  const distance = fromPump(f.pilot.x, f.pilot.y)
  assert.ok(distance > reach - 0.1 && distance <= reach)
  const line = f.hose.line.map(({ point }) => point)
  assert.ok(line.every(([x, y, z]) => Number.isFinite(x + y + z) && z >= 0))
  assert.deepEqual(line[0], stowedLoop[0])
  assert.ok(line.at(-1)[2] > 0.7 && line[12][2] < 0.2)
  run(f, 80, { walk: { x: -1, y: 0 } })
  assert.ok(fromPump(f.pilot.x, f.pilot.y) < reach - 1)
  const remote = initialFlight(airfield, 4, true)
  standAt(remote, filler(remote))
  assert.equal(hoseAction(remote), undefined)
  assert.match(interlock(remote), /reach/)
})

test('an uninterrupted two-second hold cuts fuel, preserves the tank and disables auto-hover', () => {
  const f = hover()
  run(f, 119, { power: true })
  assert.match(fuelHint(f, true, false), /Release to cancel/)
  assert.equal(f.engine.stage, 'running')
  run(f, 1)
  assert.equal(f.engine.cutoffTime, 0)
  run(f, 119, { power: true })
  assert.ok(f.autoHover)
  run(f, 1, { power: true })
  assert.equal(f.engine.stage, 'flameout')
  assert.equal(f.engine.cutoffTime, 0)
  assert.ok(!f.autoHover && hoverBlocker(f))
  const fuel = f.engine.fuel
  run(f, 180, { collectiveTarget: 0 })
  assert.ok(f.rpm >= 0.99 && f.vz < -7)
  assert.equal(f.engine.fuel, fuel)
  assert.equal(f.engine.turbine, 0)
})

test('a practice flare trades rotor speed for a survivable landing in both control schemes', () => {
  for (const controller of [true, false]) for (const passengers of [0, 3]) {
    const f = hover()
    run(f, 120, { power: true }, 0, passengers)
    const fuel = f.engine.fuel
    for (let tick = 0; tick < 1200 && !f.grounded && !f.crash; tick++) {
      const flare = f.z < (controller ? 6 : 14)
      if (flare) assert.match(fuelHint(f, controller, false), /Flare/)
      run(f, 1, controller ? { collectiveTarget: Number(flare) } : { lever: flare ? 1 : -1 }, 0, passengers)
    }
    assert.ok(f.grounded && !f.crash && f.rpm < 0.95)
    run(f, 360)
    assert.equal(f.engine.fuel, fuel)
    assert.equal(f.engine.stage, 'off')
    run(f, 100, { power: true })
    assert.equal(f.engine.stage, 'ignition')
  }
  const missed = hover()
  run(missed, 120, { power: true })
  run(missed, 600, { collectiveTarget: 0 })
  assert.equal(missed.crash?.reason, 'Hard landing')
})

test('an engine-out flare settles on the pad and repeated hillside strikes end the flight', () => {
  for (const [x, y] of [[0, 0], [309, 385], [-403, -468], [-164, -70], [400, -250], [200, 300]]) {
    for (const lowerAfterStrike of [false, true]) {
      const f = initialFlight()
      Object.assign(f, { x, y, z: f.ground(x, y) + 35, grounded: false, lever: .54 })
      run(f, 125, { power: true })
      assert.equal(f.engine.stage, 'flameout')
      for (let i = 0; i < 900 && !f.grounded && !f.crash; i++) {
        const flare = clearance(f) < 9 && !(lowerAfterStrike && f.impact)
        run(f, 1, { collectiveTarget: Number(flare) })
      }
      assert.ok(f.grounded || f.crash, 'still bouncing at ' + [x, y])
      if (!x) assert.ok(f.grounded && !f.crash)
      run(f, 360)
      if (f.crash) assert.equal(f.stopped, f.crash.reason)
      else assert.equal(f.engine.stage, 'off')
    }
  }
})

test('an unattended chopper can yaw, lift and roll over, with an earlier departure in wind', () => {
  const departures = []
  for (const wind of [0, 4]) {
    const f = initialFlight()
    const yaw = f.yaw
    run(f, 1, { vehicle: true }, wind, 3)
    while (f.grounded && f.time < 15) run(f, 1, {}, wind, 3)
    departures.push(f.time)
    assert.ok(f.unattended && !f.grounded && Math.abs(f.yaw - yaw) > 0.05)
    run(f, 420, {}, wind, 3)
    assert.ok(Math.hypot(f.x, f.y) > 1)
    if (!wind) assert.equal(f.crash?.reason, 'Skid rollover')
    assert.equal(f.pilot.mode, 'walking')
    assert.equal(f.stopped, '')
  }
  assert.ok(departures[1] < departures[0])
})

test('returning promptly or selecting idle prevents the unattended departure', () => {
  for (const idle of [true, false]) {
    const f = initialFlight()
    f.lever = 0
    if (idle) {
      run(f, 1, { power: true })
      run(f, 150)
      assert.equal(f.engine.stage, 'idle')
    }
    run(f, 1, { vehicle: true })
    run(f, 300)
    if (!idle) {
      assert.ok(f.unattended > 4)
      run(f, 1, { vehicle: true })
    }
    run(f, 1000, {}, 4)
    assert.equal(f.pilot.mode, idle ? 'walking' : 'seated')
    assert.ok(!f.unattended && f.grounded && !f.crash && !f.lever)
    assert.deepEqual([f.x, f.y, f.z], [0, 0, 0])
  }
})
