import test from 'node:test'
import assert from 'node:assert/strict'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { firstMorning, startDay, tomorrow } from '../src/games/chopperValley/workingDay.ts'
import { bunkhouse, campPosts, campRoof } from '../src/games/chopperValley/camp.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { coverHeight, deckHeight, walkingHeight, obstruction } from '../src/games/chopperValley/valley.ts'
import { newSummer, settleSummer, statement } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { projectOptions, projects, opened, favors } from '../src/games/chopperValley/community.ts'
import { readTown } from '../src/games/chopperValley/communitySave.ts'
import { shiftHint } from '../src/games/chopperValley/shiftGuide.ts'
import { reputation } from '../src/games/chopperValley/reputation.ts'
import { neighborStop, neighborMark, neighborPrompt, carryingRolls, openErrands } from '../src/games/chopperValley/neighbors.ts'
import { checkBoard, declineCost, settle } from '../src/games/chopperValley/daybook.ts'
import { checkJobs, jobSites, order, selectJob, shopping } from '../src/games/chopperValley/jobs.ts'
import { stepOrder } from '../src/games/chopperValley/extraWork.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { cameraDrop, cameraSubjects } from '../src/games/chopperValley/aerial.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { price } from '../src/games/chopperValley/story/rates.ts'

const allOpen = Object.fromEntries(['maps','oven','shelter','lodge'].map(id => [id, { ordered: 38, opened: 41 }]))
function morning(number, town = {}, changes = {}) {
  const season = { ...newSummer(7), town: readTown(town), ...(number > 60 && { hired: true, owing: 0 }), ...changes }
  season.plan = summerPlan(season, number)
  assert.ok(validSummerPlan(season), 'day ' + number)
  return { ...firstMorning(), number, balance: 850000, season }
}
function open(m) {
  const store = { data: JSON.stringify({ morning: m }), getItem() { return this.data }, setItem(_, s) { this.data = s } }
  const session = summerSession(store)
  assert.equal(session.flight.day.morning.number, m.number)
  session.flight.time = 3
  session.board('open')
  return { session, store }
}

function visit(session, id) {
  const f = session.flight
  const { point, road, driving, stop } = neighborStop(f)
  assert.equal(stop, id)
  assert.ok(neighborMark(f))
  if (driving) Object.assign(f.truck, road, { speed: 0 })
  Object.assign(f.pilot, { x: point.x, y: point.y, z: point.z, mode: 'walking', focus: 1 })
  f.rooms.resume(f, 0)
  stand(f.pilot)
  assert.equal(f.rooms.cut.lot, point.lot)
  assert.ok(neighborPrompt(f))
  session.tick({ ...neutral(), interact: true }, 0)
  assert.notEqual(neighborStop(f)?.stop, id)
}

test('Martin’s picture uses the flight camera, has no fee, and unlocks one optional order at the counter', () => {
  assert.ok(!openErrands(startDay(morning(24)).day).includes('proof'))
  const { session, store } = open(morning(25))
  assert.ok(session.board({ favor: 'proof' }))
  const f = session.flight, orders = f.day.shift.orders
  assert.equal(orders.practice, 'approach')
  assert.equal(summerSession(store).flight.day.shift.favor, 'proof')
  const target = cameraSubjects.approach
  Object.assign(f, { x: target.x, y: target.y, z: target.z + target.height + cameraDrop,
    grounded: false, autoHover: true, roll: 0, pitch: 0, yawRate: 0 })
  f.engine.stage = 'running'
  f.pilot.mode = 'seated'
  Object.assign(orders.camera, { tilt: Math.PI / 2, open: true })
  for (let i = 0; i < 120; i++) {
    f.time += dt
    stepOrder(f, neutral(), dt)
  }
  assert.equal(orders.approach?.id, 'approach')
  assert.equal(orders.active, undefined)
  assert.equal(orders.ticks, 0)
  assert.deepEqual(orders.prints, [])
  assert.deepEqual(orders.receipts, [])
  assert.equal(f.day.earnings, 0)
  assert.equal(favors(f.day).map, 'proof')
  assert.ok(!projectOptions(f.day).includes('maps'))
  session.save()
  const resumed = summerSession(store)
  visit(resumed, 'print')
  const back = summerSession(store).flight.day
  assert.equal(favors(back).map, 'corrected')
  assert.deepEqual(projectOptions(back), ['maps'])
  assert.ok(!resumed.board({ favor: 'proof' }))
  const free = settleSummer(back, {})
  const print = settleSummer(back, { project: 'maps' })
  assert.equal(reputation(free), 3)
  assert.equal(reputation(print), 3)
  assert.equal(free.receipt.cash - print.receipt.cash, projects.maps.price)
  assert.equal(print.town.builds.maps.ordered, 25)
  assert.equal(free.town.builds.maps, undefined)
})

