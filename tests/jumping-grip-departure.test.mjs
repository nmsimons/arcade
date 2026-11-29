import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer, stepPlayer, NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { presentedAthletePose } from '../src/games/jumping/athlete.ts'
import { staticContactWorld } from '../src/games/jumping/playerContacts.ts'
import { levelPlayer, levelTerrain, prepareLevelRopes } from '../src/games/jumping/level.ts'
import { ropeSlope } from './helpers/rope-slope.mjs'

/** Every joint in world space, for the body's facing and way up. */
function joints(p) {
  const pose = presentedAthletePose(p), f = p.facing, s = p.inverted ? -1 : 1
  const world = ([x, y]) => [p.x + x * f, p.y + y * s]
  return [pose.hip, pose.shoulder, pose.head, ...['frontArm', 'backArm', 'frontLeg', 'backLeg'].flatMap(limb => [pose[limb].joint, pose[limb].end])].map(world)
}
/**
 * Step until the grip ends, then a few ticks more, and return the largest single-tick joint movement beyond the
 * body's own travel around that moment. A grip ended unasked used to leap 30 to 45 units in one tick.
 */
function departureJump(p, input, platforms, climbables, extras = [], onStep = () => {}) {
  let previous = joints(p), root = [p.x, p.y], worst = 0, released = -1
  for (let tick = 0; tick < 3000 && (released < 0 || tick < released + 8); tick++) {
    const gripping = !!(p.climbing || p.hang)
    stepPlayer(p, typeof input === 'function' ? input(p) : input, STEP, platforms, climbables, ...extras)
    onStep()
    if (gripping && !p.climbing && !p.hang && released < 0) released = tick
    const now = joints(p), travel = Math.hypot(p.x - root[0], p.y - root[1])
    if (released >= 0) for (let i = 0; i < now.length; i++) worst = Math.max(worst, Math.hypot(now[i][0] - previous[i][0], now[i][1] - previous[i][1]) - travel)
    previous = now; root = [p.x, p.y]
  }
  assert.ok(released >= 0, 'the grip ended')
  return worst
}

test('stepping sideways off a ladder blends from the climb instead of leaping to the fall', () => {
  const terrain = [{ x: 0, y: 800, w: 1000, h: 100 }, { x: 100, y: 500, w: 800, h: 80 }, { x: 100, y: 200, w: 800, h: 100 }]
  const climbables = { ladders: [{ x: 400, top: 200, bottom: 800, platform: -1, side: 1 }], ropes: [] }
  const world = staticContactWorld(terrain), rules = { checkpoints: [], fallY: Infinity }
  const p = createPlayer({ x: 400, y: 800 })
  for (let tick = 0; tick < 3000 && !(p.climbing && p.y <= 650); tick++) stepPlayer(p, { ...NEUTRAL_INPUT, climb: true }, STEP, world.platforms, climbables, rules, world)
  assert.ok(p.climbing?.ladder)
  const jump = departureJump(p, { ...NEUTRAL_INPUT, move: 1 }, world.platforms, climbables, [rules, world])
  assert.ok(jump < 12, `largest joint step ${jump.toFixed(1)}`)
})

for (const mirror of [false, true]) test(`finishing a rope climb onto a slope with Up blends (mirror=${mirror})`, () => {
  const level = prepareLevelRopes(ropeSlope(mirror)), terrain = levelTerrain(level), p = levelPlayer(level)
  Object.assign(p, { x: mirror ? 1100 : 700, y: 615, grounded: false, facing: mirror ? -1 : 1 })
  const jump = departureJump(p, { ...NEUTRAL_INPUT, climb: true }, terrain, level.climbables, [{ checkpoints: [], fallY: Infinity }])
  assert.ok(jump < 12, `largest joint step ${jump.toFixed(1)}`)
})

test('a moving solid knocking the body off a hang blends from the grip', () => {
  const world = [{ x: 500, y: 400, w: 220, h: 12 }]
  const p = createPlayer(); Object.assign(p, { x: 508, y: 400, facing: -1 })
  for (let t = 0; t < 1.6; t += STEP) stepPlayer(p, { ...NEUTRAL_INPUT, descend: true }, STEP, world)
  stepPlayer(p, NEUTRAL_INPUT, STEP, world)
  assert.ok(p.hang, 'hanging from the edge')
  const mover = { x: 380, y: 380, w: 60, h: 120 }; world.push(mover)
  const jump = departureJump(p, NEUTRAL_INPUT, world, { ladders: [], ropes: [] }, [], () => { mover.x += 2 })
  assert.ok(jump < 12, `largest joint step ${jump.toFixed(1)}`)
})
