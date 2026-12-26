import assert from 'node:assert/strict'
import test from 'node:test'
import { briefs, cameraDrop, cameraTilt, subjects } from '../src/games/chopperValley/aerial.ts'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { orderBook, stepOrder } from '../src/games/chopperValley/extraWork.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { chartRoute } from '../src/games/chopperValley/heldChart.ts'
import { checkJobs, destination, jobGoal, jobHint, jobRoute, jobSite, jobSites, jobVia, order, waypoint } from '../src/games/chopperValley/jobs.ts'
import { bathhouseDoor, depot, mailTrain, springMeadow, springWalk, stationMeadow, steamPools, trestle } from '../src/games/chopperValley/lostTimber.ts'
import { handleMark, handlePassenger, leaveErrand, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { shiftHint } from '../src/games/chopperValley/shiftGuide.ts'
import { price } from '../src/games/chopperValley/story/rates.ts'
import { landings, offRoad } from '../src/games/chopperValley/story/schema.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { stepDay, summerMorning } from '../src/games/chopperValley/workingDay.ts'

const site = name => jobSites().find(p => p.name === name)
const selected = f => f.day.jobs[f.day.selected]
const person = (f, id) => f.staff.find(a => a.profile.id === id)

function booking(date, id) {
  const morning = summerMorning(7)
  morning.number = date
  morning.season.plan = summerPlan(morning.season, date)
  let data = JSON.stringify({ morning })
  const store = { getItem: () => data, setItem: (_, next) => { data = next } }
  let session = summerSession(store)
  const f = session.flight
  f.time = 4
  session.board('open')
  if (f.day.shift.service) f.day.shift.service.stage = 'ready'
  if (id) assert.ok(session.board(f.day.jobs.findIndex(j => j.id === id)))
  function reload() {
    session.save()
    session = summerSession(store)
    assert.equal(session.warning, '')
    assert.equal(session.flight.day.morning.number, date)
    return session.flight
  }
  return { f, reload, board: action => session.board(action) }
}

function walk(f, p, dx = 0, dy = 0) {
  Object.assign(f.pilot, { mode: 'walking', x: p.x + dx, y: p.y + dy, z: p.z ?? f.z, yaw: p.yaw ?? 0, focus: 1 })
  stand(f.pilot)
  f.rooms.resume(f, 0)
}

function park(f, { x, y, z }, yaw = 0) {
  Object.assign(f, { x, y, z, yaw, grounded: true, vx: 0, vy: 0, vz: 0 })
  walk(f, f, 6, 6)
}

// Stage the preceding flight. Use the real passenger, walking and
// settlement systems for the stop, including the trip back to the cabin.
function loaded(f) {
  for (const [i, id] of order(selected(f)).party.entries()) {
    const [guest] = f.staff.splice(f.staff.indexOf(person(f, id)), 1)
    leaveErrand(f, guest)
    f.riders.push({ person: guest, mode: 'riding', side: 1, seat: i ? -1 : 1, path: [], clock: 0, wait: 0, ground: 0 })
  }
}

function pass(f, p, speed = 0) {
  Object.assign(f, { x: p.x, y: p.y, z: p.z + 50, grounded: false, vx: speed, vy: 0 })
  Object.assign(f.pilot, { mode: 'seated', x: f.x, y: f.y, z: f.z })
  f.rooms.resume(f, 0)
  for (let i = 0; i < 120; i++) checkJobs(f)
}

function until(f, ready, seconds = 30) {
  for (let i = 0; i < seconds / dt; i++) {
    if (ready()) return
    stepDay(f, neutral(), 0)
  }
  assert.fail('Timed out on day ' + f.day.morning.number + ' at ' + f.time)
}

function disembark(f, spot) {
  park(f, spot)
  walk(f, handleMark(f, 1))
  assert.match(passengerAction(f)?.label ?? '', /let out/)
  assert.ok(handlePassenger(f))
  until(f, () => !f.rider)
  walk(f, f, 6, 6)
}

test('the five independent practice starts keep the correct passengers and reset to the approach', () => {
  for (const [name, date, target, party] of [
    ['mail-train', 29, mailTrain, ['abe', 'ivy']],
    ['postcards', 40, mailTrain, []],
    ['pressed-fern', 47, steamPools, ['ines']],
    ['plant-press', 48, springMeadow, []],
    ['mill-whistle', 57, stationMeadow, ['vera']],
  ]) {
    const session = practiceSession(name)
    const f = session.flight
    assert.equal(session.warning, '')
    assert.equal(f.day.morning.number, date)
    assert.deepEqual(f.riders.map(r => r.person.profile.id), party)
    if (date === 40) assert.ok(session.board({ order: 'photos', acceptRisk: false }))
    if (date === 48) assert.equal(f.day.shift.service.stage, 'ready')
    const start = [f.x, f.y, f.z]
    for (let i = 0; i < 3 / dt; i++) session.tick(neutral(), 0)
    assert.ok(f.autoHover && !f.crash && !f.grounded)
    assert.equal(jobSites()[jobSite(f)], target)
    const next = session.restart()
    assert.deepEqual([next.x, next.y, next.z], start)
    assert.equal(next.day.shift.orders.active, undefined)
    assert.equal(next.day.earnings, 0)
  }
})

test('only one-way fares across the pass include the empty flight', () => {
  for (const [date, id, allowance] of [[29, 'old-route', 0], [47, 'fern-book', 6000], [48, 'plant-press', 6000], [57, 'old-mill', 0]]) {
    const job = selected(booking(date, id).f)
    const quote = price(job.terms, jobSites())
    assert.equal(quote.lines.find(line => line.label.includes('Empty flight'))?.cents ?? 0, allowance)
    assert.equal(quote.fare + (job.holiday ?? 0), job.agreed)
  }
})

test('Abe and Ivy follow two separate views in order and the snow pass works in both directions', () => {
  const { f, reload } = booking(29, 'old-route')
  const job = selected(f)
  assert.deepEqual(jobRoute(job), ['Town green', 'Mail train', 'Trestle', 'Town green'])
  assert.deepEqual(order(job).party, ['abe', 'ivy'])
  assert.ok(price(job.terms, jobSites()).metres > 2500)
  assert.ok(!landings.includes(mailTrain.name) && !landings.includes(trestle.name))
  assert.ok(offRoad.has(stationMeadow.name) && offRoad.has(springMeadow.name))
  loaded(f)
  pass(f, site('Town green'))
  assert.match(jobHint(f, job), /flight ceiling/)
  assert.equal(jobVia(f).name, 'Ridge approach')
  pass(f, trestle)
  pass(f, mailTrain, 27)
  assert.equal(job.visits, 0)
  pass(f, mailTrain)
  pass(f, mailTrain)
  assert.equal(job.visits, 1)
  const g = reload()
  assert.equal(jobSites()[jobSite(g)], trestle)
  assert.equal(jobVia(g), undefined)
  const goal = jobGoal(g, trestle)
  assert.ok(goal.flyover && goal.radius < 28)
  pass(g, trestle)
  assert.equal(selected(g).visits, 2)
  assert.equal(jobVia(g).name, 'Timber gap')
  assert.equal(jobSites()[jobSite(g)].name, 'Town green')
  assert.equal(selected(g).paid, false)
})

test('Ines walks down past the trestle after landing at the station, including across a save', () => {
  const { f, reload } = booking(47, 'fern-book')
  loaded(f)
  pass(f, steamPools)
  assert.equal(destination(f, selected(f)), stationMeadow.name)
  disembark(f, stationMeadow)
  assert.ok(f.day.jobs.find(j => j.id === 'fern-book').paid)
  const ines = person(f, 'ines')
  until(f, () => ines.x <= trestle.x, 100)
  assert.ok(Math.abs(ines.y - trestle.y) < 1 && Math.abs(ines.z - trestle.z) < .1)
  const g = reload(), hiking = person(g, 'ines')
  assert.equal(hiking.x, ines.x)
  until(g, () => hiking.trip.motion === 'kneel', 185)
  assert.equal(hiking.x, bathhouseDoor.x)
  assert.equal(hiking.y, bathhouseDoor.y)
})

function hike(f, marks) {
  for (const [x, y] of marks) {
    const p = f.pilot
    for (let i = 0; ; i++) {
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy)
      if (d < .33) break
      assert.ok(i < 900, 'Pilot stopped on the trail to ' + [x, y])
      const pace = Math.min(1, Math.max(.17, d * .57)) / d
      stepDay(f, { ...neutral(), walk: { x: dx * pace, y: dy * pace, climb: 0, across: 0 } }, 0)
      assert.equal(p.travel.mode, 'ground')
    }
  }
  for (let i = 0; i < 30; i++) stepDay(f, neutral(), 0)
}

