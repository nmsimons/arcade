// node scripts/benchmark-chopper-valley.mjs [--1080p] [--summer] [--scenes 'A|B'] [--pace] [--no-multi-draw] [--root CHECKOUT] [--json FILE]
// Fixed flight views and fixed steps for before/after renderer comparisons.
// Point --root at another checkout holding a copy of scripts/chopper-valley.
//
// Three separate measurements, never to be confused:
//   batch   up to twelve frames per warm batch, ending with a GPU readback.
//           Throughput with the display out of the way. Not a frame rate.
//   cpu/gpu the draw call by itself, and the GPU timer where the browser has one.
//   pace    (--pace) intervals between animation frames, as a player sees them.
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const flag = name => process.argv.includes('--' + name)
const option = name => {
  const i = process.argv.indexOf('--' + name)
  return i < 0 ? undefined : process.argv[i + 1]
}
const server = await createServer({ root: resolve(option('root') ?? '.'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu'] })
  const viewport = flag('1080p') ? { width: 1920, height: 1080 } : { width: 1140, height: 680 }
  const page = await browser.newPage({ viewport })
  await page.route('**/flight-profile', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas></canvas><canvas></canvas><canvas></canvas>' }),
  )
  await page.goto(new URL('/flight-profile', server.resolvedUrls.local[0]).href)
  const report = await page.evaluate(async ({ set, only, pace, fallback }) => {
    const [{ createRenderer }, { flightCanvasSizer }, { instruments }, stages, { meterGeometry, summarise }] = await Promise.all([
      import('/src/games/chopperValley/renderer.ts'),
      import('/src/games/chopperValley/resolution.ts'),
      import('/src/games/chopperValley/hud.ts'),
      import('/scripts/chopper-valley/scenes.mjs'),
      import('/scripts/chopper-valley/geometryMeter.mjs'),
    ])
    const [world, overlay, counted] = document.querySelectorAll('canvas')
    const w = innerWidth, h = innerHeight
    for (const c of [world, overlay, counted]) Object.assign(c.style, { width: '100%', height: '100%', position: 'fixed', inset: '0' })
    counted.style.visibility = 'hidden'
    world.style.imageRendering = 'pixelated'
    const settings = { antialias: true, alpha: false, stencil: true }
    const gl = world.getContext('webgl2', settings), hud = overlay.getContext('2d')
    flightCanvasSizer(world, hud)(w, h, devicePixelRatio, false)
    counted.width = world.width
    counted.height = world.height
    const quiet = counted.getContext('webgl2', settings)
    if (fallback) for (const context of [gl, quiet]) {
      const get = context.getExtension.bind(context)
      context.getExtension = name => name === 'WEBGL_multi_draw' ? null : get(name)
    }
    const meter = meterGeometry(quiet)
    const info = gl.getExtension('WEBGL_debug_renderer_info'), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const environment = {
      gpu: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER), browser: navigator.userAgent,
      css: `${w}×${h}`, dpr: devicePixelRatio, world: `${world.width}×${world.height}`, hud: `${overlay.width}×${overlay.height}`,
      gpuTimer: !!timer, multiDraw: !!gl.getExtension('WEBGL_multi_draw'),
    }
    const pixel = new Uint8Array(4)
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    const frame = () => new Promise(requestAnimationFrame)
    const round = n => n === undefined ? undefined : Number(n.toFixed(2))
    const spread = times => {
      const t = times.toSorted((a, b) => a - b), at = q => round(t[Math.min(t.length - 1, Math.floor(t.length * q))])
      return { median: at(.5), p95: at(.95), p99: at(.99), worst: at(1) }
    }
    // The three builds of the renderer share a context, one after another.
    const list = stages.scenes[set].filter(s => !only || only.includes(s.name))
    for (const name of only ?? [])
      if (!list.some(spec => spec.name === name)) throw Error('Unknown ' + set + ' scene: ' + name)
    const buildOf = s => JSON.stringify([s.region ?? null, !!s.dusk])
    const results = [], builds = []
    for (const build of new Set(list.map(buildOf))) {
      const specs = list.filter(s => buildOf(s) === build)
      const began = performance.now()
      const renderer = createRenderer(gl, ...stages.rendererFor(specs[0]))
      sync()
      const setupMs = Math.round(performance.now() - began)
      const counter = createRenderer(quiet, ...stages.rendererFor(specs[0]))
      for (const spec of specs) {
        const frames = [], frameCount = stages.framesFor(spec)
        const audit = stages.stage(spec, w, h)
        for (let i = 0; i < frameCount; i++) {
          const v = audit.update()
          meter.frame()
          counter.draw(audit.flight, v)
          frames.push(meter.read())
        }
        audit.check()
        let scene = stages.stage(spec, w, h)
        const render = () => {
          const v = scene.update()
          renderer.draw(scene.flight, v)
          instruments(hud, scene.flight, v, 0, '', 1)
        }
        // Let the compilers settle before anything is timed.
        for (let i = 0; i < Math.max(144, frameCount); i++) render()
        scene = stages.stage(spec, w, h)
        const batches = []
        // Include the end of a turn even when it ends partway through a batch.
        for (let first = 0; first < frameCount; first += 12) {
          const count = Math.min(12, frameCount - first)
          sync()
          const start = performance.now()
          for (let i = 0; i < count; i++) render()
          sync()
          batches.push((performance.now() - start) / count)
          if (gl.getError() !== gl.NO_ERROR) throw Error('Invalid render at ' + spec.name)
          await frame()
        }
        // The same move once more, with each frame on its own.
        scene = stages.stage(spec, w, h)
        const cpu = [], queries = []
        for (let i = 0; i < frameCount; i++) {
          const v = scene.update(), query = timer && i % 6 === 5 && gl.createQuery()
          if (query) { gl.beginQuery(timer.TIME_ELAPSED_EXT, query); queries.push(query) }
          const start = performance.now()
          renderer.draw(scene.flight, v)
          cpu.push(performance.now() - start)
          if (query) gl.endQuery(timer.TIME_ELAPSED_EXT)
          if (i % 12 === 11) sync()
        }
        const gpu = []
        if (queries.length) {
          for (let tries = 0; tries < 60 && !gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE); tries++) await frame()
          const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT)
          for (const q of queries) {
            if (!disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
            gl.deleteQuery(q)
          }
        }
        let paced
        if (pace) {
          scene = stages.stage(spec, w, h)
          const gaps = []
          let last = await frame()
          for (let i = 0; i < Math.max(180, frameCount); i++) {
            render()
            const now = await frame()
            gaps.push(now - last)
            last = now
          }
          paced = spread(gaps)
        }
        results.push({ scene: spec.name, ...summarise(frames), batchMs: spread(batches), cpuMs: spread(cpu), gpuMs: gpu.length ? spread(gpu) : undefined, paceMs: paced })
      }
      builds.push({ build, setupMs, ...meter.live })
      counter.dispose()
      renderer.dispose()
      builds.at(-1).leaked = meter.live.buffers + meter.live.textures + meter.live.programs + meter.live.framebuffers
    }
    return { environment, builds, results }
  }, { set: flag('summer') ? 'summer' : 'standard', only: option('scenes')?.split('|'), pace: flag('pace'), fallback: flag('no-multi-draw') })
  Object.assign(report.environment, { cpu: cpus()[0].model, chromium: browser.version(), date: new Date().toISOString() })
  if (option('json')) writeFileSync(option('json'), JSON.stringify(report, null, 1))
  console.log(report.environment)
  const share = (r, test) => Object.entries(r.passes).filter(([p]) => test(p)).reduce((n, [, p]) => n + p.triangles, 0)
  console.table(report.results.map(r => ({
    scene: r.scene, frames: r.frames, peakFrame: r.peakFrame, median: r.triangles.median, peak: r.triangles.peak,
    colour: share(r, p => p === 'colour'), reflection: share(r, p => p === 'reflection'), shadows: share(r, p => p.includes('shadow')),
    trees: r.treeInstances.peak, calls: r.calls.peak, ranges: r.ranges.peak,
    batchMs: r.batchMs.median, cpuMs: r.cpuMs.median, cpuP99: r.cpuMs.p99, ...r.gpuMs && { gpuMs: r.gpuMs.median },
    ...r.paceMs && { pace: r.paceMs.median, paceP99: r.paceMs.p99, paceWorst: r.paceMs.worst },
  })))
  console.table(report.builds.map(b => ({ build: b.build, setupMs: b.setupMs, bufferMB: (b.bufferBytes / 2 ** 20).toFixed(1),
    textureMB: (b.textureBytes / 2 ** 20).toFixed(1), buffers: b.buffers, textures: b.textures, leaked: b.leaked })))
} finally {
  await browser?.close()
  await server.close()
}
