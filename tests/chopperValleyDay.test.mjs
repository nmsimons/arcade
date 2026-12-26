import test from 'node:test'
import assert from 'node:assert/strict'
import { story } from '../src/games/chopperValley/story/book.ts'
import { requestFor } from '../src/games/chopperValley/story/runtime.ts'
import { dayMissions, passenger } from '../src/games/chopperValley/story/schema.ts'
import { firstMorning, atDesk, bedtimeBlocker, recoveryStatus } from '../src/games/chopperValley/workingDay.ts'
import { fuelHint, reserveLitres } from '../src/games/chopperValley/engine.ts'
import { practiceSession, workingSession, saveKey } from '../src/games/chopperValley/autosave.ts'
import {
  balance,
  bonus,
  fuelBill,
  maintenance,
  phaseOfDay,
  sunlightLost,
} from '../src/games/chopperValley/daybook.ts'
import { jobGoal, jobSite, jobSites, order, jobHint, introduction, waitHere, waypoint } from '../src/games/chopperValley/jobs.ts'
import { neutral, dt } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { passengerAction, handleMark } from '../src/games/chopperValley/passenger.ts'
import { rearOpening, slider } from '../src/games/chopperValley/boarding.ts'
import { bagAction } from '../src/games/chopperValley/supplies.ts'
import { filler, hoseAction, pump } from '../src/games/chopperValley/hose.ts'
import { contact, free, overlap } from '../src/games/chopperValley/vehicleContact.ts'
import { canExit, insideTruck, truckStep } from '../src/games/chopperValley/pickup.ts'
import { cargo, caseStop, loadingPad } from '../src/games/chopperValley/dispatchBay.ts'
import { freightPad, truckStand } from '../src/games/chopperValley/blackwood.ts'
import { checkFlying } from '../src/games/chopperValley/flyingRules.ts'
import { hospitalGarden, riverside } from '../src/games/chopperValley/district.ts'
import { bridge, lanes } from '../src/games/chopperValley/valley.ts'
import { movingLights } from '../src/games/chopperValley/lights.ts'
import { framing } from '../src/games/chopperValley/view.ts'

function storage(number = 1) {
  let value = number === 1 ? null : JSON.stringify({ morning: { ...firstMorning(), number } })
  return {
    getItem(key) {
      assert.equal(key, saveKey)
      return value
    },
    setItem(key, data) {
      assert.equal(key, saveKey)
      value = data
    },
  }
}
function tick(session, count = 1, controls = {}) {
  for (let i = 0; i < count; i++) session.tick({ ...neutral(), ...controls }, 0)
}
function ready(store = storage()) {
  const session = workingSession(store)
  tick(session, 150)
  return session
}
function standAt(f, x, y, z = 0, yaw = 0) {
  Object.assign(f.pilot, { mode: 'walking', x, y, z, yaw, focus: 1, vx: 0, vy: 0, speed: 0 })
  f.rooms.update(f, dt)
  f.rooms.update(f, dt)
  stand(f.pilot)
}
function restAtHome(session) {
  const f = session.flight
  standAt(f, -26, 25.55, 0.075, Math.PI)
  tick(session, 45)
  assert.equal(atDesk(f), 'bed')
  assert.equal(bedtimeBlocker(f), '')
  return session.sleep()
}
function handle(session, action) {
  assert.equal(bagAction(session.flight), action)
  tick(session, 1, { interact: true })
  assert.equal(session.flight.kit.transfer?.action, action)
  tick(session, 208)
  assert.equal(session.flight.kit.transfer, null)
}
function deliver(session) {
  session.board('open')
  assert.ok(session.board(0))
  const f = session.flight
  standAt(f, -19.38, 7.62, 0.075, Math.PI / 2)
  handle(session, 'pick')
  standAt(f, 7.7, 8.6)
  handle(session, 'pack')
  assert.match(jobHint(f, f.day.jobs[0]), /Drive/)
  Object.assign(f.truck, { x: -653.85, y: 59.27, c: -1, s: 0 })
  standAt(f, -650.95, 59.27, 0, Math.PI)
  handle(session, 'take')
  standAt(f, -658, 56.8, 0, -Math.PI / 2)
  handle(session, 'put')
  assert.equal(f.kit.delivered, true)
  assert.equal(bagAction(f), undefined)
}
function hose(session, action) {
  assert.equal(hoseAction(session.flight), action)
  tick(session, 1, { interact: true })
  tick(session, 114)
}
function fuel(session) {
  const f = session.flight
  standAt(f, pump.x, pump.y)
  hose(session, 'take')
  const port = filler(f)
  standAt(f, port.x, port.y, 0, port.yaw)
  hose(session, 'connect')
  assert.ok(f.engine.refuelling)
}

test('the day opens at home with a posted job, no assignment and two physical boards', () => {
  const session = ready()
  const f = session.flight
  assert.equal(f.rooms.name, 'Kit’s Cabin')
  assert.equal(f.rooms.enclosed, 1)
  assert.equal(atDesk(f), 'bed')
  assert.equal(f.day.jobs[0].id, 'relay')
  assert.equal(f.day.jobs[0].offer, 'board')
  assert.equal(f.day.selected, -1)
  assert.equal(jobSite(f), -1)
  assert.equal(waypoint(f), undefined)
  assert.equal(balance(f.day), 42000)
  assert.equal(f.engine.fuel, 180)
  standAt(f, -28.56, 22.52, 0.075)
  assert.equal(atDesk(f), 'board')
  standAt(f, -27, 18.6)
  tick(session, 28)
  assert.equal(f.rooms.enclosed, 0)
  assert.equal(f.rooms.name, '')
  assert.equal(f.rooms.showing, undefined)
  standAt(f, -19.2, 4.4, 0.075)
  tick(session, 30)
  assert.equal(atDesk(f), 'board')
  assert.equal(f.rooms.enclosed, 1)
  assert.ok(bedtimeBlocker(f))
  assert.equal(session.sleep(), f)
})

test('the Dispatch counter closes when the last person leaves at night', () => {
  const f = ready().flight
  standAt(f, -19.2, 4.4, 0.075)
  f.day.dusk = f.time
  f.time += 100
  assert.equal(atDesk(f), 'board')
  f.staff = f.staff.filter(a => a.trip?.inside !== riverside.hangar.lot)
  assert.equal(atDesk(f), undefined)
  standAt(f, -28.56, 22.52, 0.075)
  assert.equal(atDesk(f), 'board')
})

test('the west road clears the Hydro porch, even at the outer front post', () => {
  const f = ready().flight
  for (const [x, y] of lanes[23])
    for (const dy of [-1.55, 0, 1.55]) assert.ok(free(f, x, y + dy, 0), [x, y + dy].join())
})

function drivingBoHome() {
  const store = storage(),
    s = ready(store)
  deliver(s)
  let f = s.flight
  assert.equal(f.day.earnings, 3600)
  assert.equal(f.day.dusk, null)
  assert.equal(phaseOfDay(f.day, f.time), 'Afternoon')
  tick(s, 2000)
  assert.equal(f.day.dusk, null)
  assert.equal(sunlightLost(f.day, f.time), 0)
  assert.equal(balance(f.day), 42000)
  assert.equal(f.day.jobs[1].offer, 'radio')
  assert.equal(jobSite(f), -1)
  const resumed = workingSession(store)
  f = resumed.flight
  assert.equal(f.kit.delivered, true)
  assert.equal(f.day.earnings, 3600)
  assert.equal(f.day.dusk, null)
  assert.equal(resumed.warning, '')
  assert.equal(f.truck.x, -653.85)
  assert.equal(f.day.selected, -1)
  resumed.board('open')
  assert.ok(resumed.board(1))
  const ride = f.day.jobs[1]
  const bo = f.staff.find(a => a.profile.id === 'bo')
  waitForGuest(f, bo, order(ride))
  // Park on the gravel apron with the passenger side towards Bo.
  Object.assign(f.truck, { x: -674, y: 59, c: -1, s: 0 })
  // Pepper came up with the relay and stayed on the bench at the dam.
  Object.assign(f.pepper, {
    awake: true, nap: 0,
    ride: { kind: 'truck', side: 1, stage: 'riding', path: [], clock: 1.4, door: 0, ground: 0, angle: 0 },
  })
  standAt(f, bo.x, bo.y + 1.4)
  assert.equal(passengerAction(f)?.person, bo)
  tick(resumed, 1, { interact: true })
  assert.equal(f.rider?.mode, 'coming', f.pilot.feedback)
  standAt(f, -673.43, 60.5)
  tick(resumed, 660)
  assert.equal(f.rider?.mode, 'riding', f.pilot.feedback)
  assert.equal(!!f.rider.front, false)
  assert.equal(f.pepper.ride.bench ?? 0, 0)
  assert.equal(f.pepper.ride.door, 0)
  tick(resumed, 1, { vehicle: true })
  tick(resumed, 275)
  assert.equal(f.pilot.mode, 'driving')
  tick(resumed, 70, { walk: { x: 0, y: 0, throttle: 0.7 } })
  assert.equal(ride.transport, 'truck')
  tick(resumed, 125, { walk: { x: 0, y: 0, drop: true } })
  return { store, resumed, f, ride }
}