test('one invitation at the bathhouse works for either clearing and survives a save on the climb', () => {
  for (const station of [false, true]) {
    const { f, reload } = booking(48, 'plant-press')
    // The lower approach takes Ines around the nose on a sloping bend.
    park(f, station ? stationMeadow : { ...springMeadow, x: 1251, y: 698 }, -Math.PI / 2)
    const guest = person(f, 'ines')
    assert.equal(waypoint(f).subject, guest)
    assert.equal(chartRoute(f).alternate, 1)
    assert.deepEqual(chartRoute(f).stops, [springMeadow, stationMeadow, site('Town green')])
    const trail = [[1379, 606], [1376, 616], [1375, 618.5], [1372, 618.5], [1369, 618],
      [1357, 618], [1354, 616], [1304, 616], ...springWalk, [1260, 688], [1251.7, 688]]
    if (station) hike(f, trail)
    else walk(f, guest, 0, 1.45)
    assert.match(jobHint(f, selected(f)), /Invite Ines/)
    assert.equal(passengerAction(f)?.booking, selected(f))
    assert.ok(handlePassenger(f))
    if (station) {
      assert.equal(waypoint(f).label, 'Heli')
      assert.match(jobHint(f, selected(f)), /back at the helicopter/)
      trail.reverse()
      hike(f, trail.slice(0, 20))
      assert.ok(guest.z > 30 && guest.z < 69 && !f.rider)
      assert.equal(f.day.invitation.id, 'plant-press')
    }
    const g = station ? reload() : f
    if (station) hike(g, [...trail.slice(20), [1382, 598]])
    else walk(g, g, 6, 6)
    until(g, () => g.rider?.mode === 'waiting', 20)
    assert.equal(g.day.invitation, undefined)
    assert.equal(g.rider.person.profile.id, 'ines')
    walk(g, handleMark(g, g.rider.side))
    assert.ok(handlePassenger(g))
    until(g, () => g.rider.mode === 'riding')
    assert.equal(destination(g, selected(g)), 'Town green')
  }
})

