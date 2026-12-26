import test from 'node:test'
import assert from 'node:assert/strict'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { balance, bonus, currentNotice, maintenance, service, takeHome } from '../src/games/chopperValley/daybook.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { creek, trees } from '../src/games/chopperValley/valley.ts'

function storage() {
  let data = null
  return { getItem: () => data, setItem: (_, value) => { data = value } }
}

function approach(session, pose = {}) {
  const f = session.flight
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  Object.assign(f, { grounded: false, z: 0.005, vz: -4, rpm: 1, lever: 0, cushion: 0, ...pose })
  return f
}

function ready(store = storage()) {
  const session = workingSession(store)
  session.flight.time = 3
  return session
}

function tick(session, ticks = 1, controls = {}) {
  for (let i = 0; i < ticks; i++) session.tick({ ...neutral(), ...controls }, 0)
}

test('only damaging touchdowns add to service, including excess drift and tipped skids', () => {
  for (const [pose, cost] of [
    [{ vz: -0.5 }, 0],
    [{ vz: -1.5 }, 0],
    [{ vz: -3 }, 2000],
    [{ vz: -0.5, vx: 7 }, 2000],
    [{ vz: -0.5, roll: 0.32 }, 2000],
  ]) {
    const session = ready()
    const f = approach(session, pose)
    tick(session, 90)
    assert.ok(f.grounded && !f.crash)
    assert.equal(maintenance(f.day) - service(f.day), cost)
    assert.equal(balance(f.day), 42000)
    assert.equal(f.day.record.total, 0)
    if (cost) assert.match(currentNotice(f.day, f.time), /Hard landing.*Repairs needed/)
  }
  const f = Object.assign(initialFlight(), { grounded: false, z: 0.005, vz: -4 })
  step(f, neutral())
  assert.ok(f.bouncing && !f.day)
})

test('a road fine and a repair appear in order and leave cash alone until bedtime', () => {
  const session = ready()
  const f = approach(session, { x: 31, y: 70 })
  tick(session, 90)
  assert.equal(currentNotice(f.day, f.time), 'Hard landing · Repairs needed · $20')
  tick(session, 260)
  assert.equal(currentNotice(f.day, f.time), 'Road blocked · $65 fine')
  assert.equal(balance(f.day), 42000)
  assert.equal(takeHome(f.day), 35500 - 6000 - service(f.day) - 2000)
  assert.equal(currentNotice(f.day, f.day.repairs.until), f.day.notice)
  assert.equal(currentNotice(f.day, f.day.until), '')
})

test('a bouncing landing survives an immediate reload, bills once at bedtime and clears next morning', () => {
  const store = storage()
  let session = ready(store)
  approach(session, { vx: 12, vz: -6.8 })
  tick(session)
  session = workingSession(store)
  const f = session.flight
  assert.ok(session.resumed && f.bouncing)
  const first = f.impact
  tick(session, 180)
  assert.ok(f.grounded && f.impact !== first)
  assert.deepEqual(f.day.repairs.counts, { 'Hard landing': 1 })
  approach(session)
  tick(session, 180)
  assert.deepEqual(f.day.repairs.counts, { 'Hard landing': 2 })
  assert.equal(maintenance(f.day), 5200 + Math.round(f.day.engineTicks / 6))
  const expected = 42000 - 6000 - maintenance(f.day)
  assert.equal(takeHome(f.day), expected)
  Object.assign(f.engine, { stage: 'off', turbine: 0 })
  f.rpm = 0
  Object.assign(f.pilot, { mode: 'walking', x: -26, y: 25.55, z: 0.075, focus: 1 })
  tick(session, 45)
  const next = session.sleep()
  assert.equal(next.day.morning.number, 2)
  assert.equal(balance(next.day), expected)
  assert.equal(maintenance(next.day), 1200)
  assert.equal(balance(workingSession(store).flight.day), expected)
})

