import assert from 'node:assert/strict'
import test from 'node:test'
import { airport } from '../src/games/chopperValley/airport.ts'
import {
  fieldLimit,
  hangars,
  loadingBay,
  rooftop,
  runway,
  serviceTracks,
  trackHalf,
  trainingPads,
} from '../src/games/chopperValley/airfield.ts'
import { trainer, utilityShip } from '../src/games/chopperValley/aircraft.ts'
import { rotorLoop } from '../src/games/chopperValley/audio.ts'
import { rearReach } from '../src/games/chopperValley/boarding.ts'
import { dt, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { fuselage } from '../src/games/chopperValley/geometry.ts'
import { filler, hoseAction, pump } from '../src/games/chopperValley/hose.ts'
import { collectivePosition, createInput, onFoot } from '../src/games/chopperValley/input.ts'
import { nearDoor } from '../src/games/chopperValley/pilot.ts'
import { cabLadder, control, deckLadder } from '../src/games/chopperValley/schoolBuildings.ts'
import {
  drills,
  lessons,
  logbook,
  qualified,
  schoolSession,
  stations,
} from '../src/games/chopperValley/training.ts'
import { behind, flightLook, footCamera, framing, orbitPilot } from '../src/games/chopperValley/view.ts'

function store() {
  const values = new Map()
  return { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value), values }
}

function wait(s, n, input = {}) {
  for (let i = 0; i < n; i++) s.tick({ ...neutral(), ...input }, 0)
}

test('the airport gives the Finch two front doors, clear starting pads and its own fleet', () => {
  const f = schoolSession(airport, 0, store()).flight
  assert.equal(f.aircraft, trainer)
  assert.equal(initialFlight().aircraft, utilityShip)
  assert.equal(trainer.blades, 2)
  assert.ok(
    trainer.rotor < utilityShip.rotor && trainer.tail > utilityShip.tail && trainer.nose < utilityShip.nose,
  )
  const cabin = fuselage(trainer)
  assert.deepEqual(
    cabin.leaves.map((l) => [l.face, l.motion]),
    [
      ['right', 'hinge'],
      ['left', 'hinge'],
    ],
  )
  assert.equal(fuselage().leaves.length, 4)
  for (const m of [cabin.body, cabin.distant, cabin.interior, cabin.glass, cabin.shut]) {
    assert.ok(m.data.length && m.data.length % 15 === 0 && m.data.every(Number.isFinite))
  }
  Object.assign(f.pilot, { x: -1.68, y: 0.95 })
  assert.equal(rearReach(f, false), 0)
  assert.equal(rearReach(f, true), 0)
  assert.equal(f.day, undefined)
  assert.equal(f.traffic.length, 0)
  assert.equal(f.staff.length, 0)
  for (const site of trainingPads) {
    assert.equal(airport.ground(site.x, site.y), site.z)
    for (let i = 0; i < 24; i++) {
      const x = site.x + trainer.rotor * Math.cos((Math.PI * i) / 12),
        y = site.y + trainer.rotor * Math.sin((Math.PI * i) / 12)
      assert.ok(Math.max(airport.ground(x, y), airport.obstruction(x, y, 0.15)) <= site.z, site.name)
    }
  }
  for (const h of hangars) assert.ok(airport.ground(h.x, h.y) > 5)
})

test('the service track joins both aprons and leaves the runway and its lights clear', () => {
  const [loop, ...spurs] = serviceTracks
  assert.deepEqual(loop[0], loop.at(-1))
  for (const spur of spurs) {
    const { x, y } = spur.at(-1)
    assert.equal(airport.footing(x, y - 5, 0), 'gravel')
    assert.equal(airport.footing(x, y + 5, 0), 'gravel')
  }
  for (const path of serviceTracks) {
    for (const { x, y } of path) {
      assert.ok(Math.max(Math.abs(x), Math.abs(y)) + trackHalf < fieldLimit)
      assert.ok(
        Math.abs(x - runway.x) > runway.halfWidth + trackHalf + 1 || Math.abs(y) > runway.end + trackHalf,
      )
      assert.equal(airport.footing(x, y, 0), 'gravel')
      assert.equal(airport.ground(x, y), 0)
    }
  }
  assert.equal(airport.footing(loadingBay.x + 1, rooftop.y, 0), 'tread')
  assert.equal(airport.footing(runway.x, 0, 0), 'tread')
  assert.equal(airport.footing(runway.x, runway.end + 5, 0), 'grass')
})

