import test from 'node:test'
import assert from 'node:assert/strict'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { checkBoard, fuelBill, service, serviceBase, settle } from '../src/games/chopperValley/daybook.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { updateFuel, tankLitres } from '../src/games/chopperValley/engine.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { missionFocus } from '../src/games/chopperValley/goalOutline.ts'
import { checkJobs, jobGoal, jobHint, jobSites, order, selectJob, waypoint } from '../src/games/chopperValley/jobs.ts'
import { handleMark, pickupVehicle, readyToTravel } from '../src/games/chopperValley/boarding.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { passengerAction } from '../src/games/chopperValley/passenger.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { reconfigure } from '../src/games/chopperValley/story/library.ts'
import { callPremium, price } from '../src/games/chopperValley/story/rates.ts'
import { handoffs, offRoad, landings, serviceFor } from '../src/games/chopperValley/story/schema.ts'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import { ground } from '../src/games/chopperValley/valley.ts'
import { firstMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'

const sites = jobSites()
const stop = name => sites.find(p => p.name === name)
const standard = story.missions['spare-seat']
const rate = (m, call = false) => price(m, sites, call).fare
const actor = (f, id) => f.staff.find(a => a.profile.id === id)

test('every road pair stays local unless the passenger requires a flight, in both directions', () => {
  for (const from of landings) for (const to of landings) {
    if (from === to) continue
    const ride = { ...standard, from, to }
    const air = { ...ride, helicopter: true }
    const local = !offRoad.has(from) && !offRoad.has(to)
    assert.equal(serviceFor(ride), local ? 'local' : 'flight')
    assert.equal(rate(ride), rate({ ...ride, from: to, to: from }))
    assert.equal(rate(air), price(air, sites).lines.reduce((sum, l) => sum + l.cents, 0))
    if (local) {
      assert.ok(rate(ride) < 5000)
      assert.ok(rate(air) > rate(ride) * 3)
      assert.equal(rate({ ...ride, weather: 'windy' }), rate(ride))
    } else {
      assert.equal(rate(ride), rate(air))
      assert.ok(rate(ride) > 15000)
    }
    for (const m of [ride, air]) {
      const two = { ...m, companions: ['lou'] }
      const three = { ...m, companions: ['lou', 'doug'] }
      assert.ok(rate(m) < rate(two) && rate(two) < rate(three))
      assert.equal(rate(three, true), rate(three) + Math.round(rate(three) * callPremium / 10000) * 100)
    }
  }
})

test('the spillway road and the settlements above it are in different fare bands for freight and riders', () => {
  const delivery = story.missions.relay
  assert.equal(rate(delivery), 3600)
  assert.equal(rate(standard), 3000)
  assert.equal(rate({ ...standard, helicopter: true }), 15300)
  for (const to of Object.keys(handoffs)) {
    const freight = { ...delivery, to }
    assert.equal(serviceFor(freight), offRoad.has(to) ? 'flight' : 'local')
    assert.ok(offRoad.has(to) ? rate(freight) > 16000 : rate(freight) < 5000, to)
  }
  for (const to of ['Lake shore', 'South cove', 'Fire lookout', 'Box Canyon', 'Fox ridge', 'Spruce hollow']) {
    assert.ok(rate({ ...delivery, to }) > 4 * rate(delivery))
    assert.ok(rate({ ...standard, from: 'Riverside', to }) > rate({ ...standard, helicopter: true }))
  }
  const tour = { ...story.missions.tour, from: 'Fox ridge', to: 'Fox ridge' }
  assert.equal(price(tour, sites).lines.filter(l => l.label.includes('Remote landing')).length, 1)
  assert.ok(rate(tour) > rate({ ...tour, companions: undefined }))
})

test('each remote handoff pays the quote once, only after the parcel has flown', () => {
  for (const to of Object.keys(handoffs).filter(name => offRoad.has(name))) {
    const terms = { ...story.missions.relay, to, request: '' }
    const f = startDay(firstMorning(), false, [{ id: 'relay', terms }])
    const job = f.day.jobs[0]
    const { drop } = order(job)
    const z = ground(drop.x, drop.y, drop.z)
    assert.ok(Math.abs(z - drop.z) < .05, to)
    const setDown = () => {
      Object.assign(f.kit, { place: 'ground', x: drop.x, y: drop.y, z })
      checkJobs(f)
    }
    Object.assign(f.kit, { place: 'truck', shelf: undefined })
    f.truck.speed = 4
    checkJobs(f)
    setDown()
    assert.equal(job.paid, false, to)
    assert.match(jobHint(f, job), /Helicopter required/)
    f.kit.place = 'aboard'
    f.grounded = false
    checkJobs(f)
    assert.equal(job.transport, 'helicopter')
    assert.equal(f.day.earnings, 0)
    f.grounded = true
    setDown()
    setDown()
    assert.equal(job.paid, true, to)
    assert.equal(f.day.earnings, rate(terms), to)
  }
})

test('two minutes of helicopter operation can lose money on local work at actual refill and maintenance rates', () => {
  const f = startDay()
  f.engine.stage = 'running'
  f.engine.fuel = tankLitres
  f.lever = .47
  for (let i = 0; i < 120 / dt; i++) updateFuel(f, dt)
  // Fuel is charged when replaced, not at the time it burns.
  f.day.litres = tankLitres - f.engine.fuel
  const cost = fuelBill(f.day) + service(f.day) - serviceBase
  assert.ok(cost > rate(standard) && cost > rate(story.missions.relay))
  assert.ok(cost < rate({ ...standard, helicopter: true }))
})

test('dispatch locks a charter and its agreed fare across story edits and reloads', () => {
  let data = null
  const store = { getItem: () => data, setItem: (_, s) => { data = s } }
  workingSession(store).save()
  // The saved contract predates the current story and tariff.
  const snapshot = JSON.parse(data)
  const booking = snapshot.state.day.jobs.find(j => j.id === 'spare-seat')
  booking.terms = { ...standard, helicopter: true }
  booking.agreed = 19700
  data = JSON.stringify(snapshot)
  const loaded = workingSession(store)
  assert.equal(loaded.resumed, true)
  const saved = order(loaded.flight.day.jobs.find(j => j.id === booking.id))
  assert.equal(saved.fare, 19700)
  assert.equal(saved.charter, true)
  const b = structuredClone(story)
  b.missions.relay.helicopter = true
  assert.ok(validateStory(b).some(issue => /passenger can request/.test(issue.message)))
  const trip = { ...standard, helicopter: true }
  reconfigure(trip, 'freight')
  assert.equal(trip.helicopter, undefined)
})

test('a charter will not board the nearby SUV or pay for a drive, and an optional flight earns the local fare', () => {
  for (const charter of [false, true]) {
    const terms = charter ? { ...standard, helicopter: true } : standard
    const f = startDay(firstMorning(), false, [{ id: 'spare-seat', terms }])
    const job = f.day.jobs[0], task = order(job), bo = actor(f, 'bo')
    Object.assign(f.truck, { x: bo.x + 4, y: bo.y, z: bo.z, speed: 4 })
    assert.equal(pickupVehicle(f, bo, task), charter ? undefined : 'truck')
    for (const mode of ['driving', 'walking']) {
      Object.assign(f.pilot, { x: bo.x + 2, y: bo.y, z: bo.z, mode })
      f.rooms.resume(f, 0)
      const mark = waypoint(f)
      if (charter) {
        assert.equal(mark.label, 'Heli')
        assert.deepEqual([mark.x, mark.y], [f.x, f.y])
        assert.equal(jobGoal(f, bo).vehicles, 'helicopter')
        assert.match(jobHint(f, job), /helicopter/)
      } else assert.equal(mark.subject, bo)
    }
    const [guest] = f.staff.splice(f.staff.indexOf(bo), 1)
    f.rider = { person: guest, truck: true, mode: 'riding', side: 1 }
    f.pilot.mode = 'driving'
    checkJobs(f)
    assert.equal(job.aboard, !charter)
    assert.equal(job.paid, false)
    f.pilot.mode = 'seated'
    f.rider.truck = false
    f.grounded = false
    checkJobs(f)
    assert.equal(job.transport, 'helicopter')
    assert.equal(job.paid, false)
    f.grounded = true
    f.rider = null
    Object.assign(bo, { x: stop(task.to).x + 5, y: stop(task.to).y, z: stop(task.to).z })
    f.staff.push(bo)
    checkJobs(f)
    checkJobs(f)
    assert.equal(job.paid, true)
    assert.equal(f.day.earnings, charter ? 15300 : 3000)
  }
})

const press = (f, n, input = {}) => {
  for (let i = 0; i < n; i++) stepDay(f, { ...neutral(), walk: { x: 0, y: 0 }, ...(i === 0 && input) }, 0)
}
function meetBo(f, delay) {
  f.time = 3
  checkBoard(f.day, f.time)
  selectJob(f, 0)
  const first = f.day.jobs[0]
  settle(f.day, first, order(first).fare, f.time, order(first).title)
  selectJob(f, 1)
  press(f, delay)
  const bo = actor(f, 'bo')
  Object.assign(f.pilot, { x: bo.x + 1.35, y: bo.y, z: bo.z, mode: 'walking', focus: 1 })
  f.rooms = cottageRooms()
  f.rooms.resume(f, 0)
  stand(f.pilot)
  assert.ok(Math.hypot(bo.x - stop(standard.from).x, bo.y - stop(standard.from).y) > 10)
  if (delay) assert.ok(bo.speed > .5)
  assert.equal(jobGoal(f, stop(standard.from)).subject, bo)
  assert.equal(passengerAction(f).person, bo)
  return bo
}

test('a single press invites Bo immediately and mid-walk, including around the far side of the Hydro fence', () => {
  for (const delay of [0, 80, 296]) {
    const f = startDay()
    Object.assign(f.truck, { x: -670, y: 48, c: -1, s: 0, z: 0 })
    const bo = meetBo(f, delay)
    assert.equal(passengerAction(f).label, 'Invite into SUV')
    press(f, 1, { interact: true })
    assert.equal(f.conversation, undefined)
    assert.equal(f.rider?.person, bo)
    Object.assign(f.pilot, { x: -670, y: 50 })
    stand(f.pilot)
    press(f, 1280)
    assert.equal(f.rider.mode, 'riding')
    assert.equal(f.rider.truck, true)
    f.pilot.mode = 'driving'
    assert.match(jobHint(f, f.day.jobs[1]), /Drive Bo to Riverside/)
    assert.equal(waypoint(f).label, 'Riverside')
    assert.deepEqual(jobGoal(f, stop(standard.to)).site, waypoint(f))
  }
})

test('a remote invitation fades the glow, survives a reload and starts boarding when the SUV arrives', () => {
  let data = null
  const store = { getItem: () => data, setItem: (_, s) => { data = s } }
  const session = workingSession(store), f = session.flight
  const bo = meetBo(f, 80)
  const focus = missionFocus()
  assert.equal(focus(f, jobGoal(f, stop(standard.from))).subject, bo)
  press(f, 1, { interact: true })
  assert.equal(f.day.invitation.id, 'spare-seat')
  assert.equal(f.rider, null)
  assert.ok(focus(f, jobGoal(f, stop(standard.from))).opacity < 1)
  press(f, 22)
  assert.equal(focus(f, jobGoal(f, stop(standard.from))), undefined)
  session.save()
  const resumed = workingSession(store)
  assert.ok(resumed.resumed)
  const g = resumed.flight
  assert.equal(g.day.invitation.id, 'spare-seat')
  assert.match(jobHint(g, g.day.jobs[1]), /Bring the SUV/)
  Object.assign(g.truck, { x: -670, y: 48, c: -1, s: 0, z: 0 })
  Object.assign(g.pilot, { x: -670, y: 50 })
  stand(g.pilot)
  press(g, 1300)
  assert.equal(g.day.invitation, undefined)
  assert.equal(g.rider?.mode, 'riding')
  assert.equal(g.rider?.person.profile.id, 'bo')
})

test('day eight lets Doug invite Lou from the tent and pays for both at the Fox ridge trailhead', () => {
  const f = startDay({ ...firstMorning(), number: 8 })
  f.time = 5
  checkBoard(f.day, f.time)
  const [rounds, beds, walk] = f.day.jobs
  assert.equal(walk.offer, 'standby')
  for (const [i, job] of [rounds, beds].entries()) {
    assert.equal(selectJob(f, i), true)
    settle(f.day, job, order(job).fare, f.time, order(job).title)
  }
  const earlier = f.day.earnings
  assert.equal(walk.offer, 'radio')
  assert.equal(selectJob(f, 2), true)
  const quoted = order(walk)
  assert.deepEqual(quoted.party, ['lou', 'doug'])
  assert.equal(quoted.fare, 40800)
  const land = (name) => {
    const { x, y, z } = stop(name)
    Object.assign(f, { x, y, z, grounded: true, yaw: -Math.PI / 2 })
  }
  const approach = ({ x, y, z = 0, yaw = 0 }) => {
    Object.assign(f.pilot, { mode: 'walking', x, y, z, yaw, focus: 1, speed: 0, vx: 0, vy: 0 })
    f.rooms.update(f, dt)
    f.rooms.update(f, dt)
    stand(f.pilot)
  }
  const open = () => {
    approach(handleMark(f, -1))
    assert.match(passengerAction(f)?.label ?? '', /Open/)
    press(f, 80, { action: true })
  }
  land(quoted.from)
  open()
  const lou = actor(f, 'lou'), doug = actor(f, 'doug')
  assert.ok(Math.hypot(lou.x - doug.x, lou.y - doug.y) > 10)
  approach({ x: doug.x - 1, y: doug.y, z: doug.z })
  assert.equal(passengerAction(f)?.label, 'Invite both aboard')
  press(f, 1, { interact: true })
  approach({ x: f.x + 5, y: f.y + 3, z: f.z })
  for (let i = 0; i < 2100 && !(f.riders.length === 2 && readyToTravel(f)); i++) press(f, 1)
  assert.equal(f.riders.length, 2)
  assert.ok(readyToTravel(f))
  // Stage just the flight. Board and disembark through the actual slider.
  Object.assign(f, { grounded: false, z: 33 })
  f.pilot.mode = 'seated'
  checkJobs(f)
  assert.ok(walk.aboard)
  assert.equal(f.day.earnings, earlier)
  land(quoted.to)
  Object.assign(f.sliders.left, { phase: 0, open: false })
  Object.assign(f.sliders.right, { phase: 0, open: false })
  open()
  press(f, 1200)
  assert.equal(f.riders.length, 0)
  assert.equal(walk.paid, true)
  assert.equal(f.day.earnings, earlier + quoted.fare)
  for (const id of quoted.party) assert.equal(actor(f, id).trip.period, 'afternoon')
})
