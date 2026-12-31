import test from 'node:test'
import assert from 'node:assert/strict'
import Matter from 'matter-js'
import { platformLedges } from '../src/games/jumping/terrainLedges.ts'
import { createRun, stepRun, settleRun } from './helpers/jumping-active-run.mjs'
import { bodyIntersects, polygonIntersects } from '../src/games/jumping/geometry.ts'
import { blankTrial } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { ballHull, ballShape } from '../src/games/jumping/propGeometry.ts'
import { propBlocksMechanism } from '../src/games/jumping/propPhysics.ts'

test('a moving lift only builds contact bodies for props near its destination', t => {
  const lift = { x: 0, y: 100, w: 300, h: 20 }, next = { ...lift, y: 99 }
  const crate = { kind: 'box', x: 150, y: 91.5, size: 40, angle: Math.PI / 4 }
  const ball = { kind: 'ball', x: 150, y: 100, size: 40, angle: 0 }
  const create = t.mock.method(Matter.Body, 'create')
  for (const prop of [crate, ball]) {
    assert.equal(propBlocksMechanism({ ...prop, x: 600 }, lift, next), false)
    assert.equal(propBlocksMechanism({ ...prop, y: 350 }, lift, next), false)
  }
  assert.equal(create.mock.callCount(), 0)
  // This corner extends below the unrotated crate. A nearby obstacle must
  // still run the exact penetration test, including when sliding away.
  assert.equal(propBlocksMechanism(crate, lift, next), true)
  assert.equal(propBlocksMechanism(ball, lift, next), true)
  assert.equal(propBlocksMechanism(ball, next, lift), false)
  assert.ok(create.mock.callCount() > 0)
})

test('distant shovebots do not build rigid wheel hulls during the prop correction solve', t => {
  const level = blankTrial()
  level.width = 2600; level.entrance = { x: 160, y: level.floor }
  level.props = [{ kind: 'box', x: 220, y: level.floor, size: 100 }]
  level.robots = [{ x: 1500, y: level.floor, left: 1400, right: 1600 }]
  const run = createRun(level), create = Matter.Body.create
  let wheels = 0
  t.mock.method(Matter.Body, 'create', options => {
    if (options.vertices?.length === 32) wheels++
    return create(options)
  })
  for (let i = 0; i < 30; i++) stepRun(run, { ...NEUTRAL_INPUT, move: 1 })
  assert.equal(wheels, 0, 'remote rigid wheels stay unallocated even during a player load')
  assert.notEqual(run.robots[0].x, 1500, 'the distant bot continues its normal patrol')
})

test('distant props skip detailed player collision queries', t => {
  const level = blankTrial()
  level.width = 2600; level.entrance = { x: 160, y: level.floor }
  level.props = Array.from({ length: 6 }, (_, i) => ({ kind: 'ball', x: 1000 + i * 200, y: level.floor, size: 80 }))
  const run = createRun(level); run.started = true
  let playerQueries = 0
  const collides = Matter.Collision.collides
  t.mock.method(Matter.Collision, 'collides', function (a, b, pairs) {
    // The controlled player's five-point hull is distinct from the four-point
    // room bounds and 32/64-point balls. Count actual SAT calls, not elapsed time.
    if (a.vertices.length === 5 || b.vertices.length === 5) playerQueries++
    return collides(a, b, pairs)
  })
  for (let i = 0; i < 30; i++) stepRun(run, NEUTRAL_INPUT, STEP)
  assert.equal(playerQueries, 0)
  assert.equal(run.player.x, 160)
  assert.ok(run.props.every(p => p.grounded && Math.abs(p.vy) < .01))
})

test('round prop collision geometry follows translation and resizing after resting', () => {
  const prop = { x: 300, y: 500, size: 80 }
  const original = ballShape(prop)
  assert.equal(bodyIntersects(300, 470, original), true)
  prop.x = 600; prop.y = 700
  const moved = ballShape(prop)
  assert.equal(bodyIntersects(300, 470, moved), false)
  assert.equal(bodyIntersects(600, 670, moved), true)
  assert.equal(bodyIntersects(600, 670, original), false)
  assert.equal(bodyIntersects(535, 680, moved), false)
  prop.size = 160
  const resized = ballShape(prop)
  assert.equal(bodyIntersects(535, 680, resized), true)
  assert.equal(bodyIntersects(600, 520, resized), false)
  assert.equal(bodyIntersects(535, 680, moved), false)
})

test('polygon broad phase preserves touching edges and tiny real overlaps', () => {
  const terrain = { x: 100, y: 100, w: 100, h: 100 }
  const square = (x, y) => [[x, y], [x + 20, y], [x + 20, y + 20], [x, y + 20]]
  for (const [x, y] of [[80, 120], [200, 120], [120, 80], [120, 200]]) {
    assert.equal(polygonIntersects(square(x, y), terrain), false)
  }
  assert.equal(polygonIntersects(square(80.001, 120), terrain, .0001), true)
  assert.equal(polygonIntersects(square(80.001, 120), terrain, .01), false)
  assert.equal(polygonIntersects(square(500, 500), terrain), false)
})


