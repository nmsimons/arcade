import assert from 'node:assert/strict'
import test from 'node:test'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { bagPose } from '../src/games/chopperValley/medicalBag.ts'
import { hydroLocker } from '../src/games/chopperValley/motorPool.ts'
import { roadFrame } from '../src/games/chopperValley/roadFrame.ts'
import { watchingKen } from '../src/games/chopperValley/firstWeek.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { behind, footCamera, framing, orbitPilot } from '../src/games/chopperValley/view.ts'
import { checkFlight, isNight, phaseOfDay, settle } from '../src/games/chopperValley/daybook.ts'
import { checkJobs, jobGoal, jobHint, jobSites, order, waitHere, waypoint } from '../src/games/chopperValley/jobs.ts'
import { deliverySurface, filterBench } from '../src/games/chopperValley/consignments.ts'
import { bagAction, startTransfer } from '../src/games/chopperValley/supplies.ts'
import { leaveErrand } from '../src/games/chopperValley/passenger.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { release, updateParking } from '../src/games/chopperValley/parking.ts'
import { escortInside, treatmentCot } from '../src/games/chopperValley/admission.ts'
import { beginScene, exchange, stepExchanges, validExchanges } from '../src/games/chopperValley/exchanges.ts'
import { dialogueCaption } from '../src/games/chopperValley/speech.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'

const site = name => jobSites().find(p => p.name === name)
function shift(number) {
  const morning = summerMorning(7)
  morning.number = number
  morning.season.plan = summerPlan(morning.season, number)
  const store = {
    value: JSON.stringify({ morning }),
    getItem() { return this.value },
    setItem(_, data) { this.value = data },
  }
  let s = summerSession(store), f = s.flight
  f.time = 9
  s.board('open')
  const job = key => f.day.jobs.find(j => j.id === key)
  const person = id => f.staff.find(a => a.profile.id === id)
  function accept(key) {
    const j = job(key)
    assert.ok(s.board(f.day.jobs.indexOf(j)), key)
    return j
  }
  function pay(key) {
    const j = accept(key)
    settle(f.day, j, order(j).fare, f.time, j.id)
    assert.ok(j.paid)
  }
  function ride(key, truck = false) {
    const j = accept(key)
    for (const [i, id] of order(j).party.entries()) {
      const a = person(id)
      assert.ok(a, id)
      f.staff.splice(f.staff.indexOf(a), 1)
      leaveErrand(f, a)
      f.riders.push({ person: a, mode: 'riding', path: [], side: -1, seat: i ? -1 : 1, clock: 0, ground: 0, wait: 0, truck })
    }
    Object.assign(f.pilot, { mode: truck ? 'driving' : 'seated', x: f.x, y: f.y, z: f.z, focus: 0 })
    f.rooms.resume(f, 0)
    return j
  }
  // Place the two boots on the ground, then run the actual handoff and
  // appointments. Neither a booking nor a flyover is sufficient.
  function land(key) {
    const j = accept(key)
    const task = order(j), stop = site(task.to)
    Object.assign(j, { aboard: true, transport: 'helicopter', visits: task.sights?.length ?? 0 })
    for (const [i, id] of task.party.entries())
      waitHere(person(id), { x: stop.x + 2, y: stop.y - 2*i, z: stop.z }, 0, 'Stepping clear')
    if (j.rescue && task.injury) {
      const a = person(task.client)
      Object.assign(a, treatmentCot)
      j.rescue.admission = { ...treatmentCot, carried: true }
      escortInside(a, j.rescue.admission)
      j.rescue.stage = 'treated'
    }
    checkJobs(f)
    assert.ok(j.paid, key)
  }
  function walkTo(who) {
    const { x, y, z } = person(who)
    Object.assign(f.pilot, { x: x + .9, y, z, mode: 'walking' })
    f.rooms.resume(f, 0)
  }
  function wait(seconds, staff = false) {
    for (let n = 0; n < Math.round(seconds / dt); n++) {
      f.time += dt
      if (staff) {
        if (f.parking.mask) updateParking(f, dt)
        updateStaff(f, dt)
      }
      stepExchanges(f, neutral())
    }
  }
  function reload() {
    s.save()
    s = summerSession(store)
    assert.equal(s.warning, '')
    assert.ok(s.resumed)
    f = s.flight
  }
  return { get f() { return f }, get s() { return s }, wait, pay, land, walkTo, accept, job, person, ride, reload }
}

