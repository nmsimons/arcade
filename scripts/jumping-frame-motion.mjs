// How evenly the drawn player moves from frame to frame, with and without render interpolation (renderBlend.ts),
// at several display rates. It drives real runs through the game loop's arithmetic (a 1/120 s fixed step and an
// accumulator) with seeded frame times, and measures the drawn player's travel on each frame while the simulated
// player moves at a steady speed. Even motion travels the same distance every frame at a fixed refresh rate.
//
//   node scripts/jumping-frame-motion.mjs [--jitter 0.3] [--routes 4] [--ticks 1800]
//
// `--jitter` is the frame timestamp noise in milliseconds (default 0.3). Variable refresh (vrr) draws frames
// 7 to 14 ms apart, presented as they arrive; the fixed rates are presented on their own vsync interval.
import { readFileSync } from 'node:fs'
import { goldenScripts, loadGame } from '../tests/helpers/jumping-golden.mjs'
import { RenderBlend } from '../src/games/jumping/renderBlend.ts'

const args = process.argv.slice(2)
const option = (name, fallback) => { const at = args.indexOf(`--${name}`); return at < 0 ? fallback : Number(args[at + 1]) }
const jitter = option('jitter', .3) / 1000, routeCount = option('routes', 4), tickLimit = option('ticks', 1800)
const game = await loadGame(), STEP = game.STEP
const routes = goldenScripts(game).filter(entry => entry.key.endsWith('|medal-route')).slice(0, routeCount)

function random(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
}
const RATES = { '60 Hz': 60, '120 Hz': 120, '144 Hz': 144, '75 Hz': 75, '165 Hz': 165, vrr: null }
function frameInterval(rate, next) {
  return rate ? 1 / rate + (next() * 2 - 1) * jitter : .007 + next() * .007
}

/** Per-frame drawn travel, over frames where the simulated player held a steady horizontal speed. */
function measure(entry, rate, interpolate) {
  const run = game.createRun(game.parseLevel(JSON.parse(readFileSync(new URL(entry.url), 'utf8'))))
  game.stepRun(run, game.NEUTRAL_INPUT, game.entranceDuration(run.entrance))
  const inputs = entry.script.flatMap(({ frames, input }) => Array.from({ length: frames }, () => ({ ...game.NEUTRAL_INPUT, ...input }))).slice(0, tickLimit)
  const blend = new RenderBlend(), next = random(11), samples = []
  let accumulator = 0, steps = 0, tick = 0, lastX = null, lastVx = run.player.vx
  while (tick < inputs.length && !run.finished) {
    const dt = frameInterval(rate, next)
    accumulator += dt
    while (accumulator >= STEP && tick < inputs.length && !run.finished) { game.stepRun(run, inputs[tick++]); steps++; accumulator -= STEP }
    if (interpolate) { blend.capture(run, run, steps); blend.apply(run, steps - 1 + accumulator / STEP) }
    const x = run.player.x
    if (interpolate) blend.restore()
    const vx = run.player.vx
    // Steady motion: moving, on the same speed (within 2%) as the frame before. Presented on the display's own
    // interval at a fixed rate, and as it arrives under variable refresh.
    if (lastX !== null && Math.abs(vx) > 60 && Math.abs(vx - lastVx) < Math.abs(vx) * .02 && run.player.grounded)
      samples.push((x - lastX) / (rate ? 1 / rate : dt) / vx)
    lastX = x; lastVx = vx
  }
  return samples
}

const stats = values => {
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length)
  const sorted = values.toSorted((a, b) => a - b), pick = q => sorted[Math.floor((sorted.length - 1) * q)]
  return { frames: values.length, mean, sd, stalls: values.filter(v => Math.abs(v) < .05).length / values.length, p5: pick(.05), p95: pick(.95) }
}
console.log(`Drawn speed per frame as a share of the player's speed, steady running on ${routes.length} medal routes, ${(jitter * 1000).toFixed(1)} ms timestamp noise`)
console.log('rate'.padEnd(8), 'mode'.padEnd(13), 'frames'.padStart(7), '  mean', '    sd', '  stalls', '   p5', '   p95')
for (const [name, rate] of Object.entries(RATES)) for (const interpolate of [false, true]) {
  const s = stats(routes.flatMap(entry => measure(entry, rate, interpolate)))
  console.log(name.padEnd(8), (interpolate ? 'interpolated' : 'steps').padEnd(13), String(s.frames).padStart(7),
    s.mean.toFixed(3).padStart(6), s.sd.toFixed(3).padStart(6), `${(s.stalls * 100).toFixed(1)}%`.padStart(8), s.p5.toFixed(2).padStart(5), s.p95.toFixed(2).padStart(6))
}
