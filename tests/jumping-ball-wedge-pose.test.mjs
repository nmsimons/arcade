import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { levelProblems, parseLevel } from '../src/games/jumping/level.ts'
import { athletePose } from '../src/games/jumping/athlete.ts'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/jumping/ball-beside-box.json', import.meta.url), 'utf8'))

/** A 120-unit crate with a 100-unit ball against its side, the player starting on the crate. */
function wedgeLevel(direction) {
  const level = structuredClone(fixture), mirror = x => direction > 0 ? x : level.width - x
  level.props = [{ kind: 'box', x: mirror(400), y: 920, size: 120 }, { kind: 'ball', x: mirror(510), y: 920, size: 100 }]
  level.entrance = { x: mirror(380), y: 800 }
  if (direction < 0) { level.goal.x = mirror(level.goal.x); level.goal.flipX = true }
  return parseLevel(level)
}

for (const dt of [STEP, 1 / 30]) for (const direction of [-1, 1]) {
  test(`pressing into the gap between a crate and a ball keeps the feet on the ball, direction ${direction}, ${Math.round(1 / dt)} Hz`, () => {
    const level = wedgeLevel(direction), run = createRun(level), p = run.player, edge = 460 * direction + (direction < 0 ? level.width : 0)
    assert.deepEqual(levelProblems(level).filter(problem => !/Entrance door/.test(problem)), [])
    // Walk off the crate onto the ball's shoulder at a gentle pace, settle there, then press back toward the crate.
    let time = 0, onBall = false
    for (; time < 2 && !onBall; time += dt) {
      stepRun(run, { ...NEUTRAL_INPUT, move: (p.x - edge) * direction < 2 ? .35 * direction : 0 }, dt)
      onBall = p.grounded && p.y > 820
    }
    assert.ok(onBall, 'the player stands on the ball beside the crate')
    for (let t = 0; t < .5; t += dt) stepRun(run, NEUTRAL_INPUT, dt)
    const ballStart = run.props[1].x
    let wedged = 0, settled = 0, previous = null
    for (let t = 0; t < 1.2 && !p.hang; t += dt) {
      stepRun(run, { ...NEUTRAL_INPUT, move: -direction }, dt)
      if (!p.wallBrace?.active || p.grounded) { previous = null; continue }
      wedged++
      const pose = athletePose(p)
      // Before the fix, an airborne brace took the rig between the ball's contacts: both feet climbed the crate
      // 13 and 17 units above the body and the hips swung out over the ball.
      if ((p.wallBrace.amount ?? 0) < .5) { previous = null; continue }
      settled++
      for (const leg of [pose.frontLeg, pose.backLeg]) assert.ok(leg.end[1] > -9, `a foot stays down on the ball (${leg.end[1].toFixed(1)}) at ${t.toFixed(3)} s`)
      assert.ok(Math.abs(pose.hip[0]) < 9, `the hips stay over the feet (${pose.hip[0].toFixed(1)}) at ${t.toFixed(3)} s`)
      assert.ok((p.sliding?.amount ?? 0) > .3, `the slip pose holds between contacts (${p.sliding?.amount}) at ${t.toFixed(3)} s`)
      // Ticks that touch the ball and ticks between its contacts draw the same stance, without a jolt.
      if (previous) assert.ok(Math.hypot(pose.hip[0] - previous[0], pose.hip[1] - previous[1]) < 2.5, `the hips hold steady at ${t.toFixed(3)} s`)
      previous = pose.hip
    }
    assert.ok(wedged * dt > .3 && settled > 0, 'the route wedges the body in the gap')
    assert.ok((run.props[1].x - ballStart) * direction > 5, 'the wedged body rolls the ball away')
  })
}
