import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { summerMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { newSummer, settleSummer } from '../src/games/chopperValley/season.ts'
import { hoverBlocker, hoverLever, neutral, dt } from '../src/games/chopperValley/flight.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { handleMark, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { booked, checkJobs, jobGoal, jobHint, jobSites, jobVia, order, routeWind, selectJob } from '../src/games/chopperValley/jobs.ts'
import { chartRoute } from '../src/games/chopperValley/heldChart.ts'
import { trackedJobs } from '../src/games/chopperValley/trackedJobs.ts'
import { aircraftContact, beforeGridMove, beforeSlingMove } from '../src/games/chopperValley/powerContacts.ts'
import { highLine, inspections, lineSite, missingBall, nearestSpan, platformPoint, sections, station } from '../src/games/chopperValley/lineSurvey.ts'
import { spanView } from '../src/games/chopperValley/view.ts'
import { alignment, stepPlatform } from '../src/games/chopperValley/lineWork.ts'
import { platform } from '../src/games/chopperValley/linePlatform.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'

const works = jobSites().find(p => p.name === 'Dam works')
const jobOf = f => f.day.jobs.find(j => j.terms?.line)
function morning(number, seed) {
  const m = summerMorning(seed)
  m.number = number
  m.season.plan = summerPlan(m.season, number)
  return m
}
// A previously saved marker day can still have the Bell cousins booked.
// Exercise the dual wayfinder and switching the survey lens in that save.
function pairedDay(seed) {
  const m = morning(34, seed)
  const [bells] = summerPlan(m.season, 35).jobs
  m.season.plan.jobs.unshift({ ...bells, id: 'cousins', priority: 'outing',
    terms: { ...bells.terms, type: 'tour', title: 'The Bell cousins', sights: ['South muster', 'Mill yard'], to: 'Riverside', weather: 'calm' } })
  return m
}
function open(number, seed = 1, start = morning(number, seed)) {
  const store = {
    value: JSON.stringify({ morning: start }),
    getItem() { return this.value },
    setItem(k, v) { this.value = v },
  }
  const s = summerSession(store)
  s.flight.time = 3
  assert.ok(s.board('open'))
  const index = s.flight.day.jobs.indexOf(jobOf(s.flight))
  assert.ok(s.board(index))
  return { s, store, index }
}
function tick(s, n, input = {}) {
  for (let i = 0; i < n; i++) s.tick({ ...neutral(), ...input }, 0)
  assert.equal(s.flight.crash, null)
}
function hover(f, { x, y, z, yaw }) {
  Object.assign(f, { x, y, z, yaw, grounded: false, rpm: 1, autoHover: true, hoverAnchor: { x, y },
    steadyTime: 1, lever: .58, vx: 0, vy: 0, vz: 0, roll: 0, pitch: 0, yawRate: 0 })
  Object.assign(f.pilot, { x, y, z, yaw, mode: 'seated', focus: 0 })
  f.engine = engine(false)
}
function walk(f, x, y, yaw) {
  Object.assign(f.pilot, { mode: 'walking', x, y, z: works.z, yaw, focus: 1 })
  f.rooms.update(f, dt)
  f.rooms.update(f, dt)
  stand(f.pilot)
}
function park(f) {
  const { x, y, z } = works
  Object.assign(f, { x, y, z, yaw: -Math.PI / 2, grounded: true, autoHover: false, hoverAnchor: null,
    vx: 0, vy: 0, vz: 0, pitch: 0, roll: 0, rpm: 0, lever: 0 })
  f.engine = engine(true)
}
function meetKen(f) {
  const ken = f.staff.find(a => a.profile.id === 'ken')
  for (let i = 0; i < 60 * 400 && (ken.trip.next < ken.trip.path.length || ken.speed); i++) {
    f.time += dt
    updateStaff(f, dt)
  }
  park(f)
  assert.ok(Math.hypot(ken.x - works.x, ken.y - works.y) < 10)
  walk(f, ken.x, ken.y + 1.17, -Math.PI / 2)
}
function door(s) {
  const f = s.flight
  const { x, y, yaw } = handleMark(f, f.rider.side)
  walk(f, x, y, yaw)
  assert.match(passengerAction(f)?.label ?? '', /^Open door/)
  tick(s, 1, { interact: true })
  tick(s, 480)
}
function board(s) {
  const f = s.flight
  meetKen(f)
  assert.equal(passengerAction(f)?.person.profile.id, 'ken')
  tick(s, 1, { interact: true })
  tick(s, 600)
  assert.equal(f.rider?.mode, 'waiting')
  door(s)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(f.day.earnings, 0)
}
function finish(s) {
  const f = s.flight
  assert.equal(f.day.earnings, 0)
  tick(s, 100)
  park(f)
  door(s)
  assert.equal(f.rider, null)
  assert.ok(jobOf(f).paid)
  assert.equal(f.day.earnings, jobOf(f).agreed)
  assert.equal(f.staff.filter(a => a.profile.id === 'ken').length, 1)
}

test('Hydro keeps the marker repair clear and stays out of rotating owner weeks', () => {
  const wanted = [[13, 'line-patrol'], [34, 'missing-marker'], [55, 'hot-connection']]
  for (let seed = 0; seed < 24; seed++) {
    const season = newSummer(seed), found = []
    for (let date = 1; date <= 88; date++) {
      const plan = summerPlan(season, date)
      for (const row of plan.jobs.filter(j => j.terms.line)) {
        found.push([date, row.id])
        assert.deepEqual(plan.jobs.map(j => j.id), date === 34 ? [row.id] : [date === 13 ? 'gauge-home' : 'star-party', row.id])
        assert.equal(row.priority, 'duty')
        assert.equal(row.offer, 'board')
        assert.ok(order(row).charter)
        assert.equal(plan.jobs.filter(j => j.terms.client === 'ken').length, 1)
        assert.ok(row.agreed > 25000 && !row.holiday && !row.call)
        if (date !== 13) assert.ok(plan.jobs.every(j => order(j).weather === 'calm'))
      }
    }
    assert.deepEqual(found, wanted)
  }
})

test('a patrol needs the inspector, ordered stable holds, and the trip home before payment', () => {
  const { s, store } = open(13)
  const f = s.flight, job = jobOf(f)
  hover(f, inspections[0])
  tick(s, 130)
  assert.equal(job.visits, 0)
  board(s)
  hover(f, inspections[2])
  tick(s, 125)
  assert.equal(job.visits, 0)
  hover(f, inspections[0])
  tick(s, 70)
  assert.ok(job.dwell > 1)
  f.vx = 5
  checkJobs(f)
  assert.equal(job.dwell, 0)
  for (const [index, spot] of inspections.entries()) {
    hover(f, spot)
    assert.equal(lineSite(f, job), spot)
    assert.equal(jobGoal(f, works).site, spot)
    tick(s, 121)
    assert.equal(job.visits, index + 1)
  }
  assert.equal(lineSite(f, job), undefined)
  const back = summerSession(store)
  assert.equal(jobOf(back.flight).visits, inspections.length)
  finish(back)
  assert.equal(summerSession(store).flight.day.earnings, job.agreed)
})

test('all 24 possible gaps share exactly the same unsolved chart, bearings, fee and hints', () => {
  const gaps = new Set(), instructions = new Set()
  for (let seed = 0; seed <= 80; seed++) {
    const f = startDay(pairedDay(seed))
    const job = jobOf(f)
    selectJob(f, 0)
    selectJob(f, f.day.jobs.indexOf(job))
    hover(f, { ...sections[2], z: 42 })
    gaps.add(missingBall(f.day))
    const leg = trackedJobs(f).find(l => l.job === job)
    assert.equal(jobGoal(f, works), undefined)
    assert.equal(station(f.day, job), undefined)
    assert.ok(!booked(f, 'ken'))
    instructions.add(JSON.stringify([job.agreed, jobHint(f, job), chartRoute(f).stops, leg.site, leg.point, leg.hint]))
  }
  assert.equal(gaps.size, 24)
  assert.equal(instructions.size, 1)
  for (const [i, span] of highLine.entries()) {
    for (const [w, h] of [[390, 740], [640, 360], [1280, 720]]) {
      const v = spanView(w, h, i)
      const points = span.balls.map(p => v.project(...p))
      assert.ok(points.every(p => p.x > 24 && p.x < w - 24 && p.y > 90 && p.y < h - 85))
      assert.ok(points[1].x - points[0].x > w * .17 && points[2].x - points[1].x > w * .17)
    }
  }
})

test('a voluntary report on the way home saves the survey flight without replacing a single ball', () => {
  const store = {
    value: JSON.stringify({ morning: morning(33, 2) }),
    getItem() { return this.value },
    setItem(k, v) { this.value = v },
  }
  const s = summerSession(store), f = s.flight
  f.time = 3
  const gap = highLine[0].balls[0]
  assert.equal(missingBall(f.day), gap)
  assert.equal(missingBall(startDay(morning(32, 2)).day), undefined)
  hover(f, { ...sections[0], z: 43 })
  tick(s, 1, { camera: true })
  tick(s, 1, { camera: true })
  assert.ok(f.lineLens.rejected)
  assert.equal(f.day.shift.reported, undefined)
  assert.equal(settleSummer(f.day, {}).keepsakes.reported, undefined)
  tick(s, 1, { right: -1 })
  s.save()
  const focused = summerSession(store)
  assert.deepEqual(focused.flight.lineLens, f.lineLens)
  tick(focused, 1, { camera: true })
  const { day } = summerSession(store).flight
  assert.equal(day.shift.reported, 0)
  assert.equal(missingBall(day), gap)
  assert.ok(day.jobs.every(job => !job.visits))
  const m = morning(34, 2)
  m.season = settleSummer(day, {})
  m.season.plan = summerPlan(m.season, 34)
  const next = startDay(m), job = jobOf(next)
  assert.equal(job.visits, 1)
  assert.equal(missingBall(next.day), gap)
  assert.match(job.terms.request, /span 1/)
  selectJob(next, next.day.jobs.indexOf(job))
  assert.ok(booked(next, 'ken'))
  assert.equal(station(next.day, job).fitting, gap)
  assert.equal(settleSummer(next.day, {}).keepsakes.reported, undefined)
})

test('a pilot must report the exact empty position, collect Ken and replace it on a second flight', () => {
  const { s, store } = open(34, 2)
  const f = s.flight, job = jobOf(f)
  const gap = missingBall(f.day)
  assert.equal(gap, highLine[0].balls[0])
  meetKen(f)
  assert.notEqual(passengerAction(f)?.person?.profile.id, 'ken')
  hover(f, { ...sections[0], z: 43 })
  tick(s, 400)
  assert.equal(job.visits, 0)
  tick(s, 1, { camera: true })
  assert.equal(f.lineLens.slot, 1)
  tick(s, 1, { camera: true })
  assert.ok(f.lineLens.rejected)
  assert.equal(job.visits, 0)
  tick(s, 1, { right: -1 })
  assert.equal(f.lineLens.slot, 0)
  assert.equal(f.lineLens.rejected, undefined)
  s.save()
  const survey = summerSession(store)
  assert.deepEqual(survey.flight.lineLens, f.lineLens)
  tick(survey, 1, { camera: true })
  assert.equal(survey.flight.lineLens, undefined)
  const report = summerSession(store)
  const g = report.flight
  assert.equal(jobOf(g).visits, 1)
  assert.ok(booked(g, 'ken'))
  assert.equal(missingBall(g.day), gap)
  const fix = station(g.day, jobOf(g))
  hover(g, fix)
  tick(report, 300)
  assert.equal(jobOf(g).visits, 1)
  board(report)
  hover(g, fix)
  tick(report, 180)
  assert.equal(g.linePlatform, 1)
  assert.equal(missingBall(g.day), gap)
  report.save()
  const working = summerSession(store)
  assert.equal(working.flight.linePlatform, 1)
  tick(working, 62)
  assert.equal(missingBall(working.flight.day), undefined)
  assert.equal(jobOf(working.flight).visits, 2)
  assert.ok(working.flight.linePlatform < 1)
  tick(working, 115)
  assert.equal(working.flight.linePlatform, 0)
  assert.equal(missingBall(f.day), gap)
  finish(working)
  assert.equal(missingBall(summerSession(store).flight.day), undefined)
})

test('Hot Connection checks heading and drift, holds long enough for the crew, then pays once', () => {
  const { s, store } = open(55)
  const f = s.flight, job = jobOf(f)
  board(s)
  const site = station(f.day, job)
  hover(f, { ...site, yaw: site.yaw + Math.PI })
  tick(s, 370)
  assert.match(jobHint(f, job), /Turn/)
  assert.equal(job.dwell, 0)
  assert.equal(f.linePlatform, 1)
  hover(f, site)
  tick(s, 280)
  f.vz = .8
  checkJobs(f)
  assert.equal(job.dwell, 0)
  hover(f, site)
  tick(s, 359)
  assert.equal(job.visits, 0)
  assert.equal(f.linePlatform, 1)
  tick(s, 1)
  assert.equal(job.visits, 1)
  assert.ok(f.linePlatform < 1)
  tick(s, 120)
  assert.equal(f.autoHover, true)
  assert.equal(f.linePlatform, 0)
  finish(s)
  assert.equal(summerSession(store).flight.day.earnings, job.agreed)
})

test('a pre-boarded Ken walks away from the rear door before starting his paperwork in practice', () => {
  for (const name of ['hot-connection', 'line-patrol']) {
    const s = practiceSession(name)
    const f = s.flight, job = jobOf(f), ken = f.rider.person
    assert.equal(ken.profile.id, 'ken')
    assert.equal(ken.trip, undefined)
    for (const site of name === 'line-patrol' ? inspections : [station(f.day, job)]) {
      hover(f, site)
      tick(s, site.seconds * 60 + 1)
    }
    tick(s, 120)
    park(f)
    const { x, y, yaw } = handleMark(f, f.rider.side)
    walk(f, x, y, yaw)
    tick(s, 1, { interact: true })
    let firstStep
    for (let i = 0; i < 480 && f.rider; i++) {
      tick(s, 1)
      if (f.rider?.mode !== 'walking') continue
      firstStep ??= { x: ken.x, y: ken.y }
      assert.equal(ken.trip, undefined)
      assert.equal(job.paid, false)
    }
    assert.equal(f.rider, null)
    assert.ok(firstStep && Math.hypot(ken.x - firstStep.x, ken.y - firstStep.y) > 2)
    assert.equal(f.staff.filter(a => a.profile.id === 'ken').length, 1)
    assert.equal(ken.trip.period, 'arrival')
    assert.equal(ken.trip.motion, 'read')
    assert.equal(job.paid, true)
    tick(s, 180)
    assert.equal(f.day.earnings, job.agreed)
  }
})

test('the low route between Dam works and the last tower bends around both wooded ridges', () => {
  const { s } = open(55, 1)
  const f = s.flight, job = jobOf(f)
  board(s)
  const site = station(f.day, job)
  assert.equal(site.name, 'Pylon 7')
  hover(f, { ...works, z: 44, yaw: 0 })
  const bend = jobVia(f)
  assert.equal(bend.name, 'West bend')
  assert.equal(chartRoute(f).crossing, bend)
  assert.equal(jobGoal(f, works, bend).site, bend)
  assert.match(jobHint(f, job), /West bend/)
  function peak(a, b) {
    return Math.max(...Array.from({ length: 301 }, (_, i) =>
      f.ground(a.x + (b.x - a.x) * i / 300, a.y + (b.y - a.y) * i / 300)))
  }
  assert.ok(peak(works, site) > f.z && peak(works, inspections.at(-1)) > f.z)
  assert.ok(peak(works, bend) < 15 && peak(bend, site) < 15)
  f.z = 90
  assert.equal(jobVia(f), undefined)
  hover(f, { ...bend, yaw: 0 })
  assert.equal(jobVia(f), undefined)
  hover(f, site)
  tick(s, 361)
  assert.equal(jobVia(f), bend)
  assert.match(jobHint(f, job), /Climb above the wires/)
  hover(f, { ...bend, yaw: 0 })
  assert.equal(jobVia(f), undefined)
  assert.equal(jobGoal(f, works).site, works)
})

test('a missing ball removes only its sphere, even with a second flight in the same world', () => {
  const { s } = open(34, 1)
  const f = s.flight, job = jobOf(f), gap = missingBall(f.day)
  const [x, y, z] = gap
  const q = { x, y, z, line: null }
  hover(f, { x, y, z: z - 3.1, yaw: 0 })
  const atBall = m => m.a === gap && m.b === gap
  const endsHere = m => (m.a === gap || m.b === gap) && !atBall(m)
  const sweep = beforeGridMove(f)
  assert.ok(!sweep.members.some(atBall))
  assert.equal(sweep.members.filter(endsHere).length, 2)
  assert.equal(aircraftContact(f, sweep).part, 'Rotor strike')
  assert.ok(!beforeSlingMove(q, f.day).members.some(atBall))
  assert.ok(beforeSlingMove(q).members.some(atBall))
  job.visits = 1
  assert.equal(missingBall(f.day), gap)
  job.visits = 2
  assert.ok(beforeGridMove(f).members.some(atBall))
  assert.ok(beforeSlingMove(q, f.day).members.some(atBall))
  s.restart()
  assert.equal(missingBall(s.flight.day), gap)
  assert.equal(jobOf(s.flight).visits, 0)
  assert.equal(jobOf(s.flight).offer, 'board')
})

test('the working deck can strike a live wire outside the skids and below the disc', () => {
  const { s } = open(55, 7)
  const f = s.flight
  const [x, y, z] = highLine[2].wires[1][6]
  hover(f, { x: x + 2.6, y, z: z - .14, yaw: Math.PI / 2 })
  assert.equal(aircraftContact(f, beforeGridMove(f)), undefined)
  f.linePlatform = 1
  const hit = aircraftContact(f, beforeGridMove(f))
  assert.equal(hit.part, 'Obstacle strike')
  assert.equal(hit.live, true)
})

test('Ken stays out away from the pylon, through turns and small speed corrections, even after reloading', () => {
  const { s, store } = open(55)
  const f = s.flight
  board(s)
  hover(f, { ...works, z: 60, yaw: Math.PI })
  tick(s, 140)
  assert.equal(f.linePlatform, 1)
  f.yaw += Math.PI
  f.vx = 4
  f.vy = 0
  s.board(0)
  stepPlatform(f, 2)
  assert.equal(f.linePlatform, 1)
  s.save()
  const g = summerSession(store).flight
  stepPlatform(g, 2)
  assert.equal(g.linePlatform, 1)
  g.vz = 3
  stepPlatform(g, .5)
  assert.ok(g.linePlatform < 1 && g.linePlatform > 0)
  g.vz = 0
  stepPlatform(g, 2)
  assert.equal(g.linePlatform, 0)
  g.vx = 3.5
  stepPlatform(g, 3)
  assert.equal(g.linePlatform, 1)
  g.grounded = true
  stepPlatform(g, 2)
  assert.equal(g.linePlatform, 0)
})

test('Ken clears the cabin header on every frame between the bench and the platform', () => {
  const { flight: f } = practiceSession('hot-connection')
  const m = new LiveMesh()
  for (const scale of [8, 48]) {
    m.pixelsPerMetre = scale
    for (let i = 0; i <= 150; i++) {
      f.linePlatform = i / 150
      f.time += dt
      m.length = 0
      platform(m, f, f.rider)
      let top = -Infinity
      for (let j = 0; j < m.length; j += 5) {
        const y = m.buffer[j + 1], z = m.buffer[j + 2]
        if (y <= 1.06) assert.ok(z < .773, 'header at phase ' + f.linePlatform)
        top = Math.max(top, z)
      }
      assert.ok(top > .4)
    }
  }
})

test('the repair ring and work check follow the position between Ken’s boots, including during a turn', () => {
  const { flight: f } = practiceSession('hot-connection')
  const site = station(f.day, jobOf(f))
  const goal = jobGoal(f, works)
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw)
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
  near(goal.site.x, site.x - .7 * c - 2.26 * s)
  near(goal.site.y, site.y - .7 * s + 2.26 * c)
  near(goal.site.z, site.z + .21)
  hover(f, site)
  assert.equal(alignment(f, site).call, '')
  // The fuselage remains within the old radius throughout this turn.
  f.x -= 1.2 * c
  f.y -= 1.2 * s
  assert.equal(alignment(f, site).call, '')
  f.yaw += .25
  assert.match(alignment(f, site).call, /Forward/)
  assert.deepEqual(jobGoal(f, works).site, goal.site)
  f.yaw = site.yaw
  Object.assign(f, goal.site)
  assert.ok(alignment(f, site).distance > site.radius)
})

