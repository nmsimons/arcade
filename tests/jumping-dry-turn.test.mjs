import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer, stepPlayer, NEUTRAL_INPUT, STEP, TUNING, respawn, gaitPose } from '../src/games/jumping/model.ts'
import { athletePose, handOutline } from '../src/games/jumping/athlete.ts'
import { presentedAthletePose } from '../src/games/jumping/athletePose.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { blankTrial } from '../src/games/jumping/level.ts'
import { nearestBoundary, pointInside } from '../src/games/jumping/geometry.ts'
import { mirrorPlatform, mirrorPlayerState } from '../src/games/jumping/gravityFrame.ts'
import { footPoint, FOOT_CONTACT } from '../src/games/jumping/footwork.ts'
import { LEDGE_CATCH_TIME } from '../src/games/jumping/ledge.ts'
import { ballShape } from '../src/games/jumping/propGeometry.ts'
import { athleteSkin } from './helpers/jumpingSkin.mjs'
import { drawnPushFormed } from './helpers/jumpingDrawnPush.mjs'

const worldPoint = (p, a) => [p.x + a[0] * p.facing, p.y + a[1] * (p.inverted ? -1 : 1)]
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
function bones(pose) {
  for (const limb of [pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg]) {
    const leg = 'footAngle' in limb
    assert.ok(Math.abs(Math.hypot(...limb.joint.map((v, i) => v - limb.root[i]), limb.jointDepth ?? 0) - (leg ? 15 : 10)) < 1e-5)
    assert.ok(Math.abs(Math.hypot(...limb.end.map((v, i) => v - limb.joint[i]), (limb.endDepth ?? 0) - (limb.jointDepth ?? 0)) - (leg ? 14.5 : 9)) < 1e-5)
  }
}
function soles(p, pose) {
  if (!p.anim.footwork) return
  for (const [i, leg] of [pose.frontLeg, pose.backLeg].entries()) {
    if (!leg.planted) continue
    const foot = p.anim.footwork.feet[i]
    assert.ok(foot.planted, 'visible support belongs to an actual contact')
    assert.ok(distance(worldPoint(p, leg.end), [foot.x, foot.y]) < 1e-5, `turn retains the actual ankle: ${JSON.stringify({root:leg.root,end:leg.end,foot,turn:p.anim.dryTurn&&{time:p.anim.dryTurn.time,target:p.anim.dryTurn.target}})}`)
    // Compare every drawn material point against the unchanged contact motor,
    // including heel roll, toe bend and the original shoe facing.
    for (const point of FOOT_CONTACT) {
      const actual = footPoint(point, leg.footAngle * leg.footFacing, leg.toeAngle * leg.footFacing)
      const expected = footPoint(point, foot.angle, leg.toeAngle * leg.footFacing)
      const drawn = worldPoint(p, [leg.end[0] + actual[0] * leg.footFacing, leg.end[1] + actual[1]])
      assert.ok(distance(drawn, [foot.x + expected[0] * foot.facing, foot.y + expected[1]]) < 1e-5, 'shoe material stays in the contact frame')
    }
  }
}

test('a full-speed reverse responds immediately while its head continues through a supported brake', () => {
  for (const direction of [-1, 1]) {
    const p = createPlayer({ x: 500, y: 1400 }), floor = [{ x: -2000, y: 1400, w: 10000, h: 100 }]
    for (let i = 0; i < 90; i++) stepPlayer(p, { ...NEUTRAL_INPUT, move: direction }, STEP, floor)
    const before = worldPoint(p, athletePose(p).head)
    stepPlayer(p, { ...NEUTRAL_INPUT, move: -direction }, STEP, floor)
    assert.equal(p.facing, -direction, 'grip/contact intent changes immediately')
    assert.ok(Math.abs(p.vx - direction * (410 - 2000 * STEP)) < 1e-6, 'the original steering acceleration starts on this tick')
    assert.ok(distance(before, worldPoint(p, athletePose(p).head)) < 6, 'world head motion rejects the baseline 16-unit mirror')
    assert.equal(p.anim.dryTurn.target, direction, 'visible orientation initially follows outgoing momentum')
    let previous = worldPoint(p, athletePose(p).head)
    for (let i = 0; i < 90; i++) {
      stepPlayer(p, { ...NEUTRAL_INPUT, move: -direction }, STEP, floor)
      const pose = athletePose(p), head = worldPoint(p, pose.head)
      assert.ok(distance(previous, head) < 8, 'turn continuity includes ordinary root travel')
      bones(pose); soles(p, pose); previous = head
    }
    assert.equal(p.anim.dryTurn, null, 'the rig returns to the ordinary contact gait')
    assert.equal(p.vx, -direction * 410)
  }
})