test('boxes take the SUV to two different counters, resume on the next day and never charge again', () => {
  const town = { builds: { maps: { ordered: 30 } }, invested: projects.maps.price, work: { map: 'corrected' } }
  const { session, store } = open(morning(31, town))
  assert.ok(session.board({ favor: 'boxes' }))
  assert.equal(neighborMark(session.flight).vehicles, 'truck')
  visit(session, 'load')
  const resumed = summerSession(store)
  assert.equal(favors(resumed.flight.day).boxes, 'loaded')
  visit(resumed, 'val')
  const s = settleSummer(resumed.flight.day, {})
  assert.equal(s.town.work.boxes, 'hotel')
  assert.ok(!opened(s, 'maps'))
  const tomorrow = open(morning(32, s.town)).session
  assert.ok(tomorrow.board({ favor: 'boxes' }))
  visit(tomorrow, 'lucia')
  const result = settleSummer(tomorrow.flight.day, { project: 'maps' })
  assert.equal(result.receipt.project, undefined)
  assert.equal(result.town.invested, projects.maps.price)
  assert.equal(result.town.builds.maps.opened, 33)
  assert.ok(!openErrands(startDay(morning(33, result.town)).day).includes('boxes'))
  const auto = settleSummer(startDay(morning(32, town)).day, {})
  assert.equal(auto.town.builds.maps.opened, 33)
})

test('the early batch and oven have distinct trips and a single favor award', () => {
  const { session, store } = open(morning(30, { breakfasts: 1 }))
  assert.ok(session.board({ favor: 'batch' }))
  const f = session.flight
  f.pilot.mode = 'driving'
  assert.equal(neighborMark(f).vehicles, 'truck')
  assert.match(shiftHint(f, false), /Take the SUV/)
  Object.assign(f.truck, neighborStop(f).road, { speed: 0 })
  assert.match(shiftHint(f, false), /Step out/)
  visit(session, 'packed')
  assert.ok(carryingRolls(session.flight))
  assert.ok(session.board({ favor: 'pause' }))
  const back = summerSession(store)
  assert.ok(back.board({ favor: 'batch' }))
  visit(back, 'rolls')
  const result = settleSummer(back.flight.day, { project: 'oven' })
  assert.equal(reputation(result), 3)
  assert.equal(result.town.builds.oven.ordered, 30)
  const next = open(morning(31, result.town)).session
  assert.ok(next.board({ favor: 'crate' }))
  visit(next, 'pickup')
  visit(next, 'oven')
  const ready = settleSummer(next.flight.day, {})
  assert.equal(ready.town.builds.oven.opened, 32)
  assert.equal(ready.town.invested, projects.oven.price)
  assert.equal(reputation(ready), 3)
})

test('displayed gifts stay home and cannot be placed twice or count past the third touch', () => {
  const town = { gifts: { mug: 13, lamp: 15, portrait: 28 } }
  const cabin = { stage: 'home', roof: 'fixed', stove: 'fixed', swing: true }
  const { session, store } = open(morning(30, town, { cabin }))
  const day = session.flight.day, start = reputation(day.morning.season)
  for (const id of Object.keys(town.gifts)) {
    assert.ok(session.board({ display: id }))
    assert.ok(!session.board({ display: id }))
  }
  const restored = summerSession(store).flight.day
  const s = settleSummer(restored, {})
  assert.equal(s.town.work.displayed.length, 3)
  assert.equal(reputation(s), start + 4)
  assert.equal(day.morning.season.town.work.displayed, undefined)
})

