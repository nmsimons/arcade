import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDistrict } from '../src/games/urbanFire/arcade/district.ts'
import { startBattle, stepBattle, fire } from '../src/games/urbanFire/arcade/battle.ts'
import { districtLandscape } from '../src/games/urbanFire/arcade/landscape.ts'
import { vehicleMeshes } from '../src/games/urbanFire/crossing/landscape.ts'
import { actorGeometry } from '../src/games/urbanFire/crossing/actors.ts'
import { camera } from '../src/games/urbanFire/crossing/camera.ts'
import { bayPose, serviceSeconds } from '../src/games/urbanFire/crossing/garages.ts'
import { CITY } from '../src/games/urbanFire/cityPlan.ts'
import { clear, distance } from '../src/games/urbanFire/navigation.ts'
import { civilianCover, strikeCar } from '../src/games/urbanFire/civilianVehicles.ts'
import { tankGrounded } from '../src/games/urbanFire/reinforcements.ts'

const district = createDistrict()
const start = () => startBattle(district, { width: 1280, height: 800 })
function run(s, ticks, controls = {}) {
  for (let i = 0; i < ticks; i++)
    stepBattle(s, { forward: 0, reverse: 0, turn: 0, tap: false, shoot: false, ...controls })
}

test('district retains three jeep shortcuts, fourteen tank entrances and clean workshop approaches', () => {
  const s = start()
  const cover = [...s.walls, ...s.civilianVehicles.map(civilianCover)]
  assert.equal(CITY.alleys.length, 3)
  for (const a of CITY.alleys) {
    assert.ok(clear(a.start, a.end, cover, 12))
    assert.ok(!clear(a.start, a.end, cover, 28))
  }
  assert.equal(CITY.entries.length, 14)
  for (const { pos } of CITY.entries) for (const goal of CITY.patrol) assert.ok(district.route(pos, goal).length)
  for (const b of district.garages) {
    const y = b.y < 350 ? 198 : b.y < 600 ? 550 : 902
    assert.ok(clear({ x: b.x, y }, b, cover, 12), b.id)
    assert.equal(district.sample({ x: b.x, y: y + Math.sign(b.y - y) * 49 }).height, 0)
  }
  assert.ok(district.sample({ x: 700, y: 599 }).height > 3)
  assert.ok(district.sample({ x: 1460, y: 557 }).height < -5)
  for (const [i, mesh] of vehicleMeshes(district).entries()) {
    const body = s.traffic.models[i].body
    if (district.vehicles[i].kind === 'mobile') continue
    assert.ok(Math.abs(mesh.right - mesh.left - body.width) < 1e-8)
    assert.ok(Math.abs(mesh.bottom - mesh.top - body.length) < 1e-8)
  }
  const batches = districtLandscape(district)
  for (const b of batches) {
    assert.equal(b.vertices.length % 21, 0)
    assert.ok(b.vertices.every(Number.isFinite))
  }
})

test('one drop covers each exit, only grounded hulls are vulnerable, and a stationary jeep comes under fire', () => {
  const s = start()
  assert.equal(s.tanks.length, 2)
  for (const t of s.tanks) assert.ok(distance(t.pos, s.jeep.pos) > 450)
  assert.ok((s.tanks[0].pos.x - 800) * (s.tanks[1].pos.x - 800) < 0)
  assert.deepEqual(
    s.tanks.map((t) => t.pos.y),
    [902, 550],
  )
  const view = camera(s.jeep.pos, 1280, 800)
  const vertices = () => actorGeometry(s, s.visuals, view).jeepStart
  assert.equal(vertices(), 0)
  run(s, 100)
  assert.ok(vertices() > 0)
  assert.equal(s.tanks.some(tankGrounded), false)
  run(s, 145)
  assert.deepEqual(s.tanks.map(tankGrounded), [true, false])
  run(s, 300)
  assert.ok(s.cues.some((c) => c.sound === 'tankShoot'))
})

test('reverse from spawn, interrupt work, see the mechanics, then leave through the alley with a new plate', () => {
  const s = start()
  run(s, 150, { reverse: 1 })
  assert.ok(s.dock && s.serviceTime > 0 && s.serviceTime < serviceSeconds)
  const view = camera(s.jeep.pos, 1280, 800)
  const idle = actorGeometry({ ...s, serviceTime: 0 }, s.visuals, view)
  assert.ok(actorGeometry(s, s.visuals, view).jeepStart > idle.jeepStart)
  s.jeep.hitFlash = 300
  run(s, 1)
  assert.equal(s.serviceTime, 0)
  run(s, 150)
  assert.equal(s.jeep.health, 5)
  assert.equal(s.progress.armor, 5)
  run(s, 220, { forward: 1 })
  assert.ok(s.jeep.pos.y < 600)
  assert.equal(s.progress.serviced.length, 1)
  assert.equal(start().progress.armor, 4)
})