function turn(f, reply = false) {
  const t = f.day.shift.firstWeek?.turn
  if (t && !reply) f.time = t.until + dt
  else f.time += dt
  stepExchanges(f, { ...neutral(), reply })
  return exchange(f)
}
function lines(f) {
  const result = []
  let line = exchange(f)
  while (line && result.length < 15) {
    result.push(line.text)
    line = turn(f, line.reply)
  }
  return result
}

test('a passenger never answers for Jason, even if the use key is held, a rescue comes in or the map is open', () => {
  const { f } = shift(1)
  beginScene(f, 'rattle')
  const first = exchange(f)
  assert.equal(first.text, 'Bo · ' + dialogue.hydro.hear)
  assert.ok(first.reply)
  for (const input of [{ action: true, interact: true, actionHeld: true }, { reply: true, chart: true }, { reply: true, inspecting: true }]) {
    stepExchanges(f, { ...neutral(), ...input })
    assert.deepEqual(exchange(f), first)
  }
  assert.equal(turn(f), undefined)
  assert.deepEqual(f.day.shift.firstWeek.answered, [])
  beginScene(f, 'rattle')
  assert.equal(exchange(f), undefined)
  const { f: rescue } = shift(2)
  beginScene(rescue, 'rope')
  rescue.day.jobs[1].offer = 'radio'
  assert.equal(turn(rescue, true), undefined)
  assert.deepEqual(rescue.day.shift.firstWeek.answered, [])
})

function dropRelay(blocked = false, x = -658, y = 56.8, yaw = -Math.PI / 2) {
  const a = shift(1)
  const { f } = a
  a.accept('relay')
  a.wait(12, true)
  // Park beside the porch, or deliberately across the truck's exit.
  Object.assign(f.truck, blocked ? { x: -664.5, y: 64.2, c: -1, s: 0 } : { x: -653.85, y: 59.27, c: -1, s: 0 })
  Object.assign(f.pilot, { mode: 'walking', x, y, z: 0, yaw, focus: 1 })
  stand(f.pilot)
  f.rooms.resume(f, 0)
  Object.assign(f.kit, { place: 'hands', shelf: 0, freight: 'relay' })
  assert.equal(bagAction(f), 'put')
  a.s.tick({ ...neutral(), interact: true }, 0)
  for (let n = 0; n < 3 / dt && !a.job('relay').paid; n++) a.s.tick(neutral(), 0)
  assert.ok(a.job('relay').paid)
  assert.equal(a.job('spare-seat').offer, 'standby')
  return a
}

test('standing on the relay drop leaves Ken a clear walk to the cab and a visible departure before Bo calls', () => {
  const a = dropRelay()
  const { f } = a
  const { x, y, yaw } = f.pilot
  const camera = footCamera(behind(yaw))
  const walk = { x: 0, y: 0, orbit: 0, tilt: 0 }
  const car = f.parking.cars.find(c => c.id === 'hydro')
  const visible = actor => {
    const view = framing(f, 0, 1280, 800, false, false, camera.rotation, camera.tilt)
    const p = view.project(actor.x, actor.y, actor.z + 1)
    return p.x > 120 && p.x < 1160 && p.y > 80 && p.y < 680
  }
  const sequence = []
  let called = false, chased = false, carried = false
  let last = bagPose(f)
  for (let i = 0; i < 28 / dt && !f.day.transmission; i++) {
    a.s.tick({ ...neutral(), walk }, 0)
    orbitPilot(camera, f, walk, true, dt)
    const ken = a.person('ken'), bo = a.person('bo')
    const item = bagPose(f)
    if (f.kit.place !== sequence.at(-1)) sequence.push(f.kit.place)
    assert.ok(Math.hypot(item.x - last.x, item.y - last.y, item.z - last.z) < .13, 'case jumped')
    last = item
    if (f.kit.place === 'ken' && ken.speed > 1) {
      assert.ok(visible(ken))
      assert.ok(Math.hypot(item.x - ken.x, item.y - ken.y) < .5 && item.z > .7)
      carried = true
    }
    if (f.kit.place === 'hydro') {
      const [u, v, h] = roadFrame(car).local([item.x, item.y, item.z])
      assert.ok(Math.abs(u - hydroLocker.x) < .001 && Math.abs(v) < .4 && Math.abs(h - hydroLocker.top) < .001)
    } else assert.ok(!ken.trip.driving, 'Ken boarded empty-handed')
    const driven = ken.trip.driving?.distance ?? 0
    if (driven < 18) assert.equal(a.job('spare-seat').offer, 'standby')
    if (driven > 0) {
      assert.ok(visible(car))
      if (f.day.notice === 'Bo · ' + dialogue.hydro.ken) called = true
      if (bo.speed > 2 && visible(bo)) chased = true
    }
  }
  assert.deepEqual(sequence, ['ground', 'ken', 'hydro'])
  assert.ok(carried && called && chased)
  assert.deepEqual([f.pilot.x, f.pilot.y], [x, y])
  assert.ok(car.x < -675 && car.speed > 0)
  assert.equal(f.day.transmission, 'spare-seat')
  a.accept('spare-seat')
})

