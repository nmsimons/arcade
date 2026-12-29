import assert from 'node:assert/strict'
import test from 'node:test'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { exchange } from '../src/games/chopperValley/exchanges.ts'
import { practiceSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { greetingTarget } from '../src/games/chopperValley/conversation.ts'
import { nearbyPerson } from '../src/games/chopperValley/staff.ts'
import { campPaths } from '../src/games/chopperValley/camp.ts'
import { dam, walks } from '../src/games/chopperValley/lake.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { paceLimit } from '../src/games/chopperValley/injury.ts'
import { isNight, settle } from '../src/games/chopperValley/daybook.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'
import { newSummer } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { neutral, dt, hoverLever } from '../src/games/chopperValley/flight.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { handleMark, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { rearOpening } from '../src/games/chopperValley/boarding.ts'
import { atPassengerStop, checkJobs, jobGoal, jobHint, jobSite, jobSites, jobVia, order, waypoint } from '../src/games/chopperValley/jobs.ts'
import { footbridge } from '../src/games/chopperValley/footbridge.ts'
import { landing } from '../src/games/chopperValley/canyon.ts'
import { chartRoute } from '../src/games/chopperValley/heldChart.ts'
import { lastSeen, liftHint, northBank, rescueAction, rescueHint, rescueStart, shelf } from '../src/games/chopperValley/rescue.ts'
import { fishingPier, nearbyTrees, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { roadDirections } from '../src/games/chopperValley/roadDirections.ts'
import { walkingDirections } from '../src/games/chopperValley/walkingDirections.ts'
import { bridge } from '../src/games/chopperValley/roadSurvey.ts'
import { truckStep } from '../src/games/chopperValley/pickup.ts'
import { steerToward } from './helpers/chopper-valley-pilot.mjs'
import { missionRange, trackedJobs } from '../src/games/chopperValley/trackedJobs.ts'
import { surface, trunkClearance } from '../src/games/chopperValley/traversal.ts'

const padAtHome = jobSites().find(s => s.name === 'Riverside')
const clinic = (u, v) => {
  const { x, y } = worldPoint(riverside.surgery.lot, u, v)
  return [x, y]
}
const toTreatment = [clinic(0, 4), clinic(0, -2.77), clinic(-3.21, -3.06)]
// Clear the tail boom on either side, then use the path across the lane.
const toHospital = side => [[3 * side, 1], [3 * side, 6], [3.5, 10], clinic(0, 6.57)]
const camp = jobSites().find((s) => s.name === 'Logging camp')
const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)

// Already posted forest calls retain their original terms, even after
// the new air search ships. Exercise those routes from a saved offer.
function oldForest(day, start) {
  const season = newSummer(7)
  const plan = summerPlan(season, 5)
  const job = plan.jobs.find(j => j.id === 'lost')
  Object.assign(job.terms, { type: 'woods', from: 'Logging camp', arrival: 'Checking in with Sal',
    request: 'Search from the pack northeast of Logging camp.' })
  delete job.terms.injury
  plan.note = job.terms.request
  return route(day, start, undefined, {}, plan)
}

function route(day, start, prerequisite, keepsakes, savedPlan) {
  const morning = firstMorning()
  morning.number = day
  if (keepsakes) {
    morning.season = { ...newSummer(7), keepsakes }
    morning.season.plan = savedPlan ?? summerPlan(morning.season, day)
  }
  Object.assign(morning.aircraft, start)
  let value = JSON.stringify({ morning })
  const store = {
    getItem: () => value,
    setItem: (_, s) => {
      value = s
    },
  }
  let session = workingSession(store)
  const state = () => session.flight
  const job = () => state().day.jobs.find(j => j.rescue)
  const pilot = () => state().pilot
  const guest = () => state().staff.find((a) => a.profile.id === job().rescue.id) ??
    state().carry?.person ?? state().rider.person
  const tick = (n, walk = {}, action = {}) => {
    for (let i = 0; i < n; i++)
      session.tick({ ...neutral(), walk: { x: 0, y: 0, climb: 0, across: 0, ...walk }, ...action }, 0)
  }
  const use = () => tick(1, {}, { interact: true })
  function place(x, y, z = walkingHeight(x, y, 0), yaw = -Math.PI / 2) {
    const p = pilot()
    Object.assign(p, { mode: 'walking', x, y, z, yaw, speed: 0, vx: 0, vy: 0, focus: 1 })
    state().rooms.update(state(), dt)
    stand(p)
    session.save()
  }
  function walk(points, pace = 0.42, { check, radius = 0.185 } = {}) {
    const p = pilot()
    for (const [x, y] of points) {
      for (let i = 0; Math.hypot(x - p.x, y - p.y) > radius; i++) {
        assert.ok(i < (state().carry ? 1500 : 470), 'blocked walking to ' + [x, y] + ' near ' + [p.x, p.y, p.z])
        const d = Math.hypot(x - p.x, y - p.y)
        const speed = Math.min(pace, Math.max(0.17, d * 0.57)) / d
        tick(1, { x: (x - p.x) * speed, y: (y - p.y) * speed })
        check?.()
      }
    }
    for (let i = 0; i < 25; i++) {
      tick(1)
      check?.()
    }
  }
  function reload() {
    const p = pilot(),
      a = guest(),
      before = job()
    session.save()
    session = workingSession(store)
    assert.equal(session.warning, '')
    assert.ok(session.resumed)
    assert.equal(job().rescue.stage, before.rescue.stage)
    assert.deepEqual(guest().injury, a.injury)
    assert.equal(p.travel.mode, pilot().travel.mode)
    assert.ok(near(p, pilot()) < 0.001)
    assert.ok(near(a, guest()) < 0.001)
    const people = new Set(state().staff)
    if (state().rider) people.add(state().rider.person)
    if (state().carry) {
      assert.equal(state().rider, null)
      assert.ok(!people.has(state().carry.person))
      people.add(state().carry.person)
    }
    assert.equal([...people].filter(b => b.profile.id === a.profile.id).length, 1)
  }
  function rearDoor() {
    const f = state()
    const point = handleMark(f, f.rider.side)
    place(point.x, point.y, f.z, point.yaw)
    assert.match(passengerAction(f).label, /Open door/)
    const { side } = f.rider
    use()
    tick(475)
    assert.equal(rearOpening(f, side), 1)
    assert.equal(passengerAction(f).label, 'Close rear door')
    // X closes the unoccupied slider. E at the same spot boards the pilot.
    tick(1, {}, { action: true })
    tick(95)
    assert.equal(rearOpening(f, side), 0)
    assert.equal(pilot().mode, 'walking')
  }
  function airlift() {
    const f = state()
    const a = guest()
    assert.equal(passengerAction(f)?.person, a)
    use()
    assert.equal(f.rider?.mode, 'coming')
    place(f.x + 6, f.y - 3)
    tick(590)
    assert.equal(f.rider?.mode, 'waiting')
    assert.equal(rearOpening(f, f.rider.side), 0)
    rearDoor()
    assert.equal(f.rider.mode, 'riding')
    assert.equal(f.staff.includes(a), false)
    assert.equal(f.day.earnings, previousEarnings)
    flyToHospital()
    const passenger = state().rider.person
    rearDoor()
    assert.equal(state().rider, null)
    assert.equal(passenger, guest())
  }
  function flyToHospital() {
    let f = state()
    const a = guest()
    // The ferry legs have their own handling tests. Stage cruise and
    // landing, then actually invite the same passenger out of the cabin.
    Object.assign(pilot(), { mode: 'seated', focus: 0 })
    assert.equal(jobSites()[jobSite(f)], padAtHome)
    if (job().rescue.call === 'cove') {
      assert.equal(jobVia(f).x, dam.x)
      assert.match(jobHint(f, job()), /Sylvie over the dam to Riverside/)
      f.x = dam.x
      assert.equal(jobVia(f), undefined)
      assert.equal(jobHint(f, job()), 'Fly Sylvie to Riverside')
    } else assert.equal(jobVia(f), undefined)
    Object.assign(f, { x: padAtHome.x, y: padAtHome.y, z: 42, grounded: false, rpm: 1, lever: 0.58 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    tick(12)
    assert.ok(job().aboard)
    reload()
    f = state()
    const passenger = f.rider.person
    assert.equal(passenger.profile.id, a.profile.id)
    assert.equal(f.rider.mode, 'riding')
    assert.ok(!f.staff.includes(passenger))
    Object.assign(f, {
      x: padAtHome.x,
      y: padAtHome.y,
      z: 0,
      yaw: -Math.PI / 2,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      rpm: 0,
      lever: 0,
      roll: 0,
      pitch: 0,
      cushion: 0,
    })
    Object.assign(f.engine, { stage: 'off', turbine: 0 })
    assert.equal(f.day.earnings, previousEarnings)
  }
  function handover(motion) {
    const first = guest().profile.name.split(' ')[0]
    assert.equal(state().day.earnings, previousEarnings)
    assert.equal(job().rescue.stage, 'escort')
    assert.match(jobHint(state(), job()), new RegExp(first))
    reload()
    walk(toHospital(Math.sign(pilot().x)), 0.32)
    for (let i = 0; i < 1200 && job().rescue.stage === 'escort'; i++) tick(1)
    assert.equal(job().rescue.stage, 'ward', JSON.stringify([guest().x, guest().y, guest().yaw, job().rescue.trail.length]))
    reload()
    assert.equal(rescueAction(state()), undefined)
    walk(toTreatment, 0.29)
    for (let i = 0; i < 900 && !rescueAction(state()); i++) tick(1)
    assert.equal(state().rooms.name, 'Treatment')
    assert.equal(jobGoal(state(), riverside.surgery).subject.item, 'cot')
    assert.equal(guest().trip.inside, state().rooms.cut.lot)
    assert.equal(rescueAction(state()), 'Hand over to Sal')
    assert.equal(jobHint(state(), job()), 'Check ' + first + ' in with Sal')
    assert.equal(state().day.earnings, previousEarnings)
    use()
    assert.equal(job().rescue.stage, 'treated')
    reload()
    tick(580)
    reload()
    assert.equal(state().day.earnings, previousEarnings + order(job()).fare)
    assert.equal(guest().trip.motion, 'cot')
    assert.equal(guest().trip.action, order(job()).arrival)
    const sal = state().staff.find(a => a.profile.id === 'sal')
    assert.equal(sal.trip.motion, motion)
    assert.match(sal.trip.action, new RegExp(first))
    const pose = workingPose(guest(), state().time)
    assert.equal(pose.foot(1).clearance > pose.foot(-1).clearance, motion === 'ankle')
  }
  tick(158)
  session.board('open')
  if (prerequisite) {
    const { day, time } = state()
    const slot = day.jobs.findIndex(j => j.id === prerequisite)
    assert.ok(session.board(slot))
    assert.ok(!day.jobs.some(j => j.offer === 'radio' || j.rescue))
    const earlier = day.jobs[slot]
    settle(day, earlier, order(earlier).fare, time, order(earlier).title)
    assert.equal(job(), undefined, 'the pilot must still accept the call')
  }
  const previousEarnings = state().day.earnings
  if (state().day.radioAt !== undefined) tick(Math.ceil((state().day.radioAt - state().time) / dt) + 1)
  assert.ok(session.board(state().day.jobs.findIndex(j => j.offer === 'radio')))
  // Exercise switching to a regular fare with a rescue already active.
  if (state().day.jobs.length > 1) assert.ok(session.board(0))
  return { state, pilot, guest, job, tick, place, walk, reload, use, airlift, flyToHospital, handover }
}

test('a medical call uses the specified landing side, remembers a previous visit and pays at Treatment', () => {
  const pad = jobSites().find(s => s.name === 'South muster')
  const { state, job, guest, pilot, place, walk, tick, use, reload, airlift, handover } = route(7, pad)
  const f = state()
  assert.equal(job().rescue.call, 'medevac')
  assert.equal(job().rescue.id, 'joy')
  assert.equal(f.day.selected, 0)
  assert.deepEqual(guest().injury, { kind: 'arm', side: -1 })
  assert.match(jobHint(f,job()), /South muster.*east side/)
  f.memories = { joy: { helped: { shears: 6 }, met: { 'after-shears': 6 } } }
  place(pad.x + 3.8, pad.y + .26, pad.z, 0)
  walk([[pad.x + 6.32, pad.y]], .3)
  assert.equal(rescueAction(f), 'Lead Joy back')
  use()
  assert.equal(f.conversation, undefined)
  assert.equal(f.day.selected, 2)
  reload()
  walk([[pad.x + 3.8, pad.y + .26]], .3)
  for (let i = 0; i < 600 && near(guest(),pilot()) > 1.5; i++) tick(1)
  airlift()
  handover('sling')
  assert.equal(state().day.selected, 0)
  assert.equal(state().day.finished, null)
  assert.equal(state().memories.joy.helped.gate, 7)
})

test('after Lou returns to camp, bring Doug down from Granite crown with an injured ankle', () => {
  const pad = jobSites().find(s => s.name === 'Granite crown')
  const start = practiceSession('ankle').flight
  assert.equal(start.day.jobs[start.day.selected].id, 'last-step')
  assert.ok(near(start, pad) < 0.01)
  const { state, job, guest, pilot, place, walk, tick, use, reload, airlift, handover } = route(11, pad, 'shore')
  assert.equal(job().id, 'last-step')
  assert.equal(job().rescue.id, 'doug')
  assert.deepEqual(guest().injury, { kind: 'leg', side: 1 })
  assert.ok(guest().x > pad.x && Math.abs(guest().z - pad.z) < 0.4)
  place(start.pilot.x, start.pilot.y, start.pilot.z, start.pilot.yaw)
  walk([[pad.x + 6.32, pad.y]], 0.3)
  assert.equal(rescueAction(state()), 'Lead Doug back')
  use()
  reload()
  walk([[pad.x + 3.8, pad.y + 0.26]], 0.3)
  for (let i = 0; i < 600 && near(guest(), pilot()) > 1.5; i++) tick(1)
  airlift()
  handover('ankle')
  assert.equal(state().memories.doug.helped['last-step'], 11)
})

test('the low crossing guides the South cove approach without changing the landing site', () => {
  const { state, job, pilot } = route(12, padAtHome)
  const f = state()
  pilot().mode = 'seated'
  assert.equal(jobVia(f), undefined)
  f.day.selected = 1
  assert.equal(jobSites()[jobSite(f)].name, 'South cove')
  assert.equal(jobVia(f).y, dam.y)
  assert.match(jobHint(f, job()), /over the dam to South cove/)
  f.x = dam.x
  assert.equal(jobVia(f), undefined)
  assert.match(jobHint(f, job()), /Land at South cove/)
})

for (const [practice, day, patient, injury, motion, path] of [
  ['arm', 2, 'lucia', { kind: 'arm', side: 1 }, 'sling', [...campPaths[2], [628, -5.21]]],
  // The tail boom extends over the first few metres of the path.
  ['head', 12, 'sylvie', { kind: 'head' }, 'eyes', walks.at(-1).slice(1)],
]) {
  test(`${practice} rescue for ${patient} from the landing site to Treatment`, () => {
    const start = practiceSession(practice).flight
    const booking = start.day.jobs[start.day.selected]
    const pad = jobSites().find(s => s.name === order(booking).from)
    assert.equal(start.day.morning.number, day)
    assert.equal(booking.rescue.id, patient)
    assert.ok(near(start, pad) < .01)
    const { state, pilot, guest, job, place, tick, walk, use, reload, airlift, handover } = route(day, pad)
    state().day.selected = 1
    if (practice === 'head')
      state().memories = { sylvie: { helped: { tour: 3 }, met: { 'after-tour': 3 } } }
    place(start.pilot.x, start.pilot.y, start.pilot.z, start.pilot.yaw)
    assert.deepEqual(guest().injury, injury)
    assert.equal(guest().trip.motion, practice === 'arm' ? 'signal' : 'rest')
    assert.equal(waypoint(state()).label, practice === 'arm' ? 'Pier' : 'Cabin')
    walk(path)
    reload()
    const first = guest().profile.name.split(' ')[0]
    assert.equal(waypoint(state()).label, first)
    assert.equal(rescueAction(state()), 'Lead ' + first + ' back')
    assert.equal(passengerAction(state()), undefined)
    // The highlighted patient takes a single action to begin the rescue.
    state().day.selected = 0
    use()
    assert.equal(state().day.selected, 1)
    assert.equal(job().rescue.stage, 'guide')
    if (practice === 'arm') assert.equal(jobGoal(state(), pad).site.label, 'Shore')
    let top = 0
    const check = () => { top = Math.max(top, guest().speed) }
    const back = path.slice(0,-1).reverse()
    walk([back.shift()], .51, {check})
    reload()
    walk([...back, [pad.x + 3.8, pad.y + .26]], .46, {check})
    assert.ok(top <= paceLimit(injury) && top > .95 * paceLimit(injury))
    assert.equal(waypoint(state()).label, 'Wait')
    assert.equal(jobHint(state(), job()), 'Wait for ' + first + ' to catch up')
    for (let i = 0; i < 2400 && near(guest(),pilot()) > 1.5; i++) tick(1)
    assert.ok(near(guest(),pilot()) < 1.51, JSON.stringify([guest().x,guest().y,guest().z,job().rescue.trail[0]]))
    assert.equal(waypoint(state()).label, 'Heli')
    airlift()
    handover(motion)
    assert.deepEqual(guest().injury, injury)
    assert.equal(state().day.selected, 0)
    assert.equal(state().day.finished, null)
    assert.equal(state().memories[patient].helped[job().id], day)
    walk([clinic(-5.52, -3.37)], .23)
    assert.equal(nearbyPerson(state()), guest())
    assert.equal(greetingTarget(state(), guest()), undefined)
    use()
    assert.equal(state().conversation, undefined, 'the patient on the cot stays in Treatment')
    tick(150)
    assert.equal(state().conversation, undefined)
    assert.equal(state().day.earnings, order(job()).fare)
  })

  test(`carry ${patient} to a rear seat, resume in flight and deliver to the cot`, () => {
    const start = practiceSession(practice).flight
    const pad = jobSites().find(s => s.name === order(start.day.jobs[start.day.selected]).from)
    const { state, pilot, guest, job, place, tick, walk, use, reload, flyToHospital } = route(day, pad)
    place(start.pilot.x, start.pilot.y, start.pilot.z, start.pilot.yaw)
    walk(path)
    const first = guest().profile.name.split(' ')[0]
    const side = practice === 'arm' ? -1 : 1
    const carry = () => tick(1, {}, { carry: true })
    assert.equal(liftHint(state(), false), 'G  Carry ' + first)
    tick(1, {}, { inspecting: true, carry: true })
    assert.equal(state().carry, null)
    state().day.selected = 0
    carry()
    tick(63)
    assert.equal(state().carry.move.kind, 'lift')
    assert.equal(state().day.selected, 1)
    reload()
    tick(118)
    assert.equal(state().carry.person, guest())
    assert.equal(state().carry.move, undefined)
    assert.equal(passengerAction(state()), undefined)
    assert.equal(rescueHint(state(), true), 'RT / R2  Set ' + first + ' down')
    if (practice === 'arm') {
      assert.equal(waypoint(state()).label, 'Shore')
      // The last few planks have no room for a seated patient.
      place(628, fishingPier.end + 1, fishingPier.height)
      carry()
      assert.match(pilot().feedback, /level ground/)
      assert.equal(state().carry.move, undefined)
      tick(90, { y: 1, jump: true, drop: true }, { vehicle: true, interact: true })
      assert.equal(pilot().mode, 'walking')
      assert.equal(pilot().travel.mode, 'ground')
      assert.ok(pilot().speed > 1 && pilot().speed <= 1.951)
      assert.ok(!state().conversation)
      tick(30)
      carry()
      tick(53)
      assert.equal(state().carry.move.kind, 'down')
      reload()
      tick(156)
      const seat = { ...guest() }
      assert.equal(state().carry, null)
      assert.equal(rescueAction(state()), 'Carry ' + first)
      reload()
      tick(150)
      assert.ok(near(guest(), seat) < .001)
      use()
      tick(176)
      assert.equal(state().carry.person, guest())
    }
    reload()
    const back = path.slice(0, -1).reverse()
    if (side < 0) back.push([pad.x + 4, pad.y - 4], [pad.x - 4, pad.y - 4])
    walk([...back, [pad.x + 3.8 * side, pad.y], [pad.x + 1.92 * side, pad.y + .8]], .63)
    assert.match(rescueHint(state(), false), /E  Load/)
    use()
    tick(78)
    assert.equal(state().carry.move.kind, 'load')
    reload()
    tick(165)
    assert.equal(state().carry, null)
    assert.equal(state().rider.side, side)
    assert.equal(state().rider.assisted, true)
    assert.equal(state().rider.mode, 'riding')
    assert.equal(passengerAction(state()).label, 'Close rear door')
    tick(1, {}, { action: true })
    tick(130)
    assert.equal(rearOpening(state(), side), 0)
    assert.equal(state().rider.mode, 'riding')
    assert.ok(!job().aboard)
    flyToHospital()
    const door = handleMark(state(), side)
    place(door.x, door.y, 0, door.yaw)
    assert.equal(passengerAction(state()).label, 'Lift out')
    use()
    tick(79)
    assert.equal(state().carry.move.kind, 'out')
    reload()
    tick(160)
    assert.equal(job().rescue.stage, 'escort')
    assert.equal(waypoint(state()).label, 'Hospital')
    assert.equal(state().day.earnings, 0)
    walk([...toHospital(side), ...toTreatment], .4)
    assert.equal(state().rooms.name, 'Treatment')
    assert.equal(rescueHint(state(), false), 'E  Hand over to Sal')
    use()
    tick(119)
    assert.equal(state().carry.move.kind, 'cot')
    assert.equal(state().day.earnings, 0)
    reload()
    tick(240)
    assert.equal(state().carry, null)
    assert.equal(state().rider, null)
    assert.equal(job().rescue.stage, 'treated')
    assert.equal(state().day.earnings, order(job()).fare)
    reload()
    tick(230)
    assert.equal(state().day.earnings, order(job()).fare)
    assert.equal(guest().trip.motion, 'cot')
    assert.equal(guest().trip.action, order(job()).arrival)
    assert.deepEqual(guest().injury, injury)
    assert.equal(state().staff.find(a => a.profile.id === 'sal').trip.motion, motion)
  })
}

test('the pilot can take over an invitation and a seated patient waits by an open door', () => {
  const start = practiceSession('head').flight
  const { state, pilot, job, guest, place, walk, tick, reload } = route(12, {
    x: start.x, y: start.y, z: start.z, yaw: start.yaw,
  })
  // Use X at the latch. The old combined input can enter the cockpit here.
  const use = () => tick(1, {}, { action: true })
  const carry = () => tick(1, {}, { carry: true })
  place(guest().x - 1.14, guest().y, guest().z)
  use()
  walk([[-1276,236], [start.x + 4, start.y + .3]], .34)
  // Give the injured walker time to reach the pilot at their own pace.
  for (let i = 0; i < 25 / dt && near(guest(), pilot()) > 1.42; i++) tick(1)
  assert.equal(passengerAction(state())?.person, guest())
  use()
  assert.equal(state().rider.mode, 'coming')
  carry()
  tick(180)
  assert.equal(state().rider, null)
  assert.equal(state().carry.person, guest())
  place(start.x + 2.81, start.y + .86, start.z, Math.PI / 2)
  carry()
  tick(180)
  assert.equal(state().carry, null)
  reload()
  const seat = { ...guest() }
  const door = handleMark(state(), 1)
  place(door.x, door.y, start.z, door.yaw)
  assert.equal(passengerAction(state()).label, 'Open rear door')
  use()
  tick(180)
  assert.equal(rearOpening(state(), 1), 1)
  walk([[seat.x - .8, seat.y]])
  tick(240)
  assert.ok(near(pilot(), seat) < 1)
  assert.equal(state().rider, null)
  assert.ok(near(guest(), seat) < .001)
  assert.equal(rescueAction(state()), 'Carry Sylvie')
  use()
  tick(180)
  use()
  tick(240)
  assert.equal(state().rider?.assisted, true)
  assert.equal(job().rescue.stage, 'pickup')
  assert.equal(state().day.earnings, 0)
})

test('Two whistles needs a night sweep, then Lou can answer, board and reach Sal before Ray calls', () => {
  const { state, job, guest, place, tick, use, reload, airlift, handover } = route(5, padAtHome, undefined, {})
  let f = state()
  assert.ok(isNight(f))
  assert.equal(job().rescue.call, 'sar')
  assert.deepEqual(guest().injury, { kind: 'leg', side: 1 })
  assert.ok(near(guest(), camp) > 280)
  assert.equal(waypoint(f).label, 'Heli')
  assert.equal(chartRoute(f).stops[0].name, 'North woods')
  const { x, y, z } = guest()
  place(x - 1, y, z)
  tick(8)
  assert.equal(rescueAction(f), undefined)
  assert.equal(liftHint(f, true), undefined)
  assert.equal(greetingTarget(f, guest()), undefined)
  tick(1, {}, { carry: true, whistle: true })
  use()
  assert.ok(!f.carry && !job().rescue.found && !job().rescue.lastCall)
  assert.equal(job().rescue.stage, 'search')
  assert.equal(passengerAction(f), undefined)
  Object.assign(f, { x, y: y + 22, z: z + 45, yaw: -Math.PI / 2, autoHover: true, hoverAnchor: { x, y: y + 22 },
    engine: engine(false), grounded: false, rpm: 1, lever: hoverLever(0), steadyTime: 1 })
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  tick(90)
  assert.ok(!job().rescue.found)
  assert.match(jobHint(f, job(), true), /D-pad ↓.*Searchlight/)
  tick(1, {}, { toggleLight: true })
  tick(15)
  assert.ok(job().rescue.torch && !job().rescue.found)
  reload()
  f = state()
  tick(85)
  assert.ok(job().rescue.found)
  const spot = chartRoute(f).stops[0]
  assert.equal(spot.name, 'Clearing')
  assert.ok(Math.abs(x - spot.x - 5) < .01)
  Object.assign(f, { x: spot.x, y, z: f.ground(spot.x, y), grounded: true, autoHover: false,
    hoverAnchor: null, engine: engine(true), rpm: 0, lever: 0, vx: 0, vy: 0, vz: 0 })
  place(x - 2.8, y - 2, f.ground(x - 2.8, y - 2))
  tick(6)
  assert.equal(rescueAction(f), 'Whistle')
  tick(1, {}, { whistle: true })
  tick(60)
  assert.ok(job().rescue.answered)
  assert.match(f.day.notice, /Two whistles · southeast/)
  assert.equal(waypoint(f).label, 'Lou')
  place(x - 1, y, f.ground(x - 1, y))
  assert.equal(rescueAction(f), 'Lead Lou back')
  assert.match(liftHint(f, true), /Carry Lou/)
  use()
  tick(30)
  airlift()
  assert.ok(isNight(state()))
  assert.equal(state().day.jobs[1].offer, 'standby')
  handover('ankle')
  assert.equal(state().day.jobs[1].offer, 'radio')
  tick(2450)
  assert.ok(!isNight(state()))
})

const trailFromPack = [
  [64, -519],
  [73, -530],
  [86, -533],
  [96.13, -543.12],
]

test('a whistle gives a bearing, not a precise fix, and Lou walks the turns back to camp', () => {
  const { state, job, guest, walk, place, tick, use, reload, airlift } = oldForest(5, camp)
  assert.equal(state().wildlife.calf, undefined)
  assert.equal(state().day.shift.note, 'Search from the pack northeast of Logging camp.')
  assert.ok(!isNight(state()))
  assert.equal(guest().injury, undefined)
  const goal = () => waypoint(state())
  place(lastSeen.x, lastSeen.y)
  assert.equal(rescueAction(state()), 'Whistle')
  assert.ok(near(goal(), guest()) > 30)
  tick(1, {}, { whistle: true })
  tick(46)
  assert.equal(job().rescue.answer, undefined)
  reload()
  tick(20)
  assert.ok(job().rescue.answer)
  assert.equal(goal().bearing, true)
  assert.equal(goal().label, 'Whistle')
  assert.match(state().day.notice, /faint whistle · northeast/)
  assert.notEqual(near(goal(), guest()), 0)
  walk(trailFromPack)
  assert.equal(passengerAction(state()), undefined)
  assert.equal(rescueAction(state()), 'Lead Lou back')
  tick(1, {}, { carry: true })
  assert.equal(state().carry, null)
  use()
  assert.equal(job().rescue.stage, 'guide')
  walk(
    [
      [86, -533],
      [73, -530],
    ],
    0.56,
  )
  reload()
  walk(
    [
      [64, -519],
      [54, -511],
      [46, -505],
      [35, -495],
    ],
    0.54,
  )
  tick(324)
  assert.ok(near(guest(), camp) < 6)
  airlift()
  assert.equal(state().day.earnings, order(job()).fare)
  reload()
  assert.equal(guest().trip.action, 'Checking in with Sal')
  const sal = state().staff.find((a) => a.profile.id === 'sal')
  assert.ok(near(sal, padAtHome) < 13)
})

test('Willa leads the calf out by the same trail, leaves her with Ray and lets the name slip at Riverside', () => {
  const { state, guest, place, tick, walk, use, reload, airlift } = route(50, camp, undefined, {})
  const calf = () => state().wildlife.calf
  place(111.9, -529)
  tick(1)
  assert.ok(near(calf(), guest()) < 1.5)
  assert.equal(rescueAction(state()), 'Lead Willa back')
  use()
  assert.equal(exchange(state()).text, 'Willa · ' + dialogue.fence.sale)
  tick(90)
  assert.equal(exchange(state()).reply, true)
  tick(1, {}, { reply: true })
  reload()
  assert.equal(exchange(state()).text, 'Jason · ' + dialogue.fence.name)
  tick(160)
  assert.equal(exchange(state()).text, 'Willa · ' + dialogue.fence.sell)
  let last = { ...calf() }
  const check = () => {
    assert.ok(near(calf(), last) <= 5.4 * dt + 1e-6)
    assert.ok(near(calf(), guest()) < 5)
    for (const tree of nearbyTrees(calf().x, calf().y))
      assert.ok(Math.hypot(calf().x - tree.x, calf().y - tree.y) > .3)
    last = { ...calf() }
  }
  walk([[98, -531], [86, -533], [73, -530]], .55, { check })
  reload()
  check()
  walk([[64, -519], [54, -511], [46, -505], [35, -495]], .55, { check })
  tick(200)
  assert.ok(near(calf(), state().staff.find(a => a.profile.id === 'ray')) < 1.3)
  assert.equal(calf().trail.length, 0)
  airlift()
  assert.equal(state().day.notice, 'Willa · ' + dialogue.handoff.willa)
  assert.equal(calf().speed, 0)
  assert.equal(calf().trot, 0)
  assert.ok(near(calf(), camp) < 10)
})

test('Willa can start back immediately even when Jason leaves the question unasked', () => {
  const { state, place, tick, use, walk } = route(50, camp, undefined, {})
  place(111.9, -529)
  use()
  walk([[98, -531], [86, -533]], .6)
  tick(440)
  assert.equal(exchange(state()), undefined)
  assert.deepEqual(state().day.shift.firstWeek.answered, [])
  assert.ok(state().wildlife.calf.x < 90)
})

test('in an older save Lou can still be found on foot and driven back from camp while the helicopter stays at Riverside', () => {
  const { state, job, guest, place, tick, use, walk } = oldForest(5, padAtHome)
  const f = state(), p = f.pilot, car = f.truck
  function follow(to, radius, pace) {
    for (let i = 0; i < 2200 && near(p, to) > radius; i++) {
      const point = waypoint(f)
      const aim = walkingDirections(f, point)?.aim ?? point
      const k = pace / Math.max(.2, Math.hypot(aim.x - p.x, aim.y - p.y))
      tick(1, { x: (aim.x - p.x) * k, y: (aim.y - p.y) * k })
    }
    assert.ok(near(p, to) <= radius)
  }
  const pickup = roadStops['Logging camp']
  Object.assign(car, pickup, { c: 1, s: 0, speed: 0 })
  place(lastSeen.x - 90, lastSeen.y + 32)
  assert.equal(rescueAction(f), 'Whistle')
  assert.equal(jobGoal(f, camp).subject, lastSeen)
  assert.equal(waypoint(f).label, 'Pack')
  assert.doesNotMatch(jobHint(f, job()), /helicopter|chopper/i)
  const door = truckStep(car, -1)
  place(door.x, door.y, 0, door.yaw)
  follow(lastSeen, 2.5, .5)
  assert.equal(rescueAction(f), 'Whistle')
  use()
  tick(64)
  assert.equal(waypoint(f).label, 'Whistle')
  assert.equal(jobGoal(f, camp), undefined)
  walk(trailFromPack)
  assert.equal(rescueAction(f), 'Lead Lou back')
  use()
  assert.equal(job().rescue.stage, 'guide')
  assert.ok(near(guest(), pickup) > 45)
  assert.equal(waypoint(f).label, 'SUV')
  assert.match(jobHint(f, job()), /Lead Lou back to the SUV/)
  assert.equal(jobGoal(f, camp).vehicles, 'truck')
  follow(car, 5, .35)
  tick(65)
  assert.equal(passengerAction(f)?.label, 'Invite into SUV')
  use()
  walk([[door.x, door.y]])
  for (let i = 0; i < 36 && f.rider?.mode !== 'riding'; i++) tick(60)
  assert.equal(f.rider?.mode, 'riding')
  assert.ok(f.rider.truck)
  tick(1, {}, { vehicle: true })
  for (let i = 0; i < 300 && f.pilot.mode !== 'driving'; i++) tick(1)
  assert.equal(f.pilot.mode, 'driving')
  assert.equal(waypoint(f).label, 'Riverside')
  assert.match(jobHint(f, job()), /Drive Lou to Riverside/)
  for (let i = 0; i < 80 / dt && near(car, roadStops.Riverside) > 4.5; i++) {
    const target = waypoint(f)
    const guide = roadDirections(car, target)
    const pace = near(car, target) < 35 || i < 120 ? 5 : guide?.cue ? 7 : 14
    tick(1, steerToward(car, guide?.aim ?? target, pace))
    if (Math.abs(car.y - bridge.y) < bridge.length / 2) assert.ok(car.x < bridge.x, 'keep right on the bridge')
  }
  assert.ok(near(car, roadStops.Riverside) < 4.6)
  tick(55, { jump: true })
  tick(420)
  assert.equal(job().transport, 'truck')
  assert.ok(job().paid)
  assert.equal(f.day.earnings, order(job()).fare)
  assert.equal(f.engine.stage, 'off')
  assert.ok(near(f, padAtHome) < 1)
})

test('a second tracked job cannot put a pin over the forest while Jason listens for Lou', () => {
  const { state, place } = oldForest(5, camp)
  const f = state()
  place(camp.x + 4, camp.y)
  f.day.shift.recovery = { stops: 0, total: 0 }
  const active = () => trackedJobs(f).find(r => r.focused)
  assert.equal(active().point.name, 'Pack')
  Object.assign(f.pilot, lastSeen)
  assert.ok(active().point.mapOnly)
  assert.equal(missionRange(active(), f.pilot), 'Listen')
  const r = f.day.jobs[f.day.selected].rescue
  f.time = 10
  Object.assign(r, { lastCall: 8, answer: 9, bearing: -.78 })
  assert.equal(active().point.name, 'Whistle')
  assert.ok(active().directionOnly)
  assert.equal(missionRange(active(), f.pilot), 'Listen')
  f.time += 4
  assert.ok(active().point.mapOnly)
  assert.equal(jobGoal(f, camp), undefined)
})

test('an unanswered call still gives the search party a way to find the pack', () => {
  const { state, place, tick, use } = oldForest(5, camp)
  place(12, -482)
  assert.equal(rescueAction(state()), 'Whistle')
  use()
  tick(76)
  assert.match(state().day.notice, /No reply/)
  assert.equal(waypoint(state()).label, 'Pack')
})

test('an injured passenger reaching the hospital by road can go directly to Treatment', () => {
  const f = practiceSession('arm').flight
  const job = f.day.jobs.find(j => j.rescue)
  f.day.selected = f.day.jobs.indexOf(job)
  const person = f.staff.find(a => a.profile.id === job.rescue.id)
  job.aboard = true
  job.transport = 'truck'
  job.rescue.stage = 'pickup'
  f.rider = { person, mode: 'riding', truck: true }
  f.pilot.mode = 'driving'
  Object.assign(f.truck, { x: 27, y: 16, z: .025 })
  assert.equal(waypoint(f).label, 'Hospital')
  assert.match(jobHint(f, job), /covered hospital entrance/)
  Object.assign(f.truck, { x: 16.2, y: 15 })
  assert.match(jobHint(f, job), /Park and step out/)
  Object.assign(person, { x: 16, y: 16.5, z: 0 })
  assert.equal(atPassengerStop(f, person), true)
  f.rider = null
  checkJobs(f)
  assert.equal(job.rescue.stage, 'escort')
  assert.equal(job.paid, false)
})

test('the search leaves the pickup door and freight interaction available on the same key', () => {
  const { state, place } = oldForest(5, camp)
  const f = state()
  place(lastSeen.x, lastSeen.y)
  assert.equal(rescueAction(f), 'Whistle')
  Object.assign(f.truck, { x: lastSeen.x, y: lastSeen.y + 1.6, z: 0, c: 1, s: 0 })
  assert.equal(rescueAction(f), undefined)
  f.truck.y += 12
  Object.assign(f.kit, { ...lastSeen, shelf: 0 })
  assert.equal(rescueAction(f), undefined)
})

test('the same search can start without a whistle, and all alternates have open footing', () => {
  const locations = new Set()
  for (const day of [5, 50, 29]) {
    const { state, guest, place, job, use } = day === 50 ? route(day, camp, undefined, {}) : oldForest(day, camp)
    const q = rescueStart('woods', day)
    assert.ok(near(q, guest()) < 0.01)
    locations.add(q.x)
    assert.equal(surface(state(), q.x, q.y, guest()), q.z)
    place(q.x - 0.6, q.y + 0.9)
    use()
    assert.equal(job().rescue.stage, 'guide')
  }
  assert.equal(locations.size, 3)
})

for (const pace of [0.2, 0.54])
  test(`pilot and Lou clear both bends in the northern woods at ${pace} stick`, () => {
    for (const [start, bend, next] of [
      [
        [84.16, -562.25],
        [82.6, -561.8],
        [82.8, -556],
      ],
      [
        [86.02, -562.59],
        [87, -561.9],
        [87, -555],
      ],
    ]) {
      const { tick, use, place, guest, job, pilot, walk, reload } = oldForest(29, camp)
      place(...start)
      use()
      tick(94)
      assert.equal(job().rescue.stage, 'guide')
      let before = { x: guest().x, y: guest().y, z: guest().z }
      function check() {
        const a = guest()
        assert.ok(near(a, before) <= 4.9 * dt, 'no skipped steps')
        for (const tree of nearbyTrees(a.x, a.y))
          assert.ok(Math.hypot(a.x - tree.x, a.y - tree.y) >= trunkClearance, 'keep shoulders clear')
        before = { x: a.x, y: a.y, z: a.z }
      }
      walk([bend, next], pace, { check, radius: 0.28 })
      reload()
      walk(
        [
          [84, -548],
          [84, -534],
        ],
        pace,
        { check, radius: 0.28 },
      )
      tick(260)
      assert.ok(near(pilot(), guest()) < 1.8, 'Lou should reach the next clearing')
    }
  })

test('Nate spots Robin through the binoculars that actually reached the lookout', () => {
  for (const glasses of [true, false]) {
    const { state, job } = route(24, padAtHome, undefined, { glasses })
    state().pilot.mode = 'seated'
    assert.equal(jobHint(state(), job()).includes('Nate'), glasses)
    assert.equal(order(job()).request.includes('binoculars'), glasses)
    assert.match(jobHint(state(), job()), /North bank|north face/)
  }
})

for (const clearing of [landing, northBank]) {
  test('a split plank and a choice of carries for Tom via ' + clearing.name, () => {
    const { state, job, pilot, guest, place, walk, tick, use, reload } = route(46, clearing, undefined, { timber: true })
    const f = state()
    assert.equal(guest().profile.id, 'tom')
    assert.match(order(job()).request, /one last timber photo/)
    Object.assign(pilot(), { mode: 'seated', x: f.x, y: f.y, z: f.z })
    f.grounded = false
    assert.equal(jobSites()[jobSite(f)].name, clearing.name)
    const chart = chartRoute(f)
    assert.equal(chart.index, 0)
    assert.equal(chart.stops[chart.index].name, clearing.name)
    assert.equal(chart.stops[chart.alternate].name, clearing === landing ? 'North bank' : 'Box Canyon')
    assert.equal(chart.stops.at(-1).name, 'Riverside')
    assert.match(jobHint(f, job()), clearing === landing ? /twice/ : /short carry/)
    f.grounded = true
    place(shelf.x - 1.2, shelf.y, shelf.z)
    use()
    tick(245)
    tick(540, { climb: -1 })
    assert.equal(job().rescue.stage, 'guide')
    assert.match(f.day.notice, clearing === landing ? /yellow crosses/ : /squeezed in/)
    const tom = guest()
    place(tom.x + 1, tom.y, tom.z, Math.PI)
    tick(1, {}, { carry: true })
    tick(205)
    assert.equal(f.carry?.person, tom)
    const mark = handleMark(f, clearing === landing ? -1 : 1)
    if (clearing === landing) {
      const { x, y, half } = footbridge
      walk([[990, -58], [994, -50], [x, y - half], [x, y]], .6)
      reload()
      walk([[x, y + half], [997, 4], [1013, 12], [1028, 29], [1049, 41], [1060, 51]], .6)
    } else {
      walk([[992.87, -65], [993, -62], [993, -59]], .36)
      reload()
    }
    walk([[mark.x, mark.y]], .33)
    tick(1, {}, { action: true })
    tick(285)
    assert.equal(state().rider?.person.profile.id, 'tom')
    assert.equal(state().rider?.assisted, true)
    assert.equal(state().day.earnings, 0)
  })
}

test('the larger canyon clearing offers a route to the ledge and back across the bridge', () => {
  const { state, job, pilot, guest, place, walk, tick, use, reload } = route(10, landing)
  const { x, y, half } = footbridge
  place(1060.4, 55.2, 6)
  assert.match(jobHint(state(), job()), /suspension bridge/)
  assert.equal(waypoint(state()).y, y + half)
  assert.equal(jobGoal(state(), landing).site.y, y + half)
  place(x, y + half, footbridge.h)
  assert.equal(waypoint(state()).y, y - half)
  walk(
    [
      [x, y],
      [x, y - half],
      [994, -50],
    ],
    0.42,
  )
  assert.equal(waypoint(state()).label, 'Ledge')
  place(shelf.x - 1.2, shelf.y, shelf.z)
  use()
  tick(245)
  tick(540, { climb: -1 })
  assert.equal(job().rescue.stage, 'guide')
  assert.equal(waypoint(state()).y, y - half)
  walk(
    [
      [990, -58],
      [994, -50],
      [x, y - half],
    ],
    0.28,
  )
  tick(275)
  assert.equal(waypoint(state()).y, y + half)
  walk([[x, y]], 0.28)
  tick(240)
  reload()
  assert.ok(near(pilot(), guest()) < 2)
  assert.ok(guest().z > 2 && guest().z < 2.3)
  walk(
    [
      [x, y + half],
      [997, 4],
    ],
    0.28,
  )
  tick(280)
  assert.ok(near(pilot(), guest()) < 2)
  assert.equal(waypoint(state()).label, 'Heli')
})

test('a winded Robin waits on the bridge to be carried the rest of the way', () => {
  const { state, job, pilot, guest, place, walk, tick, use, reload } = route(10, landing)
  const { x, y, half } = footbridge
  place(shelf.x - 1.2, shelf.y, shelf.z)
  tick(1, {}, { carry: true })
  assert.equal(state().carry, null)
  assert.equal(rescueAction(state()), 'Rig ropes with Robin')
  use()
  tick(245)
  tick(540, { climb: -1 })
  let warning = false
  walk([[990, -58], [994, -50], [x, y - half], [x, y], [x, y + half]], .28, {
    check: () => { if (jobHint(state(), job()).includes('for a rest')) warning = true },
  })
  tick(420)
  assert.ok(warning)
  assert.equal(waypoint(state()).label, 'Robin')
  assert.match(jobHint(state(), job()), /can’t walk/)
  const seat = { ...guest() }
  assert.ok(seat.y > y - half && seat.y < y + half)
  reload()
  walk([[x, y], [x, seat.y + 1.24]], .34)
  assert.ok(near(guest(), seat) < .001)
  assert.equal(rescueAction(state()), 'Carry Robin')
  use()
  tick(170)
  assert.equal(state().carry.person, guest())
  assert.equal(waypoint(state()).y, y + half)
  reload()
  walk([[x, y + half], [997, 4]], .43)
  assert.ok(near(pilot(), guest()) < .001)
  assert.equal(waypoint(state()).label, 'Heli')
})

test('lead Robin straight to a rear door and press X before Robin catches up', () => {
  const { state, job, guest, pilot, walk, place, tick, use, reload } = route(10, northBank)
  place(shelf.x - 1.2, shelf.y, shelf.z)
  use()
  tick(245)
  tick(540, { climb: -1 })
  assert.equal(job().rescue.stage, 'guide')
  const mark = handleMark(state(), 1)
  walk([[992.87, -65], [993, -62], [993, -59]], .36)
  walk([[mark.x, mark.y]], .33)
  assert.ok(near(pilot(), guest()) > 2.2)
  assert.equal(state().rider, null)
  assert.equal(passengerAction(state()).label, 'Open rear door')
  assert.match(jobHint(state(), job()), /Open the rear door/)
  tick(1, {}, { action: true })
  tick(85)
  assert.equal(rearOpening(state(), 1), 1)
  assert.equal(passengerAction(state()).label, 'Close rear door')
  reload()
  tick(510)
  assert.equal(state().rider?.mode, 'riding')
  assert.equal(state().rider.person.profile.id, job().rescue.id)
  assert.equal(state().rider.side, 1)
  assert.equal(rearOpening(state(), -1), 0)
  tick(1, {}, { action: true })
  tick(80)
  assert.equal(rearOpening(state(), 1), 0)
  assert.equal(state().rider.mode, 'riding')
  assert.equal(state().day.earnings, 0)
})

test('X closes the door after helping Robin into the seat without lifting Robin back out', () => {
  const { state, guest, job, walk, place, tick, use } = route(10, northBank)
  place(shelf.x - 1.2, shelf.y, shelf.z)
  use()
  tick(245)
  tick(540, { climb: -1 })
  assert.equal(job().rescue.stage, 'guide')
  const robin = guest()
  place(robin.x + 1, robin.y, robin.z, Math.PI)
  tick(1, {}, { carry: true })
  tick(205)
  assert.equal(state().carry?.person.profile.id, job().rescue.id)
  const mark = handleMark(state(), 1)
  walk([[992.87, -65], [993, -62], [993, -59], [mark.x, mark.y]], .33)
  const pressX = () => tick(1, {}, { action: true })
  pressX()
  tick(285)
  assert.equal(state().rider?.assisted, true)
  assert.equal(rearOpening(state(), 1), 1)
  assert.equal(passengerAction(state()).label, 'Close rear door')
  pressX()
  tick(200)
  assert.equal(rearOpening(state(), 1), 0)
  assert.equal(state().rider?.person, robin)
  assert.equal(state().carry, null)
  pressX()
  tick(285)
  assert.equal(rearOpening(state(), 1), 1)
  assert.equal(state().rider, null)
  assert.equal(state().carry?.person, robin)
})

test('climb, rig two real lines, brake, haul, resume in midair and walk Robin into Treatment', () => {
  const { state, job, guest, pilot, walk, place, tick, use, reload, airlift, handover } = route(10, northBank)
  assert.deepEqual(guest().injury, { kind: 'leg', side: 1 })
  place(990, -65.2, 5)
  assert.equal(rescueAction(state()), undefined)
  assert.equal(passengerAction(state()), undefined)
  assert.ok(near(guest(), shelf) < 0.01)
  const modes = new Set()
  for (let i = 0; i < 720; i++) {
    tick(1, { y: -0.57, climb: 1, jump: i >= 6 && i < 53 })
    if (i === 176) reload()
    modes.add(pilot().travel.mode)
    if (i > 55 && pilot().travel.mode === 'ground' && pilot().z >= 16.98) break
  }
  assert.ok(['climb', 'hang', 'mantle'].every((m) => modes.has(m)))
  tick(35)
  walk([[shelf.x - 1.2, shelf.y]], 0.31)
  assert.equal(rescueAction(state()), 'Rig ropes with Robin')
  use()
  assert.equal(waypoint(state()).label, 'Robin')
  assert.match(jobHint(state(), job()), /both ropes/)
  tick(220)
  assert.equal(job().rescue.stage, 'descent')
  assert.equal(pilot().travel.mode, 'abseil')
  tick(82, { climb: -1 })
  tick(24)
  const height = pilot().z
  assert.ok(height > 8 && height < 13)
  assert.ok(guest().z - height > 0.18)
  assert.equal(waypoint(state()).z, guest().z)
  assert.ok(rescueHint(state(), false).endsWith(Math.ceil(guest().z - northBank.z) + ' m to go'))
  assert.ok(pilot().travel.lifeline)
  reload()
  tick(67, { jump: true, drop: true })
  assert.ok(Math.abs(pilot().z - height) < 0.01, 'both stay secured while the stick is released')
  tick(66, { climb: 1 })
  assert.ok(pilot().z > height + 0.4)
  for (let n = 0; job().rescue.stage !== 'guide'; n++) {
    assert.ok(n < 460)
    tick(1, { climb: -1 })
  }
  assert.ok(Math.abs(guest().z - 5) < 0.02)
  assert.equal(state().day.earnings, 0)
  tick(28)
  walk(
    [
      [992.87, -65],
      [993, -62],
      [993, -59],
    ],
    0.36,
  )
  tick(256)
  // On the open bank she can stand clear of the pilot's shoulder,
  // without stepping into the aircraft or out of invitation range.
  assert.ok(guest().x > pilot().x + .65)
  assert.ok(near(pilot(), guest()) < 1.5)
  const waiting = { x: guest().x, y: guest().y, z: guest().z }
  tick(120)
  assert.ok(near(guest(), waiting) < .02)
  airlift()
  handover('ankle')
  walk(
    [
      clinic(0, -3.1),
      clinic(0, 4.7),
      clinic(0, 8.1),
    ],
    0.34,
  )
  assert.equal(state().rooms.cut, undefined)
  use()
  assert.equal(state().day.earnings, order(job()).fare)
})
