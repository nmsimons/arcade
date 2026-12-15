import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { BOT_SHOVE_WINDUP, BOT_SHOVE_SPEED, HEAVY_SHOVE_SPEED, KICK_RECOIL, KICK_SPEED, KICK_STAGGER, LOW_SHOVE_STAGGER, PARRY_STAGGER, PLAYER_SHOVE_SPEED, PLAYER_SHOVE_WINDUP,
  SHOVE_CHARGE_SECONDS, SHOVE_GATHER, SHOVE_HOLD_SECONDS, shoveGathered } from '../src/games/jumping/shove.ts'

import { presentedAthletePose } from '../src/games/jumping/athlete.ts'
import { repulsorBotPoint } from '../src/games/jumping/repulsorBotRig.ts'

// Shove variety and the answers to a shove (docs/jumping-melee.md).
const tick = (run, frames = 1, input = {}) => { for (let i = 0; i < frames; i++) stepRun(run, { ...NEUTRAL_INPUT, ...input }) }
const frames = seconds => Math.round(seconds / STEP)
/** The player beside Rbot, facing it. `quiet` keeps the bot from acting, to measure what one shove does to it. */
function scene({ quiet = true, change = () => {} } = {}) {
  const file = blankTrial(); file.goal.x = 1700; file.entrance.x = 418
  file.robots = [{ kind: 'repulsor', x: 450, y: 920, left: 26, right: 1774 }]
  change(file)
  const run = createRun(file); run.player.facing = 1; run.robots[0].facing = -1
  if (quiet) run.gadgets.disabled.set(run.robots[0], 10)
  return run
}
/** Tick until the player's stroke lands or `limit` frames pass; the bot's speed just after the hit. */
function untilStruck(run, input = {}, limit = 60) {
  for (let frame = 0; frame < limit && !run.player.shoves; frame++) tick(run, 1, input)
  return run.robots[0].actor
}

test('holding the shove control gathers a charge, and releasing it throws a far heavier shove than a tap', () => {
  const tap = scene(); tick(tap, 1, { shove: true })
  const light = untilStruck(tap).vx
  assert.ok(light > 250 && light < 400)

  const run = scene(), p = run.player
  tick(run, frames(PLAYER_SHOVE_WINDUP * SHOVE_GATHER) + 2, { shove: true })
  assert.ok(shoveGathered(p.shove), 'the palms stay gathered while the control is held')
  tick(run, frames(SHOVE_CHARGE_SECONDS), { shove: true })
  assert.equal(p.shoves, 0, 'nothing lands until release')
  const heavy = untilStruck(run)
  assert.equal(p.shoves, 1); assert.equal(run.gadgets.shots, 0)
  assert.ok(heavy.vx > 700, `a full charge throws Rbot at ${heavy.vx.toFixed(0)}`)
  assert.ok(heavy.vx <= BOT_SHOVE_SPEED * 1.2 && HEAVY_SHOVE_SPEED > PLAYER_SHOVE_SPEED * 2)
  assert.ok(heavy.stagger > .4, 'and leaves it off balance for longer')
})

test('a half-held charge lands between a tap and a full one', () => {
  const run = scene()
  tick(run, frames(PLAYER_SHOVE_WINDUP * SHOVE_GATHER + SHOVE_CHARGE_SECONDS / 2), { shove: true })
  const bot = untilStruck(run)
  assert.ok(bot.vx > 450 && bot.vx < 700, `half charge: ${bot.vx.toFixed(0)}`)
})

test('the gather cannot be held for ever: the arms let go at full strength', () => {
  const run = scene()
  tick(run, frames(SHOVE_HOLD_SECONDS + PLAYER_SHOVE_WINDUP) + 4, { shove: true })
  assert.equal(run.player.shoves, 1)
  assert.ok(run.robots[0].actor.vx > 600)
})

