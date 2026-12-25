import { runner, pedestrian, stage } from './helpers/chopper-valley-people.mjs'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { truckStep, cabVisit, nearTruck } from '../src/games/chopperValley/pickup.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { bridge, ground, streetGround, creek, bank } from '../src/games/chopperValley/valley.ts'
import { chassis } from '../src/games/chopperValley/driving.ts'
import { roadFrame } from '../src/games/chopperValley/roadFrame.ts'
import { behind, footCamera, framing, orbitPilot } from '../src/games/chopperValley/view.ts'
import { bagPose } from '../src/games/chopperValley/medicalBag.ts'
import { ballContact } from '../src/games/chopperValley/ballContact.ts'
import { footing } from '../src/games/chopperValley/traversal.ts'
import { cargoOpening, tailgateOpen } from '../src/games/chopperValley/supplies.ts'

function tick(f, n, controls = {}, interact = false) {
  for (let i = 0; i < n; i++)
    step(f, { ...neutral(), interact: interact && i === 0, walk: { x: 0, y: 0, ...controls } })
}
function walking(f, x, y, yaw) {
  Object.assign(f.pilot, { mode: 'walking', focus: 1, x, y, z: ground(x, y), yaw })
  stand(f.pilot)
}

test('each SUV door leads to its own seat and only the driver can move off, at once if the pedal is already down', () => {
  for (const side of [-1, 1]) {
    const f = initialFlight(undefined, 0, true),
      d = f.truck,
      p = f.pilot
    const a = truckStep(d, side)
    walking(f, a.x, a.y, a.yaw)
    assert.equal(nearTruck(f), side)
    const hold = { throttle: 1 }
    const x = d.x
    tick(f, 55, hold, true)
    assert.ok(cabVisit(f).open > 0.9)
    for (let i = 0; i < 200 && p.mode !== 'driving'; i++) {
      assert.equal(d.x, x)
      tick(f, 1, hold)
    }
    assert.equal(p.mode, 'driving')
    assert.equal(cabVisit(f), undefined)
    assert.equal(d.x, x)
    tick(f, 57, hold)
    assert.equal(d.shotgun, side > 0)
    if (side < 0) {
      assert.ok(d.x > x + 1)
      tick(f, 1, hold, true)
      assert.equal(p.mode, 'driving')
      tick(f, 55, { jump: true })
    } else {
      // No dog in free flight. The passenger still can't drive.
      assert.equal(f.pepper, undefined)
      tick(f, 75, { throttle: -1, across: 1 })
      assert.deepEqual([d.x, d.speed, d.steer, d.power, d.ready], [x, 0, 0, 0, false])
    }
    tick(f, 205, {}, true)
    assert.equal(p.mode, 'walking')
    assert.equal(nearTruck(f), side)
    assert.equal(d.shotgun, false)
    assert.deepEqual([p.x, p.y], [truckStep(d, side).x, truckStep(d, side).y])
    assert.equal(f.lever, 0)
    assert.equal(f.engine.stage, 'off')
  }
})

test('driving locks pitch while following turns, orbiting, accelerating and reversing', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'driving', focus: 1 })
  Object.assign(f.truck, { blend: 1, c: 1, s: 0 })
  for (const follow of [true, false]) {
    const camera = footCamera(behind(0))
    camera.tilt = 0.34
    const frame = () => framing(f, 0, 1140, 680, false, false, camera.rotation, camera.tilt)
    function adjust(tilt, ticks, orbit = 0) {
      for (let i = 0; i < ticks; i++) orbitPilot(camera, f, { x: 0, y: 0, orbit, tilt }, follow, 1 / 60)
      return frame()
    }
    const parked = frame()
    assert.equal(parked.sin, Math.sin(Math.PI / 36))
    Object.assign(f.truck, { speed: 17, pace: 17, lead: 17, bend: 0.25 })
    const fast = adjust(0, 5)
    assert.equal(fast.sin, parked.sin)
    assert.ok(fast.zoom < parked.zoom)
    const vertical = adjust(1, 15)
    assert.equal(vertical.sin, parked.sin)
    if (follow) assert.ok(vertical.rotation < fast.rotation)
    else assert.equal(vertical.rotation, fast.rotation)
    const diagonal = adjust(-0.5, 25, 0.8)
    assert.ok(diagonal.rotation < vertical.rotation - 0.4)
    assert.equal(diagonal.sin, parked.sin)
    assert.equal(adjust(0, 360).sin, parked.sin)
    Object.assign(f.truck, { speed: -6, pace: 6, lead: -6, bend: 0 })
    assert.equal(adjust(1, 120).sin, parked.sin)
    Object.assign(f.truck, { speed: 0, pace: 0, lead: 0 })
    assert.equal(adjust(0, 360).sin, parked.sin)
  }
})

