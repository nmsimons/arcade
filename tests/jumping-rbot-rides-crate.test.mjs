import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

// A crate pushed with an Rbot standing on it was pushed out from under its feet: the body stayed where it was over
// the floor and slid off the back. It rides the crate, as the player does (propPhysics.ts).
test('an Rbot standing on a crate rides it when the crate is pushed', () => {
  const file = blankTrial(); file.goal.x = 1750; file.entrance.x = 500
  file.props = [{ kind: 'box', x: 620, y: 880, size: 80 }]
  file.robots = [{ kind: 'repulsor', x: 620, y: 840, left: 26, right: 1774 }]
  const run = createRun(file), crate = run.props[0], robot = run.robots[0]
  const riding = () => robot.actor?.grounded && robot.actor.contacts?.support?.collider.prop === crate
  for (let frame = 0; frame < 30; frame++) stepRun(run, NEUTRAL_INPUT)
  assert.ok(riding(), 'Rbot stands on the crate')
  const from = crate.x, offset = robot.actor.x - crate.x
  let carried = 0
  // It rides for as long as it chooses to stand there: an awake Rbot soon jumps down after the player.
  for (let frame = 0; frame < 110 && riding(); frame++) {
    stepRun(run, { ...NEUTRAL_INPUT, move: 1 })
    if (!riding()) break
    carried = crate.x - from
    assert.ok(Math.abs(robot.actor.x - crate.x - offset) < 1, `frame ${frame}: the crate has gone ${carried.toFixed(1)}, Rbot is ${(robot.actor.x - crate.x - offset).toFixed(1)} off its place on it`)
    assert.equal(robot.x, robot.actor.x)
  }
  assert.ok(carried > 25, `the crate was pushed ${carried.toFixed(1)} with Rbot on it`)
})
