import { apron as stageKit } from './helpers/chopper-valley-people.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { passengerAction, riderDoor, handleMark } from '../src/games/chopperValley/passenger.ts'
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
  assert.equal(riderDoor(r), 0)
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
      assert.equal(riderDoor(r), 0)
      assert.ok(f.staff.includes(person))
    } else if (r.mode==='waiting') {
      assert.ok(f.staff.includes(person))
      tick(f,180)
      openDoor(f)
    } else {
      assert.ok(!f.staff.includes(person))
      if (riderDoor(r) > 0) opened = true
    }
    tick(f)
  }
  assert.ok(opened)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(riderDoor(f.rider), 0)
  assert.equal(payload(f, 0), 1)
  assert.equal(f.staff.length, count - 1)
  Object.assign(f, { x: 93, y: 22, yaw: 0 })
  walk(f, 91.1, 23.8)
  assert.equal(passengerAction(f),undefined,'the opposite window is not a remote door switch')
  openDoor(f)
  assert.equal(f.rider.mode, 'leaving')
  tick(f, 95)
  assert.equal(riderDoor(f.rider), 1)
  tick(f, 400)
  assert.equal(f.rider, null)
  assert.equal(f.staff.length, count)
  assert.equal(f.staff.filter((a) => a === person).length, 1)
  assert.equal(payload(f, 0), 0)
  assert.ok(Math.abs(person.x - 92.05) < 0.04 && Math.abs(person.y - 17.92) < 0.04)
  assert.equal(passengerAction(f), undefined)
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
  assert.equal(riderDoor(f.rider), 0)
  assert.equal(passengerAction(f).person, person)
  tick(f, 2, false, 3)
  assert.equal(passengerAction(f), undefined)
})
test('a pilot in the approach path makes the rider wait before opening the door', () => {
  const { f, person } = apron()
  walk(f, -2.53, 0.95)
  tick(f, 330)
  assert.equal(f.rider.mode, 'coming')
  assert.equal(riderDoor(f.rider), 0)
  assert.ok(Math.hypot(person.x - f.pilot.x, person.y - f.pilot.y) > 0.7)
  walk(f, 1.7, 0.65)
  tick(f, 390)
  openDoor(f)
  tick(f, 180)
  assert.equal(f.rider.mode, 'riding')
  walk(f, -1.58, 1.48)
  tick(f, 1, true)
  assert.equal(f.rider.mode, 'riding')
  assert.equal(passengerAction(f),undefined)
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
  assert.equal(riderDoor(r), 0)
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
    assert.equal(riderDoor(r), 0)
    tick(f)
  }
  assert.ok(passed)
  openDoor(f)
  assert.equal(r.mode, 'boarding')
  tick(f, 180)
  assert.equal(r.mode, 'riding')
  assert.equal(riderDoor(r), 0)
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
    openDoor(f)
    assert.equal(r.mode, 'boarding')
    assert.equal(r.side, side)
    const a = r.person,
      last = pilotPose(a)
    const joint = (part, q) => {
      const c = Math.cos(part.yaw),
        s = Math.sin(part.yaw)
      return [part.x + q[0] * c - q[1] * s, part.y + q[0] * s + q[1] * c, q[2]]
    }
    const at = riderPose(r)
    for (const d of [-1, 1]) {
      const foot = at.pose.foot(d)
      const before = last.foot(d)
      assert.ok(
        Math.hypot(foot.x - before.x, foot.y - before.y, foot.clearance - before.clearance - r.ground) <
          0.001,
      )
    }
    tick(f, 12)
    const pose=pilotPose(f.pilot)
    tendDoor(f,pose)
    const [x, y, z] = joint({x:.055,y:side*1.615,yaw:f.pilot.yaw-f.yaw}, pose.hand(-side))
    assert.ok(pose.gripWeight(-side) > 0.99)
    assert.ok(riderDoor(r) < 0.001)
    assert.ok(Math.hypot(x + 0.465, side * y - 1.078, z - 1.212) < 0.02)
  }
})
