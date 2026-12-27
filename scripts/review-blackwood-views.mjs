// node scripts/review-blackwood-views.mjs [--summer | --detours]
// Exercise the real itineraries with their forecast, passengers and payload.
// Set up at the pickup with everyone seated and move the pilot to the slider
// after shutdown. Use the controls for everything between those two points.
import assert from 'node:assert/strict'
import { crossDivide, precisionPilot, referenceLeg } from './blackwood-reference-flight.mjs'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { subjects } from '../src/games/chopperValley/aerial.ts'
import { checkBoard, money, settle } from '../src/games/chopperValley/daybook.ts'
import { fieldFor, smokeSource, surveyAreas } from '../src/games/chopperValley/fieldSurvey.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { jobSites, jobHint, order, selectJob } from '../src/games/chopperValley/jobs.ts'
import { pierOffset } from '../src/games/chopperValley/oldCrossings.ts'
import { leaveErrand, handleMark, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { touristRate } from '../src/games/chopperValley/tourists.ts'
import { purchasePrice, seasonLength, statement, workShare } from '../src/games/chopperValley/season.ts'
import { bedtimeBlocker, startDay, stepDay, summerMorning } from '../src/games/chopperValley/workingDay.ts'

const site = name => jobSites().find(s => s.name === name)
const trips = [
  [3, 'tour', 7, -1], [3, 'tour', 7, 1], [19, 'negatives'],
  [23, 'two-rolls', 7, 1, 'Box Canyon'], [23, 'two-rolls', 7, 1, 'North bank'],
  [29, 'old-route'], [39, 'stone-lines'], [45, 'long-lens'], [47, 'fern-book'], [48, 'plant-press'], [57, 'old-mill'], [49, 'new-map'], [49, 'first-map', 3],
  [54, 'smoke-test', 3], [54, 'smoke-test', 7], [60, 'last-watch'],
]

function fly([date, id, seed = 7, side = 1, drop]) {
  const morning = summerMorning(seed)
  morning.number = date
  const s = morning.season
  s.keepsakes = { breakfasts: 2, lookout: true, power: true }
  s.plan = summerPlan(s, date)
  const task = s.plan.jobs.find(j => j.id === id).terms
  const { x, y, z } = site(task.from)
  Object.assign(morning.aircraft, { x, y, z, yaw: 0 })
  const f = startDay(morning)
  f.time = 4
  checkBoard(f.day, f.time)
  if (f.day.shift.service) {
    // Workshop days always spawn the helicopter at base. Start this
    // loaded leg at the guest's clearing, after the service and pickup.
    f.day.shift.service.stage = 'ready'
    Object.assign(f, { x, y, z, yaw: 0 })
  }
  assert.equal(f.x, x)
  assert.equal(f.y, y)
  assert.ok(selectJob(f, f.day.jobs.findIndex(j => j.id === id)))
  const job = f.day.jobs[f.day.selected]
  const group = order(job).party
  for (const [i, who] of group.entries()) {
    const index = f.staff.findIndex(a => a.profile.id === who)
    assert.ok(index >= 0)
    const [person] = f.staff.splice(index, 1)
    leaveErrand(f, person)
    f.riders.push({ person, group, mode: 'riding', seat: i ? -side : side, side: 1, path: [], clock: 0, wait: 0, ground: 0 })
  }
  Object.assign(f.pilot, { mode: 'seated', focus: 0, x, y, z })
  f.rooms.resume(f, 0)
  carryPassengers(f, job, drop)
  const door = handleMark(f, f.rider.side)
  Object.assign(f.pilot, { mode: 'walking', x: door.x, y: door.y, z: f.z, yaw: door.yaw, focus: 1 })
  f.rooms.update(f, dt)
  stand(f.pilot)
  assert.match(passengerAction(f)?.label ?? '', /^Open door/)
  const { tick } = precisionPilot(f, id)
  tick({ interact: true })
  for (let i = 0; i < 920; i++) tick()
  assert.ok(job.paid, jobHint(f, job))
  assert.equal(f.riders.length, 0)
  assert.equal(f.day.record.total, 0)
  const tip = Math.round(job.agreed * touristRate(f, job, order(job)) / 100) * 100
  assert.equal(job.received, job.agreed + tip, id)
  return { date, seed, title: task.title, window: side > 0 ? 'right' : 'left', arrival: drop ?? task.to,
    litres: Math.round(morning.aircraft.fuel - f.engine.fuel), paid: money(job.received) }
}

function carryPassengers(f, job, drop) {
  const { id, terms: task } = job
  const { tick, go } = precisionPilot(f, id)
  function hold(n, input) {
    for (let i = 0; i < n; i++) tick(input)
  }
  function aim(x, y) {
    const lens = f.lineLens
    for (let i = 0; i < 220; i++) {
      const dx = x - lens.x, dy = y - lens.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) < .22) break
      tick({ right: Math.abs(dx) < .22 ? 0 : Math.sign(dx), forward: Math.abs(dy) < .22 ? 0 : -Math.sign(dy) })
    }
    tick({ camera: true })
  }
  let from = task.from
  function leg(target, via = true, height) {
    if (f.autoHover) tick({ toggleHover: true })
    if (crossDivide(from, target.name)) leg(site('Dam works'))
    if (from === 'Box Canyon' && target.name === 'South muster') leg(site('Canyon camp'))
    // Cross above the spur before descending to Nell's first bend.
    if (from === 'Canyon camp' && target.name === 'North bank')
      referenceLeg(f, { ...target, x: 880, y: -22 }, true, true, 136)
    if (from === 'Dam works' || target.name === 'Dam works') height ??= 106
    from = target.name
    referenceLeg(f, target, via, true, height)
  }
  function start() {
    hold(88, { power: true })
    hold(99)
    hold(6, { power: true })
    hold(110)
    assert.equal(f.engine.stage, 'running')
  }
  function land(name) {
    leg(site(name), false)
    assert.ok(f.softLanding)
    hold(80, { collectiveTarget: 0 })
    hold(420, { power: true })
    hold(8)
    assert.equal(f.engine.stage, 'off')
  }
  function place(p, dx = 0, dy = 0) {
    Object.assign(f.pilot, { mode: 'walking', x: p.x + dx, y: p.y + dy, z: p.z ?? f.z, yaw: p.yaw, focus: 1 })
    stand(f.pilot)
    f.rooms.resume(f, 0)
  }
  start()
  if (task.stopover) {
    const vera = f.rider.person
    land(task.stopover)
    assert.equal(job.visits, 0)
    place(handleMark(f, f.rider.side))
    assert.match(passengerAction(f)?.label ?? '', /let out/)
    tick({ interact: true })
    hold(170)
    place(f, 4, 4)
    for (let i = 0; i < 90 / dt && (!job.visits || vera.trip.next < vera.trip.path.length); i++) tick()
    assert.ok(job.visits === 1 && !job.paid && !f.riders.length, jobHint(f, job))
    place(vera, 1, .2)
    assert.equal(passengerAction(f)?.booking, job)
    tick({ interact: true })
    place(f, 4, 4)
    for (let i = 0; i < 30 / dt && f.rider?.mode !== 'riding'; i++) tick()
    assert.equal(f.rider?.mode, 'riding')
    hold(120)
    place(handleMark(f, f.rider.side))
    assert.match(passengerAction(f)?.label ?? '', /Close/)
    tick({ interact: true })
    hold(120)
    Object.assign(f.pilot, { mode: 'seated', x: f.x, y: f.y, z: f.z, yaw: f.yaw, focus: 0 })
    f.rooms.resume(f, 0)
    start()
  }
  for (const [i, sight] of (task.sights ?? []).entries()) {
    const p = site(sight)
    // With Ada and Ravi aboard, brake over the western slope. Losing
    // translational lift directly above the summit can put the skids down.
    if (task.pass === 'ridge' || (id === 'stone-lines' && sight === 'Granite crown'))
      leg({ ...p, x: p.x - 48 }, true, 147)
    else if (task.pass === 'birthday' && sight === 'Dam works') {
      leg(p, true, 64)
      const side = f.riders.find(r => r.person.profile.id === 'sylvie').seat
      const yaw = Math.atan2(subjects.dam.y - p.y, subjects.dam.x - p.x) - side * Math.PI / 2
      if (job.visits === i) go({ ...p, z: 64, yaw }, 'hold')
      assert.ok(f.day.shift.birthday)
    } else if (fieldFor(job)) {
      leg(p, true, p.z + 56)
      const area = surveyAreas[task.pass]
      go({ ...p, z: p.z + 56, yaw: f.yaw }, 'hold')
      tick({ camera: true })
      assert.equal(f.lineLens?.field, task.pass)
      if (task.pass === 'smoke') {
        const smoke = smokeSource(f.day)
        aim(smoke.x - area.x, smoke.y - area.y)
      } else {
        aim(area.pierX - area.x, area.pierY - area.y + pierOffset)
        aim(area.pierX - area.x, area.pierY - area.y - pierOffset)
      }
      assert.ok(!f.lineLens)
    } else {
      leg(p)
      // Some approaches clear a ridge very close to the sight.
      if (job.visits === i) go({ ...p, z: Math.min(147, p.z + 60), yaw: f.yaw }, 'hold')
    }
    assert.ok(job.visits >= i + 1 + Number(!!task.stopover), sight + ' · ' + jobHint(f, job))
  }
  if (id === 'fern-book') assert.ok(f.day.shift.fernView)
  land(drop ?? task.to)
}

