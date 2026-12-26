import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { countBudget, countScenes, display, openGame } from '../scripts/chopper-valley/countGeometry.mjs'
import { countingContext } from '../scripts/chopper-valley/countingContext.mjs'
import { meterGeometry, summarise } from '../scripts/chopper-valley/geometryMeter.mjs'
import { limit, overBudget, record } from '../scripts/chopper-valley/budget.mjs'

// Counts come from the renderer itself with a stub in place of WebGL, so they
// are the same on every machine. Timing is left to the benchmark.
const baseline = JSON.parse(readFileSync(new URL('./fixtures/chopper-valley-geometry-budget.json', import.meta.url), 'utf8'))
const game = await openGame()
const help = '\nIf the growth is intended, see "Changing a budget" in docs/chopper-valley-performance.md.'

for (const set of ['standard', 'summer']) test(`every ${set} Chopper Valley scene stays within 25% of its recorded geometry`, () => {
  assert.deepEqual(baseline.display, display)
  assert.deepEqual(Object.keys(baseline.sets[set].scenes).sort(), game.scenes[set].map(s => s.name).sort())
  const counted = countBudget(game, game.scenes[set])
  const failures = overBudget(baseline.sets[set], record(counted))
  assert.ok(!failures.length, '\n' + failures.map(f => f.message).join('\n') + help)
  for (const resources of [counted.resources, counted.fallbackResources])
    for (const [build, r] of Object.entries(resources))
      assert.deepEqual(r.leaked, { buffers: 0, textures: 0, programs: 0 }, `the ${build} renderer releases what it made`)
  if (set === 'standard') {
    const orbit = counted.results['Cabin orbit']
    assert.ok(orbit.fallbackCalls.peak > orbit.calls.peak)
    assert.equal(orbit.fallbackCalls.peak, orbit.ranges.peak)
  }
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

test('the daylight and low-sun cameras make a full turn and keep the original samples', () => {
  for (const name of ['Cabin orbit', 'Canyon turn at 5°']) {
    const find = suffix => game.scenes.standard.find(s => s.name === name + suffix)
    const original = find(' (first 72)')
    assert.equal(game.framesFor(original), 72)
    assert.equal(original.turn, find('').turn)
    for (const spec of [find(''), find(' at dusk')]) {
      const scene = game.stage(spec, 1920, 1080)
      const start = scene.update().rotation
      let end = start
      for (let i = 1; i < game.framesFor(spec); i++) end = scene.update().rotation
      assert.ok(Math.abs(end - start + spec.turn * game.frameTime - 2 * Math.PI) < spec.turn * game.frameTime)
    }
  }
})

test('a pass can peak before the total, or disappear entirely at the scene peak', () => {
  const meter = meterGeometry(countingContext(960, 540))
  const frame = (colour, shadow) => ({
    ...meter.read(), triangles: colour + shadow, passes: {
      colour: { triangles: colour, categories: {} },
      ...(shadow ? { 'shadow 48 m': { triangles: shadow, categories: {} } } : {}),
    },
  })
  const r = summarise([frame(100, 28000), frame(50000, 0)])
  assert.equal(r.peakFrame, 2)
  assert.deepEqual(r.passPeaks['shadow 48 m'], { triangles: 28000, frame: 1 })
  assert.equal(r.passes['shadow 48 m'], undefined)
  const budget = record({ results: { turn: { ...r, fallbackCalls: r.calls } }, resources: {} })
  const changed = structuredClone(budget)
  changed.scenes.turn.passes['shadow 48 m'] = 35001
  assert.deepEqual(overBudget(budget, changed).map(f => f.metric), ['shadow 48 m triangles'])
})

test('fallback calls have an independent budget even if grouped draws and triangles hold steady', () => {
  const first = baseline.sets.standard, changed = structuredClone(first)
  const scene = changed.scenes['Cabin orbit']
  assert.ok(scene.fallbackCalls > scene.calls)
  scene.fallbackCalls = Math.floor(scene.fallbackCalls * limit) + 1
  assert.deepEqual(overBudget(first, changed).map(f => f.metric), ['fallback draw calls'])
})

test('recreating the renderer on one context keeps the evening landscape out of the building count', () => {
  const gl = countingContext(960, 540), meter = meterGeometry(gl)
  function sample(name) {
    const spec = game.scenes.standard.find(s => s.name === name)
    const renderer = game.createRenderer(gl, ...game.rendererFor(spec))
    const scene = game.stage(spec, 1920, 1080)
    meter.frame()
    renderer.draw(scene.flight, scene.update())
    const result = summarise([meter.read()])
    renderer.dispose()
    return result.categories
  }
  const alone = sample('Dusk cruise')
  assert.ok(alone.terrain > 0)
  sample('Riverside')
  assert.deepEqual(sample('Dusk cruise'), alone)
})
