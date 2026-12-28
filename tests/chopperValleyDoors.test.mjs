import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { jog } from './helpers/chopper-valley-pilot.mjs'
import { equipmentVisit, visit, trafficWait } from '../src/games/chopperValley/boarding.ts'
import { doorway, nearDoor, runSpeed, walkSpeed } from '../src/games/chopperValley/pilot.ts'
import { updateTraffic } from '../src/games/chopperValley/traffic.ts'
import { onFoot, relaxedJogSpeed } from '../src/games/chopperValley/input.ts'
import { pilotPose } from '../src/games/chopperValley/footwork.ts'
import { plant } from '../src/games/chopperValley/gait.ts'
import { framing, footCamera, orbitPilot, behind } from '../src/games/chopperValley/view.ts'
import { drawDoors } from '../src/games/chopperValley/doors.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { helicopter, fuselage, Mesh } from '../src/games/chopperValley/geometry.ts'
import { fleetModels } from '../src/games/chopperValley/life.ts'
import { bridge, bays } from '../src/games/chopperValley/valley.ts'

test('each door panel moves independently and closes back onto its original skin', () => {
  const models = fleetModels(Mesh)
  assert.equal(models.parked.length, bays.length)
  const moving = ['car', 'sedan', 'ambulance', 'timber', 'bus'].map((k) => models[k])
  assert.deepEqual(
    moving.map((m) => m.leaves.length),
    [5, 4, 4, 2, 2],
  )
  const motions = new Set()
  for (const model of [fuselage(), ...moving, ...models.parked.map((p) => p.model)]) {
    assert.ok(model.leaves.length)
    for (const leaf of model.leaves) {
      motions.add(leaf.motion)
      const pose = (fraction) => {
        const m = new Mesh()
        drawDoors(m, { ...model, leaves: [leaf] }, fraction)
        assert.ok(m.data.length && m.data.length % 15 === 0 && m.data.every(Number.isFinite))
        return m.data
      }
      const shut = pose(0)
      const half = pose(0.5)
      const open = pose(1)
      assert.notDeepEqual(shut, half)
      assert.notDeepEqual(half, open)
      assert.deepEqual(pose(0), shut)
    }
  }
  assert.deepEqual([...motions].sort(), ['drop', 'hinge', 'lift', 'reverse', 'shutter', 'slide'])
})

test('opening a door leaves every seat, dashboard and floor triangle intact in the cab', () => {
  const models = fleetModels(Mesh)
  function check(id, road, parked) {
    const fixtures = new Set()
    for (let i = 0; i < road.closed.data.length; i += 15) {
      if (road.closed.data[i + 4] === 0) fixtures.add(road.closed.data[i + 3])
    }
    assert.ok(fixtures.size >= 2, id)
    // Ignore door liners and steps added after cutting the original shell.
    const cabin = ({ data }) => {
      const triangles = []
      for (let i = 0; i < data.length; i += 15) {
        if (data[i + 4] === 0 && fixtures.has(data[i + 3])) triangles.push(...data.slice(i, i + 15))
      }
      return triangles
    }
    for (const model of parked ? [road, parked] : [road]) {
      for (const { panel } of model.leaves) assert.equal(cabin(panel).length, 0, id)
      assert.deepEqual(cabin(model.body), cabin(road.closed), id)
    }
  }
  for (const id of ['market', 'tools', 'guest', 'engine']) {
    const car = models.parked[bays.findIndex((b) => b.id === id)]
    check(id, car.mobile, car.model)
  }
  for (const id of ['bus', 'ambulance', 'timber', 'freight']) check(id, models[id])
})

function advance(f, ticks, input = {}, passengers = 0) {
  for (let i = 0; i < ticks; i++) step(f, { ...neutral(), ...input }, 0, passengers)
}
const use = (f) => advance(f, 1, { interact: true })