test('the pickup can deliver the relay, answer Bo’s call and bring him back before paying one night of bills', () => {
  const { store, resumed, f, ride } = drivingBoHome()
  Object.assign(f.truck, { x: 10.6, y: 8.6, c: 1, s: 0 })
  tick(resumed, 1, { vehicle: true })
  tick(resumed, 560)
  assert.equal(f.rider, null)
  assert.equal(f.pepper.ride, undefined)
  assert.equal(ride.paid, true)
  const fare = order(ride).fare
  assert.equal(jobSite(f), 0)
  assert.equal(phaseOfDay(f.day, f.time), 'Dusk')
  tick(resumed, 1600)
  assert.equal(phaseOfDay(f.day, f.time), 'Night')
  assert.equal(f.day.earnings, 3600 + fare)
  const next = restAtHome(resumed)
  assert.equal(next.day.morning.number, 2)
  assert.equal(balance(next.day), 39900 + fare)
  assert.equal(next.engine.fuel, 180)
  assert.equal(next.day.jobs[0].id, 'crag')
  assert.equal(next.day.selected, -1)
  assert.equal(next.day.earnings, 0)
  const again = workingSession(store)
  assert.equal(balance(again.flight.day), 39900 + fare)
  assert.equal(again.flight.truck.x, next.truck.x)
  assert.equal(phaseOfDay(again.flight.day, again.flight.time), 'Morning')
  assert.equal(requestFor(story, 2, 'crag', again.flight.memories), story.missions.crag.briefs[0].request)
})

test('Bo walks along the pickup at either Riverside fence, clears the post and carries on after the fare', () => {
  const { store, resumed } = drivingBoHome()
  resumed.save()
  const saved = store.getItem(saveKey)
  for (const [y, angle, legacy] of [[9.5, 0], [5.5, Math.PI], [9.4, -.31], [9.5, 0, true]]) {
    store.setItem(saveKey, saved)
    const session = workingSession(store)
    const f = session.flight, truck = f.truck, bo = f.rider.person
    Object.assign(truck, { x: 12.3, y, c: Math.cos(angle), s: Math.sin(angle) })
    assert.ok(canExit(f, -1) && canExit(f, 1))
    const step = truckStep(truck, 1, true)
    tick(session, 1, { vehicle: true })
    tick(session, 300)
    assert.equal(f.rider?.mode, 'leaving')
    // Older games handed Bo back to his day right at the open door.
    if (legacy) f.rider.path = [step]
    for (let i = 0; i < 240; i++) {
      const { x, y } = bo
      tick(session)
      assert.ok(Math.hypot(bo.x - x, bo.y - y) < .04)
      assert.ok(!insideTruck(truck, bo.x, bo.y, .32))
      if (bo.x >= 10.7 && bo.x <= 20.9) assert.ok(bo.y > 3.3 && bo.y < 11.7)
    }
    assert.equal(f.rider, null)
    assert.equal(f.day.jobs[1].paid, true)
    assert.equal(f.pepper.ride, undefined)
    if (!legacy) assert.ok(Math.hypot(bo.x - step.x, bo.y - step.y) > 2.5)
    session.save()
    const next = workingSession(store)
    assert.ok(next.resumed)
    const guest = next.flight.staff.find(a => a.profile.id === 'bo')
    assert.ok(Math.hypot(guest.x - bo.x, guest.y - bo.y) < .05)
    tick(next, 60 * 35)
    assert.ok(Math.hypot(guest.x - bo.x, guest.y - bo.y) > 10, 'still beside the pickup')
  }
})

test('a day saved before the garden fence moves only the trapped pickup, once', () => {
  const store = storage(10)
  const day = ready(store)
  const f = day.flight
  Object.assign(f.truck, { x: -3.9, y: 31.3, c: -1, s: 0, headlights: true })
  f.day.morning.balance = 89999
  day.save()
  const save = JSON.parse(store.getItem(saveKey))
  save.state.survey = 2
  store.setItem(saveKey, JSON.stringify(save))
  const restored = workingSession(store)
  const g = restored.flight
  assert.ok(restored.resumed)
  assert.equal(g.day.morning.balance, 89999)
  assert.deepEqual([g.time, g.x, g.y, g.pilot.x, g.pilot.y], [f.time, f.x, f.y, f.pilot.x, f.pilot.y])
  assert.deepEqual(g.day.jobs.map(j => j.id), f.day.jobs.map(j => j.id))
  assert.ok(g.truck.x < hospitalGarden.left - 2)
  assert.equal(g.truck.y, 31.3)
  assert.equal(g.truck.headlights, true)
  assert.equal(JSON.parse(store.getItem(saveKey)).state.truck.x, g.truck.x)
  for (const side of [-1, 1]) assert.ok(canExit(g, side))
  for (let y = g.truck.y; y < 49; y += .4)
    for (const dx of [-1, 0, 1]) assert.ok(free(g, g.truck.x + dx, y, 0))
  // Driving back through the opening later must not trigger another tow.
  Object.assign(g.truck, { x: hospitalGarden.gate, y: hospitalGarden.back + 4 })
  restored.save()
  const parked = workingSession(store).flight.truck
  assert.deepEqual([parked.x, parked.y], [hospitalGarden.gate, hospitalGarden.back + 4])
})

test('an occupied hospital moves once with its staff while a pickup parked beside it stays put', () => {
  const store = storage(10)
  ready(store).save()
  const save = JSON.parse(store.getItem(saveKey))
  const { pilot, truck, staff, pepper } = save.state
  save.state.survey = 4
  Object.assign(pilot, { mode: 'walking', x: 3.5, y: 22, z: .075 })
  Object.assign(truck, { x: -9.6, y: 31.3, c: 0, s: 1 })
  Object.assign(pepper, { x: 3.5, y: 21, trail: [{ x: 3.5, y: 21.5, z: 0 }] })
  for (const a of staff) if (a.id === 'anita' || a.id === 'sal') a.y -= 10
  store.setItem(saveKey, JSON.stringify(save))
  for (let i = 0; i < 2; i++) {
    const session = workingSession(store)
    const f = session.flight
    assert.ok(session.resumed)
    assert.equal(f.rooms.cut?.lot, riverside.surgery.lot)
    assert.deepEqual([f.pilot.x, f.pilot.y, f.truck.x, f.truck.y], [3.5, 32, -9.6, 31.3])
    assert.deepEqual([f.pepper.y, f.pepper.trail[0].y], [31, 31.5])
    for (const id of ['anita', 'sal']) assert.equal(f.staff.find(a => a.profile.id === id).trip.inside?.id, 'surgery')
    session.save()
  }
})

test('older parking clears both projecting eaves and the edge of the new ambulance bay', () => {
  const diagonal = Math.SQRT1_2
  for (const [x, y, c, s] of [[-8.5, 33, diagonal, diagonal], [15.5, 37, diagonal, diagonal], [15.5, 20, 1, 0]]) {
    const store = storage(10)
    ready(store).save()
    const save = JSON.parse(store.getItem(saveKey))
    save.state.survey = 4
    Object.assign(save.state.truck, { x, y, c, s })
    store.setItem(saveKey, JSON.stringify(save))
    const f = workingSession(store).flight
    assert.notEqual(f.truck.x, x)
    for (const car of f.parking.cars) assert.ok(!contact(f.truck, car), car.id)
    for (const side of [-1, 1]) assert.ok(canExit(f, side))
  }
})

function reverseClear(s) {
  const d = s.flight.truck, { x, y } = d
  tick(s) // Let go of the controls before taking up drive.
  tick(s, 180, { walk: { x: 0, y: 0, throttle: -1 } })
  assert.ok(Math.hypot(d.x - x, d.y - y) > 3)
}