test('the Riverside pickup swings left onto the bridge and straightens between the rails', () => {
  const f = initialFlight(),
    d = f.truck
  Object.assign(d, { ready: true, blend: 1 })
  Object.assign(f.pilot, { mode: 'driving', focus: 1, x: d.x, y: d.y, z: d.z })
  const camera = footCamera(behind(0))
  // Use the paved approach as the turning reference. Its higher grip
  // changes when the driver has to wind on lock to hit the centre.
  let turned = false
  for (let i = 0; i < 340; i++) {
    const across = !turned && d.x >= bridge.x - 7.1 ? -1 : 0
    tick(f, 1, { throttle: 1, across })
    orbitPilot(camera, f, { x: 0, y: 0, orbit: 0, tilt: 0 }, true, 1 / 60)
    assert.ok(d.bumpTime < 0 && d.spin === 0)
    if (across && d.c < .06) {
      turned = true
      // The view looks between the nose and the direction of travel.
      const offset = camera.rotation - behind(f.pilot.yaw)
      assert.ok(d.slide > 3 && offset < -0.14 && offset > -Math.atan2(d.slide, d.speed))
    }
    if (Math.abs(d.y - bridge.y) < bridge.length / 2) assert.ok(Math.abs(d.x - bridge.x) < 1)
  }
  assert.ok(turned && d.y < bridge.y - bridge.length / 2 && d.speed > 15)
  assert.ok(d.s < -0.99 && d.slide === 0 && Math.abs(camera.rotation) < 0.05)
})

test('the follow camera keeps looking down the path of a full circle slide in the paddock', () => {
  const f = initialFlight(), d = f.truck
  const pace = chassis.pickup.top
  Object.assign(d, { x: 80, y: 90, z: ground(80, 90), speed: pace, pace, lead: pace, ready: true, blend: 1 })
  Object.assign(f.pilot, { mode: 'driving', focus: 1, x: d.x, y: d.y, z: d.z })
  const camera = footCamera(behind(0))
  for (let i = 0; i < 250; i++) {
    tick(f, 1, { throttle: 1, across: 1 })
    orbitPilot(camera, f, { x: 0, y: 0, orbit: 0, tilt: 0 }, true, 1 / 60)
    const travel = f.pilot.yaw + Math.atan2(d.slide, d.speed)
    assert.ok(Math.cos(camera.rotation - behind(travel)) > 0.8)
  }
  assert.ok(d.bumpTime < 0 && d.turn > 2 * Math.PI)
})

test('a loaded pickup meets both ramps on its axles and passes oncoming timber traffic', () => {
  const f = { ...initialFlight(), traffic: createTraffic() },
    d = f.truck,
    p = f.pilot
  Object.assign(d, { x: bridge.x + 1.35, y: 10, c: 0, s: -1, ready: true, blend: 1 })
  Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y, yaw: -Math.PI / 2 })
  f.kit.place = 'truck'
  let climbing = false,
    descending = false,
    passed = false
  for (let i = 0; i < 366; i++) {
    tick(f, 1, { throttle: 0.72 })
    const bag = bagPose(f)
    const [u, v, h] = roadFrame(d).local([bag.x, bag.y, bag.z])
    assert.ok(Math.hypot(u + 1.72, v, h - .934) < 0.001)
    assert.equal(tailgateOpen(f.kit), 0)
    for (const a of [-chassis.pickup.rear, chassis.pickup.front]) {
      assert.ok(Math.abs(d.z + d.slope * a - ground(d.x, d.y - a) - 0.025) < 1e-6)
    }
    if (d.slope > 0.13) climbing = true
    if (d.slope < -0.13) descending = true
    if (f.traffic.some((v) => v.kind === 'timber' && Math.abs(v.y - d.y) < 1 && Math.abs(v.x - d.x) < 3))
      passed = true
    assert.equal(f.stopped, '')
  }
  assert.ok(d.y < bridge.y - 21 && climbing && descending && passed)
})

