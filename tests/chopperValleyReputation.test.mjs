import assert from 'node:assert/strict'
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { projects } from '../src/games/chopperValley/community.ts'
import { acceptOffer, checkBoard, settle } from '../src/games/chopperValley/daybook.ts'
import { availableTours, offerTour, tourTerms } from '../src/games/chopperValley/guestFlights.ts'
import { readTown } from '../src/games/chopperValley/communitySave.ts'
import { order } from '../src/games/chopperValley/jobs.ts'
import { seasonOutlook } from '../src/games/chopperValley/outlook.ts'
import { cleanFlying, reputation, reviewText, standing } from '../src/games/chopperValley/reputation.ts'
import { checkRide, upset } from '../src/games/chopperValley/sentiment.ts'
import { newSummer, operatingReserve, settleSummer, statement } from '../src/games/chopperValley/season.ts'
import { validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'

function morning(number, changes = {}, balance = 500000) {
  const season = { ...newSummer(7), ...changes }
  season.plan = summerPlan(season, number)
  return { ...firstMorning(), number, balance, season }
}
function file(m) {
  return { data: JSON.stringify({ morning: m }), getItem() { return this.data },
    setItem(_, data) { if (this.full) throw Error('disk full'); this.data = data } }
}
function finish(day, job, rate = 0) {
  if (job.offer) assert.ok(acceptOffer(day, job, 15), job.id)
  job.transport = 'helicopter'
  settle(day, job, job.agreed, 20, job.terms.title, rate)
  assert.ok(job.paid)
}
const home = { stage: 'home', roof: 'fixed', stove: 'fixed' }

test('reputation comes from settled facts, with credit for old cabins, rescues and purchases', () => {
  const opening = { ...newSummer(7), rescued: 7, cabin: { ...home, swing: true },
    extras: { scarf: true, truck: true, helicopter: true, gym: true, helipad: true },
    owned: 31, owing: 0, keepsakes: { bread: true } }
  assert.equal(reputation(opening), 33)
  const f = startDay(morning(32, opening))
  checkBoard(f.day, 3)
  for (const j of f.day.jobs) finish(f.day, j)
  const pristine = structuredClone(f.day)
  const result = settleSummer(f.day, {})
  assert.deepEqual(f.day, pristine)
  assert.deepEqual(settleSummer(f.day, {}), result)
  assert.equal(result.town.clean, 1)
  assert.equal(reputation(result), 36)
  assert.deepEqual(result.town.gifts, { lamp: 33 })
  assert.equal(standing(24).name, 'Known')
  assert.equal(standing(75).name, 'First call')
})

test('a rescued patient always counts, even after a bumpy landing or a fine, and an unrelated mood is separate', () => {
  const f = startDay(morning(2))
  checkBoard(f.day, 5)
  finish(f.day, f.day.jobs[0])
  finish(f.day, f.day.jobs[1])
  upset(f, 'doug')
  assert.ok(cleanFlying(f.day))
  assert.equal(reputation(settleSummer(f.day, {})), 3)
  f.riders = [{ mode: 'riding', person: f.staff.find(p => p.profile.id === 'doug') }]
  f.time = f.touchdown = 30
  f.landingRate = 3
  checkRide(f, 1 / 60)
  assert.equal(reputation(settleSummer(f.day, {})), 2)
  delete f.day.shift.roughFlight
  f.day.record.total = 6500
  assert.equal(reputation(settleSummer(f.day, {})), 2)
  f.day.record.total = 0
  for (const j of f.day.jobs) j.transport = 'truck'
  assert.equal(reputation(settleSummer(f.day, {})), 2)
})

test('only optional visitor holidays earn the extra line and tips never compound it', () => {
  const changes = { rescued: 25, extras: { helicopter: true } }
  const { day } = startDay(morning(15, changes))
  const j = day.jobs[1], old = morning(15).season.plan.jobs[1]
  assert.equal(j.premium, Math.round(old.holiday * .20 / 100) * 100)
  assert.equal(j.agreed, old.agreed + j.premium)
  assert.equal(j.referral, 'breakfast')
  assert.equal(day.jobs[0].premium, undefined)
  j.guide = 'landmarks'
  j.discount = 3700
  const base = old.agreed - j.discount
  finish(day, j, .10)
  assert.equal(j.thanks, Math.round(base * .1 / 100) * 100)
  assert.equal(j.polish, j.thanks)
  assert.equal(j.tip, Math.round(base * .15 / 100) * 100)
  assert.equal(day.earnings, base + j.premium + j.thanks + j.polish + j.tip)
  for (const date of [4, 16, 24, 32, 48, 56, 58]) {
    for (const trip of morning(date, changes).season.plan.jobs) {
      assert.equal(trip.premium, undefined, trip.id)
    }
  }
})

test('reviews reflect the actual trip, one per party per stay, and a fresh guest gets a fresh chance', () => {
  const { day } = startDay(morning(15, { extras: { scarf: true }, rescued: 13 }))
  const ride = day.jobs[1]
  ride.pepper = true
  finish(day, ride, .2)
  const result = settleSummer(day, {})
  assert.equal(result.town.gifts.portrait, undefined, 'Sal’s gift comes first')
  assert.equal(result.town.gifts.mug, 16)
  assert.equal(result.town.reviews[0].guest, 'iris')
  assert.match(reviewText(result.town.reviews[0]), /scarf/)
  assert.deepEqual(result.town.posted, { iris: 17, cal: 17 })
  assert.equal(result.town.breakfasts, 1)
  const back = startDay(morning(17, result)).day
  finish(back, back.jobs[0], .1)
  const last = settleSummer(back, {})
  assert.equal(last.town.reviews.length, 1)
  assert.equal(last.town.gifts.portrait, 18)
  const different = startDay(morning(18, last)).day
  finish(different, different.jobs[1], .1)
  assert.equal(settleSummer(different, {}).town.reviews.length, 2)
  delete ride.thanks
  assert.equal(settleSummer(day, {}).town.reviews.length, 0)
})

test('private route choice survives reload, preserves the original pickup, and rolls back with the morning', () => {
  const m = morning(59, { rescued: 38 })
  const store = file(m), session = summerSession(store)
  session.board('open')
  const { day } = session.flight
  const index = day.jobs.findIndex(j => j.id === 'last-song')
  const original = day.jobs[index]
  assert.deepEqual(availableTours(m.season, original), ['alternative', 'private'])
  assert.equal(session.board({ index, tour: 'private', sights: ['Dam works', 'Dam works'] }), false)
  const request = { index, tour: 'private', sights: ['Fox ridge', 'Lake shore'] }
  const quote = offerTour(day, original, request)
  assert.ok(session.board(request))
  assert.equal(session.board(request), false)
  assert.deepEqual(order(day.jobs[index]).sights, request.sights)
  assert.deepEqual(day.morning.season.plan, m.season.plan)
  const back = summerSession(store)
  const chosen = back.flight.day.jobs[index]
  assert.equal(chosen.tour, 'private')
  assert.equal(chosen.agreed, quote.agreed)
  assert.deepEqual(order(chosen).sights, request.sights)
  assert.equal(order(chosen).from, order(original).from)
  assert.equal(order(chosen).to, order(original).to)
  assert.deepEqual(order(back.restart().day.jobs[index]), order(original))
  for (const date of [3, 19, 29, 41, 45, 49, 57]) {
    const after = morning(date, { rescued: 40 })
    for (const j of after.season.plan.jobs) assert.deepEqual(availableTours(after.season, j), [])
  }
})

test('Martin’s map gives a distinct flight and Zed keeps the route Owen found', () => {
  const town = readTown({ clean: 75, builds: { maps: { ordered: 25, opened: 28 } } })
  for (const survey of ['crossing', 'channel']) {
    const s = morning(52, { town, keepsakes: { survey } }).season
    const j = s.plan.jobs.find(j => j.id === 'quiet-water')
    assert.ok(j.referral)
    assert.deepEqual(availableTours(s, j), [])
  }
  const routes = new Set()
  for (let seed = 0; seed < 12; seed++) for (const date of [31, 36, 39, 52, 59, 68, 71, 73, 76, 79]) {
    const s = morning(date, { seed, town }).season
    for (const j of s.plan.jobs) {
      if (!availableTours(s, j).includes('map')) continue
      const t = tourTerms(j.terms, { tour: 'map' })
      assert.notDeepEqual(t.sights, j.terms.sights)
      assert.ok(!t.sights.includes(t.to) && !t.sights.includes(t.from))
      routes.add(j.id)
    }
  }
  assert.ok(routes.has('cave-mouth') && routes.has('tour'))
})

test('a project never changes the aircraft payment, borrows, double orders or eats the reserve', () => {
  const { day } = startDay(morning(30))
  day.shift.favors = { map: 'corrected' }
  const cost = projects.maps.price
  day.morning.balance = cost + operatingReserve + statement(day).receipt.spent + 1234
  const draft = { payment: 1234, project: 'maps' }
  assert.equal(statement(day, draft).receipt.cash, operatingReserve)
  assert.equal(statement(day, { ...draft, payment: 1235 }).receipt.project, undefined)
  assert.equal(statement(day, { ...draft, extra: 'scarf' }).receipt.project, undefined)
  day.morning.season.tab = 100
  assert.equal(statement(day, draft).receipt.project, undefined)
  day.morning.season.tab = 0
  const result = settleSummer(day, draft)
  assert.equal(result.town.invested, cost)
  assert.equal(result.receipt.payment, 1234)
  assert.equal(result.town.builds.maps.ordered, 30)
  assert.equal(reputation(result), reputation(settleSummer(day, {})))
  assert.ok(seasonOutlook(day, draft).short >= seasonOutlook(day).short)
  const following = startDay(morning(31, result))
  assert.equal(statement(following.day, draft).receipt.project, undefined)
  const { day: final } = startDay(morning(60, { owing: 1 }))
  final.shift.favors = { map: 'corrected' }
  assert.equal(statement(final, { project: 'maps' }).receipt.project, undefined)
  assert.equal(statement(final, { payment: 1, project: 'maps' }).receipt.project, 'maps')
})

test('a night rescue, reload and failed write keep an order as a draft until a single successful settlement', () => {
  const store = file(morning(54))
  const session = summerSession(store), f = session.flight
  f.time = 5
  checkBoard(f.day, f.time)
  for (const job of f.day.jobs) if (!job.overnight) finish(f.day, job)
  f.day.shift.favors = { map: 'corrected' }
  const night = session.sleep(false, { project: 'maps', payment: 200 })
  assert.ok(night.day.shift.alarm)
  assert.equal(night.day.morning.season.town, undefined)
  const back = summerSession(store), { day } = back.flight
  assert.equal(day.shift.draft.project, 'maps')
  assert.equal(day.shift.favors.map, 'corrected')
  assert.ok(back.board(day.jobs.findIndex(j => j.overnight)))
  finish(day, day.jobs.find(j => j.overnight))
  const expected = statement(day, day.shift.draft).receipt
  const saved = store.data
  store.full = true
  assert.equal(back.sleep(false, day.shift.draft).day, day)
  assert.equal(store.data, saved)
  store.full = false
  assert.equal(back.sleep(false, day.shift.draft).day.morning.number, 55)
  const result = summerSession(store).flight.day.morning.season
  assert.deepEqual(result.receipt, expected)
  assert.equal(result.town.invested, projects.maps.price)
  assert.equal(result.rescued, 1)
  assert.equal(result.town.builds.maps.ordered, 54)
})

test('malformed posts and household items are dropped independently of a valid purchase', () => {
  const { day } = startDay(morning(30))
  day.shift.favors = { map: 'corrected' }
  const s = settleSummer(day, { project: 'maps' })
  s.town.reviews.push(null, { guest: 'kit' })
  s.town.gifts = { lamp: 'true', sofa: 31 }
  s.town.work.displayed = ['sofa', 'lamp', 'mug']
  assert.ok(validSummerPlan(s))
  assert.deepEqual(s.town.reviews, [])
  assert.deepEqual(s.town.gifts, {})
  assert.equal(s.town.work.displayed, undefined)
  assert.equal(s.town.builds.maps.ordered, 30)
})
