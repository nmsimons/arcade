import assert from 'node:assert/strict'
import test from 'node:test'
import { practiceSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { basis } from '../src/games/chopperValley/aircraft.ts'
import { cockpitPose } from '../src/games/chopperValley/cabin.ts'
import { carryPose } from '../src/games/chopperValley/carryPose.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { pilotId } from '../src/games/chopperValley/pilot.ts'
import { drawRescueCollar, fitCollar, suspendedPose } from '../src/games/chopperValley/rescueWinchModel.ts'
import { handleMark } from '../src/games/chopperValley/boarding.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { landing, trail } from '../src/games/chopperValley/canyon.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { dt, hoverLever, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { chimneyEdges, chimneyShoulder, rappelEdge, rimPoint } from '../src/games/chopperValley/chimney.ts'
import { readyToWake } from '../src/games/chopperValley/fall.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { helicopter, LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { onFoot } from '../src/games/chopperValley/input.ts'
import { chartRoute } from '../src/games/chopperValley/heldChart.ts'
import { jobGoal, jobHint, jobSites, jobSite, jobVia, order, waypoint } from '../src/games/chopperValley/jobs.ts'
import { eastShelf, mineClear, mineFloor, mineHeight, mineHint, mineLadder, mineSign, mineClimb, upperPitch, chimney, chimneyHover, hookSpot, haulRoute, overChimney, refuge } from '../src/games/chopperValley/mine.ts'
import { canyonSide, gallerySide, mineExposure } from '../src/games/chopperValley/mineDoor.ts'
import { inStream } from '../src/games/chopperValley/mineWater.ts'
import { chimneyExposure, chimneyWindow } from '../src/games/chopperValley/mineView.ts'
import { inverseFocal } from '../src/games/chopperValley/visibility.ts'
import { behind, doorwayView, eyeView, footCamera, framing, groundFollow, orbitPilot } from '../src/games/chopperValley/view.ts'
import { mineModel } from '../src/games/chopperValley/mineModel.ts'
import { moonLamps } from '../src/games/chopperValley/moonlight.ts'
import { surfaceHeight, surfaceOrigin, surfaceWidth } from '../src/games/chopperValley/surface.ts'
import { atLine, chimneyTarget, hanging, lineLength, rig } from '../src/games/chopperValley/rappel.ts'
import { atWinch, cableHead, collarFit, embrace, fitTime, lineClip, loadDelay, winchSite, winchStandOff } from '../src/games/chopperValley/rescueWinch.ts'
import { rescueHint } from '../src/games/chopperValley/rescue.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { nearLine, surface } from '../src/games/chopperValley/traversal.ts'
import { ground, obstruction, pads, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'

function route(session, store) {
  let f = session.flight, p = f.pilot
  function tick(n, walk = {}, input = {}) {
    for (let i = 0; i < n; i++) {
      session.tick({ ...neutral(), walk: { x: 0, y: 0, climb: 0, across: 0, ...walk }, ...input }, 0)
      assert.ok(!f.crash && !f.fall && !f.stopped, f.crash?.reason ?? f.stopped)
    }
  }
  const use = () => tick(1, {}, { interact: true })
  function go(x, y, pace = .5) {
    for (let i = 0; Math.hypot(x - p.x, y - p.y) >= .16; i++) {
      assert.ok(i < 1600, 'Blocked heading to ' + [x, y] + ' near ' + [p.x, p.y, p.z])
      const d = Math.hypot(x - p.x, y - p.y)
      const speed = Math.min(pace, Math.max(.12, d * .53)) / d
      tick(1, { x: (x - p.x) * speed, y: (y - p.y) * speed })
    }
    tick(23)
  }
  function reload() {
    const prior = f
    session.save()
    session = workingSession(store)
    assert.ok(session.resumed)
    assert.equal(session.warning, '')
    f = session.flight
    p = f.pilot
    assert.equal(p.travel.mode, prior.pilot.travel.mode)
    assert.deepEqual(f.mine, prior.mine)
    assert.equal(p.floor === mineFloor, f.mine.inside)
    for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(p[axis] - prior.pilot[axis]) < .001)
    const people = [...f.staff, f.rider?.person, f.carry?.person].filter(a => a?.profile.id === 'sam')
    const assigned = prior.day.jobs.some(j => j.rescue?.call === 'mine')
    assert.equal(people.length, assigned ? 1 : 0)
    if (assigned) assert.equal(people[0].injury.kind, 'leg')
    assert.equal(f.carry?.move?.kind, prior.carry?.move?.kind)
  }
  function ascend(z) {
    const seen = new Set()
    for (let i = 0; i < 1100; i++) {
      tick(1, { y: .69, climb: 1, jump: i >= 12 && i < 59 })
      seen.add(p.travel.mode)
      if (i > 55 && p.travel.mode === 'ground' && p.z >= z - .02) break
    }
    assert.ok(seen.has('climb') && seen.has('mantle'))
    assert.equal(p.travel.mode, 'ground')
    assert.ok(Math.abs(p.z - z) < .02)
    tick(19)
  }
  function reachRim() {
    go(mineClimb.x, mineClimb.y - 3)
    ascend(upperPitch.z)
    go(upperPitch.x, upperPitch.y - 3)
    ascend(chimney.z)
    go(chimney.x, chimney.y - .44)
    assert.match(mineHint(f, 'E'), /Q .*Rappel/)
  }
  function enter() {
    reachRim()
    tick(1, { drop: true })
    tick(116)
    assert.equal(p.travel.mode, 'hang')
    tick(114, { climb: -1 })
    assert.equal(p.travel.mode, 'abseil')
    assert.ok(p.z > 18 && p.z < 24 && !f.mine.inside)
    if (store) reload()
    tick(166, { climb: -1 })
    assert.ok(f.mine.inside && p.floor === mineFloor)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.z, chimney.floor)
    assert.ok(Math.abs(p.x - chimney.inside.x) < .3)
    tick(23)
  }
  function descend() {
    use()
    tick(95, { climb: -1 })
    assert.equal(p.travel.mode, 'ladder')
    assert.ok(p.z < 13 && p.z > 9)
    if (store) reload()
    tick(170, { climb: -1 })
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.z, 9)
  }
  function rappelIn() {
    tick(15)
    const direct = chimneyTarget(f).site === 'gallery'
    use()
    tick(206)
    const line = p.rappel, rope = line.tail
    if (direct) {
      tick(555, { climb: -1 })
    } else {
      tick(265, { climb: -1 })
      tick(23)
      assert.equal(p.z, chimney.z)
      assert.equal(p.rappel, line)
      tick(1, { drop: true })
      tick(362, { climb: -1 })
    }
    tick(25)
    assert.equal(p.z, chimney.floor)
    assert.ok(f.mine.inside && winchSite(f)?.shaft)
    assert.equal(f.mine.hoist, line)
    assert.equal(line.tail, rope)
    if (direct) assert.ok(atLine(f))
  }
  function throughHollow() {
    for (const point of haulRoute.slice(1, 5)) go(point.x, point.y)
    assert.equal(p.z, 9)
    assert.equal(p.travel.mode, 'ground')
  }
  function toFalls() {
    throughHollow()
    go(1389, 27)
  }
  function findSam() {
    toFalls()
    go(1396, 29.25)
    go(refuge.x - 1.52, refuge.y)
    assert.equal(rescueHint(f, false), 'E  Carry Sam')
    assert.equal(waypoint(f).label, 'Sam')
  }
  function carryBack() {
    use()
    tick(191)
    assert.equal(f.carry.person.profile.id, 'sam')
    for (const point of haulRoute.slice(0, -1).reverse()) {
      go(point.x, point.y)
      assert.equal(p.travel.mode, 'ground')
      assert.ok(f.carry && !f.carry.move && !f.carry.winch)
      assert.ok(Math.abs(p.z - point.z) < .1)
    }
  }
  function until(check, controls = {}, limit = 1050) {
    for (let i = 0; i < limit && !check(); i++) tick(1, controls)
    assert.ok(check(), 'Timed out at ' + [p.x, p.y, p.z, p.travel.mode, f.carry?.winch?.phase])
  }
  return { tick, use, go, reload, reachRim, enter, descend, rappelIn, throughHollow, toFalls,
    findSam, carryBack, until, state: () => f }
}

// Fly with the normal pedal, cyclic and collective inputs. No repositioning
// between the approach, the climb out of the gorge and the hospital cot.
function fly(f, tick, x, y, z, yaw, landing = false, radius = 1.1) {
  const limit = (v, max) => Math.min(max, Math.max(-max, v))
  for (let i = 0; i < 1800; i++) {
    const gap = Math.hypot(x - f.x, y - f.y)
    const turn = Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw))
    const pedal = limit(turn * 2 - .32 * f.yawRate, 1)
    const speed = Math.min(.63, 13 / Math.max(gap, .01))
    const dx = limit(((x - f.x) * speed - f.vx) * .31, .74)
    const dy = limit(((y - f.y) * speed - f.vy) * .31, .74)
    const forward = limit(dx * Math.cos(f.yaw) + dy * Math.sin(f.yaw), .68)
    const right = limit(-dx * Math.sin(f.yaw) + dy * Math.cos(f.yaw), .65)
    const vz = limit((z - f.z) * .7, landing && f.z < z + 8 ? 1.2 : 5)
    const trim = hoverLever(f.riders.length) - .04 * f.cushion + .07 * (forward ** 2 + right ** 2)
    const collectiveTarget = Math.max(0, Math.min(1, trim + (vz - f.vz) * .12 + vz * .04))
    tick(6, {}, { pedal, forward, right, collectiveTarget })
    if (landing ? f.grounded : gap < radius && Math.abs(f.z - z) < .7) return
  }
  assert.fail('Could not reach ' + [x, y, z])
}