test('walking, partial input, repeated reversals and stop-turns retain their contacts on slopes and inverted support', () => {
  for (const direction of [-1, 1]) for (const slope of [-.3, 0, .3]) for (const speed of [.3, .6, 1]) for (const inverted of [false, true]) {
    const terrain = [{ x: -2000, y: 600, w: 6000, h: 1800, profile: [[0, 900 - 3000 * slope], [6000, 900 + 3000 * slope]] }]
    const p = createPlayer({ x: 1000, y: 1500 })
    if (inverted) { mirrorPlayerState(p); p.inverted = true }
    const floor = inverted ? terrain.map(mirrorPlatform) : terrain
    const step = move => stepPlayer(p, { ...NEUTRAL_INPUT, move }, STEP, floor, undefined, undefined, undefined, undefined, inverted ? -TUNING.gravity : TUNING.gravity)
    for (let i = 0; i < 120; i++) step(direction * speed)
    let previous = worldPoint(p, athletePose(p).head)
    for (const [frames, move] of [[60, -direction * speed], [2, direction], [2, -direction], [2, direction], [120, 0], [40, -direction]]) {
      for (let i = 0; i < frames; i++) {
        step(move)
        const pose = athletePose(p), head = worldPoint(p, pose.head)
        assert.ok(distance(previous, head) < 8, `head continuity at slope ${slope}, speed ${speed}, inverted ${inverted}: ${distance(previous, head)}`)
        bones(pose)
        if (!inverted) soles(p, pose)
        previous = head
      }
    }
  }
})

test('turning round while standing or crouching still turns through depth rather than mirroring in one frame', () => {
  // Regression: a reversal from rest captured no turn, so the figure mirrored at
  // once (about 13 units standing, 27 crouching, in a single tick).
  // Joints about the root in screen orientation, so walking off is not counted.
  const joints = (p, pose) => [pose.hip, pose.waist, pose.shoulder, pose.head,
    ...[pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg].flatMap(limb => [limb.joint, limb.end])].map(([x, y]) => [x * p.facing, y])
  for (const crouch of [false, true]) for (const direction of [-1, 1]) for (const taps of [1, 3, 30]) {
    const p = createPlayer({ x: 500, y: 1400 }), floor = [{ x: -2000, y: 1400, w: 10000, h: 100 }]
    const input = move => ({ ...NEUTRAL_INPUT, move, ...(crouch ? { descend: true, drop: true } : {}) })
    for (let i = 0; i < 120; i++) stepPlayer(p, input(direction), STEP, floor)
    for (let i = 0; i < 120; i++) stepPlayer(p, input(0), STEP, floor)
    assert.equal(p.facing, direction); assert.equal(p.crouching, crouch); assert.equal(p.vx, 0)
    let previous = joints(p, athletePose(p)), view = presentedAthletePose(p).faceView ?? 0, frontal = 0
    assert.equal(view, 0)
    for (let i = 0; i < 40; i++) {
      stepPlayer(p, input(i < taps ? -direction : 0), STEP, floor)
      if (i === 0) {
        assert.equal(p.facing, -direction, 'steering still changes facing at once')
        assert.ok(p.anim.dryTurn, `the reversal from rest is drawn as a turn (crouch ${crouch})`)
      }
      // The head swings round through the camera: 2 is the old profile seen from the new facing, 0 the new one.
      const face = presentedAthletePose(p).faceView ?? 0
      assert.ok(Math.abs(face - (i === 0 ? 2 : view)) < .25, `crouch ${crouch}, taps ${taps}, tick ${i}: the head turned from ${view} to ${face}`)
      frontal = Math.max(frontal, 1 - Math.abs(face - 1)); view = face
      const pose = athletePose(p), now = joints(p, pose)
      // The reversing tick itself moves little; after it, nothing moves faster
      // than a running stride's own limbs (up to about 6.6 units a tick).
      const jump = Math.max(...now.map((point, k) => distance(point, previous[k])))
      assert.ok(jump < (i === 0 ? 3 : 7), `crouch ${crouch}, direction ${direction}, taps ${taps}, tick ${i}: a joint moved ${jump.toFixed(2)}`)
      bones(pose); soles(p, pose); previous = now
    }
    assert.equal(p.anim.dryTurn, null, 'the turn hands back to the ordinary pose')
    assert.ok(frontal > .9, 'the face comes round to the camera on the way')
    assert.equal(view, 0, 'the head ends in the new profile')
  }
})