test('trial rack is unclocked, shelter cargo is optional and never repairs the bridge', () => {
  const { session } = open(morning(46, { clean: 50 }))
  const f = session.flight
  assert.equal(session.board({ favor: 'rack' }), false)
  const rescue = f.day.jobs.find(j => j.priority === 'rescue')
  assert.ok(session.board(f.day.jobs.indexOf(rescue)))
  settle(f.day, rescue, rescue.agreed, f.time, rescue.terms.title)
  assert.ok(session.board({ favor: 'rack' }))
  const book = f.day.shift.orders
  book.mill.stage = 'done'
  stepOrder(f, neutral(), dt)
  assert.equal(book.racks, 0)
  assert.equal(book.receipts.length, 0)
  assert.ok(favors(f.day).sample)
  const s = settleSummer(f.day, { project: 'shelter' })
  assert.equal(s.receipt.project, 'shelter')
  const next = open(morning(47, s.town)).session
  const trip = next.flight, load = trip.day.jobs.find(j => j.community === 'timber')
  assert.deepEqual(declineCost(trip.day, load), { share: 0, bonus: 0 })
  assert.ok(next.board(trip.day.jobs.indexOf(load)))
  assert.equal(trip.cargo.lift, 'timber')
  assert.equal(trip.cargo.to.name, 'Canyon camp')
  trip.cargo.delivered = true
  checkJobs(trip)
  assert.equal(load.received, 0)
  const built = settleSummer(trip.day, {})
  assert.ok(opened(built, 'shelter'))
  assert.ok(!built.keepsakes?.bridge)
  const later = startDay(morning(48, built.town))
  assert.equal(statement(later.day, { project: 'lodge' }).receipt.project, 'lodge')
})

test('a saved market day needs both prepaid legs in order and a matching return', () => {
  const market = { shore: 'Lake shore', remaining: 1, earliest: 68 }
  const { season } = morning(68, { builds: allOpen, market })
  const rows = season.plan.jobs
  assert.equal(rows.at(-1).id, 'market-home')
  const valid = jobs => validSummerPlan({ ...season, plan: { ...season.plan, jobs } })
  assert.equal(valid(rows.slice(0, -1)), false)
  assert.equal(valid([...rows.slice(0, -2), rows.at(-1), rows.at(-2)]), false)
  const changed = structuredClone(rows)
  changed.at(-1).terms.to = 'South cove'
  assert.equal(valid(changed), false)
  assert.equal(valid(rows), true)
})

test('owners and hired pilots can serve either shore through four winter weeks without losing a return', () => {
  for (let seed = 0; seed < 24; seed++) {
    const shore = seed % 2 ? 'South cove' : 'Lake shore'
    const changes = { seed, ...(seed % 4 < 2 && { owned: 59, hired: undefined }) }
    const town = readTown({ trips: 1, builds: allOpen })
    const first = startDay(morning(61, town, { ...changes, winterWeek: true }))
    const result = settleSummer(first.day, { project: 'month', shore })
    assert.equal(result.town.invested, projects.month.price)
    assert.equal(result.town.market.earliest, 68)
    let state = result.town
    const markets = [], crews = []
    for (let d = 62; d < 124; d++) {
      const m = morning(d, state, { ...changes, ...(d <= 67 && { winterWeek: true }) })
      const plan = m.season.plan
      const add = plan.jobs.filter(j => j.community || j.id.startsWith('crew-'))
      if (state.crew) assert.equal(add[0]?.id, 'crew-out')
      if (plan.off || plan.part || d <= 67 || plan.jobs.some(j => j.priority === 'rescue')) assert.deepEqual(add, [])
      if (!add.length) continue
      const day = startDay(m).day
      checkBoard(day, 3)
      if (add[0].community) {
        assert.equal(add.length, 2)
        assert.equal(add[0].terms.from, shore)
        assert.equal(add[1].terms.to, shore)
        assert.ok(!markets.length || d - markets.at(-1) >= 7)
        markets.push(d)
      } else {
        assert.equal(add.length, 1)
        const j = add[0]
        assert.equal(j.agreed, price(j.terms, jobSites()).fare)
        if (j.id === 'crew-in') {
          crews.push(d)
          assert.equal(j.priority, 'outing')
        } else {
          assert.equal(d, crews.at(-1) + 1)
          assert.equal(j.priority, 'duty')
        }
      }
      for (const row of add) {
        const job = day.jobs.find(j => j.id === row.id)
        assert.ok(job.offer !== 'standby')
        delete job.offer
        settle(day, job, job.agreed, 3, job.terms.title)
      }
      state = settleSummer(day, {}).town
    }
    assert.ok(crews.length > 2)
    assert.equal(markets.length, 4)
    assert.equal(state.trips, 5)
    assert.equal(state.market, undefined)
    const last = markets.at(-1)
    const next = startDay(morning(last + 1, state, changes))
    for (const project of ['month', 'trip']) {
      const renewed = settleSummer(next.day, { project, shore })
      assert.equal(renewed.town.market.earliest, last + 7)
    }
    assert.equal(state.invested, projects.month.price)
  }
})

