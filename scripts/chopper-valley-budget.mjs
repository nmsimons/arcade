// node scripts/chopper-valley-budget.mjs [--write --note 'why'] [--json FILE]
// Count the geometry of every fixed scene without a GPU and hold it to the
// recorded baseline. See docs/chopper-valley-performance.md before --write.
import { readFileSync, writeFileSync } from 'node:fs'
import { countBudget, display, openGame } from './chopper-valley/countGeometry.mjs'
import { limit, overBudget, record } from './chopper-valley/budget.mjs'

const file = new URL('../tests/fixtures/chopper-valley-geometry-budget.json', import.meta.url)
const option = name => {
  const i = process.argv.indexOf('--' + name)
  return i < 0 ? undefined : process.argv[i + 1]
}
const write = process.argv.includes('--write'), note = option('note')
if (write && (!note || note.startsWith('--'))) throw Error("Say why the baseline is moving: --write --note 'reason'")

const game = await openGame(), now = {}, full = {}
for (const [set, list] of Object.entries(game.scenes)) {
  full[set] = countBudget(game, list)
  now[set] = record(full[set])
}
if (option('json')) writeFileSync(option('json'), JSON.stringify(full, null, 1))
let baseline
try { baseline = JSON.parse(readFileSync(file, 'utf8')) } catch (error) { if (error.code !== 'ENOENT' || !write) throw error }

const rows = []
for (const [set, { scenes }] of Object.entries(now)) for (const [name, r] of Object.entries(scenes)) {
  const b = baseline?.sets[set]?.scenes[name]
  rows.push({ set, scene: name, median: r.triangles.median, peak: r.triangles.peak, baseline: b?.triangles.peak,
    change: b ? ((r.triangles.peak / b.triangles.peak - 1) * 100).toFixed(1) + '%' : 'new', calls: r.calls, fallback: r.fallbackCalls })
}
console.table(rows)
if (write) {
  const notes = [...baseline?.notes ?? [], { date: new Date().toISOString().slice(0, 10), note }]
  writeFileSync(file, JSON.stringify({ about: 'Written by scripts/chopper-valley-budget.mjs. Do not edit by hand.', limit, display, notes, sets: now }, null, 1) + '\n')
  console.log('Recorded a new baseline.')
} else {
  const failures = Object.entries(now).flatMap(([set, r]) => overBudget(baseline.sets[set], r))
  for (const f of failures) console.error(f.message)
  if (failures.length) process.exitCode = 1
  else console.log('Every scene is within its budget.')
}
