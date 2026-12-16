import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { bodyIntersects } from '../src/games/jumping/geometry.ts'
import { BOT_CLINCH_HOLD, BOT_DRIVE, SLAM_SPEED, SLAM_STAGGER, STRUGGLE_SPEED, THROW_ENTRY, THROW_OVER, THROW_STAGGER, SLAM_RUN, heldRobot } from '../src/games/jumping/clinch.ts'
import { CLINCH_FEET, CLINCH_STEP, STEP_REACH, restingFeet, stepFeet } from '../src/games/jumping/clinchStance.ts'
import { FOOT_CONTACT, footPoint } from '../src/games/jumping/footwork.ts'
import { PARRY_STAGGER } from '../src/games/jumping/shove.ts'
import { presentedAthletePose } from '../src/games/jumping/athlete.ts'
import { repulsorBotPoint } from '../src/games/jumping/repulsorBotRig.ts'

// The clinch and the struggle in it (docs/jumping-melee.md).
const tick = (run, frames = 1, input = {}) => { for (let i = 0; i < frames; i++) stepRun(run, { ...NEUTRAL_INPUT, ...input }) }
const frames = seconds => Math.round(seconds / STEP)
/** The player at 418 facing Rbot at 450. */
function scene(change = () => {}) {
  const file = blankTrial(); file.goal.x = 1700; file.entrance.x = 418
  file.robots = [{ kind: 'repulsor', x: 450, y: 920, left: 26, right: 1774 }]
  change(file)
  const run = createRun(file); run.player.facing = 1; run.robots[0].facing = -1
  return run
}
/** Stand still until Rbot's hands land and hold. */
function held(run, input = {}) {
  for (let frame = 0; frame < 60 && !run.clinch; frame++) tick(run, 1, input)
  assert.ok(run.clinch, 'Rbot takes hold of a player at rest in its reach')
  return run
}

test('locked up, the two close to arm’s length, face each other and move as one', () => {
  const run = held(scene()), p = run.player, bot = run.robots[0]
  tick(run, 30)
  for (let frame = 0; frame < 40; frame++) {
    tick(run)
    assert.ok(Math.abs(bot.actor.x - p.x - 28.8) < 1, `the pair keeps its distance: ${(bot.actor.x - p.x).toFixed(1)}`)
    assert.ok(Math.abs(bot.actor.vx - p.vx) < 12, 'and one pace')
    assert.equal(p.facing, 1); assert.equal(bot.actor.facing, -1)
    assert.ok(p.grounded && bot.actor.grounded)
  }
})

test('the struggle is the difference of what each side drives: Rbot walks a player back, slower the harder they push', () => {
  const pace = move => {
    const run = held(scene()), x = run.player.x
    tick(run, frames(.5), { move })
    assert.ok(run.clinch, 'the hold lasts the half second')
    return (run.player.x - x) / .5
  }
  const yielding = pace(-1), idle = pace(0), pushing = pace(1)
  assert.ok(yielding < idle && idle < pushing && pushing < 0, `paces ${yielding.toFixed(0)}, ${idle.toFixed(0)}, ${pushing.toFixed(0)}`)
  assert.ok(Math.abs(pushing) < STRUGGLE_SPEED * (BOT_DRIVE - 1) + 15, 'head on, the player loses ground slowly')
  assert.ok(Math.abs(idle) > Math.abs(pushing) * 2, 'and much faster without pushing back')
})

test('Rbot holds, then gathers its throw where the player can see it, and throws', () => {
  const run = held(scene()), p = run.player, bot = run.robots[0]
  tick(run, frames(BOT_CLINCH_HOLD) - 6)
  assert.equal(bot.actor.shove, undefined, 'it holds first')
  tick(run, 10)
  assert.ok(bot.actor.shove && !bot.actor.shove.struck, 'then gathers')
  let tell = 0
  for (; tell < 80 && !bot.actor.shoves; tell++) tick(run)
  assert.ok(tell * STEP > .3, `the gather lasts ${(tell * STEP).toFixed(2)} s`)
  assert.equal(run.clinch, undefined); assert.ok(p.vx < -800)
})