test('air reversals stay unsupported and a restart discards the preceding turn', () => {
  const p = createPlayer({ x: 500, y: 1400 }), floor = [{ x: -2000, y: 1400, w: 10000, h: 100 }]
  for (let i = 0; i < 90; i++) stepPlayer(p, { ...NEUTRAL_INPUT, move: 1 }, STEP, floor)
  stepPlayer(p, { ...NEUTRAL_INPUT, move: 1, jump: true }, STEP, floor)
  for (let i = 0; i < 35; i++) {
    stepPlayer(p, { ...NEUTRAL_INPUT, move: i < 12 ? -1 : 1 }, STEP, floor)
    const pose = athletePose(p)
    assert.equal(p.grounded, false)
    assert.equal(pose.frontLeg.planted || pose.backLeg.planted, false, 'air turning never creates a support')
    bones(pose)
  }
  respawn(p); assert.equal(p.anim.dryTurn, null)
})

test('a ledge jump transfers out of the real grip while retaining outward impulse and fresh-press semantics', () => {
  for (const side of [-1, 1]) for (const inverted of [false, true]) for (const heldDown of [false, true]) {
    const p = createPlayer({ x: 400 - side * 14, y: 274 })
    Object.assign(p, { facing: side, grounded: false, coyote: 0, jumpHeld: true,
      hang: { edgeX: 400, edgeY: 200, side, time: LEDGE_CATCH_TIME, braced: true, dropLocked: heldDown, caught: { x: p.x, y: p.y, vx: 0, vy: 0, anim: { stride: 0, gait: null }, ledgeReach: null } } })
    const terrain = [{ x: side === 1 ? 400 : 200, y: 200, w: 200, h: 400 }]
    if (inverted) { mirrorPlayerState(p); p.inverted = true }
    const floor = inverted ? terrain.map(mirrorPlatform) : terrain
    const step = jump => stepPlayer(p, { ...NEUTRAL_INPUT, move: heldDown ? 0 : side, jump,
      drop: heldDown && !inverted, descend: heldDown && !inverted, climb: heldDown && inverted }, STEP, floor, undefined, undefined, undefined, undefined, inverted ? -TUNING.gravity : TUNING.gravity)
    step(true); assert.ok(p.hang, 'the held catch press is consumed')
    step(false); const before = worldPoint(p, athletePose(p).head)
    step(true)
    assert.equal(p.hang, null); assert.equal(p.vx, -side * 260)
    assert.ok(p.anim.dryTurn?.departure); assert.equal(p.anim.dryTurn.target, -side)
    assert.ok(distance(before, worldPoint(p, athletePose(p).head)) < 8, 'release starts from the hanging rig')
    const pose = athletePose(p); bones(pose)
    assert.equal(pose.frontLeg.planted || pose.backLeg.planted, false)
    for (let i = 0; i < 30; i++) {
      const rig = athletePose(p)
      const points = [[rig.head,6.2], ...[rig.hip,rig.waist,rig.shoulder].map(a => [a,2.8]),
        ...[rig.frontArm,rig.backArm].flatMap(arm => handOutline(arm).map(a => [a,0]))]
      for (const [a,radius] of points) {
        const [x,y] = worldPoint(p,a)
        assert.equal(pointInside(floor[0],x,y),false,'the release clears the real lip')
        assert.ok(nearestBoundary(floor[0],x,y).distance >= radius - .02)
      }
      bones(rig); step(i < 3)
    }
  }
})

