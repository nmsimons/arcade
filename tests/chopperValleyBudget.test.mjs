import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { countScenes, display, openGame } from '../scripts/chopper-valley/countGeometry.mjs'
import { limit, overBudget, record } from '../scripts/chopper-valley/budget.mjs'

// Counts come from the renderer itself with a stub in place of WebGL, so they
// are the same on every machine. Timing is left to the benchmark.
const baseline = JSON.parse(readFileSync(new URL('./fixtures/chopper-valley-geometry-budget.json', import.meta.url), 'utf8'))
const game = await openGame()
const help = '\nIf the growth is intended, see "Changing a budget" in docs/chopper-valley-performance.md.'

for (const set of ['standard', 'summer']) test(`every ${set} Chopper Valley scene stays within 25% of its recorded geometry`, () => {
  assert.deepEqual(baseline.display, display)
  assert.deepEqual(Object.keys(baseline.sets[set].scenes).sort(), game.scenes[set].map(s => s.name).sort())
  const counted = countScenes(game, game.scenes[set])
  const failures = overBudget(baseline.sets[set], record(counted))
  assert.ok(!failures.length, '\n' + failures.map(f => f.message).join('\n') + help)
  for (const [build, r] of Object.entries(counted.resources))
    assert.deepEqual(r.leaked, { buffers: 0, textures: 0, programs: 0 }, `the ${build} renderer releases what it made`)
})

test('the same scene counts the same twice', () => {
  const spec = game.scenes.standard.filter(s => s.name === 'Woodland walk')
  assert.deepEqual(countScenes(game, spec, display, 12).results, countScenes(game, spec, display, 12).results)
})

test('growth past a quarter fails and names the scene, the metric, its budget and the count', () => {
  assert.equal(limit, 1.25)
  const first = baseline.sets.standard, copy = () => structuredClone(first)
  assert.deepEqual(overBudget(first, copy()), [])
  const grown = copy(), [name] = Object.keys(grown.scenes), was = first.scenes[name].triangles.peak
  grown.scenes[name].triangles.peak = Math.floor(was * 1.24)
  assert.deepEqual(overBudget(first, grown), [])
  grown.scenes[name].triangles.peak = Math.ceil(was * 1.26)
  const [failure, ...rest] = overBudget(first, grown)
  assert.equal(rest.length, 0)
  assert.equal(failure.scene, name)
  assert.equal(failure.metric, 'peak triangles')
  for (const n of [name, 'peak triangles', Math.ceil(was * 1.26), Math.floor(was * 1.25)])
    assert.ok(failure.message.includes(n.toLocaleString('en-US')), failure.message)
  const added = copy()
  added.scenes['New valley'] = added.scenes[name]
  delete added.scenes.Riverside
  assert.deepEqual(overBudget(first, added).map(f => f.metric), ['baseline', 'baseline'])
})