test('Vera reads the ledger before she can reboard and only earns the fare back in town', () => {
  const { f, reload } = booking(57, 'old-mill')
  const job = selected(f)
  loaded(f)
  pass(f, site('Mill yard'))
  pass(f, stationMeadow)
  assert.equal(job.visits, 0)
  assert.match(jobHint(f, job), /Land.*Lost Timber/)
  assert.equal(jobGoal(f, stationMeadow).flyover, undefined)
  assert.deepEqual(chartRoute(f).stops.map(p => p.name), ['Town green', 'Lost Timber', 'Mill yard', 'Town green'])
  assert.equal(chartRoute(f).index, 1)
  disembark(f, stationMeadow)
  const guest = person(f, 'vera')
  assert.match(jobHint(f, job), /ticket office/)
  walk(f, guest, 1.4, 0)
  assert.equal(passengerAction(f)?.booking, undefined)
  walk(f, f, 6, 6)
  until(f, () => guest.trip.inside === depot && guest.trip.motion === 'read')
  assert.equal(job.visits, 0)
  const g = reload(), vera = person(g, 'vera'), back = selected(g)
  assert.equal(vera.trip.inside, depot)
  until(g, () => back.visits === 1)
  assert.ok(!back.paid && !g.day.earnings)
  assert.equal(destination(g, back), stationMeadow.name)
  until(g, () => vera.trip.next === vera.trip.path.length)
  assert.equal(vera.trip.inside, undefined)
  walk(g, vera, 1, 0)
  assert.equal(passengerAction(g)?.booking, back)
  assert.ok(handlePassenger(g))
  walk(g, g, 6, 6)
  until(g, () => g.rider?.mode === 'riding' && !g.rider.slide)
  assert.equal(destination(g, back), 'Mill yard')
  assert.equal(chartRoute(g).index, 2)
  pass(g, site('Mill yard'))
  assert.equal(back.visits, 2)
  assert.equal(destination(g, back), 'Town green')
  assert.equal(g.day.earnings, 0)
  // The pilot closes the rear door when entering the cockpit.
  g.sliders.right.open = false
  g.sliders.right.phase = 0
  disembark(g, site('Town green'))
  // The smooth flight home earns a visitor's tip on top of the fare.
  assert.equal(back.thanks, Math.round(back.agreed / 1000) * 100)
  assert.equal(g.day.earnings, back.agreed + back.thanks)
  assert.equal(reload().day.earnings, g.day.earnings)
})