test('letting go of a ledge preserves visible facing through the release without changing clearance or steering', () => {
  for (const side of [-1, 1]) for (const inverted of [false, true]) for (const braced of [false, true]) {
    for (const release of [{ drop: true }, inverted ? { climb: true } : { descend: true }, { detach: true }, { detach: true, jump: true }]) {
      const p = createPlayer({ x: 400 - side * 14, y: 274 })
      Object.assign(p, { facing: side, grounded: false, coyote: 0,
        hang: { platform: 0, edgeX: 400, edgeY: 200, side, time: LEDGE_CATCH_TIME, braced,
          caught: { x: p.x, y: p.y, vx: 0, vy: 0, anim: { stride: 0, gait: null }, ledgeReach: null } } })
      const terrain = [{ x: side === 1 ? 400 : 200, y: 200, w: 200, h: braced ? 400 : 12 }]
      if (inverted) { mirrorPlayerState(p); p.inverted = true }
      const floor = inverted ? terrain.map(mirrorPlatform) : terrain
      const step = input => stepPlayer(p, { ...NEUTRAL_INPUT, ...input }, STEP, floor, undefined, undefined, undefined, undefined, inverted ? -TUNING.gravity : TUNING.gravity)
      let previous = worldPoint(p, athletePose(p).head)
      step(release)
      assert.equal(p.hang, null)
      assert.equal(p.vx, -side * 60, 'letting go keeps its small outward clearance impulse')
      assert.equal(p.vy, inverted ? -80 : 80)
      assert.equal(p.grabCooldown, .35)
      assert.equal(p.anim.dryTurn?.target, side, 'release faces the ledge rather than its outward impulse')
      for (let i = 0; i < 30; i++) {
        const pose = athletePose(p), head = worldPoint(p, pose.head)
        assert.equal(p.facing, side)
        if (p.anim.dryTurn) assert.equal(p.anim.dryTurn.target, side, 'neutral falling never introduces a turn away')
        assert.ok(distance(previous, head) < 8, 'the retained facing releases smoothly from the hanging rig')
        const points = [[pose.head, 6.2], ...[pose.hip, pose.waist, pose.shoulder].map(a => [a, 2.8]),
          ...[pose.frontArm, pose.backArm].flatMap(arm => handOutline(arm).map(a => [a, 0]))]
        for (const [a, radius] of points) {
          const [x, y] = worldPoint(p, a)
          assert.equal(pointInside(floor[0], x, y), false, 'the release still clears the real lip')
          assert.ok(nearestBoundary(floor[0], x, y).distance >= radius - .02)
        }
        bones(pose)
        assert.equal(pose.frontLeg.planted || pose.backLeg.planted, false)
        previous = head; step({})
      }
      step({ move: -side })
      assert.equal(p.facing, -side, 'explicit air steering can still turn away from the ledge')
    }
  }
})

// The drawn push forms from the pose drawn, so the palms settle onto the first force's contact as the stance forms
// (docs/jumping-physics.md), rather than leaping there on the first loaded frame.
test('turning into a real prop contact settles onto its first-force palms and keeps fixed support legs', () => {
  for (const side of [-1,1]) for (const kind of ['box','ball']) for (const size of [30,80]) {
    const level = blankTrial(); level.entrance = {x:540-side*(size/2+25.5),y:920}
    level.props = [{kind,x:540,y:920,size}]
    const run = createRun(level)
    Object.assign(run.player,{ facing:-side, vx:-side*410, anim: { ...run.player.anim, gait:gaitPose(-side*410) } })
    let touched = 0, formed = 0
    for (let i=0;i<60;i++) {
      stepRun(run,{...NEUTRAL_INPUT,move:side})
      const p = run.player, pose = athletePose(p)
      bones(pose); soles(p,pose)
      if (!p.contacts.push?.collider.prop) continue
      touched++
      if (drawnPushFormed(p)) formed++
      if (drawnPushFormed(p)) for (const [j,arm] of [pose.frontArm,pose.backArm].entries()) {
        const palm = p.pushing.palms[j]
        assert.ok(arm.hand,'the palm is present on the first force-bearing tick')
        assert.ok(distance(worldPoint(p,arm.hand),[palm.x+palm.nx*1.6,palm.y+palm.ny*1.6])<.001,JSON.stringify({side,kind,size,i,j,hand:worldPoint(p,arm.hand),palm,turn:!!p.anim.dryTurn,shoulder:pose.shoulder}))
      }
      const head = worldPoint(p,pose.head)
      for (const solid of run.platforms) assert.ok(!pointInside(solid,...head) && nearestBoundary(solid,...head).distance >= 6.18, JSON.stringify({side,kind,size,i,head,solid,distance:nearestBoundary(solid,...head).distance,turn:!!p.anim.dryTurn}))
    }
    assert.ok(touched>20 && formed>10,'the encounter actually applies the shove')
  }
})