test('a running shove carries the runner’s speed into the hit, and the hit takes it off the runner', () => {
  const standing = scene(); tick(standing, 1, { shove: true })
  const still = untilStruck(standing).vx
  const run = scene({ change: file => { file.entrance.x = 250 } })
  // Run up and tap a stride early, so the stroke lands as the runner arrives. A later press finds the run already
  // stopped against Rbot's body, and is an ordinary standing shove.
  let pressed = false
  for (let frame = 0; frame < 240 && !run.player.shoves; frame++) {
    const press = !pressed && run.robots[0].x - run.player.x < 120
    if (press) pressed = true
    const before = run.player.vx
    tick(run, 1, { move: 1, shove: press })
    if (run.player.shoves) assert.ok(run.player.vx < before * .7, 'the runner is slowed by the hit')
  }
  assert.equal(run.player.shoves, 1)
  assert.ok(run.robots[0].actor.vx > still + 100, `running ${run.robots[0].actor.vx.toFixed(0)} against standing ${still.toFixed(0)}`)
})

test('Up lifts what there is to lift: an Rbot out of the hold, and a crate is thrown up as well as along', () => {
  const run = scene({ quiet: false }), bot = run.robots[0].actor
  for (let frame = 0; frame < 60 && !run.clinch; frame++) tick(run)
  assert.ok(run.clinch, 'locked up')
  tick(run, 2, { shove: true, aimY: -1 })
  assert.equal(run.player.shove.kind, 'up')
  untilStruck(run)
  assert.ok(bot.vy < -200, `lifted at ${bot.vy.toFixed(0)}`)
  assert.ok(bot.vx > 120 && bot.vx < 600, 'and carried less far along the floor')
  assert.equal(bot.grounded, false); assert.equal(run.clinch, undefined)

  const file = blankTrial(); file.goal.x = 1700; file.entrance.x = 500 - 34 - 24
  file.props = [{ kind: 'box', x: 500, y: 920, size: 68 }]
  const crate = createRun(file); crate.player.facing = 1
  tick(crate, frames(PLAYER_SHOVE_WINDUP * SHOVE_GATHER + SHOVE_CHARGE_SECONDS), { shove: true, aimY: -1 })
  for (let frame = 0; frame < 60 && !crate.player.shoves; frame++) tick(crate)
  assert.equal(crate.player.shoves, 1)
  let top = crate.props[0].y
  for (let frame = 0; frame < 60; frame++) { tick(crate); top = Math.min(top, crate.props[0].y) }
  assert.ok(top < 915, `the crate leaves the floor (${top.toFixed(1)})`)
})

test('with nothing to lift, Up changes nothing: the stroke is level, and at a standing Rbot it takes hold', () => {
  const file = blankTrial(); file.goal.x = 1700; file.entrance.x = 600
  const empty = createRun(file); empty.player.facing = 1
  tick(empty, 2, { shove: true, aimY: -1 })
  assert.equal(empty.player.shove.kind, 'level')

  const run = scene({ quiet: false })
  tick(run, 2, { shove: true, aimY: -1 })
  assert.equal(run.player.shove.kind, 'level')
  for (let frame = 0; frame < 40 && !run.clinch; frame++) tick(run)
  assert.ok(run.clinch, 'the hands take hold rather than lift'); assert.ok(run.robots[0].actor.grounded)
})

test('a crouched body never reaches up for the chest: Up held, or a crouch after the press, still goes for the legs', () => {
  const crouch = { crouch: true, descend: true }
  // Crouched with Up held, at an Rbot that is not held: there is nothing to lift, and the stance decides.
  const up = scene({ quiet: false }); tick(up, 3, crouch)
  tick(up, 2, { ...crouch, aimY: -1, shove: true })
  assert.equal(up.player.shove.kind, 'low')
  // Pressed standing, then crouched under while the palms are held gathered.
  const late = scene({ quiet: false })
  tick(late, 4, { shove: true })
  assert.equal(late.player.shove.kind, 'level')
  tick(late, 12, { ...crouch, shove: true })
  assert.ok(late.player.crouching); assert.equal(late.player.shove.kind, 'low')
  let palm
  for (let frame = 0; frame < 30; frame++) { tick(up, 1, crouch); palm = up.player.shove?.contact?.[0] ?? palm }
  assert.ok((up.player.shoves ?? 0) + (up.player.parries ?? 0) >= 1, 'the stroke lands, or meets the hands Rbot had coming')
  assert.ok(palm && 920 - palm.y < 26, `the palms land ${(920 - palm.y).toFixed(0)} above the floor, at the legs`)
})

