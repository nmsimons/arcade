import test from 'node:test'
import { bladeFinish } from '../src/games/chopperValley/finishes.ts'
import assert from 'node:assert/strict'
import { cockpitPose } from '../src/games/chopperValley/cabin.ts'
import { flightSeat, trainer, utilityShip } from '../src/games/chopperValley/aircraft.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { bootTimes, frontDoor } from '../src/games/chopperValley/boarding.ts'
import { listeningPosition } from '../src/games/chopperValley/audio.ts'
import { airframe, helicopter, LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { crossingTime, doorway, pilotId } from '../src/games/chopperValley/pilot.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { creek } from '../src/games/chopperValley/valley.ts'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} should equal ${b}`)

// Read back the solved joint origins and the actual boots. A change
// to the foot targets alone doesn't guarantee the knees came down.
class CockpitRig extends LiveMesh {
  stamp(mesh) {
    this.joints.push(this.transform([0, 0, 0]))
    super.stamp(mesh)
  }
  at(side, time, entering = false) {
    const { x, y, yaw, pose } = cockpitPose(side, time, entering)
    this.length = 0
    this.joints = []
    const origin = { x: 0, y: 0, z: 0, focus: 0 }
    traveller(this, { ...origin, pilot: origin, time: 0, crash: null }, [x, y, 0], yaw, pilotId, pose)
    return this.joints
  }
}

test('both cockpits give the pilot legroom, two pedal contacts and separate grips', () => {
  const rig = new CockpitRig()
  for (const aircraft of [utilityShip, trainer]) {
    const cabin = airframe({ aircraft })
    for (const side of [-1, 1]) {
      const joints = rig.at(side, 0)
      const [hips, neck] = joints
      close(hips[2], flightSeat.cushion + 0.1)
      assert.ok(Math.abs(neck[0] - hips[0]) < 0.09)
      for (let foot = 0; foot < 2; foot++) {
        const [hip, knee] = joints.slice(2 + 6 * foot)
        const [hx, hy, hz, tx, ty, tz] = rig.soles.slice(6 * foot)
        assert.ok(hx - hip[0] > 0.73 && hip[2] - hz > 0.3, 'heel well forward of the cushion')
        assert.ok(knee[0] - hip[0] > 0.41 && knee[2] < hip[2] + 0.12, 'thigh nearly level')
        assert.ok(tx > hx + 0.17 && tz > hz + 0.1, 'toe up on the pedal')
        // A real crossbar runs under each toe in both airframes.
        const data = cabin.interior.data
        let contact = false
        for (let i = 0; i < data.length; i += 5) {
          if (Math.abs(data[i + 1] - ty) < 0.09 && Math.hypot(data[i] - tx, data[i + 2] + 1.45 - tz) < 0.04)
            contact = true
        }
        assert.ok(contact && Math.abs(hy - ty) < 0.01)
      }
      const left = joints[7], right = joints[13]
      assert.ok(left[1] < hips[1] - 0.26 && left[2] > hips[2], 'collective beside the left thigh')
      assert.ok(Math.abs(right[1] - hips[1]) < 0.05 && right[2] > joints[9][2] + 0.15, 'cyclic above the knees')
      assert.deepEqual(rig.at(side, 0, true), joints)
    }
  }
})

test('the legs clear the cockpit floor while turning from either set of pedals to the tread', () => {
  const rig = new CockpitRig()
  for (const side of [-1, 1]) for (const entering of [false, true]) {
    let previous
    for (let tick = 0; tick <= 100; tick++) {
      const joints = rig.at(side, tick / 60, entering)
      const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      assert.ok(distance(joints[3], joints[9]) > 0.19, 'knees stay apart')
      if (previous) for (const i of [3, 4, 9, 10])
        assert.ok(distance(joints[i], previous[i]) < 0.085, 'no one-frame knee or boot jump')
      for (let i = 0; i < rig.length; i += 5) {
        if (Math.abs(rig.buffer[i + 1]) < 0.98 && rig.buffer[i] < 1.235)
          assert.ok(rig.buffer[i + 2] >= 0.887, 'no part of a boot or shin below the cabin floor')
      }
      previous = joints
    }
  }
})

test('each boot clears the sill, holds the tread and lands at the doorway on either side', () => {
  for (const side of [1, -1])
    for (const entering of [true, false])
      for (const rear of [true, false]) {
        const height = rear ? 0 : -0.14
        const at = (t) => cockpitPose(side, t, entering, rear, height)
        const end = at(crossingTime)
        const door = doorway({ x: 0, y: 0, yaw: 0 }, side)
        close(end.x, rear ? -0.95 : door.x)
        close(end.y, door.y)
        close(end.yaw, ((entering ? -1 : 1) * side * Math.PI) / 2)
        for (const d of [1, -1]) {
          const boot = (time) => {
            const { x, y, yaw, pose } = at(time)
            const foot = pose.foot(d)
            return [
              x + Math.cos(yaw) * foot.x - Math.sin(yaw) * foot.y,
              y + Math.sin(yaw) * foot.x + Math.cos(yaw) * foot.y,
              foot.clearance,
              yaw + foot.yaw,
            ]
          }
          const timing = (entering ? -d : d) === side ? bootTimes.lead : bootTimes.trail
          const planted = boot(timing.step)
          close(planted[2], 0.462)
          assert.ok(planted[0] >= -1.32 && planted[0] <= 0.63)
          assert.ok(side * planted[1] >= 0.987 && side * planted[1] <= 1.247)
          for (let t = timing.step; t <= timing.leaveStep; t += 1 / 60)
            boot(t).forEach((value, i) => close(value, planted[i]))
          for (let t = 0; t < timing.step; t += 1 / 60) {
            const [, y, z] = boot(t)
            if (z < 0.888) assert.ok(y * side > 1.15)
          }
          close(boot(crossingTime)[2], height)
        }
      }
})

test('the front door is shut at rest and clear before the pilot takes the step', () => {
  for (const t of [0, 0.2, crossingTime, 5]) close(frontDoor(t), 0)
  for (const t of [bootTimes.lead.step, bootTimes.trail.step, bootTimes.lead.ground]) close(frontDoor(t), 1)
  const f = initialFlight()
  f.pilot.side = -1
  step(f, { ...neutral(), interact: true })
  assert.equal(f.pilot.mode, 'exiting')
  assert.equal(f.pilot.side, -1)
})

test('a named passenger fills a seat close up, and ballast adds no people at either scale', () => {
  const f = initialFlight()
  const stream = new LiveMesh()
  const view = framing(f, 0, 1140, 680, false)
  const triangles = (zoom) => {
    helicopter(f, 0, { ...view, zoom }, stream)
    assert.ok(stream.buffer.subarray(stream.aircraftStart, stream.solidLength).every(Number.isFinite))
    return (stream.solidLength - stream.aircraftStart) / 15
  }
  const distant = triangles(10)
  const near = triangles(60)
  assert.ok(distant < near)
  for (const n of [1, 2, 3]) {
    step(f, neutral(), 0, n)
    assert.equal(triangles(60), near)
    assert.equal(triangles(10), distant)
  }
  f.pilot.ballast = 0
  const person = f.staff.splice(f.staff.findIndex(a=>a.profile.id==='kit'),1)[0]
  f.rider={mode:'riding', side:1,person}
  assert.ok(triangles(60)>near)
  assert.equal(triangles(10),distant)
})

test('the river comes into earshot as the pilot leaves the aircraft', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { x: 90, y: creek(90), z: 0 })
  const seat = listeningPosition(f)
  close(seat.proximity, 1)
  f.pilot.focus = 1
  const bank = listeningPosition(f)
  close(bank.wet, 1)
  assert.ok(bank.proximity < 0.1 && bank.wet > seat.wet)
})