test('The Old Workings runs from the east shelf to a chimney hoist and pays only at Sal’s cot', () => {
  const { state, tick, go, use, rappelIn, findSam, carryBack, until } = route(practiceSession('mine'))
  const f = state(), job = f.day.jobs[f.day.selected]
  assert.equal(job.id, 'old-workings')
  assert.equal(jobVia(f), chimneyHover)
  assert.equal(jobGoal(f, jobSites()[jobSite(f)], jobVia(f)).site, chimneyHover)
  assert.deepEqual(chartRoute(f).stops.map(t => t.name), ['Chimney', 'Riverside'])
  tick(1, {}, { toggleHover: true })
  fly(f, tick, f.x, f.y, 51, 0)
  fly(f, tick, chimney.x + .63, chimney.y - .46 - f.pilot.side * 1.86, 47, 0, false, .23)
  tick(1, {}, { toggleHover: true })
  tick(44)
  assert.equal(chimneyTarget(f).site, 'rim')
  rappelIn()
  assert.equal(waypoint(f).label, 'Rock slope')
  assert.deepEqual(jobGoal(f, chimneyHover).site, waypoint(f))
  findSam()
  assert.ok(job.rescue.found)
  carryBack()
  assert.equal(waypoint(f).label, 'Hoist')
  assert.deepEqual(jobGoal(f, chimneyHover).site, waypoint(f))
  assert.match(rescueHint(f, false), /E  Hoist Sam/)
  assert.ok(atWinch(f))
  use()
  until(() => f.pilot.travel.mode === 'hoist')
  assert.equal(f.pilot.z, chimney.floor)
  assert.ok(Math.abs(f.x - chimney.x - .63) < .5)
  assert.ok(Math.abs(f.y + 1.86 * f.pilot.side - chimney.y - 2.5) < .5)
  assert.equal(job.paid, false)
  until(() => f.carry?.winch?.phase === 'board', { climb: 1 })
  assert.ok(!f.rider && !job.aboard)
  assert.equal(f.carry.move.kind, 'load')
  until(() => f.pilot.mode === 'seated')
  assert.ok(f.rider.assisted && !f.carry && !f.mine.hoist && !f.pilot.rappel && f.autoHover)
  assert.equal(f.rider.person.profile.id, 'sam')
  assert.equal(job.rescue.stage, 'pickup')
  assert.match(jobHint(f, job), /Riverside/)
  assert.equal(f.day.earnings, 0)
  tick(1, {}, { toggleHover: true })
  fly(f, tick, 1287, 2, 105, Math.PI)
  function stepOut() {
    tick(42, {}, { collectiveTarget: 0 })
    tick(1, {}, { power: true })
    tick(96)
    use()
    tick(205)
    assert.equal(f.pilot.mode, 'walking')
  }
  assert.ok(job.aboard && !job.paid)
  fly(f, tick, 0, 0, 105, Math.PI)
  fly(f, tick, 0, 0, 8, -Math.PI / 2)
  fly(f, tick, 0, 0, -.5, -Math.PI / 2, true)
  stepOut()
  const door = handleMark(f, f.rider.side)
  go(door.x, door.y)
  use()
  tick(255)
  assert.equal(job.rescue.stage, 'escort')
  go(f.x + 3.65, f.y + 1)
  go(f.x + 3.65, f.y + 6)
  go(3.5, 10)
  for (const [u, v] of [[0, 6.57], [0, 4], [0, -2.77], [-3.21, -3.06]]) {
    const { x, y } = worldPoint(riverside.surgery.lot, u, v)
    go(x, y, .36)
  }
  assert.equal(rescueHint(f, false), 'E  Hand over to Sal')
  assert.equal(f.day.earnings, 0)
  use()
  tick(365)
  assert.equal(f.staff.find(a => a.profile.id === 'sam').trip.motion, 'cot')
  assert.equal(job.rescue.stage, 'treated')
  assert.ok(job.paid)
  assert.equal(f.day.earnings, order(job).fare)
})

function savedPractice(name = 'mine-rim') {
  const start = practiceSession(name).flight
  let value = JSON.stringify({ morning: start.day.morning })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const session = workingSession(store)
  Object.assign(session.flight, start)
  session.save()
  return { ...route(session, store), saved: () => JSON.parse(value) }
}

test('the helmet lamp opens, warms up at rest and folds away as the solo pilot returns to daylight', () => {
  const { state, tick, use, until, reload } = savedPractice('mine-chimney')
  const mesh = new LiveMesh()
  function lamp() {
    const f = state()
    helicopter(f.mine.inside ? f : gallerySide(f), 0, undefined, mesh)
    return mesh.headlamp
  }
  tick(30)
  use()
  tick(201)
  assert.equal(lamp(), undefined)
  until(() => !!state().mine.headlamp, { climb: -1 })
  assert.equal(lamp().power, 0)
  tick(17)
  const half = lamp(), height = state().pilot.z
  assert.ok(half.power > 0 && half.power < 1)
  reload()
  assert.deepEqual(lamp(), half)
  tick(24)
  assert.equal(state().pilot.z, height)
  const lit = lamp()
  assert.equal(lit.power, 1)
  assert.ok(lit.target[2] - lit.origin[2] > half.target[2] - half.origin[2] + .3)
  until(() => state().mine.inside, { climb: -1 })
  tick(30)
  assert.equal(lamp().power, 1)
  use()
  until(() => state().pilot.travel.mode === 'rappel')
  tick(17, { climb: 1 })
  const line = state().pilot.rappel
  assert.equal(state().pilot.z, chimney.floor)
  assert.ok(line.fastening > 0 && line.fastening < 1)
  reload()
  assert.equal(state().pilot.rappel.fastening, line.fastening)
  assert.equal(lamp().power, 1)
  until(() => state().mine.headlamp < 1, { climb: 1 })
  tick(10, { climb: 1 })
  assert.ok(lamp().power > 0 && lamp().power < 1)
  tick(21, { climb: 1 })
  assert.equal(lamp(), undefined)
  assert.ok(state().pilot.z < chimney.z)
})

test('the rim approach can brake, lower, cancel and resume with one line and one Sam', () => {
  const { state, tick, use, reload, rappelIn, findSam, carryBack, until, saved } = savedPractice()
  const home = { ...state().hoverAnchor }
  const winch = () => state().carry?.winch
  const pilot = () => state().pilot
  rappelIn()
  findSam()
  carryBack()
  reload()
  use()
  until(() => winch()?.phase === 'clip')
  tick(58)
  reload()
  tick(1, { drop: true })
  until(() => !winch())
  assert.deepEqual(state().hoverAnchor, home)
  assert.ok(atWinch(state()) && state().carry)
  // Reverse while the same end is still paying out past the rim.
  const line = state().mine.hoist, cable = line.tail
  const rimLength = cable.length
  use()
  until(() => winch()?.phase === 'clip' && fitTime(winch()) > -.8)
  const length = cable.length
  assert.ok(length > rimLength + 10 && state().mine.hoist.tail === cable)
  tick(1, { drop: true })
  tick(18)
  assert.equal(winch().phase, 'unclip')
  assert.ok(state().mine.hoist.tail === cable && cable.length < length - 1)
  until(() => !winch())
  assert.equal(state().mine.hoist, line)
  assert.equal(line.tail, cable)
  // The aircraft banks while recovering its hover. Compare the deployed
  // length with the current fairlead height, then check the settled run.
  assert.ok(Math.abs(cable.p[0][2] - cable.length - chimney.z) < .2)
  tick(120)
  assert.ok(Math.abs(cable.length - rimLength) < .2)
  assert.ok(state().mine.hoist.tail && atWinch(state()) && state().carry)
  assert.deepEqual(state().hoverAnchor, home)
  use()
  until(() => winch()?.phase === 'ride')
  tick(190, { climb: 1 })
  tick(50)
  const hold = pilot().z
  assert.ok(hold > chimney.floor + 8 && hold < chimney.z)
  assert.ok(inShaft(pilot()))
  function inShaft(p) {
    return overChimney(p.x, p.y) && p.travel.mode === 'hoist' && !state().mine.inside
  }
  reload()
  assert.equal(winch().phase, 'ride')
  assert.equal(pilot().z, hold)
  tick(95, { drop: true, jump: true }, { carry: true })
  assert.ok(inShaft(pilot()))
  assert.equal(pilot().z, hold)
  tick(52, { climb: -1 })
  assert.ok(pilot().z < hold - 1)
  until(() => winch()?.phase === 'unclip', { climb: -1 })
  until(() => !winch())
  assert.deepEqual(state().hoverAnchor, home)
  assert.ok(state().mine.inside && state().mine.hoist && atWinch(state()))
  assert.equal(pilot().z, hookSpot.z)
  reload()
  tick(1, {}, { action: true })
  until(() => winch()?.phase === 'board', { climb: 1 }, 1400)
  tick(62)
  reload()
  assert.equal(winch().phase, 'board')
  assert.equal(state().carry.move.kind, 'load')
  assert.ok(!state().rider)
  until(() => pilot().mode === 'entering')
  reload()
  assert.equal(pilot().mode, 'entering')
  assert.equal(state().rider.person.profile.id, 'sam')
  until(() => pilot().mode === 'seated')
  reload()
  assert.equal(state().riders.length, 1)
  assert.equal(state().rider.person.profile.id, 'sam')
  assert.ok(!state().carry && !state().pilot.rappel && !state().mine.inside)
  const damaged = saved()
  damaged.state.mine.inside = true
  const fallback = workingSession({ getItem: () => JSON.stringify(damaged), setItem: () => {} })
  assert.match(fallback.warning, /morning checkpoint/)
  assert.deepEqual(fallback.flight.mine, { inside: false })
})

