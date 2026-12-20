// Frame timing for one built-in UJG level in hardware Edge, on production bundles, against a frozen copy of
// the level. Built for before/after comparisons: give two bundles and their episodes alternate.
//
//   node scripts/profile-jumping-level.mjs <level file> [options]
//     --build <dir>           Build the current source into <dir> (add --readable for function names) and exit.
//     --bundle <name>=<dir>   A production bundle to measure. Repeat for A/B. Default: build the current source.
//     --snapshot <file>       Frozen level JSON. Default: freeze public/levels/jumping/<level file> into --out.
//     --sections auto[:N]     N valid start points spread along the level (default auto:5), or x:y,x:y,...
//     --dpr 1,1.5             Device pixel ratios (default 1,1.5) at a 1280x800 CSS viewport.
//     --sizes 1280x800@1.5,1920x1080@2  CSS viewports and their device pixel ratios, in place of --dpr.
//     --browser msedge        Playwright's browser channel (default msedge, the reference laptop's; chrome elsewhere).
//     --episodes 3            Episodes per bundle, section and DPR (default 3), alternating bundles.
//     --seconds 8             Measured play per episode (default 8).
//     --cpu-rate 2            Slow the browser main thread by this factor for timed play (default 1, native).
//     --adaptive              Leave adaptive quality on. By default it is off, so resolution never changes mid-run.
//     --skip <name>=<layers>  A variant of the first bundle that leaves those drawing layers out (comma-separated:
//                             lighting, backdrop, gravity, displays, pickups, terrain, ground-cover, terrain-edges,
//                             terrain-texture (flat colour instead of the material pattern),
//                             fields, climbables, athlete, water, effects (impact dust and splashes);
//                             see src/games/jumping/measureLayers.ts). Repeat to
//                             price several layers; variants alternate with the bundles.
//     --renderer <name>=<value>  Draw that bundle or variant with localStorage `jumping:renderer` = value: canvas
//                             for Canvas alone, webgl for the default (WebGL where the GPU runs it), so one build
//                             can be measured on two renderers. `3d` opens the level with `?renderer=3d`, the 3D
//                             renderer (docs/jumping-3d-renderer.md); bundles this script builds carry its switch.
//     --trace                 Add one traced episode per section and variant at the largest size, and report how busy
//                             each browser thread was (the GPU process's included), garbage collected per frame, and
//                             the WebGL work per frame (draw calls, triangles, bytes uploaded, GPU memory held).
//     --gl-calls              With --trace: count every WebGL call per frame, by name (adds overhead to traced episodes).
//     --alloc                Add one allocation-sampled episode per section and variant at the largest size: bytes
//                             allocated per frame (collected or not), and the functions that allocated them.
//     --profile               Add one CPU-profiled episode per section, on the first bundle, for attribution.
//                             Give that bundle readable names: --build <dir> --readable.
//     --headed                A visible browser window, presented to the display at its refresh, in place of headless.
//     --repeat N              A stress case: the level's terrain N times side by side, each copy walled off from the
//                             next and carrying the level's lamps as far as the format allows (MAX_LIGHTS), so most
//                             lamps stand out of the view's reach. Everything else stays in the first copy.
//     --out <dir>             Results folder (default .local/perf/<level>-<time>).
//
// Each episode opens the level with its entrance moved to the section's start, waits for play, then runs
// right with a jump every 0.9 s. Frames are grouped by animation-frame time: frame CPU is the main-thread
// time of all of that frame's callbacks (the game's tick: physics, then drawing). Steady figures exclude the
// first second of input, which is reported separately as the first-input hitch; the longest frame from opening the
// page to the first key press is the entry hitch (shader compiles, scene, mesh and shadow builds). Every measured frame
// is checked for who drew it (profile-frame-owner.mjs, reported as `rendered`): an episode measured as 3D in which any
// frame was not the 3D renderer's is refused, and so is any other episode in which 3D drew. Real-time play is not
// deterministic, so compare medians of several episodes, not single runs. Other applications using the CPU or
// GPU, such as the game open in a browser tab, can halve the frame rate: absolute figures from different runs
// are not comparable, so measure before and after together, interleaved. Each episode records the whole
// machine's CPU use (`machineCpuPercent`) to show when something else was busy.
import { build, preview } from 'vite'
import { chromium } from '@playwright/test'
import { readFile, writeFile, mkdir, copyFile, stat } from 'node:fs/promises'
import { resolve, join, basename } from 'node:path'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { cpus } from 'node:os'
import { parseLevel, snapToGround, spawnProblem } from '../src/games/jumping/level.ts'
import { MAX_LIGHTS } from '../src/games/jumping/lightingDefinition.ts'
import { frameOwnerProblem, watchFrameOwners } from './profile-frame-owner.mjs'
// Every built-in level counts as completed, as the browser tests seed it, so the campaign never refuses a level's link.
const levelIds = JSON.parse(await readFile(resolve('public/levels/jumping/index.json'), 'utf8')).levels
const unlocked = await Promise.all(levelIds.map(async name => JSON.parse(await readFile(resolve('public/levels/jumping', name), 'utf8')).id))

