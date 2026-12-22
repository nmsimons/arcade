import { apron as stageKit } from './helpers/chopper-valley-people.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { passengerAction, handleMark } from '../src/games/chopperValley/passenger.ts'
import { rearOpening } from '../src/games/chopperValley/boarding.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { payload } from '../src/games/chopperValley/supplies.ts'

function walk(f, x, y) {
  Object.assign(f.pilot, { x, y, z: 0, mode: 'walking', focus: 1 })
  stand(f.pilot)
}
function tick(f, n = 1, interact = false, passengers = 0) {
  for (let i = 0; i < n; i++)
    step(f, { ...neutral(), walk: { x: 0, y: 0 }, interact: interact && i === 0 }, 0, passengers)
}
function apron() {
  const f = initialFlight(undefined, 0, true)
  stageKit(f)
  walk(f, -8.8, -3.5)
  const person = passengerAction(f).person
  assert.equal(person.jacket, 0xff7327)
  tick(f, 1, true)
  return { person, f }
}

function openDoor(f) {
  const r = f.rider
  const from = r.mode
  assert.ok(from === 'waiting' || from === 'riding')
  assert.equal(rearOpening(f, r.side), 0)
  const mark = handleMark(f, r.side)
  f.pilot.yaw = mark.yaw
  walk(f,mark.x,mark.y)
  assert.match(passengerAction(f).label, /^Open door/)
  tick(f,1,true)
  for (let n=0;n<90 && r.mode===from;n++) tick(f)
  assert.equal(r.mode,from==='waiting'?'boarding':'leaving')
}

test('one person walks to a closed slider, occupies one seat, gets out and stays at the new site', () => {
  const { person, f } = apron()
  const count = f.staff.length
  let opened = false
  for (let i = 0; i < 780; i++) {
    const r = f.rider
    if (r.mode === 'coming') {
      assert.equal(rearOpening(f, r.side), 0)
      assert.ok(f.staff.includes(person))
    } else if (r.mode==='waiting') {
      assert.ok(f.staff.includes(person))
      tick(f,180)
      openDoor(f)
    } else {
      assert.ok(!f.staff.includes(person))
      if (rearOpening(f, r.side) > 0) opened = true
    }
    tick(f)
  }
  assert.ok(opened)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(rearOpening(f, f.rider.side), 1)
  tick(f, 90, true)
  assert.equal(rearOpening(f, f.rider.side), 0)
  assert.equal(payload(f, 0), 1)
  assert.equal(f.staff.length, count - 1)
  Object.assign(f, { x: 93, y: 22, yaw: 0 })
  walk(f, 91.1, 23.8)
  assert.equal(passengerAction(f).label, 'Open rear door')
  pressX(f)
  tick(f, 199)
  assert.equal(rearOpening(f, -f.rider.side), 1)
  assert.equal(rearOpening(f, f.rider.side), 0)
  assert.equal(f.rider.mode, 'riding')
  openDoor(f)
  assert.equal(f.rider.mode, 'leaving')
  tick(f, 95)
  assert.equal(rearOpening(f, f.rider.side), 1)
  tick(f, 400)
  assert.equal(f.rider, null)
  assert.equal(f.staff.length, count)
  assert.equal(f.staff.filter((a) => a === person).length, 1)
  assert.equal(payload(f, 0), 0)
  assert.ok(Math.abs(person.x - 92.05) < 0.04 && Math.abs(person.y - 17.92) < 0.04)
  assert.equal(passengerAction(f).label, 'Close rear door')
  walk(f, 91, 17.9)
  assert.equal(passengerAction(f).person, person)
})
test('cancel a pickup and leave the same worker available with the door shut', () => {
  const { f, person } = apron()
  tick(f, 12)
  assert.equal(passengerAction(f).label, 'Wait here')
  tick(f, 1, true)
  assert.equal(f.rider, null)
  assert.ok(f.staff.includes(person))
  assert.equal(payload(f, 0), 0)
  assert.equal(rearOpening(f, -1), 0)
  assert.equal(passengerAction(f).person, person)
  tick(f, 2, false, 3)
  assert.equal(passengerAction(f), undefined)
})
test('a pilot in the approach path makes the rider wait before opening the door', () => {
  const { f, person } = apron()
  walk(f, -2.53, 0.95)
  tick(f, 330)
  assert.equal(f.rider.mode, 'coming')
  assert.equal(rearOpening(f, f.rider.side), 0)
  assert.ok(Math.hypot(person.x - f.pilot.x, person.y - f.pilot.y) > 0.7)
  walk(f, 1.7, 0.65)
  tick(f, 390)
  openDoor(f)
  tick(f, 180)
  assert.equal(f.rider.mode, 'riding')
  walk(f, -1.58, 1.48)
  tick(f, 1, true)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(passengerAction(f).label, 'Open door to let out')
})

