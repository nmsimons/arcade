// Benchmark a packaged game with an isolated profile. Never run against a player's saves.
import { _electron as electron } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { cpus, release, tmpdir, totalmem } from 'node:os'
import { once } from 'node:events'
import { open } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { desktopRuntime, desktopTarget } from '../desktop/packaging.mjs'
import { dayKey } from '../desktop/steam.mjs'
import { readFrameTrace, desktopReport, summarizeScene } from './chopper-valley/desktop-report.mjs'
import { installFlightMeter, playFlight } from './chopper-valley/playback.mjs'

const { values } = parseArgs({ options: {
  executable: { type: 'string' }, json: { type: 'string' }, trace: { type: 'string' }, cpu: { type: 'string' },
  angle: { type: 'string' }, scale: { type: 'string' }, 'no-graphite': { type: 'boolean' },
  'no-aa': { type: 'boolean' }, desync: { type: 'boolean' }, power: { type: 'string' },
  'software-hud': { type: 'boolean' }, footprint: { type: 'boolean' }, rumble: { type: 'boolean' },
  graphics: { type: 'string' }, compare: { type: 'string' }, hud: { type: 'boolean' }, saves: { type: 'boolean' },
  scenes: { type: 'string', default: 'flight,dispatch,summer,canyon,night,hoist,input,refuel' },
  size: { type: 'string', default: '1280x800' }, seconds: { type: 'string', default: '12' },
  gpu: { type: 'boolean' }, fullscreen: { type: 'boolean' }, warm: { type: 'boolean' },
  product: { type: 'string', default: 'chopper-valley' }, stable: { type: 'boolean' },
  cycles: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} })
if (values.help) {
  console.log(`npm run benchmark:desktop -- [options]

Build first with npm run package:chopper. Keep the game in the foreground.
  --product arcade | chopper-valley   Choose the packaged product
  --stable | --executable PATH        Use the stable fallback or a specific package
  --json PATH --compare BASELINE      Write JSON and Markdown, optionally comparing a prior run
  --scenes LIST                       Default ${values.scenes}
  --seconds N                         Default 12 for timed scenes
  --warm --cycles N                   Prime the profile or visit Blackwood repeatedly
  --gpu --hud --saves --rumble        Enable individual probes
  --footprint                         Add macOS process footprint snapshots
  --trace PREFIX --cpu PREFIX         Write Chromium traces and JS profiles per route
  --graphics Quality|Balanced|Handheld
  --size WIDTHxHEIGHT --scale N --fullscreen

See docs/chopper-valley-desktop.md for experimental graphics switches and timings.`)
  process.exit(0)
}
const runtime = desktopRuntime(values.product, values.stable)
if (values.stable && values.executable) throw Error('Select either --stable or --executable.')
if (values.footprint && process.platform !== 'darwin') throw Error('Physical footprint sampling requires macOS.')
const product = JSON.parse(readFileSync('release/products/' + values.product + '.json'))
const target = desktopTarget(product)
const executablePath = resolve(values.executable ?? join('desktop/out', runtime.subdirectory, target.directory, target.executable))
if (!existsSync(executablePath)) throw Error('Package the game first with npm run package:' +
  (values.product === 'arcade' ? 'desktop' : values.stable ? 'chopper:stable' : 'chopper'))
