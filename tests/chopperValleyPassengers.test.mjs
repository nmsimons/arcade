import test from 'node:test'
import assert from 'node:assert/strict'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'
import { checkJobs, jobHint, jobSites, order, passengerNames, selectJob } from '../src/games/chopperValley/jobs.ts'
import { passengerAction } from '../src/games/chopperValley/passenger.ts'
import { handleMark, readyToTravel, rearOpening, riderFor, roadGuest } from '../src/games/chopperValley/boarding.ts'
import { cabDoor, truckStep } from '../src/games/chopperValley/pickup.ts'
import { payload } from '../src/games/chopperValley/supplies.ts'
import { seatPose } from '../src/games/chopperValley/dogRide.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import { participants } from '../src/games/chopperValley/story/planning.ts'

const site = name => jobSites().find(p => p.name === name)
const id = r => r.person.profile.id
const green = site('Town green')
const party = ['sylvie', 'robin', 'doug']

function walk(f, { x, y, z = 0, yaw = 0 }) {
  Object.assign(f.pilot, { mode: 'walking', x, y, z, yaw, focus: 1, vx: 0, vy: 0, speed: 0 })
  f.rooms.update(f, dt)
  f.rooms.update(f, dt)
  stand(f.pilot)
}

function ride(client, companions, to = 'Riverside', side = -1) {
  const terms = { ...story.missions.hiking, type:'ride', client, companions, from:'Town green', to, side }
  return {
    id: client === 'sylvie' ? 'tour' : 'hiking',
    terms, visits: 0, dwell: 0, aboard: false, paid: false,
  }
}

// A live shift with an isolated story draft and save slot. Move the
// vehicle between stops, but use the normal input and tick for each door.
function shift(road, jobs = [ride(party[0], party.slice(1))]) {
  let saved = JSON.stringify({ morning: firstMorning() })
  const store = { getItem: () => saved, setItem: (_, value) => { saved = value } }
  let session = workingSession(store)
  const f = session.flight
  f.time = 8
  f.day.jobs = jobs
  f.day.selected = 0
  f.kit.place = 'ground'
  if (road) Object.assign(f.truck, { x: green.x, y: green.y, z: 0, c: 1, s: 0 })
  else Object.assign(f, { x: green.x, y: green.y, z: 0, yaw: -Math.PI / 2 })
  for (const job of jobs) {
    const task = order(job)
    task.party.forEach((who, i) => {
      const a = f.staff.find(a => a.profile.id === who)
      Object.assign(a, { trip: undefined, x: green.x + task.side * 7.5, y: green.y + [0, -1.6, 1.6][i], z: 0, yaw: 0 })
      stand(a)
    })
  }
  const vehicle = road ? f.truck : f
  Object.assign(f.pepper, { awake: true, nap: 0, x: vehicle.x, y: vehicle.y, z: 0,
    ride: { kind: road ? 'truck' : 'aircraft', side: 1, stage: 'riding', path: [], clock: 2, angle: 0, door: 0, ground: 0 },
  })
  function tick(n = 1, controls = {}) {
    for (let i = 0; i < n; i++) session.tick({ ...neutral(), ...controls }, 0)
  }
  function restore(legacy = false) {
    session.save()
    if (legacy) {
      const data = JSON.parse(saved)
      data.state.rider = data.state.riders[0]
      delete data.state.rider.front
      delete data.state.riders
      saved = JSON.stringify(data)
    }
    session = workingSession(store)
    assert.ok(session.resumed, session.warning)
    return session.flight
  }
  function invite(index = 0, who) {
    const f = session.flight
    assert.ok(selectJob(f, index))
    const task = order(f.day.jobs[index])
    const a = f.staff.find(p => p.profile.id === (who ?? task.client))
    walk(f, { x: a.x + task.side * 1.28, y: a.y, z: a.z })
    assert.equal(passengerAction(f)?.booking, f.day.jobs[index])
    tick(1, { action: true })
    assert.ok(riderFor(f, a.profile.id), f.pilot.feedback)
    walk(f, {x:green.x + 4.7, y:green.y - 3})
  }
  function open(side) {
    const f = session.flight
    walk(f, handleMark(f, side))
    assert.match(passengerAction(f)?.label ?? '', /Open/)
    tick(1, { action: true })
  }
  return { f, invite, tick, restore, open }
}

