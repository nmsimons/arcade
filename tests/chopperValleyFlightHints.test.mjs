import assert from 'node:assert/strict'
import test from 'node:test'
import { controlLessons, flightLesson, heightHint, lessonsDone } from '../src/games/chopperValley/flightHints.ts'
import { interruption } from '../src/games/chopperValley/holdActions.ts'
import { jobHint, jobSites, landingRange, lastLanding, leavingHere, order, selectJob, viewBand } from '../src/games/chopperValley/jobs.ts'
import { startDay } from '../src/games/chopperValley/workingDay.ts'

const pad = name => jobSites().find(p => p.name === name)

// Airborne on a sightseeing trip, over or near the first view.
function tour() {
  const f = startDay(undefined, false, ['tour'])
  selectJob(f, 0)
  const [job] = f.day.jobs
  delete job.offer
  job.aboard = true
  order(job).party.forEach((id, i) => {
    const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === id), 1)
    f.riders.push({ person, mode: 'riding', path: [], side: 1, seat: 1, clock: 0, ground: 0, wait: i })
  })
  const sight = pad(order(job).sights[job.visits])
  Object.assign(f, { x: sight.x + 20, y: sight.y, z: sight.z + 50, grounded: false, autoHover: false, vx: 12, vy: 0, vz: 0 })
  f.engine.stage = 'running'
  f.pilot.mode = 'seated'
  f.day.firstSteps = undefined
  return { f, job, sight }
}

test('height only comes up over a view a passenger asked for, on the way out of the range they want', () => {
  const { f, job, sight } = tour()
  const { low, high } = viewBand(f)
  assert.ok(low >= sight.z + 7 && high === sight.z + 100)
  // Ordinary descents and climbs inside the range pass without comment.
  for (const vz of [0, -4, 4]) assert.equal(heightHint(f, false), (f.vz = vz, undefined))
  Object.assign(f, { z: low + 4, vz: -4, time: f.time + 5 })
  assert.deepEqual(heightHint(f, false), { action: 'Losing height', keys: 'Ease tilt or add power with W' })
  Object.assign(f, { z: high - 4, vz: 4, time: f.time + 5 })
  assert.deepEqual(heightHint(f, true), { action: 'Gaining height', keys: 'Ease off RT / R2' })
  // It goes once the pilot has it back.
  Object.assign(f, { z: low + 30, vz: 0, time: f.time + 5 })
  assert.equal(heightHint(f, false), undefined)
  // Away from the view, or with nobody asking, height is the pilot's business.
  Object.assign(f, { z: low + 4, vz: -6, x: sight.x + 400 })
  assert.equal(heightHint(f, false), undefined)
  f.x = sight.x
  job.aboard = false
  assert.equal(heightHint(f, false), undefined)
})

test('landing is taught once, on the way in, and only says what is needed', () => {
  const { f, job } = tour()
  f.day.firstSteps = { walked: 0, outdoors: 0, ran: false, jumped: false, airborne: controlLessons }
  // Low and sinking over a view isn't a landing.
  f.vz = -3
  assert.equal(landingRange(f), undefined)
  assert.equal(flightLesson(f, false), undefined)
  job.visits = order(job).sights.length
  const home = pad(order(job).to)
  const come = (away, speed, height = 30, vz = 0) => Object.assign(f, { x: home.x - away, y: home.y, z: home.z + height, vx: speed, vz })
  come(400, 34)
  assert.equal(flightLesson(f, false), undefined)
  come(80, 30)
  assert.equal(flightLesson(f, false).action, 'Slow down')
  // Already slow enough to stop, so there's nothing to add.
  come(80, 12)
  assert.equal(flightLesson(f, false), undefined)
  come(5, 1)
  assert.equal(flightLesson(f, false).action, 'Land')
  come(5, 1, 10, -1.5)
  assert.equal(flightLesson(f, false), undefined)
  f.day.firstSteps.airborne = lessonsDone
  come(80, 30)
  assert.equal(flightLesson(f, false), undefined)
})

test('a passenger mentions the height only on the way in, and only when it needs to change', () => {
  const { f, job, sight } = tour()
  const ask = (away, height) => {
    Object.assign(f, { x: sight.x + away, z: sight.z + height })
    return jobHint(f, job)
  }
  assert.doesNotMatch(ask(700, 5), /above it/)
  assert.match(ask(200, 5), /Pass \d+–100 m above it/)
  assert.doesNotMatch(ask(200, 50), /above it/)
  assert.match(ask(200, 130), /above it/)
  // Coming in to land, the pilot isn't told to step out until the skids are down.
  job.visits = order(job).sights.length
  const home = pad(order(job).to)
  Object.assign(f, { x: home.x, y: home.y, z: home.z + 9 })
  assert.match(jobHint(f, job), /^Fly /)
})

test('leaving the rotor at full speed takes a hold, and at idle a press', () => {
  const { f, job } = tour()
  Object.assign(f, { grounded: true, vx: 0 })
  for (const [stage, hold] of [['running', 'door'], ['spooling', 'door'], ['idle', undefined], ['cooling', undefined], ['off', undefined]]) {
    f.engine.stage = stage
    assert.equal(interruption(f), hold, stage)
  }
  // The way out is only suggested where the job has somebody leaving.
  assert.equal(leavingHere(f), false)
  job.paid = true
  assert.equal(leavingHere(f), true)
})

test('shut down after the last landing of the day, and idle between flights', () => {
  const { f, job } = tour()
  job.visits = order(job).sights.length
  const land = name => {
    const { x, y, z } = pad(name)
    Object.assign(f, { x, y, z, grounded: true, vx: 0, lever: 0 })
  }
  // This one finishes in town, so there's still a flight home.
  assert.equal(order(job).to, 'Town green')
  land('Town green')
  assert.match(jobHint(f, job), /^Select ground idle/)
  job.terms = { ...order(job), to: 'Riverside' }
  land('Riverside')
  assert.match(jobHint(f, job), /^Shut down before letting \w+ off$/)
  // Idling first is fine, but it isn't finished.
  f.engine.stage = 'idle'
  assert.match(jobHint(f, job), /^Shut down/)
  f.engine.stage = 'stopping'
  assert.match(jobHint(f, job), /^Step out/)
  // More work waiting, or still to call, keeps the turbine ready.
  f.engine.stage = 'running'
  for (const offer of [undefined, 'board', 'standby']) {
    f.day.jobs.push({ ...job, id: 'later', aboard: false, visits: 0, offer })
    assert.match(jobHint(f, job), /^Select ground idle/, offer)
    f.day.jobs.pop()
  }
  job.paid = true
  assert.ok(lastLanding(f))
})