// Use the actual head transforms, including the pilot's lean on the step.
// A strap can cut across a face even with both endpoints well clear.
function checkWebbing(f, h, pilot, sam) {
  const p = f.pilot, mesh = new Mesh()
  function head(position, yaw, id, pose, person) {
    let centre, index = 0
    mesh.stamp = function () {
      // The head follows the vest and, on Sam, the hiking pack.
      if (index++ === (person ? 2 : 1)) centre = this.transform([0, 0, .16])
    }
    traveller(mesh, f, position, yaw, id, pose, person)
    return centre
  }
  const heads = [
    head([p.x, p.y, p.z], p.yaw, pilotId, pilot),
    head(sam.position, sam.yaw, 0, sam.pose, f.carry.person),
  ]
  let risers = 0
  mesh.tube = (a, b, r) => {
    if (b[2] - a[2] > .47) risers++
    const d = b.map((v, k) => v - a[k])
    const length = d[0]**2 + d[1]**2 + d[2]**2
    for (const centre of heads) {
      const w = centre.map((v, k) => v - a[k])
      const dot = w[0]*d[0] + w[1]*d[1] + w[2]*d[2]
      const t = Math.max(0, Math.min(1, dot / (length || 1)))
      assert.ok(Math.hypot(...w.map((v, k) => v - d[k]*t)) > .14 + r, 'strap crossed a head')
    }
  }
  drawRescueCollar(mesh, f, h, pilot, sam)
  if (h.phase === 'ride') assert.equal(risers, 2)
}

test('one line takes the pilot down and brings the embracing pair back to the skid', () => {
  const { state, rappelIn, findSam, carryBack, use } = route(practiceSession('mine-chimney'))
  const f = state(), p = f.pilot
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const home = { ...f.hoverAnchor }
  rappelIn()
  const line = f.mine.hoist, r = line.tail
  assert.equal(lineLength, 50)
  findSam()
  carryBack()
  assert.equal(r, line.tail)
  const waiting = r.length
  use()
  let last, slack = 0, taut = 0, stepOn = false, transferred = false
  for (let i = 0; i < 1200 && p.mode !== 'seated'; i++) {
    const h = f.carry?.winch
    const head = r.p[0], hook = r.p[r.n]
    assert.equal(f.mine.hoist ?? p.rappel, line)
    assert.equal(line.tail, r)
    assert.equal(line.guides.path.length, 1)
    assert.deepEqual(f.hoverAnchor, home)
    if (last) assert.ok(distance(last, hook) < .1, 'no jump at the collar, opening or door')
    last = [...hook]
    if (h && h.phase !== 'approach') {
      assert.ok(!h.trim)
      assert.ok(distance(head, cableHead(f, h)) < .001)
      let length = 0
      for (let j = 1; j <= r.n; j++) {
        const [x, y, z] = r.p[j]
        if (z > chimneyShoulder && z < chimney.z) assert.ok(overChimney(x, y))
        length += distance(r.p[j - 1], r.p[j])
      }
      assert.ok(Math.abs(length - r.length) < .005)
      if (h.phase === 'clip') {
        assert.ok(f.mine.inside && length > waiting - 2.5)
        if (fitTime(h) > 1.38) {
          assert.ok(distance(hook, lineClip(f, h)) < .001)
          slack = Math.max(slack, length - distance(head, hook))
        }
      }
      if (h.phase === 'ride' || h.phase === 'board') {
        assert.ok(!f.mine.inside && distance(hook, lineClip(f, h)) < .001)
        assert.equal(r.straight, r.n)
        assert.ok(Math.abs(length - distance(head, hook)) < .001)
        const pilot = suspendedPose(f, h)
        const sam = carryPose(f, pilot, side => cockpitPose(side, 0, false, true).pose)
        fitCollar(f, h, pilot, sam)
        if (h.phase === 'board' || i % 10 === 0) checkWebbing(f, h, pilot, sam)
        if (h.phase === 'ride') {
          assert.equal(embrace(h), 1)
          assert.equal(collarFit(h), 1)
          assert.ok(Math.cos(sam.yaw - p.yaw) < -.99)
          assert.ok(distance(sam.position, [p.x, p.y, p.z]) < .5)
          for (const side of [-1, 1]) {
            assert.ok(sam.pose.hand(side)[0] > .45 && sam.pose.hand(side)[2] > 1.32)
            assert.ok(pilot.hand(side)[0] > .46 && pilot.hand(side)[2] < 1.2)
            assert.ok(sam.pose.foot(side).clearance < .27)
          }
          taut++
        } else if (h.time > .4 && h.time < 1.3) {
          const boot = pilot.foot(h.site.side)
          assert.ok(Math.abs(boot.clearance - .462) < .001)
          assert.ok(Math.abs(winchStandOff(h) - boot.x - 1.166) < .001)
          if (h.time > loadDelay) {
            assert.equal(collarFit(h), 0)
            assert.equal(embrace(h), 0)
            assert.ok(f.carry.move.time > 0)
            stepOn = true
          }
        }
      }
    }
    if (p.mode === 'entering') {
      assert.ok(p.rappel.docked && f.rider.assisted)
      transferred = true
    }
    step(f, { ...neutral(), walk: { x: 0, y: 0, climb: h?.phase === 'ride' ? 1 : 0 } }, 4)
  }
  assert.ok(slack > .08 && taut > 500)
  assert.ok(stepOn && transferred && !p.rappel && p.mode === 'seated')
})

test('the collar releases to a loose end, and hover loss keeps the pair attached until touchdown', () => {
  const { state, tick, use, until, reload, rappelIn, findSam, carryBack } = savedPractice('mine-chimney')
  rappelIn()
  findSam()
  carryBack()
  use()
  until(() => state().carry.winch?.phase === 'clip')
  tick(66)
  reload()
  const f = state(), p = f.pilot, line = f.mine.hoist, rope = line.tail
  const h = f.carry.winch
  assert.ok(h.caught && collarFit(h) > 0 && collarFit(h) < 1)
  const pilot = outdoorPose(p)
  const sam = carryPose(f, pilot, side => cockpitPose(side, 0, false, true).pose)
  fitCollar(f, h, pilot, sam)
  const [x, y, z] = pilot.hand(h.caught.side)
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const glove = [p.x + chimney.x - chimney.inside.x + x * c - y * s,
    p.y + chimney.y - chimney.inside.y + x * s + y * c, p.z + z]
  const tip = () => rope.p[rope.n]
  assert.ok(Math.hypot(...glove.map((v, i) => v - tip()[i])) < .06)
  for (let i = 0; i < 120; i++) {
    const last = [...tip()]
    tick(1, { drop: i === 0 })
    assert.equal(f.mine.hoist.tail, rope)
    assert.equal(line.guides.path.length, 1)
    assert.ok(Math.hypot(...last.map((v, k) => v - tip()[k])) < .14)
  }
  assert.ok(!f.carry.winch && atWinch(f) && rope.held === 0)
  use()
  until(() => p.z > chimney.floor + 2, { climb: 1 })
  f.autoHover = false
  f.hoverAnchor = null
  for (let i = 0; i < 340 && f.carry.winch; i++) {
    assert.equal(p.rappel, line)
    assert.equal(line.tail, rope)
    tick(1, { climb: 1 })
  }
  assert.ok(f.mine.inside && !f.carry.winch && !f.mine.hoist && !p.rappel)
  assert.equal(p.z, chimney.floor)
  assert.equal(f.carry.person.profile.id, 'sam')
})