test('one person moves just the door they use, including both leaves on a bus', () => {
  const models = fleetModels(Mesh)
  for (const model of [models.car, models.bus, models.ambulance]) {
    const closed = new Mesh(),
      open = new Mesh()
    drawDoors(closed, model, 0)
    drawDoors(open, model, 1)
    let offset = 0
    for (const [i, leaf] of model.leaves.entries()) {
      const end = offset + leaf.panel.data.length
      const same = closed.data.slice(offset, end).every((value, j) => value === open.data[offset + j])
      assert.equal(same, i > 0 && model !== models.bus)
      offset = end
    }
  }
  for (let tick = 0; tick < 1200; tick++) {
    const t = tick / 60
    const v = visit(t)
    if (v?.open) assert.ok(v.distance < 0.35)
    const locker = equipmentVisit(t)
    if (locker.open) {
      assert.equal(locker.user.open, 0)
      assert.ok(locker.user.distance > 2.45)
      assert.equal(locker.user.gait.walk, 0)
    }
  }
})

test('vehicles wait for walkers and stay closed on the bridge', () => {
  const f = { ...initialFlight(), traffic: createTraffic(), x: bridge.x, y: bridge.y, z: bridge.height }
  advance(f, 720)
  const truck = f.traffic.find((car) => car.kind === 'timber' && car.pace === 0)
  assert.equal(truck.door, 0)
  const world = { ...initialFlight(), traffic: createTraffic(), x: 335, y: 119 }
  const bus = world.traffic.find((car) => car.kind === 'bus')
  let left = false,
    returned = false
  for (let i = 0; i < 1800; i++) {
    world.time += 1 / 60
    updateTraffic(world, 1 / 60)
    for (const car of world.traffic) if (car.speed > 0) assert.equal(car.door, 0)
    const v = visit(bus.waiting - trafficWait)
    if (!v) continue
    assert.equal(bus.speed, 0)
    if (v.distance > 1) {
      left = true
      world.z = 30
      assert.equal(bus.door, 0)
    }
    if (left && v.entering && v.open === 1) returned = true
  }
  assert.ok(left && returned && bus.speed > 0)
})

test('ballast affects the aircraft without creating a passenger or a visit to the pad', () => {
  const f = initialFlight()
  const people = f.staff.map(person => person.profile.id)
  advance(f, 480, { collectiveTarget: 0 })
  assert.equal(f.pilot.mode, 'seated')
  advance(f, 295, {}, 3)
  assert.equal(f.pilot.ballast, 3)
  advance(f, 120, { collectiveTarget: 1 }, 3)
  assert.ok(!f.grounded)
  assert.equal(f.rider, null)
  assert.deepEqual(f.staff.map(person => person.profile.id), people)
  assert.equal(f.pilot.visitor, undefined)
})

test('the pilot exits onto the ground, runs, walks back, boards and flies again', () => {
  const f = initialFlight()
  use(f)
  assert.equal(f.pilot.mode, 'exiting')
  for (let i = 0; i < 180; i++) {
    advance(f, 1, { collectiveTarget: 1 })
    if (i % 5 === 0) assert.ok(helicopter(f).every(Number.isFinite))
  }
  const p = f.pilot
  assert.equal(p.mode, 'walking')
  const door = doorway(f)
  assert.equal(p.x, door.x)
  advance(f, 60, { walk: jog({ x: 1 }), collectiveTarget: 1 })
  assert.ok(p.x > door.x + 2.9 && p.blend === 1)
  assert.equal(f.lever, 0)
  assert.equal(nearDoor(f), 0)
  use(f)
  assert.equal(p.mode, 'walking')
  const view = framing(f, 0, 800, 600, false)
  assert.equal(view.centerX, p.x)
  assert.equal(view.centerY, p.y)
  advance(f, 166, { walk: { x: -walkSpeed / runSpeed, y: 0 } })
  assert.ok(p.blend < 0.05 && p.x > door.x + 0.5)
  use(f)
  assert.equal(p.mode, 'approaching')
  advance(f, 260)
  assert.equal(p.mode, 'seated')
  assert.equal(p.focus, 0)
  advance(f, 180, { collectiveTarget: 1 })
  assert.ok(!f.grounded && f.z > 0)
  use(f)
  assert.equal(p.mode, 'seated')
  assert.ok(!p.rappel && !f.autoHover)
  assert.match(p.feedback, /auto-hover/)
})