test('a tap from rest late in Rbot’s gather turns its throw: the hold breaks and Rbot is left off balance', () => {
  const run = held(scene()), p = run.player, bot = run.robots[0], x = p.x
  for (let frame = 0; frame < 200 && !bot.actor.shove; frame++) tick(run)
  tick(run, frames(.4 - .12)); tick(run, 1, { shove: true })
  for (let frame = 0; frame < 30 && !p.parries; frame++) tick(run)
  assert.equal(p.parries, 1); assert.equal(bot.actor.shoves, 0)
  assert.equal(run.clinch, undefined)
  assert.ok(bot.actor.stagger > PARRY_STAGGER - .05)
  assert.ok(p.x > x - 120 && Math.abs(p.vx) < 120, 'the player is not thrown')
})

test('a throw the player starts gathering in the hold is answered at once: Rbot does not wait out its hold', () => {
  const run = held(scene()), bot = run.robots[0]
  tick(run, 6)
  assert.equal(bot.actor.shove, undefined)
  tick(run, 3, { shove: true })
  assert.ok(bot.actor.shove, 'Rbot begins its own throw')
  // Held too long, the charge is met by that throw.
  for (let frame = 0; frame < 80 && !bot.actor.shoves; frame++) tick(run, 1, { shove: true })
  assert.equal(bot.actor.shoves, 1); assert.equal(run.player.braces, 1, 'still gathered, the player takes it braced')
})

test('a body walked back into a wall at pace is slammed into it; pushing back takes the pace off', () => {
  const walled = file => { file.platforms = [{ x: 340, y: 700, w: 20, h: 220 }] }
  const idle = held(scene(walled)), p = idle.player, bot = idle.robots[0]
  let peak = 0
  for (let frame = 0; frame < 200 && !bot.actor.slams; frame++) { tick(idle); peak = Math.max(peak, Math.abs(idle.clinch?.speed ?? 0)) }
  assert.equal(bot.actor.slams, 1); assert.ok(peak >= SLAM_SPEED)
  assert.equal(idle.clinch, undefined)
  assert.ok(Math.abs(p.stagger - SLAM_STAGGER.player) < .05)
  assert.equal(bodyIntersects(p.x, p.y, { x: 340, y: 700, w: 20, h: 220 }), false, 'the wall stops the body')

  const pushing = held(scene(walled))
  for (let frame = 0; frame < 200 && pushing.clinch; frame++) tick(pushing, 1, { move: 1 })
  assert.equal(pushing.robots[0].actor.slams ?? 0, 0, 'walked back slowly, the player is pinned, not slammed')
})

test('running in at an Rbot that already has its back to a wall is a grapple there, not a slam: the hold goes on from there', () => {
  // Rbot stands against the room's right wall; the player runs in from 280 away.
  const file = blankTrial(); file.goal.x = 300; file.entrance.x = 1500
  file.robots = [{ kind: 'repulsor', x: 1783, y: 920, left: 26, right: 1774 }]
  const run = createRun(file), p = run.player, bot = run.robots[0].actor; p.facing = 1; run.robots[0].facing = -1
  for (let frame = 0; frame < 200 && !run.clinch; frame++) tick(run, 1, { move: 1 })
  assert.ok(run.clinch, 'the run in takes hold'); assert.ok(run.clinch.speed >= SLAM_SPEED, 'at a tackle’s pace')
  const at = bot.x
  for (let frame = 0; frame < 60; frame++) {
    tick(run, 1, { move: 1 })
    assert.ok(run.clinch, `the hold is still on, frame ${frame}`)
    assert.ok(!(bot.stagger > 0), 'Rbot was not struck')
    assert.ok(bot.x - at < SLAM_RUN, 'there was no room to drive it')
    assert.ok(run.clinch.speed < SLAM_SPEED, 'the run is spent on the wall')
  }
  assert.equal(p.slams ?? 0, 0); assert.equal(p.locks, 1); assert.equal(p.shoves ?? 0, 0)
})