test('a nearly full payout can hoist a pair from an angled edge in a crosswind', () => {
  const { state, tick, use, go, findSam, carryBack } = route(practiceSession('mine-chimney'))
  const f = state(), p = f.pilot
  // Aim along the south-east facet with the skid just inside the opening.
  const edge = chimneyEdges[8], point = rimPoint(edge.start + edge.length / 2)
  const yaw = f.yaw = point.yaw + Math.PI
  p.side = 1
  f.x = f.hoverAnchor.x = point.x - .05 * Math.cos(point.yaw) + .63 * Math.cos(yaw) + 1.86 * Math.sin(yaw)
  f.y = f.hoverAnchor.y = point.y - .05 * Math.sin(point.yaw) + .63 * Math.sin(yaw) - 1.86 * Math.cos(yaw)
  f.z = chimney.floor + 48.5
  tick(15)
  use()
  tick(206)
  const rope = p.rappel.tail
  tick(710, { climb: -1 })
  tick(25)
  findSam()
  carryBack()
  const site = winchSite(f)
  go(site.x, site.y)
  use()
  for (let i = 0; i < 1320 && p.mode !== 'entering'; i++) {
    const climb = f.carry.winch.phase === 'ride' ? 1 : 0
    step(f, { ...neutral(), walk: { x: 0, y: 0, climb } }, 4)
    assert.equal((f.mine.hoist ?? p.rappel).tail, rope)
    for (let j = 1; j <= rope.n; j++) {
      const a = rope.p[j - 1], b = rope.p[j]
      if (b[2] > chimney.z) continue
      if (b[2] > chimneyShoulder) assert.ok(overChimney(b[0], b[1]))
      if (a[2] > chimney.z) {
        const t = (chimney.z - a[2]) / (b[2] - a[2])
        assert.ok(overChimney(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
      }
    }
  }
  assert.ok(f.rider && p.mode === 'entering')
})

test('the pier and the cabin use the same single-line pickup as the mine', () => {
  for (const name of ['dark-pier', 'dark-bank']) {
    const { state, tick, use, until } = route(practiceSession(name))
    const f = state(), p = f.pilot, rescue = f.day.jobs[f.day.selected].rescue
    const a = f.staff.find(a => a.profile.id === rescue.id)
    f.x = f.hoverAnchor.x = name === 'dark-pier' ? a.x + 1.21 - 1.86 * p.side : a.x - 1.45 + .63
    f.y = f.hoverAnchor.y = name === 'dark-pier' ? a.y - .63 : a.y - 1.86 * p.side
    f.z = a.z + 10
    tick(25)
    use()
    tick(209)
    tick(253, { climb: -1 })
    tick(45)
    assert.equal(p.travel.mode, 'ground')
    assert.match(rescueHint(f, false), /Carry/)
    use()
    tick(212)
    assert.equal(f.carry.person, a)
    const line = p.rappel, rope = line.tail
    assert.ok(atWinch(f) && !atWinch(f).shaft)
    assert.match(rescueHint(f, false), /Hoist/)
    tick(1, {}, { action: true })
    until(() => p.travel.mode === 'hoist')
    assert.equal(p.rappel, line)
    assert.equal(line.tail, rope)
    until(() => p.mode === 'entering', { climb: 1 })
    assert.equal(p.rappel, line)
    assert.equal(line.tail, rope)
    until(() => p.mode === 'seated', { climb: 1 })
    assert.ok(f.autoHover && f.rider.assisted && !f.carry)
    assert.equal(f.rider.person, a)
    assert.equal(rescue.stage, 'pickup')
  }
})

test('the mine is still explorable on foot, but a patient must wait for an aircraft at the chimney', () => {
  const { state, enter, findSam, carryBack, go, tick, use, reload, rappelIn, until } = savedPractice('mine-trail')
  enter()
  findSam()
  carryBack()
  assert.equal(atWinch(state()), undefined)
  use()
  tick(20)
  assert.ok(!state().carry.winch && state().mine.inside)
  assert.match(jobHint(state(), state().day.jobs[state().day.selected]), /Climb out/)
  tick(1, {}, { carry: true })
  tick(150)
  assert.ok(!state().carry)
  reload()
  const sam = state().staff.find(a => a.profile.id === 'sam')
  assert.ok(sam && sam.floor === mineFloor && Math.abs(sam.x - hookSpot.x) < 1)
  assert.equal(waypoint(state()).label, 'Climb')
  go(chimney.inside.x + .54, chimney.inside.y + .82)
  use()
  tick(675, { climb: 1 })
  tick(30)
  assert.ok(!state().mine.inside)
  assert.ok(state().pilot.z >= chimney.z)
  assert.equal(sam.z, chimney.floor)

  // Climb back down both pitches, start the parked aircraft and return
  // without changing the job or relocating either person.
  const f = state(), p = f.pilot
  function descend(ticks) {
    tick(1, { y: -1, drop: true })
    tick(116)
    tick(ticks, { climb: -1 })
    tick(60)
    assert.equal(p.travel.mode, 'ground')
  }
  go(1296, 21.21)
  descend(260)
  go(1292, 17)
  go(1292, 15.21)
  descend(214)
  go(1292, 7)
  go(1288, 5.5)
  go(1286.39, 3.96)
  tick(1, {}, { vehicle: true })
  tick(270)
  assert.equal(p.mode, 'seated')
  assert.equal(jobVia(f), chimneyHover)
  assert.deepEqual(chartRoute(f).stops.map(t => t.name), ['Chimney', 'Riverside'])
  tick(135, {}, { power: true })
  tick(240)
  tick(1, {}, { power: true })
  tick(240)
  fly(f, tick, f.x, f.y, 54, 0)
  fly(f, tick, chimney.x + .63, chimney.y - .46 - p.side * 1.86, 47, 0, false, .23)
  tick(1, {}, { toggleHover: true })
  tick(44)
  rappelIn()
  go(hookSpot.x - .19, hookSpot.y - .55)
  use()
  tick(180)
  assert.equal(f.carry.person, sam)
  use()
  until(() => p.travel.mode === 'hoist')
  until(() => p.mode === 'seated', { climb: 1 })
  assert.equal(f.rider.person, sam)
})

test('the view down the chimney includes the falling rope and the full tail before the pilot crosses the lip', () => {
  const { state, use, tick } = route(practiceSession('mine-chimney'))
  const f = state(), p = f.pilot, mesh = new LiveMesh()
  function lowest() {
    const vertices = helicopter(gallerySide(f), 0, undefined, mesh)
    let z = Infinity
    // The canyon window draws only the part of the gallery before the pilot.
    for (let i = 0; i < mesh.pilotStart; i += 5)
      if (vertices[i + 4] === 27) z = Math.min(z, vertices[i + 2])
    return z
  }
  use()
  assert.equal(lowest(), Infinity)
  tick(120)
  assert.equal(p.mode, 'exiting')
  const tail = p.rappel.tail
  const falling = lowest()
  assert.ok(falling < chimney.z && falling > chimney.floor + 1)
  assert.ok(Math.abs(falling - tail.p[tail.n][2]) < .3)
  tick(90)
  assert.equal(p.travel.mode, 'rappel')
  assert.equal(p.z, p.rappel.top)
  for (let k = 0; k <= 8; k++) {
    assert.ok(p.z > chimney.z)
    assert.ok(Math.abs(lowest() - chimney.floor) < .3)
    if (k < 8) tick(20, { climb: -1 })
  }
})

test('a missed trestle jump has a catch shelf, and the white seam climbs back to the upper level', () => {
  const { state, tick, use, go, descend, enter, toFalls } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  enter()
  go(1357, 11)
  tick(136, { x: 1 })
  tick(100)
  assert.equal(p.z, 11.3)
  assert.match(mineHint(f, 'E'), /either ledge/)
  tick(54, { x: 1, jump: true })
  tick(50)
  assert.ok(p.x > 1368 && p.z === 13)
  assert.equal(surface(f, 1376, 16), undefined)
  go(1375, 11)
  tick(142, { x: 1 })
  assert.ok(p.x < 1380 && p.z === 13, 'the siding has no connection to the upper cavern')
  go(1375, 11)
  tick(29, { x: -1 })
  tick(37, { x: -1, jump: true })
  tick(35)
  go(1358, 11)
  toFalls()
  go(1392, 30)
  go(1410, 29)
  go(1410, 19.7)
  assert.equal(surface(f, 1399, 22), undefined)
  for (const z of [10.3, 11.65, 13]) {
    if (z === 13) {
      go(1410, 9)
      go(1404, 9)
    }
    tick(55, { ...(z === 13 ? { x: -.61 } : { y: -.61 }), jump: true })
    tick(22)
    assert.equal(p.z, z)
  }
  go(1399, 4)
  assert.match(mineHint(f, 'E'), /Quartz grotto/)
  go(1399, 9)
  go(1389, 9)
  go(1389, 16.6)
  descend()
  use()
  tick(251, { climb: 1 })
  assert.ok(p.y < 17 && p.z === 13)
  go(1389, 12)
  assert.equal(waypoint(f).label, 'Ladder')
  assert.equal(p.z, 13)
})

test('the high route needs a rope, allows a brake and haul back, and has no lower walk-in shortcut', () => {
  const { state, reachRim, tick } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  assert.match(mineHint(f, 'E'), /Jump to the holds/)
  reachRim()
  assert.ok(!overChimney(p.x, p.y) && !f.mine.inside && p.travel.mode === 'ground')
  tick(1, { drop: true })
  tick(120)
  assert.equal(p.travel.mode, 'hang')
  assert.match(mineHint(f, 'X'), /Rappel/)
  const reveal = angle => chimneyExposure(framing(f, 0, 960, 576, false, false, angle), p, mineExposure(f))
  assert.equal(reveal(0), 0, 'clear view across the shaft')
  assert.equal(reveal(Math.PI), 1, 'the near wall would hide the pilot')
  const pan = Array.from({ length: 181 }, (_, i) => reveal(i * Math.PI / 180))
  assert.ok(pan.some(x => x > .1 && x < .9))
  assert.ok(pan.every((x, i) => !i || Math.abs(x - pan[i - 1]) < .15))
  tick(86, { climb: -1 })
  tick(55)
  const z = p.z
  tick(60)
  assert.ok(Math.abs(p.z - z) < .001 && p.travel.descent && p.travel.lifeline)
  assert.equal(mineExposure(f), 1)
  tick(1, { drop: true, jump: true })
  assert.equal(p.travel.mode, 'abseil')
  tick(365, { climb: 1 })
  assert.ok(!f.mine.inside && p.travel.mode === 'ground' && p.z === chimney.z)
  assert.equal(mineExposure(f), 0)
  assert.equal(surface(f, chimney.x, chimney.y + .8), chimney.floor)
})

test('a hovering skid either side of the lip leaves room for both boots, even at corners', () => {
  const f = practiceSession('mine-chimney').flight, p = f.pilot
  for (const edge of chimneyEdges) for (const t of [.01, .5, .99]) {
    const lip = rimPoint(edge.start + t * edge.length)
    for (const yaw of [0, 1.95, 3.05]) for (const gap of [-.12, .05, .45, .9]) {
      const x = lip.x + gap * Math.cos(lip.yaw), y = lip.y + gap * Math.sin(lip.yaw)
      f.x = f.hoverAnchor.x = x + .63 * Math.cos(yaw) + p.side * 1.86 * Math.sin(yaw)
      f.y = f.hoverAnchor.y = y + .63 * Math.sin(yaw) - p.side * 1.86 * Math.cos(yaw)
      f.yaw = yaw
      f.z = chimney.floor + 25
      // Let a gust move the aircraft across the lip without changing
      // the intended aim or the pickup point under a settled hover.
      f.x += .16
      f.y -= .16
      const line = rig(f)
      assert.ok(line, 'No hoist near ' + [x, y, yaw])
      assert.deepEqual(chimneyTarget(f), { site: gap < 0 ? 'gallery' : 'rim', gap: 0 })
      if (gap < 0) assert.equal(line.floor, chimney.floor)
      else assert.ok(rappelEdge({ ...line, z: line.floor }))
    }
  }
})

test('the surface hoist stays available through repeated chimney trips in free flight', () => {
  const f = initialFlight(), p = f.pilot
  const { tick, use } = route({ flight: f, tick: input => step(f, input) })
  // Hover so the line under the skid reaches a clear patch by the lip.
  Object.assign(f, { x: chimney.x + .63, y: chimney.y - .76 - p.side * 1.86, z: chimney.z + 14,
    yaw: 0, grounded: false, lever: hoverLever(0), autoHover: true })
  tick(3)
  use()
  tick(230)
  assert.equal(p.travel.mode, 'rappel')
  tick(265, { climb: -1 })
  const hoist = p.rappel
  assert.ok(hoist && !f.day)
  for (let trip = 0; trip < 2; trip++) {
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.rappel, hoist)
    assert.match(mineHint(f, 'E'), /Q .*Rappel/)
    tick(1, { climb: -1, drop: true })
    assert.equal(p.travel.mode, 'lower')
    tick(165, { climb: -1 })
    assert.equal(p.travel.mode, 'abseil')
    tick(245, { climb: -1 })
    tick(30)
    assert.ok(f.mine.inside && p.z === chimney.floor && !p.rappel)
    assert.match(mineHint(f, 'E'), /Climb the chimney/)
    use()
    tick(640, { climb: 1 })
    tick(50)
    assert.ok(!f.mine.inside && p.z === chimney.z && p.rappel === hoist)
  }
  use()
  tick(40)
  assert.equal(p.travel.mode, 'rappel')
  tick(760, { climb: 1 })
  assert.equal(p.mode, 'seated')
  assert.ok(f.autoHover && !p.rappel)
})

test('a first-day flight can use both ropes and resume the trip without a mine dispatch', () => {
  let value = JSON.stringify({ morning: summerMorning(3) })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const session = workingSession(store)
  const { state, tick, use, reload } = route(session, store)
  const f = state()
  tick(161)
  assert.ok(!f.day.jobs.some(j => j.rescue?.call === 'mine'))
  // Start the aircraft above the east shelf in an ordinary save. Fly the
  // entire approach on the controls, including capturing the second hover.
  const { x, y, z, yaw, hoverAnchor, engine, pilot } = practiceSession('mine').flight
  Object.assign(f, { x, y, z, yaw, hoverAnchor, engine, autoHover: true, grounded: false,
    rpm: 1, lever: hoverLever(0), cushion: 0, steadyTime: 1 })
  Object.assign(f.pilot, pilot)
  f.rooms.update(f, dt)
  tick(1, {}, { toggleHover: true })
  fly(f, tick, eastShelf.x, eastShelf.y, 47, 0)
  fly(f, tick, chimney.x + .63, chimney.y - .76 - 1.86 * pilot.side, 47, 0, false, .09)
  tick(1, {}, { toggleHover: true })
  tick(48)
  assert.deepEqual(chimneyTarget(f), { site: 'rim', gap: 0 })
  use()
  tick(225)
  tick(268, { climb: -1 })
  tick(30)
  assert.ok(atLine(f) && rappelEdge(f.pilot))
  tick(1, { drop: true })
  tick(390, { climb: -1 })
  tick(45)
  reload()
  assert.ok(state().mine.inside && state().mine.hoist)
  use()
  tick(673, { climb: 1 })
  tick(40)
  assert.ok(atLine(state()))
  use()
  tick(80)
  tick(820, { climb: 1 })
  assert.equal(state().pilot.mode, 'seated')
  assert.equal(state().day.morning.number, 1)
})

test('reloading underground and on the climbing wall preserves the waiting helicopter line', () => {
  const start = practiceSession('mine-rim').flight
  let value = JSON.stringify({ morning: start.day.morning })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const session = workingSession(store)
  Object.assign(session.flight, start)
  const { state, tick, use, reload } = route(session, store)
  tick(20)
  reload()
  use()
  tick(230)
  tick(278, { climb: -1 })
  tick(65)
  const { x, y } = atLine(state())
  tick(1, { drop: true })
  tick(135)
  tick(330, { climb: -1 })
  tick(65)
  reload()
  assert.ok(state().mine.inside && !state().pilot.rappel)
  assert.equal(state().mine.hoist.x, x)
  use()
  tick(216, { climb: 1 })
  reload()
  assert.equal(state().pilot.travel.mode, 'climb')
  tick(485, { climb: 1 })
  tick(38)
  assert.equal(atLine(state()).y, y)
  use()
  tick(72)
  tick(840, { climb: 1 })
  assert.equal(state().pilot.mode, 'seated')
})

test('a helicopter line paid through the opening reaches the gallery and the same pickup point', () => {
  const { state, tick, use, go } = route(practiceSession('mine-chimney'))
  const f = state(), p = f.pilot
  // Centre the hoist close above the rim.
  f.y = f.hoverAnchor.y = chimney.y + 2.5 - 1.86 * p.side
  f.z = chimney.floor + 25
  tick(15)
  assert.deepEqual(chimneyTarget(f), { site: 'gallery', gap: 0 })
  assert.match(jobHint(f, f.day.jobs[f.day.selected]), /straight into the upper workings/)
  use()
  tick(200)
  assert.match(jobHint(f, f.day.jobs[f.day.selected]), /straight into the upper workings/)
  tick(207, { climb: -1 })
  assert.equal(p.travel.mode, 'rappel')
  assert.equal(mineExposure(f), 1)
  const line = p.rappel, particles = p.rappel.tail
  tick(260, { climb: -1 })
  assert.ok(f.mine.inside && p.z === chimney.floor && f.mine.hoist === line)
  assert.equal(atLine(f)?.floor, chimney.floor)
  assert.equal(canyonSide(f).pilot.rappel, line)
  assert.ok(particles && line.guides)
  assert.equal(line.tail, particles)
  assert.ok(particles.p[particles.n][2] >= chimney.floor)
  const tip = [...particles.p[particles.n]]
  tick(31)
  assert.ok(Math.hypot(...tip.map((x, i) => x - line.tail.p[line.tail.n][i])) > .01)
  const { x, y } = atLine(f)
  go(1357, 11)
  assert.ok(!atLine(f))
  go(x, y)
  use()
  tick(90)
  assert.ok(!f.mine.inside && p.rappel === line && p.travel.mode === 'rappel')
  tick(150, { climb: 1 })
  assert.match(jobHint(f, f.day.jobs[f.day.selected]), /Sam is still in the mine/)
  tick(880, { climb: 1 })
  assert.ok(f.autoHover && p.mode === 'seated')
})

test('the pilot line bears on the chimney lip on descent and ascent in a crosswind', () => {
  const f = practiceSession('mine-chimney').flight, p = f.pilot
  // Put the skid just inside the first edge so the fairlead is over rock.
  f.x = f.hoverAnchor.x = chimney.x + .63
  f.y = f.hoverAnchor.y = chimney.y + .1 - p.side * 1.86
  f.z = chimney.floor + 25
  let down = false, back = false, reached = false
  for (let i = 0; i < 1900; i++) {
    const walk = { x: 0, y: 0, climb: i > 789 ? 1 : i > 216 ? -1 : 0 }
    step(f, { ...neutral(), interact: i === 16 || i === 789, walk }, -4)
    if (f.mine.inside && p.z === chimney.floor) reached = true
    const r = f.mine.hoist ?? p.rappel
    if (!r?.tail) continue
    const body = basis(f.yaw, f.pitch, f.roll)
    const path = r.guides.path.map(q => {
      const [x, y, z] = body(...q)
      return [f.x + x, f.y + y, f.z + 1.45 + z]
    })
    if (path.length > 4 && p.travel.mode === 'rappel') {
      if (reached) back = true
      else down = true
    }
    const pts = [...path.slice(0, -1), ...r.tail.p.slice(0, r.tail.n + 1)]
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k]
      if (b[2] <= chimney.z && b[2] > chimneyShoulder) assert.ok(overChimney(b[0], b[1]))
      if (a[2] > chimney.z && b[2] <= chimney.z) {
        const t = (chimney.z - a[2]) / (b[2] - a[2])
        assert.ok(overChimney(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
      }
    }
  }
  assert.ok(down && reached && back && p.mode === 'seated')
})

test('a gust can blow the pilot line into reach beyond its pickup mark in the gallery', () => {
  const f = practiceSession('mine-chimney').flight, p = f.pilot
  f.y = f.hoverAnchor.y = chimney.y + 2.5 - 1.86 * p.side
  f.z = chimney.floor + 25
  const tick = (walk = {}, interact = false) =>
    step(f, { ...neutral(), interact, walk: { x: 0, y: 0, climb: 0, ...walk } }, -4)
  for (let i = 0; i < 870; i++) tick({ climb: i > 216 && i < 750 ? -1 : 0 }, i === 16)
  assert.ok(f.mine.inside)
  for (let i = 0; i < 21; i++) tick({ x: -.49 })
  for (let i = 0; i < 90; i++) tick()
  const line = f.mine.hoist, tail = line.tail
  assert.ok(p.x < hookSpot.x - 1.3)
  assert.equal(atLine(f)?.tail, tail)
  const tip = () => [...tail.p[tail.n]]
  let gathered = false
  for (let i = 0; i < 130; i++) {
    const a = tip()
    tick({}, i === 0)
    if (line.gather) gathered = true
    assert.ok(Math.hypot(...tip().map((x, k) => x - a[k])) < .36, 'the free end follows the moving hand')
  }
  assert.ok(gathered && !line.gather && p.rappel === line && line.tail === tail)
  assert.equal(p.travel.mode, 'rappel')
})

test('only a landing within the 50 m payout detaches the pilot at the gallery floor', () => {
  for (const drop of [50, 50.01]) {
    const { state, tick, use } = route(practiceSession('mine-chimney'))
    const f = state(), p = f.pilot
    f.z = chimney.floor + drop
    tick(18)
    use()
    tick(196)
    const line = p.rappel
    tick(795, { climb: -1 })
    if (drop === 50) {
      assert.ok(f.mine.inside && atLine(f) && f.mine.hoist === line)
      use()
      tick(63)
    } else {
      // The normal landing tolerance must never release us onto ground
      // that is too far from the chopper to clip back in.
      assert.ok(!f.mine.inside && p.travel.mode === 'rappel')
      assert.equal(p.z, f.z - 50)
      assert.match(jobHint(f, f.day.jobs[f.day.selected]), /Hoist back up/)
    }
    assert.equal(p.rappel, line)
    tick(1020, { climb: 1 })
    assert.equal(p.mode, 'seated')
  }
})

test('swinging into the shaft or a corner keeps the boots inside and leaves the rock within reach', () => {
  for (const keys of [['KeyD'], ['KeyW','KeyD'], ['KeyA','KeyS'], ['KeyA']]) {
    const { state, tick, use } = route(practiceSession('mine-chimney'))
    const f = state(), p = f.pilot, mesh = new Mesh()
    use()
    tick(206)
    tick(264, onFoot(new Set(['KeyS']), 0, undefined, 'rappel'))
    tick(30)
    assert.ok(p.z < chimney.z - 4 && p.z > chimneyShoulder)
    const start = p.z
    const walk = onFoot(new Set(keys), 0, undefined, 'rappel')
    for (let i = 0; i < 140; i++) {
      tick(1, { ...walk, push: i % 49 === 0 ? 1 : 0 })
      const a = p.travel.ride
      assert.ok(Math.abs(p.z - start - a.rise) < .001 && a.rise < .25, 'no hidden swing through rock')
      if (i % 6) continue
      mesh.data.length = 0
      traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, hanging(p))
      for (let j = 0; j < mesh.data.length; j += 5)
        assert.ok(overChimney(mesh.data[j], mesh.data[j+1]), 'pilot crossed a shaft wall')
    }
    assert.match(mineHint(f, 'X'), /Grab rock/)
    use()
    tick(24)
    assert.equal(p.travel.mode, 'climb')
    assert.ok(!p.travel.ride && p.rappel)
  }
})

