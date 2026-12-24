import assert from 'node:assert/strict'
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { appearances } from '../src/games/chopperValley/cast.ts'
import { checkBoard } from '../src/games/chopperValley/daybook.ts'
import { order, passengerNames, selectJob, jobSites } from '../src/games/chopperValley/jobs.ts'
import { bathhouseDoor } from '../src/games/chopperValley/lostTimber.ts'
import { directory, people, profileFor } from '../src/games/chopperValley/residents.ts'
import { newSummer, seasonLength } from '../src/games/chopperValley/season.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { occupant, visitors } from '../src/games/chopperValley/visitors.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'

function morning(number, seed = 7) {
  const season = newSummer(seed)
  season.plan = summerPlan(season, number)
  return { ...firstMorning(), number, season }
}

test('visitors have their own faces, reservations, bookings and clear pickup spots', () => {
  assert.equal(seasonLength, 60)
  assert.equal(new Set(directory.map(a => a.id)).size, directory.length)
  for (const [id, guest] of Object.entries(visitors)) {
    assert.equal(appearances[id].jacket, guest.jacket)
    assert.equal(profileFor(id).home, profileFor(guest.lodging).home)
  }
  for (let seed = 0; seed < 40; seed++) {
    const first = new Set(), late = new Set(), seen = new Set(), booked = new Set()
    for (let date = 1; date <= seasonLength; date++) {
      const present = new Set(people.map(p => occupant(p.id, date)))
      assert.equal(present.size, people.length)
      const spots = new Set()
      for (const job of summerPlan(newSummer(seed), date).jobs) {
        const task = order(job)
        const id = job.id
        if (date <= 30) first.add(id)
        else if (!first.has(id)) late.add(id)
        for (const who of [...task.party, ...(task.contacts ?? []).map(c => c.person)]) {
          assert.ok(present.has(who), date + ' · ' + id + ' · ' + who)
          seen.add(who)
        }
        if (task.kind === 'passenger' && (!task.call || task.call === 'medevac')) {
          const spot = task.from + task.side
          assert.ok(!spots.has(spot), date + ' · ' + spot)
          spots.add(spot)
        }
        if (job.priority === 'rescue') continue
        for (const who of task.party) booked.add(who)
      }
    }
    for (const id in visitors) assert.ok(seen.has(id) && booked.has(id), id)
    assert.ok(late.size >= 25)
  }
})

test('both guests walk from their hotel rooms to the green, survive reload and leave after checkout', () => {
  const store = {
    data: JSON.stringify({ morning: morning(15) }),
    getItem() { return this.data },
    setItem(key, value) { this.data = value },
  }
  const session = summerSession(store)
  const f = session.flight
  const hotel = profileFor('iris').home.lot
  assert.deepEqual(f.staff.filter(a => a.trip.inside === hotel && a.profile.visitor).map(a => a.profile.id).sort(), ['cal', 'iris'])
  assert.ok(!f.staff.some(a => ['sylvie', 'robin'].includes(a.profile.id)))
  checkBoard(f.day, 3)
  assert.ok(selectJob(f, 1))
  const guests = f.staff.filter(a => ['iris', 'cal'].includes(a.profile.id))
  const green = jobSites().find(s => s.name === 'Town green')
  for (let i = 0; i < 180 * 60 && guests.some(a => a.trip.next < a.trip.path.length); i++) {
    f.time += 1 / 60
    updateStaff(f, 1 / 60)
  }
  for (const a of guests) assert.ok(Math.hypot(a.x - green.x, a.y - green.y) < 9, a.profile.id)
  session.save()
  const resumed = summerSession(store)
  assert.equal(resumed.warning, '')
  assert.match(passengerNames(resumed.flight.day.jobs[1]), /Iris Holt.*Cal Holt/)
  for (const a of guests) {
    const saved = resumed.flight.staff.find(p => p.profile.id === a.profile.id)
    assert.equal(saved.index, a.index)
    assert.equal(saved.x, a.x)
  }
  const next = startDay(morning(18))
  assert.ok(!next.staff.some(p => ['cal', 'iris'].includes(p.profile.id)))
  assert.ok(next.staff.some(a => a.profile.id === 'ellis'))
  assert.ok(startDay(morning(24)).staff.some(a => a.profile.id === 'robin'))
})

test('every new passenger reaches the correct side of the pickup with their party', () => {
  const checked = new Set()
  for (let seed = 0; seed < 32; seed++) {
    for (let date = 12; date < seasonLength; date++) {
      const start = morning(date, seed)
      for (const [index, row] of start.season.plan.jobs.entries()) {
        const task = order(row)
        if (task.kind !== 'passenger' || task.call || !task.party.some(id => id in visitors) || checked.has(row.id)) continue
        checked.add(row.id)
        const f = startDay(start)
        checkBoard(f.day, 3)
        assert.ok(selectJob(f, index), row.id)
        const group = task.party.map(id => f.staff.find(p => p.profile.id === id))
        const pad = jobSites().find(p => p.name === task.from)
        for (let i = 0; i < 180 * 60 && group.some(a => a.trip.next < a.trip.path.length || a.speed); i++) {
          f.time += 1 / 60
          updateStaff(f, 1 / 60)
        }
        for (const [i, guest] of group.entries()) {
          if (row.id === 'plant-press') {
            assert.ok(Math.hypot(guest.x - bathhouseDoor.x, guest.y - bathhouseDoor.y, guest.z - bathhouseDoor.z) < .1,
              'Ines at the bathhouse')
            continue
          }
          assert.ok(Math.hypot(guest.x - pad.x - 7.5 * task.side, guest.y - pad.y + i * 1.6, guest.z - pad.z) < .1,
            date + ' · ' + guest.profile.name + ' at ' + task.from)
        }
      }
    }
  }
  assert.ok(checked.size >= 30)
})

test('the cousins, the wedding guests, the botanist and the stargazer have rides back', () => {
  for (const [day, away, home] of [[35, 'bell-cabin', 'bell-home'], [43, 'wedding-boat', 'honeymoon'],
    [47, 'fern-book', 'plant-press'], [55, 'star-party', 'star-home']]) {
    const out = morning(day).season.plan.jobs.find(j => j.id === away)
    const back = morning(day + 1).season.plan.jobs.find(j => j.id === home)
    assert.equal(out.priority, 'duty')
    assert.equal(back.priority, 'duty')
    if (day === 47) assert.deepEqual([out.terms.to, back.terms.from], ['Lost Timber', 'Hot springs'])
    else assert.equal(out.terms.to, back.terms.from)
    assert.deepEqual(new Set(order(out).party), new Set(order(back).party))
  }
})