const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'))
const option = name => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1] }
const options = name => args.flatMap((a, i) => a === `--${name}` ? [args[i + 1]] : [])
const flag = name => args.includes(`--${name}`)

async function buildBundle(dir, readable = flag('readable')) {
  // The 3D renderer's switch (world3d/compare.ts) is compiled into measurement bundles only, never into the game's own.
  process.env.VITE_LAB_3D = '1'
  await build({ logLevel: 'warn', build: { outDir: resolve(dir), emptyOutDir: true, minify: readable ? false : 'esbuild' } })
  await writeFile(join(resolve(dir), 'perf-build.json'), JSON.stringify({ readable }))
  return resolve(dir)
}
if (option('build')) { console.log('Built', await buildBundle(option('build'))); process.exit(0) }
if (!file || !/\.jump-level\.json$/.test(file)) throw new Error('Give a built-in level file, such as fulltilt.jump-level.json')

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const out = resolve(option('out') ?? `.local/perf/${basename(file, '.jump-level.json')}-${stamp}`)
await mkdir(out, { recursive: true })
let snapshotPath = option('snapshot')
if (!snapshotPath) { snapshotPath = join(out, `${basename(file, '.json')}.snapshot.json`); await copyFile(resolve('public/levels/jumping', file), snapshotPath) }
/** The level's terrain `n` times side by side (--repeat), walled apart, with its lamps repeated up to the format's limit. */
function repeated(source, n) {
  if (!(n > 1)) return source
  const wall = 200, pitch = source.width + wall, lights = source.lighting?.lights ?? [], copy = structuredClone(source)
  copy.id = `${source.id}-repeat${n}`; copy.name = `${source.name} x${n}`; copy.width = n * pitch - wall
  for (let k = 1; k < n; k++) {
    copy.platforms.push({ x: k * pitch - wall, y: 0, w: wall, h: source.height }, ...source.platforms.map(p => ({ ...structuredClone(p), x: p.x + k * pitch })))
    for (const light of lights) if (copy.lighting.lights.length < MAX_LIGHTS) copy.lighting.lights.push({ ...light, id: `${light.id}-repeat${k}`, x: light.x + k * pitch })
  }
  return copy
}
const snapshotText = await readFile(snapshotPath, 'utf8'), snapshot = repeated(JSON.parse(snapshotText), Number(option('repeat') ?? 1))
const level = parseLevel(snapshot)
if (option('repeat')) await writeFile(join(out, `${basename(file, '.jump-level.json')}.repeat${option('repeat')}.json`), JSON.stringify(snapshot))
const renderers = Object.fromEntries(options('renderer').map(r => r.split('=')))
const bundles = options('bundle').map(b => { const [name, dir] = b.split('='); return { name, dir: resolve(dir) } })
if (!bundles.length) bundles.push({ name: 'current', dir: await buildBundle(join(out, 'bundle')) })
const variants = [...bundles.map((bundle, i) => ({ name: bundle.name, bundle: i, skip: '' })),
  ...options('skip').map(spec => { const [name, layers] = spec.split('='); return { name, bundle: 0, skip: layers } })]
if (flag('profile')) {
  const built = await readFile(join(bundles[0].dir, 'perf-build.json'), 'utf8').then(JSON.parse, () => ({}))
  if (!built.readable) console.warn(`${bundles[0].name} is minified: --profile names will be mangled. Build one with --build <dir> --readable.`)
}
const cpuRate = Number(option('cpu-rate') ?? 1)
if (!Number.isFinite(cpuRate) || cpuRate < 1) throw new Error('--cpu-rate must be at least 1')
const episodes = Number(option('episodes') ?? 3), seconds = Number(option('seconds') ?? 8)
/** Each measured size: a CSS viewport and its device pixel ratio, named as `1280x800@1.5`. */
const sizes = option('sizes')
  ? option('sizes').split(',').map(spec => { const [view, dpr] = spec.split('@'), [width, height] = view.split('x').map(Number); return { width, height, dpr: Number(dpr ?? 1) } })
  : (option('dpr') ?? '1,1.5').split(',').map(Number).map(dpr => ({ width: 1280, height: 800, dpr }))
for (const size of sizes) size.name = `${size.width}x${size.height}@${size.dpr}`
const largest = sizes.toSorted((a, b) => a.width * a.height * a.dpr ** 2 - b.width * b.height * b.dpr ** 2).at(-1)

/** Start points where the entrance is valid (flat, with a clear doorway), spread along the level. */
function chooseSections(spec) {
  if (!spec.startsWith('auto')) return spec.split(',').map(pair => { const [x, y] = pair.split(':').map(Number); return { x, y } })
  const count = Number(spec.split(':')[1] ?? 5), valid = []
  for (let x = 100; x <= level.width - 100; x += 25) {
    for (let y = 200; y <= 3000; y += 200) {
      const ground = snapToGround(level, x, y)
      if (!spawnProblem(parseLevel({ ...snapshot, entrance: { ...snapshot.entrance, x, y: ground.y } }))) { valid.push({ x, y: ground.y }); break }
    }
  }
  const sections = [{ x: snapshot.entrance.x, y: snapshot.entrance.y }]
  for (let i = 1; i < count; i++) {
    const target = level.width * i / count, next = valid.find(p => p.x >= target) ?? valid.at(-1)
    if (next && !sections.some(s => Math.abs(s.x - next.x) < 200)) sections.push(next)
  }
  return sections
}
/**
 * A facility area (a hub) is not opened by a level link: the game opens the facility at one of its doors, as the
 * player arrives, so it has one section, that door (its first bulkhead, else its first course door).
 */