test('a diagonal pull from the skid can steer and rappel through the rim without clipping it', () => {
  const { state, tick, use } = route(practiceSession('mine-chimney'))
  const f = state(), p = f.pilot
  use()
  tick(206)
  const walk = onFoot(new Set(['KeyD', 'KeyS']), Math.PI / 2, undefined, 'rappel')
  let swung = false
  for (let k = 0; !f.mine.inside; k++) {
    assert.ok(k < 520)
    tick(1, walk)
    if (f.mine.inside) break
    if (Math.hypot(p.x - chimney.x, p.y - chimney.y - 2.5) > 1) swung = true
    if (p.z <= chimney.z) assert.ok(overChimney(p.x, p.y))
    for (const [x,y,z] of p.rappel.tail.p.slice(0, p.rappel.tail.n + 1))
      if (z < chimney.z && z > chimneyShoulder) assert.ok(overChimney(x,y))
  }
  assert.ok(swung && p.z === chimney.floor && atLine(f))
})

test('a higher working hover stops at 50 m and lets the pilot transfer to a nearby chimney wall', () => {
  const { state, tick, use } = route(practiceSession('mine-chimney'))
  const f = state(), p = f.pilot
  f.y = f.hoverAnchor.y = chimney.y + .53 - 1.86 * p.side
  f.z = chimney.floor + 59
  tick(22)
  assert.deepEqual(chimneyTarget(f), { site: 'gallery', gap: 9 })
  assert.match(jobHint(f, f.day.jobs[f.day.selected]), /hover lower/i)
  use()
  tick(214)
  tick(740, { climb: -1 })
  tick(36)
  assert.equal(p.travel.mode, 'rappel')
  assert.ok(Math.abs(p.z - (f.z - 50)) < .04)
  assert.match(mineHint(f, 'X'), /Grab rock/)
  use()
  tick(38)
  assert.equal(p.travel.mode, 'climb')
  tick(341, { climb: -1 })
  assert.ok(f.mine.inside && p.z === chimney.floor && !atLine(f))
})

