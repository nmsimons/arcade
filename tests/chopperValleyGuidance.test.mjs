import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { local, worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { shutterSample, shutterSeconds } from '../src/games/chopperValley/cameraSound.ts'
import { penSample } from '../src/games/chopperValley/ballpoint.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { checkFlying } from '../src/games/chopperValley/flyingRules.ts'
import { dt, hoverLever, neutral } from '../src/games/chopperValley/flight.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { checkJobs, drivingMark, jobGoal, jobHint, jobSites, order, waypoint } from '../src/games/chopperValley/jobs.ts'
import { trackedJobs } from '../src/games/chopperValley/trackedJobs.ts'
import { unmarkedFlight, landmarkHint, noteDirections } from '../src/games/chopperValley/landmarks.ts'
import { settle } from '../src/games/chopperValley/daybook.ts'
import { kitsAdvice, seasonOutlook } from '../src/games/chopperValley/outlook.ts'
import { leaveErrand } from '../src/games/chopperValley/passenger.ts'
import { canExit } from '../src/games/chopperValley/pickup.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { streetGround } from '../src/games/chopperValley/valley.ts'
import { shiftMark } from '../src/games/chopperValley/shiftGuide.ts'
import { offRoad, serviceFor } from '../src/games/chopperValley/story/schema.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { atHome, boardGoal, summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'

function open(number, change = () => {}) {
  const m = summerMorning(7)
  m.number = number
  change(m)
  m.season.plan = summerPlan(m.season, number)
  let value = JSON.stringify({ morning: m })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const s = summerSession(store)
  s.flight.time = 3
  return { s, f: s.flight, restore: () => summerSession(store) }
}
const site = name => jobSites().find(p => p.name === name)
function hover(f, { x, y, z = 50 }, yaw = 0) {
  Object.assign(f, { x, y, z, yaw, grounded: false, rpm: 1, lever: hoverLever(f.riders.length), vx: 0, vy: 0, vz: 0 })
  Object.assign(f.pilot, { x, y, z, yaw, mode: 'seated' })
  f.engine = engine(false)
  f.rooms.update(f, dt)
}
function tour(landmarks) {
  const { s, f, restore } = open(15)
  s.board('open')
  if (landmarks) s.board('landmarks')
  const index = f.day.jobs.findIndex(j => order(j).sights && !j.terms.pass && !j.terms.stopover)
  assert.ok(index >= 0)
  s.board(index)
  const job = f.day.jobs[index]
  for (const [i, id] of order(job).party.entries()) {
    const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === id), 1)
    leaveErrand(f, person)
    // Everyone on the right, so only one window will do.
    f.riders.push({ person, mode: 'riding', path: [], side: 1, seat: i ? 0 : 1, clock: 0, ground: 0, wait: 0 })
  }
  return { s, f, job, restore }
}

test('a rescue carried through the hospital follows people out of the way without stopping and starting', () => {
  const { lot, direction } = riverside.surgery
  for (const start of [.76, 0, -.5]) {
    const session = practiceSession('arm')
    const f = session.flight, p = f.pilot
    const job = f.day.jobs.find(j => j.rescue)
    const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === job.rescue.id), 1)
    person.trip = undefined
    job.rescue.stage = 'escort'
    job.aboard = true
    f.carry = { person }
    Object.assign(f, { x: 0, y: 0, z: 0 })
    Object.assign(p, { ...worldPoint(lot, start, 8), z: 0, yaw: lot.turn - Math.PI / 2 })
    f.rooms.resume(f, 0)
    stand(p, true)
    let last, jolts = 0, flicks = 0
    function go(x, y) {
      const length = Math.max(1, Math.hypot(x, y))
      session.tick({ ...neutral(), walk: { x: x / length, y: y / length } }, 0)
      const now = { hips: outdoorPose(p).hips, yaw: p.yaw, speed: p.speed }
      if (last) {
        const lift = now.hips - last.hips, turn = Math.atan2(Math.sin(now.yaw - last.yaw), Math.cos(now.yaw - last.yaw))
        if (lift * last.lift < 0 && Math.min(Math.abs(lift), Math.abs(last.lift)) > .012) jolts++
        if (turn * last.turn < 0 && Math.min(Math.abs(turn), Math.abs(last.turn)) > .04) flicks++
        Object.assign(now, { lift, turn })
      }
      last = { lift: 0, turn: 0, ...now }
    }
    for (let i = 0; local(lot, p.x, p.y).y > 4; i++) {
      assert.ok(i < 240)
      go(0, -direction)
    }
    for (const point of [worldPoint(lot, 0, -2.77), worldPoint(lot, -3.21, -3.06)])
      for (let i = 0; Math.hypot(point.x - p.x, point.y - p.y) > .185; i++) {
        assert.ok(i < 400, 'blocked on the way to the cot')
        go(point.x - p.x, point.y - p.y)
      }
    assert.equal(jolts, 0, 'the patient shakes up and down')
    assert.equal(flicks, 0, 'the patient swings from side to side')
  }
})