test('the pilot cannot pass through skids or walk off a roof, and can board from the other side', () => {
  const f = { ...initialFlight(), x: -18, y: -72, z: 6 }
  use(f)
  advance(f, 180)
  const run = (x, y, ticks) => advance(f, ticks, { walk: jog({ x, y }) })
  run(-1, 0, 60)
  assert.ok(f.pilot.x >= f.x + 1.29)
  run(0, -1, 49)
  run(-1, 0, 33)
  run(0, 1, 47)
  assert.equal(nearDoor(f), -1)
  use(f)
  advance(f, 240)
  assert.equal(f.pilot.mode, 'seated')
  use(f)
  advance(f, 180)
  run(1, 0, 300)
  assert.ok(f.pilot.x < -9 && f.pilot.z === 6)
  const stick = onFoot(new Set(), Math.PI / 2, { axes: [0, -1], buttons: Array(8).fill({ pressed: true }) })
  assert.ok(stick.x < -0.99 && Math.abs(stick.y) < 0.01)
})

test('the sole stays in world space across turns, gait transitions, stops and restarts', () => {
  const f = initialFlight()
  use(f)
  advance(f, 180)
  const p = f.pilot
  const previous = []
  let contacts = 0,
    running = 0,
    walking = 0,
    mixed = 0,
    air = 0
  for (let i = 0; i < 1200; i++) {
    const t = i / 60
    const angle = t < 4 ? 0 : t < 6 ? Math.PI : Math.sin(t * 1.6) * Math.PI
    const amount = t < 4 ? t / 4 : t < 6 ? 1 : t < 12 ? 0.47 : t < 15 ? 0 : t < 18 ? 0.85 : 0
    const walk = onFoot(new Set(), 0, {
      axes: [Math.cos(angle) * amount, Math.sin(angle) * amount],
      buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: i === 5 })),
    })
    advance(f, 1, { walk })
    const pose = pilotPose(p)
    assert.ok(Number.isFinite(pose.gait.height))
    let support = 0
    for (const side of [-1, 1]) {
      const foot = pose.foot(side)
      const leg = plant(undefined, side, pose.gait.shift, pose.gait.pelvis, foot, pose.action.hipRoll, pose.hipX)
      assert.ok(leg.reach > 0.72)
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw)
      // Reconstruct the boot anchor from the actual rendered coordinates.
      const x = p.x + foot.x * c - foot.y * s,
        y = p.y + foot.x * s + foot.y * c
      const yaw = p.yaw + foot.yaw
      const last = previous[side]
      const down = foot.clearance === 0
      if (down) support++
      if (down && last?.down) {
        contacts++
        assert.ok(Math.hypot(x - last.x, y - last.y) < 1e-8)
        assert.ok(Math.abs(yaw - last.yaw) < 1e-8)
        if (p.blend === 1) running++
        else if (p.blend === 0 && p.speed > 0.3) walking++
        else if (p.blend > 0 && p.blend < 1) mixed++
      }
      previous[side] = { x, y, yaw, down }
    }
    if (!support && p.blend === 1) air++
  }
  assert.ok(contacts > 850 && running > 40 && walking > 80 && mixed > 50 && air > 5)
  assert.equal(p.speed, 0)
  assert.ok(p.feet.every((foot) => !foot.start))
})

