import test from 'node:test'
import assert from 'node:assert/strict'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { readBuiltinLevel } from './helpers/jumping-builtin-levels.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'
import { wiredDoorsOpen } from '../src/games/jumping/facility.ts'
import { captureAreaState, levelFingerprint, restoreAreaState } from '../src/games/jumping/areaState.ts'

const hall = parseLevel(readBuiltinLevel('facility-water'))
const fresh = () => {
  const run = createRun(hall)
  run.hub.open = wiredDoorsOpen(hall, { grade: () => null, complete: () => false })
  return run
}
const left = { move: -1 }, right = { move: 1 }, up = { climb: true }, hop = { ...right, jump: true }
function play(run, ...steps) {
  for (const [frames, input] of steps) {
    const controls = { ...NEUTRAL_INPUT, ...input }
    for (let i = 0; i < frames; i++) stepRun(run, controls)
  }
}
const west = [[105, right], [30], [410, up]]
const east = [[270, right], [60], [410, up]]
const gallery = [[110, right], [30], [410, up]]
const topLeft = [...west, [108, left], [30], [410, up]]

test('any Puzzles course can be played first without powering the bridge', () => {
  const routes = [
    [[50, right]],
    [...west, [55, left]],
    [...topLeft, [56, right]],
    [...east, ...gallery, [83, left]],
    [...east, [29, right]],
    [[297, right]],
  ]
  for (const [i, route] of routes.entries()) {
    const run = fresh()
    play(run, ...route, [30], [1, up])
    assert.equal(run.forceFields[0].active, false)
    assert.equal(run.hub.departure?.door.id, hall.courseDoors[i].id, 'door ' + (i + 1))
  }
})

test('either switch pattern makes the face smile and supports a crossing between the galleries', () => {
  for (const middle of [false, true]) {
    const run = fresh()
    if (middle) {
      // Land on the middle toggle alone, then leap for the right ledge.
      play(run, [65, right], [18, hop], [106, right], [60], [17, right], [40, hop], [58, right], [180, up])
    } else {
      // Step on both outer toggles, jumping over the middle. Take the ladder.
      play(run, [170, right], [30])
      assert.ok(run.switchStates.get('left-eye') && !run.switchStates.get('right-eye'))
      assert.equal(run.forceFields[0].active, false)
      play(run, [55, hop], [115, right], [30], [410, up])
    }
    assert.deepEqual(run.triggers.map(t => t.active), [!middle, middle, !middle])
    assert.equal(run.switchStates.get('smile'), true)
    assert.equal(run.forceFields[0].active, true)
    const saved = captureAreaState(run, levelFingerprint(hall))
    const restored = fresh()
    assert.ok(restoreAreaState(restored, saved))
    assert.equal(restored.forceFields[0].active, true)
    play(run, [middle ? 124 : 110, right], [30], [410, up], [326, left], [30], [1, up])
    assert.equal(run.hub.departure?.door.id, hall.courseDoors[2].id)
  }
})

test('falling between the galleries still leaves a clear way back to the concourse', () => {
  const run = fresh()
  play(run, ...topLeft, [213, right], [100])
  assert.equal(run.player.y, hall.floor)
  play(run, [149, right], [25], [1, up])
  assert.equal(run.hub.departure?.door.to, 'facility-concourse')
})