test('the trainer can touch down at the edge of all five landing circles from every heading', () => {
  for (const [i, site] of trainingPads.entries()) {
    const approach = initialFlight(airport, i)
    for (let j = 0; j < 16; j++)
      for (let k = 0; k < 16; k++) {
        const f = {
          ...approach,
          x: site.x + 5.45 * Math.cos((j * Math.PI) / 8),
          y: site.y + 5.45 * Math.sin((j * Math.PI) / 8),
          z: site.z + 0.005,
          vz: -0.45,
          lever: 0.54,
          grounded: false,
          yaw: (k * Math.PI) / 8,
        }
        step(f, neutral())
        assert.ok(f.grounded && !f.crash, site.name + ' heading ' + k + ' edge ' + j)
      }
  }
})

test('the two-blade beat has a distinct loop and clears the audio headroom at either sample rate', () => {
  for (const rate of [44100, 48000]) {
    const finch = rotorLoop(rate, trainer.blades),
      working = rotorLoop(rate)
    assert.equal(finch.length, working.length)
    assert.ok(finch.some((x, i) => Math.abs(x - working[i]) > 0.25))
    assert.ok(finch.every((x) => Math.abs(x) < 1))
    assert.ok(Math.abs(finch.at(-1) - finch[0]) < 0.14)
  }
})

test('the side view at cold start returns to the flight camera before the rotor reaches idle', () => {
  const s = schoolSession(airport, 0, store())
  const close = flightLook(true)
  const view = (camera) => framing(s.flight, 0, 920, 492, false, false, 0, 0, 0, undefined, camera.view)
  const parked = view(close)
  const normal = view(flightLook())
  for (let i = 0; i < 240; i++) close.step(undefined, dt, { parked: true })
  assert.equal(parked.rotation, view(close).rotation)
  assert.ok(parked.zoom > 2 * normal.zoom && parked.sin < normal.sin)
  let angle = parked.rotation
  for (let i = 0; i < 180; i++) {
    s.tick({ ...neutral(), power: i < 90 }, 0)
    close.step(undefined, dt, { parked: s.flight.engine.stage === 'off' })
    const current = view(close)
    assert.ok(angle - current.rotation < 0.02 && current.rotation <= angle)
    angle = current.rotation
  }
  assert.equal(s.flight.engine.stage, 'idle')
  assert.equal(view(close).rotation, normal.rotation)
  assert.equal(view(close).zoom, normal.zoom)
  const exit = flightLook(true)
  assert.equal(exit.leave(0).steering, 0)
  for (let i = 0; i < 150; i++) exit.step(undefined, dt, { leaving: true })
  assert.equal(exit.view.rotation, 0)
  assert.equal(exit.view.close, 0)
  const manual = flightLook(true)
  manual.step({ orbit: -1, tilt: 1 }, dt, { parked: true })
  assert.ok(view(manual).rotation > parked.rotation)
  const chosen = manual.view.rotation
  assert.equal(manual.leave(0).steering, chosen)
})