test('a fence stops the chassis without spinning its wheels and reverse backs away', () => {
  const f = initialFlight(),
    d = f.truck,
    p = f.pilot
  Object.assign(d, { x: 16, y: 8, c: 0, s: 1, ready: true, blend: 1 })
  Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y })
  tick(f, 120, { throttle: 1 })
  const stopped = d.y
  assert.ok(stopped > 9 && stopped < 10)
  const distance = d.distance
  tick(f, 50, { throttle: 1 })
  assert.equal(d.distance, distance)
  assert.equal(d.wheelSlip, 0)
  tick(f, 50, { throttle: -1 })
  assert.ok(d.y < stopped - 0.5)
})

function offRoad(x, y, s, speed = 0) {
  const f = initialFlight(), z = streetGround(x, y) + .025
  Object.assign(f.truck, { x, y, z, c: 0, s, ready: true, blend: 1, speed })
  Object.assign(f.pilot, { mode: 'driving', focus: 1, x, y, z, yaw: s * Math.PI / 2 })
  return f
}

test('a steep hill bleeds off speed, slips back and settles with only the tyres and springs moving', () => {
  const f = offRoad(-465, -182, -1), d = f.truck
  let high = d.y, decelerating = 0
  for (let i = 0; i < 410; i++) {
    const speed = d.speed
    tick(f, 1, { throttle: 1 })
    high = Math.min(high, d.y)
    if (speed > d.speed && speed > .05) decelerating++
    assert.ok(speed - d.speed < .24)
    assert.equal(d.reverseLook, 0)
  }
  assert.ok(high < -190 && d.y - high > .35 && d.y - high < .95)
  assert.ok(decelerating > 45 && d.bumpTime < 0 && d.power > .96 && d.wheelSlip > 6)
  const stationary = () => [d.x, d.y, d.speed, d.distance, d.frontLeft, d.frontRight, d.turn]
  const rested = stationary(), spin = d.slipTravel
  const roll = [], pitch = []
  for (let i = 0; i < 180; i++) {
    tick(f, 1, { throttle: 1, across: .42 })
    roll.push(d.roll)
    pitch.push(d.pitch)
  }
  assert.deepEqual(stationary(), rested)
  assert.ok(Math.max(...roll) - Math.min(...roll) > .025 && Math.max(...pitch) - Math.min(...pitch) > .01)
  assert.ok(d.slipTravel > spin + 16 && d.tracks.puffs.length > 0 && d.tracks.puffs.length <= 144)
  assert.equal(d.tracks.marks.length, 0)
  tick(f, 70)
  assert.ok(!d.wheelSlip && !d.speed && Math.abs(d.pitch) < .001 && Math.abs(d.roll) < .001)
  tick(f, 90, { throttle: -1 })
  assert.ok(d.y > rested[1] + 1)
})

test('both ends of the SUV can dip into the river, but even a full-speed run cannot ford it', () => {
  for (const [x, side, direction, approach, speed] of [[-100, 1, 1, 7, 0], [-100, 1, -1, 7, 0], [-617, -1, 1, 45, 26.82]]) {
    const shore = creek(x) + side * bank(x)
    const f = offRoad(x, shore + side * approach, -side * direction, speed)
    const d = f.truck
    let deepest = 0
    for (let i = 0; i < 480; i++) {
      tick(f, 1, { throttle: direction })
      deepest = Math.max(deepest, d.depth)
      assert.ok((d.y - shore) * side > 0 && d.depth < .431)
    }
    assert.ok(deepest > .33 && d.depth > .2 && d.depth < deepest)
    assert.ok(d.tracks.spray.length > 0 && d.tracks.spray.length <= 24)
    assert.ok(d.bumpTime < 0 && !d.speed && direction * d.wheelSlip > 4)
    const stop = d.y
    tick(f, 180, { throttle: -direction })
    assert.ok((d.y - stop) * side > 3 && d.depth === 0 && d.wheelSlip === 0)
  }
})