const hub = snapshot.kind === 'hub'
const arrival = hub ? (snapshot.bulkheads?.[0] ?? snapshot.courseDoors?.[0])?.id : undefined
if (hub && !arrival) throw new Error(`${file} is a facility area with no door to arrive at`)
const sections = (hub ? [{ x: 0, y: 0, door: arrival }] : chooseSections(option('sections') ?? 'auto:5'))
  .map(section => ({ ...section, key: section.door ? `door:${section.door}` : `${section.x}:${section.y}` }))

const stats = values => {
  if (!values.length) return null
  const s = values.toSorted((a, b) => a - b), p = q => +s[Math.min(s.length - 1, Math.ceil(s.length * q) - 1)].toFixed(2)
  return { mean: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(2), p50: p(.5), p95: p(.95), p99: p(.99), worst: +s.at(-1).toFixed(2) }
}
/** Whole-machine CPU busy share between two readings: this harness and its browser included. */
const cpuTimes = () => cpus().reduce((sum, c) => { const total = Object.values(c.times).reduce((a, b) => a + b, 0); return { busy: sum.busy + total - c.times.idle, total: sum.total + total } }, { busy: 0, total: 0 })
const busyShare = (from, to) => +(100 * (to.busy - from.busy) / Math.max(1, to.total - from.total)).toFixed(1)
/** Busy share of each browser thread between the perf-input and perf-end markers, from its top-level tasks. */
function threadBusy(events) {
  const names = new Map(), processes = new Map()
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') names.set(`${e.pid}:${e.tid}`, e.args.name)
  for (const e of events) if (e.ph === 'M' && e.name === 'process_name') processes.set(e.pid, e.args.name)
  const marks = events.filter(e => e.name === 'TimeStamp' && /perf-(input|end)/.test(e.args?.data?.message ?? ''))
  const start = marks.find(e => e.args.data.message === 'perf-input')?.ts, end = marks.find(e => e.args.data.message === 'perf-end')?.ts
  if (start === undefined || end === undefined) return [{ thread: 'markers missing', busyPercent: 0 }]
  const busy = new Map()
  for (const e of events) {
    if (e.ph !== 'X' || e.name !== 'ThreadControllerImpl::RunTask' || !e.dur) continue
    const from = Math.max(e.ts, start), to = Math.min(e.ts + e.dur, end)
    if (to > from) { const key = `${e.pid}:${e.tid}`; busy.set(key, (busy.get(key) ?? 0) + to - from) }
  }
  return [...busy].map(([key, us]) => ({ thread: `${processes.get(Number(key.split(':')[0])) ?? '?'} / ${names.get(key) ?? key}`, busyPercent: +(100 * us / (end - start)).toFixed(1) }))
    .sort((a, b) => b.busyPercent - a.busyPercent).slice(0, 12)
}
/** Garbage collection on the page's main thread between the markers: pauses counted, their total and the longest. */
function gcPauses(events) {
  const marks = events.filter(e => e.name === 'TimeStamp' && /perf-(input|end)/.test(e.args?.data?.message ?? ''))
  const start = marks.find(e => e.args.data.message === 'perf-input')?.ts, end = marks.find(e => e.args.data.message === 'perf-end')?.ts
  const main = new Set(events.filter(e => e.ph === 'M' && e.name === 'thread_name' && e.args.name === 'CrRendererMain').map(e => `${e.pid}:${e.tid}`))
  if (start === undefined || end === undefined) return null
  const pauses = { minor: [], major: [] }
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur || e.ts < start || e.ts > end || !main.has(`${e.pid}:${e.tid}`)) continue
    if (e.name === 'MinorGC' || e.name === 'V8.GC_SCAVENGER') pauses.minor.push(e.dur / 1000)
    else if (e.name === 'MajorGC' || e.name === 'V8.GC_MARK_COMPACTOR') pauses.major.push(e.dur / 1000)
  }
  const seconds = (end - start) / 1e6
  const sum = list => +list.reduce((a, b) => a + b, 0).toFixed(1)
  return { seconds: +seconds.toFixed(1), minorCount: pauses.minor.length, minorMs: sum(pauses.minor), minorWorstMs: +Math.max(0, ...pauses.minor).toFixed(2),
    majorCount: pauses.major.length, majorMs: sum(pauses.major), majorWorstMs: +Math.max(0, ...pauses.major).toFixed(2),
    gcPercent: +(100 * (sum(pauses.minor) + sum(pauses.major)) / 1000 / seconds).toFixed(2) }
}
/** WebGL calls per frame between two counts (--gl-calls): in all, and the commonest by name. */
function glCallCounts(before = {}, after = {}, frames) {
  const per = Object.entries(after).map(([name, n]) => [name, +((n - (before[name] ?? 0)) / frames).toFixed(1)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  return per.length ? { glCallsPerFrame: Math.round(per.reduce((sum, [, n]) => sum + n, 0)), glCalls: Object.fromEntries(per.slice(0, 30)) } : {}
}
/** A sampled heap profile as bytes allocated per frame, in all and by the functions that allocated them. */
function allocationSummary(profile, frames) {
  const self = new Map(), inclusive = new Map(); let total = 0
  const walk = (node, names) => {
    const frame = node.callFrame, where = frame.url.split('/').at(-1).split('?')[0] || '(native)'
    const key = `${frame.functionName || '(anonymous)'} (${where}:${frame.lineNumber + 1})`, name = frame.functionName
    const inner = name && !names.includes(name) ? [...names, name] : names
    if (node.selfSize) { total += node.selfSize; self.set(key, (self.get(key) ?? 0) + node.selfSize); for (const n of inner) inclusive.set(n, (inclusive.get(n) ?? 0) + node.selfSize) }
    for (const child of node.children ?? []) walk(child, inner)
  }
  walk(profile.head, [])
  const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, bytes]) => ({ kbPerFrame: +(bytes / frames / 1024).toFixed(2), percent: +(100 * bytes / Math.max(1, total)).toFixed(1), name }))
  return { kbPerFrame: +(total / frames / 1024).toFixed(1), frames, self: top(self, 40), inclusive: top(new Map([...inclusive].filter(([k]) => !k.startsWith('('))), 50) }
}
const median = values => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]
const sum = values => values.reduce((a, b) => a + b, 0)