for (const count of [2, 3]) test(count + ' guests reaching the slider out of order can board without crossing through each other', () => {
  const group = count === 2 ? ['jo', 'june'] : party
  const { f, tick, invite, open, restore } = shift(false, [ride(group[0], group.slice(1))])
  invite()
  // A guest who took the shorter turn is at the elbow. The original
  // first guest cannot reach the step until that person goes through.
  const queue = [...f.riders].sort((a, b) => b.queue - a.queue)
  const side = queue[0].side
  for (const [i, r] of queue.entries()) {
    const step = r.path.at(-1)
    r.path = [step]
    Object.assign(r.person, { x: step.x + side * (.99 + .81 * i), y: step.y, yaw: side > 0 ? Math.PI : 0, speed: 0 })
    stand(r.person)
  }
  tick(200)
  assert.equal(queue[0].mode, 'waiting')
  assert.equal(queue[0].seat, -side)
  assert.ok(queue.every((r, i) => !i || Math.abs(queue[i - 1].person.x - r.person.x) > .52))
  const loaded = restore()
  open(side)
  tick(120)
  walk(loaded, { x: green.x + 4, y: green.y + 4 })
  tick(1000)
  assert.ok(readyToTravel(loaded))
  assert.equal(riderFor(loaded, id(queue[0])).seat, -side)
  assert.deepEqual(loaded.riders.map(r => r.seat).sort(), count === 2 ? [-1, 1] : [-1, 0, 1])
})

for (const side of [-1,1]) test('a party of three shares slider ' + side + ', a flight, one receipt and Pepper’s company', () => {
  const session = shift(false)
  let f = session.f
  const { tick, open, invite, restore } = session
  open(side)
  tick(80)
  assert.equal(rearOpening(f, side), 1)
  invite(0, 'robin')
  assert.match(passengerNames(f.day.jobs[0], true), /Sylvie, Robin and Doug/)
  assert.equal(f.riders.length, 3)
  const crossed = new Set()
  let saved = false
  for (let frame = 0; frame < 1900 && !readyToTravel(f); frame++) {
    tick()
    const crossing = f.riders.filter(r => r.mode === 'boarding')
    assert.ok(crossing.length <= 1)
    for (const r of crossing) {
      assert.equal(r.side, side)
      crossed.add(id(r))
    }
    if (!saved && f.riders.some(r => r.slide?.time > .2)) {
      f = restore()
      saved = true
    }
  }
  assert.equal(saved, true)
  assert.equal(crossed.size, 3)
  assert.ok(readyToTravel(f))
  assert.deepEqual(f.riders.map(r => r.seat).sort(), [-1,0,1])
  assert.equal(rearOpening(f, -side), 0)
  assert.equal(payload(f, 0), 3.25)
  assert.ok(seatPose(f.pepper.ride).y > .5)
  Object.assign(f, { grounded: false, z: 35 })
  f.pilot.mode = 'seated'
  checkJobs(f)
  assert.ok(f.day.jobs[0].aboard)
  Object.assign(f, { x:0, y:0, z:0, grounded:true })
  Object.assign(f.sliders.left, { phase:0, open:false })
  Object.assign(f.sliders.right, { phase:0, open:false })
  open(-side)
  tick(330)
  assert.equal(f.day.earnings, 0)
  f = restore()
  tick(930)
  assert.equal(f.riders.length, 0)
  assert.equal(f.day.earnings, order(f.day.jobs[0]).fare)
  for (const who of party) assert.equal(f.staff.filter(p => p.profile.id === who).length, 1)
})

test('sitting on the wrong side and getting back out keeps the rear passengers and their fare together', () => {
  const { f, tick, invite } = shift(true, [ride('sylvie', ['robin'])])
  invite()
  tick(1200)
  assert.ok(readyToTravel(f, true))
  const passengers = f.riders.map(id)
  assert.equal(passengers.length, 2)
  walk(f, truckStep(f.truck, 1))
  tick(1, { vehicle: true })
  tick(265)
  assert.ok(f.truck.shotgun && f.pepper.ride.side === -1)
  assert.match(jobHint(f, f.day.jobs[0]), /driver’s seat/)
  tick(1, { vehicle: true })
  tick(245)
  assert.equal(f.pilot.mode, 'walking')
  assert.deepEqual(f.riders.map(id), passengers)
  assert.ok(readyToTravel(f, true))
  assert.equal(f.day.jobs[0].aboard, false)
  assert.equal(f.day.earnings, 0)
})