test('mobile decks move with impacts, upgrade once per truck, and preserve range', () => {
  const s = start()
  const trucks = district.garages.filter((b) => b.truck !== undefined)
  assert.equal(trucks.length, 2)
  const body = s.traffic.models[trucks[0].truck].body
  strikeCar(body, { x: body.pos.x + 11, y: body.pos.y + 22 }, { x: 0, y: -400 }, false)
  run(s, 30)
  assert.ok(distance(bayPose(s, trucks[0]), trucks[0]) > 0.1)
  s.tanks = []
  function park(bay) {
    const pad = bayPose(s, bay)
    s.jeep.pos = { x: pad.x, y: pad.y }
    run(s, 120)
  }
  park(trucks[0])
  assert.equal(s.progress.weapon, 1)
  fire(s)
  assert.equal(s.reload, 0.22 * 0.7)
  park(trucks[1])
  assert.equal(s.progress.weapon, 2)
  s.jeep.pos = { ...CITY.playerSpawn }
  fire(s)
  const b = s.bullets.at(-1)
  assert.equal(-b.vel.y, 488)
  assert.ok(Math.abs((-b.vel.y * b.life) / 1000 - 380) < 1e-8)
  s.jeep.health = 1
  park(trucks[0])
  assert.equal(s.jeep.health, 4)
  assert.equal(s.progress.serviced.length, 2)
})

test('resupply keeps the loadout and a fresh run resets it, with a scout joining the second assault', () => {
  const s = start()
  s.tanks = []
  run(s, 240, { reverse: 1 })
  assert.equal(s.progress.phase, 'resupply')
  run(s, 242)
  assert.equal(s.progress.wave, 2)
  assert.equal(s.progress.armor, 5)
  assert.deepEqual(
    s.tanks.map((t) => t.health),
    [1, 2, 2],
  )
  assert.equal(s.helicopters.length, 1)
  assert.equal(start().progress.serviced.length, 0)
})

// Pin the reinforcement shuffle so both approaches must earn the streak bonus.
for (const [side, roll] of [['left', 0], ['right', 0.25]]) {
  test(`a turn, burst, and reversing turn chain both opening kills from the ${side} before resupply`, (t) => {
    t.mock.method(Math, 'random', () => roll)
    const s = start()
    const turn = side === 'left' ? -1 : 1
    assert.equal(Math.sign(s.tanks[0].pos.x - CITY.playerSpawn.x), turn)
    run(s, 93)
    run(s, 31, { forward: 1, turn })
    run(s, 102)
    run(s, 110, { shoot: true })
    run(s, 63, { reverse: 1, turn })
    run(s, 430, { shoot: true })
    assert.equal(s.progress.phase, 'resupply')
    assert.equal(s.progress.points, 1700)
    assert.equal(s.jeep.health, 4)
  })
}

test('helicopters enter from beyond the current WebGL camera after resizing', () => {
  for (const [width, height] of [
    [2400, 420],
    [500, 2000],
  ]) {
    const s = start()
    Object.assign(s.viewport, { width, height })
    Object.assign(s.progress, { wave: 4, phase: 'resupply', remaining: 0 })
    s.tanks = []
    run(s, 1)
    const b = camera(s.jeep.pos, width, height).bounds
    assert.equal(s.helicopters.length, 3)
    for (const {
      pos: { x, y },
    } of s.helicopters) {
      assert.ok(x <= b.left - 180 || x >= b.right + 180 || y <= b.top - 180 || y >= b.bottom + 180)
    }
  }
})

test('driving west from spawn reaches the mobile loader before the opening guns fire', () => {
  const s = start()
  run(s, 31, { forward: 1, turn: -1 })
  run(s, 115, { forward: 1 })
  run(s, 20, { forward: 1, turn: 1 })
  run(s, 29, { forward: 1 })
  run(s, 25, { reverse: 1 })
  run(s, 59)
  assert.ok(s.dock?.truck !== undefined && s.serviceTime > 0 && s.serviceTime < serviceSeconds)
  run(s, 70)
  assert.equal(s.progress.weapon, 1)
  assert.equal(s.garageHints, false)
  assert.ok(!s.cues.some((c) => c.sound === 'tankShoot'))
})