// Keep one in-memory save from the first morning into owner work. Stage
// repositioning, fuel, workshop visits and specialist jobs. Passengers
// actually walk to meet us, board, fly and walk away. This tests continuity
// across the roster. Use review-blackwood-summer for the cost of empty legs.
function summer(seed, { reverse = false, detours = false } = {}) {
  let save = JSON.stringify({ morning: summerMorning(seed) })
  const store = { getItem: () => save, setItem: (_, value) => { save = value } }
  let session = summerSession(store), f = session.flight
  let rides = 0, reloads = 0, longestWalk = 0, longestJob = ''
  let declined = 0, recovered = 0
  const state = () => [f.day.morning.number, f.time, f.day.earnings, f.day.selected,
    f.day.jobs.map(j => [j.id, j.offer, j.paid, j.closed, j.visits]), f.riders.map(r => [r.person.profile.id, r.seat])]
  function resume() {
    const before = state()
    session.save()
    session = summerSession(store)
    f = session.flight
    assert.equal(session.warning, '')
    assert.deepEqual(state(), before)
    reloads++
  }
  function wait(n, interact = false) {
    for (let i = 0; i < n; i++) {
      stepDay(f, { ...neutral(), interact }, 0)
      assert.ok(!f.crash, f.crash?.reason)
    }
  }
  function loseNextFlight() {
    const paid = f.day.jobs.filter(j => j.paid).map(j => j.id)
    const cash = f.day.earnings
    assert.equal(f.day.shift.savedJobs, paid.length)
    // Staged departure into the trees. Try both the in-game recovery and
    // closing the tab during the crash animation.
    Object.assign(f.pilot, { mode: 'seated', focus: 0 })
    Object.assign(f, { grounded: false, rpm: 1, lever: .54, x: -18, y: -58, z: 2.5, vy: -18, vz: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    session.tick(neutral(), 0)
    assert.equal(f.crash?.reason, 'Rotor strike')
    if (recovered++ % 2) session = summerSession(store)
    else session.restart()
    f = session.flight
    assert.equal(f.crash, null)
    assert.equal(f.day.earnings, cash)
    assert.deepEqual(f.day.jobs.filter(j => j.paid).map(j => j.id), paid)
    assert.match(f.day.notice, /safe stop/)
    resume()
  }
  function until(ready, seconds, message) {
    for (let i = 0; i < seconds / dt; i++) {
      if (ready()) return i * dt
      wait(1)
    }
    assert.fail('Day ' + f.day.morning.number + ' · ' + message)
  }
  function park({ x, y, z }, yaw) {
    Object.assign(f, { x, y, z, yaw, grounded: true, lever: 0, vx: 0, vy: 0, vz: 0, autoHover: false, hoverAnchor: null })
  }
  function place(p, dx = 0, dy = 0) {
    Object.assign(f.pilot, { mode: 'walking', x: p.x + dx, y: p.y + dy, z: p.z, yaw: p.yaw ?? 0, focus: 1 })
    stand(f.pilot)
    f.rooms.resume(f, 0)
  }
  function door(side, open) {
    place({ ...handleMark(f, side), z: f.z })
    const label = passengerAction(f)?.label
    if (open) assert.match(label ?? '', /door/)
    const alreadyOpen = label?.startsWith('Close') ?? false
    if (open !== alreadyOpen) wait(1, true)
  }
  function trip(index) {
    const job = f.day.jobs[index], task = order(job)
    park(site(task.from), Math.PI / 2)
    const party = task.party.map(id => f.staff.find(a => a.profile.id === id))
    const walk = until(() => party.every(a => !a.trip || a.trip.next === a.trip.path.length), 120, 'missed pickup · ' + job.id)
    if (walk > longestWalk) {
      longestWalk = walk
      longestJob = job.id
    }
    wait(90)
    place(party[0], .2, 1)
    assert.equal(passengerAction(f)?.booking?.id, job.id)
    wait(1, true)
    until(() => f.riders.length === party.length, 60, 'invitation · ' + job.id)
    const side = f.riders[0].side
    assert.ok(!f.riders[0].truck)
    door(side, true)
    wait(95)
    place(f, 4, 4) // Keep the boarding path clear.
    until(() => f.riders.every(r => r.mode === 'riding' && !r.slide), 40, 'boarding · ' + job.id)
    wait(160)
    door(side, false)
    wait(130)
    Object.assign(f.pilot, { mode: 'seated', x: f.x, y: f.y, z: f.z, yaw: f.yaw, focus: 0 })
    f.rooms.resume(f, 0)
    f.engine.fuel = 200
    resume()
    const loaded = f.day.jobs[index]
    carryPassengers(f, loaded)
    const exit = f.rider.side
    door(exit, true)
    wait(1100)
    assert.ok(loaded.paid, jobHint(f, loaded))
    assert.equal(f.riders.length, 0)
    door(exit, false)
    wait(130)
    rides++
  }

  while (f.day.morning.number <= seasonLength + 1) {
    const { number, aircraft } = f.day.morning, bed = { ...f.pilot }
    if (f.day.shift.service) f.day.shift.service.stage = 'ready'
    f.time = Math.max(f.time, 4)
    session.board('open')
    if (number === 1 && f.day.shift.savedJobs === undefined) session.board('safe-stops')
    wait(64)
    for (;;) {
      const day = f.day
      const queue = day.jobs.filter(j => !j.paid && !j.closed && !(j.overnight && j.offer === 'standby'))
      if (!queue.length) break
      if (reverse) queue.reverse()
      const job = queue.find(j => j.priority === 'rescue' && j.offer !== 'standby') ?? queue.find(j => j.offer !== 'standby')
      if (!job) {
        assert.ok(Number.isFinite(day.radioAt), 'No reachable job on day ' + number)
        wait(Math.max(1, Math.ceil((day.radioAt - f.time) / dt) + 1))
        continue
      }
      const index = day.jobs.indexOf(job), task = order(job)
      // Turn down all but two optional outings. Owen should
      // have no earlier correction, and it should be June's first flight.
      if (detours && job.priority === 'outing' && number !== 49 && number !== 58) {
        assert.ok(session.board({ decline: index }), 'Could not decline ' + job.id + ' on day ' + number)
        declined++
        resume()
        continue
      }
      if (detours && number === 49 && task.pass) assert.doesNotMatch(task.request, /Doug/)
      if (detours && job.id === 'two-rolls') assert.match(task.request, /never seen/)
      if (detours && job.id === 'return') assert.match(task.request, /lighter rope/)
      if (detours && job.id === 'paddle-back') assert.match(task.request, /caught a lift|rode in/)
      if (detours && number === 56 && job.id === 'last-step') assert.match(task.request, /walked in/)
      assert.ok(session.board(index), 'Could not accept ' + job.id)
      if (task.kind === 'passenger' && !job.rescue && !job.terms.line) trip(index)
      else {
        wait(85)
        job.transport = 'helicopter'
        if (job.rescue) job.rescue.stage = 'treated'
        settle(day, job, job.agreed, f.time, task.title)
        if (task.kind === 'sling') f.cargo = null
        if (task.kind === 'freight') f.kit.freight = null
      }
      assert.ok(f.day.jobs[index].paid)
      wait(15)
      until(() => ['walking', 'seated'].includes(f.pilot.mode), 5, 'finishing a door animation')
      resume()
      if (detours && ['return', 'gauge-home', 'park-sisters'].includes(job.id)) loseNextFlight()
    }
    park(aircraft, aircraft.yaw)
    place(bed)
    wait(30)
    assert.equal(bedtimeBlocker(f), '')
    const prior = f
    const { receipt, maximum, suggested } = statement(f.day)
    assert.equal(receipt.share + (receipt.workPay ?? 0), f.day.jobs.some(j => j.paid) ? workShare : 0)
    // This pilot keeps every dollar in cash. Returning the aircraft
    // needs an explicit choice, even if the pilot can afford it.
    if (detours && number === seasonLength) assert.equal(session.sleep(), prior)
    const payment = detours ? 0 : number === seasonLength ? maximum : suggested
    f = session.sleep(false, { payment, confirmLoss: detours })
    assert.notEqual(f, prior)
    resume()
    const final = f.day.shift.final
    const books = final ?? f.day.morning.season
    if (final || f.day.morning.number !== number) {
      assert.equal(books.receipt.day, number)
      assert.equal(books.receipt.share, receipt.share)
      assert.equal(books.receipt.workPay, receipt.workPay)
    }
    if (final) {
      assert.ok(final.keepsakes.bridge && final.keepsakes.survey)
      assert.equal(!!final.keepsakes.mapCorrection, !detours)
      assert.equal(final.keepsakes.breakfasts, detours ? 1 : 5)
      if (detours) {
        assert.ok(declined > 20 && recovered > 2)
        assert.ok(!final.keepsakes.birthday && !final.keepsakes.timber)
        assert.equal(final.owing, purchasePrice - final.worked * workShare)
        assert.equal(session.keepFlying(), f)
        break
      }
      assert.ok(final.owned)
      f = session.keepFlying()
      resume()
    }
  }
  return { seed, reverse, rides, reloads, declined, recovered, longestJob, secondsToMeet: Math.round(longestWalk) }
}

if (process.argv.includes('--summer')) console.table([summer(7), summer(3, { reverse: true })])
else if (process.argv.includes('--detours')) console.table([summer(2, { detours: true })])
else console.table(trips.map(fly))
