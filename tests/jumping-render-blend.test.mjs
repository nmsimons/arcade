import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { goldenScripts, loadGame, physicsProjection, stateProjection } from './helpers/jumping-golden.mjs'
import { RenderBlend, blendPose } from '../src/games/jumping/renderBlend.ts'

// Render interpolation (renderBlend.ts) draws each frame from state blended between the last two captured frames.
// It writes blended values into the live run while drawing and restores them exactly, so it must never change the
// simulation: recorded runs and golden traces replay as before.
const game = await loadGame()
const STEP = game.STEP
const scripts = goldenScripts(game)
const levelUrl = id => scripts.find(entry => entry.key.startsWith(`${id}|`))?.url

function startRun(url) {
  const run = game.createRun(game.parseLevel(JSON.parse(readFileSync(new URL(url), 'utf8'))))
  game.stepRun(run, game.NEUTRAL_INPUT, game.entranceDuration(run.entrance))
  return run
}
/** Seeded frame times around a refresh rate, with timestamp noise. */
function frameTimes(hz, count, jitter = .0004, seed = 7) {
  let s = seed
  const random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
  return Array.from({ length: count }, () => 1 / hz + (random() * 2 - 1) * jitter)
}
const inputsOf = script => script.flatMap(({ frames, input }) => Array.from({ length: frames }, () => ({ ...game.NEUTRAL_INPUT, ...input })))

/** Drive a run as the game loop does, at `hz`, blending each frame; `draw` sees the blended run. */
function playFrames(run, inputs, hz, { blend = new RenderBlend(), draw } = {}) {
  let accumulator = 0, steps = 0, tick = 0
  for (const dt of frameTimes(hz, Math.ceil(inputs.length * STEP * hz) + 60)) {
    accumulator += dt
    while (accumulator >= STEP && tick < inputs.length && !run.finished) { game.stepRun(run, inputs[tick++]); steps++; accumulator -= STEP }
    blend.capture(run, run, steps)
    blend.apply(run, steps - 1 + accumulator / STEP)
    try { draw?.(run, steps) } finally { blend.restore() }
    if (tick >= inputs.length || run.finished) break
  }
  return steps
}

test('blending and restoring every drawn frame leaves recorded routes bit-identical', () => {
  // Routes that swim and swing on ropes (A Bigger Swing, Full Tilt), push props and ride lifts (Coins, Drain), and meet
  // Rbot (an explorer on Uninvited Company and on the Rbot route fixture).
  const routes = ['d810f5f5-1a01-431f-804b-575b1b731a3d|medal-route', '70595ea8-5dec-420a-83bf-cdf1065aab1f|medal-route',
    '38681eca-a164-4f9a-9113-c3ba119ed3ed|medal-route', 'c1b4d9a2-5e7f-4a63-9b1d-7f2e8c0a4d16|medal-route',
    'ujg-uninvited-company-v2|runner', 'fixture:aloft-rbot-routes.json|runner'].map(key => scripts.find(entry => entry.key === key))
  assert.ok(routes.every(Boolean))
  assert.ok(routes.some(entry => startRun(entry.url).robots.some(robot => robot.actor)), 'a route meets Rbot')
  let blendedFields = 0
  for (const entry of routes) {
    const inputs = inputsOf(entry.script).slice(0, 1200)
    const plain = startRun(entry.url), blended = startRun(entry.url)
    const statics = new WeakSet([plain.level, plain.terrain]), blendedStatics = new WeakSet([blended.level, blended.terrain])
    let plainTick = 0
    playFrames(blended, inputs, 144, { draw: (run, steps) => {
      // The renderers read poses and positions here: the blend must actually move something.
      game.presentedAthletePose(run.player)
      while (plainTick < steps) game.stepRun(plain, inputs[plainTick++])
      blendedFields += Number(run.player.x !== plain.player.x)
    } })
    while (plainTick < inputs.length && !plain.finished) game.stepRun(plain, inputs[plainTick++])
    assert.equal(JSON.stringify(physicsProjection(blended)), JSON.stringify(physicsProjection(plain)), entry.key)
    assert.equal(stateProjection(blended, blendedStatics), stateProjection(plain, statics), entry.key)
  }
  assert.ok(blendedFields > 100, `the blend moved the drawn player on ${blendedFields} frames`)
})