// Sweep the lowest edge of the ring. The outer wires converge at each
// gantry, and a bank near a pylon can lower a rotor tip onto the arm.
function checkRing(f, site) {
  const trial = { ...f, linePlatform: 1 }
  for (const angle of [-.999, 0, .5, .999]) for (const [pitch, roll] of [[0, 0], [.169, 0], [.169, .169]]) {
    const yaw = site.yaw + angle * site.heading
    Object.assign(trial, { yaw, pitch, roll, discPitch: pitch, discRoll: roll })
    const offset = platformPoint({ x: 0, y: 0, z: 0, yaw, pitch, roll })
    trial.z = site.platform.z - offset.z - site.height * .999
    for (let i = 0; i < 16; i++) {
      trial.x = site.platform.x - offset.x + site.radius * .999 * Math.cos(i * Math.PI / 8)
      trial.y = site.platform.y - offset.y + site.radius * .999 * Math.sin(i * Math.PI / 8)
      assert.equal(alignment(trial, site).call, '')
      const sweep = beforeGridMove(trial)
      assert.equal(sweep && aircraftContact(trial, sweep), undefined, site.name)
    }
  }
}

test('each repair has a calm manual descent and room for a stationary hold', () => {
  for (const [id, count] of [['hot-connection', 7], ['missing-marker', 24]]) {
    const seen = new Set()
    for (let seed = 0; seed <= 80 && seen.size < count; seed++) {
      const { s } = open(id === 'hot-connection' ? 55 : 34, seed)
      const f = s.flight, job = jobOf(f)
      if (id === 'missing-marker') job.visits = 1
      const site = station(f.day, job)
      if (seen.has(site.fitting)) continue
      seen.add(site.fitting)
      board(s)
      hover(f, { ...site, z: 34 })
      checkRing(f, site)
      assert.equal(routeWind(f, 0), 0)
      tick(s, 1, { toggleHover: true })
      assert.equal(f.autoHover, false)
      const initial = job.visits
      // Ease the collective up to arrest the descent, then capture the
      // actual position. There is no way to steer a captured hover.
      for (let i = 0; i < 900 && !f.autoHover && !f.crash; i++) {
        const descent = Math.max(-2.5, site.z - f.z)
        const collectiveTarget = hoverLever(1) + .09 * (descent - f.vz) + .04 * f.vz
        const toggleHover = Math.abs(site.z - f.z) < .45 && !hoverBlocker(f)
        stepDay(f, { ...neutral(), collectiveTarget, toggleHover }, 0)
      }
      assert.equal(f.autoHover, true)
      tick(s, 30)
      const anchor = { ...f.hoverAnchor }, { z, yaw } = f
      tick(s, site.seconds * 60, { right: 1, forward: -1, lever: 1, pedal: 1 })
      assert.deepEqual(f.hoverAnchor, anchor)
      assert.equal(f.z, z)
      assert.equal(f.yaw, yaw)
      assert.equal(f.crash, null, id + ' seed ' + seed)
      assert.equal(job.visits, initial + 1, id + ' seed ' + seed)
      assert.equal(f.linePlatformOut, false)
    }
    assert.equal(seen.size, count)
  }
})

