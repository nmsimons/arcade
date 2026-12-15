import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'
import { presentedAthletePose } from '../src/games/jumping/athlete.ts'

// Walked into from a crouch, the wall push put both palms on the wall at standing height, over the crouched body's
// own head. It still pushes, with the palms brought down to its chest (docs/jumping-animation.md).
const hands = pose => [pose.frontArm, pose.backArm].map(arm => -(arm.hand ?? arm.end)[1])
/** How far ahead of the body's middle the front hand is, toward the wall. */
const reach = pose => (pose.frontArm.hand ?? pose.frontArm.end)[0]

test('crouched at a wall the palms push on it low, below the head, and standing they lean on it at chest height', () => {
  const file = blankTrial(); file.goal.x = 1700; file.entrance.x = 640
  file.platforms = [...file.platforms, { x: 400, y: 840, w: 200, h: 80 }]
  const run = createRun(file), p = run.player; p.facing = -1
  const tick = (frames, input) => { for (let i = 0; i < frames; i++) stepRun(run, { ...NEUTRAL_INPUT, ...input }) }
  const crouch = { crouch: true, descend: true, move: -1 }

  tick(40, crouch)
  for (let frame = 0; frame < 60; frame++) {
    tick(1, crouch)
    const pose = presentedAthletePose(p)
    assert.ok(p.crouching && p.pushing, 'crouched against the wall')
    const high = Math.max(...hands(pose)), low = Math.min(...hands(pose))
    // The crouched trunk keeps its own length now (athleteLimits.ts), so the head sits a little lower than it was drawn.
    assert.ok(high < -pose.head[1] - 4, `frame ${frame}: hands at ${hands(pose).map(y => y.toFixed(0))}, head at ${(-pose.head[1]).toFixed(0)}`)
    if (frame > 20) assert.ok(low > 18 && reach(pose) > 8, `still pushing on the wall: hands ${low.toFixed(0)} up, ${reach(pose).toFixed(0)} ahead`)
  }
  // Standing up into it, the palms go onto the wall at chest height as before.
  tick(60, { move: -1 })
  const leaning = presentedAthletePose(p)
  assert.ok(!p.crouching && p.pushing)
  assert.ok(Math.min(...hands(leaning)) > 38, `leaning on it at ${hands(leaning).map(y => y.toFixed(0))}`)
  // And crouching under again brings them down.
  tick(40, crouch)
  assert.ok(Math.max(...hands(presentedAthletePose(p))) < 28)
})
