import test from 'node:test'
import assert from 'node:assert/strict'
import { cameraDrop, cameraTilt, subjects, briefs, aimLens, composition, expose, exposureTime } from '../src/games/chopperValley/aerial.ts'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { floorPlan } from '../src/games/chopperValley/buildings/interiors.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { local } from '../src/games/chopperValley/buildings/axes.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { cameraTarget, millDesk, orderBlock, orderPrice, stepOrder, startOrder, availableSeconds, riskWarning, patience, closing, straightStackBonus } from '../src/games/chopperValley/extraWork.ts'
import { shiftMark } from '../src/games/chopperValley/shiftGuide.ts'
import { jobGoal } from '../src/games/chopperValley/jobs.ts'
import { dt, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { LiveMesh, helicopter } from '../src/games/chopperValley/geometry.ts'
import { landing, band, openMill, handleCrane, parkCrane, pickup, seat, skids, sling, rackX, rackY, stackStep, safetyLine, stacks } from '../src/games/chopperValley/lumber.ts'
import { atControls, controls, inMill, millDoor, operatorSpot } from '../src/games/chopperValley/millStation.ts'
import { sill } from '../src/games/chopperValley/buildings/rooms.ts'
import { balance } from '../src/games/chopperValley/daybook.ts'
import { newSummer, statement } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { aerialView, millView } from '../src/games/chopperValley/view.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'

function day(number = 3) {
  const season = newSummer(7)
  season.plan = summerPlan(season, number)
  const store = {
    data: JSON.stringify({ morning: { ...firstMorning(), number, season } }),
    getItem() { return this.data },
    setItem(key, value) { this.data = value },
  }
  const s = summerSession(store)
  s.flight.time = 20
  s.board('open')
  return { s, store, f: s.flight }
}

function centre(f, id, yaw = -Math.PI / 2, ahead = subjects[id].height / Math.tan(cameraTilt)) {
  const { x, y, z, height } = subjects[id]
  Object.assign(f, { x: x - Math.cos(yaw) * ahead, y: y - Math.sin(yaw) * ahead, z: z + cameraDrop + height, yaw,
    grounded: false, autoHover: true, hoverAnchor: null, rpm: 1, lever: .54 })
  Object.assign(f.engine, { stage: 'running', turbine: 1 })
  Object.assign(f.pilot, { mode: 'seated', focus: 0, x: f.x, y: f.y, z: f.z })
  f.rooms.resume(f, 0)
}

test('the lens, the print and the viewfinder agree through a turn at every assigned subject', () => {
  const { f } = day()
  const camera = f.day.shift.orders.camera
  camera.open = true
  const ids = new Set(briefs.flatMap(b => b.shots))
  assert.equal(ids.size, Object.keys(subjects).length)
  for (const brief of briefs) assert.equal(new Set(brief.shots).size, 3)
  for (const id of ids) for (const yaw of [-Math.PI / 2, .17, 2.38]) {
    centre(f, id, yaw)
    assert.equal(composition(f, id).advice, '', id)
    assert.ok(composition(f, id).score >= 99)
    const t = subjects[id]
    for (const [w, h] of [[1170, 730], [390, 720], [640, 360]]) {
      const a = { pan: .24, tilt: cameraTilt - .07 }
      const p = aerialView(f, w, h, a).project(t.x, t.y, t.z)
      const frame = composition(f, id, a)
      const size = Math.min(h, w * .84)
      assert.ok(Math.abs(p.x - w * .5 - frame.u * size) < .001, id)
      assert.ok(Math.abs(p.y - h * .48 - frame.v * size) < .001, id)
    }
  }
})

test('a broken line of sight, fast pass, moving mount, chart or unsafe clearance cannot fire the shutter', () => {
  const { f } = day()
  const book = f.day.shift.orders
  assert.ok(startOrder(f, 'photos', true))
  const lens = book.camera
  const id = cameraTarget(book)
  centre(f, id)
  lens.open = true
  f.vx = 16
  assert.match(composition(f, id).advice, /Steady/)
  for (let i = 0; i < 150; i++) assert.equal(expose(f, lens, id, dt), undefined)
  f.vx = 0
  const realGround = f.ground
  f.ground = () => f.z + 2
  assert.match(composition(f, id).advice, /blocked/)
  stepOrder(f, neutral(), dt)
  assert.equal(lens.open, false)
  f.ground = realGround
  centre(f, id, 1.3, 0)
  lens.open = true
  assert.match(composition(f, id, lens).advice, /Tilt down/)
  for (let i = 0; i < 34; i++) {
    aimLens(f, lens, { ...neutral(), forward: -1 }, dt)
    assert.equal(expose(f, lens, id, dt), undefined)
  }
  assert.equal(lens.steady, 0)
  for (let i = 0; i < 40; i++) stepOrder(f, neutral(), dt)
  assert.ok(lens.steady > 0)
  stepOrder(f, { ...neutral(), chart: true }, dt)
  assert.equal(lens.open, false)
  assert.equal(lens.steady, 0)
  assert.equal(book.prints.length, 0)
})

test('flying to the first subject before accepting saves order time, including after a reload', () => {
  const { s, f, store } = day()
  assert.ok(s.board(0))
  centre(f, 'lookout')
  const book = f.day.shift.orders
  for (let i = 0; i < 120; i++) s.tick(neutral(), 0)
  assert.ok(!s.board({ order: 'photos', acceptRisk: false }))
  assert.equal(book.ticks, 0)
  assert.equal(f.day.selected, 0)
  assert.ok(s.board({ order: 'photos', acceptRisk: true }))
  assert.equal(f.day.slot, 'B')
  assert.equal(book.ticks, 0)
  s.tick(neutral(), 0)
  assert.equal(book.ticks, 1)
  s.save()
  const resumed = summerSession(store)
  const next = resumed.flight
  assert.equal(next.grounded, false)
  assert.equal(next.day.shift.orders.active, 'photos')
  assert.equal(next.day.shift.orders.ticks, 1)
  assert.equal(next.day.slot, 'B')
  assert.ok(resumed.board(0))
  assert.equal(next.day.slot, 'A')
  resumed.tick(neutral(), 0)
  assert.equal(next.day.shift.orders.ticks, 2)
})

test('photo orders are available outside Riverside on foot, in the SUV and after landing', () => {
  for (const mode of ['walking', 'driving', 'seated']) {
    const { s, f } = day()
    Object.assign(f.pilot, { mode, x: millDoor.x, y: millDoor.y })
    Object.assign(mode === 'seated' ? f : f.truck, { x: millDoor.x, y: millDoor.y })
    assert.ok(s.board({ order: 'photos', acceptRisk: true }), mode)
    assert.equal(f.pilot.mode, mode)
    assert.equal(f.day.shift.orders.started, true)
  }
})

test('photo work survives reloads and goes on tonight’s bill after the pair and the extra angle', () => {
  const { s, f, store } = day()
  const snap = (s, expected) => {
    const f = s.flight
    const book = f.day.shift.orders
    assert.equal(cameraTarget(book), expected)
    centre(f, expected)
    s.tick({ ...neutral(), camera: true }, 0)
    for (let i = 1; i < Math.round(exposureTime / dt); i++) s.tick(neutral(), 0)
    assert.equal(book.prints.at(-1)?.id, expected)
    assert.ok(book.prints.at(-1).score > 96)
    for (let i = 0; i < 50; i++) s.tick(neutral(), 0)
    assert.equal(book.camera.open, false)
    s.save()
  }
  assert.ok(s.board({ order: 'photos', acceptRisk: true }))
  snap(s, 'lookout')
  assert.equal(f.day.earnings, 0)
  const next = summerSession(store)
  for (let i = 0; i < 200; i++) next.tick({ ...neutral(), camera: i === 0 }, 0)
  const book = next.flight.day.shift.orders
  assert.equal(book.prints.length, 1, 'the watch room is not also the dam')
  next.tick({ ...neutral(), camera: true }, 0)
  snap(next, 'dam')
  assert.equal(next.flight.day.earnings, orderPrice.photos)
  assert.ok(!next.board({ order: 'photos', acceptRisk: true }))
  assert.ok(next.board({ order: 'angle', acceptRisk: true }))
  snap(next, 'timber')
  const end = summerSession(store)
  assert.equal(end.flight.day.earnings, orderPrice.photos + orderPrice.angle)
  assert.equal(balance(end.flight.day), f.day.morning.balance)
  assert.equal(statement(end.flight.day).receipt.earned, orderPrice.photos + orderPrice.angle)
  assert.equal(end.flight.day.shift.orders.receipts.length, 2)
  assert.equal(statement(end.flight.day).receipt.share, 0)
  assert.ok(!end.board({ order: 'angle', acceptRisk: true }))
})

const bayFloor = floorPlan('sawmill', 0, riverside.sawmill.lot.envelope)
function checkAisle(lift) {
  for (const item of bayFloor.props) {
    const dx = Math.max(0, Math.abs(item.x - lift.helperX) - item.w / 2)
    const dy = Math.max(0, Math.abs(item.y - lift.helperY) - item.d / 2)
    assert.ok(Math.hypot(dx, dy) > .25, 'Leon should clear ' + item.item)
  }
  assert.ok(lift.helperY >= safetyLine, 'Leon can work both latches from his protected apron')
}
function runCrane(lift, x, y, steps, press = false, held = false) {
  for (let i = 0; i < steps; i++) {
    handleCrane(lift, x, y, press && i === 0, dt, held)
    checkAisle(lift)
  }
}

test('Leon calls for a closer fit on top and waits for the cable to settle', () => {
  const m = openMill(2)
  Object.assign(m, { x: 3.9, y: rackY + .32, stage: 'loaded' })
  assert.ok(landing(m).ready)
  m.placed = 1
  assert.ok(!landing(m).aligned)
  const { x, y } = landing(m).tolerance
  m.x = 3.9 + .8 * x
  m.y = rackY - .8 * y
  assert.ok(!landing(m).aligned)
  m.x = 3.9 + .6 * x
  m.y = rackY - .6 * y
  assert.ok(landing(m).ready)
  m.dx = .72
  assert.ok(!landing(m).ready)
  Object.assign(m, { x: rackX + .35, y: rackY, dx: 0, seats: [{ x: rackX - .4, y: rackY }] })
  assert.ok(!landing(m).ready, 'no all-clear if the lower bundle is offset the other way')
  m.x = rackX
  assert.ok(landing(m).ready)
})

test('the bridge takes up residual swing gradually and brakes when the pilot steps away', () => {
  const m = openMill(0)
  Object.assign(m, { stage: 'loaded', x: rackX, y: rackY, swingX: .18, dx: .35 })
  runCrane(m, 0, 0, 28, true)
  assert.equal(m.stage, 'strap')
  const landed = sling(m)
  assert.ok(Math.abs(m.x - landed.x) > .01)
  while (m.stage === 'strap') {
    const x = m.x
    runCrane(m, 0, 0, 1)
    assert.deepEqual(sling(m), landed)
    assert.ok(Math.abs(m.x - x) < .01)
  }
  assert.deepEqual(m.seats[0], landed)
  runCrane(m, -1, 0, 70)
  assert.ok(m.vx < -3)
  const x = m.x
  for (let i = 0; i < 240; i++) parkCrane(m, dt)
  assert.ok(m.x < x && Math.abs(m.vx) < .001 && Math.abs(m.swingX) < .001)
})

test('all rack patterns can be driven by hand, with a clear signalling aisle and a rising landing plane', () => {
  const { f } = day()
  enter(f)
  const stream = new LiveMesh()
  const v = millView(1024, 670)
  for (let pattern = 0; pattern < 4; pattern++) {
    const lift = openMill(pattern)
    runCrane(lift, 0, 0, 14, true)
    assert.equal(lift.stage, 'hook')
    assert.ok(lift.z < 2)
    runCrane(lift, 0, 0, 55)
    assert.equal(lift.stage, 'empty')
    assert.match(lift.signal, /Missed the bands/)
    assert.equal(lift.placed, 0)
    for (let i = 0; i < 3; i++) {
      if (i) runCrane(lift, -1, -lift.pattern[i - 1], 41)
      runCrane(lift, -1, 0, i ? 83 : 52)
      runCrane(lift, 0, 0, 70)
      assert.ok(landing(lift).ready)
      runCrane(lift, 0, 0, 70, true)
      assert.equal(lift.stage, 'loaded')
      const target = band(lift)
      runCrane(lift, 1, target, 49)
      runCrane(lift, 1, 0, 98)
      assert.ok(!landing(lift).ready, 'still swinging')
      runCrane(lift, 0, 0, 78)
      const spot = landing(lift)
      assert.equal(spot.y, target * rackY)
      assert.equal(spot.z, .15 + stacks(lift, target) * stackStep)
      assert.ok(spot.ready)
      runCrane(lift, 0, 0, 30, true)
      assert.equal(lift.stage, 'strap')
      assert.ok(Math.abs(lift.z - spot.z - stackStep) < .001)
      f.day.shift.orders.mill = lift
      const scene = helicopter(f, 0, v, stream, .5, false, true)
      assert.ok(scene.length > 0)
      assert.equal(scene.length % 15, 0)
      assert.ok(scene.every(Number.isFinite))
      runCrane(lift, 0, 0, 45)
      assert.equal(lift.stage, i === 2 ? 'done' : 'empty')
      assert.equal(lift.placed, i + 1)
    }
    assert.equal(lift.stage, 'done')
    assert.ok(lift.precision > 2.3)
  }
})

test('lower onto the wrong stack, recover the actual piece and leave the timber below untouched', () => {
  const m = openMill(0)
  Object.assign(m, { stage: 'loaded', x: rackX + .2, y: rackY })
  runCrane(m, 0, 0, 75, true)
  assert.equal(m.placed, 1)
  const first = seat(m, 0)
  assert.equal(first.x, rackX + .2, 'an acceptable placement does not snap to the middle')
  const earned = m.precision
  Object.assign(m, { stage: 'loaded', x: rackX - .1, y: rackY - .05 })
  runCrane(m, 0, 0, 75, true)
  assert.equal(m.stage, 'empty')
  assert.equal(m.placed, 1)
  assert.equal(m.precision, earned)
  assert.match(m.signal, /Blue/)
  assert.deepEqual(pickup(m), { x: m.x, y: m.y, z: first.z + stackStep })
  runCrane(m, 0, 0, 70, true)
  assert.equal(m.stage, 'loaded')
  assert.equal(m.rest, undefined)
  assert.deepEqual(seat(m, 0), first)
  m.x = rackX
  m.y = -rackY
  runCrane(m, 0, 0, 75, true)
  assert.equal(m.placed, 2)
  assert.equal(m.precision, earned + 1)
  assert.deepEqual(seat(m, 0), first)
})

test('straighten an accepted piece without losing the waiting stock or counting an extra placement', () => {
  const { s, f, store } = day(2)
  enter(f)
  assert.ok(s.board({ crane: 'paid', acceptRisk: true }))
  const m = f.day.shift.orders.mill
  const target = { x: rackX, y: rackY * band(m) }
  Object.assign(m, target, { stage: 'loaded', x: rackX - .38 })
  runCrane(m, 0, 0, 75, true)
  assert.equal(m.placed, 1)
  assert.ok(m.precision < .6)
  const stock = m.pattern[1]
  runCrane(m, 0, 0, 75, true)
  assert.equal(m.stage, 'loaded')
  assert.equal(m.placed, 0)
  assert.equal(m.pattern[m.waiting], stock)
  assert.equal(m.precision, 0)
  Object.assign(m, { x: -4.4, y: 0 })
  runCrane(m, 0, 0, 75, true)
  assert.equal(m.stage, 'loaded', 'the next bundle occupies the rollers')
  Object.assign(m, skids)
  runCrane(m, 0, 0, 75, true)
  assert.deepEqual(m.rest, skids)
  s.save()
  const saved = summerSession(store).flight.day.shift.orders.mill
  assert.deepEqual(saved, m)
  runCrane(saved, 0, 0, 75, true)
  Object.assign(saved, target)
  runCrane(saved, 0, 0, 75, true)
  assert.equal(saved.placed, 1)
  assert.equal(saved.precision, 1)
  assert.equal(saved.waiting, undefined)
  assert.equal(band(saved), stock)
  assert.equal(saved.seats.length, 1)
})

test('the skids, rollers and an uneven rack can hold the same uncredited load for another try', () => {
  const m = openMill(1)
  const feed = pickup(m)
  for (const where of [skids, { x: -5, y: .1 }, { x: rackX - .54, y: -rackY }]) {
    Object.assign(m, { stage: 'loaded', ...where })
    runCrane(m, 0, 0, 75, true)
    assert.equal(m.placed, 0)
    assert.equal(m.precision, 0)
    assert.deepEqual(m.rest, where)
    assert.equal(pickup(m).z, where.x === -5 ? feed.z : .15)
    const x = m.x
    m.x = 0
    runCrane(m, 0, 0, 70, true)
    assert.equal(m.stage, 'empty')
    assert.deepEqual(m.rest, where)
    m.x = x
    runCrane(m, 0, 0, 75, true)
    assert.equal(m.stage, 'loaded')
    assert.equal(m.rest, undefined)
  }
  runCrane(m, 0, 0, 50, true, true)
  assert.equal(m.stage, 'lower')
  assert.ok(m.z > stackStep + .15 && m.z < 1)
  runCrane(m, 1, 0, 38, false, true)
  runCrane(m, 0, 0, 46, false, true)
  assert.ok(Math.abs(m.x - rackX) < .03)
  runCrane(m, 0, 0, 75)
  assert.equal(m.placed, 1)
  assert.ok(m.precision > .95)
  assert.deepEqual(pickup(m), feed)
})

test('an unsafe or recalled descent comes back with the slings locked and no damage or credit', () => {
  for (const [x, y, recall] of [[0, 0, false], [rackX, 0, false], [rackX, rackY, true]]) {
    const m = openMill(0)
    Object.assign(m, { stage: 'loaded', x, y })
    runCrane(m, 0, 0, 6, true)
    assert.ok(m.z < 2.75)
    runCrane(m, 0, 0, 70, recall)
    assert.equal(m.stage, 'loaded')
    assert.equal(m.z, 2.75)
    assert.equal(m.placed, 0)
    assert.equal(m.rest, undefined)
    assert.equal(m.precision, 0)
  }
})

test('leaving the controls mid-descent brings the timber back up without signing it off', () => {
  const { f, s } = day(2)
  enter(f)
  assert.ok(s.board({ crane: 'paid', acceptRisk: true }))
  const m = f.day.shift.orders.mill
  Object.assign(m, { stage: 'loaded', x: rackX, y: band(m) * rackY })
  for (let i = 0; i < 75; i++) s.tick({ ...neutral(), interact: i === 0, actionHeld: true }, 0)
  assert.ok(m.z < 1)
  s.tick({ ...neutral(), walk: { x: 0, y: 0, drop: true } }, 0)
  for (let i = 0; i < 35; i++) s.tick(neutral(), 0)
  assert.equal(m.operating, false)
  assert.equal(m.stage, 'loaded')
  assert.equal(m.z, 2.75)
  assert.equal(m.placed, 0)
})

test('a misplaced bundle survives stepping away and loading a saved shift, including automatic saves', () => {
  const { s, f, store } = day(2)
  enter(f)
  assert.ok(s.board({ crane: 'paid', acceptRisk: true }))
  const m = f.day.shift.orders.mill
  Object.assign(m, { stage: 'loaded', x: rackX, y: -band(m) * rackY })
  const run = (session, n, interact = false) => {
    for (let i = 0; i < n; i++) session.tick({ ...neutral(), interact: interact && i === 0 }, 0)
  }
  run(s, 75, true)
  assert.deepEqual(m.rest, { x: rackX, y: -band(m) * rackY })
  assert.deepEqual(JSON.parse(store.data).state.day.shift.orders.mill.rest, m.rest)
  s.tick({ ...neutral(), walk: { x: 0, y: 0, drop: true } }, 0)
  const next = summerSession(store)
  assert.equal(next.flight.day.earnings, 0)
  const book = next.flight.day.shift.orders
  assert.ok(!book.mill.operating)
  assert.deepEqual(pickup(book.mill), pickup(m))
  run(next, 1, true)
  run(next, 80, true)
  assert.equal(book.mill.stage, 'loaded')
  assert.equal(book.mill.placed, 0)
  assert.ok(!book.mill.rest)
  assert.ok(book.ticks > f.day.shift.orders.ticks)
  assert.equal(next.flight.day.record.total, 0)
  assert.equal(next.flight.day.earnings, 0)
})

test('a legacy automatic descent finishes without granting the same placement twice', () => {
  for (const stage of ['lower', 'strap']) {
    const m = openMill(1)
    Object.assign(m, { x: rackX, y: -rackY, stage, z: 1.2, lastPlacement: 88, precision: .88 })
    runCrane(m, 0, 0, 75)
    assert.equal(m.stage, 'empty')
    assert.equal(m.placed, 1)
    assert.equal(m.precision, .88)
    assert.deepEqual(seat(m, 0), { x: rackX, y: -rackY, z: .15 })
  }
})

function enter(f) {
  Object.assign(f.pilot, operatorSpot, { z: millDoor.z + sill, mode: 'walking', focus: 1 })
  f.rooms.resume(f, 0)
  stand(f.pilot)
}

test('a grounded pilot can leave a loaded crane, reload and finish both paid racks exactly once', () => {
  const { s, store } = day(10)
  s.flight.engine.fuel = 0
  enter(s.flight)
  let session = s
  function controls(x, y, n, interact = false, drop = false) {
    for (let i = 0; i < n; i++) session.tick({ ...neutral(), walk: { x, y, drop }, interact: interact && i === 0 }, 0)
  }
  const order = { order: 'rack', acceptRisk: true }
  const book = () => session.flight.day.shift.orders
  let firstPattern
  for (let rack = 0; rack < 3; rack++) {
    const practice = rack === 2
    assert.ok(session.board(practice ? { practice: 'rack' } : order))
    if (!rack) firstPattern = book().mill.pattern
    else if (!practice) assert.notDeepEqual(book().mill.pattern, firstPattern)
    const budget = availableSeconds(book())
    controls(0, 0, 75)
    assert.equal(availableSeconds(book()), budget)
    controls(0, 0, 5, true)
    for (let i = 0; i < 3; i++) {
      const { pattern } = book().mill
      if (i) controls(-1, -pattern[i - 1], 41)
      controls(-1, 0, i ? 83 : 52)
      controls(0, 0, 70)
      controls(0, 0, 70, true)
      assert.equal(book().mill.stage, 'loaded')
      if (!rack && !i) {
        controls(0, 0, 1, false, true)
        assert.ok(!book().mill.operating)
        const previous = JSON.stringify(book())
        session.save()
        session = summerSession(store)
        assert.equal(JSON.stringify(book()), previous)
        controls(0, 0, 1, true)
        assert.ok(book().mill.operating)
      }
      controls(1, pattern[i], 49)
      controls(1, 0, rack ? 96 : 98)
      controls(0, 0, 80)
      controls(0, 0, 75, true)
      assert.equal(book().mill.placed, i + 1)
      const paid = Math.min(2, rack + Number(i === 2))
      assert.equal(session.flight.day.earnings, paid ? paid * orderPrice.rack + straightStackBonus : 0)
      assert.equal(balance(session.flight.day), session.flight.day.morning.balance)
    }
    controls(0, 0, 170)
    session.save()
    session = summerSession(store)
    assert.ok(!book().mill.operating)
    assert.equal(book().racks, Math.min(2, rack + 1))
    if (practice) assert.equal(availableSeconds(book()), budget)
    else {
      assert.equal(book().receipts[rack].rack, rack)
      assert.ok(book().receipts[rack].accuracy > 70)
      assert.equal(book().receipts[rack].accuracy >= 90, rack === 0)
    }
  }
  assert.ok(!session.board(order))
  assert.equal(session.flight.engine.fuel, 0)
  assert.equal(statement(session.flight.day).receipt.share, 0)
  assert.equal(book().receipts.length, 2)
  session.restart()
  assert.equal(session.flight.day.earnings, 0)
  assert.equal(book().racks, 0)
})

test('a reservation follows the pilot inside and only the operator side can start the clock', () => {
  const { f, s } = day(1)
  assert.ok(s.board({ order: 'rack', acceptRisk: true }))
  const book = f.day.shift.orders
  const p = f.pilot
  const use = { ...neutral(), interact: true }
  for (const spot of [
    { x: -8, y: -72, z: 0 }, // former outdoor trigger at the loading shutter
    { ...millDoor, y: millDoor.y + 1 },
    { ...operatorSpot, z: riverside.sawmill.h },
    { ...controls, y: controls.y - .91, z: sill },
  ]) {
    Object.assign(p, spot, { mode: 'walking', focus: 1 })
    f.rooms.resume(f, 0)
    stand(p)
    assert.ok(!atControls(f))
    assert.equal(shiftMark(f).label, inMill(f) ? 'Crane controls' : 'Mill entrance')
    if (inMill(f)) assert.equal(jobGoal(f, millDoor), undefined)
    else assert.equal(jobGoal(f, millDoor).door, riverside.sawmill.lot)
    s.tick(use, 0)
    assert.ok(!book.started && !book.mill.operating)
  }
  enter(f)
  assert.equal(shiftMark(f).label, 'Crane controls')
  p.x -= .85
  stand(p)
  s.tick(neutral(), 0)
  assert.ok(!book.started)
  s.tick(use, 0)
  assert.ok(book.started && book.mill.operating)
  assert.ok(Math.abs(p.x - operatorSpot.x) > .7, 'step up to the levers without teleporting')
  for (let i = 0; i < 90; i++) s.tick(neutral(), 0)
  assert.ok(Math.hypot(p.x - operatorSpot.x, p.y - operatorSpot.y) < .02)
  assert.equal(book.ticks, 90)
})

test('a legacy save at the shutter keeps the load and releases the switch until the pilot walks inside', () => {
  const { f, s, store } = day(1)
  assert.ok(s.board({ order: 'rack', acceptRisk: true }))
  Object.assign(f.pilot, { mode: 'walking', x: -8, y: -72, z: 0, focus: 1 })
  f.rooms.resume(f, 0)
  stand(f.pilot)
  const book = f.day.shift.orders
  Object.assign(book, { ticks: 71, started: true })
  Object.assign(book.mill, { operating: true, stage: 'loaded', placed: 1, x: 2.47, helperX: -.4 })
  s.save()
  const next = summerSession(store)
  const restored = next.flight.day.shift.orders
  assert.equal(restored.mill.operating, false)
  assert.equal(restored.ticks, 71)
  assert.equal(restored.mill.placed, 1)
  assert.equal(restored.mill.x, 2.47)
  assert.equal(shiftMark(next.flight).label, 'Mill entrance')
  enter(next.flight)
  next.tick({ ...neutral(), action: true }, 0)
  assert.ok(restored.mill.operating)
  assert.equal(restored.mill.stage, 'loaded')
})

test('local orders require the switches and send the real sawyer to his mark and back', () => {
  const { f, s, store } = day(1)
  const start = { crane: 'paid', acceptRisk: false }
  assert.equal(s.board(start), false)
  enter(f)
  assert.equal(s.board(start), true)
  assert.equal(s.board(start), false)
  const resumed = summerSession(store)
  const flight = resumed.flight
  assert.ok(flight.day.shift.orders.mill.operating && atControls(flight))
  const leon = flight.staff.find(a => a.profile.id === 'leon')
  for (let i = 0; i < 600; i++) resumed.tick(neutral(), 0)
  assert.equal(leon.trip.period, 'mill')
  assert.equal(leon.trip.inside, riverside.sawmill.lot)
  assert.equal(leon.trip.next, leon.trip.path.length)
  assert.equal(leon.y, riverside.sawmill.y + safetyLine)
  resumed.tick({ ...neutral(), walk: { x: 0, y: 0, drop: true } }, 0)
  assert.equal(resumed.board('release'), true)
  for (let i = 0; i < 60; i++) resumed.tick(neutral(), 0)
  assert.notEqual(leon.trip.period, 'mill')
})

test('free flight uses the same operator mat without creating a paid order', () => {
  const f = initialFlight(undefined, 0, true)
  f.rooms = cottageRooms()
  enter(f)
  step(f, { ...neutral(), interact: true })
  const lift = f.practiceMill
  assert.ok(lift.operating)
  for (let i = 0; i < 60; i++) step(f, { ...neutral(), walk: { x: -1, y: 0 } })
  assert.ok(lift.x < -3 && atControls(f))
  step(f, { ...neutral(), walk: { x: 0, y: 0, drop: true } })
  assert.equal(lift.operating, false)
  step(f, { ...neutral(), interact: true })
  assert.ok(lift.operating)
  assert.equal(f.day, undefined)
  const leon = f.staff.find(a => a.profile.id === 'leon')
  for (let i = 0; i < 420; i++) step(f, neutral())
  assert.equal(leon.trip.period, 'mill')
  step(f, { ...neutral(), walk: { x: 0, y: 0, drop: true } })
  Object.assign(f.pilot, millDoor, { y: millDoor.y + 1.5 })
  f.rooms.resume(f, 0)
  stand(f.pilot)
  step(f, neutral())
  assert.notEqual(leon.trip.period, 'mill')
})

test('Leon rejoins the widened mill aisle even when the saved walk has the same number of turns', () => {
  const lot = riverside.sawmill.lot
  const room = walkAt(lot)(0)
  for (const walking of [false, true]) {
    const { f, s, store } = day(2)
    if (walking) {
      enter(f)
      assert.ok(s.board({ crane: 'paid', acceptRisk: true }))
      for (let i = 0; i < 70; i++) s.tick(neutral(), 0)
    }
    s.save()
    const saved = JSON.parse(store.data)
    const old = saved.state.staff.find(a => a.id === 'leon')
    const rollers = { x: lot.x + 2.6, y: lot.y - 3.45 }
    if (walking) {
      Object.assign(old.stops[0], rollers)
      Object.assign(old, { x: lot.x + 1.5, y: lot.y - 1.07 })
    } else Object.assign(old, rollers)
    assert.ok(!room.clear(local(lot, old.x, old.y)))
    store.data = JSON.stringify(saved)
    const resumed = summerSession(store)
    const leon = resumed.flight.staff.find(a => a.profile.id === 'leon')
    assert.ok(!resumed.warning && !resumed.problem)
    assert.equal(leon.trip.path.length, old.routeSize)
    assert.ok(room.clear(local(lot, leon.x, leon.y)))
    if (!walking) {
      enter(resumed.flight)
      assert.ok(resumed.board({ crane: 'paid', acceptRisk: true }))
    }
    for (let i = 0; i < 400; i++) resumed.tick(neutral(), 0)
    assert.equal(leon.trip.period, 'mill')
    assert.equal(leon.y, lot.y + safetyLine)
  }
})

test('a previous floor save under the new desk, north rack or rollers has a walkable way out', () => {
  const lot = riverside.sawmill.lot
  const nav = walkAt(lot)(0)
  const destination = local(lot, operatorSpot.x, operatorSpot.y)
  for (const prop of bayFloor.props.filter(p => ['craneDesk', 'sortingBay', 'skids', 'rollers'].includes(p.item))) {
    const { f, s, store } = day(1)
    enter(f)
    Object.assign(f.pilot, { x: lot.x + prop.x, y: lot.y + prop.y })
    s.save()
    const restored = summerSession(store).flight
    assert.ok(inMill(restored))
    const q = local(lot, restored.pilot.x, restored.pilot.y)
    assert.ok(nav.clear(q) && nav.route(q, destination, .15).length, prop.item)
  }
})

test('when an emergency interrupts a lift, the operator is free to leave and no more order time passes', () => {
  const { f, s } = day(2)
  enter(f)
  assert.ok(s.board({ crane: 'paid', acceptRisk: true }))
  const book = f.day.shift.orders
  Object.assign(book.mill, { stage: 'loaded', placed: 1 })
  s.tick(neutral(), 0)
  const before = book.ticks
  f.time += 46
  s.tick(neutral(), 0)
  assert.ok(!book.mill.operating)
  assert.equal(book.mill.stage, 'loaded')
  assert.equal(book.mill.placed, 1)
  s.tick({ ...neutral(), interact: true }, 0)
  assert.ok(!book.mill.operating)
  assert.equal(book.ticks, before)
})

test('a night visit leaves Leon at dinner with the crane and both booking routes closed', () => {
  const { f, s } = day(1)
  enter(f)
  const leon = f.staff.find(a => a.profile.id === 'leon')
  f.staff = [leon]
  f.day.dusk = f.time
  for (let i = 0; i < 60 * 600 && leon.trip.motion !== 'eat'; i++) {
    f.time += dt
    updateStaff(f, dt)
  }
  assert.equal(leon.trip.motion, 'eat')
  assert.ok(inMill(f))
  assert.equal(millDesk(f), undefined)
  assert.ok(!s.board({ crane: 'practice', acceptRisk: false }))
  assert.ok(!s.board({ crane: 'paid', acceptRisk: true }))
  assert.ok(!s.board({ practice: 'rack' }))
  assert.ok(!s.board({ order: 'rack', acceptRisk: true }))
  s.tick({ ...neutral(), interact: true }, 0)
  assert.equal(f.day.shift.orders.mill, undefined)
  assert.equal(f.day.shift.orders.ticks, 0)
  assert.ok(s.board({ practice: 'tents' }))
  assert.equal(leon.trip.period, 'evening')
  assert.equal(leon.trip.motion, 'eat')
})

test('the last paid rack can finish before night duty and an old night practice save releases the crane', () => {
  const { f, s } = day(3)
  enter(f)
  assert.ok(s.board({ crane: 'paid', acceptRisk: true }))
  f.time = 750
  f.day.shift.late = true
  s.tick(neutral(), 0)
  assert.equal(f.day.dusk, null)
  assert.ok(f.day.shift.orders.mill.operating)
  assert.ok(s.board('release'))
  s.tick(neutral(), 0)
  assert.ok(f.day.dusk !== null)

  const practice = day(1)
  enter(practice.f)
  assert.ok(practice.s.board({ crane: 'practice', acceptRisk: false }))
  practice.f.day.dusk = practice.f.time
  practice.f.time += 100
  practice.s.tick(neutral(), 0)
  assert.equal(practice.f.day.shift.orders.active, undefined)
  assert.equal(practice.f.day.shift.orders.mill, undefined)
})

test('off the clock, a retake can improve a photo but never sell it twice or compete with a paid order', () => {
  const { s, store, f } = day()
  assert.ok(s.board({ practice: 'tents' }))
  assert.ok(s.board('release'))
  assert.deepEqual(f.day.shift.orders.retired, [])
  assert.ok(s.board({ order: 'photos', acceptRisk: true }))
  assert.ok(!s.board({ practice: 'rack' }))
  for (const id of ['lookout', 'dam']) {
    centre(f, id, -.2, subjects[id].height * .45)
    for (let i = 0; i < 146; i++) s.tick({ ...neutral(), camera: i === 0 }, 0)
  }
  const book = f.day.shift.orders
  const first = book.prints[0].score
  assert.equal(book.prints.length, 2)
  book.ticks = closing * 60
  assert.ok(!s.board({ order: 'angle', acceptRisk: true }))
  for (const [id, distance] of [['lookout', undefined], ['lookout', 22], ['tents', undefined]]) {
    assert.ok(s.board({ practice: id }))
    centre(f, id, -.2, distance)
    for (let i = 0; i < 146; i++) s.tick({ ...neutral(), camera: i === 0 }, 0)
    assert.equal(book.proof.id, id)
    assert.ok(book.prints[0].score > first)
    assert.equal(book.prints.length, 2)
    assert.ok(!book.active)
  }
  s.save()
  const again = summerSession(store).flight.day
  assert.equal(again.earnings, orderPrice.photos)
  assert.equal(again.shift.orders.proof.id, 'tents')
  assert.equal(again.shift.orders.receipts.length, 1)
  assert.equal(again.shift.orders.ticks, closing * 60)
})

test('quotes show the actual time left for each order and for the customer who is already waiting', () => {
  const { f } = day()
  const book = f.day.shift.orders
  assert.match(riskWarning(f.day), /Sylvie.*\$48.*2m 30s/)
  book.ticks = (patience - 9) * 60 + 7
  assert.match(riskWarning(f.day), /Sylvie.*\$48.*another 9s/)
  book.ticks = (closing - 71) * 60
  assert.match(orderBlock(f, 'photos'), /1m 30s/)
  assert.equal(orderBlock(f, 'rack'), '')
  assert.match(riskWarning(f.day), /1m 11s.*Sylvie.*cancel.*night/)
  book.ticks = (closing - 59) * 60
  assert.match(orderBlock(f, 'rack'), /at least 1m /)
})

test('tracking a booking does not lose the extra route or pause the clock. Risk has a warning in the tools', () => {
  const { s, f, store } = day()
  const book = f.day.shift.orders
  assert.ok(s.board({ order: 'rack', acceptRisk: true }))
  assert.equal(shiftMark(f).label, 'Mill entrance')
  assert.ok(s.board(0))
  assert.equal(shiftMark(f), undefined)
  assert.ok(s.board('follow-extra'))
  assert.equal(shiftMark(f).label, 'Mill entrance')
  enter(f)
  s.tick({ ...neutral(), interact: true }, 0)
  book.ticks = (patience - 30) * 60 - 1
  s.tick(neutral(), 0)
  assert.match(book.alert.message, /Sylvie.*30s/)
  book.ticks = patience * 60 - 1
  s.tick(neutral(), 0)
  assert.match(book.alert.message, /Sylvie.*\$48/)
  assert.ok(s.board('release'))
  assert.ok(!s.board({ order: 'rack', acceptRisk: false }))
  assert.ok(s.board({ order: 'rack', acceptRisk: true }))
  s.tick({ ...neutral(), interact: true }, 0)
  book.ticks = (closing - 30) * 60 - 1
  s.tick(neutral(), 0)
  assert.match(book.alert.message, /may cancel in 30s/)
  s.save()
  const resumed = summerSession(store)
  const orders = resumed.flight.day.shift.orders
  orders.ticks = closing * 60 - 1
  resumed.tick(neutral(), 0)
  assert.match(orders.alert.message, /Sylvie cancelled.*Night duty/)
  assert.ok(resumed.flight.day.shift.late)
  assert.equal(resumed.flight.day.jobs[0].closed, 'cancelled')
})

test('an emergency suspends the camera and prevents starting an unrelated trip or practice', () => {
  const { s, f } = day(2)
  assert.ok(s.board({ practice: 'lookout' }))
  f.time += 46
  s.tick(neutral(), 0)
  assert.ok(!s.board(0))
  assert.ok(!s.board('follow-extra'))
  assert.ok(!s.board('release'))
  assert.equal(f.day.shift.orders.active, 'photos')
  assert.ok(s.board(1))
  assert.equal(f.day.jobs[1].rescue.stage, 'search')
})
