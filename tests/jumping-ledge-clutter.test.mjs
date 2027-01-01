import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial, levelProblems, parseLevel } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT, STEP, TUNING } from '../src/games/jumping/model.ts'
import { readBuiltinLevel } from './helpers/jumping-builtin-levels.mjs'
import { athletePose } from '../src/games/jumping/athlete.ts'
import { bodyIntersects, polygonIntersects, polygonPoints } from '../src/games/jumping/geometry.ts'
import { playerContactBody } from '../src/games/jumping/playerContacts.ts'
import { boxShape, ballShape } from '../src/games/jumping/propGeometry.ts'
import { robotHulls } from '../src/games/jumping/robotPhysics.ts'

function fixture(side, clutter = true) {
  const x = value => 700 + side * (500 - value)
  const level = { ...blankTrial(), width: 1400, height: 700, floor: 620,
    entrance: { x: x(260), y: 560 }, goal: { x: 1240, y: 620 },
    platforms: [
      { x: Math.min(x(200), x(500)), y: 520, w: 300, h: 100,
        polygon: (side === -1 ? [[0,100],[100,0],[300,0],[300,100]] : [[0,0],[200,0],[300,100],[0,100]]) },
      { x: Math.min(x(340), x(660)), y: 440, w: 320, h: 40 },
    ],
    props: clutter ? [{ kind: 'box', x: x(515), y: 620, size: 30 }, { kind: 'ball', x: x(545), y: 620, size: 30 }] : [],
    robots: clutter ? [{ x: x(620), y: 620, left: 400, right: 1000 }] : [],
  }
  // Begin inside the low opening to isolate ledge contacts, below doorway clearance.
  assert.deepEqual(levelProblems(level), ['Place “Entrance door” on a continuous flat surface, with a clear doorway inside the level.'])
  return createRun(level)
}
function advance(run, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    stepRun(run, { ...NEUTRAL_INPUT, ...input })
    const grip = run.player.hang ?? run.player.mantle
    if (grip) {
      assert.equal(grip.edgeX, 700, 'contact cannot move the fixed terrain grip sideways')
      assert.equal(grip.edgeY, 520, 'contact cannot move the fixed terrain grip vertically')
      const body = playerContactBody(run.player)
      for (const prop of run.props) {
        const shape = prop.kind === 'box' ? boxShape(prop) : ballShape(prop)
        assert.equal(bodyIntersects(body.x, body.y, shape, body.height), false, 'the climb stays outside loose objects')
        for (const terrain of run.terrain) assert.equal(polygonIntersects(polygonPoints(shape), terrain, .03), false)
        for (const bot of run.robots) for (const hull of robotHulls(bot)) assert.equal(polygonIntersects(hull, shape, .03), false)
      }
    }
  }
}

for (const side of [-1, 1]) test(`a small box, ball and shovebot below a low ledge allow lowering and pulling up: ${side}`, () => {
  const run = fixture(side), p = run.player
  const botStart = run.robots[0].x
  for (let cycle = 0; cycle < 2; cycle++) {
    advance(run, cycle ? 2 : 8, { move: -side, crouch: true, descend: true, drop: true })
    assert.ok(p.hang, 'the folded legs clear the small box beneath the grip')
    const pose = athletePose(p)
    assert.ok(Math.abs(p.x + pose.frontArm.hand[0] * p.facing - (700 + side * 2)) < .01)
    advance(run, 1.5, { climb: true })
    assert.ok(p.grounded && p.crouching, 'Up completes the pull-up into the two-tile opening')
    assert.equal(p.y, 520)
  }
  assert.notEqual(run.robots[0].x, botStart, 'the bot approaches and loads the objects during the test')
})

for (const side of [-1, 1]) test(`jumping past a small box can catch and climb the ledge: ${side}`, () => {
  const level = fixture(side).level
  level.entrance = { x: 700 - side * 160, y: 620 }
  level.props = level.props.slice(0, 1); level.robots = []
  assert.deepEqual(levelProblems(level), [])
  const run = createRun(level)
  advance(run, .3, { move: side })
  advance(run, STEP, { jump: true, move: side })
  advance(run, 2, { move: side })
  assert.ok(run.player.hang, 'the standing hull must not reject a clear folded hang above the box')
  advance(run, 1.5, { climb: true })
  assert.ok(run.player.grounded && run.player.crouching)
  assert.equal(run.player.y, 520)
})