test('a running tackle carries Rbot back into a wall and slams it there: it goes down', () => {
  const run = scene(file => { file.entrance.x = 250; file.platforms = [{ x: 500, y: 700, w: 20, h: 220 }] }), p = run.player, bot = run.robots[0]
  let pressed = false
  for (let frame = 0; frame < 240 && !p.slams; frame++) {
    const press = !pressed && bot.x - p.x < 120
    if (press) pressed = true
    tick(run, 1, { move: p.locks || run.clinch ? 0 : 1, shove: press })
  }
  assert.equal(p.locks, 1); assert.equal(p.slams, 1)
  assert.ok(Math.abs(bot.actor.stagger - SLAM_STAGGER.robot) < .05)
  assert.equal(bodyIntersects(bot.actor.x, bot.actor.y, { x: 500, y: 700, w: 20, h: 220 }), false)
  assert.equal(run.clinch, undefined)
})

test('a jump breaks the hold, and so does a power cut', () => {
  const jumping = held(scene())
  tick(jumping, 10); tick(jumping, 4, { jump: true }); tick(jumping, 2)
  assert.equal(jumping.clinch, undefined); assert.equal(jumping.player.grounded, false)

  const cut = held(scene())
  tick(cut, 10); cut.empRemaining = 5; tick(cut, 2)
  assert.equal(cut.clinch, undefined)
  tick(cut, 30)
  assert.equal(cut.player.clinch, undefined, 'the stance lets go of the pose')
})

test('a tool on the arm takes no melee move away: armed, the player is held, shoves out of it, takes hold and throws', () => {
  const armed = () => {
    const run = scene(file => { file.props = [{ kind: 'box', gadget: 'tractor', x: 400, y: 920, size: 40 }] })
    run.gadgets.disabled.set(run.robots[0], .4)
    tick(run, 1, { interact: true }); tick(run)
    assert.ok(run.gadgets.held && run.player.heldTool, 'the tool is picked up')
    return run
  }
  // Rbot walks in and takes hold of an armed player, as it does an unarmed one.
  const grabbed = armed(), bot = grabbed.robots[0].actor
  for (let frame = 0; frame < 240 && !grabbed.clinch; frame++) tick(grabbed)
  assert.ok(grabbed.clinch, 'Rbot takes hold'); assert.equal(bot.locks, 1)
  // In the hold the sleeve is neither aimed nor fired: the arm is at the hold.
  tick(grabbed, 6, { move: 1 })
  assert.equal(grabbed.player.heldTool.aiming, false)
  tick(grabbed, 1, { use: true }); tick(grabbed)
  assert.equal(grabbed.gadgets.shots, 0, 'nothing is fired from a hold')
  // A stroke breaks the hold, tool and all.
  tick(grabbed, 1, { shove: true })
  for (let frame = 0; frame < 60 && grabbed.clinch; frame++) tick(grabbed)
  assert.ok(!grabbed.clinch && grabbed.player.shoves === 1, 'the armed player shoves out of it')
  assert.ok(grabbed.gadgets.held, 'still armed')

  // Armed, the player walks in, takes hold and throws it over their shoulder.
  const thrower = armed(), p = thrower.player, b = thrower.robots[0].actor
  // (Rbot is getting up off its knees for the first of this.)
  for (let frame = 0; frame < 300 && !thrower.clinch; frame++) tick(thrower, 1, { move: 1 })
  assert.ok(thrower.clinch, 'the armed player takes hold'); assert.equal(p.locks, 1)
  tick(thrower, 20, { move: -1 }); tick(thrower, 2, { move: -1, shove: true })
  for (let frame = 0; frame < 240 && !b.tossed?.landed; frame++) tick(thrower)
  assert.ok(b.tossed?.landed, 'Rbot goes over and lands on its back'); assert.equal(p.throws, 1)
  assert.ok(thrower.gadgets.held, 'still armed')
  // The arm free again, the tool fires.
  for (let frame = 0; frame < 60 && p.throwing; frame++) tick(thrower)
  tick(thrower, 1, { use: true })
  assert.equal(thrower.gadgets.shots, 1)
})