test('the empty split cargo doors latch on X and the spare moves with the door for the pilot and ball', () => {
  const f = initialFlight(), d = f.truck
  walking(f, d.x - 2.9, d.y, 0)
  f.kit.delivered = true
  const centre = () => ballContact(f, d.x - 2.15, d.y, d.z + 1.01)
  const swung = () => ballContact(f, d.x - 2.66, d.y + .48, d.z + 1.01)
  assert.ok(centre() && !swung())
  for (const open of [true, false]) {
    step(f, { ...neutral(), action: true })
    let moving = false
    for (let i = 0; i < 110; i++) {
      tick(f, 1)
      if (cargoOpening(f) > .05 && cargoOpening(f) < .95) moving = true
    }
    assert.ok(moving)
    assert.equal(d.cargoOpen, open)
    assert.equal(cargoOpening(f), Number(open))
    assert.equal(!!centre(), !open)
    assert.equal(!!swung(), open)
    assert.equal(footing(f, d.x - 2.66, d.y + .48, .025) === undefined, open)
  }
})

test('the apron runner waits for crossing traffic and resumes from planted boots', () => {
  const f = initialFlight(),
    d = f.truck,
    p = f.pilot,
    worker = runner(f)
  Object.assign(d, { x: 15, y: 1, c: -1, s: 0, speed: 4, ready: true, blend: 1 })
  Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y })
  let stopped = false,
    resumed = false
  for (let i = 0; i < 200; i++) {
    const plants = worker.feet.map((b) => !b.start && [b.x, b.y, b.z])
    tick(f, 1, { throttle: i < 65 ? 0.7 : 0, jump: i >= 65 })
    worker.feet.forEach((b, j) => {
      if (plants[j] && !b.start) assert.deepEqual([b.x, b.y, b.z], plants[j])
    })
    if (Math.abs(d.x - worker.x) < 2.6) {
      assert.ok(d.y - worker.y > 1.5)
      if (worker.speed === 0) stopped = true
    }
    if (stopped && worker.y > 1.5) resumed = true
  }
  assert.ok(stopped && resumed)
})

test('a parked pickup interrupts a runner and an approaching driver can stop and reverse clear', () => {
  const f = initialFlight(),
    d = f.truck,
    p = f.pilot,
    worker = runner(f)
  Object.assign(d, { x: 9.5, y: 8, c: 0, s: -1, speed: 3, ready: true, blend: 1 })
  Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y })
  for (let i = 0; i < 146; i++) {
    tick(f, 1, { throttle: 0.7 })
    assert.ok(d.y - worker.y > 2.55)
  }
  assert.equal(d.speed, 0)
  const y = d.y
  tick(f, 80)
  assert.equal(worker.speed, 0)
  assert.ok(worker.waiting > 0 && d.y - worker.y > 2.52)
  tick(f, 90, { throttle: -0.8 })
  assert.ok(d.y > y + 1.5)
})

test('when the bag and cab overlap the displayed bag action wins', () => {
  const f = initialFlight(),
    d = f.truck
  const a = truckStep(d, -1)
  walking(f, a.x, a.y, Math.PI)
  Object.assign(f.kit, { x: a.x - 0.48, y: a.y, z: 0 })
  assert.equal(nearTruck(f), -1)
  tick(f, 100, {}, true)
  assert.equal(f.kit.place, 'hands')
  assert.equal(f.pilot.mode, 'walking')
})

