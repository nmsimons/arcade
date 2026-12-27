import assert from 'node:assert/strict'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { sill } from '../src/games/chopperValley/buildings/rooms.ts'
import { eddieExchange, eddieNote } from '../src/games/chopperValley/eddie.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { exchange, stepExchanges } from '../src/games/chopperValley/exchanges.ts'
import { neighbours } from '../src/games/chopperValley/district.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { homeLot, ruthVisiting } from '../src/games/chopperValley/home.ts'
import { atBreakfast, minaExchange, minaNote } from '../src/games/chopperValley/mina.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { collectKeepsakes, summerLetters } from '../src/games/chopperValley/summerStories.ts'
import { validShift, validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { cabinPrompt } from '../src/games/chopperValley/turnoff.ts'
import { sandingStroke, sandingTime, workbench } from '../src/games/chopperValley/tableLeaf.ts'
import { startConversation } from '../src/games/chopperValley/conversation.ts'
import { atDesk, startDay, stepDay, summerMorning, tomorrow } from '../src/games/chopperValley/workingDay.ts'

function morning(number, mina, seed = 7) {
  const m = summerMorning(seed)
  m.number = number
  if (mina) m.season.keepsakes = { mina }
  m.season.plan = summerPlan(m.season, number)
  return m
}
function place(f, { x, y }, z = 0) {
  Object.assign(f.pilot, { mode: 'walking', x, y, z })
  stand(f.pilot)
  f.rooms.resume(f, 0)
}
function visit(m) {
  const store = {
    data: JSON.stringify({ morning: m }),
    getItem() { return this.data },
    setItem(_, data) { this.data = data },
  }
  const session = summerSession(store)
  session.flight.time = 25
  return { session, store, reload: () => summerSession(store).flight }
}
const mina = f => f.staff.find(p => p.profile.id === 'mina')
const green = { x: 387.67, y: 92.66 }
const use = { ...neutral(), interact: true }
const reply = { ...neutral(), reply: true }

function withPassenger(m, id, passenger) {
  const f = startDay(m)
  const d = f.day
  d.selected = d.jobs.findIndex(j => j.id === id)
  Object.assign(d.jobs[d.selected], { offer: undefined, aboard: true })
  Object.assign(f, { time: 20, grounded: false, z: 80 })
  f.pilot.mode = 'seated'
  const person = f.staff.find(a => a.profile.id === passenger)
  assert.ok(person)
  f.riders = [{ person, mode: 'riding' }]
  return f
}

// Let every line play out. Only tap X on a visible invitation.
function listen(f, tick = input => stepDay(f, input, 0)) {
  const heard = []
  let current
  for (let frames = 0; frames < 1800 && f.day.shift.firstWeek?.turn; frames++) {
    const line = exchange(f)
    if (line && current !== line.until) {
      heard.push(line.text)
      current = line.until
      assert.doesNotMatch(line.text, /\n/)
    }
    tick(line?.reply ? reply : neutral())
  }
  assert.equal(f.day.shift.firstWeek?.turn, undefined)
  return heard
}

test('only an invitation back opens the quiet last scene at either kitchen table', () => {
  for (const moved of [true, false]) for (const answer of [true, false]) {
    const m = morning(63)
    Object.assign(m.season, { winterWeek: true, hired: true, owing: 0 })
    if (moved) m.season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
    m.season.plan = summerPlan(m.season, 63)
    const { session, store } = visit(m)
    const f = session.flight
    const nate = f.staff.find(a => a.profile.id === 'nate')
    place(f, { x: nate.x - .6, y: nate.y }, nate.z)
    assert.ok(startConversation(f))
    assert.equal(exchange(f)?.reply, true)
    if (answer) listen(f, input => session.tick(input, 0))
    else for (let i = 0; i < 500; i++) session.tick(neutral(), 0)
    const lot = homeLot(f.day)
    place(f, moved ? worldPoint(lot, 1.8, -1.01) : worldPoint(lot, 1.864, 1.04), lot.z + sill)
    assert.equal(f.rooms.name, 'Kitchen')
    if (!answer) {
      assert.equal(cabinPrompt(f), undefined)
      assert.equal(atDesk(f), 'board')
      assert.equal(workbench(f), undefined)
      continue
    }
    assert.match(cabinPrompt(f), /table leaf/)
    assert.equal(atDesk(f), undefined)
    session.tick(use, 0)
    assert.equal(typeof f.day.shift.sanding, 'number')
    session.tick({ ...neutral(), walk: { x: .4, y: 0 } }, 0)
    assert.equal(f.day.shift.sanding, undefined)
    session.tick(use, 0)
    for (let i = 0; i < 69; i++) session.tick(neutral(), 0)
    session.save()
    const again = summerSession(store)
    const resumed = again.flight
    assert.equal(resumed.time, f.time)
    assert.equal(resumed.day.shift.sanding, f.day.shift.sanding)
    assert.equal(typeof resumed.day.shift.sanding, 'number')
    for (let i = 0; i < sandingTime * 60; i++) again.tick(neutral(), 0)
    assert.equal(resumed.day.shift.sanding, 'done')
    assert.equal(cabinPrompt(resumed), undefined)
    assert.equal(atDesk(resumed), 'board')
    assert.equal(summerSession(store).flight.day.shift.sanding, 'done')
  }
  assert.ok(Math.abs(sandingStroke(.38).speed) > .9)
  assert.ok(Math.abs(sandingStroke(3).speed) < .001)
})

test('Kit mentions the north regardless of address, then points Jason to Mina after check-in', () => {
  const m = morning(10)
  m.season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
  for (const day of [morning(10), m, morning(21)]) {
    const f = startDay(day)
    for (let i = 0; i < 210; i++) stepDay(f, neutral(), 0)
    if (day.number === 10) {
      assert.equal(exchange(f).text, 'Kit · ' + dialogue.cabin.afterSummer)
      assert.equal(exchange(f).reply, true)
      stepDay(f, reply, 0)
      assert.equal(exchange(f).text, 'Jason · ' + dialogue.cabin.north)
      continue
    }
    assert.equal(exchange(f).text, 'Kit · ' + dialogue.cabin.runner)
    assert.deepEqual(listen(f), ['Kit · ' + dialogue.cabin.runner, 'Jason · ' + dialogue.dispatch.name, 'Kit · ' + dialogue.dispatch.know])
    const guest = mina(f)
    assert.equal(guest.trip.action, 'Checking in')
    assert.equal(minaExchange(f, guest), undefined)
    for (let i = 0; i < 1400 && !atBreakfast(guest); i++) {
      f.time += .1
      updateStaff(f, .1)
    }
    assert.ok(atBreakfast(guest))
    assert.equal(f.day.shift.mina, undefined)
  }
})

test('both trail flights still start with Mina as a passenger, with or without a reunion', () => {
  for (const seed of [1, 3]) {
    const first = startDay(morning(22, undefined, seed))
    const second = startDay(morning(22, 'hello', seed))
    for (const f of [first, second]) {
      assert.equal(mina(f).trip.period, 'pickup')
      assert.equal(minaExchange(f, mina(f)), undefined)
      assert.equal(minaNote(f.day), undefined)
    }
    const [a, b] = [first, second].map(f => f.day.jobs[0])
    assert.equal(a.id, seed === 1 ? 'footing' : 'switchbacks')
    assert.ok(a.terms.request.includes(dialogue.summer.breakfast))
    assert.match(b.terms.request, /roll for Pepper/)
    assert.deepEqual({ ...a.terms, request: b.terms.request }, b.terms)
  }
})

test('Pepper is recognised in person and Jason can leave the invitation open across shifts', () => {
  const { session, reload } = visit(morning(23))
  const f = session.flight
  place(f, green)
  Object.assign(f.pepper, { ...green, y: 94, z: 0, awake: true })
  session.tick(use, 0)
  assert.equal(exchange(f).text, 'Mina · ' + dialogue.mina.pocket)
  assert.equal(reload().day.shift.mina, 'hello')
  assert.equal(exchange(reload()).text, exchange(f).text)
  assert.deepEqual(listen(f, input => session.tick(input, 0)), ['Mina · ' + dialogue.mina.pocket, 'Jason · ' + dialogue.mina.left])
  session.tick(use, 0)
  assert.equal(reload().day.shift.mina, 'invited')
  assert.equal(f.day.morning.season.keepsakes?.mina, undefined)
  const later = startDay(tomorrow(f))
  assert.equal(minaExchange(later, mina(later))[0], 'Stay for breakfast')
  assert.equal(startDay(f.day.morning).day.shift.mina, undefined)
})

test('breakfast is optional and free, with a card to take away on the last morning', () => {
  const f = startDay(morning(27, 'invited'))
  f.time = 25
  place(f, green)
  const jobs = f.day.jobs.map(j => j.id)
  const earnings = f.day.earnings
  for (const [stage, words] of [
    ['table', dialogue.mina.table], ['stairs', dialogue.mina.answer],
    ['winter', dialogue.mina.eddie], ['race', dialogue.mina.pencil],
  ]) {
    stepDay(f, use, 0)
    assert.equal(f.day.shift.mina, stage)
    assert.ok(listen(f).some(line => line.includes(words)))
  }
  assert.equal(f.day.earnings, earnings)
  assert.deepEqual(f.day.jobs.map(j => j.id), jobs)
  assert.equal(minaExchange(f, mina(f)), undefined)
  const next = startDay(tomorrow(f))
  assert.equal(mina(next), undefined)
  assert.match(minaNote(next.day), /fridge/)
  assert.ok(summerLetters(next.day.morning.season).some(l => l.from === 'Mina'))
  assert.equal(minaNote(startDay(morning(28, 'invited')).day), undefined)
})

test('either fridge takes the card, and pinning survives an immediate reload', () => {
  for (const home of [true, false]) {
    const m = morning(28, 'race')
    if (home) m.season.cabin = { stage: 'home', stove: 'fixed', roof: 'fixed' }
    const { session, reload } = visit(m)
    const f = session.flight
    const lot = homeLot(f.day)
    assert.equal(cabinPrompt(f), undefined)
    place(f, home ? worldPoint(lot, 1.32, -2.3) : worldPoint(lot, 1.45, -.98), lot.z + sill)
    assert.equal(atDesk(f), undefined)
    assert.match(cabinPrompt(f), /Pin Mina/)
    session.tick(use, 0)
    assert.equal(reload().day.shift.mina, 'pinned')
    assert.equal(tomorrow(f).season.keepsakes.mina, 'pinned')
    assert.equal(m.season.keepsakes.mina, 'race')
    assert.equal(minaNote(f.day), undefined)
  }
})

test('a damaged story field leaves the rest of the summer usable', () => {
  const m = morning(23, 'unknown')
  assert.ok(validSummerPlan(m.season))
  assert.equal(m.season.keepsakes?.mina, undefined)
  const { day } = startDay(morning(24, 'stairs'))
  day.shift.mina = 'toString'
  assert.ok(validShift(day))
  assert.equal(day.shift.mina, 'stairs')
})

test('a card gets one call from Kit on Nell’s flight, and Mina knows if Jason answered', () => {
  for (const [card, answer] of [[undefined, false], ['race', true], ['pinned', false]]) {
    const f = withPassenger(morning(27, card), 'wet-boots', 'nell')
    f.grounded = true
    stepExchanges(f, neutral())
    assert.equal(exchange(f), undefined)
    f.grounded = false
    stepExchanges(f, neutral())
    if (!card) {
      assert.equal(exchange(f), undefined)
      continue
    }
    assert.equal(exchange(f).text, 'Kit · ' + dialogue.bus.leave)
    if (answer) {
      stepExchanges(f, reply)
      assert.equal(exchange(f).text, 'Jason · ' + dialogue.bus.ten)
      f.time = exchange(f).until
      stepExchanges(f, neutral())
      assert.equal(exchange(f).text, 'Kit · ' + dialogue.bus.sure)
    }
    f.time = exchange(f).until
    stepExchanges(f, neutral())
    stepExchanges(f, neutral())
    assert.equal(exchange(f), undefined)
    assert.equal(minaExchange(f, mina(f))[2], answer ? 'goodbye' : 'onTime')
    f.day.dusk = f.time
    assert.equal(minaExchange(f, mina(f)), undefined)
  }
})

test('the Bells recognize the house from their regular flight with no detour or second request', () => {
  assert.deepEqual(morning(34).season.plan.jobs.map(j => j.id), ['missing-marker'])
  const m = morning(35)
  assert.equal(m.season.plan.part, undefined)
  const f = withPassenger(m, 'bell-cabin', 'lara')
  const house = neighbours.homestead.lot
  f.y = house.y
  f.x = house.x + 300
  stepExchanges(f, neutral())
  assert.equal(exchange(f), undefined)
  f.x = house.x + 150
  stepExchanges(f, neutral())
  assert.equal(exchange(f).text, 'Lara · ' + dialogue.bells.roof)
  f.time += 8
  stepExchanges(f, neutral())
  stepExchanges(f, neutral())
  assert.equal(exchange(f), undefined)
  assert.equal(f.day.jobs[f.day.selected].visits, 0)
  assert.deepEqual(f.day.shift.firstWeek.answered, [])
})

test('Ruth can try Eddie’s swing once on the day off and the visit survives a reload', () => {
  const m = morning(51)
  assert.ok(!ruthVisiting(startDay(m).day))
  m.season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
  assert.ok(!ruthVisiting(startDay(m).day))
  m.season.cabin.swing = true
  const { session, reload } = visit(m)
  const f = session.flight
  assert.ok(ruthVisiting(f.day))
  const ruth = f.staff.find(p => p.profile.id === 'ruth')
  assert.match(ruth.trip.action, /swing/)
  place(f, { x: ruth.x + 1, y: ruth.y - 1 }, ruth.z)
  session.tick(use, 0)
  assert.equal(exchange(f).text, 'Ruth · ' + dialogue.porch.dad)
  session.save()
  assert.equal(exchange(reload()).text, exchange(f).text)
  assert.deepEqual(listen(f, input => session.tick(input, 0)),
    ['Ruth · ' + dialogue.porch.dad, 'Jason · ' + dialogue.porch.high, 'Ruth · ' + dialogue.porch.screen])
  session.tick(use, 0)
  assert.equal(exchange(f), undefined)
  m.number = 52
  m.season.plan = summerPlan(m.season, 52)
  assert.ok(!ruthVisiting(startDay(m).day))
})

test('a pre-visit save never puts a Dispatch or kiln route on the pier or porch', () => {
  const m = morning(51)
  m.season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed', swing: true }
  const wedding = visit(morning(42)), porch = visit(m)
  for (const [visit, old, id, action] of [[wedding, porch, 'kit', /vows/], [porch, wedding, 'ruth', /swing/]]) {
    visit.session.save()
    old.session.save()
    const save = JSON.parse(visit.store.data)
    const worker = JSON.parse(old.store.data).state.staff.find(a => a.id === id)
    assert.equal(worker.trip.period, 'morning')
    save.state.staff = save.state.staff.map(a => a.id === id ? worker : a)
    visit.store.data = JSON.stringify(save)
    const resumed = visit.reload()
    const guest = resumed.staff.find(a => a.profile.id === id)
    assert.equal(resumed.time, visit.session.flight.time)
    assert.match(guest.trip.action, action)
    assert.equal(guest.trip.period, undefined)
    for (const j of resumed.day.jobs) if (j.id === 'flowers') j.paid = true
    updateStaff(resumed, 1 / 60)
    assert.match(guest.trip.action, action)
  }
})

test('the card, forwarding address, parts list and hospital call remember an answer, not a prompt', () => {
  for (const [date, scene, flag, id] of [[4, 'name', 'card', 'two-rolls'], [11, 'mail', 'forwarding', 'registered'],
    [20, 'hinges', 'hinges'], [42, 'bakery', 'calledJune'], [48, 'winterList', 'winterList']]) {
    const { day } = startDay(morning(date))
    day.shift.firstWeek = { seen: [scene], answered: [] }
    assert.equal(collectKeepsakes(day)[flag], undefined)
    day.shift.firstWeek.answered.push(scene)
    if (id) {
      assert.equal(collectKeepsakes(day)[flag], undefined)
      day.jobs.find(j => j.id === id).paid = true
    }
    assert.equal(collectKeepsakes(day)[flag], true)
  }
  for (const date of [1, 41]) {
    const { day } = startDay(morning(date))
    day.jobs.find(j => j.id === 'relay').paid = true
    assert.equal(collectKeepsakes(day).lights, date === 41 || undefined)
  }
  for (const past of [{}, { card: true }, { forwarding: true }, { card: true, forwarding: true }]) {
    const m = morning(58)
    m.season.keepsakes = past
    const f = withPassenger(m, 'two-rolls', 'jo')
    stepExchanges(f, neutral())
    assert.equal(f.day.shift.firstWeek.turn?.scene, past.card ? past.forwarding ? 'address' : 'cards' : undefined)
  }
})

test('Eddie spends the day off at Dispatch even if Jason skipped the lift and the cabin', () => {
  const { session, reload } = visit(morning(30))
  const f = session.flight
  const eddie = f.staff.find(a => a.profile.id === 'eddie')
  assert.match(eddieNote(f.day), /Riverside Dispatch/)
  assert.equal(f.day.jobs.length, 0)
  place(f, { x: eddie.x + 1, y: eddie.y })
  for (const line of [dialogue.eddie.promise, dialogue.eddie.yard, dialogue.eddie.may, dialogue.eddie.call]) {
    session.tick(use, 0)
    assert.ok(listen(f, input => session.tick(input, 0)).some(text => text.includes(line)))
  }
  assert.equal(eddieExchange(f, eddie), undefined)
  assert.equal(eddieNote(f.day), undefined)
  assert.equal(reload().day.shift.eddie.talk, 'offer')
  const next = startDay(tomorrow(f))
  assert.equal(next.staff.some(a => a.profile.id === 'eddie'), false)
  assert.equal(next.day.morning.season.keepsakes.eddie.talk, 'offer')
  assert.equal(next.day.morning.season.cabin, undefined)
})

test('Eddie remembers the lift, helps with the roof and leaves a porch swing behind', () => {
  for (const roof of [undefined, 'loaded', 'fixed']) {
    const m = morning(30)
    m.season.keepsakes = { eddie: { rigged: true } }
    m.season.cabin = { stage: 'key', roof }
    const { session, reload } = visit(m)
    const f = session.flight
    const eddie = f.staff.find(a => a.profile.id === 'eddie')
    assert.match(eddieNote(f.day), /Turnoff Cabin/)
    place(f, { x: eddie.x, y: eddie.y - 1.3 }, eddie.z)
    for (const line of [dialogue.eddie.lean, ...(roof === 'fixed' ? [] : [dialogue.eddie.roof]), dialogue.eddie.truck]) {
      session.tick(use, 0)
      assert.ok(listen(f, input => session.tick(input, 0)).some(text => text.includes(line)))
    }
    assert.equal(m.season.cabin.swing, undefined)
    assert.equal(m.season.cabin.roof, roof)
    assert.equal(m.season.keepsakes.eddie.talk, undefined)
    const resumed = reload()
    for (const day of [resumed, startDay(tomorrow(resumed))]) {
      assert.equal(day.day.shift.cabin.stage, 'key')
      assert.equal(day.day.shift.cabin.roof, 'fixed')
      assert.equal(day.day.shift.cabin.stove, undefined)
      assert.equal(day.day.shift.cabin.swing, true)
      assert.equal(day.parking.upgrades.swing, true)
    }
  }
})
