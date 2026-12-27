import test from 'node:test'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { arrivalMorning, atDesk, dayOne, firstMorning, startDay, stepDay, tomorrow, wakeForCall } from '../src/games/chopperValley/workingDay.ts'
import { fuelStop } from '../src/games/chopperValley/engine.ts'
import { validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { extras, newSummer, settleSummer, statement } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { cabinClearing, cabinMast, dipBars, inCabinClearing, neighbours, pullUpBar, riverside, turnoff } from '../src/games/chopperValley/district.ts'
import { cabinRent, costsDue, fuelBill, litrePrice, rent } from '../src/games/chopperValley/daybook.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { partitions } from '../src/games/chopperValley/buildings/privacy.ts'
import { sill } from '../src/games/chopperValley/buildings/rooms.ts'
import { roomAt, walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { cabinNote, cabinPrompt, iron, porch, roofing } from '../src/games/chopperValley/turnoff.ts'
import { dogBed, homeLot, tinSite, validCabin, yard } from '../src/games/chopperValley/home.ts'
import { ballsAtHome } from '../src/games/chopperValley/ball.ts'
import { atHearth } from '../src/games/chopperValley/pepper.ts'
import { shiftMark } from '../src/games/chopperValley/shiftGuide.ts'
import { bedsideLamp } from '../src/games/chopperValley/moonlight.ts'
import { turnoffLane } from '../src/games/chopperValley/roadSurvey.ts'
import { cabinPump, cabinTank, filler, hoseAction, inReach, nozzle } from '../src/games/chopperValley/hose.ts'
import { jobGoal, lastLanding } from '../src/games/chopperValley/jobs.ts'
import { goalPainter } from '../src/games/chopperValley/goals.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { obstruction, trees, pads, terrainHeight } from '../src/games/chopperValley/valley.ts'
import { vehicleBlocker } from '../src/games/chopperValley/vehicleContact.ts'

const home = { stage: 'home', stove: 'fixed', roof: 'fixed' }
const bedside = worldPoint(turnoff, -1.933, -2.487)
function morning(number, cabin) {
  const season = { ...newSummer(7), cabin }
  season.plan = summerPlan(season, number)
  return { ...firstMorning(), number, season }
}
function place(f, { x, y }, z = terrainHeight(x, y)) {
  Object.assign(f.pilot, { mode: 'walking', x, y, z })
  stand(f.pilot)
  f.rooms.resume(f, 0)
}

test('Kit occasionally grumbles on the morning radio until the key comes back', () => {
  function wake(number, cabin, busy = false) {
    const f = startDay(morning(number, cabin))
    if (busy) Object.assign(f.day, { notice: 'Incoming call', until: 8 })
    for (let i = 0; i < 210; i++) stepDay(f, neutral(), 0)
    return f.day.notice
  }
  const lines = [4, 13, 25, 39, 55].map(day => wake(day))
  assert.ok(lines.every(line => line.startsWith('Kit · ')))
  assert.equal(new Set(lines).size, lines.length)
  assert.deepEqual(lines.slice(0, 3), [dialogue.cabin.inches, dialogue.cabin.nickel, dialogue.cabin.spring].map(s => `Kit · ${s}`))
  assert.doesNotMatch(wake(5), /couch/)
  assert.equal(wake(6), `Kit · ${dialogue.cabin.board}`)
  assert.notEqual(wake(6, { stage: 'key' }), `Kit · ${dialogue.cabin.board}`)
  assert.doesNotMatch(wake(4, home), /couch/)
  assert.equal(wake(4, undefined, true), 'Incoming call')
})

test('Kit spends the evening on Evie’s couch and walks home when Jason moves out', () => {
  const f = startDay(morning(10, { ...home, stage: 'key' }))
  const kit = f.staff.find(a => a.profile.id === 'kit')
  assert.equal(kit.profile.home.lot, riverside.cottage.lot)
  assert.equal(neighbours.pilot.name, 'Kit’s Cabin')
  Object.assign(f.truck, yard)
  place(f, bedside, turnoff.z + sill)
  f.day.dusk = f.time = 20
  function waitFor(lot) {
    for (let i = 0; i < 7200; i++) {
      updateStaff(f, 1 / 60)
      f.time += 1 / 60
      const j = kit.trip
      if (j.inside === lot && j.next === j.path.length && j.wait && j.elapsed > 3) return
    }
    assert.fail('Kit did not arrive at ' + lot.household)
  }
  waitFor(riverside.cottage.lot)
  const sofa = walkAt(riverside.cottage.lot)(0).floor.props.find(p => p.item === 'sofa')
  const seat = worldPoint(riverside.cottage.lot, sofa.x, sofa.y)
  assert.ok(Math.hypot(kit.x - seat.x, kit.y - seat.y) < .4)
  stepDay(f, { ...neutral(), interact: true }, 0)
  assert.equal(f.day.notice, `Kit · ${dialogue.cabin.rent}`)
  assert.equal(kit.profile.home.lot, neighbours.pilot.lot)
  waitFor(neighbours.pilot.lot)
  assert.match(kit.trip.action, /back home/)
  assert.equal(startDay(morning(10)).staff.find(a => a.profile.id === 'kit').profile.home.lot, riverside.cottage.lot)
})

test('the lane stays clear and an early visit does not skip Ruth’s mission', () => {
  assert.deepEqual(turnoffLane.at(-1), [yard.x, yard.y])
  for (const [x, y] of turnoffLane)
    for (const dy of [-1, 0, 1]) assert.equal(vehicleBlocker(null, x, y + dy, terrainHeight(x, y + dy)), undefined)
  const f = startDay(arrivalMorning(7))
  place(f, porch)
  stepDay(f, neutral(), 0)
  assert.equal(dayOne(f).season.cabin, undefined)
  assert.equal(cabinPrompt(f), undefined)
})

test('Ruth posts a standing favour on day six, with no credit for simply walking past', () => {
  const visit = number => summerSession({
    data: JSON.stringify({ morning: morning(number) }),
    getItem() { return this.data },
    setItem(_, data) { this.data = data },
  })
  assert.equal(visit(5).board('ruth'), false)
  const s = visit(6)
  assert.equal(s.board('ruth'), true)
  assert.equal(s.flight.day.shift.cabin.stage, 'search')
  assert.equal(tomorrow(s.flight).season.cabin.stage, 'search')
  assert.equal(s.flight.day.earnings, 0)
})

test('the SUV can take the bends uphill and back without leaving the gravel', () => {
  for (const path of [turnoffLane, turnoffLane.toReversed()]) {
    const f = initialFlight(), d = f.truck
    const [x, y] = path[0]
    Object.assign(d, { x, y, z: terrainHeight(x, y) + .025, c: path[1][0] > x ? 1 : -1, s: 0 })
    Object.assign(f.pilot, { mode: 'driving', x, y, z: d.z })
    const distance = ([a, b]) => Math.hypot(a - d.x, b - d.y)
    // Steer towards a point six metres ahead at about 27 km/h.
    let index = 0
    for (let i = 0; i < 2600 && distance(path.at(-1)) > 1.2; i++) {
      while (index < path.length - 1 && distance(path[index + 1]) < distance(path[index])) index++
      assert.ok(distance(path[index]) < 1.5)
      let aim = index
      while (aim < path.length - 1 && distance(path[aim]) < 6) aim++
      const [u, v] = path[aim]
      const error = ((v - d.y) * d.c - (u - d.x) * d.s) / distance(path[aim])
      const across = Math.max(-1, Math.min(1, error * 2.65))
      const throttle = Math.max(0, Math.min(1, (7.5 - d.speed) * .8))
      step(f, { ...neutral(), walk: { x: 0, y: 0, across, throttle } })
    }
    assert.ok(distance(path.at(-1)) <= 1.2)
    assert.ok(Math.abs(d.z - terrainHeight(...path.at(-1))) < .1)
  }
})

test('the clearing has no marked pad and allows a soft landing from any heading', () => {
  assert.ok(!pads.some(inCabinClearing))
  assert.ok(!trees.some(inCabinClearing))
  for (let i = 0; i < 16; i++) {
    for (const dx of [-4, 0, 4]) for (const dy of [-4, 0, 4]) {
      const f = initialFlight()
      Object.assign(f, { x: cabinClearing.x + dx, y: cabinClearing.y + dy, z: cabinClearing.z + .005, yaw: i * Math.PI / 8,
        vz: -.5, grounded: false, lever: .5, rpm: 1, time: 3 })
      f.engine.stage = 'running'
      step(f, neutral())
      assert.ok(f.softLanding && f.grounded && !f.crash && !f.stopped)
    }
  }
})

test('flying home lets Pepper out and leaves the aircraft on the grass overnight without a refill', () => {
  const f = startDay(morning(10, home))
  Object.assign(f, cabinClearing, { time: 15, z: cabinClearing.z + .005, vz: -.45, rpm: 1, lever: .5, grounded: false })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  f.pepper.ride = { kind: 'aircraft', stage: 'riding', side: -1, path: [], door: 0, clock: 0, ground: 0, angle: 0 }
  f.pepper.awake = true
  const run = (ticks, input = {}) => {
    for (let i = 0; i < ticks; i++) stepDay(f, { ...neutral(), ...input }, 0)
  }
  run(1)
  assert.equal(f.day.shift.homeAt, f.time)
  assert.ok(lastLanding(f))
  assert.ok(!inReach(f))
  run(80, { lever: -1 })
  run(540, { power: true })
  assert.equal(f.engine.stage, 'off')
  run(1, { vehicle: true })
  run(270)
  assert.equal(f.pilot.mode, 'walking')
  assert.equal(f.pepper.ride, undefined)
  assert.equal(f.day.record.total, 0)
  place(f, bedside, turnoff.z + sill)
  const next = startDay(tomorrow(f))
  assert.equal(next.x, cabinClearing.x)
  assert.equal(next.y, cabinClearing.y)
  assert.equal(next.engine.fuel, f.engine.fuel)
  assert.equal(next.rooms.name, 'Bedroom')
})

test('Before the Rain marks the clearing from the air and both usable entrances on arrival', () => {
  const f = startDay(morning(10, { stage: 'search' }))
  f.pilot.mode = 'seated'
  const landing = jobGoal(f, turnoff)
  assert.equal(landing.site.x, cabinClearing.x)
  assert.equal(landing.site.y, cabinClearing.y)
  assert.ok(landing.radius > 0)
  f.pilot.mode = 'driving'
  assert.equal(jobGoal(f, turnoff).door, turnoff)
  place(f, porch)
  const frame = goalPainter()(jobGoal(f, turnoff), framing(f, 0, 960, 600, false, false, 0), 0)
  for (const d of walkAt(turnoff, f.day)(0).floor.doors.filter(d => d.outside)) {
    const { y } = worldPoint(turnoff, d.x, d.y)
    assert.ok(frame.some((v, i) => i % 5 === 1 && Math.abs(v - y) < .3))
  }
})

test('the offer, supplies, separate repairs and move survive saves without rewriting the morning', () => {
  const store = {
    data: JSON.stringify({ morning: morning(10) }),
    getItem() { return this.data },
    setItem(_, data) { this.data = data },
  }
  let session = summerSession(store), f = session.flight
  const visit = (point, z = point.z, interact = true) => {
    place(f, point, z)
    session.tick({ ...neutral(), interact }, 0)
    return f.day.shift.cabin
  }
  f.time = 30
  assert.equal(cabinNote(f.day), `Ruth Cole · ${dialogue.cabin.favor}`)
  assert.equal(visit(porch, porch.z, false), undefined)
  assert.equal(session.board('ruth'), true)
  assert.equal(shiftMark(f).door, turnoff)
  assert.ok(shiftMark(f).y < turnoff.y)
  place(f, worldPoint(turnoff, 0, -8))
  assert.equal(jobGoal(f, turnoff).door, turnoff)
  assert.ok(shiftMark(f).y > turnoff.y)
  assert.ok(cabinNote(f.day).startsWith(dialogue.cabin.directions))
  assert.deepEqual(visit(porch, porch.z, false), { stage: 'search' })
  const kitchen = worldPoint(turnoff, 1.91, -.98)
  place(f, kitchen, turnoff.z + sill)
  assert.equal(jobGoal(f, turnoff).site.label, 'Photographs')
  assert.equal(jobGoal(f, turnoff).subject, tinSite)
  assert.equal(visit(kitchen, turnoff.z + sill).stage, 'photos')
  assert.ok(jobGoal(f, turnoff).exit?.outside)
  session = summerSession(store)
  f = session.flight
  assert.equal(shiftMark(f).label, 'Ruth')
  assert.equal(tomorrow(f).season.cabin.stage, 'photos')
  const ruth = f.staff.find(p => p.profile.id === 'ruth')
  place(f, porch)
  assert.equal(jobGoal(f, turnoff).door, riverside.kiln.lot)
  const here = { x: ruth.x - 1, y: ruth.y }
  place(f, here, sill)
  assert.equal(jobGoal(f, turnoff).subject, ruth)
  assert.equal(visit(here, sill).stage, 'offered')
  assert.ok(!shiftMark(f)?.favour)
  assert.ok(f.day.notice.startsWith(`Ruth · ${dialogue.cabin.mom}`))
  assert.ok(cabinNote(f.day).includes(dialogue.cabin.offer))
  assert.equal(cabinRent(f.day), rent)
  assert.equal(visit(here, sill).stage, 'key')
  assert.equal(visit(roofing).roof, undefined)
  Object.assign(f.truck, { x: -30, y: -59 })
  assert.equal(visit(roofing).roof, 'loaded')
  session = summerSession(store)
  f = session.flight
  assert.equal(f.day.shift.cabin.roof, 'loaded')
  assert.equal(visit(porch).roof, 'loaded')
  Object.assign(f.truck, { x: 326, y: 117 })
  assert.equal(visit(iron).stove, 'loaded')
  Object.assign(f.truck, yard)
  assert.equal(visit(worldPoint(turnoff, .21, .84), turnoff.z + sill).stove, 'fixed')
  assert.equal(tomorrow(f).season.cabin.roof, 'loaded')
  assert.equal(visit(porch).roof, 'fixed')
  const before = costsDue(f.day)
  assert.equal(homeLot(f.day), neighbours.pilot.lot)
  const emptyFloor = walkAt(turnoff, f.day)(0)
  const table = { x: 3.01, y: 1.89 }
  const openSpace = worldPoint(turnoff, table.x, table.y)
  assert.equal(emptyFloor.floor.rugs.length, 0)
  const items = emptyFloor.floor.props.map(p => p.item)
  for (const item of ['double', 'sofa', 'stove', 'sink', 'carton']) assert.ok(items.includes(item))
  assert.equal(items.filter(item => item === 'chair').length, 1)
  assert.ok(emptyFloor.clear(table))
  visit(openSpace, turnoff.z + sill, false)
  assert.equal(f.rooms.name, 'Living room')
  assert.equal(f.pilot.x, openSpace.x)
  assert.equal(f.pilot.y, openSpace.y)
  visit(bedside, turnoff.z + sill, false)
  const beforeMove = f.rooms.cut.mesh
  session.tick({ ...neutral(), interact: true }, 0)
  assert.equal(f.day.shift.cabin.stage, 'home')
  assert.notEqual(f.rooms.cut.mesh, beforeMove)
  const furnished = walkAt(turnoff, f.day)(0)
  assert.ok(furnished.floor.rugs.length > 0)
  assert.ok(furnished.floor.props.some(p => p.item === 'armchair'))
  assert.equal(furnished.clear(table), false)
  assert.equal(walkAt(turnoff, startDay(morning(10)).day)(0), emptyFloor)
  assert.equal(before - costsDue(f.day), rent)
  assert.equal(f.day.morning.season.cabin, undefined)
  const resumed = summerSession(store).flight
  assert.deepEqual(resumed.day.shift.cabin, { ...home, homecoming: true })
  assert.equal(resumed.staff.find(a => a.profile.id === 'kit').profile.home.lot, neighbours.pilot.lot)
  const next = startDay(tomorrow(resumed))
  for (let i = 0; i < 210; i++) stepDay(next, neutral(), 0)
  assert.equal(next.day.notice, `Kit · ${dialogue.cabin.homecoming}`)
  assert.deepEqual(tomorrow(next).season.cabin, home)
  assert.equal(next.rooms.name, 'Bedroom')
  assert.equal(next.rooms.cut.lot, turnoff)
  assert.equal(next.pepper.y, atHearth(turnoff).y)
  assert.ok(Math.abs(ballsAtHome(next).ballTray.y - porch.y) < 1)
  assert.equal(cabinRent(next.day), 0)
})

test('a save at the old cabin keeps Jason, Pepper and both vehicles together uphill', () => {
  const store = {
    data: JSON.stringify({ morning: morning(11, home) }),
    getItem() { return this.data },
    setItem(_, data) { this.data = data },
  }
  const session = summerSession(store)
  session.save()
  const save = JSON.parse(store.data)
  const state = save.state
  state.survey = 5
  for (const p of [state.pilot, state.pepper, state.truck]) {
    p.x += -43 - turnoff.x
    p.y += 553 - turnoff.y
    p.z -= turnoff.z
  }
  Object.assign(state, { x: -65, y: 541, z: 0 })
  store.data = JSON.stringify(save)
  const f = summerSession(store).flight
  assert.equal(f.rooms.name, 'Bedroom')
  assert.equal(f.rooms.cut.lot, turnoff)
  assert.equal(f.pepper.y, atHearth(turnoff).y)
  assert.equal(f.truck.x, yard.x)
  assert.equal(f.truck.z, yard.z)
  assert.equal(f.x, cabinClearing.x)
  assert.equal(f.z, cabinClearing.z)
})

test('the bed has a route to the porch, kitchen charts, bathroom and stove', () => {
  const f = startDay(morning(10, home))
  f.time = 10
  const w = walkAt(turnoff)(0)
  assert.equal(atDesk(f), 'bed')
  for (const point of [{ x: 0, y: 4.8 }, { x: .21, y: .84 }, { x: -3.22, y: 1.93 }, { x: 1.68, y: -1.26 }])
    assert.ok(w.route({ x: -1.933, y: -2.487 }, point).length, JSON.stringify(point))
  place(f, worldPoint(turnoff, 1.68, -1.26), turnoff.z + sill)
  assert.equal(f.rooms.name, 'Kitchen')
  assert.equal(atDesk(f), 'board')
  assert.equal(shiftMark(f).door, turnoff)
  f.pilot.mode = 'driving'
  assert.equal(shiftMark(f).y, yard.y)
  f.pilot.mode = 'seated'
  assert.equal(shiftMark(f).y, 0)
})

test('Pepper wakes in her own bed, clear of the bathroom doorway', () => {
  const f = startDay(morning(11, home))
  const nav = walkAt(turnoff)(0)
  const { x, y } = worldPoint(turnoff, dogBed.x, dogBed.y)
  assert.equal(roomAt(nav.floor, dogBed), 'Bedroom')
  assert.equal(f.pepper.x, x)
  assert.equal(f.pepper.y, y)
  assert.equal(f.pepper.nap, 1)
  assert.ok(nav.clear(dogBed))
  const door = nav.floor.doors.find(d => !d.outside && !d.side)
  assert.ok(dogBed.x + dogBed.radius < door.x - door.width / 2)
  assert.ok(nav.route(dogBed, { x: 0, y: -1.26 }).length)
})

test('the bedroom has a sliding door straight into the bathroom and the study entrance stays open', () => {
  const f = startDay(morning(11, home))
  f.time = 12
  const nav = walkAt(turnoff)(0)
  const bath = nav.floor.rooms.find(r => r.name === 'Bathroom')
  const panels = partitions(nav.floor)
  const entry = panels.find(({ door }) => !door.side && Math.abs(door.y - (bath.y - bath.d / 2)) < .01)
  assert.ok(entry)
  assert.ok(panels.some(({ door }) => door.side && Math.abs(door.x - (bath.x + bath.w / 2)) < .01))
  const { x, y } = entry.door
  place(f, worldPoint(turnoff, x, y - .73), turnoff.z + sill)
  assert.equal(f.rooms.name, 'Bedroom')
  for (const [direction, room] of [[-1, 'Bathroom'], [1, 'Bedroom']]) {
    for (let i = 0; i < 60; i++) stepDay(f, { ...neutral(), walk: { x: 0, y: direction * .36 } }, 0)
    assert.equal(f.rooms.name, room)
  }
})

test('Jason can walk out of the bedroom, use the kitchen charts and take Pepper through the front door', () => {
  const f = startDay(morning(11, home))
  for (let i = 0; i < 140; i++) stepDay(f, neutral(), 0)
  function walkTo(u, v) {
    const point = worldPoint(turnoff, u, v)
    for (let i = 0; i < 300; i++) {
      const x = point.x - f.pilot.x, y = point.y - f.pilot.y
      const distance = Math.hypot(x, y)
      if (distance < .08) return
      const scale = Math.min(.36 / distance, 1)
      stepDay(f, { ...neutral(), walk: { x: x * scale, y: y * scale } }, 0)
    }
    assert.fail('Could not reach ' + u + ', ' + v)
  }
  walkTo(-1.94, -1.26)
  walkTo(1.68, -1.26)
  assert.equal(atDesk(f), 'board')
  walkTo(0, -1.26)
  walkTo(0, 3)
  walkTo(0, 10)
  assert.equal(f.rooms.name, '')
  assert.ok(f.pepper.y < porch.y)
})

function owner(upgrades = {}) {
  const m = morning(10, home)
  m.balance = 500000
  Object.assign(m.season, { owing: 0, owned: 9, extras: upgrades })
  return startDay(m)
}

test('Bo fills one cabin order at a time, after move-in and aircraft payment, with cash left to fly', () => {
  const f = owner()
  const { day } = f
  const first = statement(day, {}).receipt
  const rent = startDay({ ...morning(10, home), balance: 500000 })
  const away = owner()
  delete away.day.shift.cabin
  for (const extra of ['gym', 'helipad']) {
    assert.equal(statement(rent.day, { extra }).receipt.extra, undefined)
    assert.equal(statement(away.day, { extra }).receipt.extra, undefined)
    const order = settleSummer(day, { extra })
    assert.deepEqual(order.extras, { [extra]: true })
    assert.equal(first.cash - order.receipt.cash, extras[extra].price)
    assert.deepEqual(f.parking.upgrades, {})
    order.plan = summerPlan(order, 11)
    assert.ok(validSummerPlan(order))
    const next = startDay({ ...morning(11), balance: first.cash, season: order })
    assert.equal(next.parking.upgrades[extra], true)
    assert.equal(statement(next.day, { extra }).receipt.extra, undefined)
  }
  day.morning.balance = 60000
  assert.equal(statement(day, { extra: 'gym' }).receipt.extra, undefined)
})

test('the purchased pad has a real working hose and windsock mast, invisible until installed', () => {
  const f = owner({ helipad: true })
  const grass = owner()
  for (const site of [cabinMast, cabinTank]) {
    assert.equal(obstruction(site.x, site.y, 0, grass.parking), 0)
    assert.equal(obstruction(site.x, site.y, 0, f.parking), site.h)
    assert.equal(vehicleBlocker(f, site.x, site.y, cabinClearing.z), 'scenery')
  }
  Object.assign(f, cabinClearing, { time: 15, yaw: .5 })
  Object.assign(grass, cabinClearing)
  assert.equal(inReach(grass), false)
  assert.equal(inReach(f), true)
  assert.equal(fuelStop(f).name, 'Turnoff Cabin')
  f.engine.fuel = 95
  const handle = (mark, action) => {
    place(f, mark, cabinClearing.z)
    f.pilot.yaw = mark.yaw
    assert.equal(hoseAction(f), action)
    stepDay(f, { ...neutral(), interact: true }, 0)
    for (let i = 0; i < 90; i++) stepDay(f, neutral(), 0)
  }
  handle(cabinPump, 'take')
  assert.equal(f.hose.place, 'hands')
  assert.ok(nozzle(f).z > cabinClearing.z)
  handle(filler(f), 'connect')
  assert.ok(f.engine.refuelling && f.engine.fuel > 95)
  assert.equal(fuelBill(f.day), Math.round((f.engine.fuel - 95) * litrePrice))
  assert.ok(f.hose.line.every(({ point }) => point[2] >= cabinClearing.z))
  handle(filler(f), 'disconnect')
  handle(cabinPump, 'return')
  assert.equal(f.hose.place, 'pump')
  assert.ok(!f.engine.refuelling)
})

test('the outdoor gym is optional and both sets can be interrupted', () => {
  const bare = owner()
  bare.time = 15
  place(bare, pullUpBar)
  assert.equal(cabinPrompt(bare), undefined)
  assert.equal(obstruction(pullUpBar.x + pullUpBar.half, pullUpBar.y, 0, bare.parking), 0)
  const f = owner({ gym: true })
  assert.ok(obstruction(pullUpBar.x + pullUpBar.half, pullUpBar.y, 0, f.parking) > pullUpBar.z)
  f.time = 15
  place(f, pullUpBar)
  const use = () => stepDay(f, { ...neutral(), action: true }, 0)
  assert.equal(cabinPrompt(f), 'Do pull-ups')
  use()
  assert.equal(cabinPrompt(f), 'Step down')
  use()
  assert.equal(f.workout, undefined)
  use()
  stepDay(f, { ...neutral(), walk: { x: 1, y: 0 } }, 0)
  assert.equal(f.workout, undefined)
  use()
  for (let i = 0; i < 305; i++) stepDay(f, neutral(), 0)
  assert.equal(f.workout, undefined)
  place(f, dipBars)
  assert.equal(cabinPrompt(f), 'Do dips')
  use()
  assert.equal(f.workout.kind, 'dips')
  use()
  assert.equal(f.workout, undefined)
  assert.deepEqual(f.day.shift.cabin, home)
})

test('service mornings and a night page still work at the new address', () => {
  const service = startDay(morning(14, home))
  assert.ok(service.day.shift.service)
  assert.equal(service.truck.y, yard.y)
  assert.equal(service.y, 0)
  const night = startDay(morning(42, home))
  night.time = 800
  assert.ok(wakeForCall(night, {}))
  assert.ok(Math.abs(bedsideLamp(night)[1] - turnoff.y) < 4)
  assert.equal(night.truck.headlights, false)
  assert.equal(validCabin({ stage: 'home', roof: 'fixed' }), false)
  assert.equal(validCabin({ stage: 'found', stove: 'loaded' }), false)
})