test('the pilot’s hands rest on the wheel or in his lap and each boot pauses on the running board', async () => {
  const { cabPose } = await import('../src/games/chopperValley/truckCab.ts')
  const { truckFoot } = await import('../src/games/chopperValley/pickup.ts')
  const atSeat = (side, t, entering) => cabPose(side, t, entering, 0, 0, null, undefined, side > 0)
  const local = (side, t, entering, d) => {
    const { x, y, yaw, pose } = atSeat(side, t, entering)
    const a = pose.foot(d)
    return [
      x + a.x * Math.cos(yaw) - a.y * Math.sin(yaw),
      y + a.x * Math.sin(yaw) + a.y * Math.cos(yaw),
      a.clearance,
    ]
  }
  for (const side of [-1, 1])
    for (const entering of [false, true])
      for (const d of [-1, 1]) {
        const { pose, x, y, yaw } = atSeat(side, 0, entering)
        assert.deepEqual([x, y, yaw + 0], [-0.045, 0.38 * side, 0])
        // A blocked driver's door can still send him out through the right one.
        if (side < 0) assert.deepEqual(pose.hand(d), cabPose(1, 0, false).pose.hand(d))
        else {
          const [ahead, across, height] = pose.hand(d)
          assert.ok(ahead < 0.3 && across * d > 0.1 && height > 1 && height < 1.1)
        }
        const lead = entering ? side !== d : side === d
        for (const t of lead ? [1.03, 1.17] : [1.37, 1.61]) {
          const [a, b, z] = local(side, t, entering, d)
          assert.ok(Math.abs(a - (lead ? -0.126 : 0.157)) < 1e-6)
          assert.ok(Math.abs(b - side * 0.928) < 1e-6)
          assert.ok(Math.abs(z - 0.372) < 1e-6)
        }
        const [a, b, z] = local(side, 2.81, entering, d)
        assert.ok(Math.abs(a - truckFoot.along + (lead ? 0.132 : -0.132)) < 1e-6)
        assert.ok(Math.abs(b - side * truckFoot.across) < 1e-6 && Math.abs(z) < 1e-6)
      }
})

test('the gravel shoulder supports the low tyres and the pavement supports both boots on exit', () => {
  const f = initialFlight(),
    d = f.truck,
    p = f.pilot
  Object.assign(d, { x: 304, y: 124.5, c: 1, s: 0, speed: 2.41, blend: 1, ready: true })
  Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y, yaw: 0 })
  tick(f, 38, { jump: true })
  tick(f, 7)
  assert.ok(Math.abs(d.grade + streetGround(304,123)/(2*chassis.pickup.halfTrack))<1e-6 && d.grade<0)
  tick(f, 1, {}, true)
  assert.equal(p.mode, 'dismounting')
  for (let i = 0; i < 180 && p.mode === 'dismounting'; i++) {
    tick(f, 1)
    assert.equal(d.cabCover, 1)
  }
  assert.equal(p.mode, 'walking')
  assert.equal(p.z, 0.019)
  for (const foot of p.feet) assert.equal(foot.z + foot.lift, p.z)
  tick(f, 28)
  assert.equal(d.cabCover, 0)
})

test('the door waits for a passing bus and a distant bus yields to the open door', () => {
  for (const x of [316, 325]) {
    const f = { ...initialFlight(), traffic: createTraffic() },
      d = f.truck,
      p = f.pilot,
      bus = f.traffic[0]
    pedestrian(f)
    // Keep the other exit occupied, or the pilot can leave on that side.
    stage(f,'val',[{x:x-.18, y:126.83,z:0}],1.9)
    assert.equal(bus.kind, 'bus')
    Object.assign(d, { x, y: 125.4, c: -1, s: 0, speed: 3.55, side: 1, blend: 1, ready: true })
    Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y, yaw: Math.PI })
    tick(f, 36, { jump: true })
    tick(f, 9)
    tick(f, 1, {}, true)
    if (x === 316) {
      assert.equal(p.mode, 'driving')
      assert.equal(p.feedback, 'Wait for traffic')
      assert.equal(cabVisit(f), undefined)
      tick(f, 174)
      assert.ok(bus.x - d.x > bus.length / 2)
      tick(f, 1, {}, true)
    }
    assert.equal(p.mode, 'dismounting')
    assert.equal(d.side, 1)
    for (let i = 0; i < 315; i++) {
      tick(f, 1)
      assert.ok(Math.abs(bus.x - d.x) > bus.length / 2 + 1.18)
    }
    assert.equal(p.mode, 'walking')
    assert.equal(p.z, 0.019)
    if (x === 325) assert.ok(bus.speed < 0.1)
  }
})

