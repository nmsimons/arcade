import assert from 'node:assert/strict'
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { leaveErrand } from '../src/games/chopperValley/passenger.ts'
import { holdTime, holdToConfirm, interruption } from '../src/games/chopperValley/holdActions.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { jobHint, waypoint } from '../src/games/chopperValley/jobs.ts'
import { canExit, truckStep } from '../src/games/chopperValley/pickup.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { streetGround } from '../src/games/chopperValley/valley.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'

// Mel's ride by road, with Mel already in the back of the SUV.
function ride() {
  const m = summerMorning(7)
  m.season.plan = summerPlan(m.season, m.number = 13)
  for (let day = 2; day < 60 && !m.season.plan.jobs.some(j => j.id === 'carbon-copy'); day++) {
    m.number = day
    m.season.plan = summerPlan(m.season, day)
  }
  let value = JSON.stringify({ morning: m })
  const s = summerSession({ getItem: () => value, setItem: (_, data) => { value = data } })
  const f = s.flight
  f.time = 3
  const i = f.day.jobs.findIndex(j => j.id === 'carbon-copy')
  assert.ok(i >= 0)
  f.day.jobs.forEach(j => delete j.offer)
  f.day.selected = i
  const job = f.day.jobs[i]
  const to = job.terms.to, stop = roadStops[to]
  job.aboard = true
  job.transport = 'truck'
  const [mel] = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'mel'), 1)
  leaveErrand(f, mel)
  f.riders.push({ person: mel, truck: true, mode: 'riding', path: [], side: 1, clock: 0, ground: 0, wait: 0 })
  function park(x, y) {
    for (const [c, sn] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      Object.assign(f.truck, { x, y, z: streetGround(x, y), c, s: sn, speed: 0, slide: 0, spin: 0, blend: 1, ready: true })
      if (canExit(f, 1) && canExit(f, -1)) break
    }
    Object.assign(f.pilot, { x, y, z: f.truck.z, mode: 'driving' })
  }
  const run = (seconds, input = {}) => { for (let t = 0; t < seconds; t += dt) s.tick({ ...neutral(), ...input }, 0) }
  return { s, f, job, mel, stop, park, run }
}

test('a passenger gets out at the kerb as soon as the SUV stops, with the driver still at the wheel', () => {
  const { f, job, stop, park, run } = ride()
  park(stop.x, stop.y)
  assert.match(jobHint(f, job), /^Park to drop off Mel/)
  run(1.2)
  assert.equal(f.riders[0]?.mode === 'leaving' || f.riders[0]?.mode === 'walking', true)
  for (let i = 0; i < 12 && !job.paid; i++) {
    assert.equal(f.pilot.mode, 'driving')
    assert.doesNotMatch(jobHint(f, job), /Take the driver/)
    run(1)
  }
  assert.ok(job.paid)
  assert.equal(f.pilot.mode, 'driving')
})

test('stepping out at the stop never asks the pilot to get back in', () => {
  const { f, job, stop, park, run } = ride()
  park(stop.x, stop.y)
  run(dt, { interact: true })
  for (let i = 0; i < 240 && !job.paid; i++) {
    assert.doesNotMatch(jobHint(f, job), /Take the driver/)
    assert.notEqual(waypoint(f, job)?.label, 'Driver')
    run(.1)
  }
  assert.ok(job.paid)
})

test('nobody gets out at a stop along the way, and letting them out there takes a hold', () => {
  const { f, stop, park, run } = ride()
  const x = stop.x > 0 ? stop.x - 90 : stop.x + 90
  park(x, stop.y)
  run(3)
  assert.equal(f.riders[0].mode, 'riding')
  const step = truckStep(f.truck, 1, true)
  Object.assign(f.pilot, { ...step, z: f.truck.z, mode: 'walking' })
  stand(f.pilot, true)
  f.truck.blend = 0
  assert.equal(interruption(f), 'use')
  // At the kerb where the ride ends it's an ordinary press.
  const moved = { x: stop.x - f.truck.x, y: stop.y - f.truck.y }
  for (const body of [f.truck, f.pilot]) { body.x += moved.x; body.y += moved.y; body.z = streetGround(body.x, body.y) }
  assert.equal(interruption(f), undefined)
})

test('opening the cabin on a fare in the middle of a trip takes a hold', () => {
  const { f, job } = ride()
  const [rider] = f.riders
  Object.assign(rider, { truck: false, seat: 1 })
  Object.assign(f, { grounded: false, autoHover: true })
  f.pilot.mode = 'seated'
  assert.equal(interruption(f), 'door')
  job.paid = true
  assert.equal(interruption(f), undefined)
})

test('a tap does nothing and a full hold acts once', () => {
  const gate = holdToConfirm()
  assert.equal(gate.step('use', true, true, dt), false)
  assert.equal(gate.step('use', false, false, dt), false)
  assert.equal(gate.progress, 0)
  let fired = 0
  for (let i = 0; i < 120; i++) if (gate.step('use', i === 0, true, dt)) {
    fired++
    assert.ok(Math.abs((i + 1) * dt - holdTime) < 2 * dt)
  }
  assert.equal(fired, 1)
  // A button already down when the situation changes doesn't count.
  for (let i = 0; i < 90; i++) assert.equal(gate.step('door', false, true, dt), false)
  gate.step('use', true, true, dt)
  assert.equal(gate.step(undefined, false, true, dt), false)
  assert.equal(gate.progress, 0)
})
