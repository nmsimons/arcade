import assert from 'node:assert/strict'
import test from 'node:test'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { bonus, checkBoard, settle } from '../src/games/chopperValley/daybook.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { booked, checkJobs, jobGoal, jobSite, jobVia, order, selectJob, waypoint } from '../src/games/chopperValley/jobs.ts'
import { bagAction } from '../src/games/chopperValley/supplies.ts'
import { boardGoal, firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'
import { trackedJobs } from '../src/games/chopperValley/trackedJobs.ts'

function shift(number) {
  let data = JSON.stringify({ morning: { ...firstMorning(), number } })
  const store = { getItem: () => data, setItem: (_, value) => { data = value } }
  const load = () => workingSession(store)
  const session = load()
  session.flight.time = 3
  return { session, load, store }
}

function finish(f, index) {
  const job = f.day.jobs[index]
  settle(f.day, job, order(job).fare, f.time, order(job).title)
}

test('every morning waits for the board, even beyond the usual radio delay', () => {
  for (let number = 1; number <= 12; number++) {
    const { session } = shift(number)
    const f = session.flight
    f.time += 90
    session.tick(neutral(), 0)
    assert.equal(f.day.selected, -1)
    assert.equal(f.day.transmission, undefined)
    assert.equal(f.day.radioAt, undefined)
    assert.ok(f.day.jobs.every(job => job.offer && !job.rescue))
    assert.ok(f.day.jobs.every(j => j.offer))
    assert.equal(f.cargo, null)
    assert.equal(jobSite(f), -1)
    assert.equal(waypoint(f), undefined)
    assert.ok(boardGoal(f))
  }
})

test('reading and dismissing an offer never starts its route, collection or script', () => {
  const { session, load } = shift(1)
  session.board('open')
  const reopened = load()
  const f = reopened.flight
  assert.equal(f.day.selected, -1)
  assert.equal(jobSite(f), -1)
  assert.equal(jobVia(f), undefined)
  assert.equal(waypoint(f), undefined)
  assert.equal(jobGoal(f), undefined)
  assert.ok(boardGoal(f))
  assert.ok(f.day.jobs.every(j => j.offer))
  assert.equal(f.day.jobs.find(j => j.offer === 'board').id, 'relay')
  Object.assign(f.pilot, { x: f.kit.x - 0.5, y: f.kit.y, z: f.kit.z })
  f.rooms.resume(f, 0)
  assert.equal(bagAction(f), undefined)
  finish(f, 0)
  assert.equal(f.day.earnings, 0)
  assert.equal(reopened.board(0), true)
  assert.equal(boardGoal(f), undefined)
  assert.equal(bagAction(f), 'pick')
  const saved = load().flight
  assert.equal(saved.day.selected, 0)
  assert.ok(saved.kit.shelf && saved.kit.place === 'ground')
  assert.equal(jobSite(saved), 0)
})

test('an unaccepted fare remains on offer after a delivery, even across a reload', () => {
  const { session, load } = shift(3)
  const f = session.flight
  session.board('open')
  assert.equal(f.cargo, null)
  assert.equal(booked(f, 'sylvie'), false)
  assert.ok(session.board(1))
  assert.equal(booked(f, 'sylvie'), false)
  f.cargo.delivered = true
  checkJobs(f)
  assert.equal(f.day.selected, -1)
  assert.equal(f.day.finished, null)
  assert.equal(bonus(f.day), 0)
  assert.equal(session.board(1), false)
  session.save()
  const next = load()
  assert.equal(next.flight.day.selected, -1)
  assert.equal(next.flight.day.jobs[0].offer, 'board')
  assert.ok(next.board(0))
  assert.ok(booked(next.flight, 'sylvie'))
  assert.equal(next.flight.cargo.delivered, true)
  finish(next.flight, 0)
  assert.ok(bonus(next.flight.day) > 0)
  assert.equal(next.restart().day.selected, -1)
})

test('switching between accepted fares keeps the passenger, route progress and original load', () => {
  const { session } = shift(3)
  session.board('open')
  session.board(0)
  const f = session.flight
  const guest = f.staff.find(a => a.profile.id === 'sylvie')
  const trip = guest.trip
  f.day.jobs[0].visits = 1
  session.board(1)
  const load = f.cargo
  session.board(0)
  session.board(1)
  assert.equal(f.cargo, load)
  assert.equal(guest.trip, trip)
  finish(f, 1)
  assert.equal(f.day.selected, 0)
  assert.equal(f.day.jobs[0].visits, 1)
})

test('two live routes keep their letters, cargo, and distinct objectives across focus changes and reload', () => {
  const { session, load } = shift(3)
  session.board('open')
  session.board(0)
  assert.equal(trackedJobs(session.flight), undefined)
  session.board(1)
  const project = f => trackedJobs(f).map(({ slot, focused, site }) => [slot, focused, site.name])
  assert.deepEqual(project(session.flight), [['A', false, 'Town green'], ['B', true, 'Mill yard']])
  const next = load()
  assert.deepEqual(project(next.flight), project(session.flight))
  next.board(0)
  const f = next.flight
  assert.deepEqual(project(f), [['A', true, 'Town green'], ['B', false, 'Mill yard']])
  assert.match(trackedJobs(f)[0].hint, /Sylvie/)
  assert.match(trackedJobs(f)[1].hint, /generator/)
  Object.assign(f.cargo, { x: f.cargo.to.x, y: f.cargo.to.y })
  assert.deepEqual(project(f), [['A', true, 'Town green'], ['B', false, 'Logging camp']])
  finish(f, 0)
  assert.equal(f.day.selected, 1)
  assert.equal(trackedJobs(f), undefined)
})

test('a timed dispatch call persists, leaves the current job alone and starts only on response', () => {
  const { session, load } = shift(2)
  const { day } = session.flight
  assert.equal(session.board(1), false)
  assert.equal(day.radioAt, undefined)
  session.board('open')
  const when = day.radioAt
  session.board(0)
  session.flight.time = when - 1
  session.board('open')
  assert.equal(day.radioAt, when)
  const pilot = load()
  for (let i = 0; i < 64; i++) pilot.tick(neutral(), 0)
  const called = load()
  const f = called.flight
  assert.equal(f.day.selected, 0)
  assert.equal(f.day.jobs[1].offer, 'radio')
  assert.equal(f.day.jobs[1].rescue, undefined)
  assert.equal(f.staff.find(p => p.profile.id === 'lucia').injury, undefined)
  assert.equal(f.day.jobs.filter(j => !j.offer).length, 1)
  called.board('open')
  assert.equal(f.day.radioAt, undefined)
  assert.ok(called.board(1))
  const patient = f.day.jobs[1].rescue
  assert.equal(patient.stage, 'search')
  assert.equal(patient.id, 'lucia')
  assert.ok(called.board(0))
  assert.ok(called.board(1))
  assert.equal(f.day.jobs[1].rescue, patient)
  const saved = load().flight
  assert.equal(saved.day.selected, 1)
  assert.equal(saved.day.jobs[1].rescue.id, 'lucia')
  assert.equal(saved.day.jobs[1].offer, undefined)
})

test('an incoming freight call cannot turn a bag in the pilot’s hands into a parcel', () => {
  const f = startDay(firstMorning(), false, [
    { id: 'crag', offer: 'board' },
    { id: 'relay', offer: 'standby', call: { id: 'relay', when: 'accepted', after: 'crag' } },
  ])
  f.time = 3
  Object.assign(f.pilot, { x: f.kit.x - 0.5, y: f.kit.y, z: f.kit.z })
  f.rooms.resume(f, 0)
  checkBoard(f.day, f.time)
  assert.equal(f.kit.freight, null)
  assert.equal(bagAction(f), undefined)
  assert.ok(selectJob(f, 0))
  assert.equal(f.day.transmission, 'relay')
  assert.equal(f.day.selected, 0)
  assert.equal(bagAction(f), undefined)
  assert.ok(selectJob(f, 1))
  assert.equal(f.kit.freight, 'relay')
  assert.equal(bagAction(f), 'pick')
})

test('a pre-board save keeps an active passenger and load until the next morning', () => {
  const { session, store, load } = shift(3)
  session.board('open')
  session.board(0)
  session.board(1)
  const previous = JSON.parse(store.getItem())
  delete previous.state.day.checkedIn
  for (const job of previous.state.day.jobs) {
    job.terms.fare = job.agreed
    delete job.agreed
  }
  store.setItem(null, JSON.stringify(previous))
  const resumed = load()
  assert.equal(resumed.resumed, true)
  assert.equal(resumed.flight.day.selected, 1)
  assert.equal(booked(resumed.flight, 'sylvie'), true)
  assert.ok(resumed.flight.cargo)
  assert.equal(resumed.sleep().day.selected, -1)
  assert.equal(resumed.flight.day.morning.number, 4)
})

test('dispatch calls at check-in on rescue mornings and after a quick first delivery on mixed days', () => {
  for (const number of [5, 10, 12]) {
    const { session } = shift(number)
    const f = session.flight
    const call = f.day.jobs.find(job => order(job).call)
    assert.equal(call.offer, 'standby')
    assert.equal(call.rescue, undefined)
    assert.ok(boardGoal(f))
    session.board('open')
    if (number === 12) {
      assert.equal(call.offer, 'standby')
      session.board(0)
      finish(f, 0)
    }
    assert.equal(call.offer, 'radio')
    assert.equal(boardGoal(f), undefined)
    assert.equal(f.day.selected, -1)
    assert.equal(f.day.finished, null)
    assert.equal(f.day.radioAt, undefined)
    assert.ok(session.board(f.day.jobs.indexOf(call)))
    assert.equal(call.rescue.stage, 'search')
    const followUp = f.day.jobs.find(job => job.call?.after === call.id)
    assert.equal(followUp.offer, 'standby')
    finish(f, f.day.selected)
    assert.equal(followUp.offer, 'radio')
    assert.equal(f.day.selected, -1)
    assert.equal(booked(f, order(followUp).client), false)
  }
})