test('striking the mechanic’s parked car beside the wall leaves room to reverse', () => {
  const s = ready(), f = s.flight, d = f.truck
  const c = Math.cos(2.43), sin = Math.sin(2.43)
  Object.assign(d, { x: 385.65 - 6 * c, y: 132.85 - 6 * sin, c, s: sin, blend: 1 })
  Object.assign(f.pilot, { mode: 'driving', focus: 1 })
  const car = f.parking.cars.find(a => a.id === 'mechanic')
  tick(s)
  for (let i = 0; i < 160; i++) {
    tick(s, 1, { walk: { x: 0, y: 0, throttle: 1 } })
    assert.ok(!overlap(d, car))
  }
  assert.ok(f.parking.moved.includes(car))
  reverseClear(s)
})

test('an embedded pickup recovers on reload or next morning and a clear parking spot stays put', () => {
  for (const overnight of [false, true]) {
    const store = storage()
    const s = ready(store), { truck, pilot } = s.flight
    const pose = { x: 385.65, y: 132.85, c: -.757, s: .6534 }
    Object.assign(truck, pose)
    if (overnight) s.sleep()
    else {
      Object.assign(pilot, { mode: 'driving', x: pose.x, y: pose.y })
      s.save()
    }
    const next = workingSession(store), f = next.flight, d = f.truck
    const dist = Math.hypot(d.x - pose.x, d.y - pose.y)
    assert.ok(dist > 0 && dist <= 1)
    assert.ok(!f.parking.cars.some(car => overlap(d, car)))
    assert.equal(f.day.morning.number, overnight ? 2 : 1)
    if (overnight) {
      tick(next, 150)
      Object.assign(f.pilot, { mode: 'driving', focus: 1 })
    } else assert.deepEqual([f.pilot.x, f.pilot.y, f.pilot.z], [d.x, d.y, d.z])
    next.save()
    const copy = workingSession(store)
    assert.deepEqual([copy.flight.truck.x, copy.flight.truck.y], [d.x, d.y])
    reverseClear(copy)
  }
})

test('the driver stays in the recovered cab and a clear morning parking spot stays put', () => {
  const store = storage(10)
  ready(store).save()
  const save = JSON.parse(store.getItem(saveKey))
  save.state.survey = 2
  save.morning.pickup = { x: -2, y: 15, z: .025, c: 1, s: 0, slope: 0, grade: 0 }
  Object.assign(save.state.truck, { x: 12.5, y: 39, c: -1, s: 0, speed: 3, slide: .7, spin: .5 })
  Object.assign(save.state.pilot, { mode: 'driving', x: 12.5, y: 39, yaw: Math.PI })
  store.setItem(saveKey, JSON.stringify(save))
  const restored = workingSession(store)
  const { truck, pilot } = restored.flight
  assert.equal(pilot.mode, 'driving')
  assert.deepEqual([pilot.x, pilot.y, pilot.yaw], [truck.x, truck.y, Math.PI / 2])
  assert.deepEqual([truck.speed, truck.slide, truck.spin], [0, 0, 0])
  assert.ok(truck.x > hospitalGarden.right + 2)
  tick(restored, 10)
  for (let i = 0; i < 600 && truck.y < 51; i++)
    tick(restored, 1, { walk: { x: 0, y: 0, throttle: .6 } })
  assert.ok(truck.y >= 51)
  const morning = restored.restart().truck
  assert.deepEqual([morning.x, morning.y], [-2, 15])
})

test('loading an older day frees a truck under the flight cases and redirects the case worker', () => {
  const store = storage()
  ready(store).save()
  const save = JSON.parse(store.getItem(saveKey))
  save.state.survey = 3
  const kit = save.state.staff.find(a => a.id === 'kit')
  Object.assign(kit, { x: -11.44, y: 12.54, yaw: 0, speed: 0 })
  Object.assign(save.state.truck, { x: cargo[0].x, y: cargo[0].y, c: 1, s: 0 })
  save.morning.pickup = { x: -9.6, y: 31.3, z: .025, c: 0, s: 1, slope: 0, grade: 0 }
  store.setItem(saveKey, JSON.stringify(save))
  const session = workingSession(store)
  assert.ok(session.resumed)
  const f = session.flight
  const worker = f.staff.find(a => a.profile.id === 'kit')
  assert.deepEqual([worker.x, worker.y, worker.yaw], [caseStop.x, caseStop.y, Math.PI])
  assert.ok(f.truck.y > cargo[1].y + cargo[1].d + 2.2)
  for (const side of [-1, 1]) assert.ok(canExit(f, side))
  for (let y = f.truck.y - 2.2; y < f.truck.y + 5; y += .2)
    for (const x of [-1, 0, 1]) assert.ok(free(f, f.truck.x + x, y, 0))
  const morning = session.restart().truck
  assert.deepEqual([morning.x, morning.y], [-9.6, 31.3])
})

test('a stranded save can be recovered at bedtime without a free litre or a second charge', () => {
  const store = storage()
  const s = ready(store)
  const f = s.flight
  Object.assign(f, { x: 990, y: -59, z: 5 })
  f.engine.fuel = 0
  assert.match(fuelHint(f, false, false), /recovery at bedtime/)
  assert.equal(recoveryStatus(f), 'available')
  const declined = s.sleep()
  assert.equal(declined.x, 990)
  assert.equal(declined.engine.fuel, 0)
  assert.equal(balance(declined.day), 34800)
  const resumed = ready(store)
  assert.equal(resumed.flight.x, 990)
  const tomorrow = resumed.sleep(true)
  assert.deepEqual(tomorrow.day.morning.aircraft, { ...firstMorning().aircraft, fuel: 0 })
  assert.equal(tomorrow.truck.x, f.truck.x)
  assert.equal(balance(tomorrow.day), 15600)
  const next = ready(store)
  assert.equal(next.flight.engine.fuel, 0)
  assert.equal(recoveryStatus(next.flight), undefined)
  assert.equal(balance(next.flight.day), 15600)
  fuel(next)
  assert.ok(next.flight.engine.fuel > 0)
  assert.equal(balance(next.flight.day), 15600)
  assert.ok(fuelBill(next.flight.day) > 0)
  const reset = next.restart()
  assert.equal(reset.engine.fuel, 0)
  assert.equal(reset.x, 0)
  assert.equal(balance(reset.day), 15600)
})

test('Bo needs a clear pad and only moves a parked aircraft outside hose reach on reserve', () => {
  const s = ready()
  const f = s.flight
  f.engine.fuel = 0
  assert.equal(recoveryStatus(f), undefined)
  f.x = 100
  f.engine.fuel = reserveLitres + 0.01
  assert.equal(recoveryStatus(f), undefined)
  f.engine.fuel = reserveLitres
  assert.equal(recoveryStatus(f), 'available')
  Object.assign(f.truck, { x: 2, y: -1 })
  assert.equal(recoveryStatus(f), 'blocked')
  const blocked = s.sleep(true)
  assert.equal(blocked.x, 100)
  assert.equal(balance(blocked.day), 34800)
  tick(s, 150)
  Object.assign(blocked.truck, { x: 19, y: 4 })
  blocked.engine.fuel = 8.375
  const recovered = s.sleep(true)
  assert.equal(recovered.x, 0)
  assert.equal(recovered.engine.fuel, 8.375)
  assert.equal(recovered.truck.x, 19)
})

test('only pumped litres are billed, including when resuming a partial fill', () => {
  const store = storage(),
    s = ready(store)
  fuel(s)
  const before = s.flight.engine.fuel
  s.save()
  const reloaded = workingSession(store),
    f = reloaded.flight
  assert.equal(f.engine.fuel, before)
  assert.equal(f.hose.place, 'connected')
  assert.equal(f.engine.refuelling, true)
  tick(reloaded, 12)
  hose(reloaded, 'disconnect')
  const amount = f.engine.fuel - 180
  assert.ok(amount > 0 && amount < 60)
  assert.equal(fuelBill(f.day), Math.round(amount * 180))
  assert.equal(balance(f.day), 42000)
  standAt(f, pump.x, pump.y)
  hose(reloaded, 'return')
  const morning = restAtHome(reloaded)
  assert.equal(morning.engine.fuel, f.engine.fuel)
  assert.equal(balance(morning.day), 42000 - 7200 - fuelBill(f.day))
  assert.equal(balance(workingSession(store).flight.day), balance(morning.day))
  assert.equal(morning.day.litres, 0)
})

