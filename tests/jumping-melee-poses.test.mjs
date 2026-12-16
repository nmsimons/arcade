import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'
import { presentedAthletePose } from '../src/games/jumping/athlete.ts'
import { repulsorBotFace, repulsorBotPresentation } from '../src/games/jumping/repulsorBotRig.ts'
import { rigStretch, STRETCH_TOLERANCE, TRUNK_LENGTHS, TRUNK_SLACK, unstretched } from '../src/games/jumping/athleteLimits.ts'

const tick = (run, frames = 1, input = {}) => { for (let i = 0; i < frames; i++) stepRun(run, { ...NEUTRAL_INPUT, ...(typeof input === 'function' ? input(i) : input) }) }
function scene({ player = 600, robot = 632, change = () => {} } = {}) {
  const file = blankTrial(); file.goal.x = 1750; file.entrance.x = player
  file.robots = [{ kind: 'repulsor', x: robot, y: 920, left: 26, right: 1774 }]
  change(file)
  const run = createRun(file); run.player.facing = Math.sign(robot - player) || 1; run.robots[0].facing = -run.player.facing
  return run
}
const pushing = p => Math.max(p.pushing?.amount ?? 0, p.pushing?.ready ?? 0)
/** The player throws Rbot over their shoulder and it comes down on its back. */
function thrown() {
  const run = scene(), p = run.player, bot = run.robots[0], b = bot.actor
  for (let frame = 0; frame < 300 && !run.clinch; frame++) tick(run)
  tick(run, 29, { move: -1 }); tick(run, 2, { move: -1, shove: true })
  for (let frame = 0; frame < 240 && !b.tossed?.landed; frame++) tick(run)
  assert.ok(b.tossed?.landed, 'Rbot is down on its back')
  return { run, p, bot, b }
}

test('a thrown Rbot lying on the floor is no wall: the player walks over it with their arms down, and it stays as it fell', () => {
  const { run, p, b } = thrown()
  const facing = b.facing, from = p.x, side = Math.sign(b.x - p.x)
  let most = 0, stopped = 0
  for (let frame = 0; frame < 70 && b.tossed && b.tossed.up === undefined; frame++) {
    tick(run, 1, { move: side })
    most = Math.max(most, pushing(p))
    if (frame > 20 && Math.abs(p.vx) < 30) stopped++
    assert.equal(b.facing, facing, `frame ${frame}: it does not turn over to face them`)
    assert.ok(!run.clinch, 'nothing takes hold of a body on the floor')
  }
  assert.ok(most < .05, `no push is drawn over it: ${most.toFixed(2)}`)
  assert.equal(stopped, 0, 'nothing stops the walk')
  assert.ok((p.x - b.x) * side > 0, `the player walked from ${from.toFixed(0)} past it at ${b.x.toFixed(0)} to ${p.x.toFixed(0)}`)
})

test('lying thrown, its near arm is at its side and its face is clear', () => {
  const { run, bot, b } = thrown()
  tick(run, 40)
  assert.ok(b.tossed?.landed && b.tossed.up === undefined, 'still lying')
  const { pose } = repulsorBotPresentation(bot), near = pose.frontArm.hand ?? pose.frontArm.end
  const clear = Math.hypot(near[0] - pose.head[0], near[1] - pose.head[1])
  assert.ok(clear > 12, `the arm drawn in front is ${clear.toFixed(1)} from its head`)
  const elbow = Math.hypot(pose.frontArm.joint[0] - pose.head[0], pose.frontArm.joint[1] - pose.head[1])
  assert.ok(elbow > 9, `and its elbow ${elbow.toFixed(1)}`)
})

test('a stroke over a thrown Rbot on the floor lands on nothing', () => {
  const { run, p, b } = thrown()
  tick(run, 10)
  const shoves = p.shoves ?? 0, at = b.x
  p.facing = Math.sign(b.x - p.x)
  tick(run, 2, { shove: true }); tick(run, 40)
  assert.equal(p.shoves ?? 0, shoves, 'the palms meet nothing')
  assert.ok(Math.abs(b.x - at) < 30 && b.tossed, 'and it lies where it was')
})

test('walking up to Rbot takes hold of it: no push is drawn on the way in', () => {
  const run = scene({ player: 480 }), p = run.player
  let most = 0
  for (let frame = 0; frame < 200 && !run.clinch; frame++) { tick(run, 1, { move: 1 }); most = Math.max(most, pushing(p)) }
  assert.ok(run.clinch, 'the walk in becomes a hold')
  assert.ok(most < .05, `the arms stay down until the hands take hold: ${most.toFixed(2)}`)
})

