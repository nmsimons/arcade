import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { presentedAthletePose } from '../src/games/jumping/athletePose.ts'
import { bodySize } from '../src/games/jumping/sizeFrame.ts'
import { createRepulsorActor } from '../src/games/jumping/repulsorBot.ts'

// Rbot turning round and straight back, and pressing on a crate it cannot move, in Orientation.
const orientation = () => parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Orientation.jump-level.json', import.meta.url), 'utf8')))
const rbot = run => run.robots.find(robot => robot.definition.kind === 'repulsor')
/** An awake Rbot standing at x, y, facing that way. */
function place(run, x, y, facing) {
  const bot = rbot(run)
  bot.awakening = undefined; bot.actor = createRepulsorActor(x, y); bot.x = x; bot.y = y; bot.facing = facing; bot.actor.facing = facing
  return bot
}
/** Where the drawn head and hips are, in the world, relative to the body's root. */
function drawn(actor) {
  const pose = presentedAthletePose(actor), k = bodySize(actor)
  return { head: pose.head[0] * actor.facing * k, hip: pose.hip[0] * actor.facing * k, face: pose.faceView ?? 0 }
}

test('Orientation: Rbot hops the crate on the gantry by the exit instead of pressing on it', () => {
  // A full jump from the gantry would graze the top of the level, which ruled out every hop over the crate: it
  // stood pressing on the crate (which it cannot move) in the pose of pushing it, for good.
  const run = createRun(orientation()), bot = place(run, 8420, 350, 1)
  Object.assign(run.player, { x: 8580, y: 350, vx: 0, vy: 0 })
  const crate = run.props.find(prop => prop.branded && prop.size === 45)
  let pressing = 0, longest = 0, past = false
  for (let frame = 0; frame < 8 / STEP; frame++) {
    stepRun(run, NEUTRAL_INPUT)
    pressing = bot.actor.contacts?.push?.collider.prop === crate ? pressing + STEP : 0
    longest = Math.max(longest, pressing); past ||= bot.x > crate.x + 30
  }
  assert.ok(past, `it never got past the crate; Rbot at ${bot.x.toFixed(0)}, ${bot.y.toFixed(0)}`)
  assert.ok(longest < .5, `it pressed on the crate for ${longest.toFixed(2)} s`)
})

test('a player walking up to Rbot as it winds up is aimed at, not led past it: it does not turn away and back', () => {
  // The lead put the aim behind the bot, turning it round with its back to the player, and straight back.
  const run = createRun(orientation()), bot = place(run, 6500, 700, -1)
  Object.assign(run.player, { x: 6440, y: 700, vx: 0, vy: 0 })
  const turns = []
  for (let frame = 0; frame < 1 / STEP; frame++) {
    stepRun(run, { ...NEUTRAL_INPUT, move: 1 })
    if (bot.actor.facing !== -1) turns.push(+(frame * STEP).toFixed(3))
  }
  assert.deepEqual(turns, [], `it faced away at ${turns.join(', ')} s`)
})

test('a turn from outside the motor, undone part way, swings round through depth both ways', () => {
  // Rbot's senses and aim set its facing before the motor steps, so the motor never saw a turn: the figure
  // mirrored in one frame, and back in another.
  const run = createRun(orientation()), bot = rbot(run)
  // Docked and not yet woken: it stands still, and nothing of its own turns it.
  for (let frame = 0; frame < 10; frame++) stepRun(run, NEUTRAL_INPUT)
  const start = bot.actor.facing
  let last = drawn(bot.actor), worst = 0, between = 0
  for (let frame = 0; frame < 40; frame++) {
    // Turned at once (as a noise or a shot lines it up), and back before the turn has finished.
    if (frame === 0) bot.facing = -start
    if (frame === 6) bot.facing = start
    stepRun(run, NEUTRAL_INPUT)
    const now = drawn(bot.actor)
    worst = Math.max(worst, Math.abs(now.head - last.head), Math.abs(now.hip - last.hip))
    if (now.face > .2 && now.face < 1.8) between++
    last = now
  }
  assert.equal(bot.actor.facing, start)
  assert.ok(worst < 4, `the head or hips leapt ${worst.toFixed(1)} units in one frame`)
  assert.ok(between >= 6, `the face came round through the camera for only ${between} frames`)
})

test('Orientation: Rbot landing while carried backward and jumping straight back does not face away for the jump', () => {
  // In the air it faced its travel even while steering against it: one frame on the ground facing the player,
  // then turned away for the jump, again and again in the cave below the response bay.
  const run = createRun(orientation()), bot = rbot(run)
  Object.assign(run.player, { x: 8300, y: 1060, vx: 0, vy: 0 })
  bot.awakening.triggered = true
  let last = bot.actor?.facing, lastTurn = -Infinity
  const quick = []
  for (let frame = 0; frame < 14 / STEP; frame++) {
    stepRun(run, NEUTRAL_INPUT)
    const facing = bot.actor?.facing, t = frame * STEP
    if (last !== undefined && facing !== last) {
      if (t - lastTurn < .2) quick.push(+t.toFixed(3))
      lastTurn = t
    }
    last = facing
  }
  assert.deepEqual(quick, [], `it turned and turned back within 0.2 s at ${quick.join(', ')} s`)
})