test('a rotor strike rolls back even a completed and refuelled day before the wreck settles', () => {
  const store = storage(),
    s = ready(store),
    f = s.flight
  fuel(s)
  hose(s, 'disconnect')
  standAt(f, pump.x, pump.y)
  hose(s, 'return')
  deliver(s)
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f, { grounded: false, z: 42, rpm: 1, lever: 0.54 })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  tick(s, 60)
  assert.equal(f.day.dusk, null, 'flying over base must not end the day')
  assert.ok(f.day.earnings > 0 && fuelBill(f.day) > 0 && maintenance(f.day) > 1200)
  Object.assign(f, { x: -18, y: -58, z: 2.5, vy: -18, vz: 0 })
  tick(s)
  assert.equal(f.crash?.reason, 'Rotor strike')
  const resumed = workingSession(store)
  for (const wake of [resumed.flight, s.restart()]) {
    assert.deepEqual(wake.day.morning, firstMorning())
    assert.equal(wake.day.dream, true)
    assert.equal(wake.rooms.name, 'Kit’s Cabin')
    assert.equal(wake.truck.x, 10.6)
    assert.equal(wake.day.earnings + fuelBill(wake.day) + wake.day.engineTicks, 0)
    assert.equal(wake.engine.fuel, 180)
    assert.equal(wake.kit.delivered, false)
    assert.equal(wake.kit.x, -19.38)
    assert.equal(wake.day.jobs[0].paid, false)
    assert.equal(wake.day.selected, -1)
    assert.equal(wake.crash, null)
  }
})

test('negative balances carry forward without ending the game or resetting the tank', () => {
  const s = ready()
  for (let i = 0; i < 8; i++) {
    s.sleep()
    tick(s, 150)
  }
  const f = s.flight
  assert.equal(f.day.morning.number, 9)
  assert.equal(balance(f.day), 42000 - 8 * 7200)
  assert.equal(f.engine.fuel, 180)
  assert.equal(f.stopped, '')
})

test('an empty rear door resumes mid-slide and still closes with X after a reload', () => {
  const store = storage()
  const session = ready(store)
  const f = session.flight
  const mark = handleMark(f, -1)
  standAt(f, mark.x, mark.y, f.z, mark.yaw)
  tick(session, 1, { action: true })
  tick(session, 27)
  const opening = rearOpening(f, -1)
  assert.ok(opening > 0 && opening < 1)
  session.save()
  const next = workingSession(store)
  assert.equal(rearOpening(next.flight, -1), opening)
  tick(next, 60)
  assert.equal(rearOpening(next.flight, -1), 1)
  assert.equal(rearOpening(next.flight, 1), 0)
  assert.equal(passengerAction(next.flight).label, 'Close rear door')
  tick(next, 1, { action: true })
  tick(next, 60)
  assert.equal(rearOpening(next.flight, -1), 0)
  assert.equal(next.flight.rider, null)
})

test('switches are independent, manual, and keep their state through an autosave', () => {
  const store = storage(),
    s = ready(store),
    f = s.flight
  const rig = movingLights()
  const beams = (f) => rig.update(f, framing(f, 0, 1180, 740, false))
  assert.equal(f.searchlight, false)
  assert.equal(f.truck.headlights, false)
  Object.assign(f.pilot, { mode: 'driving', focus: 1, x: f.truck.x, y: f.truck.y, z: f.truck.z })
  assert.equal(beams(f), 0)
  tick(s, 1, { toggleLight: true })
  assert.equal(beams(f), 1)
  assert.equal(f.searchlight, false)
  assert.equal(workingSession(store).flight.truck.headlights, true)
  tick(s, 1, { toggleLight: true })
  assert.equal(beams(f), 0)
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  f.rpm = 1
  tick(s, 1, { toggleLight: true })
  assert.equal(beams(f), 1)
  assert.ok(rig.direction[2] < -0.7)
  tick(s, 1, { toggleLight: true })
  assert.equal(beams(f), 0)
})

test('new game replaces the morning and the active shift, including replay inputs and memories', () => {
  const store = storage(4)
  const session = ready(store)
  session.board('open')
  const old = session.flight
  old.engine.fuel = 40
  old.day.earnings = 24000
  old.memories = { bo: { greeting: 'Talked at the depot', day: 4 } }
  old.ball.place = 'hand'
  old.truck.x = 82
  old.pepper.awake = true
  session.save()
  const otherTab = workingSession(store)
  tick(session, 20, { walk: { x: 1, y: 0 } })
  assert.equal(session.newGame(), undefined)
  assert.equal(session.warning, '')
  otherTab.save()
  assert.match(otherTab.warning, /Another tab/)
  const fresh = workingSession(storage()).flight
  for (const f of [session.flight, workingSession(store).flight]) {
    assert.deepEqual(f.day.morning, firstMorning())
    assert.equal(f.day.earnings, 0)
    assert.equal(f.day.selected, -1)
    assert.equal(f.day.checkedIn, undefined)
    assert.equal(f.day.jobs[0].offer, 'board')
    assert.equal(f.memories, undefined)
    assert.equal(f.time, 0)
    assert.equal(f.rooms.name, 'Kit’s Cabin')
    assert.equal(f.pepper.awake, false)
    assert.equal(f.ball.place, 'ground')
    assert.equal(f.truck.x, fresh.truck.x)
    assert.equal(f.engine.fuel, 180)
  }
  tick(session, 150)
  session.board('open')
  session.save()
  const resumed = workingSession(store).flight
  assert.equal(resumed.day.morning.number, 1)
  assert.equal(resumed.time, session.flight.time)
  assert.equal(resumed.day.checkedIn, session.flight.day.checkedIn)
})

test('new game keeps the current shift when another tab saved or storage refuses the write', () => {
  const store = storage(3)
  const active = ready(store)
  const before = active.flight
  const stale = workingSession(store)
  active.save()
  assert.match(stale.newGame(), /Another tab/)
  const current = store.getItem(saveKey)
  const write = store.setItem
  store.setItem = () => { throw Error('denied') }
  assert.match(active.newGame(), /unavailable/)
  assert.equal(active.flight, before)
  assert.equal(store.getItem(saveKey), current)
  assert.equal(workingSession(store).flight.day.morning.number, 3)
  store.setItem = write
  assert.equal(active.newGame(), undefined)
  assert.equal(workingSession(store).flight.day.morning.number, 1)
  assert.match(stale.newGame(), /Another tab/)
})

test('a stale tab and disabled storage do not silently overwrite a later day', () => {
  const store = storage()
  const first = ready(store),
    second = workingSession(store)
  first.sleep()
  second.save()
  assert.match(second.warning, /Another tab/)
  assert.equal(workingSession(store).flight.day.morning.number, 2)
  const blocked = workingSession({
    getItem() {
      return null
    },
    setItem() {
      throw Error('denied')
    },
  })
  assert.match(blocked.warning, /unavailable/)
  assert.equal(blocked.flight.day.morning.number, 1)
})

test('a transient read or write failure retries on schedule and saves the latest progress', () => {
  for (const method of ['getItem', 'setItem']) {
    const store = storage()
    const s = ready(store)
    const before = store.getItem(saveKey)
    const normal = store[method]
    let attempts = 0
    store[method] = (...args) => {
      if (++attempts === 1) throw Error('temporary')
      return normal(...args)
    }
    tick(s, 240)
    assert.match(s.warning, /unavailable/)
    assert.equal(s.problem.kind, 'storage')
    assert.equal(attempts, 1)
    store[method] = normal
    assert.equal(store.getItem(saveKey), before)
    tick(s, 350)
    assert.equal(s.problem, undefined)
    assert.equal(s.warning, '')
    assert.ok(workingSession(store).flight.time >= 12)
  }
})

test('a failed New Game leaves an unreadable slot protected until an explicit replacement succeeds', () => {
  const store = storage()
  store.setItem(saveKey, 'broken')
  const s = workingSession(store)
  const write = store.setItem
  store.setItem = () => { throw Error('temporary') }
  assert.match(s.newGame(), /unavailable/)
  store.setItem = write
  tick(s, 720)
  assert.equal(s.problem.kind, 'invalid')
  assert.equal(store.getItem(saveKey), 'broken')
  assert.equal(s.newGame(), undefined)
  assert.equal(workingSession(store).resumed, true)
})