test('in the hold each body’s drawn hands are on the other, and a planted foot stays where it was set down', () => {
  const run = held(scene()), p = run.player, bot = run.robots[0].actor
  tick(run, 30)
  const world = (actor, point) => repulsorBotPoint(actor, point)
  const hands = actor => { const pose = presentedAthletePose(actor); return [pose.frontArm, pose.backArm].map(arm => world(actor, arm.hand ?? arm.end)) }
  const playerPose = presentedAthletePose(p), botPose = presentedAthletePose(bot)
  // Rbot, the larger, takes the player by the shoulders; the player gets under, hands on its ribs.
  const shoulder = world(p, playerPose.shoulder)
  for (const hand of hands(bot)) assert.ok(Math.hypot(hand[0] - shoulder[0], hand[1] - shoulder[1]) < 7, `Rbot's hand is ${Math.hypot(hand[0] - shoulder[0], hand[1] - shoulder[1]).toFixed(1)} from the player's shoulder`)
  const waist = world(bot, botPose.waist), top = world(bot, botPose.shoulder)
  for (const hand of hands(p)) {
    assert.ok(hand[1] < waist[1] + 2 && hand[1] > top[1] - 2, 'the player’s hand is at the height of Rbot’s ribs')
    const along = (hand[1] - waist[1]) / (top[1] - waist[1]), trunk = waist[0] + (top[0] - waist[0]) * along
    assert.ok(Math.abs(hand[0] - trunk) < 8, `and ${Math.abs(hand[0] - trunk).toFixed(1)} from its trunk`)
  }
  // Walked back, a foot on the floor does not slide with the body.
  let planted = 0, slid = 0
  let before = [playerPose.frontLeg, playerPose.backLeg].map(leg => world(p, leg.end))
  for (let frame = 0; frame < 40; frame++) {
    tick(run)
    const pose = presentedAthletePose(p), now = [pose.frontLeg, pose.backLeg].map(leg => world(p, leg.end))
    for (const i of [0, 1]) if (now[i][1] > p.y - 3.2 && before[i][1] > p.y - 3.2) { planted++; if (Math.abs(now[i][0] - before[i][0]) > .35) slid++ }
    before = now
  }
  assert.ok(Math.abs(p.vx) > 60, 'the pair is moving')
  assert.ok(planted > 30 && slid <= 2, `${slid} of ${planted} planted foot frames slid`)
})

test('in a hold the feet take placed steps: a few long ones, one foot at a time, and a foot on the floor stays where it is', () => {
  // Rbot walks a player who does nothing back for the whole hold: about a second, at up to 98 units/s.
  const run = scene(file => { file.entrance.x = 900; file.robots[0].x = 940 }), p = run.player, b = run.robots[0].actor
  for (let frame = 0; frame < 300 && !run.clinch; frame++) tick(run, 1, { move: .4 })
  const bodies = [p, b], sizes = [1, 1.35], steps = [[], []], both = [0, 0], slid = [0, 0], from = [[0, 0], [0, 0]]
  const world = pose => bodies.map((body, k) => { const drawn = presentedAthletePose(body)
    return body.clinch.feet.feet.map((foot, i) => ({ x: repulsorBotPoint(body, [drawn.frontLeg, drawn.backLeg][i].end)[0], step: !!foot.step })) })
  let last, held = 0
  while (run.clinch && !run.clinch.turn && held < 300) {
    tick(run); if (!run.clinch || p.clinch?.released !== undefined) break
    held++
    const now = world()
    for (const k of [0, 1]) {
      if (now[k][0].step && now[k][1].step) both[k]++
      for (const i of [0, 1]) if (last) {
        if (now[k][i].step && !last[k][i].step) from[k][i] = last[k][i].x
        if (!now[k][i].step && last[k][i].step) steps[k].push(Math.abs(now[k][i].x - from[k][i]) / sizes[k])
        // Once the body is in its stance, a foot that is down is drawn where it was a frame ago.
        if (!now[k][i].step && !last[k][i].step && run.clinch.time > .2) slid[k] = Math.max(slid[k], Math.abs(now[k][i].x - last[k][i].x))
      }
    }
    last = now
  }
  assert.ok(held > 100, `the hold lasted ${held} frames`)
  const mean = lengths => lengths.reduce((sum, length) => sum + length, 0) / lengths.length
  // The shuffle this replaces took the player about twelve steps of 10 units in the same hold.
  assert.ok(steps[0].length >= 3 && steps[0].length <= 6, `the player took ${steps[0].length} steps`)
  assert.ok(steps[1].length >= 2 && steps[1].length <= 4, `Rbot took ${steps[1].length}`)
  assert.ok(mean(steps[0]) > 20 && mean(steps[1]) > 20, `of ${mean(steps[0]).toFixed(0)} and ${mean(steps[1]).toFixed(0)} units of their own`)
  assert.ok(both[0] <= 8 && both[1] === 0, `both feet were off the floor for ${both[0]} and ${both[1]} frames`)
  assert.ok(slid[0] < .05 && slid[1] < .05, `a foot on the floor moved at most ${slid[0].toFixed(3)} and ${slid[1].toFixed(3)} in a frame`)
})