test('after the last job the guide points at the front door and then the bed, never the cabin floor', () => {
  const { f } = open(2)
  f.day.selected = -1
  f.day.finished = f.time
  for (const j of f.day.jobs) { j.paid = true; delete j.offer }
  const mark = shiftMark(f)
  assert.equal(mark.label, 'Home')
  assert.ok(mark.door)
  assert.ok(atHome(f))
  assert.ok(boardGoal(f).subject)
  Object.assign(f.pilot, { x: 0, y: 6, z: 0 })
  f.rooms.resume(f, 0)
  assert.ok(boardGoal(f).door)
})

test('departing the green, hovering and crossing town stay quiet until a slow descent outside the green', () => {
  const { f } = open(2)
  const place = { x: 403, y: 100 }
  const advisory = (z, vx, vz = -1) => {
    Object.assign(f, { ...place, z, vx, vy: 0, vz, grounded: false })
    checkFlying(f, false)
    return f.day.record.advisory
  }
  assert.equal(advisory(30, 0), '')
  assert.equal(advisory(15, 20), '')
  assert.equal(advisory(6, 3, 2), '')
  assert.equal(advisory(7, 0, 0), '')
  assert.equal(advisory(8, 5, -.1), '')
  assert.match(advisory(12, 4), /\$85 fine/)
  assert.equal(advisory(12, 4, 1), '')
  f.grounded = true
  checkFlying(f, false)
  assert.equal(f.day.record.counts.town, 1)
})

test('the ballpoint makes two distinct, quiet contacts before going silent', () => {
  for (const rate of [44100, 48000]) {
    const sample = penSample(rate)
    assert.equal(sample.length, Math.ceil(rate * .16))
    const peak = (a, b) => Math.max(...sample.slice(a * rate, b * rate).map(Math.abs))
    assert.ok(peak(0, .03) > .09)
    assert.ok(peak(.084, .11) > .06)
    assert.ok(peak(0, .16) < .35)
    assert.ok(peak(.04, .084) < .001)
    assert.ok(peak(.14, .16) < .001)
  }
})

test('the camera is a run of short mechanical clicks, quiet between them and silent at the end', () => {
  const rate = 48000, sample = shutterSample(rate)
  assert.equal(sample.length, Math.ceil(shutterSeconds * rate))
  const level = (from, to) => Math.sqrt(sample.slice(from * rate, to * rate).reduce((s, v) => s + v * v, 0) / ((to - from) * rate))
  assert.ok(sample.every(v => Math.abs(v) < .5))
  assert.ok(level(0, .008) > 4 * level(.04, .06), 'the mirror needs its own click')
  assert.ok(level(.062, .07) > 4 * level(.04, .06), 'the shutter needs a second click')
  assert.ok(level(.12, .3) < level(0, .008) / 3, 'the winder drowns out the shutter')
  assert.ok(Math.abs(sample.at(-1)) < .002)
})

test('a story job between two road stops can always be driven', () => {
  const { missions } = JSON.parse(readFileSync(new URL('../public/stories/blackwood.json', import.meta.url)))
  for (const [id, m] of Object.entries(missions))
    if (m.type === 'ride' || m.type === 'freight') assert.notEqual(serviceFor(m), 'charter', id)
  const { f } = open(4)
  const mel = f.day.jobs.find(j => j.id === 'carbon-copy')
  assert.ok(mel)
  assert.ok(!order(mel).flight)
})

