import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { createPlayer, NEUTRAL_INPUT, STEP, TUNING } from '../src/games/jumping/model.ts'
import { EMP_DISABLE_SECONDS } from '../src/games/jumping/gadgets.ts'
import { playerContactBody } from '../src/games/jumping/playerContacts.ts'
import { boneLengths } from '../src/games/jumping/athleteLimits.ts'
import { robotHeadlightPose } from '../src/games/jumping/robotHeadlight.ts'
import { REPULSOR_BOT_SIZE, repulsorBotPresentation } from '../src/games/jumping/repulsorBotRig.ts'
import { COLLAPSED_PUSH_SPEED, REPULSOR_BOT_COLLAPSE, REPULSOR_BOT_GET_UP } from '../src/games/jumping/repulsorBot.ts'

// Without power Rbot goes limp (repulsorBot.ts): it falls and settles, can be pushed like a heavy
// crate, and gets up where it was left when power returns.
const run$ = (change = () => {}) => {
  const file = blankTrial(); file.goal.x = 1700
  file.robots = [{ kind: 'repulsor', x: 900, y: 920, left: 26, right: 1774 }]
  change(file)
  const run = createRun(file)
  run.player = createPlayer({ x: 700, y: 920 })
  return { run, bot: run.robots[0] }
}
const tick = (run, seconds, input = {}) => { for (let i = 0; i < Math.round(seconds / STEP); i++) stepRun(run, { ...NEUTRAL_INPUT, ...input }) }
const height = bot => playerContactBody(bot.actor).height

test('an EMP disables firing and keeps the pushable hull at crouch height', () => {
  const { run, bot } = run$()
  const standing = height(bot)
  run.gadgets.disabled.set(bot, EMP_DISABLE_SECONDS)
  tick(run, REPULSOR_BOT_COLLAPSE + .05)
  assert.equal(bot.collapse, 1)
  assert.ok(Math.abs(height(bot) - TUNING.crouchHeight * REPULSOR_BOT_SIZE) < 1e-6 && height(bot) < standing)
  tick(run, 3)
  assert.equal(bot.shots ?? 0, 0, 'it does not fire while slumped')
})

test('a slumped Rbot slides under a push like a heavy crate, keeping the way it faces, and not into a wall', () => {
  for (const wall of [false, true]) {
    const { run, bot } = run$(file => { if (wall) file.platforms = [{ x: 900 + 12 * REPULSOR_BOT_SIZE + 60, y: 700, w: 40, h: 220 }] })
    run.gadgets.disabled.set(bot, EMP_DISABLE_SECONDS)
    tick(run, .5)
    const facing = bot.facing, start = bot.x
    tick(run, 3, { move: 1 })
    if (wall) {
      assert.ok(bot.x - start <= 60 + 1e-6, `it stops at the wall, at ${bot.x}`)
      const pinned = bot.x; tick(run, 1, { move: 1 })
      assert.ok(Math.abs(bot.x - pinned) < 1e-6, 'a pinned body is not squeezed back past the player')
    } else {
      const speed = (bot.x - start) / 3
      assert.ok(speed > COLLAPSED_PUSH_SPEED * .5 && speed <= COLLAPSED_PUSH_SPEED + 1, `slid at ${speed}`)
    }
    assert.equal(bot.facing, facing, 'the slump keeps the facing it fell with')
  }
})

test('an EMP in midair lets Rbot fall and settle rather than hang frozen', () => {
  const { run, bot } = run$()
  Object.assign(bot.actor, { y: 600, vy: 0, grounded: false }); bot.y = 600
  run.gadgets.disabled.set(bot, EMP_DISABLE_SECONDS)
  tick(run, 1.5)
  assert.ok(bot.actor.grounded && Math.abs(bot.y - 920) < .1, `it landed on the floor, at ${bot.y}`)
  assert.equal(bot.collapse, 1)
})

test('an EMP lets go of a ladder', () => {
  const { run, bot } = run$(file => { file.climbables.ladders = [{ x: 900, top: 500, bottom: 920, side: 1, platform: -1 }] })
  run.player = createPlayer({ x: 300, y: 920 })
  // Put Rbot partway up the ladder through its own controller.
  for (let i = 0; i < 120 && !bot.actor.climbing; i++) stepRun(run, NEUTRAL_INPUT)
  if (!bot.actor.climbing) bot.actor.climbing = null
  run.gadgets.disabled.set(bot, EMP_DISABLE_SECONDS)
  tick(run, 2)
  assert.equal(bot.actor.climbing, null)
  assert.ok(bot.actor.grounded, 'it fell to the floor')
})

test('a level power cut slumps Rbot as well, and it lets go of a rope rather than freezing on it as the rope swings', () => {
  const { run, bot } = run$(file => {
    file.platforms = [{ x: 700, y: 300, w: 400, h: 25 }]
    file.climbables.ropes = [{ x: 900, y: 325, length: 560, segments: 70 }]
  })
  // Put Rbot on the rope through its own controller: in the air beside it, it takes hold.
  for (let i = 0; i < 60 && !bot.actor.climbing; i++) {
    Object.assign(bot.actor, { x: 900, y: 760, vx: 0, vy: 0, grounded: false, grabCooldown: 0 }); stepRun(run, NEUTRAL_INPUT)
  }
  assert.ok(bot.actor.climbing?.rope, 'it holds the rope')
  run.empRemaining = 5
  tick(run, 1.5)
  assert.equal(bot.actor.climbing, null, 'it let go')
  assert.ok(bot.actor.grounded && Math.abs(bot.y - 920) < .1, `it fell to the floor, at ${bot.y}`)
  assert.equal(bot.collapse, 1)
  tick(run, 3.5 + REPULSOR_BOT_GET_UP + .3)
  assert.equal(bot.collapse, 0, 'it got up when the power came back')
})