test('both rear seats fill before Pepper gives up the SUV window and all three can get out again', () => {
  const session = shift(true)
  const { tick, invite, restore } = session
  let f = session.f
  invite()
  const used = new Set()
  const frontStep = truckStep(f.truck, 1)
  for (let i = 0; i < 1350 && !readyToTravel(f, true); i++) {
    tick()
    const rear = f.riders.find(r => !r.front && r.side === 1)
    const front = f.riders.find(r => r.front)
    if (rear?.mode === 'boarding' && cabDoor(rear.clock, 1) > .18 && front?.mode !== 'riding') {
      const { x, y } = front.person
      assert.ok(Math.hypot(x - frontStep.x, y - frontStep.y) > .8, 'front passenger walked through the rear door')
    }
    for (const r of f.riders) if (r.mode === 'boarding') used.add(r.front ? 'front' : r.side)
  }
  assert.deepEqual(used, new Set(['front', 1, -1]))
  assert.ok(readyToTravel(f, true))
  assert.ok(Math.abs(seatPose(f.pepper.ride).y) < .02)
  f = restore()
  walk(f, truckStep(f.truck, 1))
  tick(1, { vehicle:true })
  assert.equal(f.pilot.mode, 'walking')
  assert.match(f.pilot.feedback, /driver/)
  walk(f, truckStep(f.truck, -1))
  tick(1, { vehicle:true })
  tick(250)
  assert.equal(f.pilot.mode, 'driving')
  tick(60, {walk:{x:0,y:0,throttle:.4}})
  assert.equal(f.day.jobs[0].transport, 'truck')
  f = restore()
  Object.assign(f.truck, {x:10.6,y:8.6,c:1,s:0,speed:0,slide:0,spin:0})
  tick(1, {vehicle:true})
  for (let i = 0; i < 800; i++) {
    tick()
    const leaving = f.riders.filter(r => r.mode === 'leaving' && r.side === 1)
    assert.ok(leaving.length <= 1, 'both doors swinging into the same passenger')
  }
  assert.equal(f.riders.length, 0)
  assert.equal(f.day.earnings, order(f.day.jobs[0]).fare)
})

for (const party of [['doug'], ['sylvie', 'robin'], ['sylvie', 'robin', 'doug']])
  test('the pilot can get into the SUV while ' + party.length + ' passenger(s) are still coming, and it waits for them', () => {
    const { f, tick, invite } = shift(true, [ride(party[0], party.slice(1))])
    invite()
    assert.ok(f.riders.every(r => r.mode === 'coming'))
    // The right-hand door is kept for the guests on that side.
    walk(f, truckStep(f.truck, 1))
    tick(1, { vehicle: true })
    if (f.riders.some(r => r.side > 0)) {
      assert.equal(f.pilot.mode, 'walking')
      assert.match(f.pilot.feedback, /driver’s door/)
    } else assert.equal(f.pilot.mode, 'toTruck')
    walk(f, truckStep(f.truck, -1))
    tick(1, { vehicle: true })
    let seated = 0
    for (let i = 0; i < 1500 && !readyToTravel(f, true); i++) {
      tick(1, seated && i > seated + 20 ? { walk: { across: 0, climb: 1, throttle: 1 } } : {})
      if (f.pilot.mode === 'driving' && !seated) seated = i
      if (roadGuest(f)) assert.ok(Math.hypot(f.truck.speed, f.truck.slide) < .01, 'drove off without a passenger')
      for (const r of f.riders) if (r.mode === 'coming' && f.pilot.mode !== 'driving')
        assert.ok(Math.hypot(r.person.x - f.pilot.x, r.person.y - f.pilot.y) > .5, 'passenger walked through the pilot')
    }
    assert.ok(seated && seated < 330, 'the pilot waited to sit down')
    assert.ok(readyToTravel(f, true))
    assert.equal(f.riders.length, party.length)
    tick(5)
    tick(60, { walk: { across: 0, climb: 1, throttle: 1 } })
    assert.ok(f.truck.speed > .5, 'the SUV stayed held after everyone sat down')
    assert.equal(f.day.jobs[0].transport, 'truck')
  })