values.json ??= '.local/benchmarks/desktop-' + new Date().toISOString().replaceAll(':', '-') + '.json'
const baseline = values.compare && JSON.parse(readFileSync(values.compare, 'utf8'))
if (values.compare && (!baseline.completed || resolve(values.compare) === resolve(values.json))) throw Error('Supply a completed, separate comparison file.')
const [width, height] = values.size.split('x').map(Number)
const ms = Number(values.seconds) * 1000
const cycles = Number(values.cycles ?? 0)
if (!Number.isSafeInteger(cycles) || cycles < 0) throw Error('Expected a nonnegative number of return trips')
if (!/^\d+x\d+$/.test(values.size) || width < 640 || height < 400 || !Number.isFinite(ms) || ms < 1000) throw Error('Invalid dimensions or duration')
const scenes = {
  flight: ['riverside', false], dispatch: ['riverside', true],
  summer: ['blackwood', { name: 'Summer morning', ms, orbit: true }],
  refuel: ['blackwood', { name: 'Fuel pump', ms: 12500, refuel: true }],
  canyon: ['blackwood?start=box-canyon', { name: 'Box Canyon', ms, orbit: true }],
  night: ['blackwood?start=dam-works&night=full', { name: 'Moonlit dam', ms, orbit: true }],
  hoist: ['blackwood?drill=hoist', { name: 'Cliff hoist approach', ms, orbit: true }],
  input: ['blackwood?start=dam-works&night=full', { name: 'Searchlight', ms, input: true }],
}
const routes = values.scenes.split(',')
if (routes.some(name => !Object.hasOwn(scenes, name))) throw Error('Unknown scene')
if (values.graphics && !['Quality','Balanced','Handheld'].includes(values.graphics)) throw Error('Unknown graphics profile')
const args = []
if (values.angle) {
  if (!['metal','d3d11','gl','vulkan'].includes(values.angle)) throw Error('Invalid ANGLE backend')
  args.push('--use-angle=' + values.angle)
}
if (values.scale) {
  if (!(+values.scale >= 1 && +values.scale <= 3)) throw Error('Invalid display scale')
  args.push('--force-device-scale-factor=' + values.scale)
}
if (values['no-graphite']) args.push('--disable-features=SkiaGraphite')
if (values['software-hud']) args.push('--disable-accelerated-2d-canvas')
if (values.power && !['low-power', 'high-performance'].includes(values.power)) throw Error('Unknown GPU power preference')
// Reuse the browser fixture's morning. A new player's first evening starts
// in a truck and doesn't exercise the working-day simulation or saves.
const fixtures = {}
if (routes.includes('summer') || routes.includes('refuel')) {
  const { summerMorning } = await import('../src/games/chopperValley/workingDay.ts')
  const morning = summerMorning(7)
  delete morning.season.plan
  fixtures.summer = JSON.stringify({ morning })
  if (routes.includes('refuel')) {
    const { summerSession } = await import('../src/games/chopperValley/autosave.ts')
    const { filler } = await import('../src/games/chopperValley/hose.ts')
    // Use a normal checkpoint with the nozzle in hand. A connected hose
    // intentionally stops pumping on reload until the player reconnects it.
    fixtures.refuel = fixtures.summer
    const session = summerSession({
      getItem: () => fixtures.refuel, setItem: (_, data) => { fixtures.refuel = data },
    })
    const f = session.flight
    Object.assign(f.pilot, filler(f), { z: 0 })
    f.time = 10
    f.hose.place = 'hands'
    f.engine.fuel = 10
    session.save()
  }
}
const directory = mkdtempSync(join(tmpdir(), 'chopper-bench-'))
const env = { ...process.env, ARCADE_USER_DATA: directory, ELECTRON_RUN_AS_NODE: undefined }
delete env.SteamAppId
delete env.SteamGameId
const launch = () => electron.launch({ executablePath, chromiumSandbox: true, env, args })
const processors = cpus()
const report = {
  date: new Date().toISOString(), executablePath, options: values, scenes: [],
  machine: { osRelease: release(), model: processors[0]?.model, logicalProcessors: processors.length,
    memoryMiB: Math.round(totalmem() / 1048576) },
}
function checkpoint() {
  mkdirSync(dirname(resolve(values.json)), { recursive: true })
  writeFileSync(values.json, JSON.stringify(report, null, 2) + '\n')
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const metrics = async app => app.evaluate(({ app }) => app.getAppMetrics().map(p => ({
  type: p.type, pid: p.pid, cpu: p.cpu.percentCPUUsage,
  wakeups: process.platform === 'win32' ? null : p.cpu.idleWakeupsPerSecond,
  workingMiB: Math.round(p.memory.workingSetSize / 1024),
})))

// Sample our application and its helpers once, after the timed route.
// macOS physical footprint also accounts for compressed and GPU memory.
async function physicalMemory(app) {
  const processes = await metrics(app)
  const file = join(directory, 'footprint.json')
  execFileSync('/usr/bin/footprint', ['--noCategories', '--format', 'bytes', '--json', file,
    ...processes.map(p => String(p.pid))], { stdio: 'pipe', timeout: 15000 })
  const result = JSON.parse(readFileSync(file, 'utf8'))
  const byType = {}
  for (const p of processes) {
    const bytes = result.processes.find(item => item.pid === p.pid)?.auxiliary?.phys_footprint
    if (!Number.isFinite(bytes)) throw Error('Missing physical footprint for ' + p.type)
    byType[p.type] = (byType[p.type] ?? 0) + Math.round(bytes / 1048576)
  }
  return { byType, total: Object.values(byType).reduce((a, b) => a + b, 0) }
}

// Reloading the renderer between timed routes isolates them, but also hides
// references retained by the router, WebGL and audio after leaving a game.
// Wait via locators without retaining ElementHandles to discarded canvases.
async function returnTrips(app, page, standalone) {
  if (!standalone) await page.locator('.arcade-home [data-menu-id="chopperValley"]').click()
  const cdp = await page.context().newCDPSession(page)
  report.trips = []
  const sample = async () => {
    await wait(1000)
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
    return {
      heapMiB: Math.round(usedSize / 1048576), bufferMiB: Math.round(backingStorageSize / 1048576),
      dom: await cdp.send('Memory.getDOMCounters'), processes: await metrics(app),
      physicalMiB: values.footprint ? await physicalMemory(app) : undefined,
    }
  }
  for (let cycle = 1; cycle <= cycles; cycle++) {
    await page.locator('.valley-title a[href="/chopper-valley/blackwood"]').click()
    await page.locator('[data-flight][data-pilot]').waitFor()
    const play = await sample()
    const home = page.locator('[data-slot="home"]')
    if (!await home.isVisible()) await page.keyboard.press('Escape')
    await home.click()
    await page.locator('.valley-title').waitFor()
    const title = await sample()
    report.trips.push({ cycle, play, title })
    console.log('Return trip', cycle, 'play / title heap MiB', play.heapMiB, title.heapMiB,
      'buffers MiB', play.bufferMiB, title.bufferMiB)
    checkpoint()
  }
  await cdp.detach()
}

// Recent Electron versions emit binary Perfetto files from contentTracing.
// Ask DevTools for the same JSON event stream on each Chromium version.
async function finishTrace(cdp, file) {
  const done = once(cdp, 'Tracing.tracingComplete')
  await cdp.send('Tracing.end')
  const [{ stream, dataLossOccurred }] = await done
  if (!stream) throw Error('Chromium returned no performance trace.')
  const output = await open(file, 'w')
  try {
    for (;;) {
      const chunk = await cdp.send('IO.read', { handle: stream, size: 1024 * 1024 })
      await output.writeFile(chunk.base64Encoded ? Buffer.from(chunk.data, 'base64') : chunk.data)
      if (chunk.eof) break
    }
  } finally {
    await output.close()
    await cdp.send('IO.close', { handle: stream })
  }
  if (dataLossOccurred) throw Error('Trace overflowed. Select a shorter scene with --seconds or run without --trace.')
  return readFrameTrace(file)
}
async function startDay(app, page) {
  if (await app.evaluate(({ app }) => app.getPath('userData')) !== directory) throw Error('Isolated profile unavailable')
  await page.locator('.arcade-home,.valley-title').waitFor()
  const standalone = await page.locator('.valley-title').isVisible()
  if (!standalone) await page.locator('.arcade-home [data-menu-id="chopperValley"]').evaluate(button => button.click())
  if (values.graphics) await page.evaluate(graphics => {
    localStorage.setItem('chopper-valley:preferences', JSON.stringify({ graphics }))
  }, values.graphics)
  await page.locator('.valley-title a[href="/chopper-valley/blackwood"]').evaluate(link => link.click())
  return standalone
}

let app
try {
  if (values.warm) {
    app = await launch()
    const page = await app.firstWindow()
    await startDay(app, page)
    await page.locator('[data-flight][data-pilot]').waitFor().catch(async error => {
      console.error('Warm-up failed', await page.evaluate(() =>
        [location.pathname, document.hasFocus(), document.visibilityState, document.body.innerText.slice(0, 350)]))
      throw error
    })
    await app.close()
  }
  const start = performance.now()
  app = await launch()
  const page = await app.firstWindow()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.locator('.arcade-home,.valley-title').waitFor()
  report.menuMs = Math.round(performance.now() - start)
  const standalone = await startDay(app, page)
  await page.locator('[data-flight][data-pilot]').waitFor().catch(async error => {
    console.error('Launch failed', errors, await page.evaluate(() =>
      [location.pathname, document.hasFocus(), document.visibilityState, document.body.innerText.slice(0, 350)]))
    throw error
  })
  report.playableMs = Math.round(performance.now() - start)
  await page.goto('arcade://game/' + (standalone ? 'chopper-valley' : ''))
  await page.locator('.arcade-home,.valley-title').waitFor()
  report.runtime = await app.evaluate(({ app, BrowserWindow, screen }) => {
    const win = BrowserWindow.getAllWindows()[0]
    return {
      electron: process.versions.electron, chrome: process.versions.chrome,
      platform: process.platform, arch: process.arch, packaged: app.isPackaged,
      title: win.title, refreshHz: screen.getDisplayMatching(win.getBounds()).displayFrequency,
      features: app.getGPUFeatureStatus(), switches: process.argv.slice(1).filter(s =>
        /^--(?:use-angle|disable-features|disable-accelerated-2d-canvas|force-device-scale-factor)(=|$)/.test(s)),
    }
  })
  if (!report.runtime.packaged) throw Error('Expected a packaged Electron application')
  if (!values.executable && report.runtime.electron !== runtime.version) {
    throw Error('Rebuild the selected package. Expected Electron ' + runtime.version + ', found ' + report.runtime.electron)
  }
  await app.evaluate(({ BrowserWindow }, { width, height }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(width, height)
    win.center()
    win.focus()
  }, { width, height })
  if (values.fullscreen) await page.evaluate(() => window.arcadeDesktop.toggleFullscreen())
  await wait(1000)
  report.runtime.fullscreen = await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    return win.isFullScreen() || (process.platform === 'darwin' && win.isSimpleFullScreen())
  })
  if (!!values.fullscreen !== report.runtime.fullscreen) throw Error('Requested window mode was not applied')
  report.viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }))
  await metrics(app)
  await wait(1200)
  report.menu = await metrics(app)
  console.log(report.runtime.title, report.menuMs, 'ms', report.viewport, report.runtime.features.webgl)
  if (cycles) await returnTrips(app, page, standalone)
  await page.addInitScript(installFlightMeter, {
    gpu: values.gpu, hud: values.hud, saves: values.saves, trace: !!values.trace, desync: values.desync,
    noAA: values['no-aa'], power: values.power, rumble: values.rumble,
  })
  // Measure acknowledged desktop file writes without reading any save data.
  await app.evaluate(({ ipcMain }) => {
    let start
    globalThis.desktopWrites = []
    ipcMain.prependListener('arcade:storage', () => { start = performance.now() })
    ipcMain.on('arcade:storage', (_, request) => {
      if (request.method === 'setItem') globalThis.desktopWrites.push({ ms: performance.now() - start, size: request.value.length })
    })
  })
  for (const name of routes) {
    const [path, route] = scenes[name]
    if (fixtures[name]) {
      await page.evaluate(({ key, save, standalone }) => {
        const storage = standalone ? window.arcadeDesktop.storage : localStorage
        storage.setItem(key, save)
      }, { key: dayKey, save: fixtures[name], standalone })
      await app.evaluate(() => { globalThis.desktopWrites.length = 0 })
    }
    const cdp = await page.context().newCDPSession(page)
    if (values.cpu) {
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.start')
    }
    const before = performance.now()
    await page.goto('arcade://game/chopper-valley/' + path)
    await page.waitForFunction(() => window.draws?.length >= 1 && !!document.querySelector('[data-flight]')).catch(async err => {
      console.error(name, await page.evaluate(() => [location.pathname, window.draws?.length, document.body.innerText.slice(0, 350)]))
      throw err
    })
    const readyMs = Math.round(performance.now() - before)
    if (name === 'hoist') await page.locator('[data-slot="resume"]').click()
    // Leave previous-page shutdown and the initial checkpoint out of
    // periodic autosave timings. Keep these transitions separately.
    const transitionWrites = await app.evaluate(() => globalThis.desktopWrites.splice(0))
    await page.evaluate(() => { window.writes.length = window.checkpoints.length = 0 })
    const graphics = await page.evaluate(() => {
      const { graphics: profile, scenery } = document.querySelector('[data-flight]').dataset
      return { ...window.graphics, profile, scenery }
    })
    if (values.graphics && values.graphics !== graphics.profile) throw Error('Graphics setting did not apply')
    if (/swiftshader|llvmpipe/i.test(graphics.device)) throw Error('Software renderer detected: ' + graphics.device)
    if (values.trace) await cdp.send('Tracing.start', {
      transferMode: 'ReturnAsStream', streamFormat: 'json',
      traceConfig: { includedCategories: ['viz', 'cc', 'blink.user_timing', 'devtools.timeline', 'gpu', 'v8'] },
    })
    await metrics(app)
    const samples = [], heap = []
    let sampling = true
    const samplingTask = (async () => {
      while (sampling) {
        await wait(1000)
        if (sampling) {
          const processes = await metrics(app)
          samples.push(processes)
          const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
          heap.push({ usedMiB: Math.round(usedSize / 1048576), bufferMiB: Math.round(backingStorageSize / 1048576) })
          if (samples.length % 30 === 0) {
            const working = processes.reduce((total, p) => total + p.workingMiB, 0)
            console.log(name, samples.length, 'samples, working set', working, 'MiB, renderer', heap.at(-1))
          }
        }
      }
    })()
    let measurements
    try { measurements = await page.evaluate(playFlight, route) }
    finally { sampling = false; await samplingTask }
    if (values.cpu) {
      const file = resolve(values.cpu + '-' + name + '.cpuprofile')
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify((await cdp.send('Profiler.stop')).profile))
    }
    let trace
    if (values.trace) {
      const file = resolve(values.trace + '-' + name + '.json')
      mkdirSync(dirname(file), { recursive: true })
      trace = await finishTrace(cdp, file)
    }
    await cdp.detach()
    const recorded = await page.evaluate(() => ({
      writes: window.writes, probes: window.probes, links: window.links, checkpoints: window.checkpoints,
    }))
    const diskWrites = await app.evaluate(() => globalThis.desktopWrites.splice(0))
    const scene = { name, readyMs, graphics, measurements, ...recorded, diskWrites, transitionWrites, samples, heap, trace }
    if (values.footprint) scene.physicalMiB = await physicalMemory(app)
    scene.summary = summarizeScene(scene)
    report.scenes.push(scene)
    checkpoint()
    if (errors.length) throw Error(errors.join('\n'))
    console.log(name, readyMs, 'ms to flight', graphics.device)
    console.table(measurements)
  }
  await app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (process.platform === 'darwin' && win.isSimpleFullScreen()) win.setSimpleFullScreen(false)
    if (win.isFullScreen()) {
      await new Promise(resolve => {
        win.once('leave-full-screen', resolve)
        win.setFullScreen(false)
      })
    }
    win.minimize()
  })
  await wait(1500)
  const count = await page.evaluate(() => ({ draws: window.draws.length, ...window.flightMeter }))
  await metrics(app)
  await wait(3500)
  report.minimized = await metrics(app)
  report.background = await page.evaluate(count => ({
    visibility: document.visibilityState, focus: document.hasFocus(), draws: window.draws.length - count.draws,
    callbacks: window.flightMeter.refreshes - count.refreshes, polls: window.flightMeter.polls - count.polls,
    paused: !!document.querySelector('[data-slot="resume"]'),
  }), count)
  report.background.minimized = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized())
  report.completed = true
  checkpoint()
  const markdown = values.json.replace(/\.json$/i, '') + '.md'
  writeFileSync(markdown, desktopReport(report, baseline))
  console.log('Report saved to', markdown)
} finally {
  try { await app?.close() } finally { rmSync(directory, { force: true, recursive: true }) }
}