test('feet in a hold: a step takes its time however slow the pair, a body left standing sets its feet once and is still', () => {
  // Creeping at 20 units a second, a body takes a quick step now and then, not one long slow one.
  let stance = restingFeet(), stepping = 0, started = 0
  for (let frame = 0; frame < 480; frame++) {
    const before = stance.feet.filter(foot => foot.step).length
    stance = stepFeet(stance, 20 * STEP, STEP)
    const now = stance.feet.filter(foot => foot.step).length
    if (now > before) started++
    if (now) stepping++
    assert.ok(now <= 1, 'one foot at a time')
    for (const foot of stance.feet) assert.ok(Math.abs(foot.x + 3.5) < STEP_REACH + 6, `a foot is ${foot.x.toFixed(1)} from the body's middle: in reach`)
  }
  assert.ok(started >= 4 && started <= 9, `${started} steps in four seconds`)
  assert.ok(Math.abs(stepping / started * STEP - CLINCH_STEP) < .02, `each took ${(stepping / started * STEP).toFixed(2)} s`)
  // Standing where the walk left them, the feet are brought back to their places, and then nothing moves.
  let moved = 0
  for (let frame = 0; frame < 240; frame++) { stance = stepFeet(stance, 0, STEP); if (frame > 150 && stance.feet.some(foot => foot.step)) moved++ }
  assert.equal(moved, 0, 'the feet are still')
  for (const i of [0, 1]) assert.ok(Math.abs(stance.feet[i].x - CLINCH_FEET[i]) < 4.1, `foot ${i} is at ${stance.feet[i].x.toFixed(1)}`)
})

test('the two bodies’ arms are drawn a layer at a time in a hold, and only there', () => {
  const run = scene(), p = run.player
  assert.equal(heldRobot(run), undefined, 'not before the hold')
  held(run); tick(run, 20)
  assert.equal(heldRobot(run), run.robots[0], 'in the hold')
  // The throw has its own order: Rbot goes over the player's back.
  tick(run, 2, { move: -1 }); tick(run, 3, { move: -1, shove: true })
  assert.ok(run.clinch?.turn, 'the throw is under way'); assert.equal(heldRobot(run), undefined)
  // After a jump out, while the hands come away, and not after.
  const out = held(scene()); tick(out, 20); tick(out, 2, { jump: true })
  assert.ok(!out.clinch && out.player.clinch?.released !== undefined, 'the jump broke the hold')
  assert.equal(heldRobot(out), out.robots[0]); tick(out, 40, {}); assert.equal(heldRobot(out), undefined)
  assert.ok(p)
})

test('walking into a standing Rbot takes hold of it rather than pushing on it, and a run in is a tackle', () => {
  const walk = scene(file => { file.entrance.x = 392 }), p = walk.player
  for (let frame = 0; frame < 120 && !walk.clinch; frame++) tick(walk, 1, { move: 1 })
  assert.ok(walk.clinch, 'the hands that reach it hold it'); assert.equal(p.locks, 1)
  assert.equal(p.shoves, 0); assert.equal(p.pushing, null, 'no pushing stance against it')
  const strolled = walk.clinch.speed

  const run = scene(file => { file.entrance.x = 250 })
  for (let frame = 0; frame < 200 && !run.clinch; frame++) tick(run, 1, { move: 1 })
  assert.ok(run.clinch)
  assert.ok(run.clinch.speed > 140 && run.clinch.speed > strolled + 20, `the runner's speed comes into the hold: ${run.clinch.speed.toFixed(0)} against ${strolled.toFixed(0)}`)
  const x = run.robots[0].x
  tick(run, 40, { move: 1 })
  assert.ok(run.robots[0].x - x > 25, 'and carries Rbot back')
})