test('an EMP at the top of a rope drops Rbot in one fall: it does not catch the rope again on the way down', () => {
  const { run, bot } = run$(file => {
    file.platforms = [{ x: 700, y: 300, w: 400, h: 25 }]
    file.climbables.ropes = [{ x: 900, y: 325, length: 560, segments: 70 }]
  })
  // Regression: letting go set a 0.35 s grab cooldown, and the slumped body, no longer holding, stopped
  // asking to let go. Falling past the rope after the cooldown, it took hold again, let go the next step,
  // and so fell in spurts.
  for (let i = 0; i < 60 && !bot.actor.climbing; i++) {
    Object.assign(bot.actor, { x: 900, y: 470, vx: 0, vy: 0, grounded: false, grabCooldown: 0 }); stepRun(run, NEUTRAL_INPUT)
  }
  assert.ok(bot.actor.climbing?.rope && bot.y < 500, `it holds the rope near its top, at ${bot.y}`)
  run.gadgets.disabled.set(bot, EMP_DISABLE_SECONDS)
  let released = false, regrabs = 0, landed = null
  for (let i = 0; i < 2 / STEP && landed === null; i++) {
    stepRun(run, NEUTRAL_INPUT)
    if (!bot.actor.climbing) released = true
    else if (released) regrabs++
    if (bot.actor.grounded) landed = i * STEP
  }
  assert.equal(regrabs, 0, 'once it lets go it never takes hold again')
  assert.ok(landed !== null && Math.abs(bot.y - 920) < .1, `it fell to the floor, at ${bot.y}`)
  // A free fall of about 450 units takes well under a second; a fall in spurts takes longer.
  assert.ok(landed < 1, `it landed after ${landed.toFixed(2)} s`)
})

test('when the EMP ends, Rbot gets up where it was left and hunts again', () => {
  const { run, bot } = run$()
  run.gadgets.disabled.set(bot, 2)
  tick(run, 1); tick(run, 1, { move: 1 })
  const left = bot.x
  tick(run, REPULSOR_BOT_GET_UP + .3)
  assert.equal(bot.collapse, 0)
  assert.equal(bot.limp, undefined)
  assert.ok(Math.abs(height(bot) - TUNING.height * REPULSOR_BOT_SIZE) < 1e-6, 'standing again')
  assert.ok(Math.abs(bot.x - left) < 2, 'it gets up where it was pushed to')
  let acted = false
  for (let i = 0; i < 2 / STEP; i++) { stepRun(run, NEUTRAL_INPUT); acted ||= bot.phase !== 'recover' }
  assert.ok(acted, 'it resumes deciding: it chases, patrols or winds up again')
})

test('the hips fall on support, the joints follow the landing and lamp queries leave the rig alone', () => {
  const { run, bot } = run$()
  bot.actor.y = bot.y = 500
  bot.actor.grounded = false
  run.gadgets.disabled.set(bot, 2)
  let landed, lowest = -Infinity, bounced = false
  for (let frame = 0; frame < 340; frame++) {
    tick(run, STEP)
    const { pose } = repulsorBotPresentation(bot)
    for (const [limb, upper, lower] of [[pose.frontArm, 10, 9], [pose.backArm, 10, 9], [pose.frontLeg, 15, 14.5], [pose.backLeg, 15, 14.5]]) {
      const [a, b] = boneLengths(limb)
      assert.ok(Math.abs(a - upper) < .001 && Math.abs(b - lower) < .001)
    }
    if (bot.collapse !== 1) continue
    if (!bot.actor.grounded) {
      assert.ok(pose.hip[1] < -20, 'no folding against an imaginary floor')
      continue
    }
    landed ??= frame
    lowest = Math.max(lowest, pose.hip[1])
    if (pose.hip[1] < lowest - .4) bounced = true
    if (frame === 200) {
      assert.ok(pose.hip[1] > -5 && pose.frontLeg.joint[1] < -12 && pose.backLeg.joint[1] < -8)
      const saved = structuredClone(bot.limp)
      assert.equal(robotHeadlightPose(bot).y, bot.y + pose.head[1] * REPULSOR_BOT_SIZE)
      assert.deepEqual(repulsorBotPresentation(bot).pose, pose)
      assert.deepEqual(bot.limp, saved)
    }
  }
  assert.ok(landed > 40 && bounced)
  assert.equal(bot.limp, undefined)
})

test('pushing from either side moves the loose joints and never flips the disabled body', () => {
  for (const side of [-1, 1]) {
    const { run, bot } = run$()
    run.player = createPlayer({ x: bot.x - 90 * side, y: 920 })
    bot.actor.facing = bot.facing = -1
    run.gadgets.disabled.set(bot, 5)
    tick(run, 1.2)
    const start = bot.x, pose = () => repulsorBotPresentation(bot).pose
    const rest = pose()
    let movement = 0
    for (let frame = 0; frame < 150; frame++) {
      tick(run, STEP, { move: side })
      assert.equal(bot.facing, -1)
      assert.equal(bot.actor.facing, -1)
      movement = Math.max(movement, Math.abs(pose().frontArm.end[0] - rest.frontArm.end[0]))
    }
    assert.ok(movement > 1 && (bot.x - start) * side > 30)
    tick(run, 1.5)
    assert.ok(Math.abs(pose().frontArm.end[0] - rest.frontArm.end[0]) < .04)
  }
})