function putDown(f, people, site) {
  const pad = jobSites().find(p => p.name === site)
  for (const [index, person] of people.entries()) Object.assign(person, { x: pad.x + 2 * index, y: pad.y + 1, z: pad.z })
  Object.assign(f.day.jobs[f.day.selected], { aboard: true, transport: 'helicopter', guide: 'landmarks' })
  checkJobs(f)
}
function walk(f, seconds) {
  for (let i = 0; i < seconds * 60; i++) {
    f.time += dt
    updateStaff(f, dt)
  }
}

test('a prepaid trip includes an actual walk to the shop, even with a save at the counter', () => {
  const town = { builds: allOpen, market: { shore: 'Lake shore', remaining: 1, earliest: 68 } }
  const { session, store } = open(morning(68, town))
  let f = session.flight
  const passengers = () => f.staff.filter(a => ['miho', 'ken'].includes(a.profile.id))
  const at = () => f.day.jobs.findIndex(j => j.community === 'market')
  const outward = f.day.jobs[at()], back = f.day.jobs[at() + 1]
  assert.equal(order(outward).fare, 0)
  assert.equal(back.offer, 'standby')
  assert.ok(session.board(at()))
  assert.ok(passengers().every(a => a.trip.path.at(-1).destination === 'Lake shore'))
  putDown(f, passengers(), 'Town green')
  assert.ok(outward.paid)
  assert.equal(outward.received, 0)
  assert.equal(back.offer, 'radio')
  assert.ok(session.board(at() + 1))
  assert.ok(shopping(f, back))
  for (let i = 0; i < 60 && !passengers().every(a => a.trip.inside); i++) walk(f, 1)
  assert.ok(passengers().every(a => a.trip.inside))
  session.save()
  const saved = passengers().map(a => [a.x, a.y, a.trip.next])
  f = summerSession(store).flight
  assert.deepEqual(passengers().map(a => [a.x, a.y, a.trip.next]), saved)
  walk(f, 90)
  assert.ok(!shopping(f, f.day.jobs[at() + 1]))
  assert.ok(passengers().every(a => !a.trip.inside && a.trip.path.at(-1).groceries && a.x > 350))
  putDown(f, passengers(), 'Lake shore')
  const result = settleSummer(f.day, {})
  assert.equal(result.town.market, undefined)
  assert.equal(result.town.trips, 1)
  assert.equal(result.town.clean, 0)
  assert.equal(result.receipt.earned, 0)
  assert.equal(f.day.earnings, 0)
})

test('mechanics actually reach the bunkhouse and walk out for their paid ride back', () => {
  const town = { builds: allOpen }
  const staff = f => f.staff.filter(a => ['hugh', 'oscar'].includes(a.profile.id))
  const f = startDay(morning(69, town))
  const i = f.day.jobs.findIndex(j => j.id === 'crew-in')
  assert.ok(selectJob(f, i))
  putDown(f, staff(f), 'Canyon camp')
  walk(f, 100)
  assert.ok(staff(f).every(a => a.trip.next === a.trip.path.length && a.x > 635 && a.y < 40))
  const result = settleSummer(f.day, {})
  assert.equal(result.town.crew, 69)
  const g = startDay(morning(70, result.town))
  assert.ok(selectJob(g, g.day.jobs.findIndex(j => j.id === 'crew-out')))
  assert.ok(staff(g).every(a => a.x > 635 && a.y < 40))
  walk(g, 100)
  assert.ok(staff(g).every(a => a.trip.next === a.trip.path.length && a.y > 65))
  putDown(g, staff(g), 'Mill yard')
  assert.equal(settleSummer(g.day, {}).town.crew, undefined)
})