test('a late approach distinguishes braking, descent and a touchdown outside the circle', () => {
  const s = schoolSession(airport, 0, store())
  s.select('check')
  s.reset()
  const f = s.flight
  Object.assign(f, { ...rooftop, x: rooftop.x + 6, grounded: true })
  assert.match(s.guidance(false).prompt, /outside the ring/)
  Object.assign(f, { grounded: false, z: 5 })
  assert.match(s.guidance(false).prompt, /Clear the 8 m roof/)
  Object.assign(f, { z: 16, vx: 4 })
  assert.match(s.guidance(false).prompt, /Brake/)
  Object.assign(f, { vx: 0, vz: -3 })
  assert.match(s.guidance(false).prompt, /Tap W/)
  assert.match(s.guidance(true).prompt, /Squeeze RT/)
  Object.assign(f, { vz: 0 })
  assert.match(s.guidance(false).prompt, /centre of the ring/)
  Object.assign(f, { x: rooftop.x, vz: -1.2 })
  assert.match(s.guidance(true).prompt, /Squeeze RT/)
  Object.assign(f, { vz: -0.6, vx: 1.1 })
  assert.match(s.guidance(false).prompt, /Brake/)
  Object.assign(f, { vx: 0, roll: 0.2 })
  assert.match(s.guidance(false).prompt, /level the skids/)
  Object.assign(f, { roll: 0 })
  assert.match(s.guidance(false).prompt, /Hold steady/)
  Object.assign(f, { vz: 0 })
  assert.match(s.guidance(false).prompt, /Tap S gently/)
})

test('the check ride signs off if the pilot steps out while the rotor coasts', () => {
  const s = schoolSession(airport, 0, {
    getItem: () =>
      JSON.stringify({ completed: lessons.slice(0, 5).map((l) => l.id), current: 'check', leg: 2 }),
    setItem() {},
  })
  wait(s, 7, { collectiveTarget: 0 })
  wait(s, 162, { power: true })
  assert.equal(s.flight.engine.stage, 'stopping')
  wait(s, 1, { interact: true })
  assert.equal(s.flight.pilot.mode, 'exiting')
  assert.match(s.guidance(false).prompt, /coast/)
  wait(s, 220)
  assert.equal(s.flight.engine.stage, 'off')
  assert.notEqual(s.flight.pilot.mode, 'seated')
  assert.ok(s.awarded && qualified(s.book))
})

// Drive the public stick and trigger inputs at 10 Hz. Only observe the
// aircraft and the current mark. Every sign-off must come from the game.
function flyCourse(s) {
  const f = s.flight
  const sample = createInput()
  const limit = (x, m) => Math.max(-m, Math.min(m, x))
  const stick = (n) =>
    n ? Math.sign(n) * (0.13 + (0.87 * (Math.sqrt(0.44 ** 2 + 4 * 0.56 * Math.abs(n)) - 0.44)) / 1.12) : 0
  function trigger(lever) {
    let lo = 0,
      hi = 1
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2
      if (collectivePosition(mid) < lever) lo = mid
      else hi = mid
    }
    return hi
  }
  wait(s, 91, { power: true })
  wait(s, 110)
  wait(s, 1, { power: true })
  wait(s, 120)
  const seen = new Set()
  while (!s.awarded && f.time < 230) {
    assert.ok(!f.crash, f.crash?.reason)
    seen.add(s.id + s.leg)
    if (s.id === 'check' && s.leg === 2) {
      wait(s, 1, { collectiveTarget: 0, power: f.lever < 0.01 })
      continue
    }
    const t = s.target()?.site
    assert.ok(t, s.id)
    const x = t.x - f.x,
      y = t.y - f.y,
      d = Math.hypot(x, y)
    const high = s.id === 'check' || s.id === 'circuit'
    const landing = (s.id === 'turn' && s.leg === 2) || s.id === 'check'
    const z = landing && d < 3 && Math.hypot(f.vx, f.vy) < 1 ? t.z - 0.6 : high ? 19 : 3
    const yaw = s.id === 'turn' && s.leg ? 0 : high ? (d > 8 ? Math.atan2(y, x) : f.yaw) : -Math.PI / 2
    const turn = Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw))
    const pedal = limit(2 * turn - 0.32 * f.yawRate, 1)
    const k = Math.min(0.6, (z > 8 && f.z > 12 ? 10 : 4) / Math.max(1, d))
    const dx = limit((x * k - f.vx) * 0.32, 0.76),
      dy = limit((y * k - f.vy) * 0.32, 0.76)
    const c = Math.cos(f.yaw),
      b = Math.sin(f.yaw)
    const forward = limit(dx * c + dy * b, 0.63),
      right = limit(-dx * b + dy * c, 0.6)
    const vz = limit((z - f.z) * 0.75, landing && d < 3 ? 1.2 : 3.5)
    const lever =
      0.54 + (vz - f.vz) * 0.12 + vz * 0.04 - 0.03 * f.cushion + 0.065 * (forward ** 2 + right ** 2)
    const r = Math.hypot(forward, right)
    const gain = r > 0 ? stick(r) / r : 0
    const pad = {
      axes: [gain * right, -gain * forward, stick(pedal), 0],
      buttons: { 7: { value: trigger(lever) } },
    }
    for (let i = 0; i < 6; i++) s.tick(sample(new Set(), f.lever, pad), 0)
  }
  return [...seen]
}

