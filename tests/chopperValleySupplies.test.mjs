import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight, neutral, step, dt } from '../src/games/chopperValley/flight.ts'
import { bagAction, payload, sliderOpen } from '../src/games/chopperValley/supplies.ts'
import { bagPose } from '../src/games/chopperValley/medicalBag.ts'
import { pads } from '../src/games/chopperValley/valley.ts'
import { footCamera, orbitPilot } from '../src/games/chopperValley/view.ts'
import { helicopter, LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { footing } from '../src/games/chopperValley/traversal.ts'

const use = { ...neutral(), interact: true }
const rest = neutral()

function standAt(f, x, y, yaw) {
  Object.assign(f.pilot, { mode: 'walking', focus: 1, x, y, z: f.z, yaw })
  stand(f.pilot)
}

test('the starting kit rests on a reachable surface in each launch area', () => {
  for (const f of pads.map((_, i) => initialFlight(undefined, i))) {
    const { x, y, z } = f.kit
    assert.equal(footing(f, x, y, z), z, f.region?.name)
    assert.equal(footing(f, x - 0.48, y, z), z)
  }
})

test('a pilot who left at flight RPM can still get back in without starting a transfer', () => {
  const f = initialFlight()
  f.kit.place = 'aboard'
  f.lever = 0
  step(f, { ...rest, vehicle: true })
  for (let i = 0; i < 190; i++) step(f, rest)
  assert.ok(f.unattended && f.grounded)
  standAt(f, 1.72, 1.3, Math.PI)
  assert.equal(bagAction(f), undefined)
  step(f, { ...rest, vehicle: true })
  for (let i = 0; i < 260; i++) step(f, rest)
  assert.equal(f.kit.place, 'aboard')
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(f.unattended, 0)
})

test('the rear door follows the pilot on either side and the bag clears its sill', () => {
  for (const side of [-1, 1]) {
    const f = initialFlight(undefined, 0, true)
    standAt(f, 1.72 * side, 0.95, side > 0 ? Math.PI : 0)
    f.kit.place = 'hands'
    const camera = footCamera(0.6 * side)
    for (const action of ['load', 'unload']) {
      if (action === 'unload') standAt(f, 1.72 * side, 1.3, side > 0 ? Math.PI : 0)
      assert.equal(bagAction(f), action)
      step(f, use)
      let open = 0
      let prev = bagPose(f)
      for (let i = 0; i < 210 && f.kit.transfer; i++) {
        step(f, rest)
        orbitPilot(camera, f, { x: 0, y: 0, orbit: 0, tilt: 0 }, true, dt)
        const current = bagPose(f)
        const amount = sliderOpen(f.kit)
        open = Math.max(amount, open)
        assert.ok(Math.hypot(prev.x - current.x, prev.y - current.y, prev.z - current.z) < 0.1)
        if (Math.abs(current.x * side - 1) < 0.16) {
          assert.ok(amount > 0.7)
          assert.ok(current.z >= 0.888)
        }
        prev = current
      }
      assert.ok(open > 0.7)
      assert.equal(sliderOpen(f.kit), 0)
      assert.equal(f.kit.place, action === 'load' ? 'aboard' : 'hands')
      assert.equal(f.pilot.mode, 'walking')
    }
  }
})

// The door post and the front seat back stand just ahead of the opening.
// Measure the drawn pilot, since a clear glove path can still put a
// shoulder or a hip through the frame.
test('the pilot leans through the open slider without passing through the door post or front seat', () => {
  const mesh = new LiveMesh()
  for (const action of ['load', 'unload']) for (const side of [-1, 1]) {
    const f = initialFlight(undefined, 0, true)
    f.kit.freight = 'relay'
    f.kit.place = action === 'load' ? 'hands' : 'aboard'
    standAt(f, f.x + 1.72 * side, f.y + 0.5, side > 0 ? Math.PI : 0)
    step(f, { ...rest, action: true })
    assert.equal(f.kit.transfer?.action, action)
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
    let past = -Infinity, seat = 0, frames = 0
    for (let i = 0; i < 210 && f.kit.transfer; i++) {
      step(f, rest)
      if (i % 4) continue
      const drawn = helicopter(f, 0, undefined, mesh)
      frames++
      for (let j = mesh.bodyStart; j + 14 < mesh.pilotEnd; j += 15) {
        const corners = [0, 5, 10].map(k => {
          const x = drawn[j + k] - f.x, y = drawn[j + k + 1] - f.y
          return [x * c + y * s, Math.abs(y * c - x * s), drawn[j + k + 2] - f.z]
        })
        for (let k = 0; k < 3; k++) for (const t of [0, 0.25, 0.5, 0.75]) {
          const [along, across, up] = corners[k].map((v, n) => v + (corners[(k + 1) % 3][n] - v) * t)
          if (up < 0.9 || up > 2.4) continue
          if (across > 0.96 && across < 1.04) past = Math.max(past, along)
          if (along > 0.15 && along < 0.25 && across > 0.42 && across < 0.78 && up < 1.7) seat++
        }
      }
    }
    assert.ok(frames > 20)
    assert.ok(past < -0.24, `${action} ${side}: body reaches ${past.toFixed(3)} at the skin`)
    assert.equal(seat, 0, `${action} ${side}: body inside the seat back`)
  }
})

test('a load changes hover power without occupying a seat or changing the pilot input', () => {
  const a = initialFlight(),
    b = initialFlight()
  b.kit.place = 'aboard'
  for (const f of [a, b]) {
    Object.assign(f, { grounded: false, z: 30, lever: 0.54 })
    for (let i = 0; i < 60; i++) step(f, rest)
    assert.equal(f.pilot.ballast, 0)
    assert.equal(f.lever, 0.54)
  }
  assert.ok(payload(b, 3) > 3)
  assert.ok(a.z > b.z)
  assert.equal(b.kit.place, 'aboard')
})

test('a poor placement keeps the bag in hand and leaves the climbing controls free after release', () => {
  const f = initialFlight()
  f.kit.place = 'hands'
  standAt(f, -12.4, 5, Math.PI)
  step(f, use)
  assert.equal(f.kit.transfer, null)
  assert.equal(f.kit.place, 'hands')
  standAt(f, 6, 2, 0)
  step(f, use)
  for (let i = 0; i < 100; i++) step(f, rest)
  assert.equal(f.kit.place, 'ground')
  const location = bagPose(f)
  step(f, { ...rest, walk: { x: 0, y: 0, jump: true } })
  assert.equal(f.pilot.travel.mode, 'air')
  assert.deepEqual(bagPose(f), location)
})

test('the bag stays in a glove until supported and the other boot waits for a foothold', async () => {
  const { handlingBag } = await import('../src/games/chopperValley/medicalBag.ts')
  const { outdoorPose } = await import('../src/games/chopperValley/traversalPose.ts')
  const { traveller } = await import('../src/games/chopperValley/crew.ts')
  const { Mesh } = await import('../src/games/chopperValley/geometry.ts')
  const { pilotId } = await import('../src/games/chopperValley/pilot.ts')
  const mesh = new Mesh()
  for (const action of ['pick', 'put', 'pack', 'take', 'load', 'unload'])
    for (const side of [-1, 1]) {
      const f = initialFlight(),
        p = f.pilot,
        k = f.kit,
        d = f.truck
      const cargo = action === 'load' || action === 'unload'
      if (cargo) standAt(f, 1.72 * side, action === 'load' ? 0.95 : 1.2, side > 0 ? Math.PI : 0)
      else if (action === 'pack' || action === 'take') standAt(f, d.x - 2.9, d.y, 0)
      else {
        k.yaw = side > 0 ? Math.PI / 2 : 0
        standAt(f, k.x - 0.81, k.y, 0)
      }
      k.place =
        action === 'pick' ? 'ground' : action === 'take' ? 'truck' : action === 'unload' ? 'aboard' : 'hands'
      assert.equal(bagAction(f), action)
      const final =
        action === 'load' ? 'aboard' : action === 'pack' ? 'truck' : action === 'put' ? 'ground' : 'hands'
      step(f, use)
      let last, previousAxes, previousJoints,
        supported = 0,
        held = 0
      for (let i = 0; i < 200 && k.transfer; i++) {
        step(f, rest)
        if (!k.transfer?.time) continue
        const pose = outdoorPose(p)
        const bag = bagPose(f, pose)
        const feet = [pose.foot(-1), pose.foot(1)]
        if (cargo) {
          const onStep = feet.filter((v) => Math.abs(v.clearance - 0.462) < 0.001)
          if (onStep.length === 2) supported++
          assert.ok(
            onStep.length || feet.some((v) => Math.abs(v.clearance) < 0.001),
            `both boots off at ${action} ${i}`,
          )
        }
        const joints = [], axes = []
        mesh.stamp = () => {
          const joint = mesh.transform([0, 0, 0])
          joints.push(joint)
          // A glove can roll around the handle without moving the
          // thumb. Check both the thumb and the back of the hand.
          if (joints.length === 8 || joints.length === 14)
            for (const axis of [[1, 0, 0], [0, 0, 1]])
              axes.push(mesh.transform(axis).map((v, i) => v - joint[i]))
        }
        traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, pose)
        if (previousAxes) {
          for (const [index, axis] of axes.entries()) {
            const dot = axis.reduce((n, v, j) => n + v * previousAxes[index][j], 0)
            assert.ok(dot > 0.5, `glove turned over 60 degrees in one frame at ${action} ${i}`)
          }
          for (const elbow of [6, 12]) {
            const delta = joints[elbow].map((v, j) => v - previousJoints[elbow][j])
            assert.ok(Math.hypot(...delta) < 0.15, `elbow snapped at ${action} ${i}`)
          }
        }
        previousAxes = axes
        previousJoints = joints
        const handle = ([x, y, z]) => {
          const a = x - bag.x,
            b = y - bag.y,
            c = Math.cos(bag.yaw),
            s = Math.sin(bag.yaw)
          return (
            Math.abs(a * c + b * s) < 0.112 &&
            Math.abs(Math.abs(b * c - a * s) - 0.245) < 0.064 &&
            Math.abs(z - bag.z - 0.202) < 0.073
          )
        }
        if (last && Math.hypot(bag.x - last.x, bag.y - last.y, bag.z - last.z) > 0.004) {
          assert.ok(handle(joints[7]) || handle(joints[13]), `bag moved without a hand at ${action} ${i}`)
          assert.ok(handlingBag(f))
          held++
        }
        last = bag
      }
      assert.ok(held > 12)
      if (cargo) assert.ok(supported >= 8)
      assert.equal(k.place, final)
      assert.equal(handlingBag(f), final === 'hands' || final === 'ground')
      const end = bagPose(f)
      assert.ok(Math.hypot(last.x - end.x, last.y - end.y, last.z - end.z) < 0.03)
    }
})

test('E boards at either cockpit step with cargo still aboard and X deliberately unloads it', () => {
  for (const side of [-1, 1]) for (const unload of [false, true]) {
    const f = initialFlight(undefined, 0, true)
    standAt(f, 1.72 * side, .63, side > 0 ? Math.PI : 0)
    f.kit.place = 'aboard'
    f.kit.freight = 'relay'
    assert.equal(bagAction(f), 'unload')
    step(f, { ...rest, interact: !unload, action: unload })
    for (let i = 0; i < 270; i++) step(f, rest)
    assert.equal(f.kit.place, unload ? 'hands' : 'aboard')
    assert.equal(f.pilot.mode, unload ? 'walking' : 'seated')
  }
})
