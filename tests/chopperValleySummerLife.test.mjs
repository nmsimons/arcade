import assert from 'node:assert/strict'
import test from 'node:test'
import { firstMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { newSummer, settleSummer } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { checkJobs, selectJob, waitHere, jobSites } from '../src/games/chopperValley/jobs.ts'
import { checkBoard, updateRadio } from '../src/games/chopperValley/daybook.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { updateParking } from '../src/games/chopperValley/parking.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { requestFor } from '../src/games/chopperValley/story/runtime.ts'
import { onHold, orderBlock, orderPrice } from '../src/games/chopperValley/extraWork.ts'
import { handleMark, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'

function morning(number, seed = 7) {
  const season = newSummer(seed)
  season.plan = summerPlan(season, number)
  return startDay({ ...firstMorning(), number, season })
}
const person = (f, id) => f.staff.find(a => a.profile.id === id)
function walk(f, seconds) {
  for (let i = 0; i < seconds * 60; i++) {
    f.time += 1 / 60
    if (f.parking.mask) updateParking(f, 1 / 60)
    updateStaff(f, 1 / 60)
  }
}
function land(f, j) {
  const site = jobSites().find(s => s.name === j.terms.to)
  waitHere(person(f, j.terms.client), { ...site, x: site.x + 1.8 }, 0, '')
  j.aboard = true
  j.transport = 'helicopter'
  checkJobs(f)
  assert.ok(j.paid)
}

test('all thirteen calls have a different patient. Every away booking with a promised return has one', () => {
  for (let seed = 0; seed < 32; seed++) {
    const s = newSummer(seed)
    const patients = new Set()
    const ids = n => summerPlan(s, n).jobs.map(j => j.id)
    for (let date = 1; date <= 200; date++) {
      for (const j of summerPlan(s, date).jobs) {
        if (j.id === 'survey') {
          const two = j.terms.request.includes('two nights')
          if (two) assert.ok(summerPlan(s, date + 1).part)
          assert.ok(ids(date + (two ? 2 : 1)).includes('gauge-home'), date)
        }
        if (j.id === 'rounds') assert.ok(ids(date + 1).includes('clinic'), date)
        if (j.id === 'boat-out') assert.ok(ids(date + 1).includes('boat-home'), date)
        if (j.id === 'crag')
          assert.ok(ids(date + 2).includes('return') || ids(date + 4).includes('last-step'), date)
        if (j.id === 'watch') assert.ok(ids(date + 1).some(id => id === 'relief' || id === 'last-watch'))
        if (j.priority === 'rescue' && date <= 60) {
          assert.ok(!patients.has(j.terms.client))
          patients.add(j.terms.client)
          assert.notEqual(j.terms.contacts[0].person, j.terms.client)
        }
      }
    }
    assert.equal(patients.size, 13)
  }
})

test('radio briefs remember a recent visit without putting an old hiker in a new accident', () => {
  function request(date, id, memories) {
    const { terms } = summerPlan(newSummer(7), date).jobs.find(j => j.id === id)
    return requestFor(story, date, id, memories, terms)
  }
  assert.match(request(2, 'crag', { bo: { helped: { 'spare-seat': 1 } } }), /Bo’s got Doug thinking about a lift home/)
  const doug = { helped: { crag: 21 } }
  assert.doesNotMatch(request(23, 'return', { doug }), /rope you flew/)
  doug.visited = { crag: 21 }
  assert.match(request(23, 'return', { doug }), /rope you flew/)
  const robin = { helped: { hiking: 9 }, visited: { hiking: 9 } }
  assert.doesNotMatch(request(24, 'ledge', { robin }), /pencilled/)
  robin.visited.hiking = robin.helped.hiking = 66
  assert.doesNotMatch(request(46, 'ledge', { robin }), /Robin/)
})

for (const date of [6, 18]) test('day ' + date + ' · Fran waits upstairs for Nate, then he climbs up while she heads to the clearing', () => {
  const f = morning(date)
  checkBoard(f.day, 2)
  selectJob(f, 0)
  const fran = person(f, 'fran'), nate = person(f, 'nate')
  walk(f, 40)
  assert.equal(fran.trip.motion, 'radio')
  assert.ok(fran.z > 50)
  land(f, f.day.jobs[0])
  assert.ok(selectJob(f, f.day.jobs.findIndex(j => j.id === 'smoke-test')))
  walk(f, 41)
  assert.equal(fran.z, 42)
  assert.equal(fran.trip.next, fran.trip.path.length)
  assert.ok(nate.z > 50)
  assert.equal(nate.trip.motion, 'watch')
  const rest = morning(20)
  assert.ok(person(rest, 'fran').z > 50 && person(rest, 'nate').z < 1)
})

test('on the last evening the logbook reaches the table. The pair keep talking through dusk', () => {
  const f = morning(60)
  checkBoard(f.day, 2)
  selectJob(f, 0)
  const fran = person(f, 'fran'), nate = person(f, 'nate')
  walk(f, 30)
  assert.equal(nate.z, 42)
  assert.equal(fran.trip.company, 'waiting')
  land(f, f.day.jobs[0])
  for (const period of ['afternoon', 'evening']) {
    if (period === 'evening') f.day.dusk = f.time
    walk(f, 45)
    const gap = Math.hypot(fran.x - nate.x, fran.y - nate.y)
    assert.ok(gap > 1 && gap < 2)
    for (const a of [fran, nate]) {
      assert.equal(a.trip.period, period)
      assert.equal(a.trip.company, 'present')
      assert.equal(a.trip.path.length, a.trip.next)
    }
  }
})

test('the radio leaves a booked pickup available until the pilot accepts the rescue', () => {
  const f = morning(2)
  f.time = 3
  checkBoard(f.day, f.time)
  assert.ok(selectJob(f, 0))
  const j = f.day.jobs[0]
  const p = person(f, j.terms.client)
  Object.assign(f.pilot, { x: p.x + 1, y: p.y, z: p.z })
  f.rooms.resume(f, 0)
  assert.equal(passengerAction(f)?.booking, j)
  f.day.invitation = { id: j.id, retry: 360 }
  assert.match(orderBlock(f, 'rack'), /handoff/)
  delete f.day.invitation
  updateRadio(f.day, 90)
  stepDay(f, neutral(), 0)
  assert.equal(f.day.selected, 0)
  assert.equal(passengerAction(f)?.booking, j)
  f.day.invitation = { id: j.id, retry: 360 }
  assert.match(orderBlock(f, 'rack'), /rescue/)
  assert.ok(selectJob(f, 1))
  assert.equal(onHold(f, j), false)
  delete f.day.invitation
  assert.equal(onHold(f, j), true)
  assert.ok(!passengerAction(f)?.booking)
  stepDay(f, neutral(), 0)
  assert.equal(f.day.selected, 1)
})

test('the Day 2 board points out the ridge and leaves Lucia’s call to the radio', () => {
  const { note } = morning(2).day.morning.season.plan
  assert.match(note, /ridge/)
  assert.doesNotMatch(note, /Lucia/)
})

test('Day 2 lets Doug board at Town green as Lucia calls and ride with her from Canyon camp', () => {
  const f = morning(2)
  f.time = 6
  checkBoard(f.day, f.time)
  selectJob(f, 0)
  const [fare, rescue] = f.day.jobs
  const tick = (n, action = false) => {
    for (let i = 0; i < n; i++) stepDay(f, { ...neutral(), action: action && !i }, 0)
  }
  const place = ({ x, y, z = 0, yaw = 0 }) => {
    Object.assign(f.pilot, { x, y, z, yaw, mode: 'walking', focus: 1, vx: 0, vy: 0 })
    f.rooms.resume(f, 0)
    stand(f.pilot)
  }
  for (const job of [fare, rescue]) {
    const { x, y, z } = jobSites().find(s => s.name === job.terms.from)
    Object.assign(f, { x, y, z, grounded: true, yaw: -Math.PI / 2 })
    const a = person(f, job.terms.client)
    // Stage arrival at the pad after the walk from town or the pier.
    waitHere(a, { x: x + 7, y, z }, Math.PI, 'Waiting')
    if (job === rescue) job.rescue.stage = 'pickup'
    place({ x: x + 8, y, z })
    if (job === fare) {
      f.time += 46
      tick(2)
      assert.equal(rescue.offer, 'radio')
      assert.equal(passengerAction(f)?.booking, fare)
    }
    assert.equal(passengerAction(f)?.person, a)
    tick(1, true)
    if (job === fare) assert.ok(selectJob(f, 1))
    assert.equal(onHold(f, fare), false)
    place({ x: x + 6, y: y - 3, z })
    tick(600)
    const guest = f.riders.find(r => r.person === a)
    assert.equal(guest?.mode, 'waiting')
    const door = handleMark(f, guest.side)
    place(door)
    tick(290, true)
    assert.equal(guest.mode, 'riding')
    tick(90, true)
    Object.assign(f.pilot, { mode: 'seated', focus: 0 })
    Object.assign(f, { grounded: false, z: 40 })
    checkJobs(f)
  }
  assert.deepEqual(f.riders.map(r => r.person.profile.id), ['doug', 'lucia'])
  assert.ok(fare.aboard && rescue.aboard)
})

test('the hotel gets only paid shots and keeps the best of them', () => {
  const { day } = morning(3)
  const orders = day.shift.orders
  const image = 'data:image/jpeg;base64,/9j/CA=='
  orders.prints = [{ id: 'lookout', image, at: 10, score: 90 }]
  assert.equal(settleSummer(day, {}).postcard, undefined)
  assert.equal(settleSummer(day, {}).prints, 0)
  orders.prints.push({ id: 'dam', image, at: 50, score: 94 })
  orders.receipts.push({ order: 'photos', cents: orderPrice.photos })
  const s = settleSummer(day, {})
  assert.deepEqual(s.postcard, { ...orders.prints[1], day: 3 })
  assert.equal(s.prints, 2)
})