test('walking in as Rbot begins a stroke is still a hold: its stroke goes into the hold and does not land a moment later as a throw', () => {
  // From these starts the player reaches Rbot at every point of its reaction; from the nearest, as its stroke begins.
  let caught = 0
  for (const start of [34, 50, 100, 240]) for (const move of [1, .5]) {
    const run = scene(file => { file.entrance.x = 900 - start; file.robots[0].x = 900 }), p = run.player, b = run.robots[0].actor
    let locked = -1, thrown = -1
    for (let frame = 0; frame < 420 && thrown < 0; frame++) {
      const stroke = !!b.shove && !b.shove.struck, before = !!run.clinch
      tick(run, 1, { move })
      if (!before && run.clinch && locked < 0) { locked = frame; if (stroke) { caught++; assert.equal(b.shove, undefined, 'the stroke it had begun is gone into the hold') } }
      if (p.stagger > 0) thrown = frame
    }
    assert.ok(locked >= 0, `from ${start}: the hold begins`)
    assert.ok(thrown < 0 || (thrown - locked) * STEP > BOT_CLINCH_HOLD, `from ${start} at ${move}: thrown ${((thrown - locked) * STEP).toFixed(2)} s into the hold, not at once`)
  }
  assert.ok(caught > 0, 'at least one of these walks in on a stroke under way')
})

test('walking into an Rbot that cannot be held is still a push: without power it kneels', () => {
  const run = scene(file => { file.entrance.x = 380 })
  run.gadgets.disabled.set(run.robots[0], 10)
  tick(run, 150, { move: 1 })
  assert.equal(run.clinch, undefined); assert.equal(run.player.locks ?? 0, 0)
})

test('Rbot walking into a player takes hold of them too, from where its pushing stance would have held it off', () => {
  const run = scene(file => { file.entrance.x = 300; file.robots[0].x = 520 }), bot = run.robots[0]
  let gap
  for (let frame = 0; frame < 900 && !bot.actor.locks; frame++) { tick(run); if (run.clinch && gap === undefined) gap = Math.abs(bot.actor.x - run.player.x) }
  assert.equal(bot.actor.locks, 1, 'it comes to them and its hands go on')
  assert.ok(gap > 38 && gap < 50, `from ${gap?.toFixed(1)} between middles, outside its measured reach`)
  tick(run, 40)
  const closed = Math.abs(bot.actor.x - run.player.x)
  assert.ok(run.clinch && Math.abs(closed - 28.8) < 3, `and the two close up: ${closed.toFixed(1)}`)
})

/** Pull away and press: the shoulder throw. */
const turn = run => tick(run, 2, { move: -run.clinch.side, shove: true })
/** Tick until the throw lets go; Rbot's speed along the floor as it leaves, in the direction thrown. */
function thrown(run, input = {}) {
  const bot = run.robots[0].actor, way = -run.clinch.turn.from
  for (let frame = 0; frame < 80 && !run.player.throws; frame++) tick(run, 1, input)
  assert.equal(run.player.throws, 1, 'the throw lets go')
  return bot.vx * way
}
/** Every drawn joint of a body, in the world. */
const joints = actor => {
  const pose = presentedAthletePose(actor), limbs = [pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg]
  return Object.fromEntries(Object.entries({ hip: pose.hip, shoulder: pose.shoulder, head: pose.head, hand: pose.frontArm.hand ?? pose.frontArm.end,
    foot: pose.frontLeg.end, lowest: [pose.hip, pose.shoulder, pose.head, ...limbs.flatMap(limb => [limb.joint, limb.end])].sort((a, b) => b[1] - a[1])[0] })
    .map(([name, point]) => [name, repulsorBotPoint(actor, point)]))
}