test('a shove from a crouch takes the legs: Rbot goes down where it stood and stays down longer', () => {
  const run = scene(), bot = run.robots[0], start = bot.x
  tick(run, 30, { crouch: true, descend: true })
  assert.ok(run.player.crouching)
  tick(run, 1, { crouch: true, descend: true, shove: true })
  assert.equal(run.player.shove?.kind, 'low')
  for (let frame = 0; frame < 60 && !run.player.shoves; frame++) tick(run, 1, { crouch: true, descend: true })
  assert.equal(run.player.shoves, 1)
  assert.ok(bot.actor.stagger > LOW_SHOVE_STAGGER - .05)
  assert.ok(bot.actor.vx < 260, 'a trip throws it no distance')
  tick(run, 60)
  assert.ok(bot.x - start < 60)
})

test('a tap begun from rest during Rbot’s windup parries: the player holds their ground and Rbot is thrown back off balance', () => {
  const run = scene({ quiet: false }), bot = run.robots[0], p = run.player, x = p.x
  tick(run); assert.ok(bot.actor.shove, 'Rbot starts its shove at a player in reach')
  tick(run, 8); tick(run, 1, { shove: true })
  for (let frame = 0; frame < 40 && !p.parries; frame++) tick(run)
  assert.equal(p.parries, 1)
  assert.equal(bot.actor.shoves, 0, 'its shove never lands')
  assert.ok(Math.abs(p.vx) < 1 && Math.abs(p.x - x) < 1, 'the player is not moved')
  assert.ok(bot.actor.stagger > PARRY_STAGGER - .05)
  assert.ok(bot.actor.vx > 150, 'Rbot is pushed back')
  // The opening is long enough for a charged answer.
  tick(run, 30)
  assert.ok(bot.actor.stagger > 0)
})

test('palms held gathered since before Rbot’s hands land meet them braced, and keep their charge for the throw', () => {
  const open = scene({ quiet: false }); tick(open)
  for (let frame = 0; frame < 60 && !open.clinch; frame++) tick(open)
  const lunge = open.clinch.speed
  assert.ok(lunge < -30, 'hands landing on a player at rest drive them back a step')

  const run = scene({ quiet: false }), bot = run.robots[0], p = run.player
  for (let frame = 0; frame < 80 && !run.clinch; frame++) tick(run, 1, { shove: true })
  assert.ok(run.clinch, 'Rbot answers the held gather by taking hold'); assert.equal(bot.actor.locks, 1)
  assert.equal(p.braces, 1); assert.equal(p.parries ?? 0, 0)
  assert.ok(Math.abs(run.clinch.speed) < 5, 'braced, they give its step nothing')
  assert.ok(shoveGathered(p.shove), 'and the charge survives into the hold')
  tick(run, 12, { shove: true })
  for (let frame = 0; frame < 30 && !p.shoves; frame++) tick(run)
  assert.equal(p.shoves, 1); assert.equal(run.clinch, undefined)
  assert.ok(bot.actor.vx > 450, `the kept charge throws it harder than a tap: ${bot.actor.vx.toFixed(0)}`)
})

test('a stroke thrown straight out of the last one’s recovery neither parries nor braces: Rbot’s hands land as the full shove', () => {
  const meet = rested => {
    const run = scene({ quiet: false }), bot = run.robots[0], p = run.player
    tick(run); assert.ok(bot.actor.shove)
    tick(run, frames(BOT_SHOVE_WINDUP) - 8)
    // A stroke begun late in Rbot's windup: from rest it parries; straight out of another stroke it does not.
    tick(run, 1, { shove: true }); p.shove.rested = rested
    for (let frame = 0; frame < 20 && !p.parries && !bot.actor.shoves && !run.clinch; frame++) tick(run)
    return { run, p, bot }
  }
  const rested = meet(1)
  assert.equal(rested.p.parries, 1)
  const mashed = meet(0)
  assert.equal(mashed.p.parries ?? 0, 0); assert.equal(mashed.p.braces ?? 0, 0)
  assert.equal(mashed.run.clinch, undefined, 'caught mid-stroke, the player is not held')
  assert.equal(mashed.bot.actor.shoves, 1)
  assert.ok(mashed.p.vx < -800, 'they are thrown clear as before')
})