test('opposed blocked braces release and reach through repeated turns without moving unsupported objects', () => {
  for (const side of [-1, 1]) for (const kind of ['box', 'ball']) for (const size of [30, 80]) for (const crouch of [false, true]) {
    const root = 474.5, offset = size / 2 + 25.5
    const level = { ...blankTrial(), entrance: { x: root, y: 920 },
      props: [{ kind, x: root + offset, y: 920, size }, { kind, x: root - offset, y: 920, size }],
      platforms: [{ x: root + 25.5 + size, y: 650, w: 120, h: 270 },
        { x: root - 25.5 - size - 120, y: 650, w: 120, h: 270 }] }
    const run = createRun(level)
    for (let tick = 0; tick < 360; tick++) stepRun(run, { ...NEUTRAL_INPUT, move: side, crouch })
    const points = pose => [...[pose.hip, pose.waist, pose.shoulder, pose.head].map(point => [point, 0]),
      ...[pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg].flatMap(limb => [[limb.joint, limb.jointDepth ?? 0], [limb.end, limb.endDepth ?? 0]])]
      .map(([point, depth]) => [...worldPoint(run.player, point), depth])
    let previous = points(athletePose(run.player)), reachingFrames = 0, braceFrames = 0
    for (const [frames, move] of [[120, -side], [2, side], [2, -side], [120, side], [120, 0]]) {
      for (let tick = 0; tick < frames; tick++) {
        const propsBefore = run.props.map(prop => [prop.x, prop.y])
        stepRun(run, { ...NEUTRAL_INPUT, move, crouch })
        const p = run.player, pose = athletePose(p), current = points(pose)
        for (const [i, point] of current.entries()) assert.ok(distance(point, previous[i]) <= 5.00001,
          `whole-body turn continuity: ${JSON.stringify({ side, kind, size, crouch, move, tick, joint: i, distance: distance(point, previous[i]) })}`)
        bones(pose); soles(p, pose)
        assert.ok(distance(pose.hip, pose.waist) > 6.2, 'the pelvis cannot flatten during the turn')
        assert.ok(distance(pose.waist, pose.shoulder) > 8.5, 'the chest cannot flatten during the turn')
        if (p.anim.dryTurn?.reaching) {
          reachingFrames++
          assert.ok(Math.abs(distance(pose.hip, pose.waist) - 6.5) < .001, 'the reaching pelvis retains its length')
          assert.ok(Math.abs(distance(pose.waist, pose.shoulder) - 10.1) < .001, 'the reaching chest retains its length')
          for (const [i, prop] of run.props.entries()) assert.ok(distance([prop.x, prop.y], propsBefore[i]) < .02,
            'release/reach is allowed only while the blocked object has no visible travel')
        } else if (p.contacts.push?.hands && p.pushing?.palms) {
          braceFrames++
          for (const [i, arm] of [pose.frontArm, pose.backArm].entries()) {
            const palm = p.pushing.palms[i]
            assert.ok(arm.hand && distance(worldPoint(p, arm.hand), [palm.x + palm.nx * 1.6, palm.y + palm.ny * 1.6]) < .001,
              'the completed brace retains its actual contact palms')
          }
        }
        const rounds = kind === 'ball' ? run.props.map(ballShape) : []
        for (const shape of athleteSkin(p)) for (const [x, y] of shape.points) for (const solid of p.terrain) {
          const depth = rounds.includes(solid) ? solid.w / 2 - Math.hypot(x - solid.x - solid.w / 2, y - solid.y - solid.h / 2)
            : pointInside(solid, x, y) ? nearestBoundary(solid, x, y).distance : 0
          if (depth >= .02) assert.fail(`turn skin clearance: ${JSON.stringify({ side, kind, size, crouch, move, tick, part: shape.name, depth })}`)
        }
        previous = current
      }
    }
    assert.ok(reachingFrames > 0 && braceFrames > 20, 'the sequence exercises both the reach and its established brace')
    assert.equal(run.player.anim.dryTurn, null, 'release finishes the turn')
    stepRun(run, { ...NEUTRAL_INPUT, jump: true })
    assert.ok(run.player.vy < 0, 'a fresh jump still leaves immediately')
  }
})
