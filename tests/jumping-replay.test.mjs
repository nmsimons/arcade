import assert from 'node:assert/strict'
import test from 'node:test'
import { goldenScripts, loadGame, physicsProjection, stateProjection } from './helpers/jumping-golden.mjs'
import { firstPhysicsDifference } from './helpers/jumping-replay-diff.mjs'

const game = await loadGame()

test('paired replay identifies the first tick and field of a one-step change', () => {
  const entry = { ...goldenScripts(game)[0], script: [{ frames: 5, input: {} }] }
  let step = -1
  const changed = { ...game, stepRun(run, ...args) {
    game.stepRun(run, ...args)
    if (step++ === 2) run.player.x += .01
  } }
  assert.equal(firstPhysicsDifference(game, game, entry), null)
  assert.match(firstPhysicsDifference(game, changed, entry), /^tick 2: player\.x changed/)
})

test('the state projection distinguishes sets of equal size', () => {
  const project = value => stateProjection({ ids: new Set([value]) }, new WeakSet())
  assert.notEqual(project('a'), project('b'))
})

test('the physics projection distinguishes different tools removed from the prop list', () => {
  const run = game.createRun(game.blankTrial())
  const tools = [{}, {}]
  const project = held => {
    run.gadgets.held = held
    return physicsProjection(run, tools)
  }
  assert.notDeepEqual(project(tools[0]), project(tools[1]))
  assert.notDeepEqual(project(tools[0]), project(null))
})
