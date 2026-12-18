import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceRound, applyHit, circleEntry, HIT_FLASH_MS, launch, sight, traceShot } from '../src/games/urbanFire/combat.ts'
import { createCivilianVehicles } from '../src/games/urbanFire/civilianVehicles.ts'
import { bearing } from '../src/games/urbanFire/instruments.ts'

const field = () => ({
  jeep: { pos: {x:100,y:100}, vel: {x:0,y:0}, state:'active', angle:0, health:3, hitFlash:0 },
  tanks: [{ pos: {x:210,y:100}, health:2, state:'active' }],
  helicopters: [{ pos: {x:160,y:100}, state:'active' }],
  walls: [], civilianVehicles: [],
})

test('sight and live round pick the first hittable hull, with cover winning ties', () => {
  const f = field(), bullet = launch(f.jeep)
  assert.equal(sight(f).hit.actor, f.helicopters[0])
  const hit = advanceRound(f, bullet, .3)
  assert.equal(hit.actor, f.helicopters[0])
  assert.deepEqual(bullet.pos, {x:142,y:100})
  assert.equal(applyHit(hit, bullet), 1000)
  assert.equal(sight(f).hit.actor, f.tanks[0])
  f.walls.push({x:190,y:98,width:2,height:4})
  assert.equal(sight(f).hit.kind, 'wall')
  f.walls[0].x++
  for (const points of [100,500]) {
    const round = launch(f.jeep)
    assert.equal(applyHit(advanceRound(f,round,.25), round), points)
  }
  assert.equal(sight(f).hit.kind, 'wall')
})

test('the sight respects staging, landing, muzzle obstructions, and shot lifetime', () => {
  const f = field()
  f.helicopters[0].state = f.tanks[0].state = 'incoming'
  f.tanks[0].arrival = { landed:false }
  assert.equal(sight(f).hit, null)
  f.tanks[0].arrival.landed = true
  assert.ok(Math.abs(sight(f).distance - 90) < 1e-8)
  f.walls.push({x:113,y:70,width:2,height:50})
  const round = launch(f.jeep)
  assert.equal(traceShot(f, f.jeep.pos, round.pos, false).kind, 'wall')
  f.walls.length = 0
  round.life = 10
  assert.equal(advanceRound(f, round, .3), null)
  assert.equal(round.pos.x, 121)
  assert.equal(round.life, 0)
})

test('a grazing hit between two exterior samples survives at 20, 60 and 120 Hz', () => {
  const f = field()
  f.helicopters.length = 0
  f.tanks[0].pos = {x:127,y:119}
  for (const hz of [20,60,120]) {
    const bullet = launch(f.jeep)
    let hit
    while (!hit && bullet.life > 0) hit = advanceRound(f,bullet,1/hz)
    assert.equal(hit.actor, f.tanks[0])
    assert.ok(Math.abs(hit.point.x - (127-Math.sqrt(39))) < 1e-8)
  }
  assert.equal(circleEntry({x:0,y:0},{x:0,y:0},{x:0,y:0},10), 0)
  assert.equal(circleEntry({x:0,y:0},{x:0,y:0},{x:20,y:0},10), null)
})

test('tracing a rotated civilian body never shoves it or damages a nearer actor', () => {
  const f = field(), [car] = createCivilianVehicles()
  car.pos = {x:145,y:100}
  car.angle = .64
  f.civilianVehicles.push(car)
  const before = structuredClone(car)
  assert.equal(sight(f).hit.kind, 'car')
  assert.deepEqual(car,before)
  f.helicopters[0].pos.x = 121
  const bullet = launch(f.jeep)
  applyHit(advanceRound(f,bullet,.1),bullet)
  assert.deepEqual(car,before)
  const second = launch(f.jeep)
  applyHit(advanceRound(f,second,.1),second)
  assert.ok(car.vel.x > 0)
})

test('one flash absorbs a volley and the offset of the next impact determines yaw', () => {
  const f = field()
  const shoot = y => {
    const bullet = { pos:{x:70,y}, vel:{x:250,y:0}, life:2000, isEnemy:true }
    applyHit(advanceRound(f,bullet,.2), bullet)
  }
  shoot(100)
  assert.equal(f.jeep.angle,0)
  assert.equal(f.jeep.hitFlash,HIT_FLASH_MS)
  assert.equal(Math.abs(f.jeep.hitBearing),Math.PI)
  shoot(105)
  assert.equal(f.jeep.health,2)
  assert.equal(f.jeep.vel.x,120)
  f.jeep.hitFlash = 0
  shoot(105)
  assert.ok(f.jeep.angle < 0)
  f.jeep.hitFlash = 0
  shoot(95)
  assert.equal(f.jeep.angle,0)
  assert.equal(f.jeep.state,'exploding')
})

test('edge pointers keep their bearing and stay clear of instruments', () => {
  for (const [w,h] of [[640,480],[3440,1440],[375,800]]) {
    assert.deepEqual(bearing(0,0,w,h), {x:w/2,y:h/2,edge:false})
    for (const [x,y] of [[-4000,20],[0,4000],[4000,-4000]]) {
      const projected = bearing(x,y,w,h)
      assert.ok(projected.edge)
      assert.ok(projected.y >= 85 && projected.y <= h-85)
      assert.ok(projected.x >= 18 && projected.x <= w-18)
      assert.ok(Math.abs((projected.x-w/2)*y - (projected.y-h/2)*x) < 1e-6)
    }
  }
})

test('a bearing arrow clears a visible hull crossing the top instrument margin', () => {
  const point = bearing(176,-319,1280,800,32)
  assert.ok(point.edge)
  assert.ok(Math.hypot(point.x-816,point.y-81) >= 31.99)
})

test('jeep rounds expire 380 units past the muzzle at any simulation step', () => {
  const f = field()
  f.helicopters = []
  const tank = f.tanks[0]
  for (const hz of [20, 60, 120]) {
    for (const offset of [1, -1]) {
      tank.pos.x = f.jeep.pos.x + 17 + 380 + 20 + offset
      const bullet = launch(f.jeep)
      let hit
      while (bullet.life > 0 && !hit) hit = advanceRound(f, bullet, 1 / hz)
      assert.equal(!!hit, offset < 0)
      assert.equal(!!sight(f).hit, offset < 0)
      if (!hit) assert.ok(Math.abs(bullet.pos.x - 497) < 1e-8)
    }
  }
})