test('the pickup keeps the last walking contacts through the reach and plants a new stance after driving', async () => {
  const { cabPose } = await import('../src/games/chopperValley/truckCab.ts')
  for (const side of [-1, 1]) {
    const f = initialFlight(),
      p = f.pilot,
      d = f.truck
    const s = truckStep(d, side)
    walking(f, s.x - 0.85, s.y + side * 0.18, Math.PI * 0.77)
    tick(f, 1, {}, true)
    for (let i = 0; i < 156 && p.mode === 'toTruck'; i++) tick(f, 1)
    assert.equal(p.mode, 'mounting')
    function check(entering, time) {
      const { x, y, yaw, pose } = cabPose(side, time, entering, 0, 0, d.stance, undefined, d.shotgun)
      return p.feet.map((f) => {
        const b = pose.foot(f.side)
        const u = x + Math.cos(yaw) * b.x - Math.sin(yaw) * b.y
        const v = y + Math.sin(yaw) * b.x + Math.cos(yaw) * b.y
        return [d.x + u * d.c - v * d.s, d.y + u * d.s + v * d.c]
      })
    }
    const planted = () => p.feet.map((f) => [f.x, f.y])
    const close = (a, b) => assert.ok(a.every(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1]) < 0.001))
    close(check(true, 2.81), planted())
    close(check(true, 2.65), planted())
    tick(f, 175)
    assert.equal(p.mode, 'driving')
    tick(f, 1, {}, true)
    assert.equal(p.mode, 'dismounting')
    const end = check(false, 2.81)
    tick(f, 169)
    assert.equal(p.mode, 'walking')
    close(end, planted())
  }
})

test('the pilot reaches each moving handle and brings the pickup door in while stepping down', async () => {
  const { cabPose } = await import('../src/games/chopperValley/truckCab.ts')
  const { cabDoor } = await import('../src/games/chopperValley/pickup.ts')
  const { hingeGrip } = await import('../src/games/chopperValley/doors.ts')
  const { traveller } = await import('../src/games/chopperValley/crew.ts')
  const { pilotId } = await import('../src/games/chopperValley/pilot.ts')
  const { Mesh } = await import('../src/games/chopperValley/geometry.ts')
  const mesh = new Mesh(),
    f = initialFlight()
  const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
  for (const side of [-1, 1])
    for (const entering of [true, false]) {
      let previous
      for (let i = 0; i < 169; i++) {
        const time = i / 60,
          { x, y, yaw, pose } = cabPose(side, time, entering, 0, 0, null, undefined, side > 0)
        const joints = []
        mesh.stamp = () => joints.push(mesh.transform([0, 0, 0]))
        traveller(mesh, f, [x, y, 0], yaw, pilotId, pose)
        // Each arm has a shoulder, elbow and glove in the actual pilot rig.
        for (const elbow of [6, 12]) {
          const glove = joints[elbow + 1]
          if (previous) assert.ok(distance(previous[elbow], joints[elbow]) < 0.135, `elbow snapped at ${i}`)
          assert.ok(
            Math.min(distance(glove, joints[3]), distance(glove, joints[9])) > 0.145,
            `glove through knee at ${i}`,
          )
        }
        const open = cabDoor(time, side, entering)
        const release = side > 0 ? 0.487 : 0.196
        const inside = time >= release && time <= release + 0.048
        const outside = entering && time >= 2.57 && time <= 2.62
        const pull = !entering && time >= 1.58 && time <= 1.79
        if (inside || outside || pull) {
          const [u, v] = hingeGrip(
            0.784,
            0.898,
            pull ? 0.126 : -0.097,
            pull ? 0.733 : outside ? 0.97 : 0.778,
            open,
          )
          const glove = joints[(pull ? -side : side) > 0 ? 13 : 7]
          assert.ok(distance(glove, [u, side * v, pull ? 1.166 : 1.012]) < 0.005, `missed grip at ${i}`)
        }
        if (time < release) assert.equal(open, 0)
        previous = joints
      }
    }
})