test('getting back into the SUV at a drop-off still lets every passenger out and pays the fare', () => {
  const session = shift(true, [ride('sylvie', ['robin', 'doug'])])
  const { f, tick, invite } = session
  invite()
  tick(1400)
  assert.ok(readyToTravel(f, true))
  depart(f, true)
  Object.assign(f.truck, { x: 10.6, y: 8.6, c: 1, s: 0, speed: 0, slide: 0, spin: 0 })
  tick(1, { vehicle: true })
  tick(260)
  assert.equal(f.pilot.mode, 'walking')
  walk(f, truckStep(f.truck, -1))
  tick(1, { vehicle: true })
  for (let i = 0; i < 900; i++) {
    tick(1, { walk: { across: 0, climb: 1, throttle: i % 40 < 20 ? 1 : 0 } })
    if (f.riders.some(r => r.truck && r.mode !== 'walking')) assert.ok(Math.abs(f.truck.speed) < .01)
  }
  assert.equal(f.riders.length, 0)
  assert.equal(f.day.earnings, order(f.day.jobs[0]).fare)
})

function depart(f, road) {
  f.pilot.mode = road ? 'driving' : 'seated'
  f.grounded = road
  if (road) f.truck.speed = 1
  else f.z += 25
  checkJobs(f)
  if (road) f.truck.speed = 0
  else {
    f.z -= 25
    f.grounded = true
    for (const door of [f.sliders.left, f.sliders.right]) Object.assign(door, { open:false, phase:0 })
  }
}

test('a passenger under the tail steps clear and reaches the door from any landing heading', () => {
  for (let heading = 0; heading < 360; heading += 5) {
    const { f, tick } = shift(false, [ride('doug', [], 'Riverside', 1)])
    f.pepper.ride = undefined
    f.yaw = heading * Math.PI / 180
    walk(f, { x: green.x - 9, y: green.y + 3 })
    f.day.invitation = { id: f.day.jobs[0].id, retry: 0 }
    tick(60)
    assert.ok(riderFor(f, 'doug'), 'invited at ' + heading)
    for (let i = 0; i < 1500 && riderFor(f, 'doug').mode === 'coming'; i++) tick()
    assert.equal(riderFor(f, 'doug').mode, 'waiting', 'at the door from ' + heading)
  }
})

test('an invitation blocked by the tail says what to move', () => {
  const { f } = shift(false, [ride('doug', [], 'Riverside', 1)])
  walk(f, { x: green.x - 9, y: green.y + 3 })
  f.day.invitation = { id: f.day.jobs[0].id, retry: Infinity }
  f.yaw = Math.PI
  assert.equal(jobHint(f, f.day.jobs[0]), 'The tail is in Doug’s way · Turn the helicopter')
  f.yaw = Math.PI / 2
  assert.equal(jobHint(f, f.day.jobs[0]), 'Leave a clear path to the rear door for Doug')
})

test('Doug’s destination stays on screen leaving Town green and flying around the ridge', () => {
  const job = { ...ride('doug', [], 'Box Canyon', 1), aboard: true }
  const { f, tick } = shift(false, [job])
  const [doug] = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'doug'), 1)
  f.riders.push({ person: doug, side: 1, seat: 1, mode: 'riding', path: [], clock: 0, wait: 0, ground: 0 })
  const { x, y } = site('Box Canyon')
  Object.assign(f, { yaw: Math.atan2(y - f.y, x - f.x), engine: engine(false), rpm: 1, lever: .54 })
  Object.assign(f.pilot, { mode: 'seated', x: f.x, y: f.y, z: 0, focus: 0 })
  f.rooms.resume(f, 0)
  // Climb slowly out past the white corners at a typical approach speed.
  for (let i = 0; i < 300; i++) {
    tick(1, { collectiveTarget: i < 155 ? .69 : .62, forward: i > 50 ? .52 : 0 })
    assert.equal(f.day.record.advisory, '')
    assert.equal(jobHint(f, job), 'Fly Doug to Box Canyon')
  }
  assert.ok(f.x > green.x + 12 && f.z > 3 && f.z < 18 && !f.crash)
  Object.assign(f, { vx: 4, vy: 0, vz: -.8 })
  tick(1)
  assert.ok(f.vz < -.35)
  assert.equal(f.day.record.advisory, '')
  f.z = 25
  assert.equal(jobHint(f, job), 'Fly Doug to Box Canyon')
  f.z = 145
  assert.equal(jobHint(f, job), 'Fly Doug to Box Canyon')
  Object.assign(f, { x: x - 45, y, z: 30 })
  assert.equal(jobHint(f, job), 'Fly Doug to Box Canyon')
})