for (const [kind, speed] of [['box', 160], ['ball', 40], ['ball', 160]]) for (const side of [-1, 1]) test(`ledge grip against an incoming ${kind} at ${speed}: ${side}`, () => {
  const run = fixture(side, false)
  run.level.props = [{ kind, x: 700 - side * 140, y: 620, size: 60 }]
  const withProp = createRun(run.level)
  advance(withProp, 8, { move: -side, crouch: true, descend: true, drop: true })
  assert.ok(withProp.player.hang)
  Object.assign(withProp.props[0], { x: 700 - side * 50, y: 620, vx: side * speed, vy: 0 })
  if (kind === 'ball' && speed === 160) {
    const p = withProp.player, startX = p.x
    for (let i = 0; i < 30 && p.hang; i++) stepRun(withProp, NEUTRAL_INPUT)
    assert.equal(p.hang, null, 'a hard hit breaks the hold')
    assert.ok(p.grabCooldown > 0, 'the same lip cannot immediately catch the player again')
    assert.ok((p.x - startX) * side > 0 && (700 - p.x) * side >= 12, 'the wall limits sideways travel')
    assert.ok(p.vy < 0, 'the ball drives the feet up')
    assert.ok(withProp.props[0].vx * side < speed, 'the ball gives up speed')
    assert.ok(!bodyIntersects(p.x, p.y, ballShape(withProp.props[0])))
    return
  }
  if (kind === 'ball') {
    const p = withProp.player, rest = athletePose(p)
    advance(withProp, .2)
    const moved = athletePose(p)
    assert.ok(p.hang?.braced)
    assert.ok(moved.hip[0] > rest.hip[0] + .3, 'a light side hit flexes the braced body toward the wall')
    for (const leg of ['frontLeg', 'backLeg']) {
      assert.ok(Math.abs(moved[leg].end[0] - rest[leg].end[0]) < .05, 'the wall still supports the feet')
    }
  }
  advance(withProp, 1)
  assert.ok(withProp.player.hang)
  advance(withProp, 1.5, { climb: true })
  if (kind === 'ball') assert.ok(withProp.player.grounded && withProp.player.crouching)
  else {
    assert.ok(withProp.player.mantle, 'a heavy box may block the pull, without dislodging the grip')
    advance(withProp, 1.5, { descend: true })
    assert.ok(withProp.player.hang, 'the blocked pull can return to the hold')
    advance(withProp, .1, { jump: true })
    advance(withProp, STEP, { move: -side })
    assert.equal(withProp.player.hang, null)
    assert.ok(withProp.player.vy < 0, 'jumping away remains available')
  }
})

test('Ramping Up: a ball rolling off the upper return ramp knocks the player down', () => {
  const level = parseLevel(readBuiltinLevel('f647e38f-d47e-4628-b322-b89e98882202'))
  const run = createRun(level), p = run.player, ball = run.props[0]
  // Isolate one delivery on the real slope. The motor makes the catch and
  // gravity alone rolls the ball from rest over the lip.
  Object.assign(p, { x: 482, y: 500 + TUNING.hangReach, grounded: false, facing: 1, vy: 20 })
  Object.assign(ball, { x: 1000, y: 425 })
  stepRun(run, NEUTRAL_INPUT)
  assert.equal(p.hang?.edgeX, 500)
  for (let i = 0; i < 360 && p.hang; i++) stepRun(run, NEUTRAL_INPUT)
  assert.equal(p.hang, null)
  assert.ok(Math.abs(ball.x - p.x) < ball.size / 2 && ball.vx < -300, 'the ball continues over the edge')
  assert.ok(p.vy > 30 && ball.vy > 0 && ball.vy < p.vy, 'both bodies carry downward momentum')
  const y = p.y
  for (let i = 0; i < 24; i++) stepRun(run, NEUTRAL_INPUT)
  assert.ok(!p.hang && p.y > y + 20, 'the player falls clear of the grip')
})

test('Ramping Up: a small ball swings the hanging player and settles back to idle', () => {
  const level = parseLevel(readBuiltinLevel('f647e38f-d47e-4628-b322-b89e98882202'))
  const run = createRun(level), p = run.player, ball = run.props.find(b => b.size === 30)
  Object.assign(p, { x: 482, y: 500 + TUNING.hangReach, grounded: false, facing: 1, vy: 20 })
  Object.assign(ball, { x: 1000, y: 425 })
  let forward = 0, back = 0
  for (let i = 0; i < 720; i++) {
    stepRun(run, NEUTRAL_INPUT)
    assert.equal(p.hang?.edgeX, 500)
    if (!p.anim.hangSwing) continue
    const pose = athletePose(p), idle = athletePose({ ...p, anim: { ...p.anim, hangSwing: undefined } })
    for (const arm of ['frontArm', 'backArm']) assert.deepEqual(pose[arm].hand, idle[arm].hand)
    const travel = pose.frontLeg.end[0] - idle.frontLeg.end[0]
    forward = Math.max(forward, travel)
    if (forward > 5) back = Math.min(back, travel)
  }
  assert.ok(forward > 5 && back < -1, 'the feet swing past their resting position and return')
  assert.equal(p.anim.hangSwing, undefined, 'the impact settles without a lasting bias')
})