test('the survey lens cannot steer the aircraft or report an adjacent span, even after switching jobs', () => {
  const { s } = open(34, 1, pairedDay(1))
  const f = s.flight, job = jobOf(f)
  hover(f, { ...sections[0], z: 42 })
  const anchor = { ...f.hoverAnchor }
  const book = f.day.shift.orders
  book.active = 'photos'
  book.camera.open = true
  tick(s, 1, { camera: true })
  assert.equal(book.camera.open, false)
  tick(s, 160, { right: 1 })
  assert.deepEqual(f.hoverAnchor, anchor)
  assert.equal(f.lineLens.span, 0)
  assert.equal(f.lineLens.slot, 2)
  tick(s, 1, { camera: true })
  assert.equal(job.visits, 0)
  s.board(0)
  tick(s, 1)
  assert.equal(f.lineLens, undefined)
  tick(s, 100, { right: 1 })
  assert.deepEqual(f.hoverAnchor, anchor)
  s.board(f.day.jobs.indexOf(job))
  tick(s, 1, { camera: true })
  assert.ok(f.lineLens)
  tick(s, 1, { closeLens: true })
  tick(s, 780, { forward: 1 })
  assert.deepEqual(f.hoverAnchor, anchor)
  assert.equal(nearestSpan(f).index, 0)
  assert.equal(job.visits, 0)
})