test('Evie commissions the Lost Timber pair on the day off and pays separately for the pools', () => {
  const { f, board, reload } = booking(40)
  const book = f.day.shift.orders
  assert.ok(f.day.shift.off)
  for (let seed = 0; seed < 30; seed++) {
    for (let date = 1; date <= 60; date++)
      if (date !== 40) assert.notEqual(orderBook(seed, date).camera.brief, book.camera.brief)
    assert.equal(orderBook(seed, 40).camera.brief, book.camera.brief)
  }
  const brief = briefs[book.camera.brief]
  assert.equal(brief.title, 'Forgotten Blackwood')
  assert.deepEqual(brief.shots, ['train', 'trestle', 'springs'])
  assert.ok(board({ order: 'photos', acceptRisk: true }))
  f.pilot.mode = 'seated'
  assert.equal(jobVia(f).name, 'Ridge approach')
  assert.match(shiftHint(f, false), /flight ceiling/)
  function capture(g, id) {
    const { x, y, z, height, site } = subjects[id]
    assert.equal(jobSites()[jobSite(g)].name, site)
    Object.assign(g, { x, y: y + height / Math.tan(cameraTilt), z: z + height + cameraDrop,
      yaw: -Math.PI / 2, grounded: false, autoHover: true, rpm: 1 })
    Object.assign(g.pilot, { mode: 'seated', x: g.x, y: g.y, z: g.z })
    Object.assign(g.engine, { stage: 'running', turbine: 1 })
    g.rooms.resume(g, 0)
    for (let i = 0; i < 145; i++) {
      g.time += dt
      stepOrder(g, { ...neutral(), camera: !i }, dt)
    }
    assert.equal(g.day.shift.orders.prints.at(-1).id, id)
  }
  capture(f, 'train')
  assert.equal(f.day.earnings, 0)
  const g = reload()
  capture(g, 'trestle')
  assert.equal(g.day.earnings, 27600)
  assert.equal(jobVia(g).name, 'Timber gap')
  assert.ok(board({ order: 'angle', acceptRisk: true }))
  capture(g, 'springs')
  const h = reload()
  assert.equal(h.day.earnings, 31200)
  assert.deepEqual(h.day.shift.orders.prints.map(p => p.id), brief.shots)
  assert.equal(board({ order: 'photos', acceptRisk: true }), false)
  assert.equal(board({ order: 'angle', acceptRisk: true }), false)
})
