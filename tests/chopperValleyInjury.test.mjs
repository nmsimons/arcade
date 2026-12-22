import assert from 'node:assert/strict'
import test from 'node:test'
import { dt } from '../src/games/chopperValley/flight.ts'
import { footwork, pilotPose, stand, stride } from '../src/games/chopperValley/footwork.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { carryPose, restingPose } from '../src/games/chopperValley/carryPose.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { startDay, firstMorning } from '../src/games/chopperValley/workingDay.ts'
import { workingSession } from '../src/games/chopperValley/autosave.ts'

test('either sore leg takes less weight at walking and catch-up speeds', () => {
  for (const side of [-1, 1]) for (const speed of [1.3, 2.15]) {
    const a = { ...footwork(), x: 0, y: 0, z: 0, yaw: 0, floor: () => 0, injury: { kind: 'leg', side } }
    stand(a)
    const rest = pilotPose(a)
    assert.ok(rest.gait.shift * side < -0.05)
    assert.ok(rest.foot(side).pitch < -0.3)
    assert.equal(rest.foot(-side).pitch, 0)
    a.speed = a.vx = speed
    let sore = 0, sound = 0, low = 1, high = 0
    for (let i = 0; i < 300; i++) {
      a.x += speed * dt
      stride(a, dt)
      const { gait } = pilotPose(a)
      assert.equal(gait.run, 0)
      const planted = a.feet.filter(boot => !boot.start)
      assert.ok(planted.length, 'no airborne running phase')
      if (planted.length === 2) continue
      if (planted[0].side === side) {
        sore++
        low = Math.min(low, gait.height)
      } else {
        sound++
        high = Math.max(high, gait.height)
      }
    }
    assert.ok(sore > 50 && sound > sore * 1.35)
    assert.ok(high - low > 0.09)
  }
})

test('one resident can change injury and recover without reusing a bandaged outfit', () => {
  const f = startDay({ ...firstMorning(), number: 9 })
  const a = f.staff.find(person => person.profile.id === 'robin')
  assert.equal(a.injury, undefined)
  a.trip = undefined
  stand(a)
  function render(injury) {
    a.injury = injury
    const mesh = new Mesh()
    traveller(mesh, f, [0, 0, 0], 0, 0, workingPose(a, 0), a)
    const wrap = []
    for (let i = 0; i < mesh.data.length; i += 5) {
      const [x, y, z, color] = mesh.data.slice(i, i + 4)
      assert.ok(Number.isFinite(x + y + z))
      if (color === 0xfff9e6) wrap.push({ x, y, z })
    }
    return wrap
  }
  for (const side of [-1, 1]) {
    const leg = render({ kind: 'leg', side })
    assert.ok(leg.length && leg.every(v => v.z < 0.65 && v.y * side > 0))
    const arm = render({ kind: 'arm', side })
    assert.ok(arm.some(v => v.z > 1 && v.x > 0.18 && v.y * side > 0.08))
  }
  const head = render({ kind: 'head' })
  assert.ok(head.length && head.every(v => v.z > 1.4))
  assert.equal(render(undefined).length, 0)
})

test('a carried patient keeps weight off the sore leg and the sling outside the jacket', () => {
  const f = startDay({ ...firstMorning(), number: 10 })
  const p = f.pilot
  const person = f.staff.find(a => a.profile.id === 'robin')
  f.carry = { person }
  for (const side of [-1, 1]) {
    person.injury = { kind: 'leg', side }
    const pilot = pilotPose(p)
    const held = carryPose(f, pilot)
    for (const pose of [restingPose(person.injury, 2), held.pose])
      assert.ok(pose.foot(side).x > pose.foot(-side).x + .18)
    assert.ok(held.pose.foot(side).clearance > .26)
    assert.ok(held.pose.foot(-side).clearance > .26)
    assert.ok(pilot.hand(-1)[2] > held.pose.hips && pilot.hand(1)[2] < held.pose.hips)

    person.injury = { kind: 'arm', side }
    const pose = carryPose(f, pilotPose(p)).pose
    const mesh = new Mesh()
    traveller(mesh, f, [p.x, p.y, p.z], 0, 0, pose, person)
    // Project the dressing onto the outward normal of the reclining chest.
    const angle = -.71 * pose.duck
    let visible = 0
    for (let i = 0; i < mesh.data.length; i += 5) {
      const [x, y, z, color] = mesh.data.slice(i, i + 4)
      assert.ok(Number.isFinite(x + y + z))
      const front = Math.cos(angle) * (x - p.x) + Math.sin(angle) * (z - p.z - pose.hips)
      if (color === 0xfff9e6 && front > .19) visible++
    }
    assert.ok(visible > 30, 'the wrapped forearm must clear the chest on either side')
  }
})

test('the injury belongs to the person across saves and determines which arm can signal', () => {
  let save = JSON.stringify({ morning: { ...firstMorning(), number: 5 } })
  const store = { getItem: () => save, setItem: (_, value) => { save = value } }
  const lou = session => session.flight.staff.find(a => a.profile.id === 'lou')
  const session = workingSession(store)
  session.board('open')
  assert.ok(session.board(0))
  lou(session).injury = { kind: 'arm', side: 1 }
  session.save()
  const a = lou(workingSession(store))
  assert.deepEqual(a.injury, { kind: 'arm', side: 1 })
  a.trip.elapsed = 3
  const poses = Array.from({ length: 90 }, (_, i) => workingPose(a, i / 10))
  assert.ok(poses.every(pose => pose.gripWeight(1) === 0))
  assert.ok(poses.some(pose => pose.gripWeight(-1) > 0.9))
})
