import assert from 'node:assert/strict'
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { sill } from '../src/games/chopperValley/buildings/rooms.ts'
import { eddieExchange, eddieNote } from '../src/games/chopperValley/eddie.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { homeLot } from '../src/games/chopperValley/home.ts'
import { atBreakfast, minaExchange, minaNote } from '../src/games/chopperValley/mina.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { summerLetters } from '../src/games/chopperValley/summerStories.ts'
import { validShift, validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { cabinPrompt } from '../src/games/chopperValley/turnoff.ts'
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
  return { session, reload: () => summerSession(store).flight }
}
const mina = f => f.staff.find(p => p.profile.id === 'mina')
const green = { x: 387.67, y: 92.66 }
const use = { ...neutral(), interact: true }

test('Kit mentions the north regardless of address, then points Jason to Mina after check-in', () => {
  const m = morning(10)
  m.season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
  for (const day of [morning(10), m, morning(21)]) {
    const f = startDay(day)
    for (let i = 0; i < 210; i++) stepDay(f, neutral(), 0)
    if (day.number === 10) {
      assert.match(f.day.notice, /Eddie’s holding/)
      continue
    }
    assert.match(f.day.notice, /Switchback/)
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
    assert.match(a.terms.request, /picnic table/)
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
  assert.match(f.day.notice, /which pocket/)
  assert.equal(reload().day.shift.mina, 'hello')
  for (let i = 0; i < 150; i++) session.tick(neutral(), 0)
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
  for (const [stage, words] of [['table', /split up/], ['stairs', /So did I/], ['winter', /Eddie/], ['race', /In pencil/]]) {
    stepDay(f, use, 0)
    assert.equal(f.day.shift.mina, stage)
    assert.match(f.day.notice, words)
    for (let i = 0; i < 150; i++) stepDay(f, neutral(), 0)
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

test('Eddie spends the day off at Dispatch even if Jason skipped the lift and the cabin', () => {
  const { session, reload } = visit(morning(30))
  const f = session.flight
  const eddie = f.staff.find(a => a.profile.id === 'eddie')
  assert.match(eddieNote(f.day), /Riverside Dispatch/)
  assert.equal(f.day.jobs.length, 0)
  place(f, { x: eddie.x + 1, y: eddie.y })
  for (const line of [/Black coffee/, /Pepper/, /May/, /Either way/]) {
    session.tick(use, 0)
    assert.match(f.day.notice, line)
    for (let i = 0; i < 150; i++) session.tick(neutral(), 0)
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
    for (const line of [/lean left/, ...(roof === 'fixed' ? [] : [/new roof/]), /level in the truck/]) {
      session.tick(use, 0)
      assert.match(f.day.notice, line)
      for (let i = 0; i < 145; i++) session.tick(neutral(), 0)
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