const servers = await Promise.all(bundles.map((bundle, i) => preview({ logLevel: 'warn', build: { outDir: bundle.dir }, preview: { host: '127.0.0.1', port: 4193 + i, strictPort: true } })))
const browser = await chromium.launch({ channel: option('browser') ?? 'msedge', headless: !flag('headed'), args: ['--enable-gpu', '--enable-precise-memory-info'] })
const results = []
try {
  const host = await browser.newBrowserCDPSession(), { gpu } = await host.send('SystemInfo.getInfo'); await host.detach()
  if (gpu.featureStatus['2d_canvas'] !== 'enabled' || /swiftshader|llvmpipe|basic render/i.test(gpu.devices[0]?.deviceString ?? '')) throw new Error(`Hardware renderer unavailable: ${gpu.devices[0]?.deviceString}`)

  async function episode(variantIndex, section, size, profiled, traced, sampling) {
    const variant = variants[variantIndex], dpr = size.dpr, renderer = renderers[variant.name] ?? null, threeD = renderer === '3d'
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: dpr }), errors = []
    page.on('pageerror', e => errors.push(e.message))
    const moved = { ...snapshot, entrance: { ...snapshot.entrance, x: section.x, y: section.y } }
    await page.route(`**/levels/jumping/${file}`, route => route.fulfill({ body: JSON.stringify(moved), contentType: 'application/json' }))
    await page.addInitScript(({ ids, hubLevel, door }) => {
      try {
        // The game's own save, and the 3D comparison's separate one (world3d/compare.ts PREVIEW_SAVE).
        for (const prefix of ['', 'arcade.player.lab-3d-preview.']) {
          if (hubLevel) localStorage.setItem(prefix + 'arcade.jumping.facility.v1', JSON.stringify({ place: { kind: 'hub', level: hubLevel, arrival: { kind: 'door', id: door } } }))
          const times = JSON.parse(localStorage.getItem(prefix + 'arcade.jumping.times.v1') ?? '{}'), completed = JSON.parse(localStorage.getItem(prefix + 'arcade.jumping.completed.v1') ?? '{}')
          for (const id of ids) { times[id] ??= 0; completed[id] = true }
          localStorage.setItem(prefix + 'arcade.jumping.times.v1', JSON.stringify(times)); localStorage.setItem(prefix + 'arcade.jumping.completed.v1', JSON.stringify(completed))
        }
      } catch { /* Unlocked levels only. */ }
    }, { ids: unlocked, hubLevel: hub ? snapshot.id : null, door: section.door ?? null })
    // Who drew each measured frame: window.perfDrawn, fed by the animation-frame wrapper below.
    await page.addInitScript(watchFrameOwners)
    await page.addInitScript(({ adaptive, skip, renderer, counting, glCalls }) => {
      try {
        if (!adaptive) localStorage.setItem('jumping:lighting-performance-mode', 'false')
        if (skip) localStorage.setItem('jumping:measure-skip-layers', skip); else localStorage.removeItem('jumping:measure-skip-layers')
        // Today's renderer is asked for by name: with none, this branch draws the 3D renderer (world3d/compare.ts).
        if (renderer !== '3d') localStorage.setItem('jumping:renderer', renderer ?? 'webgl'); else localStorage.removeItem('jumping:renderer')
      } catch { /* Measured with the defaults. */ }
      const raf = window.requestAnimationFrame.bind(window)
      window.perfFrames = []; window.perfStates = []; window.perfOn = false; window.perfEntryWorst = 0
      // Allocation, in traced episodes: the JS heap's growth between readings, its drops (collections) left out.
      const heap = window.perfHeap = { last: 0, allocated: 0 }
      window.requestAnimationFrame = callback => raf(time => {
        if (window.perfOn) window.perfDrawn.callback(time)
        const start = performance.now(); callback(time)
        const ms = performance.now() - start
        if (window.perfOn) window.perfFrames.push([time, ms]); else if (!window.perfInput) window.perfEntryWorst = Math.max(window.perfEntryWorst, ms)
        if (counting && window.perfOn) { const used = performance.memory?.usedJSHeapSize ?? 0; if (heap.last && used > heap.last) heap.allocated += used - heap.last; heap.last = used }
      })
      setInterval(() => { if (window.perfOn) window.perfStates.push([performance.now(), document.querySelector('.jumping-state')?.textContent ?? '']) }, 100)
      if (!counting) return
      // WebGL work, counted only in traced episodes: draw calls, triangles, bytes uploaded, and GPU memory held by
      // buffers, textures and render buffers (sizes as allocated; multisampled storage times its samples).
      const gl = window.perfGl = { draws: 0, triangles: 0, uploads: 0, held: 0 }
      const P = WebGL2RenderingContext.prototype, sizes = new WeakMap(), bound = new WeakMap()
      const hold = (object, bytes) => { if (!object) return; gl.held += bytes - (sizes.get(object) ?? 0); sizes.set(object, bytes) }
      const boundOf = (context, target) => (bound.get(context) ?? {})[target]
      const wrap = (name, after) => { const original = P[name]; P[name] = function (...a) { const r = original.apply(this, a); after.call(this, a, r); return r } }
      const tri = (mode, count, instances = 1) => { if (mode === 4) gl.triangles += count / 3 * instances; else if (mode === 5 || mode === 6) gl.triangles += Math.max(0, count - 2) * instances }
      wrap('drawArrays', ([mode, , count]) => { gl.draws++; tri(mode, count) })
      wrap('drawElements', ([mode, count]) => { gl.draws++; tri(mode, count) })
      wrap('drawArraysInstanced', ([mode, , count, n]) => { gl.draws++; tri(mode, count, n) })
      wrap('drawElementsInstanced', ([mode, count, , , n]) => { gl.draws++; tri(mode, count, n) })
      for (const name of ['bindBuffer', 'bindTexture', 'bindRenderbuffer']) wrap(name, function ([target, object]) { const map = bound.get(this) ?? {}; map[target] = object; bound.set(this, map) })
      const bytesOf = data => typeof data === 'number' ? data : data?.byteLength ?? 0
      wrap('bufferData', function ([target, data]) { const n = bytesOf(data); gl.uploads += typeof data === 'number' ? 0 : n; hold(boundOf(this, target), n) })
      wrap('bufferSubData', ([, , data]) => { gl.uploads += bytesOf(data) })
      const texel = 4
      wrap('texStorage2D', function ([target, levels, , w, h]) { hold(boundOf(this, target), w * h * texel * (levels > 1 ? 1.34 : 1)) })
      wrap('texStorage3D', function ([target, , , w, h, d]) { hold(boundOf(this, target), w * h * d * texel) })
      wrap('texImage2D', function (a) {
        const source = a[a.length - 1], w = a.length >= 8 ? a[3] : source?.width ?? 0, h = a.length >= 8 ? a[4] : source?.height ?? 0
        if (a[0] === this.TEXTURE_2D) hold(boundOf(this, a[0]), w * h * texel); gl.uploads += w * h * texel
      })
      wrap('texSubImage2D', a => { const source = a[a.length - 1], w = a.length >= 8 ? a[4] : source?.width ?? 0, h = a.length >= 8 ? a[5] : source?.height ?? 0; gl.uploads += w * h * texel })
      wrap('texSubImage3D', a => { gl.uploads += (a[5] ?? 0) * (a[6] ?? 0) * (a[7] ?? 1) * texel })
      wrap('renderbufferStorage', function ([target, , w, h]) { hold(boundOf(this, target), w * h * 4) })
      wrap('renderbufferStorageMultisample', function ([target, samples, , w, h]) { hold(boundOf(this, target), w * h * 4 * Math.max(1, samples)) })
      for (const name of ['deleteBuffer', 'deleteTexture', 'deleteRenderbuffer']) wrap(name, ([object]) => hold(object, 0))
      if (!glCalls) return
      // Every WebGL call, by name (--gl-calls): each one is a command the GPU process decodes, state changes included.
      gl.calls = {}
      for (const name of Object.getOwnPropertyNames(P)) {
        const d = Object.getOwnPropertyDescriptor(P, name)
        if (typeof d.value !== 'function' || name === 'constructor' || /^get|^is/.test(name)) continue
        const original = P[name]; P[name] = function (...a) { gl.calls[name] = (gl.calls[name] ?? 0) + 1; return original.apply(this, a) }
      }
    }, { adaptive: flag('adaptive'), skip: variant.skip, renderer, counting: !!traced, glCalls: flag('gl-calls') })
    try {
      await page.goto(`http://127.0.0.1:${4193 + variant.bundle}${hub ? '/lab/facility' : `/lab/levels/built-in/${file}`}${threeD ? '?renderer=3d' : ''}`)
      const canvas = page.locator('.jumping-game > canvas[role="img"]')
      await canvas.waitFor({ timeout: 60000 })
      if (!hub && !decodeURIComponent(page.url()).includes(file)) throw new Error(`The level link was refused at ${section.x},${section.y}`)
      await page.waitForFunction(() => !document.querySelector('.jumping-game[aria-busy="true"]'), null, { timeout: 60000 })
      // Load time: from the navigation's start until the level is built and the game no longer busy (to the frame:
      // Playwright checks once an animation frame).
      const loadMs = await page.evaluate(() => Math.round(performance.now()))
      await page.waitForFunction(() => { const s = document.querySelector('.jumping-state')?.textContent; return s && !/Entering|Waking/.test(s) }, null, { timeout: 60000 })
      await canvas.focus(); await page.waitForTimeout(1500)
      const cdp = profiled || traced || sampling || cpuRate > 1 ? await page.context().newCDPSession(page) : null
      if (cpuRate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
      // Allocation sampling: every allocation, collected or not, sampled about every 8 KB, for where per-frame garbage comes from.
      if (sampling) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }) }
      if (profiled) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start') }
      const traceEvents = []
      if (traced) {
        cdp.on('Tracing.dataCollected', ({ value }) => traceEvents.push(...value))
        await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordContinuously',
          includedCategories: ['toplevel', 'devtools.timeline', 'gpu', 'viz', 'cc', 'disabled-by-default-gpu.service'] } })
      }
      const backingBefore = await canvas.evaluate(c => `${c.width}x${c.height}`)
      const glBefore = await page.evaluate(() => window.perfGl ? { ...window.perfGl, calls: { ...window.perfGl.calls } } : null)
      if (threeD && !(await page.evaluate(() => !!window.jumpingWorld3D))) throw new Error('The 3D renderer is not running: build the bundle with this script (it compiles the 3D switch in)')
      // The 3D renderer's own totals (frame3d.ts): lamps planned and frames drawn, and its stages' times.
      const world3d = () => page.evaluate(() => { const w = window.jumpingWorld3D; return w ? { frames: w.frames, ...w.totals } : null })
      const world3dBefore = threeD ? await world3d() : null
      const inputStart = await page.evaluate(() => { window.perfInput = true; window.perfOn = true; console.timeStamp('perf-input'); return performance.now() })
      const machineBefore = cpuTimes(), began = Date.now(); await page.keyboard.down('d')
      while (Date.now() - began < seconds * 1000) { await page.keyboard.down('Space'); await page.waitForTimeout(220); await page.keyboard.up('Space'); await page.waitForTimeout(680) }
      await page.keyboard.up('d')
      const machineCpuPercent = busyShare(machineBefore, cpuTimes())
      const world3dAfter = threeD ? await world3d() : null
      const drawn3d = world3dBefore && world3dAfter ? Math.max(1, world3dAfter.frames - world3dBefore.frames) : 0
      const per3d = key => world3dAfter?.[key] === undefined ? undefined : +((world3dAfter[key] - world3dBefore[key]) / drawn3d).toFixed(2)
      const world3dStats = drawn3d ? { frames: drawn3d, lampsPerFrame: per3d('lamps'), darkLampsPerFrame: per3d('darkLamps'), recordMs: per3d('recordMs'), buildMs: per3d('buildMs'), drawMs: per3d('drawMs') } : undefined
      const { frames: log, states, entryWorst, glAfter, allocated, rendered } = await page.evaluate(() => { window.perfOn = false; window.perfDrawn.close(); return { rendered: window.perfDrawn.counts(), frames: window.perfFrames, states: window.perfStates, entryWorst: window.perfEntryWorst, glAfter: window.perfGl ? { ...window.perfGl, calls: { ...window.perfGl.calls } } : null, allocated: window.perfHeap.allocated } })
      const profile = profiled ? (await cdp.send('Profiler.stop')).profile : null
      const allocation = sampling ? allocationSummary((await cdp.send('HeapProfiler.stopSampling')).profile, Math.max(1, rendered.frames)) : undefined
      let threads, gc
      if (traced) {
        await page.evaluate(() => console.timeStamp('perf-end'))
        await new Promise(done => { cdp.once('Tracing.tracingComplete', done); cdp.send('Tracing.end') })
        threads = threadBusy(traceEvents); gc = gcPauses(traceEvents)
      }
      // Garbage made per frame: what the page allocated while measured (it is collected again; the heap holds steady).
      const garbageBytes = traced ? allocated : undefined
      const backingAfter = await canvas.evaluate(c => `${c.width}x${c.height}`)
      // A renderer object on the page is not proof that it drew: every measured frame must be the asked renderer's.
      const ownerProblem = frameOwnerProblem(renderer, rendered)
      if (ownerProblem) throw new Error(`${ownerProblem}, in ${variant.name} at ${section.key}, ${size.name}`)
      const byFrame = new Map(); for (const [time, ms] of log) byFrame.set(time, (byFrame.get(time) ?? 0) + ms)
      const times = [...byFrame.keys()].sort((a, b) => a - b)
      const steady = times.filter(t => t >= inputStart + 1000), first = times.filter(t => t < inputStart + 1000)
      const intervals = list => list.slice(1).map((t, i) => t - list[i])
      // The display refresh is the fastest common interval: the median frame may already span two refreshes.
      const steadyIntervals = intervals(steady), vsync = steadyIntervals.toSorted((a, b) => a - b)[Math.floor(steadyIntervals.length * .05)]
      const stateCounts = {}; for (const [, s] of states) stateCounts[s] = (stateCounts[s] ?? 0) + 1
      const frameCount = Math.max(1, rendered.frames)
      const webgl = glBefore && glAfter ? { drawCallsPerFrame: +((glAfter.draws - glBefore.draws) / frameCount).toFixed(1), trianglesPerFrame: Math.round((glAfter.triangles - glBefore.triangles) / frameCount),
        uploadKBPerFrame: +((glAfter.uploads - glBefore.uploads) / frameCount / 1024).toFixed(1), gpuMemoryMB: +(glAfter.held / 1048576).toFixed(1),
        ...glCallCounts(glBefore.calls, glAfter.calls, frameCount) } : undefined
      return {
        bundle: variant.name, skip: variant.skip, renderer: renderer ?? 'webgl', section: section.key, size: size.name, dpr, profiled: !!profiled,
        entryHitchMs: +entryWorst.toFixed(1), loadMs, webgl, garbageKBPerFrame: garbageBytes === undefined ? undefined : +(garbageBytes / frameCount / 1024).toFixed(1),
        backing: backingBefore === backingAfter ? backingAfter : `${backingBefore} -> ${backingAfter}`,
        fps: +(steady.length / ((steady.at(-1) - steady[0]) / 1000)).toFixed(1), vsyncMs: +vsync.toFixed(2),
        frameCpuMs: stats(steady.map(t => byFrame.get(t))), frameIntervalMs: stats(steadyIntervals),
        missedFrames: steadyIntervals.filter(d => d > vsync * 1.5).length, steadyFrames: steady.length,
        firstInputHitchMs: +Math.max(0, ...intervals(first)).toFixed(1), machineCpuPercent, rendered, world3d: world3dStats, states: stateCounts, errors, profile, threads, gc, allocation,
      }
    } finally { await page.close() }
  }

  const order = []
  for (const size of sizes) for (const section of sections) for (let e = 0; e < episodes; e++)
    for (let v = 0; v < variants.length; v++) order.push([(v + e) % variants.length, section, size])
  let done = 0
  for (const [b, section, size] of order) {
    // A page that fails to open (a stalled load) is tried once more before the run gives up.
    const result = await episode(b, section, size, false).catch(error => {
      console.log(`\nEpisode failed, trying again: ${error.message.split('\n')[0]}`)
      return episode(b, section, size, false)
    })
    delete result.profile; results.push(result)
    process.stdout.write(`\r${++done}/${order.length} episodes`)
  }
  process.stdout.write('\n')

  // One traced episode per section and variant at the largest size: how busy each browser thread was between the
  // first key press and the end, the garbage collected, and the WebGL work per frame.
  const traces = []
  if (flag('trace')) for (const section of sections) for (let v = 0; v < variants.length; v++) {
    const { threads, garbageKBPerFrame, webgl, gc, world3d } = await episode(v, section, largest, false, true)
    // The GPU process's VSync thread only waits for the display (on Windows its one task spans the whole wait, so it
    // reads as 100% busy); it does no work for the page and is left out of the share.
    const gpu = threads.filter(t => /gpu/i.test(t.thread) && !/vsync/i.test(t.thread)).reduce((sum, t) => sum + t.busyPercent, 0)
    traces.push({ variant: variants[v].name, section: section.key, size: largest.name, gpuProcessBusyPercent: +gpu.toFixed(1), garbageKBPerFrame, webgl, gc, world3d, threads })
    console.log(`Trace ${variants[v].name} ${section.key} ${largest.name}: GPU process ${gpu.toFixed(1)}%, garbage ${garbageKBPerFrame} KB/frame, `
      + (webgl ? `${webgl.glCallsPerFrame ? `${webgl.glCallsPerFrame} GL calls, ` : ''}${webgl.drawCallsPerFrame} draws,${webgl.trianglesPerFrame} triangles, ${webgl.uploadKBPerFrame} KB up/frame, ${webgl.gpuMemoryMB} MB held` : 'no WebGL counts')
      + (world3d ? `, 3D lamps ${world3d.lampsPerFrame}/frame` : '')
      + (gc ? `, GC ${gc.minorCount} minor (${gc.minorMs} ms, worst ${gc.minorWorstMs}) ${gc.majorCount} major (${gc.majorMs} ms, worst ${gc.majorWorstMs}), ${gc.gcPercent}% of the time` : ''))
  }

  let attribution
  if (flag('profile')) {
    const self = new Map(), inclusive = new Map(), files = new Map(); let total = 0
    for (const section of sections) {
      const { profile } = await episode(0, section, largest, true)
      const byId = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map()
      for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
      profile.samples.forEach((id, i) => {
        const frame = byId.get(id).callFrame, ms = profile.timeDeltas[i] / 1000
        if (frame.functionName === '(idle)') return
        total += ms
        const where = frame.url.split('/').at(-1).split('?')[0] || '(native)', key = `${frame.functionName || '(anonymous)'} (${where}:${frame.lineNumber + 1})`
        self.set(key, (self.get(key) ?? 0) + ms); files.set(where, (files.get(where) ?? 0) + ms)
        const seen = new Set()
        for (let p = id; p; p = parent.get(p)) { const name = byId.get(p).callFrame.functionName; if (name && !seen.has(name)) { seen.add(name); inclusive.set(name, (inclusive.get(name) ?? 0) + ms) } }
      })
    }
    const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, ms]) => ({ percent: +(100 * ms / total).toFixed(1), name: k }))
    attribution = { busyMs: Math.round(total), size: largest.name, bundle: bundles[0].name, self: top(self, 40),
      inclusive: top(new Map([...inclusive].filter(([k]) => !k.startsWith('('))), 60), files: top(files, 12) }
  }

  // One allocation-sampled episode per section and variant at the largest size: bytes allocated per frame, and by whom.
  const allocations = []
  if (flag('alloc')) for (const section of sections) for (let v = 0; v < variants.length; v++) {
    const { allocation } = await episode(v, section, largest, false, false, true)
    allocations.push({ variant: variants[v].name, section: section.key, size: largest.name, ...allocation })
    console.log(`Allocation ${variants[v].name} ${section.key} ${largest.name}: ${allocation.kbPerFrame} KB/frame; ` + allocation.self.slice(0, 6).map(r => `${r.kbPerFrame} ${r.name}`).join(', '))
  }

  // Medians of episode medians, per bundle, size and section.
  const summary = []
  for (const size of sizes) for (const section of sections) {
    const key = section.key, row = { size: size.name, dpr: size.dpr, section: key }
    for (const bundle of variants) {
      const runs = results.filter(r => r.bundle === bundle.name && r.size === size.name && r.section === key)
      row[bundle.name] = { fps: median(runs.map(r => r.fps)), cpuP50: median(runs.map(r => r.frameCpuMs.p50)), cpuP95: median(runs.map(r => r.frameCpuMs.p95)), cpuP99: median(runs.map(r => r.frameCpuMs.p99)),
        entryHitch: median(runs.map(r => r.entryHitchMs)),
        // Who drew the measured frames, summed over the episodes.
        frames: sum(runs.map(r => r.rendered.frames)), framesBy3d: sum(runs.map(r => r.rendered.by3d)), framesByToday: sum(runs.map(r => r.rendered.byToday)), framesByNeither: sum(runs.map(r => r.rendered.byNeither)),
        missed: median(runs.map(r => r.missedFrames)), machineCpu: median(runs.map(r => r.machineCpuPercent)), firstInputHitch: median(runs.map(r => r.firstInputHitchMs)), backing: [...new Set(runs.map(r => r.backing))].join(' | '),
        ...runs[0]?.world3d ? { lamps: median(runs.map(r => r.world3d.lampsPerFrame)), darkLamps: median(runs.map(r => r.world3d.darkLampsPerFrame)), draw3dMs: median(runs.map(r => r.world3d.drawMs)), build3dMs: median(runs.map(r => r.world3d.buildMs)), record3dMs: median(runs.map(r => r.world3d.recordMs)) } : {} }
    }
    summary.push(row)
  }
  let commit = 'unknown'; try { commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim() + (execSync('git status --porcelain src', { encoding: 'utf8' }).trim() ? '+uncommitted src' : '') } catch { /* Outside git. */ }
  const report = {
    level: file, snapshot: { path: snapshotPath, sha256: createHash('sha256').update(snapshotText).digest('hex'), modified: (await stat(snapshotPath)).mtime },
    commit, browser: browser.version(), gpu: gpu.devices[0].deviceString, sizes: sizes.map(s => s.name), adaptiveQuality: flag('adaptive'),
    episodes, seconds, cpuRate, sections, bundles, variants, summary, attribution, threads: traces, allocations, results,
  }
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 1) + '\n')
  for (const row of summary) console.log(`${row.size}  ${row.section.padEnd(10)} ` + variants.map(b => {
    const r = row[b.name]; return `${b.name}: ${r.framesBy3d ? `3D drew ${r.framesBy3d}/${r.frames} frames` : `today's WebGL drew ${r.framesByToday}/${r.frames} frames`}, ${r.fps} fps, CPU p50 ${r.cpuP50} / p95 ${r.cpuP95} / p99 ${r.cpuP99} ms, missed ${r.missed}, entry ${r.entryHitch} ms, first input ${r.firstInputHitch} ms, machine ${r.machineCpu}%`
      + (r.lamps === undefined ? '' : `, 3D lamps ${r.lamps}/frame (dark ${r.darkLamps ?? '-'}), record ${r.record3dMs} build ${r.build3dMs} draw ${r.draw3dMs} ms`)
  }).join('  |  '))
  if (attribution) console.log('Top inclusive:', attribution.inclusive.slice(0, 15).map(r => `${r.percent}% ${r.name}`).join(', '))
  console.log('Report:', join(out, 'report.json'))
} finally {
  await browser.close()
  await Promise.all(servers.map(server => new Promise(done => server.httpServer.close(done))))
}