test('one sortie from a cold cockpit earns wings through the normal stick, pedals and collective', () => {
  const storage = store(),
    s = schoolSession(airport, 0, storage)
  assert.equal(s.flight.engine.stage, 'off')
  assert.deepEqual(flyCourse(s), [
    'hover0',
    'taxi0',
    'taxi1',
    'turn0',
    'turn1',
    'turn2',
    'circuit0',
    'circuit1',
    'circuit2',
    'circuit3',
    'check0',
    'check1',
    'check2',
  ])
  assert.ok(s.awarded && qualified(s.book))
  assert.deepEqual(
    s.book.completed,
    lessons.map((l) => l.id),
  )
  assert.ok(s.book.records.circuit > 0)
  assert.ok(s.flight.grounded && Math.hypot(s.flight.x, s.flight.y) < 5.5)
  assert.equal(s.flight.engine.stage, 'off')
  assert.equal(s.flight.day, undefined)
  assert.deepEqual([...storage.values.keys()], ['chopper-valley:flight-school:v1'])
  const again = schoolSession(airport, 0, storage)
  assert.deepEqual(again.book, s.book)
  assert.equal(again.id, 'free')
  assert.equal(again.awarded, false)
  again.select('start')
  again.reset()
  assert.equal(again.flight.engine.stage, 'off')
  assert.ok(qualified(again.book))
})

function walkFrom(s) {
  const camera = footCamera(behind(s.flight.pilot.yaw))
  return (keys, interact = false) => {
    const walk = onFoot(new Set(keys), camera, undefined, s.flight.pilot.travel.mode)
    s.tick({ ...neutral(), walk, interact }, 0)
    orbitPilot(camera, s.flight, walk, true, dt)
  }
}

// Walk from the ready room using the fixed north camera. No teleports
// through doorways, across the painted stands or past parked aircraft.
function groundRoute(s) {
  const { pilot: p } = s.flight
  const camera = footCamera(behind(-Math.PI / 2))
  function move(x, y) {
    const limit = 120 + Math.ceil(Math.hypot(x - p.x, y - p.y)) * 31
    let opened = false
    for (let i = 0; i < limit; i++) {
      const dx = x - p.x,
        dy = y - p.y,
        d = Math.hypot(dx, dy)
      if (d < 0.18) break
      const keys = new Set()
      if (Math.abs(dx) > 0.13) keys.add(dx > 0 ? 'KeyD' : 'KeyA')
      if (Math.abs(dy) > 0.13) keys.add(dy > 0 ? 'KeyS' : 'KeyW')
      if (d > 4) keys.add('ShiftLeft')
      s.tick({ ...neutral(), walk: onFoot(keys, camera, undefined, p.travel.mode) }, 0)
      opened ||= s.flight.rooms.open
    }
    wait(s, 15)
    assert.ok(Math.hypot(x - p.x, y - p.y) < 0.4, 'Blocked at ' + p.x + ', ' + p.y)
    return opened
  }
  return move
}