test('Rbot stunned against a wall is not pushed: the arms stay down until the hands can take hold', () => {
  const run = scene({ player: 1700, robot: 1736 }), p = run.player, b = run.robots[0].actor
  // A wound-up shove sends it into the end wall, off balance.
  for (let frame = 0; frame < 80; frame++) { b.stagger = .3; tick(run, 1, { shove: true }) }
  for (let frame = 0; frame < 60 && !p.shoves; frame++) { b.stagger = .3; tick(run) }
  assert.ok(p.shoves && b.stagger > 0, 'it is off balance')
  let most = 0, dazed = 0
  for (let frame = 0; frame < 200 && !run.clinch; frame++) {
    tick(run, 1, { move: 1 })
    if (b.stagger > 0 && p.contacts?.push?.collider.robot) dazed++
    most = Math.max(most, pushing(p))
  }
  assert.ok(dazed > 10, `the player stood against it while it was stunned: ${dazed} frames`)
  assert.ok(most < .05, `with no push drawn on the air in front of it: ${most.toFixed(2)}`)
  assert.ok(run.clinch, 'and took hold when it could be held')
})

test('an Rbot without power is pushed with the palms on its slumped body, from the front or from behind', () => {
  for (const [name, player] of [['from the front', 380], ['from behind', 540]]) {
    const run = scene({ player, robot: 450 }), p = run.player, bot = run.robots[0], b = bot.actor
    run.robots[0].facing = -1; b.facing = -1; p.facing = Math.sign(450 - player)
    run.gadgets.disabled.set(bot, 10)
    tick(run, 100)
    assert.ok(bot.collapse > .9, 'it has slumped')
    const side = Math.sign(b.x - p.x), from = b.x
    let drawn = 0
    for (let frame = 0; frame < 200; frame++) {
      tick(run, 1, { move: side })
      if (pushing(p) < .95 || !p.pushing?.palms) continue
      drawn++
      for (const palm of p.pushing.palms) {
        const face = repulsorBotFace(bot, side, palm.y)
        assert.ok(face !== undefined && Math.abs(face - palm.x) < 4, `${name}, frame ${frame}: a palm at ${palm.x.toFixed(1)}, its body at ${face?.toFixed(1)}`)
      }
      const pose = presentedAthletePose(p)
      for (const arm of [pose.frontArm, pose.backArm]) {
        const hand = arm.hand ?? arm.end, palm = p.pushing.palms.reduce((best, q) => Math.hypot((q.x - p.x) * side - hand[0], q.y - p.y - hand[1]) < Math.hypot((best.x - p.x) * side - hand[0], best.y - p.y - hand[1]) ? q : best)
        assert.ok(Math.hypot((palm.x - p.x) * side - hand[0], palm.y - p.y - hand[1]) < 5, `${name}, frame ${frame}: the hand is on its palm's place`)
      }
    }
    assert.ok(drawn > 60, `${name}: the push is drawn (${drawn} frames)`)
    assert.ok((b.x - from) * side > 20, `${name}: and slides it along (${((b.x - from) * side).toFixed(0)})`)
  }
})

/** The furthest any drawn joint of each body moves in one frame while `during` holds, in the body's own units. A
 * frame on which the body turns round is not counted. */
function steps(run, frames, input, during = () => true) {
  const joints = pose => [pose.hip, pose.shoulder, pose.head, pose.frontArm.joint, pose.frontArm.end, pose.backArm.joint, pose.backArm.end,
    pose.frontLeg.joint, pose.frontLeg.end, pose.backLeg.joint, pose.backLeg.end]
  const shown = () => { const bot = repulsorBotPresentation(run.robots[0]); return [{ pose: presentedAthletePose(run.player), facing: run.player.facing }, { pose: bot.pose, facing: bot.actor.facing }] }
  const most = [0, 0]
  let last = shown()
  for (let frame = 0; frame < frames; frame++) {
    tick(run, 1, typeof input === 'function' ? input(frame) : input)
    const now = shown()
    if (during(frame)) for (const i of [0, 1]) if (now[i].facing === last[i].facing) {
      const a = joints(now[i].pose), b = joints(last[i].pose)
      most[i] = Math.max(most[i], ...a.map((point, j) => Math.hypot(point[0] - b[j][0], point[1] - b[j][1])))
    }
    last = now
  }
  return most
}