test('releasing the line high in the chimney falls to the gallery and restarts the day', () => {
  const session = practiceSession('mine-chimney')
  const { state, tick, use } = route(session)
  const f = state(), p = f.pilot
  f.y = f.hoverAnchor.y = chimney.y + .26 - 1.86 * p.side
  f.z = chimney.z + 21
  tick(20)
  use()
  tick(210)
  tick(330, { climb: -1 })
  tick(40)
  tick(36, { drop: true })
  assert.equal(p.travel.mode, 'air')
  assert.ok(p.travel.freeFall && p.z > chimney.floor + 10)
  for (let i = 0; i < 220 && !f.fall; i++) {
    assert.ok(overChimney(p.x, p.y))
    session.tick(neutral(), 0)
  }
  assert.ok(f.fall && f.mine.inside && p.z === chimney.floor)
  for (let i = 0; i < 170; i++) session.tick(neutral(), 0)
  assert.ok(readyToWake(f))
  const retry = session.restart()
  assert.ok(retry.day.dream && !retry.fall && !retry.mine.inside)
})

test('the whole lip accepts a rope on either side of every corner', () => {
  for (const edge of chimneyEdges) for (const offset of [0, .5]) {
    const f = initialFlight(), p = f.pilot
    const { tick } = route({ flight: f, tick: input => step(f, input) })
    const rim = rimPoint(edge.start + edge.length * offset)
    const x = rim.x + .75 * Math.cos(rim.yaw), y = rim.y + .75 * Math.sin(rim.yaw)
    Object.assign(p, { mode: 'walking', x, y, z: ground(x, y), yaw: rim.yaw })
    stand(p, true)
    assert.match(mineHint(f, 'X', 'A'), /Rappel/)
    tick(1, { drop: true })
    tick(116)
    assert.equal(p.travel.mode, 'hang')
    tick(80, { climb: -1 })
    assert.equal(p.travel.mode, 'abseil')
    tick(220, { climb: -1 })
    assert.ok(f.mine.inside && p.z === chimney.floor)
    assert.ok(mineClear(p.x, p.y, .29))
  }
})

