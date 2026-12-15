// The 3D renderer's performance pass (docs/jumping-3d-renderer.md, section 10, stage 5): every room of the stage at
// every size, on today's WebGL renderer and the 3D renderer, interleaved, from one production build, written to one
// folder with a summary to send back.
//
//   node scripts/profile-3d-rooms.mjs [options]
//     --rooms escapade,Tower    Level files (without .jump-level.json) to measure. Default: the stage's thirteen.
//     --sizes 1280x800@1.5,...  CSS viewports and device pixel ratios. Default: 1280x800@1.5, 1600x900@2, 1920x1080@2 (4K).
//     --episodes 3              Timed episodes per renderer, room section and size (default 3).
//     --sections auto:2         Start points along each room (default auto:2; a facility area has one, its door).
//     --seconds 8               Measured play per episode (default 8).
//     --browser msedge          Playwright's browser channel (default msedge; chrome on a machine without Edge).
//     --headed                  A visible browser window in place of headless.
//     --bundle <dir>            Measure a bundle built earlier (profile-jumping-level.mjs --build <dir>) in place of building one.
//     --out <dir>  Results folder (default .local/perf/3d-rooms-<time>).
//
// Each room runs scripts/profile-jumping-level.mjs with both renderers on the one bundle, a traced episode per section
// and renderer at the largest size (GPU process busy share, garbage per frame, draw calls, triangles, uploads, GPU
// memory), and writes its report.json in a folder of its own. summary.json and summary.md compare the renderers.
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] }

/** The stage's rooms: most lamps, largest, most loose things, water, the hubs, and a day room with shafts and a lamp. */
const ROOMS = [
  ['escapade', 'Escapade'], ['exit1', 'Spelunk (Exit I)'], ['fulltilt', 'Full Tilt'], ['world1', 'World I'], ['Spelunk3', 'Spelunk III'],
  ['Balls', 'Balls'], ['Quarantine', 'Quarantine'], ['eva', 'EVA'], ['Locks', 'Locks'], ['Waterline2', 'Waterline II'],
  ['Concourse', 'Concourse'], ['Assessment', 'Assessment wing'], ['Tower', 'Tower'],
]
const wanted = option('rooms')?.split(',')
const rooms = wanted ? wanted.map(file => ROOMS.find(([f]) => f === file) ?? [file, file]) : ROOMS
const sizes = option('sizes', '1280x800@1.5,1600x900@2,1920x1080@2')
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const out = resolve(option('out', join('.local', 'perf', `3d-rooms-${stamp}`)))
await mkdir(out, { recursive: true })
const profiler = resolve('scripts', 'profile-jumping-level.mjs')

/** Runs the profiler with these arguments, its output shown and kept in `log`. */
function run(list, log) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [profiler, ...list], { stdio: ['ignore', 'pipe', 'pipe'] })
    const keep = chunk => { process.stdout.write(chunk); log.push(chunk.toString()) }
    child.stdout.on('data', keep); child.stderr.on('data', keep)
    child.on('error', fail)
    child.on('close', code => code === 0 ? done() : fail(new Error(`The profiler stopped with code ${code}`)))
  })
}

const given = option('bundle'), bundle = given ? resolve(given) : join(out, 'bundle'), log = []
if (given) console.log(`Measuring the bundle in ${bundle}`)
else { console.log(`Building one production bundle with the 3D switch into ${bundle}`); await run(['--build', bundle], log) }

const results = []
for (const [file, name] of rooms) {
  console.log(`\n${name} (${file}.jump-level.json)`)
  const folder = join(out, file)
  try {
    await run([`${file}.jump-level.json`, '--bundle', `webgl=${bundle}`, '--bundle', `3d=${bundle}`, '--renderer', '3d=3d',
      '--sizes', sizes, '--episodes', option('episodes', '3'), '--sections', option('sections', 'auto:2'), '--seconds', option('seconds', '8'),
      '--browser', option('browser', 'msedge'), ...(args.includes('--headed') ? ['--headed'] : []), '--trace', '--out', folder], log)
    results.push({ file, name, report: JSON.parse(await readFile(join(folder, 'report.json'), 'utf8')) })
  } catch (error) {
    console.error(`${name}: ${error.message}`)
    results.push({ file, name, error: error.message })
  }
}
await writeFile(join(out, 'profile.log'), log.join(''))