test('recoverable strikes on the rotor, tail, skids and cabin have distinct receipts', () => {
  const car = createTraffic().find(car => car.kind === 'sedan')
  for (const [pose, kind, cost] of [
    [{ x: -18, y: -58, z: 2.5, vy: -5, vx: 4 }, 'Rotor strike', 6500],
    [{ x: -30, y: -79.2, z: 0.01 }, 'Tail strike', 4500],
    [{ x: -18, y: -79.2, z: 6.01 }, 'Edge strike', 3000],
    [{ x: 10.6, y: 8.6, z: 1.86 }, 'Obstacle strike', 3000],
    [{ x: car.x, y: car.y, z: car.z + car.height, traffic: [car] }, 'Vehicle strike', 3000],
  ]) {
    const session = ready()
    const f = approach(session, { vz: -1, lever: 0.54, ...pose })
    f.day.finished = f.day.dusk = f.time
    tick(session)
    assert.equal(f.crash, null)
    assert.deepEqual(f.day.repairs?.counts, { [kind]: 1 })
    assert.equal(maintenance(f.day) - service(f.day), cost)
    assert.equal(bonus(f.day), 1500)
  }
})

test('one sustained tree scrape uses the worst repair across reloads, even at low airspeed', () => {
  const tree = trees.find(t => Math.hypot(t.x, t.y) < 100 && t.h > 6)
  const store = storage()
  const session = ready(store)
  const f = approach(session, { x: tree.x, y: tree.y, z: 1, vz: 0, lever: 0.54 })
  tick(session)
  assert.deepEqual(f.day.repairs.counts, { 'Tree contact': 1 })
  assert.equal(f.day.repairs.total, 3000)
  const resumed = workingSession(store)
  tick(resumed, 200, { collectiveTarget: 1 })
  const after = resumed.flight
  assert.ok(!after.crash && after.z > 10 && after.impact.time > f.time + 1)
  assert.deepEqual(after.day.repairs.counts, { 'Rotor strike': 1 })
  assert.equal(after.day.repairs.total, 6500)
  assert.equal(workingSession(store).flight.day.repairs.total, 6500)
})

test('a sustained skim and pull-out earn a single water repair, a wreck rewinds the bill', () => {
  const store = storage()
  const session = ready(store)
  const f = approach(session, { y: creek(0), z: -0.99, vz: -1 })
  tick(session, 65)
  assert.ok(f.wet && f.impact.time > 4)
  tick(session, 185, { collectiveTarget: 1 })
  assert.ok(!f.wet && f.z > 8)
  assert.deepEqual(f.day.repairs.counts, { 'Water contact': 1 })
  assert.equal(f.day.repairs.total, 3500)
  approach(session, { x: -18, y: -58, z: 2.5, vy: -18, vz: 0 })
  tick(session, 120)
  assert.equal(f.crash.reason, 'Rotor strike')
  assert.equal(f.day.repairs.total, 3500)
  for (const wake of [workingSession(store).flight, session.restart()]) {
    assert.ok(wake.day.dream)
    assert.equal(balance(wake.day), 42000)
    assert.equal(maintenance(wake.day), 1200)
  }
})

test('only a real pickup impact with the parked helicopter adds an aircraft repair', () => {
  for (const [x, y, c, s, speed, cost] of [
    [8, 0, -1, 0, 10, 3000],
    [4, 0, -1, 0, 20, 3000], // full-speed recoil and a second bump with the throttle held
    [3.54, 0, -1, 0, 1, 0],
    [16, 8, 0, 1, 6, 0],
  ]) {
    const session = ready()
    const f = session.flight
    Object.assign(f.truck, { x, y, c, s, speed, ready: true, blend: 1 })
    Object.assign(f.pilot, { mode: 'driving', focus: 1, x, y })
    tick(session, 180, { walk: { x: 0, y: 0, throttle: 1 } })
    assert.equal(maintenance(f.day), 1200 + cost)
    if (cost) assert.equal(f.day.repairs.counts['Vehicle strike'], 1)
  }
})
