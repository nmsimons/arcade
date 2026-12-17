import { landscape } from '../src/games/urbanFire/crossing/landscape.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRegion, level } from '../src/games/urbanFire/crossing/region.ts'
import { startOperation, stepOperation } from '../src/games/urbanFire/crossing/operation.ts'
import { vehicleTerrain } from '../src/games/urbanFire/terrain.ts'
import { createVehicleVisuals, stepVehicleVisuals, vehiclePose } from '../src/games/urbanFire/appearance.ts'

const region = createRegion()
const dt = 1 / 60
const flat = { height: 0, roughness: 0 }
const drive = { forward: 1, reverse: 0, turn: 0, shoot: false, tap: false }

test('the curb follows edited streets, leaving intersections, driveways, parking and bridges flush', () => {
  const edited = createRegion({
    roads: [
      [6000, 700, 6400, 1100, 80],
      [6200, 900, 6400, 700, 72],
    ],
    streetParking: [[0, 200, -8, 'cc']],
    frontages: [{ street: 0, lots: [['garage', 110, -40, 70, 60]] }],
  })
  const at = (along, offset) =>
    edited.sample({ x: 6000 + (along + offset) / Math.SQRT2, y: 700 + (along - offset) / Math.SQRT2 })
  assert.deepEqual(at(150, 39), flat)
  assert.ok(at(150, 45).height > 3)
  assert.deepEqual(at(110, 45), flat)
  assert.deepEqual(at(200, 45), flat)
  assert.deepEqual(at(Math.hypot(200, 200), 45), flat)
  assert.ok(at(240, 45).height > 3)
  for (const y of [level.river.north - 5, level.river.north, level.river.south, level.river.south + 5])
    assert.deepEqual(region.sample({ x: level.river.central, y }), flat)
})

test('a wheel pair on the curb tilts the corresponding axle and holds a stable pose at rest', () => {
  const { jeep } = startOperation(region),
    v = createVehicleVisuals()
  jeep.pos = { x: 4256, y: 1250 }
  jeep.angle = 0
  const terrain = (angle) => vehicleTerrain(jeep.pos, angle, 'jeep', region.sample, region.jeepScale)
  assert.ok(terrain(0).pitch > 0.2)
  assert.ok(terrain(Math.PI).pitch < -0.2)
  assert.ok(terrain(Math.PI / 2).roll > 0.15)
  assert.ok(terrain(-Math.PI / 2).roll < -0.15)
  const pose = vehiclePose(v, jeep)
  function tick() {
    stepVehicleVisuals(v, [[jeep, 'jeep']], dt, region)
  }
  for (let k = 0; k < 180; k++) tick()
  assert.ok(pose.pitch > 0.2)
  const height = pose.lift
  tick()
  assert.ok(Math.abs(pose.lift - height) < 1e-9)
  jeep.pos.x = 4200
  stepVehicleVisuals(v, [[jeep, 'jeep']], 0, region)
  assert.ok(pose.pitch > 0.2)
  for (let k = 0; k < 120; k++) tick()
  assert.ok(Math.abs(pose.pitch) + Math.abs(pose.roll) + Math.abs(pose.lift) < 1e-6)
  assert.equal(v.tires.dust.length, 0)
})

test('a normal departure climbs the broken slabs, rocks back, throws dust and recovers without damage', () => {
  function run(x) {
    const s = startOperation(region),
      v = createVehicleVisuals()
    s.jeep.pos.x = x
    const pose = vehiclePose(v, s.jeep)
    const startingArmor = s.jeep.health
    let up = 0,
      down = 0,
      roll = 0,
      travel = 0,
      dust = 0,
      slowest = Infinity
    while (s.jeep.pos.y < 1510 && v.time < 5) {
      stepOperation(s, drive, dt)
      stepVehicleVisuals(v, [[s.jeep, 'jeep']], dt, region)
      assert.ok(s.jeep.health >= startingArmor)
      if (s.jeep.pos.y < 1330) continue
      up = Math.max(up, pose.pitch)
      down = Math.min(down, pose.pitch)
      roll = Math.max(roll, Math.abs(pose.roll))
      travel = Math.max(travel, Math.max(...pose.suspension) - Math.min(...pose.suspension))
      dust = Math.max(dust, v.tires.dust.length)
      slowest = Math.min(slowest, s.speed)
    }
    assert.ok(s.jeep.pos.y >= 1510)
    assert.equal(v.tires.dust.length, 0)
    assert.equal(v.tires.marks.length, 0)
    assert.ok(Math.abs(pose.pitch) + Math.abs(pose.roll) < 0.01)
    return { up, down, roll, travel, dust, slowest }
  }
  const hit = run(4200),
    clear = run(4175)
  assert.ok(hit.up > 0.07 && hit.down < -0.1 && hit.roll > 0.08 && hit.travel > 1)
  assert.ok(hit.slowest < clear.slowest - 15)
  assert.ok(hit.dust > 0)
  assert.equal(clear.dust + clear.roll + clear.travel, 0)
})