test('hands come onto a body and off it; they are never suddenly there: taking hold, being taken hold of, and letting go', () => {
  // Walking in: both bodies' hands were down.
  const walk = scene({ player: 560, robot: 640 }), locked = () => !!walk.clinch
  let since = -1
  const [player, robot] = steps(walk, 80, { move: 1 }, () => { if (locked() && since < 0) since = 0; return since >= 0 && since++ < 14 })
  assert.ok(since > 0, 'the walk takes hold')
  // A running stride already moves a foot 7 units a frame, and Rbot's arm is brought down from its aim as the hold
  // begins. Before this the hands crossed 27 units in the one frame.
  assert.ok(player < 11 && robot < 13, `walking in, no joint moved more than ${player.toFixed(1)} (player) and ${robot.toFixed(1)} (Rbot) in a frame`)

  // Rbot's stroke lands on a player standing in its reach and takes hold: its hands are already there, and its body
  // follows the stroke through into the stance.
  const taken = scene({ player: 560, robot: 640 })
  let at = -1
  const reach = steps(taken, 400, {}, frame => { if (taken.clinch && at < 0) at = frame; return at >= 0 && frame - at < 14 })
  assert.ok(at > 0 && taken.robots[0].actor.locks === 1, 'Rbot takes hold with a stroke')
  assert.ok(reach[0] < 7.5 && reach[1] < 6, `taken hold of, no joint moved more than ${reach[0].toFixed(1)} (player) and ${reach[1].toFixed(1)} (Rbot) in a frame`)

  // Jumping out of the hold: the hands come away over a moment.
  const out = scene({ player: 560, robot: 640 })
  for (let frame = 0; frame < 200 && !out.clinch; frame++) tick(out, 1, { move: 1 })
  tick(out, 30, { move: 1 })
  let gone = -1
  const away = steps(out, 40, frame => ({ jump: frame < 6 }), frame => { if (!out.clinch && gone < 0) gone = frame; return gone >= 0 && frame - gone < 6 })
  assert.ok(gone >= 0, 'the jump breaks the hold')
  // Rbot's arm goes back to its aim as it lets go. Before this both bodies' hands crossed about 22 units in a frame.
  assert.ok(away[0] < 10 && away[1] < 12, `letting go, no joint moved more than ${away[0].toFixed(1)} (player) and ${away[1].toFixed(1)} (Rbot) in a frame`)
})

test('a stroke follows through where it landed when what it hit has gone, and drives into the contact rather than arriving early', () => {
  const run = scene({ player: 606, robot: 640 }), p = run.player, b = run.robots[0].actor
  for (let i = 0; i < 20; i++) { b.stagger = .5; tick(run) }
  let struck = -1, early = 0
  const [player] = steps(run, 70, frame => { if (!p.shoves) b.stagger = .5; return { shove: frame < 6 } }, frame => {
    if (p.shoves && struck < 0) struck = frame
    // How long before the hit the palms were already within 3 units of where they land.
    const palm = p.shove?.contact?.[0], hand = presentedAthletePose(p).frontArm.end
    if (struck < 0 && palm && Math.hypot((palm.x - p.x) * p.facing - hand[0], palm.y - p.y - hand[1]) < 5) early++
    return struck >= 0 && frame - struck < 20 && frame > struck + 2
  })
  assert.ok(struck > 0, 'the tap lands')
  assert.ok(early <= 3, `the palms reach the body with the hit: there ${early} frames before it`)
  assert.ok(player < 4, `after the hit, with Rbot gone, no joint moved more than ${player.toFixed(1)} in a frame`)
})

test('a body drawn a layer at a time is the same body: its far arm, the rest of it and its near arm make the whole', async () => {
  const { drawAthlete } = await import('../src/games/jumping/athleteDraw.ts')
  globalThis.Path2D ??= class { constructor() { return new Proxy(this, { get: () => () => {} }) } }
  const run = scene({ player: 560, robot: 640 })
  for (let frame = 0; frame < 200 && !run.clinch; frame++) tick(run, 1, { move: 1 })
  tick(run, 30)
  const fills = (actor, pose, layers) => {
    const made = []
    const ctx = new Proxy({ fillStyle: '', fill() { made.push(String(this.fillStyle)) } }, { get: (object, key) => key in object ? object[key] : () => {}, set: (object, key, value) => { object[key] = value; return true } })
    drawAthlete(ctx, actor, undefined, pose, layers)
    return made
  }
  const bot = repulsorBotPresentation(run.robots[0])
  for (const [actor, pose] of [[run.player, presentedAthletePose(run.player)], [bot.actor, bot.pose]]) {
    const whole = fills(actor, pose, 'all').sort(), far = fills(actor, pose, 'far-arm'), near = fills(actor, pose, 'near-arm')
    assert.ok(far.length > 0 && near.length > 0 && far.length < whole.length / 3, 'an arm is a small part of the body')
    assert.deepEqual([...far, ...fills(actor, pose, 'body'), ...near].sort(), whole)
    assert.deepEqual([...fills(actor, pose, 'without-near-arm'), ...near].sort(), whole)
  }
})