test('a step away releases the camera without cancelling Ken’s trip', () => {
  const a = dropRelay()
  for (let i = 0; i < 2 / dt; i++) a.s.tick(neutral(), 0)
  assert.ok(watchingKen(a.f))
  for (let i = 0; i < 0.5 / dt; i++) a.s.tick({ ...neutral(), walk: { x: -1, y: 0 } }, 0)
  for (let i = 0; i < 2 / dt; i++) a.s.tick(neutral(), 0)
  assert.ok(!watchingKen(a.f))
  assert.equal(a.job('spare-seat').offer, 'standby')
  for (let i = 0; i < 25 / dt && !a.f.day.transmission; i++) a.s.tick(neutral(), 0)
  assert.equal(a.f.day.transmission, 'spare-seat')
  assert.ok(a.person('ken').trip.driving.distance >= 18)
})

test('a case against a post or between the pilot and the SUV still gets loaded', () => {
  for (const [x, y, yaw] of [
    [-659.5, 55.87, 7 * Math.PI / 6], [-655.5, 57.9, -2.48], [-657, 58.39, 0],
    [-660.82, 57.82, .14], [-661, 57.13, -Math.PI / 2], [-661, 55.87, -Math.PI / 2], [-657.5, 58.39, 0], [-657, 57.55, Math.PI / 6],
  ]) {
    const a = dropRelay(false, x, y, yaw)
    for (let i = 0; i < 29 / dt && !a.f.day.transmission; i++) a.s.tick(neutral(), 0)
    assert.deepEqual([a.f.pilot.x, a.f.pilot.y], [x, y])
    assert.equal(a.f.kit.place, 'hydro')
    assert.equal(a.f.day.transmission, 'spare-seat')
    assert.ok(a.person('ken').trip.driving.distance >= 18)
  }
})

test('checking the board and reloading preserves the lift, walk, loading, boarding and chase', () => {
  const a = dropRelay()
  const phase = () => {
    const ken = a.person('ken'), j = ken.trip
    if (j.driving) return j.driving.distance > 4 ? 'road' : j.driving.phase === 'enter' ? 'enter' : ''
    if (j.wait && j.elapsed > 1.2) return j.path[j.next - 1].relay?.action
    if (ken.speed > 1 && a.f.kit.place === 'ken') return 'walk'
  }
  for (const stage of ['lift', 'walk', 'load', 'enter', 'road']) {
    for (let i = 0; i < 14 / dt && phase() !== stage; i++) a.s.tick(neutral(), 0)
    assert.equal(phase(), stage)
    const before = bagPose(a.f)
    a.s.board('open')
    assert.equal(a.s.board(a.f.day.jobs.indexOf(a.job('spare-seat'))), false)
    a.reload()
    assert.equal(a.job('spare-seat').offer, 'standby')
    assert.equal(phase(), stage)
    const item = bagPose(a.f)
    assert.ok(Math.hypot(item.x - before.x, item.y - before.y) < .001, stage)
    // The walker resumes on planted feet, within one bob of the same height.
    assert.ok(Math.abs(item.z - before.z) < .03, stage)
  }
  for (let i = 0; i < 5 / dt && !a.f.day.transmission; i++) a.s.tick(neutral(), 0)
  assert.equal(a.f.day.transmission, 'spare-seat')
  assert.ok(a.person('ken').trip.driving.distance >= 18)
  a.accept('spare-seat')
  a.reload()
  assert.ok(!a.job('spare-seat').offer)
})