test('a failed initial read cannot silently replace the day when storage recovers', () => {
  const store = storage(4)
  const read = store.getItem
  store.getItem = () => { throw Error('temporarily blocked') }
  const s = workingSession(store)
  assert.match(s.warning, /unavailable/)
  store.getItem = read
  tick(s, 370)
  assert.equal(s.problem.kind, 'conflict')
  assert.equal(s.problem.day, 4)
  assert.equal(s.resolveConflict('load'), true)
  assert.equal(s.flight.day.morning.number, 4)
  assert.equal(s.warning, '')
})

test('a tab conflict freezes play, protects newer saves and allows an explicit takeover', () => {
  const store = storage()
  const a = ready(store)
  const b = workingSession(store)
  a.flight.day.earnings = 5500
  tick(b, 180)
  assert.equal(b.sleep().day.morning.number, 2)
  a.checkForChanges()
  assert.equal(a.problem.day, 2)
  const time = a.flight.time
  tick(a, 450)
  assert.equal(a.flight.time, time)
  assert.equal(a.board('open'), false)
  assert.equal(a.sleep().day.morning.number, 1)
  assert.equal(a.restart().time, time)
  tick(b, 210)
  b.save()
  const newer = store.getItem(saveKey)
  a.save()
  assert.equal(a.resolveConflict('keep'), false)
  assert.match(a.warning, /saved again/)
  assert.equal(store.getItem(saveKey), newer)
  const write = store.setItem
  store.setItem = () => { throw Error('cannot save yet') }
  assert.equal(a.resolveConflict('keep'), false)
  assert.equal(a.problem.kind, 'conflict')
  store.setItem = write
  a.save()
  assert.equal(store.getItem(saveKey), newer)
  assert.equal(a.resolveConflict('keep'), true)
  assert.equal(a.warning, '')
  tick(a, 390)
  const result = workingSession(store)
  assert.ok(result.flight.time > time + 5)
  assert.equal(result.flight.day.earnings, 5500)
  b.save()
  assert.equal(b.problem.kind, 'conflict')
})

test('loading the other tab checks the exact revision and preserves its live shift', () => {
  const store = storage()
  const a = ready(store)
  const b = workingSession(store)
  b.board('open')
  a.save()
  b.board(0)
  assert.equal(a.resolveConflict('load'), false)
  assert.match(a.warning, /saved again/)
  const expected = store.getItem(saveKey)
  assert.equal(a.resolveConflict('load'), true)
  assert.equal(store.getItem(saveKey), expected)
  assert.equal(a.flight.day.selected, 0)
  assert.equal(a.flight.day.checkedIn, b.flight.day.checkedIn)
  assert.equal(a.problem, undefined)
  tick(a, 420)
  assert.ok(workingSession(store).flight.time > b.flight.time + 5)
})

const fix = (name) => jobSites().find((p) => p.name === name)
function parkAt(f, site) {
  Object.assign(f, {
    x: site.x,
    y: site.y,
    z: site.z,
    yaw: -Math.PI / 2,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    lever: 0,
    rpm: 0,
    cushion: 0,
    roll: 0,
    pitch: 0,
  })
  Object.assign(f.engine, { stage: 'off', turbine: 0 })
}
function approachDoor(f) {
  const mark = handleMark(f, f.rider.side)
  standAt(f, mark.x, mark.y, f.z, mark.yaw)
  assert.match(passengerAction(f)?.label ?? '', /^Open door/)
}
function flyOver(session, site, n, speed = 0) {
  const f = session.flight
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f, {
    x: site.x,
    y: site.y,
    z: site.z + 48,
    yaw: -Math.PI / 2,
    rpm: 1,
    grounded: false,
    cushion: 0,
    lever: 0.58,
    vx: speed,
    vy: 0,
    vz: 0,
  })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  tick(session, n)
  assert.equal(f.crash, null)
}

// A booking reserves the same individual who was in the shop or at
// work earlier. Let them reach the landing before testing the doors.
function waitForGuest(f, a, task) {
  const pad = fix(task.from)
  for (let frame = 0; frame < 60 * 400 && (a.trip.next < a.trip.path.length || a.speed); frame++) {
    const { x, y, z } = a
    const onRock = a.trip.climbing !== undefined && typeof a.trip.path[a.trip.next - 1].climb === 'number'
    f.time += dt
    updateStaff(f, dt)
    // Pulling over the summit lip is faster than a walking stride.
    if (onRock) assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z) < .1, 'skipped part of the climb')
    else assert.ok(Math.hypot(a.x - x, a.y - y) < 2 * dt, a.profile.id + ' skipped part of the walk')
  }
  assert.equal(a.trip.next, a.trip.path.length, a.profile.id + ' did not reach ' + task.from)
  assert.ok(Math.hypot(a.x - pad.x - 7.5 * task.side, a.y - pad.y) < 0.02)
}

test('Jo and June can take the trail down while Doug flies back in the same helicopter', () => {
  const s = practiceSession('breakfast')
  const f = s.flight
  const tour = f.day.jobs[f.day.selected]
  const pickup = f.day.jobs.findIndex(job => job.id === 'return')
  assert.equal(tour.id, 'two-rolls')
  assert.ok(s.board(pickup))
  assert.ok(s.board(f.day.jobs.indexOf(tour)))
  const person = id => f.staff.find(a => a.profile.id === id)
  function board(id, count) {
    const guest = person(id)
    standAt(f, guest.x, guest.y + 1.17, guest.z, -Math.PI / 2)
    tick(s, 1, { interact: true })
    // Keep the pilot out of Doug’s way as he rounds the nose to use
    // the door the visitors left open.
    for (let i = 0; i < 900 && f.rider?.mode === 'coming'; i++) tick(s)
    const mark = handleMark(f, f.rider.side)
    standAt(f, mark.x, mark.y, f.z, mark.yaw)
    if (!rearOpening(f, f.rider.side)) tick(s, 1, { interact: true })
    tick(s, 320 * count)
    assert.equal(f.riders.length, count)
    assert.ok(f.riders.every(r => r.mode === 'riding'))
    tick(s, 1, { action: true })
    tick(s, 90)
  }
  board('jo', 2)
  flyOver(s, fix('Box Canyon'), 110)
  assert.equal(tour.visits, 1)
  const crown = fix('Granite crown')
  parkAt(f, { ...crown, x: 992, y: -109 })
  tick(s, 1)
  approachDoor(f)
  tick(s, 1, { interact: true })
  tick(s, 780)
  assert.ok(tour.paid)
  assert.equal(f.day.jobs[f.day.selected].id, 'return')
  const guests = [person('jo'), person('june')]
  assert.ok(guests.every(a => a.z > 137))
  board('doug', 1)
  assert.equal(f.rider.person.profile.id, 'doug')
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  f.rpm = 1
  tick(s, 180, { collectiveTarget: 1 })
  assert.ok(!f.grounded && f.z > crown.z + 2 && !f.impact)
  assert.equal(jobSites()[jobSite(f)], fix('Canyon camp'))
  parkAt(f, fix('Canyon camp'))
  approachDoor(f)
  tick(s, 1, { interact: true })
  tick(s, 480)
  assert.ok(f.day.jobs[pickup].paid)
  assert.equal(f.day.earnings, order(tour).fare + order(f.day.jobs[pickup]).fare)
  for (let i = 0; i < 60 * 90; i++) {
    f.time += dt
    updateStaff(f, dt)
  }
  assert.ok(guests.every(a => a.x < 960 && a.z < 130 && !a.trip.climbing), 'walk down the west switchbacks')
})