test('a blocked slider sends the passenger around the nose, yielding while the pilot is in the way', () => {
  const f = initialFlight(undefined, 0, true)
  Object.assign(f.truck, { x: -2.74, y: 0, z: 0, c: 0, s: 1 })
  stageKit(f)
  walk(f, -8.8, -3.5)
  tick(f, 1, true)
  const r = f.rider
  assert.equal(r.side, 1)
  const a = r.person
  walk(f, -0.6, -3.5)
  tick(f, 717)
  assert.equal(f.rider, r)
  assert.equal(r.mode, 'coming')
  assert.equal(rearOpening(f, r.side), 0)
  assert.equal(a.speed, 0)
  assert.ok(Math.hypot(a.x - f.pilot.x, a.y - f.pilot.y) > 0.78)
  walk(f, 2.65, 2.31)
  let passed = false
  for (let i = 0; i < 420 && r.mode === 'coming'; i++) {
    assert.ok(Math.abs(a.x + 2.74) >= 1.23 || Math.abs(a.y) >= 2.44)
    if (Math.abs(a.x) < 0.08) {
      assert.ok(a.y < -2.9)
      passed = true
    }
    assert.equal(rearOpening(f, r.side), 0)
    tick(f)
  }
  assert.ok(passed)
  openDoor(f)
  assert.equal(r.mode, 'boarding')
  tick(f, 180)
  assert.equal(r.mode, 'riding')
  assert.equal(rearOpening(f, r.side), 1)
})

test('the last walking stance survives the transfer and the pilot meets the slider before it moves', async () => {
  const { riderPose, tendDoor } = await import('../src/games/chopperValley/cabin.ts')
  const { pilotPose } = await import('../src/games/chopperValley/footwork.ts')
  for (const side of [-1, 1]) {
    const f = initialFlight(undefined, 0, true)
    f.yaw = (side * Math.PI) / 2
    stageKit(f)
    walk(f, -8.8, -3.5)
    tick(f, 1, true)
    const r = f.rider
    for (let i = 0; i < 550 && r.mode === 'coming'; i++) tick(f)
    const mark = handleMark(f, r.side)
    f.pilot.yaw = mark.yaw
    walk(f, mark.x, mark.y)
    tick(f, 1, true)
    for (let i = 0; i < 90 && f.sliders.handle?.time < 0; i++) tick(f)
    assert.equal(f.sliders.handle?.time, 0)
    assert.equal(r.mode, 'waiting')
    assert.equal(r.side, side)
    const a = r.person,
      last = pilotPose(a)
    const joint = (part, q) => {
      const c = Math.cos(part.yaw),
        s = Math.sin(part.yaw)
      return [part.x + q[0] * c - q[1] * s, part.y + q[0] * s + q[1] * c, q[2]]
    }
    tick(f, 12)
    const pose = pilotPose(f.pilot)
    tendDoor(f, pose)
    const [x, y, z] = joint({ x: .055, y: side * 1.615, yaw: f.pilot.yaw - f.yaw }, pose.hand(-side))
    assert.ok(pose.gripWeight(-side) > 0.99)
    assert.ok(rearOpening(f, r.side) < 0.001)
    assert.ok(Math.hypot(x + 0.465, side * y - 1.078, z - 1.212) < 0.02)
    for (let i = 0; i < 60 && r.mode === 'waiting'; i++) tick(f)
    assert.equal(r.mode, 'boarding')
    assert.equal(rearOpening(f, side), 1)
    const at = riderPose(r)
    for (const d of [-1, 1]) {
      const foot = at.pose.foot(d)
      const before = last.foot(d)
      assert.ok(
        Math.hypot(foot.x - before.x, foot.y - before.y, foot.clearance - before.clearance - r.ground) <
          0.001,
      )
    }
  }
})

function latch(f, side) {
  const mark = handleMark(f, side)
  f.pilot.yaw = mark.yaw
  walk(f, mark.x, mark.y)
}

function pressX(f) {
  step(f, { ...neutral(), action: true, walk: { x: 0, y: 0 } })
}