test('craters dip below a raised lip and fields have deterministic rolling relief and more drag than grass', () => {
  const at = (x, y) => region.sample({ x, y })
  assert.ok(at(4220, 2640).height < -2)
  assert.ok(at(4220, 2659).height > 1)
  assert.ok(at(4212, 1368).height > 4)
  assert.ok(at(800, 1500).roughness > at(800, 900).roughness)
  assert.ok(at(800, 900).roughness > at(4200, 1250).roughness)
  const strip = (y) => Array.from({ length: 90 }, (_, i) => at(790 + i, y).height)
  for (const y of [900, 1500]) {
    const heights = strip(y)
    assert.ok(Math.max(...heights) - Math.min(...heights) > 2)
    assert.deepEqual(heights, strip(y))
  }
})

test('the shell hole on the Camp Larch cross street cuts through grass, curb and asphalt', () => {
  const batches = landscape(region)
  // Look down through the mesh as the camera does. A hidden layer of
  // intact street would mask the depression even if the suspension dipped.
  function top(x, y) {
    let z = -Infinity
    for (const { left, right, top, bottom, vertices: v } of batches) {
      if (x < left || x > right || y < top || y > bottom) continue
      for (let i = 0; i < v.length; i += 21) {
        const dx = x - v[i],
          dy = y - v[i + 1]
        const ax = v[i + 7] - v[i],
          ay = v[i + 8] - v[i + 1]
        const bx = v[i + 14] - v[i],
          by = v[i + 15] - v[i + 1]
        const det = ax * by - bx * ay
        if (!det) continue
        const a = (dx * by - dy * bx) / det,
          b = (dy * ax - dx * ay) / det
        if (a >= 0 && b >= 0 && a + b <= 1) z = Math.max(z, (1 - a - b) * v[i + 2] + a * v[i + 9] + b * v[i + 16])
      }
    }
    return z
  }
  for (const x of [4459, 4467, 4477]) {
    const p = { x, y: 1499 }
    assert.ok(region.sample(p).height < -4)
    assert.ok(Math.abs(top(p.x, p.y) - region.sample(p).height) < 0.2)
  }
  assert.ok(top(4492, 1498) > 4)
})

test('driving east from camp rocks the jeep down into the crater and up the far lip', () => {
  const s = startOperation(region),
    v = createVehicleVisuals(),
    pose = vehiclePose(v, s.jeep)
  const phases = [
    () => s.jeep.pos.x < 4450 && pose.pitch > 0.1,
    () => pose.pitch < -0.22,
    () => pose.lift < -2 && Math.abs(pose.roll) > 0.16,
    () => pose.pitch > 0.24,
    () => pose.pitch < -0.09,
  ]
  for (let i = 0; i < 450 && s.jeep.pos.x < 4530; i++) {
    const {
      pos: { x, y },
      angle,
    } = s.jeep
    const [u, b] = y < 1388 ? [4200, 1410] : [4640, 1543]
    const d = Math.atan2(b - y, u - x) - angle
    const turn = Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 5))
    const forward = Math.cos(d) < 0.82 || Math.hypot(u - x, b - y) < 75 ? 0.38 : 1
    stepOperation(s, { ...drive, turn, forward }, dt)
    stepVehicleVisuals(v, [[s.jeep, 'jeep']], dt, region)
    if (x > 4430 && phases[0]?.()) phases.shift()
  }
  assert.equal(phases.length, 0)
  assert.ok(s.jeep.pos.x >= 4530)
  assert.ok(Math.abs(pose.pitch) + Math.abs(pose.roll) + Math.abs(pose.lift) < 0.1)
})

test('a slide on compacted dirt throws dust without pavement squeal or skid marks', () => {
  const s = startOperation(region)
  const v = createVehicleVisuals()
  s.jeep.angle = Math.PI / 2
  for (let i = 0; i < 60; i++) {
    s.jeep.pos = { x: 1350 + 2 * i, y: 580 }
    assert.ok(region.sample(s.jeep.pos).loose)
    stepVehicleVisuals(v, [[s.jeep, 'jeep']], dt, region)
  }
  assert.ok(v.tires.dust.length)
  assert.equal(v.tires.squeal, 0)
  assert.equal(v.tires.marks.length, 0)
})