test('a new oven gives Jo and June time to sit together without displacing the hospital or family visits', () => {
  const builds = { oven: { ordered: 38, opened: 41 } }
  const seat = (f, id) => f.staff.find(a => a.profile.id === id).trip
  const { session, store } = open(morning(41, { builds }))
  session.save()
  const f = summerSession(store).flight
  const seats = ['june', 'jo'].map(id => seat(f, id))
  for (const trip of seats) {
    assert.equal(trip.path[0].motion, 'eat')
    assert.ok(trip.path[0].chair)
    assert.equal(trip.path[0].lot, seats[0].path[0].lot)
  }
  assert.notDeepEqual(seats[0].path[0].chair, seats[1].path[0].chair)
  walk(f, 140)
  assert.ok(seats.every(j => j.next > 1))
  for (const n of [42, 43, 49, 58]) {
    const before = startDay(morning(n)), after = startDay(morning(n, { builds: { oven: { ordered: n - 3, opened: n } } }))
    for (const id of ['june', 'jo']) assert.deepEqual(seat(after, id).path, seat(before, id).path)
  }
})

test('the new roof only covers the picnic table in that save and keeps the path underneath passable', () => {
  const plain = startDay(morning(50)).parking
  const built = startDay(morning(50, { builds: allOpen })).parking
  const { x, front } = campRoof
  const y = front + .49
  assert.equal(coverHeight(x, y, false, plain), 0)
  assert.equal(walkingHeight(x, y, 0, built), walkingHeight(x, y, 0, plain))
  const roof = coverHeight(x, y, false, built)
  assert.ok(roof > 3)
  assert.equal(walkingHeight(x, y, 6, built), roof)
  assert.ok(obstruction(x, y, 0, built) >= roof)
  for (const p of campPosts) {
    assert.ok(deckHeight(p.x, p.y, 0, 'body', built) > 2)
    assert.equal(deckHeight(p.x, p.y, 0, 'body', plain), 0)
  }
  assert.equal(deckHeight(bunkhouse.x, bunkhouse.y, 0, false, built), bunkhouse.h)
  assert.equal(deckHeight(bunkhouse.x, bunkhouse.y, 0, false, plain), 0)
  assert.ok(deckHeight(bunkhouse.x + 2, bunkhouse.y, 0, false, built) < bunkhouse.h)
})

test('construction clears the site overnight and keeps both vehicles at camp even with one landing occupied', () => {
  const town = { builds: { shelter: { ordered: 28, opened: 31 }, lodge: { ordered: 32 } } }
  const pad = jobSites().find(s => s.name === 'Canyon camp')
  const road = roadStops[pad.name]
  for (const [plane, suv] of [[bunkhouse, pad], [road, bunkhouse], [bunkhouse, road], [pad, road]]) {
    const f = startDay(morning(34, town))
    Object.assign(f, { x: plane.x, y: plane.y, z: 0 })
    Object.assign(f.truck, { x: suv.x, y: suv.y, z: .025 })
    f.engine.fuel = 37.5
    const next = tomorrow(f)
    const restored = open(next).session.flight
    assert.equal(restored.engine.fuel, 37.5)
    assert.ok(restored.parking.upgrades.lodge)
    if (plane !== bunkhouse) assert.equal(restored.x, plane.x)
    if (suv !== bunkhouse) assert.equal(restored.truck.x, suv.x)
    for (const v of [restored, restored.truck]) {
      assert.ok(Math.hypot(v.x - pad.x, v.y - pad.y) < 24)
      assert.ok(Math.hypot(v.x - bunkhouse.x, v.y - bunkhouse.y) > 10)
    }
    assert.ok(Math.hypot(restored.truck.x - restored.x, restored.truck.y - restored.y) >= 8)
  }
})