test('Rbot does not parry or brace: the player’s hands take hold through its answering stroke', () => {
  const run = scene({ quiet: false }), bot = run.robots[0]
  tick(run, 1, { shove: true })
  assert.ok(bot.actor.shove)
  for (let frame = 0; frame < 30 && !run.clinch; frame++) tick(run)
  assert.ok(run.clinch); assert.equal(run.player.locks, 1)
  assert.equal(bot.actor.parries ?? 0, 0); assert.equal(bot.actor.braces ?? 0, 0)
  assert.equal(bot.actor.shove, undefined, 'its stroke is stopped')
})

/** Where the drawn trunk's middle is at world height `y`. */
function drawnTrunk(actor, y) {
  const pose = presentedAthletePose(actor), spine = [pose.hip, pose.waist, pose.shoulder, pose.head].map(point => repulsorBotPoint(actor, point))
  for (let i = 0; i + 1 < spine.length; i++) {
    const [ax, ay] = spine[i], [bx, by] = spine[i + 1]
    if ((y - ay) * (y - by) <= 0) return ax + (bx - ax) * (y - ay) / (by - ay || 1)
  }
  return spine[1][0]
}
/** How far the attacker's drawn palms stop from the face of the target's drawn trunk, on the frame the stroke lands. */
function palmGap(run, attacker, target, press) {
  let gap
  for (let frame = 0; frame < 400 && gap === undefined; frame++) {
    tick(run, 1, press(frame))
    const shove = attacker.shove
    if (!shove?.contact || shove.struck || shove.time < shove.windup - STEP * 1.5) continue
    const pose = presentedAthletePose(attacker), side = Math.sign(target.x - attacker.x)
    gap = Math.max(...[pose.frontArm, pose.backArm].map(arm => {
      const [x, y] = repulsorBotPoint(attacker, arm.hand ?? arm.end)
      return (drawnTrunk(target, y) - x) * side
    }))
  }
  return gap
}

test('the palms land on the drawn body, not on its collision hull out in front of it', () => {
  // The player's on Rbot: its hull's face stands 16 units ahead of its middle.
  const shoving = scene({ quiet: false }), bot = shoving.robots[0].actor
  const onBot = palmGap(shoving, shoving.player, bot, frame => ({ shove: frame === 0 }))
  assert.ok(onBot !== undefined && onBot > 0 && onBot < 8, `the player's palms stop ${onBot?.toFixed(1)} from the middle of Rbot's trunk`)
  // Rbot's on the player: 12 units from the player's middle to their hull's face.
  const shoved = scene({ quiet: false })
  const onPlayer = palmGap(shoved, shoved.robots[0].actor, shoved.player, () => ({}))
  assert.ok(onPlayer !== undefined && onPlayer > 0 && onPlayer < 8, `Rbot's palms stop ${onPlayer?.toFixed(1)} from the middle of the player's trunk`)
})

test('a body out of the palms’ reach is not shoved, though the old reach to its hull would have touched', () => {
  const run = scene({ change: file => { file.entrance.x = 400 } })
  tick(run, 1, { shove: true }); tick(run, 60)
  assert.equal(run.player.shoves, 0, 'at 50 units between middles the hands cannot reach the trunk')
  const near = scene({ change: file => { file.entrance.x = 414 } })
  tick(near, 1, { shove: true }); tick(near, 60)
  assert.equal(near.player.shoves, 1)
})

// The flying kick: the shove control in the air.
/**
 * Run (or walk) at what is ahead, jump `jumpAt` short of it for `held` frames, and press the control in the air
 * `pressAt` short. Rbot is kept from striking first. Returns what the stroke was at the press and the frame it landed.
 */