test('every drawn frame restores the exact current state', () => {
  const entry = scripts.find(e => e.key.endsWith('|medal-route'))
  const run = startRun(entry.url), statics = new WeakSet([run.level, run.terrain])
  const blend = new RenderBlend()
  let accumulator = 0, steps = 0, tick = 0, checked = 0
  const inputs = inputsOf(entry.script).slice(0, 600)
  for (const dt of frameTimes(75, 400)) {
    accumulator += dt
    while (accumulator >= STEP && tick < inputs.length) { game.stepRun(run, inputs[tick++]); steps++; accumulator -= STEP }
    const before = stateProjection(run, statics)
    blend.capture(run, run, steps); blend.apply(run, steps - 1 + accumulator / STEP); blend.restore()
    assert.equal(stateProjection(run, statics), before); checked++
  }
  assert.ok(checked > 300)
})

test('a frame shows the state between its two captures, one step behind', () => {
  const run = startRun(levelUrl(scripts.find(e => e.key.endsWith('|medal-route')).key.split('|')[0]))
  const right = { ...game.NEUTRAL_INPUT, move: 1 }
  for (let i = 0; i < 60; i++) game.stepRun(run, right)
  const blend = new RenderBlend()
  blend.capture(run, run, 0)
  const x0 = run.player.x, pose0 = game.presentedAthletePose(run.player)
  game.stepRun(run, right); game.stepRun(run, right)
  const x2 = run.player.x, pose2 = game.presentedAthletePose(run.player)
  assert.notEqual(x0, x2)
  blend.capture(run, run, 2)
  // Shown at 1.5 steps: three quarters of the way from the first capture to the second.
  blend.apply(run, 1.5)
  assert.equal(run.player.x, x0 + (x2 - x0) * .75)
  assert.deepEqual(game.presentedAthletePose(run.player), blendPose(pose0, pose2, .75))
  blend.restore()
  assert.equal(run.player.x, x2)
  assert.deepEqual(game.presentedAthletePose(run.player), pose2)
  // With no steps since, a later frame moves on toward the current state without solving again.
  blend.capture(run, run, 2); blend.apply(run, 1.9)
  assert.equal(run.player.x, x0 + (x2 - x0) * .95)
  blend.restore()
  // Paused, the frame shows the current state.
  blend.collapse(); blend.apply(run, 1)
  assert.equal(run.player.x, x2); blend.restore()
})

test('teleports, facing turns and changes between steps snap to the current state', () => {
  const run = startRun(levelUrl(scripts.find(e => e.key.endsWith('|medal-route')).key.split('|')[0]))
  const blend = new RenderBlend(), p = run.player, x0 = p.x
  blend.capture(run, run, 0)
  // A respawn during a step: far further than a step's travel.
  p.x = x0 + 400
  blend.capture(run, run, 1)
  blend.apply(run, .5); assert.equal(p.x, x0 + 400); blend.restore()

  // A turn: the root still blends; the pose shows the current facing rather than a mirror image half way.
  blend.capture(run, run, 2)
  p.facing = -p.facing; p.x += 1
  blend.capture(run, run, 3)
  const turned = game.presentedAthletePose(p)
  blend.apply(run, 2.5)
  assert.equal(p.x, x0 + 400.5)
  assert.deepEqual(game.presentedAthletePose(p), turned)
  blend.restore(); assert.equal(p.x, x0 + 401)

  // Changed outside a step (a restart, an editor move): shown as it is, its pose solved afresh.
  p.y -= 30
  const y = p.y
  blend.apply(run, 2.5)
  assert.equal(p.y, y)
  const shown = game.presentedAthletePose(p)
  blend.restore()
  assert.deepEqual(shown, game.presentedAthletePose(p))

  // A new run starts afresh.
  const other = startRun(levelUrl(scripts.find(e => e.key.endsWith('|medal-route')).key.split('|')[0])), ox = other.player.x
  blend.capture(other, other, 5); blend.apply(other, 4.2)
  assert.equal(other.player.x, ox); blend.restore()
})

test('angles turn the short way and discrete pose fields take the current pose', () => {
  const leg = (angle, planted) => ({ root: [0, 0], joint: [0, 10], end: [0, 20], footAngle: angle, toeAngle: 0, footFacing: 1, planted })
  const arm = { root: [0, 0], joint: [5, 5], end: [10, 10] }
  const a = { hip: [0, 0], waist: [0, -8], shoulder: [0, -20], head: [0, -30], frontArm: arm, backArm: arm, frontLeg: leg(Math.PI - .1, false), backLeg: leg(0, true), headTilt: .2 }
  const b = { ...a, hip: [2, 0], frontLeg: leg(-Math.PI + .1, true), headTilt: .4, sideView: .5 }
  const mid = blendPose(a, b, .5)
  assert.deepEqual(mid.hip, [1, 0])
  assert.ok(Math.abs(Math.abs(mid.frontLeg.footAngle) - Math.PI) < 1e-9, 'foot angle passes through pi, not zero')
  assert.equal(mid.frontLeg.planted, true)
  assert.ok(Math.abs(mid.headTilt - .3) < 1e-12)
  assert.equal(mid.sideView, .5, 'a field only the current pose has is taken as is')
})