test('X operates either empty rear door independently, including a reversal mid-slide', () => {
  const f = initialFlight(undefined, 0, true)
  latch(f, 1)
  assert.equal(passengerAction(f).label, 'Open rear door')
  pressX(f)
  tick(f, 28)
  const ajar = rearOpening(f, 1)
  assert.ok(ajar > .1 && ajar < .9)
  pressX(f)
  tick(f, 6)
  assert.ok(rearOpening(f, 1) < ajar)
  tick(f, 78)
  assert.equal(rearOpening(f, 1), 0)
  for (const side of [-1, 1]) {
    latch(f, side)
    pressX(f)
    tick(f, 130)
    assert.equal(rearOpening(f, side), 1)
    assert.equal(passengerAction(f).label, 'Close rear door')
  }
  assert.equal(rearOpening(f, -1), 1)
  assert.equal(f.rider, null)
  pressX(f)
  tick(f, 120)
  assert.equal(rearOpening(f, 1), 0)
  assert.equal(rearOpening(f, -1), 1)
  // The cockpit control still works and secures the cabin for flight.
  step(f, { ...neutral(), vehicle: true })
  tick(f, 320)
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(rearOpening(f, -1), 0)
})

test('opening the rear door before an invitation leaves it ready for the next guest', () => {
  const f = initialFlight(undefined, 0, true)
  const guest = stageKit(f)
  latch(f, -1)
  pressX(f)
  tick(f, 90)
  assert.equal(rearOpening(f, -1), 1)
  assert.equal(f.rider, null)
  walk(f, guest.x, guest.y - 1.1)
  assert.equal(passengerAction(f).label, 'Invite aboard')
  pressX(f)
  assert.equal(f.rider.mode, 'coming')
  assert.equal(f.rider.side, -1)
  tick(f, 810)
  assert.equal(f.rider.person, guest)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(rearOpening(f, -1), 1)
})

test('a guest walks round the nose to the open door instead of waiting at the nearer closed one', () => {
  const f = initialFlight(undefined, 0, true)
  const guest = stageKit(f)
  latch(f, 1)
  pressX(f)
  tick(f, 87)
  walk(f, guest.x, guest.y - 1.1)
  pressX(f)
  assert.equal(f.rider.side, 1)
  assert.equal(rearOpening(f, -1), 0)
  let passed = false
  for (let i = 0; i < 1050 && f.rider.mode === 'coming'; i++) {
    if (Math.abs(guest.x) < .08) {
      assert.ok(guest.y < -2.9)
      passed = true
    }
    tick(f)
  }
  assert.ok(passed)
  tick(f, 185)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(rearOpening(f, 1), 1)
  assert.equal(rearOpening(f, -1), 0)
})

test('a guest can arrive at a pre-opened door while the pilot walks away', () => {
  const { f, person } = apron()
  const { side } = f.rider
  latch(f, side)
  pressX(f)
  tick(f, 71)
  assert.equal(f.rider.mode, 'coming')
  assert.equal(rearOpening(f, side), 1)
  const y = f.pilot.y
  for (let i = 0; i < 32; i++) step(f, { ...neutral(), walk: { x: 0, y: -.5 } })
  assert.ok(f.pilot.y < y - .8)
  tick(f, 810)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(f.rider.person, person)
  assert.equal(f.staff.includes(person), false)
  assert.equal(rearOpening(f, side), 1)
  latch(f, side)
  pressX(f)
  tick(f, 92)
  assert.equal(rearOpening(f, side), 0)
  assert.equal(f.rider.mode, 'riding')
})

test('a closed door keeps the approaching guest outside and a close on the step waits until clear', () => {
  const { f, person } = apron()
  const { side } = f.rider
  latch(f, side)
  pressX(f)
  tick(f, 62)
  assert.equal(f.rider.mode, 'coming')
  pressX(f)
  tick(f, 590)
  assert.equal(f.rider.mode, 'waiting')
  assert.equal(rearOpening(f, side), 0)
  assert.equal(f.staff.includes(person), true)
  pressX(f)
  tick(f, 89)
  assert.equal(f.rider.mode, 'boarding')
  pressX(f)
  tick(f, 72)
  assert.equal(f.rider.mode, 'boarding')
  assert.equal(rearOpening(f, side), 1)
  tick(f, 140)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(rearOpening(f, side), 0)
  assert.equal(payload(f, 0), 1)
})