function jumpKick({ robot = true, crate = false, runUp = 460, jumpAt = 105, pressAt = 95, held = 2, frames: limit = 90 } = {}) {
  const file = blankTrial(); file.goal.x = 1750; file.entrance.x = 760 - runUp
  if (robot) file.robots = [{ kind: 'repulsor', x: 760, y: 920, left: 26, right: 1774 }]
  if (crate) file.props = [{ kind: 'box', x: 760, y: 880, size: 80 }]
  const run = createRun(file), p = run.player, bot = run.robots[0]
  if (bot) bot.facing = -1
  const mark = () => bot?.actor.x ?? run.props[0]?.x ?? 760
  let jumped = -1, pressed = -1, kind, struck
  for (let frame = 0; frame < 900 && (pressed < 0 || frame - pressed < limit); frame++) {
    const gap = mark() - p.x
    if (jumped < 0 && gap < jumpAt) jumped = frame
    if (jumped >= 0 && pressed < 0 && !p.grounded && gap < pressAt) pressed = frame
    if (bot && !p.kicks) bot.actor.stagger = .5
    const before = { vy: p.vy, hits: p.shoves ?? 0 }
    tick(run, 1, { move: 1, jump: jumped >= 0 && frame - jumped < held, shove: pressed >= 0 && frame - pressed < 3 })
    if (pressed === frame) kind = p.shove?.kind
    if (pressed >= 0 && !struck && (p.shoves ?? 0) > before.hits) struck = { frame: frame - pressed, vy: p.vy - before.vy, vx: p.vx, height: 920 - p.y, target: bot?.actor.vx ?? run.props[0]?.vx }
  }
  return { run, p, bot, kind, struck, pressed }
}

test('the shove control in the air is a flying kick: off a run it takes Rbot off its feet, and the kicker comes back off it', () => {
  const { run, p, bot, kind, struck } = jumpKick()
  assert.equal(kind, 'kick'); assert.equal(p.kicks, 1); assert.ok(struck, 'the foot lands')
  assert.ok(struck.target > 750, `Rbot leaves at ${struck.target.toFixed(0)}: more than any tap shove, and off its feet`)
  assert.ok(Math.abs(struck.vx + KICK_RECOIL) < 12, `the kicker comes back at ${struck.vx.toFixed(0)}`)
  assert.ok(struck.vy > -1, `and gains no height from it: ${struck.vy.toFixed(1)}`)
  assert.equal(run.clinch, undefined, 'a kick takes no hold'); assert.equal(p.locks ?? 0, 0)
  assert.ok(bot.actor.x > 900, `Rbot is knocked clear: ${bot.actor.x.toFixed(0)}`)
  assert.ok(p.grounded && !p.shove, 'the kicker has landed and the leg is back under them')
})

test('a kick lands where the foot is drawn, and from a standing jump it knocks Rbot back without flooring it', () => {
  // Stepped: watch the frame the kick lands.
  const file = blankTrial(); file.goal.x = 1750; file.entrance.x = 690
  file.robots = [{ kind: 'repulsor', x: 760, y: 920, left: 26, right: 1774 }]
  const run = createRun(file), p = run.player, bot = run.robots[0]; p.facing = 1; bot.facing = -1
  let landed
  for (let frame = 0; frame < 120 && !p.kicks; frame++) {
    bot.actor.stagger = .5
    tick(run, 1, { move: frame > 4 ? 1 : 0, jump: frame > 4 && frame < 8, shove: frame > 12 && frame < 16 })
    if (p.kicks) landed = { foot: repulsorBotPoint(p, presentedAthletePose(p).frontLeg.end), at: p.shove.contact[0], speed: bot.actor.vx, down: bot.actor.stagger }
  }
  assert.ok(landed, 'the kick lands')
  assert.ok(Math.hypot(landed.foot[0] - landed.at.x, landed.foot[1] - landed.at.y) < 6, `the foot is ${Math.hypot(landed.foot[0] - landed.at.x, landed.foot[1] - landed.at.y).toFixed(1)} from where it struck`)
  assert.ok(landed.speed > KICK_SPEED && landed.speed < 760, `knocked back at ${landed.speed.toFixed(0)}`)
  assert.ok(landed.down < KICK_STAGGER[1] - .2, 'and not down long')
})

test('a jump over Rbot’s head kicks nothing, and landing ends the kick', () => {
  const { p, kind, struck } = jumpKick({ jumpAt: 170, pressAt: 120, held: 14, frames: 140 })
  assert.equal(kind, 'kick'); assert.equal(struck, undefined); assert.equal(p.kicks ?? 0, 0)
  assert.ok(p.grounded && !p.shove)
})