test('small balls use a cheaper shared round hull without clipping their visible circle', () => {
  for (const size of [16, 30, 40, 60, 80, 120, 200]) {
    const hull = ballHull(size, true), r = size / 2
    assert.equal(hull.length, size <= 60 ? 32 : 64)
    for (const [i, a] of hull.entries()) {
      const b = hull[(i + 1) % hull.length], length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const distance = Math.abs(a[0] * b[1] - a[1] * b[0]) / length
      assert.ok(Math.abs(distance - r) < 1e-9, 'each physical face is tangent to the drawn circle')
      assert.ok(Math.hypot(...a) - r < .15, 'corners add less than .15 units of clearance')
    }
    assert.equal(ballHull(size).length, 64, 'dry traversal retains its original contact resolution')
    const shape = ballShape({ x: 300, y: 500, size, waterImmersion: 1 })
    assert.deepEqual(shape.polygon, hull.map(([x, y]) => [r + x, r + y]), 'player and rigid-body contact outlines match')
  }
})

test('water contact resolution switches without retaining a stale dry or wet hull', () => {
  const prop = { x: 300, y: 500, size: 40, waterImmersion: 0 }
  const dry = ballShape(prop)
  const radius = 20 / Math.cos(Math.PI / 64)
  assert.deepEqual(ballHull(40), Array.from({ length: 64 }, (_, i) => {
    const angle = (i + .5) * Math.PI / 32
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  }), 'dry traversal preserves the exact original floating-point vertices')
  prop.waterImmersion = .1
  const wet = ballShape(prop)
  assert.equal(wet.polygon.length, 32)
  assert.notEqual(wet, dry)
  assert.equal(ballShape(prop), wet, 'a resting wet ball reuses its geometry')
  prop.waterImmersion = 0
  const released = ballShape(prop)
  assert.equal(released.polygon.length, 64)
  assert.deepEqual(released.polygon, dry.polygon)
  assert.deepEqual([released.x, released.y], [wet.x, wet.y], 'changing detail does not change position')
})

test('settled crates reuse contact geometry without keeping a stale grip or moving an old hull', () => {
  const level = blankTrial()
  level.props = [{ kind: 'box', x: 700, y: level.floor, size: 160 }]
  const run = createRun(level), crate = run.props[0]
  const platform = () => run.platforms.find(p => p.looseProp)
  for (let i = 0; i < 90; i++) stepRun(run, NEUTRAL_INPUT)
  const resting = platform()
  assert.ok(platformLedges(resting).length)
  stepRun(run, NEUTRAL_INPUT)
  assert.equal(platform(), resting)

  // A new contact world can lose support without any change to the pose.
  crate.grounded = false
  settleRun(run)
  const unsupported = platform()
  assert.equal(platformLedges(unsupported).length, 0)
  assert.ok(platformLedges(resting).length)
  crate.grounded = true
  settleRun(run)
  assert.equal(platform(), resting)
  assert.equal(platformLedges(unsupported).length, 0)

  crate.x += 200
  settleRun(run)
  assert.equal(platform().x, resting.x + 200)
  crate.angle = .2
  settleRun(run)
  assert.ok(platform().polygon)
  assert.equal(resting.polygon, undefined)
})

test('a robot keeps its pre-motion crate contact separate from the player collision world', () => {
  const level = blankTrial()
  level.props = [{ kind: 'box', x: 700, y: level.floor, size: 160 }]
  level.robots = [{ kind: 'repulsor', x: 700, y: level.floor - 160, left: 100, right: 1400, chargingBay: true }]
  const run = createRun(level)
  const support = () => run.robots[0].actor.contacts.support.platform
  for (let i = 0; i < 90; i++) stepRun(run, NEUTRAL_INPUT)
  const playerBox = run.platforms.find(p => p.looseProp)
  stepRun(run, NEUTRAL_INPUT)
  const robotBox = support()
  assert.ok(robotBox.looseProp)
  assert.deepEqual(robotBox, playerBox)
  assert.notEqual(robotBox, playerBox)
  stepRun(run, NEUTRAL_INPUT)
  assert.equal(support(), robotBox)
})

test('a moving ball keeps its round contact identity without offering a ledge', () => {
  const level = blankTrial()
  level.props = [{ kind: 'ball', x: 700, y: level.floor, size: 80 }]
  const run = createRun(level), ball = run.props[0]
  ball.vx = 120
  for (let i = 0; i < 5; i++) {
    stepRun(run, NEUTRAL_INPUT)
    const shape = ballShape(ball)
    assert.ok(run.player.terrain.includes(shape))
    assert.deepEqual(platformLedges(shape), [])
  }
  assert.notEqual(ball.x, 700)
})
