import assert from 'node:assert/strict'
import test from 'node:test'
import { drive } from '../src/games/chopperValley/driving.ts'
import { dt, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { createRumble } from '../src/games/chopperValley/rumble.ts'
import { openMill } from '../src/games/chopperValley/lumber.ts'
import { trackTyres } from '../src/games/chopperValley/tyreTracks.ts'

function feedback(f, level = 'Normal') {
  const pulses = [], resets = []
  const pad = {
    connected: true,
    vibrationActuator: {
      effects: ['dual-rumble'],
      async playEffect(effect, options) { pulses.push({ effect, ...options, time: f.time }) },
      async reset() { resets.push(f.time) },
    },
  }
  const rumble = createRumble()
  const update = () => rumble.update(f, pad, level)
  update()
  return { pulses, resets, update, pad, rumble }
}

test('the crane gives one light latch click and one heavier timber contact, with no aiming buzz', () => {
  const f = initialFlight(undefined, 0, true)
  f.pilot.mode = 'walking'
  const mill = f.practiceMill = openMill(1)
  mill.operating = true
  const { pulses, update } = feedback(f)
  for (const stage of ['empty', 'hook', 'miss', 'empty', 'hook', 'rig', 'rig', 'hoist', 'loaded', 'lower',
    'hoist', 'loaded', 'lower', 'strap', 'strap', 'raise', 'empty']) {
    f.time += .16
    mill.stage = stage
    update()
  }
  assert.equal(pulses.length, 2)
  assert.ok(pulses[0].weakMagnitude > pulses[0].strongMagnitude)
  assert.ok(pulses[1].strongMagnitude > pulses[0].strongMagnitude)
  assert.ok(pulses[1].duration > pulses[0].duration)
})

test('the turbine catching produces one pulse, with no continuous engine or hover vibration', () => {
  const f = initialFlight(undefined, 0, true)
  const { pulses, update } = feedback(f)
  let caught
  for (let i = 0; i < 340; i++) {
    step(f, { ...neutral(), power: i < 140 || i === 190 })
    if (f.engine.stage === 'ignition') caught ??= f.time
    update()
  }
  assert.equal(f.engine.stage, 'running')
  assert.equal(pulses[0].time, caught)
  Object.assign(f, { grounded: false, z: 40, autoHover: true })
  for (let i = 0; i < 3600; i++) {
    f.time += dt
    update()
  }
  assert.equal(pulses.length, 1)
  assert.equal(pulses[0].effect, 'dual-rumble')
})

test('a rough landing is stronger and longer than a soft one and a second skid contact stays quiet', () => {
  function land(z, down, lever, level) {
    const f = Object.assign(initialFlight(), { z, vz: -down, grounded: false, cushion: 0, lever })
    const { pulses, update } = feedback(f, level)
    const contacts = new Set()
    for (let i = 0; i < 145; i++) {
      step(f, neutral())
      if (f.touchdown) contacts.add(f.touchdown)
      update()
    }
    assert.equal(pulses.length, 1)
    assert.equal(pulses[0].time, [...contacts][0])
    return { ...pulses[0], contacts: contacts.size }
  }
  const soft = land(.045, .58, .49), hard = land(.2, 5, 0), low = land(.2, 5, 0, 'Low')
  assert.equal(soft.contacts, 1)
  assert.ok(hard.contacts > 1)
  assert.ok(soft.duration < hard.duration && hard.duration < 130)
  assert.ok(soft.strongMagnitude < low.strongMagnitude && low.strongMagnitude < hard.strongMagnitude)
  assert.ok(soft.weakMagnitude < hard.weakMagnitude)
})

function road() {
  const f = initialFlight(), d = f.truck
  f.pilot.mode = 'driving'
  Object.assign(d, { speed: 15, ready: true, paved: true })
  const device = feedback(f)
  const advance = n => {
    for (let i = 0; i < n; i++) {
      f.time += dt
      d.distance += d.speed * dt
      device.update()
    }
  }
  return { ...device, f, d, advance }
}

test('gravel varies with the wheels, cutting out on asphalt, grass, water and when stopped', () => {
  const { pulses, resets, d, advance } = road()
  advance(600)
  assert.equal(pulses.length, 0)
  d.paved = false
  advance(100)
  assert.ok(pulses.length > 5 && pulses.length < 22)
  assert.ok(new Set(pulses.map(p => p.weakMagnitude)).size > 4)
  assert.ok(Math.max(...pulses.map(p => p.weakMagnitude)) < .13)
  const count = pulses.length
  d.paved = true
  advance(120)
  assert.equal(resets.length, 1)
  for (const state of [{ grass: 1 }, { depth: .1 }, { speed: 0 }, { shotgun: true }, { ready: false }]) {
    Object.assign(d, { speed: 15, grass: 0, depth: 0, paved: false, shotgun: false, ready: true }, state)
    advance(60)
  }
  assert.equal(pulses.length, count)
})

test('a skid follows real rear slip, fades with the tyres and stops when grip returns', () => {
  const { f, d, pulses, advance } = road()
  d.speed = 21
  for (let i = 0; i < 240; i++) {
    const turn = d.turn, before = pulses.length
    drive(d, 'pickup', { steer: i >= 18 && i < 51 ? 1 : 0, throttle: .6, brake: 0 }, dt, d)
    trackTyres(d, f.time, (d.turn - turn) / dt)
    advance(1)
    if (pulses.length > before) assert.equal(pulses.at(-1).weakMagnitude, .31 * d.tracks.skid)
  }
  assert.ok(pulses.length > 3)
  assert.ok(pulses.at(-1).weakMagnitude < Math.max(...pulses.map(p => p.weakMagnitude)))
  assert.equal(d.tracks.skid, 0)
  assert.ok(f.time - pulses.at(-1).time > 1)
})

test('wheel jolts are short and collisions override the bump, slip and gravel', () => {
  const { f, d, pulses, advance } = road()
  d.axleWarp = .055
  advance(20)
  assert.equal(pulses.length, 1)
  Object.assign(d, { bumpTime: f.time, bump: 1, metal: true, paved: false, grade: .14 })
  d.tracks.skid = 1
  advance(6)
  assert.equal(pulses.length, 2)
  const [bump, hit] = pulses
  assert.ok(hit.duration > bump.duration && hit.strongMagnitude > bump.strongMagnitude)
  assert.ok(hit.strongMagnitude < 1 && hit.weakMagnitude < 1)
  advance(10)
  assert.ok(pulses.at(-1).strongMagnitude < hit.strongMagnitude)
})

test('a pause, disabling feedback, changing flights and a disconnected or unavailable pad never replay an impact', async () => {
  const { f, d, pad, pulses, resets, advance, update, rumble } = road()
  d.bumpTime = f.time
  advance(1)
  rumble.stop()
  update()
  rumble.update(f, pad, 'Off')
  d.bumpTime = f.time
  update()
  pad.connected = false
  update()
  pad.connected = true
  update()
  rumble.update(initialFlight(), pad, 'Low')
  update()
  assert.equal(pulses.length, 1)
  assert.ok(resets.length >= 3)
  let unsupportedCalls = 0
  for (const device of [undefined, {}, { effects: [], playEffect() { unsupportedCalls++ } },
    { playEffect() { throw Error('Disconnected') }, reset() { throw Error('Disconnected') } },
    { playEffect: () => Promise.reject(Error('Unavailable')), reset: () => Promise.reject(Error('Disabled')) }]) {
    pad.vibrationActuator = device
    update()
    d.bumpTime = ++f.time
    update()
    rumble.stop()
  }
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(pulses.length, 1)
  assert.equal(unsupportedCalls, 0)
})

test('the rumble test reports what the device accepted without assuming the motors moved', async () => {
  const rumble = createRumble()
  assert.match(await rumble.test(), /connect/i)
  const pad = { connected: true, vibrationActuator: { effects: ['trigger-rumble'] } }
  assert.match(await rumble.test(pad), /no rumble support/i)
  pad.vibrationActuator = { playEffect: async () => 'preempted' }
  assert.match(await rumble.test(pad), /interrupted/i)
  pad.vibrationActuator = { playEffect: async () => { throw Error('Driver error') } }
  assert.match(await rumble.test(pad), /couldn’t play/i)
  pad.vibrationActuator = { playEffect: async () => 'complete' }
  assert.match(await rumble.test(pad), /pulse sent/i)
})
