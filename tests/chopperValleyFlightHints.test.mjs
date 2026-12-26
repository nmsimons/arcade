import assert from 'node:assert/strict'
import test from 'node:test'
import { controlLessons, flightLesson, heightHint } from '../src/games/chopperValley/flightHints.ts'
import { jobSites, landingAhead, order, selectJob, viewBand } from '../src/games/chopperValley/jobs.ts'
import { startDay } from '../src/games/chopperValley/workingDay.ts'

const pad = name => jobSites().find(p => p.name === name)

// Airborne on a sightseeing trip, over or near the first view.
function tour() {
  const f = startDay(undefined, false, ['tour'])
  selectJob(f, 0)
  const [job] = f.day.jobs
  delete job.offer
  job.aboard = true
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

test('landing is taught once, on the way in to land', () => {
  const { f, job } = tour()
  f.day.firstSteps = { walked: 0, outdoors: 0, ran: false, jumped: false, airborne: controlLessons }
  Object.assign(f, { vz: -3 })
  // Low and sinking over a view isn't a landing.
  assert.equal(landingAhead(f), false)
  assert.equal(flightLesson(f, false), undefined)
  job.visits = order(job).sights.length
  const home = pad(order(job).to)
  Object.assign(f, { x: home.x - 400, y: home.y, z: home.z + 40 })
  assert.equal(flightLesson(f, false), undefined)
  f.x = home.x - 80
  assert.equal(flightLesson(f, false).action, 'Approach')
  // Flying away again drops it.
  f.vx = -12
  assert.equal(flightLesson(f, false), undefined)
  f.vx = 12
  f.day.firstSteps.airborne = 30
  assert.equal(flightLesson(f, false), undefined)
})