test('an obstructed tailgate keeps Ken from leaving with an empty truck', () => {
  const a = dropRelay()
  Object.assign(a.f.truck, { x: -653.5, y: 64.2, c: -1, s: 0 })
  for (let n = 0; n < 37 / dt && !a.f.day.transmission; n++) a.s.tick(neutral(), 0)
  const car = a.f.parking.cars.find(c => c.id === 'hydro')
  assert.equal(a.f.day.hydroDeparture, 'blocked')
  assert.equal(a.f.day.transmission, 'spare-seat')
  assert.equal(a.f.kit.place, 'ground')
  assert.ok(!a.person('ken').trip.driving && car.speed === 0 && car.x === -658)
})

test('a truck knocked out of its bay cannot take the case out of Ken’s hands', () => {
  const a = dropRelay()
  for (let n = 0; n < 8 / dt && a.f.kit.place !== 'ken'; n++) a.s.tick(neutral(), 0)
  assert.equal(a.f.kit.place, 'ken')
  for (let n = 0; n < 2 / dt; n++) a.s.tick(neutral(), 0)
  const car = a.f.parking.cars.find(c => c.id === 'hydro')
  release(a.f, car)
  car.x -= 5
  for (let n = 0; n < 15 / dt; n++) a.s.tick(neutral(), 0)
  assert.equal(a.f.day.transmission, 'spare-seat')
  assert.equal(a.f.day.hydroDeparture, 'blocked')
  assert.equal(a.f.kit.place, 'ken')
  const ken = a.person('ken'), item = bagPose(a.f)
  assert.ok(!ken.trip.driving && Math.hypot(ken.x - item.x, ken.y - item.y) < .5)
})

test('parking across the Hydro exit still offers Bo a ride without joking that Ken drove away', () => {
  const a = dropRelay(true)
  for (let n = 0; n < 37 / dt && !a.f.day.transmission; n++) a.s.tick(neutral(), 0)
  const car = a.f.parking.cars.find(c => c.id === 'hydro')
  assert.ok(car.speed === 0 && car.x > -661)
  assert.equal(a.f.day.transmission, 'spare-seat')
  assert.equal(a.f.day.hydroDeparture, 'blocked')
  a.reload()
  a.ride('spare-seat', true)
  a.wait(1)
  assert.equal(exchange(a.f), undefined)
})

test('the first morning at Hydro has different banter for the SUV and a check flight', () => {
  for (const truck of [false, true]) {
    const a = shift(1)
    a.pay('relay')
    a.wait(6)
    assert.equal(exchange(a.f), undefined)
    const bo = a.ride('spare-seat', truck)
    a.wait(1)
    assert.equal(exchange(a.f).text, truck ? 'Bo · Oh, good. Somebody with a car.' : 'Bo · ' + dialogue.hydro.car)
    assert.equal(turn(a.f), undefined)
    if (truck) a.f.truck.speed = 2
    else a.f.grounded = false
    checkJobs(a.f)
    a.wait(1)
    if (!truck) {
      assert.equal(exchange(a.f).text, 'Bo · ' + dialogue.hydro.hear)
      const heard = lines(a.f)
      assert.deepEqual(heard, ['Bo · ' + dialogue.hydro.hear, 'Jason · ' + dialogue.hydro.yes, 'Bo · ' + dialogue.hydro.worried,
        'Jason · ' + dialogue.hydro.lunch, 'Bo · ' + dialogue.hydro.again, 'Jason · ' + dialogue.hydro.howFar, 'Bo · ' + dialogue.hydro.gas])
    } else assert.equal(exchange(a.f), undefined)
    settle(a.f.day, bo, order(bo).fare, a.f.time, bo.id)
    assert.equal(checkFlight(a.f.day), truck ? 0 : 10000)
  }
  const a = shift(1)
  a.pay('relay')
  a.land('spare-seat')
  a.walkTo('bo')
  a.wait(5)
  assert.equal(lines(a.f).at(-1), 'Bo · ' + dialogue.hydro.her)
})