test('every place on the road has a stop for the SUV that keeps off the landing pad', () => {
  for (const place of jobSites()) {
    // The railway sights are only ever seen from the air.
    if (offRoad.has(place.name) || place.x > 1200) continue
    const { f } = open(4)
    const stop = roadStops[place.name]
    assert.ok(stop, place.name)
    assert.ok(Math.hypot(stop.x - place.x, stop.y - place.y) > 11.5, place.name)
    const i = f.day.jobs.findIndex(j => j.id === 'carbon-copy')
    f.day.jobs.forEach(j => delete j.offer)
    const { terms } = f.day.jobs[i]
    const job = f.day.jobs[i] = { ...f.day.jobs[i], terms: { ...terms, from: place.name === 'Logging camp' ? 'Riverside' : 'Logging camp', to: place.name } }
    f.day.selected = i
    job.aboard = true
    const [mel] = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'mel'), 1)
    leaveErrand(f, mel)
    f.riders.push({ person: mel, truck: true, front: true, mode: 'riding', path: [], side: 1, clock: 0, ground: 0, wait: 0 })
    Object.assign(f.truck, { x: stop.x + 60, y: stop.y, z: 0, c: 1, s: 0, blend: 1, ready: true })
    Object.assign(f.pilot, { x: stop.x, y: stop.y, z: 0, mode: 'driving' })
    // The compass leads to the kerb, by name.
    const mark = drivingMark(f)
    assert.deepEqual([mark.x, mark.y, mark.name], [stop.x, stop.y, place.name])
    assert.match(jobHint(f, job), new RegExp('Drive Mel to ' + place.name + ' · ' + stop.where))
    let parked = false
    for (const [c, s] of [[1, 0], [0, 1]]) {
      Object.assign(f.truck, { x: stop.x, y: stop.y, z: streetGround(stop.x, stop.y), c, s })
      parked ||= canExit(f, 1) && canExit(f, -1)
    }
    assert.ok(parked, 'no room to park at ' + place.name)
    assert.match(jobHint(f, job), /Park to drop off Mel/)
    // The job is done once Mel is standing at the kerb.
    f.riders = []
    f.staff.push(mel)
    Object.assign(mel, { x: stop.x, y: stop.y + 1.5, z: streetGround(stop.x, stop.y + 1.5) })
    checkJobs(f)
    assert.ok(job.paid, place.name)
  }
})

test('a flight accepted from the SUV targets the parked helicopter until boarding, even with two jobs', () => {
  const { f, s } = open(4)
  const { day, truck, pilot } = f
  Object.assign(f, { x: 135, y: -115 })
  Object.assign(pilot, { mode: 'driving', x: truck.x, y: truck.y, z: truck.z })
  f.rooms.resume(f, 0)
  s.board('open')
  const trip = day.jobs.findIndex(j => j.id === 'two-rolls')
  const parcel = day.jobs.findIndex(j => j.id === 'filters')
  assert.ok(s.board(trip))
  const job = day.jobs[trip]
  assert.ok(order(job).flight)
  const pickup = site(order(job).from)
  assert.deepEqual(drivingMark(f), { x: f.x, y: f.y, z: f.z, name: 'Heli' })
  assert.match(jobHint(f, job), /^Drive to the helicopter · Meet .* at Canyon camp/)
  assert.equal(jobGoal(f, pickup).vehicles, 'helicopter')
  assert.ok(s.board(parcel))
  const active = () => trackedJobs(f).find(r => r.focused)
  assert.notEqual(active().point.name, 'Heli')
  assert.ok(s.board(trip))
  for (const mode of ['driving', 'walking']) {
    pilot.mode = mode
    const { point, via, site: chart } = active()
    for (const target of [point, via, waypoint(f)]) assert.deepEqual([target.x, target.y], [f.x, f.y])
    assert.equal(chart.name, pickup.name)
    assert.equal(point.name, 'Heli')
    assert.equal(jobGoal(f, pickup).vehicles, 'helicopter')
  }
  pilot.mode = 'seated'
  assert.equal(active().site.name, pickup.name)
  assert.equal(jobGoal(f, pickup).site, pickup)
  assert.equal(drivingMark(f), undefined)
})

test('a day saved with Mel waiting for the helicopter opens the road and keeps the agreed fare', () => {
  const m = summerMorning(7)
  m.number = 4
  m.season.plan = summerPlan(m.season, 4)
  const row = m.season.plan.jobs.find(j => j.id === 'carbon-copy')
  row.terms.helicopter = true
  row.agreed = 15600
  let value = JSON.stringify({ morning: m })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  for (let i = 0; i < 2; i++) {
    const s = summerSession(store)
    assert.equal(s.warning, '')
    const job = s.flight.day.jobs.find(j => j.id === 'carbon-copy')
    assert.ok(!order(job).flight)
    assert.equal(job.agreed, 15600)
    s.save()
  }
})