const passengerBookings = story.days.flatMap((d, i) =>
  dayMissions(d).flatMap((id, slot) => passenger(story.missions[id]) ? [[i + 1, slot]] : []),
)
for (const [day, slot] of passengerBookings) {
  test(
    'day ' + day + ' booking ' + (slot + 1) + ' waits for both doors, travels once and earns the fare',
    () => {
      const store = storage(day)
      let s = ready(store),
        f = s.flight
      // Exercise every passenger's own pickup, both doors and payment in
      // isolation. The calendar tests run the actual prerequisite chains.
      const assignment = f.day.jobs[slot]
      if (assignment.call) assignment.call = { id: assignment.id, when: 'check-in' }
      s.board('open')
      assert.ok(s.board(slot))
      const task = order(f.day.jobs[slot])
      const pickup = fix(task.from),
        drop = fix(task.to)
      const guest = () => f.staff.filter((a) => a.profile.id === task.client)
      const count = f.staff.length
      const a = guest()[0]
      if (task.client === 'doug') assert.match(introduction(f.day.jobs[slot]), /Climber.*Otter.*Canyon Camp/)
      if (task.client === 'sylvie') assert.match(introduction(f.day.jobs[slot]), /Hotel.*11/)
      assert.equal(jobSites()[jobSite(f)], pickup)
      waitForGuest(f, a, task)
      parkAt(f, pickup)
      standAt(f, a.x, a.y + 1.17, a.z, -Math.PI / 2)
      assert.equal(passengerAction(f)?.person, a)
      tick(s, 1, { interact: true })
      assert.equal(f.rider?.mode, 'coming', f.pilot.feedback)
      tick(s, 600)
      assert.equal(f.rider?.mode, 'waiting', f.pilot.feedback)
      assert.equal(rearOpening(f, f.rider.side), 0)
      assert.equal(guest().length, 1)
      assert.equal(waypoint(f).label, 'Door')
      assert.equal(jobGoal(f, pickup).subject, slider(f, f.rider.side))
      s.save()
      s = workingSession(store)
      f = s.flight
      assert.equal(f.rider.person, guest()[0])
      assert.equal(f.rider.mode, 'waiting')
      approachDoor(f)
      tick(s, 1, { interact: true })
      tick(s, 77)
      assert.equal(f.rider.mode, 'boarding', f.pilot.feedback)
      assert.ok(rearOpening(f, f.rider.side) > 0.4)
      s.save()
      s = workingSession(store)
      f = s.flight
      assert.equal(f.rider.person.profile.id, task.client)
      assert.equal(guest().length, 0)
      tick(s, 184)
      assert.equal(f.riders.length, task.party.length)
      if (task.party.length > 1) {
        assert.ok(f.rider.slide)
        s.save()
        s = workingSession(store)
        f = s.flight
        assert.ok(f.rider.slide)
        assert.equal(f.riders[1].person, f.staff.find(a => a.profile.id === task.party[1]))
        tick(s, (task.party.length - 1) * 320)
        assert.ok(f.riders.every(r => r.mode === 'riding' && r.side === f.rider.side))
        assert.deepEqual(f.riders.map(r => r.person.profile.id), task.party)
        assert.equal(new Set(f.riders.map(r => r.seat)).size, task.party.length)
      }
      assert.equal(f.rider.mode, 'riding')
      assert.equal(rearOpening(f, f.rider.side), 1)
      tick(s, 1, { action: true })
      tick(s, 90)
      assert.equal(rearOpening(f, f.rider.side), 0)
      assert.equal(f.rider.mode, 'riding')
      assert.equal(f.staff.length, count - task.party.length)
      assert.equal(f.day.earnings, 0)
      if (task.sights) {
        if (task.sights.length > 1) flyOver(s, fix(task.sights[1]), 125)
        assert.equal(f.day.jobs[slot].visits, 0)
        flyOver(s, fix(task.sights[0]), 10, 33)
        assert.match(jobHint(f, f.day.jobs[slot]), /Slow down/)
        for (const name of task.sights) {
          assert.equal(jobSites()[jobSite(f)], fix(name))
          flyOver(s, fix(name), 40)
          const dwell = f.day.jobs[slot].dwell
          assert.ok(dwell > 0 && dwell < 1)
          s.save()
          s = workingSession(store)
          f = s.flight
          assert.equal(f.day.jobs[slot].dwell, dwell)
          tick(s, 70)
        }
        assert.equal(f.day.jobs[slot].visits, task.sights.length)
      } else flyOver(s, drop, 18)
      assert.equal(jobSites()[jobSite(f)], drop)
      parkAt(f, drop)
      approachDoor(f)
      tick(s, 60)
      assert.equal(f.day.earnings, 0)
      assert.equal(f.rider.mode, 'riding')
      assert.equal(jobGoal(f, drop).subject, slider(f, f.rider.side))
      tick(s, 1, { interact: true })
      tick(s, 99)
      assert.equal(f.riders.filter(r => r.mode === 'leaving').length, 1)
      assert.equal(f.day.earnings, 0)
      tick(s, 250)
      if (task.party.length > 1) assert.equal(f.day.earnings, 0)
      tick(s, 114 + 310 * (task.party.length - 1))
      assert.equal(f.rider?.mode, undefined)
      assert.equal(f.staff.length, count)
      assert.equal(guest().length, 1)
      assert.equal(guest()[0].trip?.action, task.arrival)
      assert.equal(f.day.earnings, task.fare)
      assert.equal(f.day.finished === null, f.day.jobs.length > 1)
      if (f.day.jobs.length > 1) assert.equal(f.day.selected, -1)
      s = workingSession(store)
      f = s.flight
      tick(s, 260)
      assert.equal(f.day.earnings, task.fare)
      assert.equal(guest().length, 1)
    },
  )
}

for (const [day, kind, building] of [
  [1, 'relay', 'Riverside Dispatch'],
  [4, 'filters', 'Freight depot'],
  [6, 'shears', 'Pike Hardware'],
]) {
  test('the ' + kind + ' parcel starts inside ' + building + ' and can go in either vehicle', () => {
    const store = storage(day)
    let s = ready(store),
      f = s.flight,
      b = f.kit
    const job = f.day.jobs.find((j) => order(j).kind === 'freight')
    s.board('open')
    assert.ok(s.board(f.day.jobs.indexOf(job)))
    assert.equal(jobSites()[jobSite(f)].name, order(job).from)
    assert.equal(b.freight, kind)
    assert.ok(b.shelf > 0.47)
    standAt(f, b.x - 0.82 * Math.cos(b.yaw), b.y - 0.82 * Math.sin(b.yaw), b.z, b.yaw)
    tick(s, 41)
    assert.equal(f.rooms.name, { relay: 'Dispatch', filters: 'Freight depot', shears: 'Shop floor' }[kind])
    handle(s, 'pick')
    assert.equal(b.place, 'hands')
    assert.equal(b.shelf, 0)
    standAt(f, 1.72, 1.32)
    handle(s, 'load')
    assert.equal(jobSites()[jobSite(f)].name, order(job).to)
    standAt(f, 1.72, 1.36)
    handle(s, 'unload')
    standAt(f, 7.7, 8.6)
    handle(s, 'pack')
    handle(s, 'take')
    const porch = order(job).porch
    standAt(f, porch.x, porch.y + porch.d / 2 + 1.83, porch.lot.z, -Math.PI / 2)
    handle(s, 'put')
    if (kind === 'filters') {
      assert.equal(b.delivered, false)
      assert.equal(f.day.earnings, 0, 'the porch is not the kitchen')
      s.save()
      s = workingSession(store)
      f = s.flight
      b = f.kit
      assert.equal(b.shelf, 0)
      assert.equal(b.delivered, false)
      assert.equal(b.freight, kind)
      handle(s, 'pick')
      standAt(f, 4.28, -495.66, 0.075, Math.PI / 2)
      assert.equal(f.rooms.name, 'Kitchen')
      handle(s, 'put')
      assert.equal(b.shelf, 0.93)
    }
    assert.equal(b.delivered, true)
    assert.equal(f.day.earnings, order(job).fare)
  })
}