test('the survey fault connects to a sideways traverse and a mantle on another side', () => {
  const { state, tick, enter, use } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  enter()
  use()
  tick(202, { climb: 1 })
  assert.ok(!f.mine.inside && p.travel.mode === 'climb' && p.z > chimneyShoulder)
  tick(212, { across: 1 })
  assert.ok(p.x > chimney.x + 1.95 && p.y > chimney.y + 2)
  tick(490, { climb: 1 })
  assert.equal(p.travel.mode, 'ground')
  assert.ok(p.x > chimney.x + 2.5 && p.z > chimney.z - .17)
  assert.match(mineHint(f, 'E'), /Rappel/)
})

test('the pilot can leave the rope, traverse the rock and drop safely where the gallery opens out', () => {
  const { state, tick, reachRim, use } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  reachRim()
  tick(1, { drop: true })
  tick(116)
  tick(75, { climb: -1 })
  assert.match(mineHint(f, 'X'), /Grab rock/)
  use()
  tick(45)
  assert.equal(p.travel.mode, 'climb')
  assert.ok(!p.travel.descent)
  tick(233, { across: -1 })
  assert.ok(p.x < chimney.x - 1.92)
  tick(530, { climb: -1 })
  assert.ok(f.mine.inside && p.travel.mode === 'ground' && p.z === chimney.floor)
})

test('only a deliberate, reachable catch can stop a fall before ten metres', () => {
  const { state, tick, reachRim, use } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  reachRim()
  tick(16, { y: .38 })
  for (let i = 0; i < 130 && p.z > 27; i++) tick(1)
  assert.match(mineHint(f, 'E'), /Catch the wall/)
  use()
  tick(24)
  assert.equal(p.travel.mode, 'climb')
  tick(260, { climb: 1 })
  assert.ok(!f.mine.inside && p.travel.mode === 'ground' && p.y > chimney.y + 5)
})

test('steps and jumps into the chimney fall to the workings and use the usual dream recovery', () => {
  for (const jump of [false, true]) {
    const session = practiceSession('mine-trail')
    const f = session.flight, p = f.pilot
    route(session).reachRim()
    let lowest = Infinity, last = p.z, exposed = false
    for (let i = 0; i < 200 && !f.fall; i++) {
      session.tick({ ...neutral(), walk: { x: 0, y: .55, jump: jump && i < 26 } }, 0)
      assert.ok(!f.crash && !p.travel.lifeline)
      if (p.z < chimney.z && !f.mine.inside) {
        assert.equal(p.travel.mode, 'air')
        assert.ok(overChimney(p.x, p.y) && last > p.z)
        assert.ok(!f.fall, 'wait for impact')
        if (mineExposure(f) === 1) exposed = true
        lowest = p.z
      }
      last = p.z
    }
    assert.ok(f.fall && f.mine.inside && exposed)
    assert.ok(lowest < chimney.floor + .4)
    assert.equal(p.z, chimney.floor)
    assert.equal(p.travel.apex > chimney.z, jump)
    assert.ok(!readyToWake(f))
    for (let i = 0; i < 145; i++) session.tick({ ...neutral(), walk: { x: 1, y: 0, jump: true } }, 0)
    assert.ok(readyToWake(f) && !f.crash)
    assert.equal(p.z, chimney.floor)
    const retry = session.restart()
    assert.ok(!retry.mine.inside && !retry.fall && retry.day.dream)
    assert.equal(retry.pilot.x, mineClimb.x)
    assert.equal(retry.pilot.z, mineClimb.z)
    assert.equal(retry.day.morning.number, 37)
  }
})

test('reloading during a chimney fall resumes the drop and reloading on impact preserves the morning', () => {
  const morning = summerMorning(3)
  morning.number = 37
  morning.season.plan = summerPlan(morning.season, morning.number)
  let value = JSON.stringify({ morning })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const session = workingSession(store)
  const f = session.flight, p = f.pilot
  f.time = 14
  Object.assign(p, { x: chimney.x, y: chimney.y - .5, z: chimney.z, yaw: Math.PI / 2 })
  f.rooms.update(f, dt)
  stand(p, true)
  f.engine.fuel = 91
  session.save()
  for (let i = 0; i < 82; i++) session.tick({ ...neutral(), walk: { x: 0, y: .37 } }, 0)
  assert.ok(p.z > chimney.floor && p.z < chimney.z && !f.fall)
  session.save()
  const resumed = workingSession(store)
  assert.equal(resumed.warning, '')
  assert.equal(resumed.flight.pilot.travel.mode, 'air')
  assert.ok(Math.abs(resumed.flight.pilot.z - p.z) < .001)
  for (let i = 0; i < 90 && !resumed.flight.fall; i++) resumed.tick(neutral(), 0)
  assert.ok(resumed.flight.fall)
  const saved = JSON.parse(value)
  assert.ok(saved.dream && !saved.state)
  for (const back of [workingSession(store).flight, resumed.restart()]) {
    assert.ok(!back.mine.inside && !back.crash && !back.fall && back.day.dream)
    assert.equal(back.day.morning.number, 37)
    assert.equal(back.day.morning.season.seed, morning.season.seed)
    assert.equal(back.day.morning.balance, morning.balance)
    assert.equal(back.engine.fuel, morning.aircraft.fuel)
    assert.equal(back.time, 0)
  }
})

test('the seam behind the waterfall takes a catch, a sideways traverse and a pull-up to the grotto', () => {
  const { enter, toFalls, go, state, tick } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  enter()
  toFalls()
  go(1395.98, 19)
  go(1395.98, 17.84)
  assert.match(mineHint(f, 'E'), /white seam/)
  tick(20, { jump: true, y: -1, climb: 1 })
  tick(70)
  assert.equal(p.travel.mode, 'hang')
  tick(199, { x: 1, across: 1 })
  assert.equal(p.travel.mode, 'hang')
  assert.ok(p.x > 1399 && p.x < 1402)
  tick(91, { climb: 1 })
  assert.equal(p.z, 12.1)
  go(1400, 13.6)
  tick(55, { y: -.6, jump: true })
  tick(30)
  assert.equal(p.z, 13)
  go(1399, 4)
  assert.match(mineHint(f, 'E'), /Quartz grotto/)
})

test('the lower rails are clear in both directions and the landing stays closed to the valley', () => {
  const { state, enter, throughHollow, go, tick } = route(practiceSession('mine-trail'))
  const f = state()
  enter()
  throughHollow()
  for (const x of [1373, 1376, 1379]) {
    for (const y of [24.92, 27, 29]) assert.ok(mineClear(x, y, .39))
    assert.equal(surface(f, x, 27), 9)
  }
  go(1383, 27)
  go(1379, 27)
  tick(220, { x: -1 })
  assert.ok(f.mine.inside && f.pilot.x > 1365)
  assert.equal(mineHeight(1364.9, 27), undefined)
})

test('free flight reaches the chimney from Box Canyon and can climb back out without a job', () => {
  const f = initialFlight(undefined, pads.indexOf(landing), true)
  const { tick, go, enter, throughHollow, use } = route({ flight: f, tick: input => step(f, input) })
  tick(1, {}, { vehicle: true })
  tick(205)
  assert.equal(f.pilot.mode, 'walking')
  assert.equal(obstruction(mineSign.x, mineSign.y), mineSign.h)
  go(1051, 54)
  go(1055, 47)
  go(1053, 41)
  for (const [x, y] of trail.filter(([x]) => x >= 1066 && x <= 1294)) go(x, y, .76)
  go(1296, 8)
  enter()
  throughHollow()
  go(1372, 27)
  for (const point of haulRoute.slice(0, 5).reverse()) go(point.x, point.y)
  go(hookSpot.x, chimney.inside.y + .8)
  use()
  tick(700, { climb: 1 })
  tick(26)
  assert.ok(!f.day && !f.mine.inside)
  assert.ok(Math.abs(f.pilot.z - chimney.z) < .02)
})