test('Doug yields the radio to the rescue and Lucia waits until the handoff to talk', () => {
  const a = shift(2)
  a.ride('crag')
  a.wait(1)
  assert.equal(exchange(a.f).text, 'Doug · ' + dialogue.climb.climb)
  assert.equal(turn(a.f, true).text, 'Jason · ' + dialogue.climb.stay)
  a.job('pier').offer = 'radio'
  a.wait(.1)
  assert.equal(a.f.day.shift.firstWeek.turn, undefined)
  a.accept('pier')
  a.wait(5)
  assert.equal(exchange(a.f), undefined)
  a.walkTo('lucia')
  a.wait(.1)
  assert.equal(exchange(a.f), undefined)
  const j = a.job('pier')
  settle(a.f.day, j, order(j).fare, a.f.time, j.id)
  a.wait(5)
  assert.equal(lines(a.f).at(-1), 'Jason · ' + dialogue.climb.comments)
  assert.ok(a.f.day.shift.firstWeek.answered.includes('form'))
})

test('Sylvie waits for the first view to discuss the pour and the generator conversation needs the actual lift', () => {
  const a = shift(3), j = a.ride('tour')
  a.f.grounded = false
  a.wait(2)
  assert.equal(exchange(a.f), undefined)
  Object.assign(a.f, site('Fire lookout'), { z: site('Fire lookout').z + 45 })
  for (let n = 0; n < 220; n++) checkJobs(a.f)
  assert.equal(j.visits, 1)
  a.wait(.5)
  assert.deepEqual(lines(a.f), ['Sylvie · ' + dialogue.spillway.third, 'Robin · ' + dialogue.spillway.where,
    'Sylvie · ' + dialogue.spillway.pour, 'Jason · ' + dialogue.spillway.watch])
  assert.equal(a.f.day.shift.birthday, undefined)
  const b = shift(3)
  b.accept('generator')
  b.wait(5)
  assert.equal(exchange(b.f), undefined)
  b.f.pilot.mode = 'seated'
  Object.assign(b.f, { grounded: false, x: b.f.cargo.x + 220, y: b.f.cargo.y, z: 55 })
  b.wait(.2)
  assert.equal(exchange(b.f), undefined)
  b.f.x = b.f.cargo.x + 85
  b.wait(.1)
  assert.equal(lines(b.f).at(-1), 'Jason · ' + dialogue.spillway.guess)
})

test('a second look for Jo and June takes a real return, earns no extra fare, and never changes their route', () => {
  const a = shift(4)
  a.pay('filters')
  assert.equal(a.job('carbon-copy').offer, 'radio')
  const j = a.ride('two-rolls'), spot = site('Box Canyon')
  const fare = order(j).fare
  Object.assign(a.f, { x: spot.x, y: spot.y, z: spot.z + 52, grounded: false })
  a.wait(5.1)
  assert.equal(a.job('carbon-copy').offer, 'radio')
  assert.equal(lines(a.f)[1], 'Jason · ' + dialogue.rolls.coming)
  const fly = (offset, n) => {
    a.f.x = spot.x + offset
    for (let i = 0; i < n; i++) {
      checkJobs(a.f)
      a.wait(dt)
    }
  }
  fly(0, 105)
  assert.equal(j.visits, 1)
  assert.deepEqual(lines(a.f), ['Jo · ' + dialogue.rolls.june, 'June · ' + dialogue.rolls.early,
    'Jo · ' + dialogue.rolls.thirty, 'June · ' + dialogue.rolls.glad])
  a.f.yaw += Math.PI
  fly(0, 240)
  assert.equal(exchange(a.f), undefined)
  fly(60, 80)
  assert.equal(exchange(a.f), undefined)
  fly(0, 70)
  assert.equal(exchange(a.f).text, 'Jo · ' + dialogue.rolls.paying)
  assert.equal(turn(a.f, true).text, 'Jason · ' + dialogue.rolls.wind)
  assert.deepEqual([j.visits, order(j).fare, order(j).to, j.paid], [1, fare, 'Granite crown', false])
  fly(60, 240)
  fly(0, 180)
  assert.equal(exchange(a.f), undefined)
})

