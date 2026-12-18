import assert from 'node:assert/strict'
import test from 'node:test'
import {
  busArmor,
  convoyLimit,
  decodeProgress,
  startOperation,
  stepOperation,
} from '../src/games/urbanFire/crossing/operation.ts'
import { createRegion } from '../src/games/urbanFire/crossing/region.ts'
import { placeLabel } from '../src/games/urbanFire/crossing/wayfinding.ts'

const region = createRegion()
const dt = 1 / 60
const idle = { forward: 0, reverse: 0, turn: 0, shoot: false, tap: false }
const save = (p) => decodeProgress(JSON.stringify(p))

function impact(s, bus, isEnemy = true) {
  s.bullets.push({ pos: { ...bus.pos }, vel: { x: 150, y: 0 }, life: 500, isEnemy })
  stepOperation(s, idle, dt)
}

test('bus armor starts at the hospital, ignores friendly fire, and both slots survive checkpoint reloads', () => {
  const s = startOperation(region)
  const [first, second] = s.traffic.buses
  const p = s.progress
  impact(s, second)
  assert.equal(p.busHealth[1], busArmor)
  p.stage = 'cross'
  impact(s, first, false)
  assert.equal(p.busHealth[0], busArmor)
  impact(s, second)
  assert.ok(s.busAlert[1] > 0)
  for (let i = 0; i < busArmor; i++) impact(s, first)
  assert.ok(!s.civilianVehicles.includes(first))
  assert.deepEqual(p.busHealth, [0, busArmor - 1])
  assert.equal(s.traffic.buses.length, 1)
  assert.equal(s.traffic.buses[0], second)
  const resumed = startOperation(region, save(p))
  assert.deepEqual(resumed.progress.busHealth, p.busHealth)
  assert.deepEqual(
    resumed.traffic.buses.map((b) => b.index),
    [1],
  )
  assert.ok(resumed.civilianVehicles.includes(resumed.traffic.buses[0]))
  delete p.busHealth
  assert.deepEqual(save(p).busHealth, [busArmor, busArmor])
  for (const busHealth of [[0, 0], [1], [-1, 2], [0, 2.1], [1, busArmor + 1], null])
    assert.equal(save({ ...p, busHealth }), null)
})

test('an offscreen patrol targets the two exposed buses in turn and ends the run with the jeep alive', () => {
  const s = startOperation(region)
  s.progress.stage = 'cross'
  const tank = s.tanks[0]
  tank.pos = { x: 4168, y: 1708 }
  tank.a = tank.b = { ...tank.pos }
  tank.angle = tank.turretAngle = Math.PI / 2
  tank.scout = true
  s.tanks = [tank]
  s.reserves = []
  s.jeep.pos = { x: 1200, y: 2060 }
  let oneLeft = false
  for (let i = 0; i < 60 * 65 && s.traffic.buses.length; i++) {
    stepOperation(s, idle, dt)
    if (s.traffic.buses.length === 1) oneLeft = true
  }
  assert.ok(oneLeft)
  assert.deepEqual(s.progress.busHealth, [0, 0])
  assert.equal(s.jeep.health, s.progress.armor)
  assert.equal(s.savePending, false)
  const time = s.progress.elapsed
  stepOperation(s, idle, dt)
  assert.equal(s.progress.elapsed, time)
})

test('either hospital bus can finish alone on the ferry', () => {
  for (const busHealth of [
    [1, 0],
    [0, 1],
  ]) {
    const p = startOperation(region).progress
    Object.assign(p, {
      route: 'central',
      stage: 'defend',
      checkpoint: 'terminal',
      found: ['base', 'hospital', 'terminal'],
      convoy: convoyLimit('central'),
      defeated: [14],
      busHealth,
    })
    const s = startOperation(region, save(p))
    s.tanks = []
    s.reserves = []
    stepOperation(s, idle, dt)
    assert.equal(s.progress.stage, 'complete')
    assert.equal(s.traffic.buses.length, 1)
  }
})

test('aligned objective and bus labels clear each other and the instruments', () => {
  for (const [w, h] of [
    [390, 740],
    [640, 360],
    [1280, 800],
  ]) {
    for (const [dx, dy] of [
      [0, -2000],
      [-1500, 0],
      [1000, 800],
      [0, 2000],
    ]) {
      const occupied = [
        { x: 8, y: 8, w: 250, h: 58 },
        { x: w - 114, y: 8, w: 106, h: 90 },
      ]
      for (const width of [119, 144]) {
        const box = placeLabel(w, h, width, dx, dy, occupied)
        assert.ok(box.x >= 0 && box.x + box.w <= w && box.y >= 0 && box.y + box.h <= h)
        for (const b of occupied)
          assert.ok(box.x >= b.x + b.w || box.x + box.w <= b.x || box.y >= b.y + b.h || box.y + box.h <= b.y)
        occupied.push(box)
      }
    }
  }
})

test('navigation follows streets around the roadblock and across the selected bridge', async () => {
  const { directions } = await import('../src/games/urbanFire/crossing/directions.ts')
  const { site, level } = await import('../src/games/urbanFire/crossing/region.ts')
  const s = startOperation(region)
  const route = () => directions(s).map(({ x, y }) => ({ x, y }))
  assert.deepEqual(route().at(-1), site('hospital'))
  s.progress.stage = 'cross'
  s.jeep.pos = site('hospital')
  const around = route()
  assert.ok(around.some((p) => Math.abs(p.x - 4200) > 250))
  assert.deepEqual(around.at(-1), site('checkpoint'))
  s.jeep.pos = site('west')
  assert.ok(route().at(-1).y > level.river.south)
  s.progress.stage = 'depot'
  s.progress.route = 'central'
  s.jeep.pos = site('checkpoint')
  assert.ok(route().some((p) => p.x === level.river.central && p.y === level.river.south))
  assert.deepEqual(route().at(-1), site('freight'))
  s.progress.stage = 'port'
  s.jeep.pos = { x: 7700, y: 2560 }
  assert.ok(!route().some((p) => p.x === level.river.east && p.y === level.river.south))
  s.progress.route = 'east'
  assert.ok(route().some((p) => p.x === level.river.east && p.y === level.river.south))
  assert.deepEqual(route().at(-1), site('terminal'))
})