test('both roller doors lead to a walkable hangar from the ready room', () => {
  const s = schoolSession(airport, 1, store())
  const move = groundRoute(s)
  move(-25, 0.63)
  move(-26, -15)
  for (const [i, lot] of hangars.entries()) {
    move(lot.x, -15)
    assert.ok(move(lot.x, lot.y + 5))
    assert.equal(s.flight.rooms.name, i ? 'Flight briefing' : 'Finch workshop')
    assert.equal(s.flight.rooms.open, false)
    assert.ok(move(lot.x, -15))
    assert.equal(s.flight.rooms.name, '')
  }
})

function climbLadder(s, key) {
  const { pilot: p } = s.flight
  wait(s, 1, { interact: true })
  assert.equal(p.travel.mode, 'ladder')
  const keys = new Set([key])
  for (let i = 0; i < 540 && p.travel.mode !== 'ground'; i++)
    wait(s, 1, { walk: onFoot(keys, 0, undefined, p.travel.mode) })
  wait(s, 15)
  assert.equal(p.travel.mode, 'ground')
}

test('the control tower has a clear route from the ready room through the balcony door and back down', () => {
  const s = schoolSession(airport, 1, store())
  const move = groundRoute(s)
  move(-25, 0.63)
  move(-25, 14)
  move(control.x, 14)
  move(control.x, cabLadder.y + 0.39)
  climbLadder(s, 'KeyW')
  assert.equal(s.flight.pilot.z, control.deck)
  move(control.x, control.y)
  assert.equal(s.flight.rooms.name, 'Control tower')
  move(control.x, cabLadder.y - 0.94)
  climbLadder(s, 'KeyS')
  assert.equal(s.flight.pilot.z, 0)
  assert.equal(s.flight.rooms.name, '')
})

test('during the check ride the pilot can park on the roof, visit the rescue bay and climb back aboard', () => {
  const s = schoolSession(airport, 0, {
    getItem: () => JSON.stringify({ completed: [], current: 'check', leg: 1 }),
    setItem() {},
  })
  const f = s.flight
  const move = groundRoute(s)
  wait(s, 15, { collectiveTarget: 0 })
  wait(s, 162, { power: true })
  wait(s, 220)
  assert.equal(f.engine.stage, 'off')
  wait(s, 1, { interact: true })
  wait(s, 280)
  move(deckLadder.x, rooftop.y)
  move(deckLadder.x, deckLadder.y - 0.94)
  climbLadder(s, 'KeyS')
  assert.equal(f.pilot.z, 0)
  assert.match(s.guidance(false).prompt, /ladder on the south wall/)
  move(deckLadder.x, 51)
  move(120, 51)
  move(120, rooftop.y)
  assert.ok(move(rooftop.x, rooftop.y))
  assert.equal(f.rooms.name, 'Rescue bay')
  assert.equal(f.z, rooftop.z)
  move(120, rooftop.y)
  move(120, 51)
  move(deckLadder.x, 51)
  move(deckLadder.x, deckLadder.y + 0.4)
  climbLadder(s, 'KeyW')
  assert.equal(f.pilot.z, rooftop.z)
  move(deckLadder.x, rooftop.y)
  move(rooftop.x + 1.7, rooftop.y)
  assert.match(s.guidance(true).prompt, /Board the Finch/)
  wait(s, 1, { interact: true })
  wait(s, 310)
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(s.id, 'check')
  assert.equal(s.leg, 1)
})

test('the pump reaches the Finch filler, charges no fee and returns the pilot to the front door', () => {
  const s = schoolSession(airport, 1, store())
  const move = groundRoute(s)
  const f = s.flight,
    port = filler(f)
  f.engine.fuel -= 10
  function use(action, frames = 85) {
    assert.equal(hoseAction(f), action)
    wait(s, 1, { interact: true })
    wait(s, frames)
  }
  move(-11, 0.6)
  move(pump.x, pump.y)
  use('take')
  move(-6, 0.4)
  move(port.x, port.y)
  use('connect', 320)
  assert.equal(f.engine.fuel, 240)
  use('disconnect')
  move(-6, 0.4)
  move(pump.x, pump.y)
  use('return')
  move(-5, 0.4)
  move(port.x, -0.6)
  assert.ok(nearDoor(f))
  wait(s, 1, { interact: true })
  wait(s, 320)
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(f.hose.place, 'pump')
  assert.equal(f.day, undefined)
  assert.deepEqual(s.book.completed, [])
})