test('June asks for a business card before reading it, and both Jason replies need a tap', () => {
  const a = shift(4)
  a.land('two-rolls')
  a.walkTo('june')
  a.wait(5)
  assert.equal(exchange(a.f).text, 'June · ' + dialogue.rolls.card)
  assert.equal(turn(a.f, true).text, 'Jason · ' + dialogue.rolls.here)
  assert.equal(turn(a.f).text, 'June · ' + dialogue.rolls.name)
  assert.ok(!a.f.day.shift.firstWeek.answered.includes('name'))
  assert.equal(turn(a.f, true).text, 'Jason · ' + dialogue.rolls.jason)
  assert.ok(a.f.day.shift.firstWeek.answered.includes('name'))
  const b = shift(4)
  b.land('two-rolls')
  b.walkTo('june')
  b.wait(5)
  assert.equal(turn(b.f), undefined)
  assert.deepEqual(b.f.day.shift.firstWeek.answered, [])
})

test('Mel receives the carton in the mess hall, then the bench gets the marker and the actual handoff', () => {
  const a = shift(4)
  const filters = a.accept('filters')
  assert.match(order(filters).request, /Mel/)
  a.wait(6)
  a.walkTo('mel')
  a.wait(.1)
  assert.equal(exchange(a.f), undefined, 'visiting without the box')
  Object.assign(a.f.kit, { place: 'hands', shelf: undefined })
  const camp = site('Logging camp')
  assert.equal(waypoint(a.f).label, 'Mel')
  assert.equal(jobGoal(a.f, camp).subject, a.person('mel'))
  assert.match(jobHint(a.f, filters), /Mel/)
  a.wait(.1)
  assert.equal(exchange(a.f)?.text, 'Mel · ' + dialogue.rolls.sink)
  assert.equal(waypoint(a.f).label, 'Bench')
  assert.match(jobHint(a.f, filters), /beside the sink/)
  assert.equal(jobGoal(a.f, camp).drop.parcel, 'filters')
  a.reload()
  assert.equal(waypoint(a.f).label, 'Bench')
  assert.deepEqual(lines(a.f), ['Mel · ' + dialogue.rolls.sink, 'Jason · ' + dialogue.rolls.what,
    'Mel · ' + dialogue.rolls.butter, 'Mel · ' + dialogue.rolls.date, 'Jason · ' + dialogue.rolls.filters])
  a.wait(.3)
  assert.equal(exchange(a.f), undefined)
  assert.equal(a.job('filters').paid, false)
  const b = filterBench(), { f } = a
  Object.assign(f.pilot, { x: b.x, y: b.y - .8, z: b.z, yaw: b.yaw })
  f.rooms.resume(f, 0)
  assert.equal(deliverySurface(f), b)
  assert.equal(bagAction(f), 'put')
  assert.ok(startTransfer(f, 'put'))
  for (let i = 0; i < 180; i++) a.s.tick(neutral(), 0)
  assert.equal(a.job('filters').paid, true)
  assert.equal(a.job('carbon-copy').offer, 'radio')
})

test('the waybill conversation ends at the bench and never starts in either vehicle', () => {
  for (const truck of [true, false]) {
    const a = shift(4)
    a.pay('filters')
    a.ride('carbon-copy', truck)
    a.wait(6)
    assert.equal(exchange(a.f), undefined)
    assert.ok(!a.f.day.shift.firstWeek.seen.includes('waybill'))
    beginScene(a.f, 'waybill') // old save in the middle of the ride
    assert.equal(exchange(a.f), undefined)
    a.wait(.1)
    assert.equal(a.f.day.shift.firstWeek.turn, undefined)
  }
  const a = shift(4)
  a.accept('filters')
  a.wait(6)
  a.walkTo('mel')
  a.f.kit.place = 'hands'
  a.wait(.1)
  assert.ok(exchange(a.f)?.reply)
  const b = filterBench()
  Object.assign(a.f.pilot, { x: b.x, y: b.y - .8, z: b.z })
  a.wait(.1)
  assert.equal(exchange(a.f), undefined)
  assert.equal(waypoint(a.f).label, 'Bench')
  assert.equal(deliverySurface(a.f), b)
})

test('the search, Lou’s two whistles and the visit from Ray have separate triggers', () => {
  const a = shift(5)
  const lost = a.accept('lost')
  a.wait(5)
  assert.equal(exchange(a.f), undefined)
  a.f.pilot.mode = 'seated'
  a.f.grounded = false
  a.wait(.1)
  assert.equal(lines(a.f).at(-1), 'Ray · ' + dialogue.whistles.long)
  a.walkTo('lou')
  lost.rescue.stage = 'guide'
  a.wait(.1)
  assert.equal(turn(a.f, true).text, 'Jason · ' + dialogue.whistles.breath)
  turn(a.f)
  a.wait(.1)
  assert.equal(lines(a.f).at(-1), 'Jason · ' + dialogue.whistles.both)
  assert.ok(!a.f.day.shift.firstWeek.seen.includes('guide'))
})