test('props blend the short way round, and a rope whose nodes change snaps', () => {
  const routes = scripts.filter(entry => entry.key.endsWith('|medal-route'))
  const withProp = routes.map(entry => startRun(entry.url)).find(run => run.props.length)
  assert.ok(withProp)
  const run = withProp, prop = run.props[0], blend = new RenderBlend()
  prop.angle = Math.PI - .05
  blend.capture(run, run, 0)
  prop.angle = -Math.PI + .05
  blend.capture(run, run, 1)
  blend.apply(run, .5)
  assert.ok(Math.abs(Math.abs(prop.angle) - Math.PI) < 1e-9, `angle ${prop.angle} turns through pi`)
  blend.restore(); assert.equal(prop.angle, -Math.PI + .05)

  const roped = routes.map(entry => startRun(entry.url)).find(r => r.player.ropes?.length)
  if (!roped) return
  const rope = roped.player.ropes[0], b2 = new RenderBlend()
  b2.capture(roped, roped, 0)
  const node = rope.nodes[rope.nodes.length - 1], x0 = node.x
  node.x += 3
  b2.capture(roped, roped, 1); b2.apply(roped, .5)
  assert.equal(node.x, x0 + 1.5); b2.restore()
  rope.nodes = [...rope.nodes, { ...node }]
  b2.capture(roped, roped, 2); b2.apply(roped, 1.5)
  assert.equal(rope.nodes[rope.nodes.length - 2].x, x0 + 3, 'a resized rope shows its current nodes'); b2.restore()
})

test('a rope whose terrain bends change between the captures snaps, so it never cuts through the corner', () => {
  // Its drawn path runs through the current bends; nodes blended from before a bend came or went cross the corner
  // it wraps (a rope climbed beside an open gate, jumpingRopeGate.dev.spec.mjs).
  const roped = scripts.filter(entry => entry.key.endsWith('|medal-route')).map(entry => startRun(entry.url)).find(r => r.player.ropes?.length)
  assert.ok(roped, 'a medal route has a rope')
  const rope = roped.player.ropes[0], blend = new RenderBlend(), node = rope.nodes[1], x0 = node.x
  rope.bends[0] = null
  blend.capture(roped, roped, 0)
  node.x += 3
  blend.capture(roped, roped, 1); blend.apply(roped, .5)
  assert.equal(node.x, x0 + 1.5, 'unchanged bends blend'); blend.restore()
  node.x += 3; rope.bends[0] = [node.x - 1, node.y - 1]
  blend.capture(roped, roped, 2); blend.apply(roped, 1.5)
  assert.equal(node.x, x0 + 6, 'a new bend shows the current nodes'); blend.restore()
  node.x += 3; rope.bends[0] = [node.x - 1, node.y - 1]
  blend.capture(roped, roped, 3); blend.apply(roped, 2.5)
  assert.equal(node.x, x0 + 9, 'a bend that moved is a change too'); blend.restore()
})

test('partial interpolation and a failing draw both restore live coordinates, water and pose overrides', () => {
  const run = startRun(scripts.find(entry => entry.key.endsWith('|medal-route')).url)
  const blend = new RenderBlend()
  run.waterSurface ??= { accumulator: 0 }
  blend.capture(run, run, 0)
  run.player.x += 2
  run.waterSurface.accumulator = .02
  const x = run.player.x, pose = game.presentedAthletePose(run.player)
  const check = () => {
    assert.equal(run.player.x, x)
    assert.equal(run.waterSurface.accumulator, .02)
    assert.deepEqual(game.presentedAthletePose(run.player), pose)
  }
  const apply = blend.blendFields
  blend.blendFields = function (...args) {
    apply.apply(this, args)
    if (args[0] === run.player) { assert.notEqual(run.player.x, x); throw new Error('partial write') }
  }
  assert.throws(() => blend.draw(run, run, 1, .5, () => assert.fail()), /partial write/)
  check()
  blend.blendFields = apply
  run.player.x -= 2
  blend.capture(run, run, 0)
  run.player.x += 2
  assert.throws(() => blend.draw(run, run, 1, .5, () => {
    assert.equal(run.player.x, x - 1)
    assert.ok(run.waterSurface.accumulator < .02)
    throw new Error('draw failed')
  }), /draw failed/)
  check()
  blend.draw(run, run, 1, 1, check)
})