test('no drawn body is ever longer than itself: a fight, run-bys and strokes at a body moving away', () => {
  const check = (run, label, frame) => {
    for (const [who, pose] of [['player', presentedAthletePose(run.player)], ['Rbot', presentedAthletePose(run.robots[0].actor)]]) {
      const stretch = rigStretch(pose)
      assert.ok(stretch <= .01, `${label}, frame ${frame}: ${who} is drawn ${stretch.toFixed(2)} past its body's limits`)
      // A stroke's own lean keeps the trunk at its length: the reach is in the arms and the hips.
      const actor = who === 'player' ? run.player : run.robots[0].actor
      if (actor.shove && actor.shove.kind !== 'kick' && !actor.pushing?.amount && !actor.anim?.dryTurn) {
        const trunk = Math.hypot(pose.shoulder[0] - pose.hip[0], pose.shoulder[1] - pose.hip[1]) - TRUNK_LENGTHS[0] - TRUNK_LENGTHS[1]
        assert.ok(trunk <= 1.2, `${label}, frame ${frame}: ${who}'s trunk is ${trunk.toFixed(2)} long in its stroke`)
      }
    }
  }
  // Rbot reaches to shove a player who turns and runs: its hands fall short, its body does not follow them.
  for (const turnAt of [120, 70, 45, 38]) {
    const run = scene({ player: 400, robot: 760 }), p = run.player, b = run.robots[0].actor
    let away = false
    for (let frame = 0; frame < 360; frame++) { away ||= Math.abs(b.x - p.x) < turnAt; tick(run, 1, { move: away ? -1 : 1 }); check(run, `turning away at ${turnAt}`, frame) }
  }
  for (const jumpAt of [120, 85, 55]) {
    const run = scene({ player: 300, robot: 760 }), p = run.player, b = run.robots[0].actor
    for (let frame = 0; frame < 360; frame++) { const gap = b.x - p.x; tick(run, 1, { move: 1, jump: gap < jumpAt && gap > jumpAt - 60 }); check(run, `jumping past at ${jumpAt}`, frame) }
  }
  let seed = 11
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  for (let fight = 0; fight < 8; fight++) {
    const run = scene({ player: 650 + random() * 60, robot: 760 })
    let input = {}, until = 0
    for (let frame = 0; frame < 480; frame++) {
      if (frame >= until) { until = frame + 4 + Math.floor(random() * 40); input = { move: [-1, 0, 1, 1][Math.floor(random() * 4)], jump: random() < .25, shove: random() < .4, crouch: random() < .15 } }
      tick(run, 1, input); check(run, `fight ${fight}`, frame)
    }
  }
})

test('a pose that asks for a longer body gets a hand that falls short instead', () => {
  const run = scene({ player: 300, robot: 900 }), pose = presentedAthletePose(run.player)
  const far = [pose.shoulder[0] + 14, pose.shoulder[1]], reach = [far[0] + 40, far[1]]
  const asked = { ...pose, shoulder: far, head: [pose.head[0] + 14, pose.head[1]],
    frontArm: { ...pose.frontArm, root: [far[0], far[1] + .7], joint: [far[0] + 20, far[1]], end: reach, hand: [reach[0] + 1.2, reach[1]] } }
  assert.ok(rigStretch(asked) > 2)
  const drawn = unstretched(asked)
  assert.ok(rigStretch(drawn) <= .01, `drawn ${rigStretch(drawn).toFixed(2)} over`)
  const trunk = Math.hypot(drawn.shoulder[0] - drawn.hip[0], drawn.shoulder[1] - drawn.hip[1])
  assert.ok(trunk <= TRUNK_LENGTHS[0] + TRUNK_LENGTHS[1] + TRUNK_SLACK + 1e-6, `trunk ${trunk.toFixed(2)}`)
  assert.ok(STRETCH_TOLERANCE < TRUNK_SLACK)
  assert.deepEqual(drawn.hip, pose.hip, 'the hips stay where the legs carry them')
  assert.ok(drawn.frontArm.end[0] < reach[0] - 20, 'the hand falls short of where it was asked to be')
  assert.equal(unstretched(pose), pose, 'a pose inside its body is left alone')
})