test('the outside glove pulls the hinged handle then bears weight on the jamb above the tread', () => {
  for (const side of [-1, 1]) {
    const wrist = (t) => {
      const { x, y, yaw, pose } = cockpitPose(side, t, true)
      const [a, b, z] = pose.hand(side)
      close(pose.gripWeight(side), 1)
      return [
        x + a * Math.cos(yaw) - b * Math.sin(yaw),
        side * (y + a * Math.sin(yaw) + b * Math.cos(yaw)),
        z,
      ]
    }
    const [u, v, h] = wrist(2.61)
    for (let t = 2.61; t > 2.515; t -= 1 / 60) {
      const a = frontDoor(t) * 1.38,
        c = Math.cos(a),
        s = Math.sin(a)
      const [x, y, z] = wrist(t)
      close(x, 1.23 + (u - 1.23) * c + (v - 1.022) * s)
      close(y, 1.022 + (v - 1.022) * c - (u - 1.23) * s)
      close(z, h)
    }
    const hold = wrist(2)
    assert.ok(hold[2] > 1.5)
    for (let t = 1.66; t < 2.04; t += 1 / 60) wrist(t).forEach((v, i) => close(v, hold[i]))
  }
})

test('the swept fins have closed leading and trailing edges at both detail levels', () => {
  const f = Object.assign(initialFlight(), { yaw: 0 })
  const stream = new LiveMesh()
  for (const zoom of [10, 60]) {
    const a = helicopter(f, 0, { ...framing(f, 0, 1140, 680, false), zoom }, stream)
    // Sight along the boom through the centre of each fin. Both edges
    // must cross the centre plane, including the cream band near the tip.
    for (const [height, paint] of [[-0.2, 0xf9610d], [1.3, 0xf9610d], [1.75, 0xfff0c9]]) {
      const edges = []
      for (let i = stream.aircraftStart; i < stream.shadowLength; i += 15) {
        if (a[i + 3] !== paint || a[i] > -5.7) continue
        const y = [a[i + 1], a[i + 6], a[i + 11]]
        const z = [a[i + 2], a[i + 7], a[i + 12]]
        if (Math.min(...y) >= 0 || Math.max(...y) <= 0) continue
        if (Math.min(...z) < 1.45 + height && Math.max(...z) > 1.45 + height) edges.push(a[i])
      }
      assert.ok(Math.max(...edges) - Math.min(...edges) > 0.25)
    }
  }
})

