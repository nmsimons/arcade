import { SITUATIONS, runTrial, scrimmages, summarize } from '../benchmarks/bumperBall.mjs'

function simulate() {
  const start = performance.now()
  const situations = SITUATIONS.map(fixture => runTrial(fixture))
  const matches = scrimmages().map(fixture => runTrial(fixture, { opponent: true }))
  const elapsed = performance.now() - start
  // Trial time is rounded to 0.01 s, less than one 60 Hz tick.
  const ticks = [...situations, ...matches].reduce((sum, result) => sum + Math.round(result.seconds * 60), 0)
  return { situations, matches, ticks, usPerTick: 1000 * elapsed / ticks }
}

const { situations, matches, ticks } = simulate()
console.table(situations)
console.log('Fixed situations:', summarize(situations))
console.log('Seeded trials against ball-chasing opponent:', summarize(matches))
if (process.argv.includes('--timing')) {
  const samples = Array.from({ length: 5 }, () => simulate().usPerTick).sort((a, b) => a - b)
  console.log(`Median of 5 warmed runs, ${ticks} ticks per run: ${samples[2].toFixed(2)} µs/tick`)
}