test('Kit asks for extra work only when the season is falling behind', () => {
  const steady = open(20, m => Object.assign(m.season, { worked: 17, income: 900000, costs: 330000, owing: 700000 }))
  steady.f.day.morning.balance = 90000
  const good = seasonOutlook(steady.f.day)
  assert.equal(good.tone, 'ahead')
  assert.ok(good.payoff > 20 && good.payoff < 55)
  assert.match(kitsAdvice(steady.f).title, /No need/)
  const late = open(40, m => Object.assign(m.season, { worked: 34, income: 500000, costs: 460000, owing: 900000 }))
  late.f.day.morning.balance = 8000
  const poor = seasonOutlook(late.f.day)
  assert.equal(poor.tone, 'behind')
  assert.ok(poor.short > 0 && poor.perDay > 0)
  assert.match(kitsAdvice(late.f).title, /extra work/)
  late.f.day.dusk = late.f.time
  assert.match(kitsAdvice(late.f).title, /tomorrow/)
  const saver = open(58, m => Object.assign(m.season, { worked: 50, income: 2000000, costs: 900000, owing: 300000 }))
  saver.f.day.morning.balance = 600000
  assert.match(kitsAdvice(saver.f).text, /tonight/)
  const first = open(1)
  assert.equal(seasonOutlook(first.f.day).tone, 'ahead', 'a new pilot is not behind before the first fare')
  const owner = open(30, m => Object.assign(m.season, { owing: 0, owned: 29 }))
  assert.equal(kitsAdvice(owner.f), undefined)
})

test('a sight counts from either side, and out a passenger’s own window it is seen in half the time', () => {
  const { f, job } = tour(false)
  const sight = site(order(job).sights[0])
  const from = { x: sight.x - 50, y: sight.y, z: sight.z + 50 }
  // Nose at the sight, with everyone sitting on the right.
  hover(f, from, 0)
  const ask = jobHint(f, job)
  assert.match(ask, /^Side view · right window/)
  for (let i = 0; i < 60; i++) checkJobs(f)
  const slow = job.dwell
  job.dwell = 0
  hover(f, from, -Math.PI / 2)
  assert.match(jobHint(f, job), /^Hold steady/)
  for (let i = 0; i < 60; i++) checkJobs(f)
  assert.ok(Math.abs(job.dwell - 2 * slow) < .001)
  hover(f, { ...from, x: sight.x - 200 }, 0)
  assert.equal(jobHint(f, job), 'Fly over ' + sight.name)
  hover(f, { ...from, z: sight.z + 5 }, 0)
  assert.match(jobHint(f, job), /^Climb · At least 18 m/)
  hover(f, { ...from, z: sight.z + 130 }, 0)
  assert.match(jobHint(f, job), /Below 100 m/)
})

test('finding the way by landmarks hides the view area and earns a tip that survives a save', () => {
  const { s, f, job, restore } = tour(true)
  const sight = site(order(job).sights[0])
  hover(f, { x: sight.x - 300, y: sight.y, z: sight.z + 50 })
  noteDirections(f)
  assert.equal(job.guide, 'landmarks')
  assert.equal(landmarkHint(f, false), undefined, 'leave the destination to the passenger')
  assert.ok(unmarkedFlight(f))
  hover(f, { x: sight.x - 60, y: sight.y, z: sight.z + 50 })
  assert.equal(landmarkHint(f, false), undefined)
  assert.ok(unmarkedFlight(f), 'the target area must stay hidden up close')
  const { fare } = order(job)
  settle(f.day, job, fare, f.time, order(job).title)
  assert.ok(job.tip > 0 && job.tip % 100 === 0)
  assert.equal(f.day.earnings, job.received)
  assert.match(f.day.updates?.at(-1).message ?? f.day.notice, /Local knowledge \+\$/)
  assert.ok(s.save)
  assert.equal(restore().warning, '')
})

test('one leg with the route drawn, or a trip by road, is paid the ordinary fare', () => {
  for (const way of ['route', 'road']) {
    const { s, f, job } = tour(way === 'road')
    const sight = site(order(job).sights[0])
    hover(f, { x: sight.x - 300, y: sight.y, z: sight.z + 50 })
    noteDirections(f)
    if (way === 'route') {
      s.board('landmarks')
      noteDirections(f)
      assert.equal(job.guide, 'route')
      assert.ok(unmarkedFlight(f))
    } else job.transport = 'truck'
    const before = f.day.earnings
    settle(f.day, job, order(job).fare, f.time, order(job).title)
    assert.equal(job.tip, undefined)
    assert.equal(f.day.earnings - before, job.received)
  }
})