test('all four rotor blades retain thickness through the painted tips', () => {
  const f = Object.assign(initialFlight(), { yaw: 0, phase: 0 })
  const stream = new LiveMesh()
  const a = helicopter(f, 0, undefined, stream)
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    for (const paint of [0x293239, 0xf9610d, 0xfff0c9]) {
      const heights = []
      for (let i = stream.shadowLength; i < stream.solidLength; i += 5) {
        // Ignore the translucent sweep and sample the actual blade.
        if (a[i + 4] !== bladeFinish || a[i + 3] !== paint || a[i + 2] < 3) continue
        if (x * a[i] + y * a[i + 1] > 4.9) heights.push(a[i + 2])
      }
      const thickness = Math.max(...heights) - Math.min(...heights)
      assert.ok(thickness > 0.015 && thickness < 0.04)
    }
  }
})

test('the filler cap stays on the left quarter in close and flight meshes', () => {
  const f = initialFlight(undefined, 0, true)
  const stream = new LiveMesh()
  for (const flying of [false, true]) {
    Object.assign(f, { yaw: flying ? Math.PI : 0, grounded: !flying, z: flying ? 55 : 0 })
    for (const zoom of [10, 60]) {
      const mesh = helicopter(f, 0, { ...framing(f, 0, 1140, 680, false), zoom }, stream)
      const cap = []
      for (let i = stream.aircraftStart; i < stream.shadowLength; i += 5) {
        if (mesh[i + 3] !== 0xd9a343) continue
        const sign = flying ? -1 : 1
        cap.push([sign * mesh[i], sign * mesh[i + 1], mesh[i + 2] - f.z])
      }
      assert.ok(cap.length > 0)
      for (const [x, y, z] of cap) {
        assert.ok(Math.abs(x + 1.82) < 0.06 && Math.abs(y + 1) < 0.035 && Math.abs(z - 1.245) < 0.06)
      }
    }
  }
})