test('the shoulder throw: pulling away with a press, the player turns in, brings Rbot over their back and puts it on its own', () => {
  const run = held(scene(file => { file.entrance.x = 600; file.robots[0].x = 632 })), p = run.player, bot = run.robots[0]
  tick(run, 30)
  assert.ok(run.clinch.speed < -80, 'Rbot is walking them back')
  turn(run)
  assert.ok(run.clinch.turn && bot.actor.tossed && p.throwing, 'the throw is under way'); assert.equal(p.turns, 1); assert.equal(p.shove, undefined, 'it is no stroke')
  const px = p.x
  let turned = 0, top = Infinity, reach = 0, carried = 0
  for (let frame = 0; frame < frames(THROW_ENTRY + THROW_OVER) - 4; frame++) {
    tick(run)
    assert.ok(run.clinch && p.grounded && bot.actor.grounded, 'held, and both hulls on the floor, all the way over')
    assert.ok(bot.actor.tossed.trunk >= turned, 'it only turns forward'); turned = bot.actor.tossed.trunk
    if (run.clinch.turn.time > THROW_ENTRY) {
      assert.equal(p.facing, -1, 'their back is to it'); assert.equal(bot.actor.facing, -1, 'and it faces the way it is thrown')
      const body = joints(bot.actor), hands = joints(p)
      top = Math.min(top, body.hip[1]); carried++
      reach = Math.max(reach, Math.hypot(hands.hand[0] - p.throwing.palms[0].x, hands.hand[1] - p.throwing.palms[0].y))
    }
  }
  assert.ok(carried > 20 && 920 - top > 38, `its middle goes over the player’s back, ${(920 - top).toFixed(0)} up`)
  assert.ok(reach < 4, `the player’s hand stays on its arm: never more than ${reach.toFixed(1)} off`)
  const speed = thrown(run)
  assert.equal(run.clinch, undefined, 'the hold lets go')
  assert.ok(bot.actor.tossed.trunk > Math.PI, 'upside down as it leaves their hands'); assert.ok(bot.actor.x < p.x - 40, 'past the player')
  assert.ok(speed > 200 && speed < 520 && bot.actor.grounded, `it is put down, not flung: ${speed.toFixed(0)} along the floor`)
  assert.ok(bot.actor.stagger >= THROW_STAGGER[0], 'and down a long while')
  assert.equal(p.facing, -1); assert.ok(Math.abs(p.x - px) < 8, `the player plants and is the pivot: gave ${(p.x - px).toFixed(1)}`)
  for (let frame = 0; frame < 30 && !p.slams; frame++) tick(run)
  assert.equal(p.slams, 1, 'it lands'); assert.ok(bot.actor.tossed.landed)
  tick(run, 30)
  const lying = joints(bot.actor)
  assert.ok(920 - lying.hip[1] < 9 && 920 - lying.shoulder[1] < 9 && 920 - lying.head[1] < 12, `flat on the floor: hip ${(920 - lying.hip[1]).toFixed(1)}, head ${(920 - lying.head[1]).toFixed(1)} up`)
  assert.ok(lying.lowest[1] < 920 + 2.5, `and not through it: ${(lying.lowest[1] - 920).toFixed(1)}`)
  assert.ok(lying.head[0] > lying.hip[0] + 25 && lying.foot[0] < lying.hip[0] - 25, 'on its back, head at the player’s feet')
  assert.ok(p.x - lying.head[0] > 4, `clear of where they stand: ${(p.x - lying.head[0]).toFixed(0)}`)
  assert.ok(!(p.stagger > 0) && p.grounded)
  // It gets up as its time down ends, and is itself again.
  for (let frame = 0; frame < 300 && bot.actor.tossed; frame++) { tick(run); assert.ok(joints(bot.actor).lowest[1] < 920 + 2.5, 'never through the floor getting up') }
  assert.equal(bot.actor.tossed, undefined); assert.ok(!(bot.actor.stagger > .05))
  assert.ok(920 - joints(bot.actor).hip[1] > 32, 'on its feet')
  assert.equal(p.throwing, undefined)
})

test('the throw is made of Rbot’s own drive: harder, and longer down, the faster it was walking the player back', () => {
  const after = (input, wait) => {
    const run = held(scene(file => { file.entrance.x = 600; file.robots[0].x = 632 }))
    tick(run, wait, input); turn(run)
    return { speed: thrown(run), down: run.robots[0].actor.stagger }
  }
  const resisted = after({ move: 1 }, 40), idle = after({}, 40), yielded = after({ move: -1 }, 40)
  assert.ok(resisted.speed < idle.speed - 60 && idle.speed < yielded.speed - 40, `${resisted.speed.toFixed(0)} resisting, ${idle.speed.toFixed(0)} idle, ${yielded.speed.toFixed(0)} giving ground`)
  assert.ok(resisted.down < idle.down && idle.down < yielded.down)
  assert.ok(resisted.down >= THROW_STAGGER[0], 'with little to use it is still a throw')
})