test('a kick moves a crate more than a tap shove does, and a wall gives the kicker nothing to come off', () => {
  const kicked = jumpKick({ robot: false, crate: true, jumpAt: 150, pressAt: 120, held: 3 })
  assert.equal(kicked.p.kicks, 1); assert.ok(kicked.struck.vy > -1, 'no height from a crate either')
  const shoved = createRun((file => { file.goal.x = 1750; file.entrance.x = 700; file.props = [{ kind: 'box', x: 760, y: 880, size: 80 }]; return file })(blankTrial()))
  shoved.player.facing = 1; tick(shoved, 10); tick(shoved, 2, { shove: true })
  let pushed = 0
  for (let frame = 0; frame < 60; frame++) { tick(shoved); pushed = Math.max(pushed, shoved.props[0].vx) }
  assert.ok(kicked.struck.target > pushed * 1.5, `kicked to ${kicked.struck.target.toFixed(0)}, shoved to ${pushed.toFixed(0)}`)

  const wall = createRun((file => { file.goal.x = 1750; file.entrance.x = 715; file.platforms = [...file.platforms, { x: 760, y: 700, w: 60, h: 220 }]; return file })(blankTrial()))
  const w = wall.player; w.facing = 1
  let before
  for (let frame = 0; frame < 120 && !w.shoves; frame++) {
    before = w.vx
    tick(wall, 1, { move: 1, jump: frame > 2 && frame < 8, shove: frame > 14 && frame < 18 })
  }
  assert.equal(w.shoves, 1, 'the foot meets the wall'); assert.equal(w.kicks ?? 0, 0); assert.ok(w.vx > -5, `no rebound off it: ${before.toFixed(0)} to ${w.vx.toFixed(0)}`)
})

test('the kick goes out at hip height and is aimed at what there is to hit: a low crate is kicked low, and the fists stay in', () => {
  const air = createRun((file => { file.goal.x = 1750; file.entrance.x = 300; return file })(blankTrial())), a = air.player
  let out
  for (let frame = 0; frame < 60; frame++) {
    tick(air, 1, { jump: frame < 6, shove: frame > 8 && frame < 12 })
    if (a.shove?.kind === 'kick' && a.shove.time > a.shove.windup + .05 && !out) out = presentedAthletePose(a)
  }
  assert.ok(out, 'the leg is out')
  const foot = out.frontLeg.end, knee = out.frontLeg.joint
  assert.ok(foot[0] - out.hip[0] > 24 && Math.abs(foot[1] - out.hip[1]) < 10, `straight out from the hip: ${(foot[0] - out.hip[0]).toFixed(1)} ahead, ${(out.hip[1] - foot[1]).toFixed(1)} above it`)
  const bend = Math.hypot(foot[0] - out.frontLeg.root[0], foot[1] - out.frontLeg.root[1])
  assert.ok(bend > 28, `the leg is straight: ${bend.toFixed(1)} of 29.5`); assert.ok(knee[0] > out.hip[0])
  assert.ok(out.backLeg.end[1] < -8 && out.backLeg.end[0] < out.hip[0], 'the other foot is tucked up under the body')
  for (const arm of [out.frontArm, out.backArm]) {
    const fist = arm.hand ?? arm.end
    assert.ok(Math.hypot(fist[0] - out.shoulder[0], fist[1] - out.shoulder[1]) < 15.5, `a fist stays in by the body: ${Math.hypot(fist[0] - out.shoulder[0], fist[1] - out.shoulder[1]).toFixed(1)} from the shoulder`)
  }
  assert.ok(out.head[1] < out.shoulder[1] - 6, 'the head is up')

  // A 40-unit crate is below the hip of a body in the air: the leg goes down to it.
  const low = createRun((file => { file.goal.x = 1750; file.entrance.x = 722; file.props = [{ kind: 'box', x: 780, y: 900, size: 40 }]; return file })(blankTrial())), l = low.player
  l.facing = 1
  let landed
  for (let frame = 0; frame < 90 && !l.kicks; frame++) {
    tick(low, 1, { move: frame > 1 ? 1 : 0, jump: frame > 1 && frame < 4, shove: frame > 5 && frame < 9 })
    if (l.kicks) landed = { at: l.shove.contact[0], y: l.y }
  }
  assert.ok(landed, 'the low crate is kicked'); assert.ok(landed.at.y > 880 && landed.at.y > landed.y - 24, `below hip height: ${(landed.y - landed.at.y).toFixed(0)} above the kicker’s feet`)
})