test('a client takes the pickup, waits at the helicopter, then flies in the same booking', () => {
  const store = storage(2)
  let s = ready(store), f = s.flight
  s.board('open')
  assert.ok(s.board(0))
  const guest = f.staff.find(a => a.profile.id === 'doug')
  waitForGuest(f, guest, order(f.day.jobs[0]))
  const count = f.staff.length
  Object.assign(f.truck, { x: 362, y: 88, c: 1, s: 0 })
  standAt(f, guest.x, guest.y + 1.85)
  assert.match(passengerAction(f).label, /SUV/)
  tick(s, 1, { interact: true })
  assert.equal(f.rider?.mode, 'coming', f.pilot.feedback)
  standAt(f, 361.4, 86.45)
  tick(s, 840)
  assert.equal(f.rider.mode, 'riding', f.pilot.feedback)
  assert.equal(f.staff.length, count - 1)
  assert.equal(f.rider.person, guest)
  assert.equal(f.rider.truck, true)
  tick(s, 1, { interact: true })
  tick(s, 270)
  assert.equal(f.pilot.mode, 'driving', f.pilot.feedback)
  tick(s, 65, { walk: { x: 0, y: 0, throttle: 0.7 } })
  assert.ok(f.truck.speed > 0.5)
  tick(s, 120, { walk: { x: 0, y: 0, drop: true } })
  assert.equal(f.day.earnings, 0)
  assert.equal(f.day.engineTicks, 0)
  s.save()
  s = workingSession(store)
  f = s.flight
  assert.equal(f.rider.person.profile.id, 'doug')
  assert.equal(f.staff.length, count - 1)
  assert.equal(waypoint(f).label, 'Heli')
  assert.equal(jobGoal(f, jobSites()[jobSite(f)]).vehicles, 'helicopter')
  Object.assign(f.truck, { x: 10.6, y: 8.6, c: 1, s: 0 })
  tick(s, 1, { vehicle: true })
  tick(s, 230)
  assert.equal(f.rider.mode, 'leaving', f.pilot.feedback)
  s.save()
  s = workingSession(store)
  f = s.flight
  tick(s, 1600)
  const rider = f.rider
  assert.equal(rider?.mode, 'waiting', f.pilot.feedback)
  assert.equal(rider.truck, false)
  assert.equal(rider.person.profile.id, 'doug')
  assert.equal(f.staff.filter(a => a.profile.id === 'doug').length, 1)
  standAt(f, rider.side * 2.8, 1.9)
  assert.match(passengerAction(f)?.label, /Open door/)
  tick(s, 1, { interact: true })
  tick(s, 470)
  assert.equal(rider.mode, 'riding', f.pilot.feedback)
  flyOver(s, fix('Box Canyon'), 20)
  parkAt(f, fix('Box Canyon'))
  standAt(f, f.x + rider.side * 2.7, f.y + 2.05, f.z)
  tick(s, 1, { interact: true })
  tick(s, 525)
  assert.equal(f.rider, null)
  assert.equal(f.day.earnings, order(f.day.jobs[0]).fare)
  assert.equal(f.staff.filter(a => a.profile.id === 'doug').length, 1)
})

test('agreeing to take Robin triggers a real collection at Pike’s and a handoff at the fire tower', () => {
  const store = storage(9)
  let s = ready(store)
  s.board('open')
  assert.equal(s.flight.day.jobs[2].offer, 'standby')
  assert.equal(s.flight.kit.freight, null)
  assert.ok(s.board(1))
  assert.equal(s.flight.day.selected, 1)
  assert.equal(s.flight.day.jobs[2].offer, 'radio')
  assert.equal(s.flight.day.transmission, 'field-glasses')
  s = workingSession(store)
  assert.equal(s.flight.kit.freight, null)
  assert.ok(s.board(2))
  const f = s.flight, job = f.day.jobs[2], b = f.kit
  assert.equal(b.freight, 'relay')
  assert.equal(jobSites()[jobSite(f)].name, 'Town green')
  assert.match(jobHint(f, job), /yellow case.*Pike Hardware/)
  standAt(f, b.x + .82, b.y, b.z, b.yaw)
  tick(s, 40)
  assert.equal(f.rooms.name, 'Shop floor')
  handle(s, 'pick')
  standAt(f, 2.9, .3)
  handle(s, 'load')
  const site = fix('Fire lookout')
  assert.equal(jobSites()[jobSite(f)], site)
  flyOver(s, site, 30)
  parkAt(f, site)
  standAt(f, f.x + 2.8, f.y + .8, f.z)
  handle(s, 'unload')
  const mark = waypoint(f)
  assert.equal(mark.label, 'Ladder')
  assert.match(jobHint(f, job), /lookout ladder/)
  standAt(f, mark.x, mark.y + .5, mark.z, -Math.PI / 2)
  handle(s, 'put')
  assert.ok(job.paid)
  assert.equal(f.day.earnings, order(job).fare)
  assert.equal(f.day.selected, 1, 'Robin is still waiting')
  assert.equal(f.memories.fran.helped['field-glasses'], 9)
  const rejoin = workingSession(store)
  assert.equal(rejoin.flight.kit.delivered, true)
  assert.equal(rejoin.flight.day.earnings, f.day.earnings)
})

test('the canyon kit can go from Pike Hardware to the pickup, helicopter and south wall', () => {
  const s = ready(storage(7)), f = s.flight
  s.board('open')
  assert.ok(s.board(1))
  const job = f.day.jobs[1], b = f.kit
  assert.equal(job.id, 'bolts')
  standAt(f, b.x + .82, b.y, b.z, b.yaw)
  tick(s, 40)
  handle(s, 'pick')
  Object.assign(f.truck, { x: 339, y: 110, c: 1, s: 0 })
  standAt(f, 336.1, 110)
  handle(s, 'pack')
  assert.match(jobHint(f, job), /Drive back/)
  Object.assign(f.truck, { x: 10.6, y: 8.6 })
  standAt(f, 7.7, 8.6)
  handle(s, 'take')
  standAt(f, 2.9, .3)
  handle(s, 'load')
  flyOver(s, fix('Box Canyon'), 30)
  parkAt(f, fix('Box Canyon'))
  standAt(f, f.x + 2.8, f.y + .8, f.z)
  handle(s, 'unload')
  assert.equal(waypoint(f).label, 'Wall')
  standAt(f, 1064, 79.53, 5.97, Math.PI / 2)
  handle(s, 'put')
  assert.equal(f.day.earnings, order(job).fare)
  assert.equal(f.day.record.total, 0)
})

function approach(s, x, y, z, stage = 'running') {
  const f = s.flight
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  Object.assign(f, { x, y, z, vz: -.4, rpm: 1, lever: .54, grounded: false, cushion: 0 })
  Object.assign(f.engine, { stage, turbine: 1 })
}

test('Lou steps around the tent during an approach, even across a mid-stride reload', () => {
  const store = storage()
  let s = ready(store)
  const lou = () => s.flight.staff.find(a => a.profile.id === 'lou')
  const { x, y, trip } = lou()
  approach(s, x, y + .95, 2)
  s.flight.yaw = 0
  for (let i = 0; i < 420 && !s.flight.grounded; i++) {
    const before = { x: lou().x, y: lou().y }
    tick(s, 1, { collectiveTarget: .47 })
    if (i === 55) {
      assert.ok(lou().speed > 0)
      s.save()
      s = workingSession(store)
      assert.ok(s.resumed && lou().trip.aside)
    }
    assert.ok(Math.hypot(lou().x - before.x, lou().y - before.y) <= 2.46 * dt)
    if (s.flight.z < 1.95) assert.ok(Math.abs(lou().y - s.flight.y) > 1.5)
  }
  assert.ok(s.flight.grounded && !s.flight.crash && !s.flight.day.repairs)
  assert.ok(lou().y > s.flight.y + 2.2)
  tick(s, 90)
  assert.equal(lou().trip.action, trip.action)
  assert.equal(lou().trip.aside, undefined)
  assert.equal(lou().speed, 0)
})

test('a head injury keeps the patient still and the pilot can steer away to land', () => {
  const s = ready(), f = s.flight
  const a = f.staff.find(a => a.profile.id === 'lou')
  waitHere(a, { x: 0, y: 0, z: 0 }, 0, 'Waiting for help')
  a.injury = { kind: 'head' }
  approach(s, 0, 0, 5)
  f.yaw = 0
  tick(s, 360, { collectiveTarget: .43 })
  assert.deepEqual([a.x, a.y], [0, 0])
  assert.ok(!f.grounded && f.z > 2 && !f.crash && !f.day.repairs)
  assert.match(f.pilot.feedback, /Person below/)
  tick(s, 120, { right: 1, collectiveTarget: .475 })
  tick(s, 280, { collectiveTarget: .38 })
  assert.ok(f.grounded && f.y > 3 && !f.crash)
  assert.equal(f.pilot.feedback, '')
})

test('only a settled landing off Town green incurs a fine, including after a reload', () => {
  const store = storage()
  let s = ready(store)
  approach(s, 363, 94, .005)
  tick(s)
  assert.equal(s.flight.grounded, true)
  assert.equal(balance(s.flight.day), 42000)
  approach(s, 360, 105, .005)
  tick(s)
  assert.equal(s.flight.grounded, true)
  assert.equal(s.flight.day.record.counts.town, 1)
  assert.equal(balance(s.flight.day), 42000)
  assert.equal(s.flight.day.record.total, 8500)
  s = workingSession(store)
  assert.equal(s.resumed, true)
  tick(s, 420, { collectiveTarget: 0 })
  assert.equal(balance(s.flight.day), 42000)
  assert.equal(s.flight.day.record.total, 8500)
  assert.equal(s.restart().day.record.total, 0)
})