test('the torch interrupts the search briefing and walking away ends Lou’s invitation', () => {
  const a = shift(5), job = a.accept('lost')
  a.wait(5)
  a.f.pilot.mode = 'seated'
  a.f.grounded = false
  a.f.rooms.resume(a.f, 0)
  a.wait(.1)
  assert.equal(exchange(a.f)?.text, 'Ray · ' + dialogue.whistles.bird)
  job.rescue.torch = a.f.time
  assert.equal(turn(a.f, true), undefined)
  a.walkTo('lou')
  job.rescue.stage = 'guide'
  a.wait(.1)
  assert.ok(exchange(a.f)?.reply)
  a.f.pilot.x += 20
  assert.equal(turn(a.f, true), undefined)
  a.walkTo('lou')
  a.wait(2)
  assert.equal(exchange(a.f), undefined)
  assert.deepEqual(a.f.day.shift.firstWeek.answered, [])
})

test('the field guide is returned at the hospital after the two real handoffs', () => {
  const a = shift(5)
  assert.ok(isNight(a.f))
  assert.equal(phaseOfDay(a.f.day, a.f.time), 'Night')
  assert.equal(a.job('field-notes').offer, 'standby')
  a.land('lost')
  assert.equal(a.job('field-notes').offer, 'radio')
  assert.equal(phaseOfDay(a.f.day, a.f.time), 'Dawn')
  a.wait(70, true)
  assert.ok(!isNight(a.f))
  assert.equal(a.person('lou').trip.motion, 'cot')
  a.land('field-notes')
  a.wait(75, true)
  assert.equal(a.person('ray').trip.company, 'present')
  assert.equal(exchange(a.f), undefined)
  a.walkTo('ray')
  a.wait(.2)
  assert.equal(exchange(a.f)?.text, 'Lou · ' + dialogue.whistles.guide)
  assert.equal(turn(a.f).text, 'Ray · ' + dialogue.whistles.guy)
  a.reload()
  assert.equal(exchange(a.f)?.text, 'Ray · ' + dialogue.whistles.guy)
  assert.equal(turn(a.f).text, 'Ray · ' + dialogue.whistles.show)
  assert.equal(turn(a.f), undefined)
})

test('opening rehearsals use the summer calendar and later dates keep their own conversations', () => {
  assert.equal(practiceSession('one-spare-seat').flight.day.arrival.stage, 'road')
  for (let i = 1; i <= 5; i++) {
    const s = practiceSession('opening-' + i)
    assert.equal(s.flight.day.morning.number, i)
    assert.ok(s.flight.day.morning.season)
  }
  const a = shift(6)
  a.wait(5)
  assert.deepEqual(a.f.day.shift.firstWeek.seen, [])
  for (const invalid of [{}, { seen: ['unexpected'], answered: [] }, { seen: [], answered: ['six'] },
    { seen: ['road'], answered: [], turn: { scene: 'road', index: -2, until: 12 } }])
    assert.equal(validExchanges(invalid), false)
})

test('a logbook exercise and its retry keep the radio clear for the instructor', () => {
  for (const name of ['window-seat', 'line-patrol', 'hot-connection']) {
    const s = practiceSession(name)
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) s.restart()
      for (let n = 0; n < 30; n++) s.tick(neutral(), 0)
      assert.equal(s.flight.day.shift.firstWeek, undefined, name)
      assert.doesNotMatch(s.flight.day.notice, /Evie|couch/i)
      assert.equal(exchange(s.flight), undefined, name)
    }
  }
})

test('foot captions are for speakers, never location labels, bills or progress', () => {
  for (const line of ['Jason · Thanks.', 'Kit · Want a hand?', 'June · Hi.\nJo · Hey!', 'Eddie · Thanks.'])
    assert.ok(dialogueCaption(line), line)
  for (const line of ['Riverside · Soft landing', 'Repairs · $100', 'Check the job board · J', 'Pass · 45%'])
    assert.ok(!dialogueCaption(line), line)
})