const median = values => { const s = values.filter(v => typeof v === 'number').toSorted((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null }
const ratio = (a, b) => a && b ? +(b / a).toFixed(2) : null
const total = values => values.reduce((sum, value) => sum + (value ?? 0), 0)
const summary = { browser: results.find(r => r.report)?.report.browser, gpu: results.find(r => r.report)?.report.gpu, commit: results.find(r => r.report)?.report.commit, sizes: sizes.split(','), rooms: [] }
for (const { file, name, report, error } of results) {
  if (!report) { summary.rooms.push({ file, name, error }); continue }
  const room = { file, name, sizes: {}, traced: {} }
  for (const size of summary.sizes) {
    const row = {}
    for (const renderer of ['webgl', '3d']) {
      const runs = report.results.filter(r => r.bundle === renderer && r.size === size)
      row[renderer] = {
        fps: median(runs.map(r => r.fps)), cpuP50: median(runs.map(r => r.frameCpuMs.p50)), cpuP95: median(runs.map(r => r.frameCpuMs.p95)),
        cpuP99: median(runs.map(r => r.frameCpuMs.p99)), missed: median(runs.map(r => r.missedFrames)), entryHitchMs: median(runs.map(r => r.entryHitchMs)), loadMs: median(runs.map(r => r.loadMs)),
        backing: [...new Set(runs.map(r => r.backing))].join(' | '), errors: [...new Set(runs.flatMap(r => r.errors))],
        // Who drew the measured frames (profile-frame-owner.mjs), summed over the episodes.
        frames: total(runs.map(r => r.rendered?.frames)), framesBy3d: total(runs.map(r => r.rendered?.by3d)), framesByToday: total(runs.map(r => r.rendered?.byToday)), framesByNeither: total(runs.map(r => r.rendered?.byNeither)),
      }
    }
    row.cpuP50Ratio = ratio(row.webgl.cpuP50, row['3d'].cpuP50)
    room.sizes[size] = row
  }
  for (const renderer of ['webgl', '3d']) {
    const traces = report.threads.filter(t => t.variant === renderer)
    room.traced[renderer] = {
      size: traces[0]?.size, gpuProcessBusyPercent: median(traces.map(t => t.gpuProcessBusyPercent)), garbageKBPerFrame: median(traces.map(t => t.garbageKBPerFrame)),
      drawCallsPerFrame: median(traces.map(t => t.webgl?.drawCallsPerFrame)), trianglesPerFrame: median(traces.map(t => t.webgl?.trianglesPerFrame)),
      uploadKBPerFrame: median(traces.map(t => t.webgl?.uploadKBPerFrame)), gpuMemoryMB: median(traces.map(t => t.webgl?.gpuMemoryMB)),
      gcPercent: median(traces.map(t => t.gc?.gcPercent)), gcWorstMs: median(traces.map(t => t.gc ? Math.max(t.gc.minorWorstMs, t.gc.majorWorstMs) : undefined)),
    }
  }
  summary.rooms.push(room)
}
const lines = [`# 3D renderer performance pass`, '', `Browser ${summary.browser}, GPU ${summary.gpu}, commit ${summary.commit}.`, '',
  'Main thread frame time (ms, median of episodes) and frame rate, today\'s WebGL against 3D. The bar on the reference laptop at 1280x800@1.5:',
  '58 fps or better, the GPU process under 60% busy, main thread no higher than today\'s.', '',
  '| Room | Size | fps (today / 3D) | p50 | p95 | p99 | missed | entry hitch | load ms |', '|---|---|---|---|---|---|---|---|---|']
const pair = (row, key) => `${row.webgl[key] ?? '-'} / ${row['3d'][key] ?? '-'}`
for (const room of summary.rooms) {
  if (room.error) { lines.push(`| ${room.name} | failed: ${room.error} | | | | | | | |`); continue }
  for (const [size, row] of Object.entries(room.sizes))
    lines.push(`| ${room.name} | ${size} | ${pair(row, 'fps')} | ${pair(row, 'cpuP50')} | ${pair(row, 'cpuP95')} | ${pair(row, 'cpuP99')} | ${pair(row, 'missed')} | ${pair(row, 'entryHitchMs')} | ${pair(row, 'loadMs')} |`)
}
lines.push('', 'Traced at the largest size (today / 3D):', '', '| Room | GPU process busy % | garbage KB/frame | GC % of time | longest GC ms | draw calls | triangles | uploads KB/frame | GPU memory MB |', '|---|---|---|---|---|---|---|---|---|')
const tracedPair = (room, key) => `${room.traced.webgl[key] ?? '-'} / ${room.traced['3d'][key] ?? '-'}`
for (const room of summary.rooms) if (!room.error)
  lines.push(`| ${room.name} | ${tracedPair(room, 'gpuProcessBusyPercent')} | ${tracedPair(room, 'garbageKBPerFrame')} | ${tracedPair(room, 'gcPercent')} | ${tracedPair(room, 'gcWorstMs')} | ${tracedPair(room, 'drawCallsPerFrame')} | ${tracedPair(room, 'trianglesPerFrame')} | ${tracedPair(room, 'uploadKBPerFrame')} | ${tracedPair(room, 'gpuMemoryMB')} |`)
// Who drew: the profiler refuses a 3D episode with a frame that was not the 3D renderer's, so a room listed here passed.
const drew = { frames: 0, by3d: 0, todayFrames: 0, byToday: 0, byCanvas: 0 }
for (const room of summary.rooms) for (const row of Object.values(room.sizes ?? {})) {
  drew.frames += row['3d'].frames; drew.by3d += row['3d'].framesBy3d
  drew.todayFrames += row.webgl.frames; drew.byToday += row.webgl.framesByToday; drew.byCanvas += row.webgl.framesByNeither
}
summary.drew = drew
lines.push('', `Who drew the timed frames, counted a frame at a time: the 3D renderer drew ${drew.by3d} of the ${drew.frames} measured as 3D; `
  + `of the ${drew.todayFrames} measured as today's, its WebGL renderer drew ${drew.byToday} and Canvas ${drew.byCanvas}.`)
await writeFile(join(out, 'summary.json'), JSON.stringify(summary, null, 1) + '\n')
await writeFile(join(out, 'summary.md'), lines.join('\n') + '\n')
console.log(`\nSummary: ${join(out, 'summary.md')}`)