test('two independent bookings can share one open door and settle at different stops', () => {
  const { f, invite, tick, open } = shift(false, [ride('sylvie'), ride('doug', undefined, 'Logging camp', 1)])
  open(-1)
  tick(70)
  invite()
  tick(750)
  assert.ok(readyToTravel(f))
  invite(1)
  tick(1200)
  assert.ok(readyToTravel(f))
  assert.equal(f.riders.length, 2)
  assert.equal(payload(f, 0), 2.25)
  assert.equal(rearOpening(f, 1), 0)
  assert.equal(riderFor(f, 'sylvie').seat, 1)
  assert.equal(riderFor(f, 'doug').seat, -1)
  depart(f, false)
  assert.ok(f.day.jobs.every(j => j.aboard))
  for (const job of f.day.jobs) {
    const task = order(job)
    const { x, y, z } = site(task.to)
    Object.assign(f, { x, y, z })
    open(riderFor(f, task.client).side)
    tick(540)
    assert.ok(job.paid)
    if (task.client === 'sylvie') {
      assert.deepEqual(f.riders.map(id), ['doug'])
      assert.equal(f.day.earnings, task.fare)
      depart(f, false)
    }
  }
  assert.equal(f.riders.length, 0)
  assert.equal(f.day.earnings, f.day.jobs.reduce((n, j) => n + order(j).fare, 0))
})

test('an SUV stop belongs to one booking, then the front passenger returns the window to Pepper', () => {
  const { f, invite, tick } = shift(true, [ride('sylvie', ['robin']), ride('doug', undefined, 'Logging camp', 1)])
  invite()
  tick(930)
  assert.ok(readyToTravel(f, true))
  assert.equal(f.riders.length, 2)
  assert.ok(f.riders.every(r => !r.front))
  assert.ok(seatPose(f.pepper.ride).y > .38)
  invite(1)
  tick(770)
  assert.equal(f.riders.length, 3)
  assert.ok(riderFor(f, 'doug').front)
  assert.ok(seatPose(f.pepper.ride).y < .01)
  depart(f, true)
  assert.ok(f.day.jobs.every(j => j.aboard))
  const { x, y, z } = site('Logging camp')
  Object.assign(f.truck, { x, y, z })
  tick(1, {vehicle:true})
  tick(740)
  assert.equal(f.day.earnings, order(f.day.jobs[1]).fare)
  assert.deepEqual(f.riders.map(id), ['sylvie','robin'])
  assert.ok(seatPose(f.pepper.ride).y > .38)
})

test('a full party walks from the SUV to one helicopter slider without a second invitation', () => {
  const { f, invite, tick, open } = shift(true)
  invite()
  tick(900)
  depart(f, true)
  Object.assign(f, { x:green.x+10, y:green.y, z:0, yaw:-Math.PI/2 })
  tick(1, {vehicle:true})
  tick(1240)
  assert.equal(f.riders.length, 3)
  assert.ok(f.riders.every(r => !r.truck && r.side === -1))
  assert.equal(f.riders.filter(r=>r.mode==='waiting').length, 1)
  open(-1)
  tick(1200)
  assert.equal(f.day.earnings, 0)
  assert.equal(f.riders.length, 3)
  assert.ok(readyToTravel(f))
})

test('a pre-SUV save restores the original passenger beside the driver', () => {
  const { invite, tick, restore } = shift(true, [ride('sylvie')])
  invite()
  tick(800)
  const loaded = restore(true)
  assert.equal(loaded.riders.length, 1)
  assert.equal(loaded.rider.front, true)
  assert.equal(id(loaded.rider), 'sylvie')
  assert.ok(!loaded.staff.some(p => p.profile.id === 'sylvie'))
})

test('story parties have named places in the timeline and reject a fourth fare or a duplicate', () => {
  const book = structuredClone(story)
  const mission = book.missions.tour
  mission.companions = ['robin','doug']
  assert.deepEqual([...participants(mission).entries()].filter(([,role]) => role === 'Passenger').map(([id])=>id), party)
  assert.deepEqual(validateStory(book), [])
  for (const invalid of [['robin','doug','sal'], ['robin','robin'], ['sylvie'], ['val'], ['anon'], 'doug']) {
    mission.companions = invalid
    assert.ok(validateStory(book).some(p => p.section === 'missions' && p.id === 'tour'))
  }
})