test('the dream wakes at the bunk, with a clear walk to a cold trainer and the same taxi checkpoint', () => {
  const storage = store(),
    s = schoolSession(airport, 0, storage)
  s.select('taxi')
  s.reset()
  Object.assign(s.flight, { y: -20, z: 12, grounded: false, lever: 0.54 })
  wait(s, 1)
  assert.equal(s.leg, 0)
  Object.assign(s.flight, { z: 3, vy: -10 })
  wait(s, 1)
  assert.equal(s.leg, 0)
  s.flight.vy = -3
  wait(s, 1)
  assert.equal(s.leg, 1)
  Object.assign(s.flight, { z: 36, vz: -8, lever: 0 })
  wait(s, 375)
  assert.ok(s.flight.crash)
  s.reset(true)
  const f = s.flight
  assert.ok(f.dreaming)
  assert.equal(f.rooms.name, 'Ready room')
  assert.match(s.guidance(false).prompt, /bad dream/)
  const walk = walkFrom(s)
  for (let i = 0; i < 159; i++) walk(['KeyW'])
  for (let i = 0; i < 400 && !nearDoor(f); i++) walk(['ShiftLeft', 'KeyD'])
  assert.ok(nearDoor(f))
  walk([], true)
  wait(s, 300)
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(f.engine.stage, 'off')
  assert.equal(s.target().site.name, 'Bravo')
  assert.equal(schoolSession(airport, 0, storage).target().site.name, 'Bravo')
})

test('a resumed circuit recognises the next gate and never scores a partial lap', () => {
  const storage = store(),
    s = schoolSession(airport, 0, storage)
  s.select('circuit')
  s.reset()
  Object.assign(s.flight, s.target().site, { z: 5, grounded: false, lever: 0.54 })
  wait(s, 1)
  assert.equal(s.leg, 0)
  s.flight.z = 20
  wait(s, 1)
  assert.equal(s.leg, 1)
  const resumed = schoolSession(airport, 0, storage)
  for (let i = 1; i <= 3; i++) {
    assert.equal(resumed.leg, i)
    Object.assign(resumed.flight, resumed.target().site, { z: 20, grounded: false, lever: 0.54 })
    wait(resumed, 1)
  }
  assert.equal(resumed.id, 'check')
  assert.equal(resumed.target().site, rooftop)
  assert.equal(resumed.book.records.circuit, undefined)
  assert.deepEqual(resumed.book.completed, ['circuit'])
  assert.equal(qualified(resumed.book), false)
})

test('a dream on the way home preserves the departure deck and a real flight back to Alpha', () => {
  const saved = {
    current: 'check',
    leg: 1,
    completed: lessons.slice(0, 5).map((l) => l.id),
  }
  const storage = { getItem: () => JSON.stringify(saved), setItem() {} }
  const s = schoolSession(airport, 0, storage)
  wait(s, 200, { collectiveTarget: 1 })
  wait(s, 600, { collectiveTarget: 0 })
  assert.ok(s.flight.crash)
  s.reset(true)
  assert.equal(s.flight.rooms.name, 'Ready room')
  assert.equal(s.flight.z, rooftop.z)
  assert.match(s.guidance(false).prompt, /high deck/)
  const walk = walkFrom(s)
  for (let i = 0; i < 159; i++) walk(['KeyW'])
  const move = groundRoute(s)
  move(-18, 0.63)
  move(-12, 0.63)
  for (const name of ['Runway', 'High deck', 'Ladder']) {
    const mark = s.target()
    assert.ok(mark.onFoot)
    assert.equal(mark.site.name, name)
    move(mark.site.x, mark.site.y)
  }
  climbLadder(s, 'KeyW')
  move(deckLadder.x, rooftop.y)
  move(rooftop.x + 1.7, rooftop.y)
  wait(s, 1, { interact: true })
  wait(s, 310)
  assert.equal(s.flight.pilot.mode, 'seated')
  assert.equal(s.target().site.name, 'Alpha')
  assert.deepEqual(flyCourse(s), ['check1', 'check2'])
  assert.ok(s.awarded)

  const quick = schoolSession(airport, 1, storage)
  quick.reset()
  assert.equal(quick.flight.pilot.mode, 'seated')
  assert.equal(quick.flight.z, rooftop.z)
  assert.equal(quick.target().site.name, 'Alpha')
})