test('the old lower mouth is ordinary canyon rock, with no lantern, entrance or invisible posts', () => {
  const f = initialFlight(undefined, 0, true)
  const p = f.pilot
  const lamps = moonLamps()
  const lit = ({ x, y }) => lamps[(surfaceHeight / 2 + y) * surfaceWidth + surfaceOrigin + x]
  assert.equal(lit(eastShelf), 0)
  const x = 1313, y = 12, yaw = 1.04
  assert.equal(lit({ x, y }), 0)
  Object.assign(p, { mode: 'walking', focus: 1, x, y, z: ground(x, y), yaw })
  stand(p)
  const a = x + 1.6 * Math.cos(yaw), b = y + 1.6 * Math.sin(yaw)
  assert.equal(obstruction(a, b), 0)
  assert.equal(walkingHeight(a, b), ground(a, b))
  const { tick } = route({ flight: f, tick: input => step(f, input) })
  tick(60, { x: .3 * Math.cos(yaw), y: .3 * Math.sin(yaw) })
  tick(15)
  assert.equal(f.mine.inside, false)
  assert.equal(mineExposure(f), 0)
  const data = mineModel(new Mesh())
  assert.ok(data.every(Number.isFinite))
  for (let i = 4; i < data.length; i += 5) assert.notEqual(data[i], 5)
})

test('a view from the lower floor clears the upper track, rungs and quartz shelves all the way round', () => {
  const f = practiceSession('mine-trail').flight, p = f.pilot
  f.mine.inside = true
  p.floor = mineFloor
  // The first pose looks towards Sam from just beyond the last rung.
  // Clearing the depth buffer used to put the pilot on the level above.
  for (const [x, y] of [[1389.12, 18.15], [1389, 17.715], [1387.7, 17.43],
    [1397, 17.47], [1365.75, 11], [1364.42, 11], [1409, 18.4], [1408.2, 12.45]]) {
    Object.assign(p, { x, y, z: mineFloor(x, y) })
    stand(p)
    for (const tilt of [-.32, 0, .21]) for (let i = 0; i < 48; i++) {
      const angle = behind(1.36) + i * Math.PI / 24
      const v = framing(f, 0, 1440, 850, false, false, angle, tilt)
      assert.equal(v.rotation, angle)
      const lens = inverseFocal(v)
      const dx = v.centerX - x + v.s * v.cos / lens
      const dy = v.centerY - y + v.c * v.cos / lens
      const dz = v.centerZ - p.z + v.sin / lens
      for (let j = 1; j <= 400; j++) {
        const t = j / 400, u = x + t * dx, w = y + t * dy
        const level = mineHeight(u, w)
        if (level > p.z) assert.ok(p.z + t * dz >= level, 'rock between eye and boots at ' + [x, y, angle, u, w])
        if (Math.abs(u - mineLadder.x) < .425 && Math.abs(w - mineLadder.y) < .05)
          assert.ok(p.z + t * dz >= 12.78, 'rungs across the pilot at ' + [x, y, angle])
      }
    }
  }
})

test('holding forward walks down the mine ladder through the camera turn without immediately climbing back up', () => {
  const { state, tick } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot
  f.mine.inside = true
  Object.assign(p, { x: 1389.3, y: 14.3, z: 13, floor: mineFloor, yaw: Math.PI / 2 })
  stand(p)
  const camera = footCamera(behind(p.yaw))
  const forward = new Set(['KeyW'])
  const advance = keys => {
    const walk = onFoot(keys, camera, undefined, p.travel.mode)
    tick(1, walk)
    orbitPilot(camera, f, walk, true, dt)
  }
  for (let i = 0; i < 308; i++) {
    advance(forward)
    if (i === 190) {
      assert.equal(p.travel.mode, 'ladder')
      assert.ok(p.z < 12.36 && p.z > 9)
    }
    if (i > 290) assert.equal(p.travel.mode, 'ground')
  }
  assert.equal(p.z, 9)
  // A fresh approach from below climbs. Release to rest and reverse
  // using the ordinary vertical controls.
  for (let i = 0; i < 25; i++) advance(new Set())
  const rotation = camera.rotation
  const walk = onFoot(new Set(), rotation, { axes: [Math.sin(rotation), -Math.cos(rotation)], buttons: [] })
  tick(65, walk)
  assert.equal(p.travel.mode, 'ladder')
  tick(32)
  const stopped = p.z
  tick(22)
  assert.equal(p.z, stopped)
  assert.ok(stopped > 9.5 && stopped < 12)
  tick(25, { climb: -1 })
  assert.ok(p.z < stopped)
  tick(210, { climb: 1 })
  assert.equal(p.travel.mode, 'ground')
  assert.equal(p.z, 13)
})

test('resting, crossing the ladder head, walking away and jumping off leave the controls free', () => {
  for (const m of [{}, { x: .5 }, { y: -.5 }, { x: .52, y: .06 }, { y: .5, jump: true }, { y: .5, drop: true }]) {
    const { state, tick } = route(practiceSession('mine-trail'))
    const f = state(), p = f.pilot
    f.mine.inside = true
    Object.assign(p, { x: 1389, y: 16.64, z: 13, floor: mineFloor, yaw: Math.PI / 2 })
    stand(p)
    tick(4, m)
    assert.equal(p.travel.mode, m.jump ? 'air' : m.drop ? 'lower' : 'ground')
  }
})

test('descending and leaving the ladder restores the chosen tilt with no jump at the lip', () => {
  const { state, tick } = route(practiceSession('mine-trail'))
  const f = state(), p = f.pilot, follow = groundFollow()
  f.mine.inside = true
  Object.assign(p, { x: 1389, y: 16.51, z: 13, floor: mineFloor, yaw: 1.36 })
  stand(p)
  const view = () => framing(f, 0, 1440, 850, false, false, behind(1.36), -.06, 0, follow)
  const requested = Math.asin(view().sin)
  let previous = requested
  for (let i = 0; i < 380; i++) {
    tick(1, i < 245 ? { climb: -1 } : i < 310 ? { y: .7 } : {}, { interact: i === 3 })
    const pitch = Math.asin(view().sin)
    assert.ok(Math.abs(pitch - previous) < .08, 'abrupt pitch change at ' + [i, previous, pitch])
    previous = pitch
    if (i === 240) {
      assert.equal(p.z, 9)
      assert.ok(pitch > 1.35)
    }
  }
  assert.ok(p.y > 23)
  assert.ok(Math.abs(previous - requested) < .005)
})

test('the shaft projects the same opening from both world layers', () => {
  const f = practiceSession('mine-trail').flight, p = f.pilot
  Object.assign(p, { x: chimney.x, y: chimney.y - 2, z: chimney.z, yaw: Math.PI / 2 })
  const view = eyeView(f, { rotation: behind(p.yaw), tilt: .46, blend: 1 }, 1451, 872)
  const mapped = doorwayView(view, chimney, chimney.inside)
  const rect = chimneyWindow(mapped, 720, 425)
  assert.ok(rect && rect.amount === 1)
  assert.equal(chimneyWindow(mapped, 720, 425, false), undefined)
  for (const [x, y] of [[0, 0], [-2, 2.5], [1, 4.5]]) {
    const a = view.project(chimney.x + x, chimney.y + y, chimney.z)
    const b = mapped.project(chimney.inside.x + x, chimney.inside.y + y, chimney.z)
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < .001)
  }
})

// Cross the same distance walking and jogging. A longer stride can land
// just one boot in the channel. Check each contact, including dry steps.
for (const [pace, ticks] of [[.2, 210], [.35, 120]]) test('the shallow stream leaves a wake only at wet boot plants and stays walkable at ' + pace, () => {
  const { state, enter, toFalls, go, tick } = route(practiceSession('mine-trail'))
  const p = state().pilot
  enter()
  toFalls()
  go(1389, 27)
  go(1393, 31.55)
  assert.equal(p.travel.ripples.length, 0)
  const steps = new Set()
  for (let i = 0; i < ticks; i++) {
    const before = p.travel.wetBoots
    const count = steps.size
    tick(1, { x: pace })
    assert.equal(p.travel.mode, 'ground')
    for (const ripple of p.travel.ripples) {
      steps.add(ripple)
      assert.equal(ripple.kind, 'step')
      assert.ok(inStream(ripple.x, ripple.y))
    }
    const planted = p.travel.wetBoots & ~before
    assert.equal(steps.size - count, Number(!!(planted & 1)) + Number(!!(planted & 2)))
  }
  assert.ok(steps.size >= (pace === .2 ? 2 : 1) && p.x > 1399)
  assert.equal(p.travel.ripples.length, 0)
})

test('three minutes of changing stick samples save a bounded, resumable pilot line', () => {
  const { state, tick, use, reload, saved } = savedPractice('mine-chimney')
  use()
  tick(215)
  tick(120, { climb: -1 })
  for (let i = 0; i < 10800; i++) {
    const across = .22 * Math.sin(i / 7)
    tick(1, { x: across, across, climb: .17 * Math.cos(i / 9), ropeBearing: i / 500 })
    if (i % 720 === 719) {
      assert.ok(JSON.stringify(saved()).length < 350000)
      assert.equal(state().pilot.travel.mode, 'rappel')
    }
  }
  tick(30, { drop: true })
  const arc = { ...state().pilot.travel.ride }
  reload()
  assert.deepEqual(state().pilot.travel.ride, arc)
  assert.ok(state().pilot.rappel.tail.at instanceof Float64Array)
  tick(40, { drop: true })
  assert.equal(state().pilot.travel.mode, 'rappel')
  tick(480, { climb: 1 })
  assert.equal(state().pilot.mode, 'seated')
})
