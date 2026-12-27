import { converse, startConversation } from '../src/games/chopperValley/conversation.ts'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { cabinClearing, neighbours } from '../src/games/chopperValley/district.ts'
import { breadPrompt, breadStop, carryingTrays } from '../src/games/chopperValley/bread.ts'
import { breadStops, breadDone, collectKeepsakes, summerLetters, winterTalk } from '../src/games/chopperValley/summerStories.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { lastStop } from '../src/games/chopperValley/lastRoad.ts'
import { ballRadius } from '../src/games/chopperValley/ballContact.ts'
import { cargoOpening } from '../src/games/chopperValley/supplies.ts'
import { acknowledgement } from '../src/games/chopperValley/summerDispatch.ts'
import { practiceSession, saveKey, summerSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { firstMorning, startDay, stepDay, bedtimeBlocker, tomorrow, atDesk } from '../src/games/chopperValley/workingDay.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { shiftHint, shiftMark, visitingFriends } from '../src/games/chopperValley/shiftGuide.ts'
import { newSummer, statement, purchasePrice, workShare, seasonLength } from '../src/games/chopperValley/season.ts'
import { exchange, stepExchanges } from '../src/games/chopperValley/exchanges.ts'
import { activeCall, acceptOffer, balance, bonus, checkBoard, checkFlight, fines, fuelBill, phaseOfDay, settle, takeHome, updateRadio, wakeTime } from '../src/games/chopperValley/daybook.ts'
import { jobGoal, jobSites, order, selectJob } from '../src/games/chopperValley/jobs.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { handToBo, mechanic } from '../src/games/chopperValley/maintenance.ts'
import { groundPower, powerHint, updateFuel } from '../src/games/chopperValley/engine.ts'
import { filler } from '../src/games/chopperValley/hose.ts'
import { fuelCredit, helpAction, roadManifest, stepManifest, reconcileFuel } from '../src/games/chopperValley/dispatchHelp.ts'
import { serviceFor, party } from '../src/games/chopperValley/story/schema.ts'
import { closeBooking, startOrder, stepOrder } from '../src/games/chopperValley/extraWork.ts'
import { missionRows, trackedJobs } from '../src/games/chopperValley/trackedJobs.ts'
import { instruments } from '../src/games/chopperValley/hud.ts'
import { behind, framing, nextZoom } from '../src/games/chopperValley/view.ts'

function morning(number, changes = {}, seed = 7) {
  const season = { ...newSummer(seed), ...changes }
  season.plan = summerPlan(season, number)
  return { ...firstMorning(), number, season }
}
function storage(initial) {
  return {
    value: initial && JSON.stringify({ morning: initial }),
    getItem(k) { assert.equal(k, saveKey); return this.value ?? null },
    setItem(k, data) {
      assert.equal(k, saveKey)
      if (this.blocked) throw Error('quota')
      this.value = data
    },
  }
}
function atBed(f) {
  f.time = Math.max(f.time, 3)
  assert.equal(atDesk(f), 'bed')
}
function finish(f) {
  atBed(f)
  const day = f.day
  checkBoard(day, f.time)
  updateRadio(day, f.time + 500)
  if (day.shift.service) day.shift.service.stage = 'ready'
  for (const job of day.jobs) {
    if (job.overnight && job.offer === 'standby') continue
    if (job.paid || job.closed) continue
    if (job.offer) assert.ok(acceptOffer(day, job, f.time), job.id)
    settle(day, job, job.agreed, f.time, job.id)
  }
  assert.equal(bedtimeBlocker(f), '')
}
test('a saved summer gets revised briefs without repricing or changing an older trip', () => {
  const start = morning(2)
  const [current] = start.season.plan.jobs
  const store = storage(start)
  const session = summerSession(store)
  session.flight.time = 21
  session.board('open')
  session.board(0)
  session.save()
  const save = JSON.parse(store.value)
  for (const [job, other] of [save.morning.season.plan.jobs, save.state.day.jobs]) {
    job.agreed = 12345
    job.terms.request = 'Old request'
    job.terms.briefs[0].request = 'Old follow-up'
    other.terms.from = 'Town green'
    other.terms.request = 'A different trip'
  }
  store.value = JSON.stringify(save)
  const resumed = summerSession(store)
  const { day } = resumed.flight
  assert.equal(day.selected, 0)
  for (const [job, other] of [day.morning.season.plan.jobs, day.jobs]) {
    assert.equal(job.agreed, 12345)
    assert.equal(job.terms.request, current.terms.request)
    assert.deepEqual(job.terms.briefs, current.terms.briefs)
    assert.equal(other.terms.request, 'A different trip')
  }
  resumed.save()
  assert.equal(summerSession(store).flight.day.selected, 0)
})

test('Jo’s bread list is voluntary, survives a break, and frees June without paying out a fare', () => {
  assert.equal(summerSession(storage(morning(44))).board('bread'), false)
  const store = storage(morning(43))
  let s = summerSession(store)
  s.flight.time = 20
  s.board('open')
  assert.ok(s.board('bread'))
  assert.match(shiftHint(s.flight), /Pick up the trays/)
  assert.equal(s.board('ruth'), true)
  assert.equal(breadStop(s.flight), undefined)
  assert.equal(s.board('bread'), true)
  const income = s.flight.day.earnings
  for (const [i, [site, task, id, scene]] of breadStops.entries()) {
    const f = s.flight
    const { x, y, z, label, person } = breadStop(f)
    assert.equal(person.profile.id, id)
    assert.equal(collectKeepsakes(f.day).bread, undefined)
    Object.assign(f.pilot, { x, y, z, mode: 'driving' })
    Object.assign(f.truck, { x, y, z, ready: true, blend: 1, speed: 0 })
    assert.equal(jobGoal(f, f.truck).site.label, label)
    assert.equal(shiftMark(f).pad, site)
    for (let n = 0; n < 340; n++) s.tick(neutral(), 0)
    assert.equal(f.day.shift.bread.stop, i, 'parking alone cannot deliver a tray')
    assert.equal(breadPrompt(f), undefined)
    Object.assign(f.pilot, { mode: 'walking', focus: 1 })
    stand(f.pilot)
    f.rooms.resume(f, 0)
    if (id === 'june') assert.equal(shiftMark(f).door, person.trip.inside)
    Object.assign(f.pilot, { x: person.x - (id === 'june' ? 1.9 : 1.2), y: person.y, z: person.z })
    f.rooms.resume(f, 0)
    assert.equal(shiftMark(f).subject, person)
    assert.equal(breadPrompt(f), task)
    assert.equal(carryingTrays(f), i === 0 ? undefined : i === 4 ? 'empty' : 'full')
    s.tick({ ...neutral(), interact: true }, 0)
    assert.equal(f.day.shift.bread.stop, i + 1)
    assert.equal(f.day.shift.firstWeek.turn.scene, scene)
    assert.equal(f.day.shift.firstWeek.turn.near, id)
    assert.equal(breadPrompt(f), undefined)
    if (i === 1) {
      s = summerSession(store)
      assert.equal(s.flight.day.shift.bread.stop, 2)
    }
  }
  for (let n = 0; n < 400; n++) s.tick(neutral(), 0)
  const { day, staff } = s.flight
  assert.equal(day.earnings, income)
  assert.equal(statement(day).receipt.share, 0)
  assert.equal(day.finished, null)
  assert.ok(breadDone(day))
  assert.equal(s.board('bread'), false)
  assert.equal(staff.find(a => a.profile.id === 'june').trip.path.at(-1).action, 'Reading Jo the delivery list')
  const keepsakes = collectKeepsakes(day)
  assert.ok(keepsakes.bread)
  assert.match(morning(58, { keepsakes }).season.plan.jobs.find(j => j.id === 'two-rolls').terms.request, /note from June/)
  assert.ok(summerLetters({ seed: 7, keepsakes: { ...keepsakes, bridge: true, wedding: true, roll: true } })
    .some(l => l.from === 'June' && l.text.includes('pinned your list')))
})

test('the winter desk waits for each reply and only inks the race card if Jason calls Mina', () => {
  for (const choice of ['quiet', 'eddie', 'mina', 'north']) {
    const store = storage(morning(60, { keepsakes: { mina: 'pinned' } }))
    let s = summerSession(store)
    finish(s.flight)
    s.sleep(false, { confirmLoss: true })
    const talk = () => winterTalk(s.flight.day.shift)
    assert.deepEqual(talk().spoken, [])
    assert.equal(talk().first, dialogue.winter.mail)
    if (choice !== 'quiet') {
      s.winter('reply')
      s = summerSession(store)
      assert.equal(talk().spoken[0].text, dialogue.winter.sheet)
      assert.equal(talk().spoken[0].then, dialogue.winter.invitation)
      assert.equal(talk().next, undefined)
    }
    s.winter(choice === 'north' ? 'north' : 'stay')
    assert.deepEqual(talk().spoken, [])
    assert.equal(talk().first, dialogue.winter.closed)
    const replies = choice === 'north' ? [dialogue.winter.room, dialogue.winter.water] :
      choice === 'quiet' ? [] : [dialogue.winter.newGuy, dialogue.winter.minutes, dialogue.winter.meant]
    for (const text of replies) {
      s.winter('reply')
      s = summerSession(store)
      assert.equal(talk().spoken.at(-1).text, text)
    }
    if (choice === 'north') {
      assert.equal(talk().next, undefined)
      assert.equal(s.flight.day.shift.final.keepsakes.ink, undefined)
      continue
    }
    if (choice === 'mina') {
      assert.equal(talk().next.call, 'Mina')
      s.winter('reply')
      s = summerSession(store)
      assert.equal(talk().spoken.at(-1).then, dialogue.winter.listen)
      assert.equal(talk().next, undefined)
    }
    assert.equal(!!s.winter('morning').day.morning.season.keepsakes.ink, choice === 'mina')
  }
})

test('the winter offer is independent of title and address, and the drive cannot change the answer', () => {
  for (const owned of [false, true]) for (const home of [false, true]) for (const choice of ['stay', 'north']) {
    const store = storage(morning(60, {
      ...(owned && { owned: 55, owing: 0 }),
      ...(home && { cabin: { stage: 'home', roof: 'fixed', stove: 'fixed' } }),
    }))
    const s = summerSession(store)
    finish(s.flight)
    const report = s.sleep(false, { confirmLoss: true }).day.shift.final
    assert.equal(!!report.owned, owned)
    s.winter(choice)
    const saved = store.value
    const resumed = summerSession(store)
    assert.equal(resumed.flight.day.shift.winter.choice, choice)
    resumed.winter(choice === 'stay' ? 'north' : 'stay')
    const f = resumed.winter('drive')
    const goal = lastStop(f)
    assert.equal(goal.label, choice === 'north' ? 'Blackwood Tunnel' : home ? 'Turnoff Cabin' : 'Riverside')
    const x = f.truck.x
    for (let i = 0; i < 90; i++) resumed.tick({ ...neutral(), walk: { throttle: 1, across: 0 } }, 0)
    assert.ok(f.truck.x < x - 1)
    assert.equal(store.value, saved)
    Object.assign(f.truck, { x: goal.x, y: goal.y, z: goal.z, speed: 0 })
    resumed.tick(neutral(), 0)
    const returned = summerSession(store)
    assert.deepEqual(returned.flight.day.shift.winter, { choice, arrived: true })
    assert.deepEqual(returned.flight.day.shift.final.receipt, report.receipt)
    if (choice === 'stay') {
      assert.equal(f.homecoming, 0)
      assert.equal(f.pilot.mode, 'walking')
      assert.equal(f.pepper.ride, undefined)
      assert.equal(cargoOpening(f), 0)
      const savedAtHome = store.value
      const contacts = new Set()
      let previous = f.ball.x
      for (let tick = 0; tick < 248; tick++) {
        resumed.tick(neutral(), 0)
        if (f.ball.x < f.truck.x - 2.07) assert.equal(cargoOpening(f), 1)
        assert.ok(f.ball.x <= previous)
        assert.ok(f.ball.z >= f.truck.z + ballRadius)
        previous = f.ball.x
        contacts.add(f.ball.bounces)
      }
      assert.deepEqual([...contacts], [0, 1, 2])
      assert.equal(f.ball.place, 'ground')
      assert.ok(Math.abs(f.ball.x - f.pilot.feet[0].x - .29) < .02)
      assert.equal(f.ball.y, f.pilot.feet[0].y)
      assert.equal(f.ball.z, f.truck.z + ballRadius)
      assert.ok(f.pepper.gaze > .5)
      if (home) resumed.tick({ ...neutral(), interact: true }, 0)
      else for (let i = 0; i < 110; i++) resumed.tick(neutral(), 0)
      assert.equal(store.value, savedAtHome)
    }
    assert.equal(resumed.onLastDrive, false)
    const tuesday = returned.winter('morning')
    if (choice === 'north') {
      assert.equal(tuesday.day.morning.number, 60)
      continue
    }
    assert.equal(tuesday.day.morning.number, 61)
    assert.deepEqual(tuesday.day.jobs.map(job => job.id), ['registered'])
    assert.equal(tuesday.day.morning.balance, report.receipt.cash)
    const again = summerSession(store)
    finish(again.flight)
    assert.equal(statement(again.flight.day).receipt.workPay, workShare)
    again.sleep()
    const next = summerSession(store).flight.day.morning
    assert.equal(next.number, 62)
    assert.equal(!!next.season.hired, !owned)
    assert.equal(!!next.season.owned, owned)
    assert.equal(next.season.owing, 0)
  }
  for (const name of ['winter', 'winter-hired']) {
    const s = practiceSession(name)
    assert.equal(!!s.flight.day.shift.final.owned, name === 'winter')
    s.winter('stay')
    assert.equal(s.winter('morning').day.morning.number, 61)
  }
})

test('Thursday dinner follows the last watch invitation and the door leads to the real hosts', () => {
  const s = practiceSession('winter-hired')
  s.winter('stay')
  const tuesday = s.winter('morning')
  finish(tuesday)
  const wednesday = s.sleep()
  assert.ok(wednesday.day.shift.off)
  finish(wednesday)
  const thursday = s.sleep()
  thursday.time = 20
  assert.equal(thursday.day.morning.number, 63)
  assert.match(thursday.day.shift.note, /Hart House/)
  assert.equal(shiftMark(thursday).door, neighbours.hart.lot)
  const nate = thursday.staff.find(a => a.profile.id === 'nate')
  assert.equal(nate.trip.inside, neighbours.hart.lot)
  assert.equal(thursday.staff.find(a => a.profile.id === 'fran').trip.inside, neighbours.hart.lot)
  Object.assign(thursday.pilot, { x: nate.x - .6, y: nate.y, z: nate.z })
  thursday.rooms.resume(thursday, 0)
  assert.equal(thursday.staff.find(a => a.profile.id === 'mel').trip.inside, neighbours.hart.lot)
  assert.equal(visitingFriends(thursday), 'dinner')
  assert.equal(shiftMark(thursday), undefined)
  assert.equal(shiftHint(thursday), '')
  assert.ok(startConversation(thursday))
  assert.equal(exchange(thursday).text, 'Nate · ' + dialogue.visit.thursday)
  stepExchanges(thursday, { ...neutral(), reply: true })
  assert.equal(exchange(thursday).text, 'Jason · ' + dialogue.visit.nextWeek)
  thursday.time = exchange(thursday).until
  stepExchanges(thursday, neutral())
  assert.equal(exchange(thursday).text, 'Mel · ' + dialogue.visit.table)
  thursday.time += 4
  converse(thursday, neutral(), false)
  assert.equal(shiftMark(thursday)?.subject, undefined)
})

test('an older winter Friday resumes at the gate without walking through the shed wall', () => {
  const store = storage(morning(64, { winterWeek: true, hired: true, owing: 0 }))
  const s = summerSession(store)
  s.flight.time = 160
  s.save()
  const save = JSON.parse(store.value)
  for (const [id, x, y, count] of [['joy', 49.79, 507.43, 7], ['art', 39.96, 104.18, 54]]) {
    const person = save.state.staff.find(a => a.id === id)
    Object.assign(person, { x, y, z: .075, routeSize: count })
    Object.assign(person.trip, { next: count, level: 0, elapsed: 45, motion: 'list' })
  }
  store.value = JSON.stringify(save)
  const resumed = summerSession(store)
  assert.equal(resumed.flight.time, 160)
  finish(resumed.flight)
  for (let i = 0; i < 720; i++) resumed.tick(neutral(), 0)
  for (const id of ['art', 'joy']) {
    const person = resumed.flight.staff.find(a => a.profile.id === id)
    assert.equal(person.trip.period, 'afternoon')
    assert.equal(person.y, 517.25)
    assert.equal(person.trip.inside, undefined)
    assert.match(person.trip.action, /wire|steady/)
  }
})

test('the first winter weekend leaves the muster gate fixed and keeps the charter on Friday', () => {
  const season = { winterWeek: true, hired: true, owing: 0 }
  const store = storage(morning(64, season))
  const s = summerSession(store), f = s.flight
  const gate = () => f.staff.filter(a => ['art', 'joy'].includes(a.profile.id))
  assert.deepEqual(f.day.jobs.map(j => j.id), ['shears'])
  assert.match(f.day.jobs[0].terms.request, /latch/)
  assert.equal(gate().length, 2)
  assert.ok(gate().every(a => Math.abs(a.y - 517.25) < .01 && a.x < 44))
  assert.match(gate().find(a => a.profile.id === 'joy').trip.action, /wire/)
  finish(f)
  for (let i = 0; i < 720; i++) s.tick(neutral(), 0)
  assert.ok(gate().every(a => a.trip.period === 'afternoon' && Math.abs(a.y - 517.25) < .01))
  s.save()
  assert.equal(summerSession(store).flight.time, f.time)
  const weekend = new Set()
  for (let number = 65; number <= 67; number++) {
    const { day } = s.sleep()
    assert.equal(day.morning.number, number)
    assert.equal(day.jobs.length, 0)
    assert.equal(day.shift.off, true)
    weekend.add(day.morning.season.plan.title)
    finish(s.flight)
  }
  assert.equal(weekend.size, 3)
  assert.equal(s.sleep().day.morning.season.winterWeek, undefined)
  const owner = { winterWeek: true, owned: 60, owing: 0, charter: { booked: 60, date: 64, id: 'hot-connection' } }
  assert.deepEqual(morning(64, owner).season.plan.jobs.map(j => j.id), ['shears', 'hot-connection'])
})

test('a fresh player opens a summer, an existing pilot keeps the old terms and practice is independent', () => {
  const fresh = summerSession(storage())
  assert.equal(fresh.flight.day.morning.season.owing, purchasePrice)
  const old = { ...firstMorning(), number: 63, balance: -3400 }
  const legacy = summerSession(storage(old))
  assert.deepEqual(legacy.flight.day.morning, old)
  assert.equal(legacy.flight.day.shift, undefined)
  assert.equal(legacy.newGame(), undefined)
  assert.equal(legacy.flight.day.morning.number, 1)
  assert.equal(legacy.flight.day.morning.season.owing, purchasePrice)
})

test('across 40 summers each booking has its ride, handoff, crew, prerequisite and fair quote', () => {
  const schedules = new Set()
  for (let seed = 0; seed < 40; seed++) {
    const s = newSummer(seed)
    const counts = { night: 0, calls: 0, off: 0, parts: 0 }
    const breaks = new Set()
    const sequence = []
    for (let date = 1; date <= 164; date++) {
      const plan = summerPlan(s, date)
      const ids = plan.jobs.map(j => j.id)
      assert.equal(new Set(ids).size, ids.length)
      const passengers = plan.jobs.filter(j => j.terms.side).flatMap(j => party(j.terms))
      assert.equal(new Set(passengers).size, passengers.length, date + ' · ' + ids)
      assert.equal(plan.jobs.length === 0, !!plan.off)
      assert.ok(plan.jobs.filter(j => j.terms.parcel).length + Number(!!plan.part) <= 1)
      for (const job of plan.jobs) {
        if (job.call?.after) assert.ok(ids.includes(job.call.after))
        if (job.priority === 'rescue') {
          assert.equal(serviceFor(job.terms), 'rescue')
          assert.ok(!passengers.includes('sal') && !plan.part)
        }
        if (job.holiday) assert.equal(serviceFor(job.terms), 'flight')
        assert.ok(job.agreed > 0 && Number.isInteger(job.agreed))
      }
      if (date > seasonLength) continue
      if (plan.off) {
        counts.off++
        breaks.add(plan.title)
      }
      if (plan.part) counts.parts++
      if (plan.jobs.some(j => j.priority === 'rescue')) counts.calls++
      if (plan.clock) counts.night++
      if (date === 3) assert.equal(plan.jobs[0].agreed, 47900)
      if (date === seasonLength) assert.deepEqual(ids, ['last-watch'])
      // Some summers change the route the same passenger asks for. Count
      // actual stops, without counting differences in prices or weather.
      sequence.push(plan.jobs.map(j => [j.id, ...j.terms.sights ?? []].join('/')).join(' '))
    }
    assert.deepEqual(counts, { night: 4, calls: 15, off: 5, parts: 2 })
    assert.equal(breaks.size, counts.off)
    schedules.add(sequence.join('|'))
  }
  assert.ok(schedules.size >= 35)
})

test('a clear morning can be slept through, watched into night or used for exploration, with no free share', () => {
  const store = storage(morning(10))
  const session = summerSession(store)
  const f = session.flight
  atBed(f)
  stepDay(f, neutral(), 0)
  assert.equal(f.day.jobs.length, 0)
  assert.equal(statement(f.day).receipt.share, 0)
  assert.equal(bonus(f.day), 0)
  assert.equal(bedtimeBlocker(f), '')
  session.save()
  assert.equal(summerSession(store).flight.day.shift.off, true)
  f.time = wakeTime + 719
  stepDay(f, neutral(), 0)
  assert.equal(f.day.dusk, null)
  f.time += 1
  stepDay(f, neutral(), 0)
  assert.equal(phaseOfDay(f.day, f.time), 'Dusk')
  assert.equal(phaseOfDay(f.day, f.time + 89), 'Dusk')
  assert.equal(phaseOfDay(f.day, f.time + 90), 'Night')
  for (const advance of [false, true]) {
    const other = summerSession(storage(morning(10)))
    atBed(other.flight)
    if (advance) assert.ok(other.board('sunset'))
    const tomorrow = other.sleep()
    assert.equal(tomorrow.day.morning.number, 11)
    assert.equal(tomorrow.day.morning.season.owing, purchasePrice)
  }
})

test('Omar waits for Jason after dark and remembers only a spoken reply on the return flight', () => {
  for (const choice of ['sleep', 'walk', 'quiet', 'answer']) {
    const store = storage(morning(55, choice === 'answer' ? { cabin: { stage: 'home', roof: 'fixed', stove: 'fixed' } } : {}))
    let session = summerSession(store)
    assert.equal(session.board('stars'), false)
    finish(session.flight)
    if (choice !== 'sleep') {
      session.flight.time += 12
      if (choice === 'quiet') assert.ok(session.board('sunset'))
      assert.ok(session.board('stars'))
      assert.equal(phaseOfDay(session.flight.day, session.flight.time), 'Night')
      for (let i = 0; i < 185; i++) session.tick(neutral(), 0)
      session.save()
      session = summerSession(store)
      const f = session.flight
      assert.equal(exchange(f)?.text, 'Omar · ' + dialogue.stars.first)
      assert.ok(exchange(f)?.reply)
      if (choice === 'walk') {
        session.tick({ ...neutral(), walk: { x: 1, y: 0 } }, 0)
        assert.equal(f.day.shift.skywatch, undefined)
        assert.equal(exchange(f), undefined)
      } else {
        if (choice === 'answer') {
          // Leave it until the end of the reply window. The second meteor
          // should still follow Omar's answer, even for a late tap.
          f.time = exchange(f).until - .15
          session.tick({ ...neutral(), reply: true }, 0)
          assert.equal(exchange(f)?.text, 'Jason · ' + dialogue.stars.howLong)
          f.time = exchange(f).until
          session.tick(neutral(), 0)
          assert.equal(exchange(f)?.text, 'Omar · ' + dialogue.stars.next)
          assert.ok(f.day.shift.skywatch.next > exchange(f).until)
        }
        f.time = f.day.shift.skywatch.next + 4
        session.tick(neutral(), 0)
        assert.equal(f.day.shift.skywatch, undefined)
        assert.equal(exchange(f), undefined)
      }
      assert.equal(session.board('stars'), false)
    }
    const next = session.sleep()
    assert.equal(next.day.morning.number, 56)
    assert.equal(!!next.day.morning.season.keepsakes.wish, choice === 'answer')
    const f = summerSession(store).flight
    f.time = 24
    const j = f.day.jobs.find(j => j.id === 'star-home')
    f.day.selected = f.day.jobs.indexOf(j)
    Object.assign(j, { offer: undefined, aboard: true })
    f.riders.push({ person: f.staff.find(p => p.profile.id === 'omar'), mode: 'riding' })
    f.pilot.mode = 'seated'
    f.grounded = false
    f.z += 40
    stepExchanges(f, neutral())
    assert.equal(exchange(f)?.text, choice === 'answer' ? 'Omar · ' + dialogue.stars.seventeen : undefined)
    assert.equal(collectKeepsakes(f.day).wish, undefined)
  }
})

test('daylight waits for ordinary work and a two-minute break after returning, even on a long day', () => {
  const f = startDay(morning(1))
  f.time = 3600
  stepDay(f, neutral(), 0)
  assert.equal(f.day.dusk, null)
  finish(f)
  stepDay(f, neutral(), 0)
  const home = f.day.shift.homeAt
  assert.ok(home > 3600)
  f.time = home + 119
  stepDay(f, neutral(), 0)
  assert.equal(f.day.dusk, null)
  f.time = home + 120
  stepDay(f, neutral(), 0)
  assert.ok(f.day.dusk)
  assert.equal(statement(f.day).receipt.share, workShare)
})

test('a rescue alarm leaves the parked SUV light switch alone, including after a reload', () => {
  for (const headlights of [false, true]) {
    const store = storage(morning(57))
    const session = summerSession(store)
    finish(session.flight)
    session.flight.truck.headlights = headlights
    const night = session.sleep()
    assert.ok(night.day.shift.alarm)
    assert.equal(night.truck.headlights, headlights)
    assert.equal(summerSession(store).flight.truck.headlights, headlights)
  }
})

test('a night call interrupts sleep on the same date, survives reload and pays the share once', () => {
  for (const date of [17, 42, 54, 57]) {
    const store = storage(morning(date))
    const session = summerSession(store)
    const before = session.flight
    finish(before)
    assert.ok(!activeCall(before.day))
    const night = session.sleep(false, { payment: 5000 })
    assert.notEqual(night, before)
    assert.equal(night.day.morning.number, date)
    assert.equal(night.day.earnings, before.day.earnings)
    assert.equal(balance(night.day), before.day.morning.balance)
    assert.equal(night.day.morning.season.owing, purchasePrice)
    assert.equal(night.day.shift.draft.payment, 5000)
    assert.equal(phaseOfDay(night.day, night.time), 'Night')
    const call = activeCall(night.day)
    assert.ok(call && call.offer === 'radio')
    assert.equal(session.sleep(), night)
    const resumed = summerSession(store)
    const f = resumed.flight
    assert.ok(resumed.board(f.day.jobs.findIndex(j => j.id === call.id)))
    assert.ok(activeCall(f.day).rescue)
    f.time += 60 * 60 * 8
    resumed.tick(neutral(), 0)
    assert.ok(activeCall(f.day))
    assert.equal(resumed.sleep(), f)
    finish(f)
    assert.equal(balance(f.day), before.day.morning.balance)
    const receipt = statement(f.day, { payment: 5000 }).receipt
    const next = resumed.sleep(false, { payment: 5000 })
    assert.equal(balance(next.day), receipt.cash)
    assert.deepEqual(next.day.morning.season.receipt, receipt)
    assert.equal(next.day.morning.number, date + 1)
    assert.equal(next.day.morning.season.owing, purchasePrice - workShare - 5000)
    assert.equal(next.day.morning.season.rescued, 1)
  }
})

test('two jobs can include an order, and completing or releasing it restores the earlier route', () => {
  const store = storage(morning(3))
  const s = summerSession(store)
  s.board('open')
  s.board(0)
  assert.ok(s.board({ order: 'rack', acceptRisk: true }))
  assert.deepEqual(trackedJobs(s.flight).map(l => l.site.name), ['Town green', 'Mill yard'])
  const back = summerSession(store)
  assert.equal(trackedJobs(back.flight)[1].focused, true)
  assert.ok(back.board(0))
  assert.equal(trackedJobs(back.flight)[0].focused, true)
  assert.ok(back.board('follow-extra'))
  assert.ok(back.board('release'))
  assert.equal(back.flight.day.selected, 0)
  assert.equal(trackedJobs(back.flight), undefined)
})

test('a third booking keeps the last two routes visible without losing an earlier acceptance', () => {
  const s = summerSession(storage(morning(4)))
  s.board('open')
  const f = s.flight
  for (const i of [0, 2, 1]) assert.ok(s.board(i))
  assert.deepEqual(trackedJobs(f).map(l => l.index), [1, 2])
  assert.ok(!f.day.jobs[0].offer)
  settle(f.day, f.day.jobs[1], 100, 10, 'Finished')
  assert.equal(f.day.selected, 2)
  assert.deepEqual(trackedJobs(f).map(l => l.index), [0, 2])
})

test('a job keeps its letter when another fills a free slot, focus changes or the save reopens', () => {
  const store = storage(morning(4))
  const s = summerSession(store)
  s.flight.time = 21
  s.board('open')
  for (const i of [2, 1, 0]) assert.ok(s.board(i))
  const visible = f => trackedJobs(f).map(l => [l.slot, l.index])
  assert.deepEqual(visible(s.flight), [['A', 1], ['B', 0]])
  assert.ok(s.board(1))
  const back = summerSession(store)
  const f = back.flight
  assert.deepEqual(visible(f), [['A', 1], ['B', 0]])
  assert.equal(f.day.selected, 1)
  settle(f.day, f.day.jobs[0], 100, f.time, 'First delivery')
  assert.deepEqual(visible(f), [['A', 1], ['B', 2]])
  settle(f.day, f.day.jobs[1], 300, f.time, 'Second delivery')
  assert.deepEqual(f.day.updates.map(n => [n.slot, n.paid]), [['B', true], ['A', true]])
  assert.equal(f.day.selected, 2)
  assert.equal(missionRows(f, trackedJobs(f), false)[0].slot, 'B')
})

test('finishing the last scheduled booking leaves the side job visible across a reload', () => {
  const store = storage(morning(3))
  const s = summerSession(store)
  const f = s.flight
  f.time = 21
  s.board('open')
  s.board(0)
  settle(f.day, f.day.jobs[0], 100, f.time, 'First delivery')
  assert.ok(s.board(1))
  assert.ok(s.board({ order: 'rack', acceptRisk: true }))
  assert.ok(s.board(1))
  settle(f.day, f.day.jobs[1], 300, f.time, 'Power for the camp')
  assert.equal(f.day.finished, f.time)
  s.save()
  const resumed = summerSession(store).flight
  assert.equal(resumed.day.selected, -1)
  assert.deepEqual(missionRows(resumed, trackedJobs(resumed), false).map(j => [j.slot, j.title]), [['B', 'Stack the lumber']])
  assert.equal(resumed.day.updates[0].slot, 'A')
  const damaged = JSON.parse(store.value)
  damaged.state.day.updates = [null]
  store.value = JSON.stringify(damaged)
  const restored = summerSession(store).flight
  assert.equal(restored.day.updates, undefined)
  assert.equal(restored.day.earnings, 400)
  assert.equal(restored.day.shift.orders.active, 'rack')
})

// Record the real HUD text, including the compass and wayfinder.
function flightLabels(f, chart = false, pad = false) {
  const labels = []
  const canvas = new Proxy({
    fillText(value) { labels.push(value) },
    measureText(value) { return { width: value.length * 7 } },
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const v = framing(f, nextZoom(f, 0, 5), 1280, 800, false, false, behind(f.yaw))
  const survey = { chart() {}, boundary: 1500, pads: jobSites() }
  instruments(canvas, f, v, 0, '', 0, chart, undefined, pad, survey, false, undefined, undefined,
    undefined, undefined, trackedJobs(f))
  return labels
}

test('the normal compass and wayfinder follow one job through turns and switches', () => {
  const s = workingSession(storage({ ...firstMorning(), number: 3 }))
  const f = s.flight
  s.board('open')
  s.board(0)
  s.board(1)
  Object.assign(f, { x: 600, y: 300, z: 60, grounded: false, vx: 12, yaw: .13 })
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  f.rooms.resume(f, 0)
  const routes = trackedJobs(f)
  assert.deepEqual(routes.map(r => r.point.name), ['Town green', 'Mill yard'])
  for (const leg of routes) {
    assert.ok(s.board(leg.index))
    for (const yaw of [0, .12, .13, .14, Math.PI, 3 * Math.PI / 2]) {
      f.yaw = yaw
      const labels = flightLabels(f)
      assert.deepEqual(labels.filter(v => v === 'A' || v === 'B'), [leg.slot, leg.slot])
      assert.ok(labels.includes(leg.point.name))
      assert.ok(labels.some(v => /T switch/.test(v)))
    }
    const chart = flightLabels(f, true, true)
    assert.ok(chart.includes('A') && chart.includes('B'))
    assert.ok(chart.some(v => /D-pad → switch/.test(v)))
  }
})

test('a rescue holds the other job without offering a switch or drawing a second bearing', () => {
  const s = summerSession(storage(morning(2)))
  const f = s.flight
  s.board('open')
  s.board(0)
  f.time += 60
  updateRadio(f.day, f.time)
  s.board(1)
  Object.assign(f, { x: 0, y: 0, z: 60, grounded: false, vx: 0 })
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  f.rooms.resume(f, 0)
  const labels = flightLabels(f)
  assert.deepEqual(labels.filter(v => v === 'A' || v === 'B'), ['B', 'B'])
  assert.ok(labels.includes('Canyon camp'))
  assert.ok(!labels.some(v => /switch/.test(v)))
})

test('two jobs at Town green share an airborne bearing and split at street level', () => {
  const s = summerSession(storage(morning(6)))
  s.board('open')
  s.board(0)
  s.board(1)
  const f = s.flight
  const [left, right] = trackedJobs(f)
  assert.notEqual(left.point.name, right.point.name)
  f.pilot.mode = 'seated'
  const pair = trackedJobs(f)
  assert.equal(flightLabels(f, true).filter(v => v === 'A+B').length, 1)
  assert.deepEqual(pair.map(l => l.point.name), ['Town green', 'Town green'])
  const [a, b] = missionRows(f, pair, false)
  assert.equal(a.range, b.range)
  assert.notEqual(a.hint, b.hint)
})

test('a rescue interruption holds orders and restart repeats the same morning including fuel and finances', () => {
  const store = storage(morning(2))
  const s = summerSession(store)
  const { day } = s.flight
  atBed(s.flight)
  s.board('open')
  assert.ok(s.board({ order: 'photos', acceptRisk: true }))
  s.tick(neutral(), 0)
  const before = day.shift.orders.ticks
  s.flight.time += 45
  s.tick(neutral(), 0)
  assert.equal(activeCall(day).id, 'pier')
  assert.equal(day.shift.orders.ticks, before)
  assert.equal(s.board('release'), false)
  assert.equal(s.sleep(), s.flight)
  const f = s.restart()
  assert.equal(f.day.morning, day.morning)
  assert.equal(f.day.shift.orders.ticks, 0)
  assert.equal(f.day.earnings, 0)
  assert.equal(f.engine.fuel, 180)
  assert.deepEqual(f.day.jobs.map(j => j.agreed), day.jobs.map(j => j.agreed))
})

test('an outing can be declined before departure, never its essential return or accepted follow-up', () => {
  for (const accepted of [false, true]) {
    const f = startDay(morning(9))
    const [clinic, walk, parcel] = f.day.jobs
    assert.ok(!closeBooking(f.day, clinic, 4, 'declined'))
    if (accepted) assert.ok(selectJob(f, 1))
    assert.ok(closeBooking(f.day, walk, 4, 'declined'))
    assert.equal(parcel.closed, accepted ? undefined : 'unneeded')
    assert.equal(parcel.offer, accepted ? 'radio' : 'standby')
  }
  const f = startDay(morning(11))
  assert.ok(!closeBooking(f.day, f.day.jobs[1], 2, 'declined'))
  const day = startDay(morning(3)).day
  day.jobs[0].aboard = true
  assert.ok(!closeBooking(day, day.jobs[0], 1, 'cancelled'))
})

test('extra work discounts one fare and only a further explicit warning can cause a cancellation or night duty', () => {
  for (const second of [false, true]) {
    const f = startDay(morning(3))
    const { day } = f
    checkBoard(day, 3)
    assert.equal(startOrder(f, 'photos'), false)
    assert.ok(startOrder(f, 'photos', true))
    const book = day.shift.orders
    book.ticks = 150 * 60 - 1
    stepOrder(f, neutral(), dt)
    assert.equal(day.jobs[0].discount, 4800)
    if (second) {
      delete book.active
      assert.ok(!startOrder(f, 'rack'))
      assert.ok(startOrder(f, 'rack', true))
      book.started = true
    }
    book.ticks = 240 * 60 - 1
    stepOrder(f, neutral(), dt)
    assert.equal(day.jobs[0].closed, second ? 'cancelled' : undefined)
    assert.equal(!!day.shift.late, second)
    assert.equal(day.jobs[1].closed, undefined)
    if (!second) {
      const job = day.jobs[0]
      acceptOffer(day, job, 500)
      settle(day, job, job.agreed, 500, 'flight')
      assert.equal(job.received, 43100)
    }
  }
})

test('season payment, exact-cent title, failed write, conflict, early payoff and recorded loss', () => {
  const store = storage(morning(seasonLength, { owing: workShare + 101 }))
  const session = summerSession(store)
  const before = session.flight
  finish(before)
  const stale = summerSession(store)
  const old = store.value
  store.blocked = true
  assert.equal(session.sleep(false, { payment: 101 }), before)
  assert.equal(session.problem.kind, 'storage')
  assert.equal(store.value, old)
  assert.ok(!before.day.shift.final)
  store.blocked = false
  const end = session.sleep(false, { payment: 101 })
  assert.equal(end.day.shift.final.owned, seasonLength)
  assert.equal(end.day.shift.final.receipt.payment, 101)
  assert.equal(balance(end.day), end.day.shift.final.receipt.cash)
  stale.save()
  assert.equal(stale.problem.kind, 'conflict')
  const next = summerSession(store).keepFlying()
  assert.equal(next.day.morning.number, seasonLength + 1)
  assert.equal(balance(next.day), balance(end.day))
  assert.equal(next.day.morning.season.owing, 0)
  assert.equal(next.day.morning.season.owned, seasonLength)
  assert.equal(summerSession(store).keepFlying().day.morning.number, seasonLength + 1)
  const loss = summerSession(storage(morning(seasonLength)))
  finish(loss.flight)
  const last = loss.flight
  assert.equal(loss.sleep(), last)
  assert.ok(loss.sleep(false, { confirmLoss: true }).day.shift.final.owing > 0)
  assert.equal(loss.keepFlying().day.morning.number, seasonLength)
  const early = summerSession(storage(morning(21, { owing: 500 })))
  finish(early.flight)
  const paid = early.sleep()
  assert.equal(paid.day.morning.number, 22)
  assert.equal(paid.day.morning.season.owned, 21)
  assert.equal(statement(paid.day).receipt.share, 0)
})

test('all $75 reach the pilot once, including a final partial credit, an owner shift and a reload', () => {
  for (const [date, owed] of [[57, 7501], [57, 7500], [57, 2500], [57, 1], [57, 0], [62, 0]]) {
    const store = storage(morning(date, { owing: owed, ...(!owed && { owned: 56 }) }))
    const session = summerSession(store)
    let f = session.flight
    assert.equal(statement(f.day).receipt.workPay, undefined)
    finish(f)
    if (date === 57) {
      const balanceBefore = f.day.morning.balance
      f = session.sleep()
      assert.equal(activeCall(f.day).id, 'two-flashes')
      assert.equal(f.day.morning.balance, balanceBefore)
      assert.equal(f.day.morning.season.owing, owed)
      finish(f)
    }
    const { receipt } = statement(f.day)
    const cash = Math.max(0, workShare - owed)
    assert.equal(receipt.share + (receipt.workPay ?? 0), workShare)
    assert.equal(receipt.earned, f.day.earnings + bonus(f.day) + cash)
    assert.equal(receipt.cash, takeHome(f.day))
    assert.equal(receipt.owing, Math.max(0, owed - workShare))
    session.save()
    const tomorrow = summerSession(store).sleep()
    assert.equal(tomorrow.day.morning.balance, receipt.cash)
    assert.equal(tomorrow.day.morning.season.income, receipt.earned)
    assert.equal(tomorrow.day.morning.season.receipt.workPay ?? 0, cash)
    assert.equal(summerSession(store).flight.day.morning.balance, receipt.cash)
  }
})

test('Bo pays for the first check flight on the completed helicopter ride only', () => {
  for (const mode of ['truck', 'helicopter']) {
    const f = startDay(morning(1))
    const j = f.day.jobs.find(j => j.id === 'spare-seat')
    j.transport = mode
    assert.equal(checkFlight(f.day), 0)
    finish(f)
    const fee = mode === 'helicopter' ? 10000 : 0
    assert.equal(checkFlight(f.day), fee)
    assert.equal(statement(f.day).receipt.cash, f.day.morning.balance + 1500 + fee)
    assert.equal(takeHome(f.day), statement(f.day).receipt.cash)
    f.day.morning.number = 57
    assert.equal(checkFlight(f.day), 0)
  }
})

function rotorStrike(s) {
  const f = s.flight
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f, { grounded: false, rpm: 1, lever: .54, x: -18, y: -58, z: 2.5, vy: -18, vz: 0 })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  s.tick(neutral(), 0)
  assert.equal(f.crash?.reason, 'Rotor strike')
}

test('safe stops protect a paid handoff only after shutdown and never turn a restart into an extra fare', () => {
  const store = storage(morning(6))
  let s = summerSession(store)
  const f = s.flight
  f.time = 31
  s.board('open')
  assert.equal(f.day.shift.savedJobs, 0)
  const job = f.day.jobs[0]
  assert.ok(acceptOffer(f.day, job, f.time))
  settle(f.day, job, job.agreed, f.time, job.id)
  f.engine.fuel = 111
  f.day.litres = 35
  f.day.engineTicks = 7700
  f.engine.stage = 'idle'
  s.save()
  assert.equal(JSON.parse(store.value).stop, undefined)
  f.engine.stage = 'off'
  f.hose.place = 'connected'
  s.save()
  assert.equal(JSON.parse(store.value).stop, undefined)
  f.hose.place = 'pump'
  s.tick(neutral(), 0)
  assert.equal(f.day.shift.savedJobs, 1)
  assert.equal(JSON.parse(store.value).stop, true)
  const here = f.time
  f.time += 90
  f.engine.fuel = 88
  f.day.record.total = 2000
  s.save()
  assert.equal(JSON.parse(store.value).stop.time, here)
  s = summerSession(store)
  assert.equal(s.flight.engine.fuel, 88)
  assert.ok(s.board('landmarks'))
  rotorStrike(s)
  // Closing the tab during the crash and letting the wreck settle recover
  // the same state. No extra title payment, fuel or fines survive the retry.
  const beforeWake = { ...store, value: store.value }
  for (const back of [summerSession(beforeWake).flight, s.restart()]) {
    assert.equal(back.time, here)
    assert.equal(back.crash, null)
    assert.equal(back.engine.fuel, 111)
    assert.equal(back.day.litres, 35)
    assert.equal(back.day.engineTicks, 7700)
    assert.equal(back.day.shift.landmarks, true)
    assert.equal(back.day.record.total, 0)
    assert.equal(back.day.earnings, job.agreed)
    assert.equal(back.day.morning.season.owing, purchasePrice)
    assert.match(back.day.notice, /safe stop/)
    settle(back.day, back.day.jobs[0], job.agreed, back.time, job.id)
    assert.equal(back.day.earnings, job.agreed)
  }
  rotorStrike(s)
  assert.equal(s.restart().day.earnings, job.agreed)
  finish(s.flight)
  s.save()
  assert.ok(s.flight.day.shift.savedJobs >= 2)
  const next = s.sleep()
  assert.equal(next.day.morning.season.receipt.share, workShare)
  assert.equal(next.day.morning.season.safeStops, true)
  assert.equal(next.day.shift.savedJobs, 0)
  assert.equal(JSON.parse(store.value).stop, undefined)
})

test('a long fall uses the same optional safe stop as an aircraft accident', () => {
  const store = storage(morning(6, { safeStops: true }))
  const s = summerSession(store), f = s.flight
  f.time = 31
  s.board('open')
  const job = f.day.jobs[0]
  assert.ok(acceptOffer(f.day, job, f.time))
  settle(f.day, job, job.agreed, f.time, job.id)
  s.save()
  assert.equal(f.day.shift.savedJobs, 1)
  const here = f.time
  f.time += 90
  f.engine.fuel = 81
  const p = f.pilot
  Object.assign(p, { x: -40, y: 0, z: 12 })
  f.rooms.update(f, dt)
  Object.assign(p.travel, { mode: 'air', start: { x: -40, y: 0, z: 12 }, launchZ: 12, freeFall: true })
  for (let i = 0; i < 150 && !f.fall; i++) s.tick(neutral(), 0)
  assert.ok(f.fall && !f.crash)
  for (const back of [summerSession({ ...store }).flight, s.restart()]) {
    assert.equal(back.time, here)
    assert.equal(back.day.earnings, job.agreed)
    assert.equal(back.engine.fuel, f.day.morning.aircraft.fuel)
    assert.ok(!back.fall && !back.crash)
    assert.match(back.day.notice, /safe stop/)
  }
})

test('the two framed photos survive a safe stop, reload and crash with just one copy per photo in storage', () => {
  const photo = { id: 'dam', at: 23, score: 98, day: 3, image: 'data:image/jpeg;base64,/9j/' + 'A'.repeat(149950) }
  const postcard = { ...photo, day: 31, image: photo.image + 'B' }
  const store = storage(morning(59, { safeStops: true, keepsakes: { birthday: photo }, postcard }))
  let s = summerSession(store)
  finish(s.flight)
  s.save()
  s.flight.time += 90
  s.save()
  assert.ok(JSON.parse(store.value).stop.day)
  assert.equal(store.value.split('data:image/jpeg').length - 1, 2)
  s = summerSession(store)
  rotorStrike(s)
  const recovered = s.restart()
  assert.equal(recovered.day.morning.season.postcard.image, postcard.image)
  assert.equal(recovered.day.morning.season.keepsakes.birthday.image, photo.image)
  assert.match(recovered.day.notice, /safe stop/)
  assert.equal(store.value.split('data:image/jpeg').length - 1, 2)
  s.sleep()
  const tomorrow = summerSession(store).flight
  assert.equal(tomorrow.day.morning.number, 60)
  assert.equal(tomorrow.day.morning.season.keepsakes.birthday.image, photo.image)
  assert.equal(tomorrow.day.morning.season.postcard.image, postcard.image)
})

test('safe stops keep the night rescue compulsory and a deliberate restart still costs the day', () => {
  const store = storage(morning(42, { safeStops: true }))
  const s = summerSession(store)
  finish(s.flight)
  const night = s.sleep(false, { payment: 5000 })
  const earnings = night.day.earnings
  assert.ok(earnings > 0)
  assert.ok(s.board(night.day.jobs.findIndex(j => j.overnight)))
  rotorStrike(s)
  let back = s.restart()
  assert.equal(back.day.earnings, earnings)
  assert.equal(activeCall(back.day).offer, 'radio')
  assert.equal(back.day.shift.draft.payment, 5000)
  assert.ok(bedtimeBlocker(back))
  assert.ok(s.board(back.day.jobs.findIndex(j => j.overnight)))
  back = s.restart()
  assert.equal(back.day.earnings, 0)
  assert.equal(back.day.shift.alarm, undefined)
  assert.equal(back.day.shift.savedJobs, 0)
  assert.equal(JSON.parse(store.value).stop, undefined)
})

test('turning safe stops off or replacing the save cannot revive an earlier paid shift', () => {
  const store = storage(morning(7, { safeStops: true }))
  const s = summerSession(store)
  finish(s.flight)
  s.save()
  const paid = s.flight.day.earnings
  s.flight.time += 3
  s.save()
  const damaged = JSON.parse(store.value)
  damaged.stop.day.morning.number = 4
  const revived = summerSession({ ...store, value: JSON.stringify(damaged) })
  assert.equal(revived.flight.day.earnings, paid)
  assert.equal(revived.flight.day.shift.savedJobs, 0)
  assert.ok(s.board('safe-stops'))
  assert.equal(JSON.parse(store.value).stop, undefined)
  rotorStrike(s)
  assert.equal(summerSession({ ...store }).flight.day.earnings, 0)
  assert.equal(summerSession({ ...store }).flight.day.shift.savedJobs, undefined)
  assert.equal(s.restart().day.earnings, 0)
  assert.equal(s.problem, undefined)
  assert.equal(s.flight.day.shift.savedJobs, undefined)
  assert.equal(summerSession(store).flight.day.shift.savedJobs, undefined)
  assert.ok(s.board('safe-stops'))
  rotorStrike(s)
  assert.equal(s.restart().day.shift.savedJobs, 0)
  assert.equal(summerSession(store).flight.day.shift.savedJobs, 0)
})

test('a full season settles exactly 60 shifts including three interruptions, then continues with no second loan', () => {
  const store = storage(morning(1))
  let s = summerSession(store)
  let date = 1
  for (let i = 0; i < seasonLength + 13; i++) {
    const f = s.flight
    assert.equal(f.day.morning.number, date)
    finish(f)
    const night = f.day.jobs.some(j => j.overnight && j.offer === 'standby')
    const { maximum } = statement(f.day)
    const next = s.sleep(false, { payment: maximum })
    assert.notEqual(f, next)
    if (date === seasonLength) {
      assert.ok(next.day.shift.final.owned < date)
      s.keepFlying()
    }
    if (!night) date++
    s = summerSession(store)
    assert.equal(s.warning, '')
    if (date > seasonLength) assert.equal(s.flight.day.morning.season.owing, 0)
  }
  assert.ok(date > seasonLength + 7)
})

test('Bo grounds the helicopter until a real parts case is delivered and his service is complete', () => {
  const store = storage(morning(14))
  const s = summerSession(store)
  const f = s.flight
  atBed(f)
  assert.ok(f.day.shift.service)
  s.board('open')
  s.board(0)
  const [parts, booking] = trackedJobs(f)
  assert.equal(parts.slot, 'A')
  assert.equal(parts.site.name, 'Freight depot')
  assert.equal(booking.slot, 'B')
  assert.ok(booking.held)
  assert.match(booking.hint, /After service/)
  assert.equal(f.kit.freight, 'relay')
  assert.ok(f.kit.shelf > .5 && f.kit.y > 560)
  f.pilot.mode = 'seated'
  groundPower(f, true, dt)
  assert.equal(f.engine.stage, 'off')
  groundPower(f, false, dt)
  const bo = mechanic(f)
  Object.assign(f.pilot, { mode: 'walking', x: bo.x + 1, y: bo.y, z: 0 })
  f.rooms.resume(f, 0)
  Object.assign(f.kit, { place: 'truck', shelf: 0 })
  assert.equal(jobGoal(f, bo).subject, f.kit)
  f.kit.place = 'hands'
  assert.equal(jobGoal(f, bo).subject, bo)
  assert.ok(handToBo(f))
  s.tick({ ...neutral(), action: true }, 0)
  assert.equal(f.day.shift.service.stage, 'fitting')
  const resumed = summerSession(store)
  const restored = resumed.flight
  assert.equal(restored.day.shift.service.stage, 'fitting')
  for (let i = 0; i < 110; i++) resumed.tick(neutral(), 0)
  assert.equal(mechanic(restored).trip.motion, 'repair')
  for (let i = 0; i < 280; i++) resumed.tick(neutral(), 0)
  assert.equal(restored.day.shift.service.stage, 'ready')
  assert.equal(restored.kit.delivered, true)
  const [next] = missionRows(restored, trackedJobs(restored), false)
  assert.equal(next.slot, 'B')
  assert.ok(next.focused && !next.held)
  restored.pilot.mode = 'seated'
  groundPower(restored, true, dt)
  assert.equal(restored.engine.stage, 'starting')
})

test('today’s work and fines settle once at bedtime and cannot change the pump limit', () => {
  const f = startDay({ ...morning(1), balance: 20000 })
  const { day } = f
  day.record.counts.road = 1
  day.record.total = fines.road.cents
  assert.ok(selectJob(f, 0))
  const job = day.jobs[0]
  const fare = order(job).fare
  settle(day, job, fare, 12, order(job).title)
  assert.equal(day.earnings, fare)
  assert.equal(balance(day), 20000)
  assert.doesNotMatch(day.notice, /\$|paid/i)
  f.engine.fuel = 0
  Object.assign(f.pilot, filler(f), { z: 0 })
  f.hose.place = 'connected'
  for (let i = 0; i < 600; i++) updateFuel(f, dt)
  assert.equal(fuelBill(day), 20000)
  assert.equal(balance(day), 20000)
  const expected = 7200 + 20000 + fines.road.cents
  const preview = statement(day).receipt
  assert.equal(preview.spent, expected)
  assert.equal(preview.earned, fare)
  assert.equal(preview.invoices, expected - 20000 - fare)
  assert.equal(balance(day), 20000)
  assert.deepEqual(tomorrow(f).season.receipt, preview)
  assert.equal(tomorrow(f).balance, 0)
})

test('cash-limited fuel stops at the cent and an explicit advance does not reopen on reload', () => {
  const store = storage({ ...morning(1), balance: 245 })
  const s = summerSession(store)
  const f = s.flight
  Object.assign(f.pilot, filler(f), { z: 0 })
  f.hose.place = 'connected'
  for (let i = 0; i < 300; i++) updateFuel(f, dt)
  assert.equal(fuelBill(f.day), 245)
  assert.equal(f.engine.refuelling, false)
  assert.equal(helpAction(f, { help: 'fuel', cents: 500000 }), false)
  assert.ok(s.board({ help: 'fuel', cents: 4000 }))
  for (let i = 0; i < 35; i++) updateFuel(f, dt)
  assert.ok(f.engine.refuelling)
  assert.ok(fuelBill(f.day) > 245 && fuelBill(f.day) < 4245)
  s.save()
  const loaded = summerSession(store).flight
  const fuel = loaded.engine.fuel
  updateFuel(loaded, dt)
  assert.equal(loaded.engine.fuel, fuel)
  assert.equal(loaded.engine.refuelling, false)
  assert.equal(loaded.day.shift.fuelLimit, undefined)
  for (let i = 0; i < 300; i++) updateFuel(f, dt)
  assert.equal(fuelBill(f.day), 4245)
  assert.equal(statement(f.day).receipt.borrowed, 4000)
})

test('removing a retired noise charge restores the clean day bonus before settlement', () => {
  const store = storage(morning(1))
  const s = summerSession(store)
  finish(s.flight)
  const expected = statement(s.flight.day).receipt
  s.save()
  const saved = JSON.parse(store.value)
  Object.assign(saved.state.day.record.counts, { noise: 1, night: 0 })
  saved.state.day.record.total = 3500
  saved.state.day.notice = 'Noise complaint · Fine −$35'
  store.value = JSON.stringify(saved)
  const resumed = summerSession(store)
  assert.ok(resumed.resumed)
  assert.equal(resumed.flight.day.notice, '')
  assert.equal(bonus(resumed.flight.day), 1500)
  assert.deepEqual(statement(resumed.flight.day).receipt, expected)
  const next = resumed.sleep().day.morning
  assert.equal(next.balance, expected.cash)
  assert.deepEqual(summerSession(store).flight.day.morning.season.receipt, expected)
})

test('an already settled summer keeps its original final bill and title', () => {
  const store = storage(morning(seasonLength, { owing: workShare }))
  const s = summerSession(store)
  finish(s.flight)
  s.flight.day.record.total = 7000
  const receipt = s.sleep().day.shift.final.receipt
  const saved = JSON.parse(store.value)
  Object.assign(saved.state.day.record.counts, { noise: 0, night: 1 })
  store.value = JSON.stringify(saved)
  const resumed = summerSession(store)
  assert.equal(resumed.flight.day.record.total, 7000)
  assert.deepEqual(resumed.flight.day.shift.final.receipt, receipt)
  assert.equal(resumed.keepFlying().day.morning.balance, receipt.cash)
})

test('each fuel authorisation covers only its own fill, even with a prior traffic fine', () => {
  const f = startDay({ ...morning(1, { tab: 60000 }), balance: 0 })
  const { day, engine } = f
  day.record.counts.road = 1
  day.record.total = fines.road.cents
  engine.fuel = 0
  Object.assign(f.pilot, filler(f), { z: 0 })
  f.hose.place = 'connected'
  assert.equal(fuelCredit(f), 12000)
  for (const cents of [1, 5086, 6821, 92]) {
    const past = fuelBill(day)
    assert.ok(helpAction(f, { help: 'fuel', cents }))
    for (let i = 0; i < 240; i++) updateFuel(f, dt)
    assert.equal(fuelBill(day), past + cents)
    assert.equal(day.shift.fuelAdvance, past + cents)
    assert.equal(fuelCredit(f), 12000 - past - cents)
    assert.equal(engine.refuelling, false)
    const report = statement(day)
    assert.equal(report.receipt.borrowed, past + cents)
    assert.equal(report.receipt.invoices, 7200 + fines.road.cents)
  }
  assert.equal(helpAction(f, { help: 'fuel', cents: 1 }), false)
  assert.equal(statement(day, { advance: true }).receipt.tab, 72000)
  day.earnings = 20000
  reconcileFuel(f)
  assert.equal(day.shift.fuelAdvance, 12000)
  assert.equal(fuelCredit(f), 0)
  assert.equal(statement(day).receipt.borrowed, 0)
})

test('a return flight is covered after a remote drop. The guarantee ends on the pad', () => {
  const f = startDay({ ...morning(3, { tab: 72000 }), balance: 0 })
  f.pilot.mode = 'seated'
  groundPower(f, true, dt)
  assert.equal(f.engine.stage, 'off')
  groundPower(f, false, dt)
  assert.ok(selectJob(f, 1))
  groundPower(f, true, dt)
  assert.equal(f.engine.stage, 'starting')
  f.x = 600
  f.grounded = false
  reconcileFuel(f)
  f.engine.stage = 'off'
  f.engine.fuel = 0
  f.grounded = true
  const job = f.day.jobs[1]
  settle(f.day, job, order(job).fare, 12, job.id)
  reconcileFuel(f)
  assert.ok(helpAction(f, { help: 'supply' }))
  assert.equal(f.engine.fuel, 100)
  f.x = 0
  reconcileFuel(f)
  assert.equal(f.engine.fuel, 0)
  assert.ok(!helpAction(f, { help: 'supply' }))
})

test('choosing repayment, paid orders or the recovery manifest never grants the same money twice', () => {
  const f = startDay({ ...morning(10, { tab: 20000 }), balance: 32000 })
  const { day } = f
  day.shift.orders.receipts.push({ order: 'rack', cents: 7200 })
  day.earnings = 7200
  f.engine.fuel = 1
  assert.ok(!helpAction(f, { help: 'manifest' }))
  assert.equal(statement(day).receipt.repaid, 0)
  const next = statement(day, { clearTab: true, payment: 50000 })
  assert.equal(next.receipt.repaid, 20000)
  assert.equal(next.receipt.payment, 12000)
  assert.equal(next.receipt.cash, 0)
})

test('two manifests reopen credit with $180 left at the $720 limit, including the return with Bo', () => {
  let m = { ...morning(10, { tab: 72000 }), balance: 0 }
  m.aircraft = { ...m.aircraft, x: 600, y: 70, fuel: 0 }
  for (const date of [10, 20]) {
    m.number = date
    m.season.plan = summerPlan(m.season, date)
    const f = startDay(m)
    assert.ok(helpAction(f, { help: 'manifest' }))
    assert.ok(!helpAction(f, { help: 'manifest' }))
    if (date === 10) {
      Object.assign(f.truck, { x: 0, y: 0 })
      assert.ok(helpAction(f, { help: 'retrieve' }))
      assert.equal(f.x, 0)
      assert.equal(f.engine.fuel, 0)
    }
    f.pilot.mode = 'driving'
    for (const stop of roadManifest) {
      Object.assign(f.truck, { x: stop.x, y: stop.y, speed: 0 })
      for (let i = 0; i < 200; i++) stepManifest(f, dt)
    }
    assert.equal(f.day.earnings, 21600)
    assert.equal(balance(f.day), m.balance)
    assert.equal(statement(f.day).receipt.share, 0)
    m = tomorrow(f)
  }
  assert.equal(m.season.tab, 61200)
  assert.equal(m.balance, 18000)
})

test('an active rescue can draw duty fuel anywhere. Return the unused portion and retain personal fuel', () => {
  for (const date of [2, 5, 11, 24, 32, 38, 46, 50, 56]) {
    const f = startDay({ ...morning(date, { tab: 72000 }), balance: 0 })
    f.engine.fuel = 5
    checkBoard(f.day, 3)
    updateRadio(f.day, 500)
    for (const j of f.day.jobs.filter(j => j.priority !== 'rescue')) {
      if (j.offer === 'standby') continue
      acceptOffer(f.day, j, 500)
      settle(f.day, j, j.agreed, 501, j.id)
    }
    const j = activeCall(f.day)
    assert.ok(j)
    assert.ok(!helpAction(f, { help: 'supply' }))
    assert.ok(selectJob(f, f.day.jobs.indexOf(j)))
    assert.ok(helpAction(f, { help: 'supply' }))
    assert.equal(f.engine.fuel, 105)
    assert.ok(!helpAction(f, { help: 'supply' }))
    f.engine.stage = 'running'
    for (let i = 0; i < 100; i++) updateFuel(f, dt)
    f.engine.stage = 'off'
    assert.equal(fuelBill(f.day), Math.round((105 - f.engine.fuel) * 180))
    settle(f.day, j, order(j).fare, 1234, j.id)
    reconcileFuel(f)
    assert.ok(Math.abs(f.engine.fuel - 5) < 1e-6)
  }
})

test('damaged live data falls back to the same opening, and a morning with no good copy is left alone', () => {
  const seed = storage(morning(3))
  const s = summerSession(seed)
  atBed(s.flight)
  s.board('open')
  s.board({ order: 'rack', acceptRisk: true })
  const initial = JSON.parse(seed.value)
  const damage = [
    state => { state.day.shift.orders.camera.brief = 200 },
    state => { state.day.shift.orders.prints = [{}] },
    state => { state.day.shift.orders.mill.pattern = [1] },
    state => { state.day.shift.orders.mill.rest = { x: 0, y: 0 } },
    state => { state.day.shift.orders.mill.seats = [{ x: 3.9, y: 2.15 }] },
    state => { state.day.shift.orders.mill.waiting = 3 },
    state => { Object.assign(state.day.shift.orders.mill, { stage: 'strap', seats: [], x: 100 }) },
    state => { state.day.shift.orders.receipts = [{ order: 'rack', cents: 7200 }] },
    state => { state.day.shift.orders = null },
    state => { state.day.jobs[0].agreed = 2 },
    state => { state.day.earnings += 50000 },
    state => { state.day.shift.recovery = { stops: 8, total: 0 } },
  ]
  for (const change of damage) {
    const broken = storage()
    const data = structuredClone(initial)
    change(data.state)
    broken.value = JSON.stringify(data)
    const result = summerSession(broken)
    assert.equal(result.warning, 'Restored the morning checkpoint')
    assert.equal(result.flight.day.morning.number, 3)
    assert.deepEqual(result.flight.day.morning, initial.morning)
    assert.equal(result.flight.day.shift.orders.active, undefined)
    assert.equal(result.flight.day.earnings, 0)
  }
  initial.morning.season.plan.jobs[0].terms.client = 'nobody'
  const repaired = summerSession(Object.assign(storage(), { value: JSON.stringify(initial) }))
  assert.equal(repaired.warning, 'Repaired this save')
  assert.equal(repaired.flight.day.shift.orders.active, 'rack')
  // With no good copy left, never write over the only evidence.
  initial.state.day.morning.season.plan.jobs[0].terms.client = 'nobody'
  const original = seed.value = JSON.stringify(initial)
  const unreadable = summerSession(seed)
  assert.equal(unreadable.problem.kind, 'invalid')
  unreadable.save()
  assert.equal(seed.value, original)
})

test('night and title transitions stay atomic when the disk is full or a second tab has settled', () => {
  const store = storage(morning(42))
  const session = summerSession(store)
  const evening = session.flight
  finish(evening)
  session.save()
  const previous = store.value
  store.blocked = true
  assert.equal(session.sleep(), evening)
  assert.equal(session.problem.kind, 'storage')
  assert.equal(store.value, previous)
  assert.equal(activeCall(evening.day), undefined)
  store.blocked = false
  const trouble = session.sleep(false, { payment: 9012 })
  const night = summerSession(store)
  assert.equal(night.flight.day.shift.draft.payment, 9012)
  assert.equal(activeCall(night.flight.day).id, 'pier')
  finish(night.flight)
  assert.equal(night.sleep().day.morning.number, 43)
  const good = store.value
  assert.equal(session.flight, trouble)
  session.save()
  assert.equal(session.problem.kind, 'conflict')
  assert.equal(store.value, good)
  assert.ok(session.resolveConflict('load'))
  assert.equal(session.flight.day.morning.number, 43)

  const end = storage(morning(seasonLength, { owing: 1 }))
  const last = summerSession(end)
  finish(last.flight)
  const owned = last.sleep()
  const committed = end.value
  end.blocked = true
  assert.equal(last.keepFlying(), owned)
  assert.equal(end.value, committed)
  assert.equal(owned.day.shift.final.owned, seasonLength)
  end.blocked = false
  assert.equal(last.keepFlying().day.morning.number, seasonLength + 1)
  assert.equal(last.keepFlying().day.morning.number, seasonLength + 1)
})

test('safe stops include a paid rack after regular work and on a day off, without giving another work credit', () => {
  for (const date of [6, 10]) {
    const store = storage(morning(date))
    const s = summerSession(store)
    const f = s.flight, day = f.day
    f.time = 31
    s.board('open')
    const job = day.jobs[0]
    if (job) {
      assert.ok(acceptOffer(day, job, f.time))
      settle(day, job, job.agreed, f.time, job.id)
      s.save()
    }
    const before = day.earnings
    assert.ok(s.board({ order: 'rack', acceptRisk: true }))
    const mill = day.shift.orders.mill
    Object.assign(mill, { stage: 'done', placed: 3, precision: 3, operating: false })
    stepOrder(f, neutral(), dt)
    assert.equal(day.earnings, before + 8400)
    s.save()
    const count = job ? 2 : 1
    assert.equal(day.shift.savedJobs, count)
    f.time += 10
    s.save()
    const next = summerSession(store)
    assert.equal(next.flight.day.shift.savedJobs, count)
    rotorStrike(next)
    for (const back of [summerSession({ ...store }).flight, next.restart()]) {
      assert.equal(back.day.earnings, before + 8400)
      assert.equal(back.day.shift.orders.receipts.length, 1)
      assert.equal(statement(back.day).receipt.share, job ? workShare : 0)
      assert.equal(back.day.shift.savedJobs, count)
    }
  }
})

test('a paid Dispatch delivery survives a crash after parking and getting out of the truck', () => {
  const m = morning(10, { tab: 72000 })
  m.aircraft.fuel = 0
  const store = storage(m)
  const s = summerSession(store)
  const f = s.flight
  assert.ok(helpAction(f, { help: 'manifest' }))
  f.pilot.mode = 'driving'
  Object.assign(f.truck, { x: roadManifest[0].x, y: roadManifest[0].y, speed: 0 })
  for (let i = 0; i < 90; i++) stepManifest(f, dt)
  assert.equal(f.day.earnings, 3600)
  f.pilot.mode = 'walking'
  s.save()
  assert.equal(f.day.shift.savedJobs, 1)
  rotorStrike(s)
  const back = summerSession(store).flight
  assert.equal(back.day.earnings, 3600)
  assert.equal(back.day.shift.recovery.stops, 1)
  assert.equal(statement(back.day).receipt.share, 0)
})

test('a damaged replay keeps the live checkpoint, a broken shift keeps its paid stop and the original bytes survive', () => {
  const store = storage(morning(6))
  const s = summerSession(store)
  finish(s.flight)
  s.save()
  const paid = s.flight.day.earnings
  const atStop = s.flight.time
  s.flight.time += 21
  s.save()
  for (const damage of ['tail', 'shift', 'missing', 'stop', 'both']) {
    const data = JSON.parse(store.value)
    const useStop = damage === 'shift' || damage === 'missing'
    if (damage === 'missing') delete data.state
    if (damage === 'tail') data.tail = [{ input: neutral(), wind: 0, repeat: 10 }, { repeat: -1 }]
    if (damage === 'shift' || damage === 'both') data.state.day.earnings++
    if (damage === 'stop' || damage === 'both') data.stop.day.shift.orders = null
    const original = JSON.stringify(data)
    const slots = new Map([[saveKey, original]])
    const local = { getItem: key => slots.get(key) ?? null, setItem: (key, value) => slots.set(key, value) }
    const back = summerSession(local)
    assert.equal(slots.get(saveKey), original)
    assert.equal(back.flight.day.earnings, damage === 'both' ? 0 : paid)
    if (damage === 'both') assert.match(back.warning, /morning/)
    else assert.equal(back.flight.time, useStop ? atStop : atStop + 21)
    if (useStop) assert.match(back.warning, /safe stop/)
    if (damage === 'tail') assert.match(back.warning, /checkpoint/)
    back.save()
    if (damage !== 'stop') assert.equal(slots.get(saveKey + ':recovery'), original)
    assert.equal(summerSession(local).flight.day.earnings, back.flight.day.earnings)
  }
})

test('a failed recovery backup leaves the original slot untouched and retries on the next save', () => {
  const store = storage(morning(6))
  summerSession(store).save()
  const data = JSON.parse(store.value)
  data.state.day.earnings++
  const original = JSON.stringify(data)
  const slots = new Map([[saveKey, original]])
  let full = true
  const back = summerSession({
    getItem: key => slots.get(key) ?? null,
    setItem(key, value) {
      if (full && key === saveKey + ':recovery') throw Error('quota')
      slots.set(key, value)
    },
  })
  back.save()
  assert.equal(back.problem.kind, 'storage')
  assert.equal(slots.get(saveKey), original)
  full = false
  back.save()
  assert.equal(back.problem, undefined)
  assert.equal(slots.get(saveKey + ':recovery'), original)
  assert.equal(JSON.parse(slots.get(saveKey)).state.day.earnings, 0)
})

test('opening a newer survey cannot downgrade it on save, restart or sleep', () => {
  const store = storage(morning(6))
  summerSession(store).save()
  const data = JSON.parse(store.value)
  data.state.survey += 1
  const original = store.value = JSON.stringify(data)
  const session = summerSession(store)
  assert.match(session.warning, /newer version/)
  session.save()
  session.restart()
  session.sleep()
  assert.equal(store.value, original)
})

test('the last fare still needs a flight home before shutdown, even over the pad', () => {
  const f = startDay(morning(6))
  finish(f)
  f.time = 60
  f.pilot.mode = 'seated'
  const { x, y, z } = jobSites().find(s => s.name === 'Town green')
  Object.assign(f, { x, y, z, lever: 0 })
  for (const stage of ['running', 'cooling', 'idle', 'off']) {
    f.engine.stage = stage
    assert.equal(shiftHint(f, false), 'Fly back to Riverside')
    assert.doesNotMatch(powerHint(f, false), /shut down/)
  }
  f.engine.stage = 'running'
  Object.assign(f, { grounded: false, x: 0, y: 0, z: 23 })
  assert.equal(shiftHint(f, true), 'Land at Riverside')
  assert.equal(shiftMark(f).label, 'Base')
  Object.assign(f, { grounded: true, z: 0 })
  assert.match(shiftHint(f, true), /Hold RB \/ R1 to shut down/)
  Object.assign(f.pilot, { mode: 'driving', x, y })
  assert.equal(shiftHint(f, true), 'Return to the helicopter')
  assert.equal(shiftMark(f).vehicles, 'helicopter')
  f.engine.stage = 'off'
  assert.equal(shiftMark(f).label, 'Home')
})

test('the evening guide waits for shutdown before sending the pilot to bed', () => {
  const f = startDay(morning(6))
  finish(f)
  f.time = 60
  f.engine.stage = 'idle'
  assert.match(shiftHint(f, false), /Return to the helicopter/)
  f.pilot.mode = 'seated'
  assert.match(shiftHint(f, false), /Hold I to shut down/)
  assert.match(shiftHint(f, true), /Hold RB \/ R1/)
  f.engine.stage = 'off'
  assert.match(shiftHint(f, false), /Sleep at your cabin/)
})

test('a pilot living at Turnoff can finish on either pad or in the basic clearing', () => {
  const f = startDay(morning(24, { cabin: { stage: 'home', roof: 'fixed', stove: 'fixed' } }))
  finish(f)
  f.time = 60
  f.pilot.mode = 'seated'
  f.engine.stage = 'running'
  const { x, y } = jobSites().find(s => s.name === 'Town green')
  Object.assign(f, { x, y, z: 75, grounded: false })
  f.parking.upgrades.helipad = true
  assert.equal(shiftHint(f, false), 'Fly home to Turnoff Cabin')
  assert.equal(shiftMark(f).x, cabinClearing.x)
  Object.assign(f, { x: 0, y: 0, z: 0, grounded: true })
  assert.match(shiftHint(f, false), /shut down/)
  assert.equal(shiftMark(f).label, 'Base')
  Object.assign(f, { grounded: false, z: 8 })
  assert.equal(shiftHint(f, false), 'Fly home to Turnoff Cabin')
  for (const helipad of [true, false]) {
    f.parking.upgrades.helipad = helipad
    Object.assign(f, cabinClearing, { grounded: false, z: cabinClearing.z + 4 })
    assert.equal(shiftHint(f, false), helipad ? 'Land at Turnoff Cabin' : 'Land in the clearing at Turnoff Cabin')
    assert.equal(shiftMark(f).x, cabinClearing.x)
    Object.assign(f, { grounded: true, z: cabinClearing.z })
    assert.match(shiftHint(f, false), /shut down/)
  }
})

test('each summer gives the pilot distinct requests, a morning note and personal rescue handoffs', () => {
  const thanks = new Set()
  for (const seed of [1, 7, 12, 21]) {
    const season = newSummer(seed), requests = new Set()
    for (let date = 1; date <= seasonLength; date++) {
      const plan = summerPlan(season, date)
      assert.ok(plan.note, String(date))
      for (const job of plan.jobs) {
        assert.ok(!requests.has(job.terms.request), job.id)
        requests.add(job.terms.request)
        if (job.priority === 'rescue') {
          assert.ok(acknowledgement(job), job.terms.client)
          thanks.add(acknowledgement(job))
        }
      }
      if (date === 7 || date === 54) {
        const pass = plan.jobs.find(j => j.terms.pass === 'smoke')
        assert.equal(pass.terms.client, date === 7 ? 'nate' : 'fran')
      }
    }
  }
  assert.equal(thanks.size, 15)
})

test('low fuel and an empty wallet with open credit use the pump advance', () => {
  const f = startDay({ ...morning(10), balance: 0 })
  f.engine.fuel = 0
  assert.ok(!helpAction(f, { help: 'manifest' }))
  assert.ok(fuelCredit(f) > 0)
  assert.ok(helpAction(f, { help: 'fuel', cents: 5000 }))
})

test('workshop purchases preserve reserves, and respect debt', () => {
  const order = (balance, season, extra) => statement(startDay({ ...morning(10, season), balance }).day, { extra }).receipt
  assert.equal(order(46000, {}, 'scarf').extra, undefined)
  assert.equal(order(500000, { tab: 1 }, 'truck').extra, undefined)
  assert.equal(order(500000, { extras: { truck: true } }, 'truck').extra, undefined)
  // Bo no longer paints the tail green.
  assert.equal(order(500000, { owing: 0 }, 'tail').extra, undefined)
  for (const [extra, price] of [['truck', 60000], ['helicopter', 180000]]) {
    const receipt = order(500000, {}, extra)
    assert.equal(receipt.extra, extra)
    assert.equal(receipt.cash, order(500000, {}, undefined).cash - price)
  }
})