test('wobbling on the skids is one arrival across a reload, and a later flight can be fined again', () => {
  for (const [x, y, kind, cost] of [[360, 105, 'town', 8500], [31, 70, 'road', 6500]]) {
    const store = storage()
    let s = ready(store)
    approach(s, x, y, .005)
    s.flight.yaw = -Math.PI / 2
    let touches = 0
    for (let i = 0; i < 600; i++) {
      const grounded = s.flight.grounded
      tick(s, 1, { collectiveTarget: .48 + .03 * Math.sin(Math.PI * i / 60) })
      if (!grounded && s.flight.grounded) touches++
      if (i === 155) {
        assert.ok(!s.flight.grounded)
        s.save()
        s = workingSession(store)
        assert.ok(s.resumed)
      }
    }
    assert.ok(touches >= 4)
    if (kind === 'road') {
      assert.equal(s.flight.day.record.total, 0)
      tick(s, 400, { collectiveTarget: 0 })
    }
    assert.equal(s.flight.day.record.counts[kind], 1)
    assert.equal(s.flight.day.record.total, cost)
    tick(s, 140, { collectiveTarget: .85 })
    assert.ok(s.flight.z > 2)
    approach(s, x, y, .005)
    tick(s, kind === 'road' ? 310 : 1, { collectiveTarget: 0 })
    assert.equal(s.flight.day.record.counts[kind], 2)
    assert.equal(s.flight.day.record.total, 2 * cost)
  }
})

test('low approaches stay free and only five seconds on vehicle paving incurs the road fine', () => {
  const f = ready().flight
  const loading = { x: loadingPad.right - .5, y: loadingPad.top + .5 }
  const locations = [
    [bridge, 6500], [{ x: 10, y: 9 }, 6500], [loading, 6500], [truckStand, 6500],
    [{ x: 0, y: 0 }, 0], [freightPad, 0],
  ]
  for (const [site, cost] of locations) {
    const before = f.day.record.total
    Object.assign(f, { x: site.x, y: site.y, z: 8, grounded: false })
    for (let i = 0; i < 100; i++) {
      f.time += dt
      checkFlying(f, false)
    }
    assert.equal(f.day.record.total, before)
    f.grounded = true
    checkFlying(f, false)
    f.time += 4.99
    checkFlying(f, true)
    assert.equal(f.day.record.total, before)
    f.time += .01
    checkFlying(f, true)
    assert.equal(f.day.record.total - before, cost)
  }
})

test('lifting off resets the road countdown and a reload preserves a stop in progress', () => {
  const store = storage()
  let s = ready(store)
  approach(s, 31, 70, .005)
  tick(s, 230, { collectiveTarget: 0 })
  assert.match(s.flight.day.record.advisory, /until fine/)
  tick(s, 150, { collectiveTarget: .9 })
  assert.equal(s.flight.day.record.total, 0)
  assert.equal(s.flight.day.record.roadSince, undefined)
  approach(s, 31, 70, .005)
  tick(s, 180, { collectiveTarget: 0 })
  s.save()
  s = workingSession(store)
  assert.ok(s.resumed)
  tick(s, 110, { collectiveTarget: 0 })
  assert.equal(s.flight.day.record.total, 0)
  tick(s, 20, { collectiveTarget: 0 })
  assert.equal(s.flight.day.record.total, 6500)
  tick(s, 420, { collectiveTarget: 0 })
  assert.equal(s.flight.day.record.total, 6500)
})

test('the highway is clear for emergencies and a rescue booking alone gives no exemption', () => {
  for (const kind of ['routine', 'flameout', 'patient']) {
    const s = ready(storage(5))
    s.board('open')
    assert.ok(s.board(0))
    const f = s.flight
    if (kind === 'patient') {
      const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'lou'), 1)
      f.rider = { person, side: 1, mode: 'riding', path: [], clock: 0, wait: 0, ground: 0 }
    }
    approach(s, 31, 70, .005, kind === 'flameout' ? kind : 'running')
    tick(s)
    assert.equal(f.grounded, true)
    assert.equal(f.day.record.total, 0)
    if (kind !== 'routine') assert.match(f.day.notice, /waived/)
    tick(s, 330, { collectiveTarget: 0 })
    assert.equal(f.day.record.total, kind === 'routine' ? 6500 : 0)
  }
})

test('low passes over town and the raised lake cottages keep the balance and clean day bonus, even at night', () => {
  const store = storage()
  let s = ready(store)
  approach(s, 403, 100, 18)
  tick(s, 35)
  assert.doesNotMatch(s.flight.day.record.advisory, /above homes/)
  assert.equal(s.flight.day.record.total, 0)
  s.save()
  s = workingSession(store)
  assert.ok(s.resumed)
  tick(s, 240)
  assert.equal(balance(s.flight.day), 42000)
  approach(s, -1136, -282, 56)
  tick(s, 260)
  const day = s.flight.day
  day.finished = day.dusk = s.flight.time - 27
  tick(s, 60)
  assert.equal(phaseOfDay(day, s.flight.time), 'Night')
  assert.equal(day.record.advisory, '')
  assert.doesNotMatch(day.notice, /complaint|Fine/)
  assert.equal(day.record.total, 0)
  assert.equal(balance(day), 42000)
  assert.equal(bonus(day), 1500)
  assert.equal(s.flight.crash, null)
})

test('resuming old low passes removes only the noise charges, even across another save', () => {
  for (const landing of [false, true]) {
    const store = storage()
    const s = ready(store)
    s.save()
    const saved = JSON.parse(store.getItem(saveKey))
    const day = saved.state.day
    const cost = landing ? 2 * 8500 + 6500 : 0
    Object.assign(day.record, {
      counts: { town: landing ? 2 : 0, road: landing ? 1 : 0, noise: 2, night: 1 },
      total: cost + 14000, lowTicks: 24, lastComplaint: 1, homeTicks: { ken: 15 },
      landingContact: 2, advisory: 'Night · Keep 40 m above homes',
    })
    day.notice = landing ? 'Road blocked · Fine −$65' : 'Night complaint · Fine −$70'
    day.until = 6
    store.setItem(saveKey, JSON.stringify(saved))
    for (let i = 0; i < 2; i++) {
      const restored = workingSession(store)
      assert.ok(restored.resumed && !restored.warning)
      const current = restored.flight.day
      assert.equal(balance(current), 42000)
      assert.equal(current.record.total, cost)
      assert.deepEqual(current.record.counts, { town: landing ? 2 : 0, road: landing ? 1 : 0 })
      assert.equal(current.record.advisory, '')
      assert.equal(current.notice, landing ? day.notice : '')
      assert.equal(current.record.landingContact, 2)
      assert.equal(current.record.homeTicks.ken, 15)
      restored.save()
    }
  }
})

test('previous saves open with a clean flight record and keep the day in progress', () => {
  const store = storage()
  const s = ready(store)
  s.save()
  const data = JSON.parse(store.getItem(saveKey))
  delete data.state.day.record
  store.setItem(saveKey, JSON.stringify(data))
  const resumed = workingSession(store)
  assert.ok(resumed.resumed)
  assert.equal(balance(resumed.flight.day), 42000)
})

test('a fixed rope resumes on its original anchor with no growing input history', () => {
  const store = storage()
  const s = ready(store)
  const f = s.flight
  Object.assign(f.pilot, { x: -15, y: -62.65, z: 0, yaw: -Math.PI / 2 })
  f.rooms.update(f, dt)
  stand(f.pilot)
  tick(s, 1, { interact: true })
  tick(s, 65, { walk: { x: 0, y: 0, climb: 1 } })
  for (let i = 0; i < 600; i++)
    tick(s, 1, { walk: { x: 0, y: 0, across: .29 * Math.sin(i / 17) } })
  assert.equal(f.pilot.travel.mode, 'rope')
  s.save()
  const data = JSON.parse(store.getItem(saveKey))
  assert.deepEqual(data.tail, [])
  const back = workingSession(store)
  assert.equal(back.warning, '')
  const p = back.flight.pilot
  assert.equal(p.z, f.pilot.z)
  assert.equal(p.travel.line, f.pilot.travel.line)
  assert.ok(p.travel.cords.some(c => c.line === p.travel.line && c.at instanceof Float64Array))
  tick(back, 320, { walk: { x: 0, y: 0, climb: 1 } })
  assert.equal(p.travel.mode, 'ground')
  assert.equal(p.z, 6)
})