test('the cab stays square while reversing on the bank and the driver can get out uphill', () => {
  const f = initialFlight(),
    d = f.truck,
    p = f.pilot
  const yaw = Math.PI / 2 + 1.15
  Object.assign(d, {
    x: bridge.x - 0.61,
    y: -33,
    z: 0.33,
    c: Math.cos(yaw),
    s: Math.sin(yaw),
    side: -1,
    ready: true,
    blend: 1,
  })
  Object.assign(p, { mode: 'driving', focus: 1, x: d.x, y: d.y, z: d.z, yaw })
  tick(f, 18, { throttle: -0.87, across: 0.253 })
  tick(f, 25, { throttle: -0.87 })
  assert.ok(d.speed < -1 && d.reverseLook > 0.95)
  tick(f, 12, { drop: true })
  assert.ok(d.reverseLook > 0.89)
  tick(f, 24, { drop: true })
  tick(f, 16)
  assert.ok(d.reverseLook < 0.1)
  assert.ok(Math.abs(d.speed) < 0.01 && d.grade < -0.12 && d.slope > 0.04)
  const frame = roadFrame(d)
  const base = frame.place([-0.5, 0.8, 0.46])
  const span = (q) => Math.hypot(...frame.place(q).map((v, i) => v - base[i]))
  assert.ok(Math.abs(span([0.7, 0.8, 0.46]) - 1.2) < 1e-8)
  assert.ok(Math.abs(span([-0.5, 0.8, 1.76]) - 1.3) < 1e-8)
  assert.ok(Math.abs(span([0.7, 0.8, 1.76]) - Math.hypot(1.2, 1.3)) < 1e-8)
  step(f, { ...neutral(), vehicle: true, walk: { x: 0, y: 0 } })
  assert.equal(p.mode, 'dismounting')
  assert.equal(d.side, -1)
  const at = truckStep(d, -1)
  tick(f, 169)
  assert.equal(p.mode, 'walking')
  assert.ok(Math.hypot(p.x - at.x, p.y - at.y) < 0.001)
  assert.ok(p.z > d.z + 0.1 && Math.abs(p.z - ground(at.x, at.y)) < 0.001)
})

test('the driver looks into a turn and back across the bench without pulling a hand off the rim', async () => {
  const { cabPose, watchRoad } = await import('../src/games/chopperValley/truckCab.ts')
  const { Mesh } = await import('../src/games/chopperValley/geometry.ts')
  const { traveller } = await import('../src/games/chopperValley/crew.ts')
  const { pilotId } = await import('../src/games/chopperValley/pilot.ts')
  const f = initialFlight(),
    mesh = new Mesh()
  for (const speed of [-4, 12])
    for (const steer of [-0.65, 0, 0.65])
      for (const roll of [-0.08, 0.08])
        for (const pitch of [-0.067, 0.067]) {
          const { x, y, yaw, pose } = cabPose(-1, 0, false, steer)
          Object.assign(f.truck, { speed, steer, roll, pitch, reverseLook: speed < 0 ? 1 : 0 })
          watchRoad(pose, f.truck, 1)
          const j = []
          mesh.stamp = () => j.push(mesh.transform(j.length === 1 ? [0.09, 0, 0.179] : [0, 0, 0]))
          traveller(mesh, f, [x, y, 0], yaw, pilotId, pose)
          assert.ok(j[1][2] > 1.39 && j[1][2] < 1.5)
          if (speed < 0) assert.ok(pose.glance > 1.3)
          else if (steer) assert.equal(Math.sign(pose.glance), Math.sign(steer))
          for (const side of [-1, 1]) {
            const rim = pose.hand(side)
            const glove = j[side > 0 ? 13 : 7]
            assert.ok(Math.hypot(glove[0] - x - rim[0], glove[1] - y - rim[1], glove[2] - rim[2]) < 0.005)
          }
        }
})
