import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { firstPhysicsDifference } from './helpers/jumping-replay-diff.mjs'
import { CHECKPOINT, KINDS, PROJECTION_VERSION, traceInputs, compareTrace, goldenScripts, goldenSets, loadGame, missingGolden, readGolden, runTraces } from './helpers/jumping-golden.mjs'

// Fixed input scripts on every built-in level must reproduce their recorded
// physics, state and pose hashes bit for bit. To find a divergence, run
// `node scripts/jumping-golden.mjs --only <level>` and then `--print` the trace.
// Re-record a kind only for an intended change to it; physics hashes are never
// re-recorded for a change that claims to preserve behaviour.
//
// Hashes hold only for the math library that recorded them (see the helper), so
// the replay is skipped on a CPU with no recorded set, such as CI's Linux x64.
// There, physics with animation off is compared with this machine's own run.
// CI's unit-test jobs set SKIP_UJG_GOLDEN, and a separate job runs this file.
const golden = readGolden(), game = await loadGame()
const scripts = goldenScripts(game), sets = goldenSets()
if (process.env.REQUIRE_UJG_GOLDEN && !golden) throw new Error(missingGolden())
const skipped = process.env.SKIP_UJG_GOLDEN ? 'CI replays golden traces in its own job' : null

test('every built-in level and medal route has a recorded golden trace', () => {
  const catalog = JSON.parse(readFileSync(new URL('index.json', game.levelsRoot)))
  for (const profile of ['runner', 'climber']) {
    const files = scripts.filter(entry => !entry.file.startsWith('fixture:') && entry.key.endsWith('|' + profile)).map(entry => entry.file)
    assert.deepEqual(files.sort(), [...catalog.levels].sort(), `all courses and hubs have a ${profile} replay`)
  }
  const inputs = new Map(scripts.map(entry => [entry.key, traceInputs(entry)]))
  assert.equal(inputs.size, scripts.length, 'unique replay keys')
  assert.ok(scripts.filter(entry => entry.file.startsWith('fixture:')).length >= 60, 'mechanism fixtures are included')
  assert.ok(sets.length, 'a golden set is recorded')
  for (const set of sets) {
    assert.equal(set.version, PROJECTION_VERSION)
    assert.equal(set.checkpoint, CHECKPOINT)
    assert.deepEqual(scripts.map(entry => entry.key).sort(), Object.keys(set.traces).sort(), `${set.name} covers every script`)
    for (const [key, trace] of Object.entries(set.traces)) {
      assert.deepEqual(trace.inputs, inputs.get(key), `${key} level or controls changed`)
      for (const kind of KINDS) {
        const source = set.records[trace.sources[kind]]
        assert.match(source.revision, /^[a-f0-9]{40}$/)
        assert.ok(source.note.trim())
        assert.equal(trace[kind].length, Math.ceil(trace.ticks / CHECKPOINT))
      }
      if (key.endsWith('|medal-route')) assert.equal(trace.finished, true, `${key} must still complete its level in ${set.name}`)
    }
  }
})

// One run at the default cadence serves as the replay and as the reference for
// the other cadences.
let tick
const tickRun = () => tick ??= runTraces({ kinds: golden ? KINDS : ['physics'] })
  .then(results => new Map(results.map(({ key, ...result }) => [key, result])))

test('golden traces reproduce their physics, state and pose hashes', { skip: skipped ?? (!golden && missingGolden()) }, async t => {
  for (const [key, result] of await tickRun()) {
    await t.test(key, () => {
      if (key.startsWith('facility-concourse|')) console.log('ConcourseReplay', JSON.stringify({ key, ...result }))
      const problem = compareTrace(golden.traces[key], result)
      assert.equal(problem, null, `${key}: ${problem}. Run node scripts/jumping-golden.mjs --only '${key}' to reproduce.`)
    })
  }
})

// Physics never reads animation, so neither skipping it (headless runs and
// off-screen robots) nor running it once per drawn frame may change motion.
// The game never animates once per frame, so that cadence is checked only
// where hashes are recorded.
for (const cadence of ['off', 'frame']) test(`physics is unchanged when animation runs ${cadence === 'off' ? 'never' : 'once per frame'}`, {
  skip: skipped ?? (cadence === 'frame' && !golden && `${missingGolden()} The game never animates once per frame.`),
}, async () => {
  const reference = await tickRun(), results = await runTraces({ kinds: ['physics'], cadence })
  const problems = results.flatMap(({ key, ...result }) => {
    const problem = compareTrace(reference.get(key), result, ['physics'])
    return problem ? [`${key}: ${problem}`] : []
  })
  assert.deepEqual(problems, [])
})

const base = process.env.UJG_REPLAY_BASE
if (base) test('physics matches the base engine on identical candidate files and inputs', async () => {
  const current = await tickRun()
  const reference = await runTraces({ kinds: ['physics'], source: base })
  for (const expected of reference) {
    const problem = compareTrace(expected, current.get(expected.key), ['physics'])
    if (problem) {
      const entry = scripts.find(script => script.key === expected.key)
      const detail = firstPhysicsDifference(await loadGame(base), game, entry)
      assert.fail(`${entry.key}: ${detail ?? problem}`)
    }
  }
})
