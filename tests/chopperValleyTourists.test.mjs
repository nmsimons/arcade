import assert from 'node:assert/strict'
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { hoverLever } from '../src/games/chopperValley/flight.ts'
import { checkJobs, jobSites, order } from '../src/games/chopperValley/jobs.ts'
import { leaveErrand } from '../src/games/chopperValley/passenger.ts'
import { upset } from '../src/games/chopperValley/sentiment.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { touristRate } from '../src/games/chopperValley/tourists.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'

// Fly a booked tour home and let everyone out at the end of it.
function trip({ day = 15, pepper = false, scarf = false, rough = false, pick = j => order(j).sights } = {}) {
  const m = summerMorning(7)
  m.number = day
  if (scarf) m.season.extras = { scarf: true }
  m.season.plan = summerPlan(m.season, day)
  let value = JSON.stringify({ morning: m })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const s = summerSession(store), f = s.flight
  f.time = 3
  s.board('open')
  const index = f.day.jobs.findIndex(j => order(j).kind === 'passenger' && pick(j))
  assert.ok(index >= 0)
  s.board(index)
  const job = f.day.jobs[index], task = order(job)
  const stop = jobSites().find(p => p.name === task.to)
  const guests = task.party.map((id, i) => {
    const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === id), 1)
    leaveErrand(f, person)
    f.riders.push({ person, mode: 'riding', path: [], side: 1, seat: i ? 0 : 1, clock: 0, ground: 0, wait: 0 })
    return person
  })
  Object.assign(f, { x: stop.x, y: stop.y, z: stop.z + 40, grounded: false, rpm: 1, lever: hoverLever(guests.length) })
  Object.assign(f.pilot, { mode: 'seated' })
  f.engine = engine(false)
  f.pepper.ride = pepper ? { kind: 'aircraft', stage: 'riding', side: -1, path: [], clock: 9, door: 0, ground: 0, angle: 0 } : undefined
  job.visits = task.sights?.length ?? 0
  checkJobs(f)
  assert.ok(job.aboard)
  if (rough) upset(f, task.party.at(-1))
  Object.assign(f, { z: stop.z, grounded: true })
  f.riders.length = 0
  for (const person of guests) f.staff.push(Object.assign(person, { x: stop.x + 3, y: stop.y, z: stop.z }))
  checkJobs(f)
  assert.ok(job.paid)
  const base = job.received - (job.thanks ?? 0) - (job.tip ?? 0) - (job.polish ?? 0)
  return { f, job, base, restore: () => summerSession(store) }
}
const share = (base, rate) => Math.round(base * rate / 100) * 100

test('tourists tip for a smooth ride, more with Pepper along and most when she has her scarf', () => {
  const tips = [{}, { scarf: true }, { pepper: true }, { pepper: true, scarf: true }].map(trip)
  for (const [i, rate] of [.1, .1, .15, .2].entries()) {
    const { job, base, f } = tips[i]
    assert.equal(job.thanks, share(base, rate))
    assert.equal(f.day.earnings, job.received)
    assert.match(f.day.updates?.at(-1).message ?? f.day.notice, /· Tip \+\$\d/)
  }
})

test('one shaken guest loses the whole tip, however cute the dog', () => {
  const { job, base } = trip({ pepper: true, scarf: true, rough: true })
  assert.equal(job.thanks, undefined)
  assert.equal(job.received, base)
})

test('residents pay the fare and nothing more', () => {
  const resident = trip({ day: 18, pepper: true, scarf: true, pick: j => order(j).party[0] === 'nate' })
  assert.equal(resident.job.thanks, undefined)
  const { f, job } = trip({ pepper: true })
  assert.ok(touristRate(f, job, order(job)) > 0)
  // Nobody tips for being rescued.
  assert.equal(touristRate(f, { ...job, rescue: {} }, order(job)), 0)
})