test('the soft perimeter checks outward flight and walking and releases immediately on return', () => {
  const s = schoolSession(airport, 0, store())
  s.select('free')
  s.reset()
  const f = s.flight
  Object.assign(f, { x: fieldLimit - 2, y: 15, z: 19, vx: 22, vy: 4, grounded: false, lever: 0.54, rpm: 1 })
  f.engine.stage = 'running'
  wait(s, 35)
  assert.ok(f.x <= fieldLimit && f.vx < 2 && f.vy > 0 && !f.crash)
  assert.match(s.guidance(false).prompt, /can’t leave the training area/)
  f.vx = -8
  wait(s, 20)
  assert.ok(f.x < fieldLimit - 3 && f.vx < 0)
  const foot = schoolSession(airport, 1, store())
  Object.assign(foot.flight.pilot, { x: fieldLimit - 1, y: 15, z: 0 })
  const walk = walkFrom(foot)
  for (let i = 0; i < 90; i++) walk(['ShiftLeft', 'KeyW'])
  assert.ok(foot.flight.pilot.x <= fieldLimit)
  assert.equal(foot.guidance(true).heading, 'Field boundary')
  assert.equal(f.day, undefined)
})

test('all four gym routes use ordinary jumps and movement, track times and remain optional', () => {
  const storage = store()
  for (const { id } of drills) {
    const s = schoolSession(
      airport,
      stations.findIndex((a) => a.id === id),
      storage,
    )
    const p = s.flight.pilot,
      t = p.travel,
      walk = walkFrom(s)
    for (let i = 0; i < 680 && s.id !== 'free'; i++) {
      const keys = ['KeyW']
      if (id !== 'wall') keys.push('ShiftLeft')
      if (
        (id === 'start-line' && i >= 5) ||
        (id === 'wall' && p.y > 21.56 && i < 142) ||
        (id === 'ropes' && (!t.pendulum ? i >= 10 : t.time > 0.25))
      )
        keys.push('Space')
      if (id === 'ropes' && p.y > 36.91) keys.length = 0
      walk(keys)
    }
    assert.equal(s.id, 'free', id)
    assert.ok(s.book.records[id] > 0)
    s.reset()
    assert.equal(s.id, id)
    assert.equal(s.leg, 0)
  }
  const book = logbook(storage)
  assert.deepEqual(
    book.completed,
    drills.map((l) => l.id),
  )
  assert.equal(book.current, 'start')
  assert.equal(qualified(book), false)
})

test('bad or denied storage cannot strand a student or introduce phantom sign-offs', () => {
  const invalid = {
    getItem: () =>
      JSON.stringify({
        completed: ['start', 'start', 'bonus'],
        current: 'turn',
        leg: 4,
        records: { wall: -2, circuit: 'bad' },
      }),
  }
  assert.deepEqual(logbook(invalid), { completed: ['start'], current: 'turn', leg: 0, records: {} })
  const blocked = () => {
    throw new Error('disabled')
  }
  const s = schoolSession(airport, 0, { getItem: blocked, setItem: blocked })
  assert.equal(s.id, 'start')
  s.select('hover')
  s.reset()
  assert.match(s.warning, /until you leave/)
  assert.equal(s.flight.engine.stage, 'running')
})