test('the left stick controls speed independently of the trigger, and the right stick orbits then releases to follow', () => {
  const f = initialFlight()
  use(f)
  advance(f, 180)
  const camera = footCamera(0)
  const input = (x, r = 0, tilt = 0, rt = false) =>
    onFoot(new Set(), camera.steering, {
      axes: [x, 0, r, tilt],
      buttons: Array.from({ length: 8 }, (_, i) => ({
        pressed: i === 7 && rt,
        value: i === 7 && rt ? 1 : 0,
      })),
    })
  assert.deepEqual(input(0.5), input(0.5, 0, 0, true))
  assert.equal(input(0.11).x, 0)
  for (let i = 0; i < 120; i++) {
    const walk = input(i < 60 ? 0.5 : 1)
    advance(f, 1, { walk })
    orbitPilot(camera, f, walk, true, 1 / 60)
    if (i === 59) assert.ok(f.pilot.speed > 1.45 && f.pilot.speed < 1.65)
  }
  assert.ok(Math.abs(f.pilot.speed - relaxedJogSpeed) < 0.01)
  assert.ok(Math.abs(f.pilot.y - 0.63) < 0.001)
  const start = camera.rotation
  for (let i = 0; i < 55; i++) orbitPilot(camera, f, input(0, 0.85, 0.6), true, 1 / 60)
  assert.ok(camera.rotation < start - 1 && camera.tilt > 0.12)
  for (let i = 0; i < 520; i++) orbitPilot(camera, f, input(0), true, 1 / 60)
  assert.ok(Math.cos(camera.rotation - behind(f.pilot.yaw)) > 0.995)
  assert.ok(camera.tilt < 0.01)
})

test('the hips take the weight before the chest and helmet at every pace', () => {
  const p = initialFlight().pilot
  p.effort = 1
  for (const blend of [0, 0.5, 1]) {
    p.blend = blend
    const hips = [],
      chest = [],
      head = []
    for (let tick = 0; tick < 100; tick++) {
      p.phase = tick / 100
      const { gait, action } = pilotPose(p)
      hips.push(gait.height)
      chest.push(gait.height + action.chest)
      head.push(gait.height + action.head)
    }
    const low = (samples) => samples.indexOf(Math.min(...samples))
    const travel = (samples) => Math.max(...samples) - Math.min(...samples)
    assert.ok(low(hips) < low(chest) && low(chest) < low(head))
    assert.ok(low(head) - low(hips) < 10)
    assert.ok(travel(hips) > travel(chest) && travel(chest) > travel(head))
    assert.ok(travel(head) > travel(hips) * 0.5)
  }
})

test('the pilot releases the headset gradually and carries the arm swing through a stop', () => {
  const f = initialFlight()
  use(f)
  advance(f, 180)
  const arms = () => pilotPose(f.pilot).action
  for (let i = 0; i < 180 && arms().radio < 1; i++) advance(f, 1)
  assert.equal(arms().radio, 1)
  const run = { walk: { x: 1, y: 0 } }
  for (let i = 0; i < 60; i++) {
    const before = arms()
    advance(f, 1, run)
    const after = arms()
    assert.ok(after.radio <= before.radio && before.radio - after.radio < 0.1)
    assert.ok(Math.abs(after.swing - before.swing) < 0.2)
  }
  assert.equal(arms().radio, 0)
  for (let i = 0; i < 30 && f.pilot.speed; i++) advance(f, 1)
  assert.equal(f.pilot.speed, 0)
  assert.ok(Math.hypot(arms().swing, arms().follow) > 0.05)
  advance(f, 30)
  assert.ok(Math.hypot(arms().swing, arms().follow) < 0.001)
})

test('the pilot brakes through a reversal without snapping to the opposite heading', () => {
  const f = initialFlight()
  use(f)
  advance(f, 180)
  advance(f, 48, { walk: { x: 1, y: 0 } })
  assert.ok(f.pilot.vx > runSpeed - 0.01)
  for (let i = 0; i < 45; i++) {
    const { vx, yaw } = f.pilot
    advance(f, 1, { walk: { x: -1, y: 0 } })
    assert.ok(Math.abs(f.pilot.vx - vx) <= 74 / 60 + 1e-6)
    assert.ok(Math.abs(f.pilot.yaw - yaw) < 0.21)
  }
  assert.ok(f.pilot.vx < -runSpeed + 0.01)
  advance(f, 45)
  assert.equal(f.pilot.speed, 0)
  assert.ok(f.pilot.feet.every((foot) => !foot.start && !foot.lift))
})
