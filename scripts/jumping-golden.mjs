import { existsSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { CHECKPOINT, GOLDEN, KINDS, PROJECTION_VERSION, traceInputs, compareTrace, goldenScripts, loadGame, mathFingerprint, missingGolden, readGolden, runTraces, traceScript } from '../tests/helpers/jumping-golden.mjs'

// Golden traces for Untitled Jumping Game (see tests/helpers/jumping-golden.mjs).
//
//   node scripts/jumping-golden.mjs                      check every trace
//   node scripts/jumping-golden.mjs --only Tower         check traces whose key contains "Tower"
//   node scripts/jumping-golden.mjs --write --note 'why' record every kind
//   node scripts/jumping-golden.mjs --write --kinds pose --note 'why'   record only the pose hashes
//   node scripts/jumping-golden.mjs --print 'Tower.jump-level.json|runner' --kinds physics --from 600 --to 720
//       print per-tick values. Run it in two checkouts, or with --source, and diff
//       the output to find the first changed tick and field.
//   --source <checkout>  replay another checkout's game code with these scripts
//   --cadence off|frame  animate never, or once per two steps; physics must not change
//
// Physics hashes must not be re-recorded for a change that claims to preserve
// behaviour. Record a kind only when its change is intended, and say so.
//
// Hashes hold only for the math library that recorded them (arm64 and x64
// differ), so checking and recording use the set matching this process.

const args = process.argv.slice(2)
const option = name => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1] }
const kinds = option('--kinds')?.split(',') ?? KINDS
for (const kind of kinds) if (!KINDS.includes(kind)) throw new Error(`Unknown kind ${kind}; expected ${KINDS.join(', ')}`)
const source = option('--source'), only = option('--only'), print = option('--print'), cadence = option('--cadence')
if (cadence && kinds.includes('pose')) throw new Error('--cadence other than tick changes poses; pass --kinds physics')

if (print) {
  const game = await loadGame(source), entry = goldenScripts(await loadGame()).find(candidate => candidate.key === print)
  if (!entry) throw new Error(`No trace ${print}`)
  const from = Number(option('--from') ?? 0), to = Number(option('--to') ?? Infinity)
  traceScript(game, entry.url, entry.script, { kinds, cadence, onTick(tick, values) {
    if (tick >= from && tick <= to) for (const kind of kinds) if (values[kind] !== undefined) console.log(`${tick} ${kind} ${values[kind]}`)
  } })
  process.exit(0)
}

const scripts = new Map(goldenScripts(await loadGame()).map(entry => [entry.key, entry]))
const keys = [...scripts.keys()].filter(key => !only || key.includes(only))
if (!keys.length) throw new Error('No matching scripts')
if (args.includes('--write') && (source || cadence || !option('--note')?.trim())) {
  throw new Error('Record the current checkout at tick cadence and explain the change with --note')
}
const started = performance.now()
const results = await runTraces({ keys, kinds, source, cadence, jobs: option('--jobs') && Number(option('--jobs')) })
const seconds = ((performance.now() - started) / 1000).toFixed(1)

const math = mathFingerprint()
if (args.includes('--write')) {
  // A new math library gets a file named for its CPU, or for its platform and
  // CPU when another library already has that name.
  const golden = readGolden(math) ?? { name: [`${process.arch}.json`, `${process.platform}-${process.arch}.json`].find(name => !existsSync(new URL(name, GOLDEN))), traces: {} }
  if (!golden.name) throw new Error('No available file name for this math library')
  if (golden.version && golden.version !== PROJECTION_VERSION) throw new Error('Migrate the projection version explicitly')
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'src/games/jumping'], { encoding: 'utf8' }).trim() !== ''
  const record = { revision, dirty, note: option('--note') }
  const records = golden.records ?? []
  const id = records.push(record) - 1
  for (const { key, ...result } of results) {
    const previous = golden.traces[key]
    const inputs = traceInputs(scripts.get(key))
    if (KINDS.some(kind => !kinds.includes(kind)) && (!previous || previous.inputs.input !== inputs.input
      || previous.inputs.level !== inputs.level || previous.ticks !== result.ticks || previous.finished !== result.finished)) {
      throw new Error(`Cannot mix projections for different inputs or durations on ${key}`)
    }
    const sources = Object.fromEntries(KINDS.map(kind => [kind, kinds.includes(kind) ? id : previous.sources[kind]]))
    golden.traces[key] = { inputs, sources, ticks: result.ticks, finished: result.finished,
      ...Object.fromEntries(KINDS.map(kind => [kind, kinds.includes(kind) ? result[kind] : previous[kind]])) }
  }
  for (const key of Object.keys(golden.traces)) if (!scripts.has(key)) delete golden.traces[key]
  for (const key of scripts.keys()) if (!golden.traces[key]) throw new Error(`No trace recorded for ${key}`)
  const ordered = Object.fromEntries(Object.keys(golden.traces).sort().map(key => [key, golden.traces[key]]))
  writeFileSync(new URL(golden.name, GOLDEN), `${JSON.stringify({ version: PROJECTION_VERSION, checkpoint: CHECKPOINT, math, cpu: process.arch, records, traces: ordered }, null, 1)}\n`)
  console.log(`Recorded ${kinds.join(', ')} for ${results.length} traces in ${golden.name} in ${seconds} s (${revision}).`)
  process.exit(0)
}

const golden = readGolden(math)
if (!golden) { console.log(missingGolden(math)); process.exit(1) }
let failures = 0
for (const { key, ...result } of results) {
  const expected = golden.traces[key]
  const inputs = traceInputs(scripts.get(key))
  const problem = !expected ? 'no recorded trace' : golden.version !== PROJECTION_VERSION ? 'different projection version'
    : expected.inputs.input !== inputs.input || expected.inputs.level !== inputs.level ? 'different inputs' : compareTrace(expected, result, kinds)
  if (problem) { failures++; console.log(`✗ ${key}: ${problem}`) }
}
console.log(`${results.length - failures}/${results.length} traces match (${kinds.join(', ')}) in ${golden.name}, in ${seconds} s.`)
process.exit(failures ? 1 : 0)