test('thrown beside an edge, Rbot goes over it and the player stays on the deck', () => {
  const run = held(scene(file => {
    file.platforms = [...file.platforms, { x: 560, y: 650, w: 400, h: 20 }]
    file.entrance.x = 600; file.entrance.y = 650; file.robots[0].x = 632; file.robots[0].y = 650
  })), p = run.player, bot = run.robots[0]
  tick(run, 30); turn(run); thrown(run)
  assert.ok(!p.slams, 'it has not landed while it falls')
  tick(run, 120)
  assert.ok(bot.actor.y > 800 && bot.actor.x < 500, `Rbot went over: ${bot.actor.x.toFixed(0)}, ${bot.actor.y.toFixed(0)}`)
  assert.equal(p.slams, 1, 'and lands on the floor below')
  assert.ok(p.grounded && p.y === 650 && p.x > 572, `the player is on the deck at ${p.x.toFixed(0)}`)
})

test('pinned on a wall, the player comes out from under Rbot as it goes over and puts it down against that wall', () => {
  const run = held(scene(file => { file.entrance.x = 34; file.robots[0].x = 66 })), p = run.player, bot = run.robots[0]
  tick(run, 50, { move: 1 })
  assert.equal(run.clinch.wall, -1, 'pinned'); assert.ok(p.x < 27)
  turn(run); thrown(run); tick(run, 40)
  assert.equal(run.clinch, undefined)
  assert.ok(p.x > 55 && bot.actor.x < 40, `out at ${p.x.toFixed(0)}, Rbot at ${bot.actor.x.toFixed(0)}`)
  assert.equal(p.facing, -1, 'still with their back to where it stood')
  assert.ok(bot.actor.stagger > 0 && !(p.stagger > 0)); assert.equal(p.slams, 1)
})

test('there is nothing to turn Rbot by once its hands are back to gather: the press is a stroke', () => {
  const run = held(scene(file => { file.entrance.x = 600; file.robots[0].x = 632 })), bot = run.robots[0]
  for (let frame = 0; frame < 200 && !bot.actor.shove; frame++) tick(run)
  assert.ok(bot.actor.shove, 'Rbot gathers')
  turn(run)
  assert.equal(run.player.turns ?? 0, 0); assert.ok(run.player.shove, 'the hands strike instead'); assert.equal(run.clinch.turn, undefined)
})

test('an upward shove from the ground rises onto the toes: the heels lift and the feet never leave the floor', () => {
  const file = blankTrial(); file.goal.x = 1700; file.entrance.x = 600
  file.props = [{ kind: 'box', x: 650, y: 920, size: 60 }]
  const run = createRun(file), p = run.player; p.facing = 1
  tick(run, 10)
  const standing = presentedAthletePose(p).hip[1]
  let pitched = 0, risen = 0
  for (let frame = 0; frame < 60; frame++) {
    tick(run, 1, { aimY: frame < 6 ? -1 : 0, shove: frame < 2 })
    const pose = presentedAthletePose(p)
    for (const leg of [pose.frontLeg, pose.backLeg]) {
      const lowest = Math.max(...FOOT_CONTACT.map(point => leg.end[1] + footPoint(point, leg.footAngle * leg.footFacing, leg.toeAngle * leg.footFacing)[1]))
      assert.ok(Math.abs(lowest) < .06, `frame ${frame}: the foot is ${(-lowest).toFixed(2)} off the floor`)
      assert.ok(leg.joint[0] > Math.min(leg.root[0], leg.end[0]) - .5, 'and the knee stays in front')
      pitched = Math.max(pitched, leg.footAngle * leg.footFacing)
    }
    risen = Math.max(risen, standing - pose.hip[1])
  }
  assert.equal(p.shoves, 1, 'the crate is lifted'); assert.ok(p.grounded)
  assert.ok(pitched > .9, `the feet angle down onto the toes: ${pitched.toFixed(2)}`)
  assert.ok(risen > 2.5, `and the body rises: ${risen.toFixed(1)}`)
})
