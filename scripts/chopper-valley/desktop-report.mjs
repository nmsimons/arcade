import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

function percentile(values, q) {
  const filtered = values.filter(Number.isFinite).sort((a, b) => a - b)
  return filtered.length ? +filtered[Math.floor((filtered.length - 1) * q)].toFixed(2) : null
}

const median = values => percentile(values, .5)
const stats = values => ({
  count: values.length, median: median(values), p95: percentile(values, .95),
  p99: percentile(values, .99), worst: percentile(values, 1),
})

// Electron writes one Chrome trace event per line. Keep the small subset
// needed for pairing. A minute of raw Chromium events can be hundreds of MB.
export async function readFrameTrace(file) {
  const frames = [], presented = new Map(), inputs = new Map(), responses = []
  const collections = [], layouts = [], draws = []
  let renderer
  for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
    if (!/"name":"(?:AnimationFrame(?:::Presentation)?|MinorGC|MajorGC|Layout|valley-draw|valley-(?:input|response)-\d+)"/.test(line)) continue
    const e = JSON.parse(line.trim().replace(/,$/, ''))
    if (e.name === 'AnimationFrame' && e.ph === 'b' && e.args.id) frames.push(e)
    if (e.name === 'AnimationFrame::Presentation') presented.set(e.args.id, e.ts)
    if (e.name === 'valley-draw') { renderer = e.pid; draws.push(e.ts) }
    if (e.name.startsWith('valley-input-')) {
      renderer = e.pid
      inputs.set(e.name.slice(13), e.ts)
    }
    if (e.name.startsWith('valley-response-')) responses.push(e)
    if (e.name.endsWith('GC') && e.ph === 'X') collections.push(e)
    if (e.name === 'Layout' && e.ph === 'X') layouts.push(e)
  }
  renderer ??= frames[0]?.pid
  const all = frames.filter(f => f.pid === renderer).sort((a, b) => a.ts - b.ts)
  // Chromium may poll the controller at 120 Hz while submitting just 60
  // world frames. Exclude the no-draw callbacks from the queue estimate.
  draws.sort((a, b) => a - b)
  let at = 0
  const main = all.filter((f, i) => {
    while (draws[at] < f.ts) at++
    return draws[at] < (all[i + 1]?.ts ?? Infinity)
  })
  const durations = rows => stats(rows.filter(e => e.pid === renderer).map(e => e.dur / 1000))
  const times = [], queue = [], inputMs = [], frameMs = []
  const pending = []
  for (const f of main) {
    const end = presented.get(f.args.id)
    if (!(end >= f.ts)) continue
    while (pending.length && pending[0] <= f.ts) pending.shift()
    queue.push(pending.length)
    pending.push(end)
    pending.sort((a, b) => a - b)
    frameMs.push((end - f.ts) / 1000)
    times.push(end)
  }
  // Each response mark runs at the end of the game callback, inside its
  // AnimationFrame. Don't attach a missing presentation to an unrelated frame.
  for (const response of responses) {
    const start = inputs.get(response.name.slice(16))
    const frame = main.findLast(f => f.ts <= response.ts)
    const end = frame && presented.get(frame.args.id)
    if (start <= response.ts && end >= response.ts) inputMs.push((end - start) / 1000)
  }
  const unique = [...new Set(times)].sort((a, b) => a - b)
  return {
    presentationIntervalsMs: stats(unique.slice(1).map((t, i) => (t - unique[i]) / 1000)),
    frameToPresentationMs: stats(frameMs), earlierFramesInFlight: stats(queue),
    inputToPresentationMs: stats(inputMs), gcMs: durations(collections), layoutMs: durations(layouts),
  }
}

const sum = (rows, key) => rows.reduce((value, row) => value + (row[key] || 0), 0)
const mean = values => values.length ? +(values.reduce((a, b) => a + b) / values.length).toFixed(2) : null
const change = samples => {
  if (samples.length < 10) return null
  const size = Math.min(30, Math.floor(samples.length / 3))
  return +(median(samples.slice(-size)) - median(samples.slice(0, size))).toFixed(1)
}

export function summarizeProcesses(samples) {
  const types = [...new Set(samples.flat().map(p => p.type))]
  const summary = rows => {
    const working = rows.map(list => sum(list, 'workingMiB'))
    return {
      cpu: mean(rows.map(list => sum(list, 'cpu'))), workingMiB: median(working),
      peakMiB: percentile(working, 1), changeMiB: change(working),
      wakeups: rows.some(list => list.some(p => Number.isFinite(p.wakeups)))
        ? mean(rows.map(list => sum(list, 'wakeups'))) : null,
    }
  }
  return {
    total: summary(samples),
    byType: Object.fromEntries(types.map(type => [type, summary(samples.map(list => list.filter(p => p.type === type)))])),
  }
}

export function summarizeScene(scene) {
  const { samples, heap = [], probes = [], diskWrites = [], writes = [], checkpoints = [] } = scene
  return {
    processes: summarizeProcesses(samples),
    heapMiB: stats(heap.map(h => h.usedMiB)), heapChangeMiB: change(heap.map(h => h.usedMiB)),
    arrayBuffersMiB: stats(heap.map(h => h.bufferMiB)),
    pollMs: stats(probes.map(p => p.pollMs)), responseMs: stats(probes.map(p => p.responseMs)),
    pollToClearMs: stats(probes.map(p => p.pollToClearMs).filter(Number.isFinite)),
    fileWritesMs: stats(diskWrites.map(w => w.ms)), localStorageMs: stats(writes.map(w => w.ms)),
    snapshotMs: stats(checkpoints.map(w => w.ms)), saveIntervalMs: stats(checkpoints.map(w => w.intervalMs).filter(Number.isFinite)),
  }
}

// Collapse matching routes only. Normalize misses so different lengths do
// not turn a longer run into an apparent regression.
export function compareRuns(before, run) {
  const common = [...new Set(run.scenes.map(s => s.name))].filter(name => before.scenes.some(s => s.name === name))
  const matched = r => r.scenes.filter(s => common.includes(s.name))
  const measurements = r => matched(r).flatMap(s => s.measurements)
  const rows = []
  function compare(name, read) {
    const a = read(before), b = read(run)
    if (!Number.isFinite(a) || !Number.isFinite(b)) return
    const change = +(b - a).toFixed(2)
    rows.push([name, a, b, change > 0 ? '+' + change : String(change)])
  }
  compare('Menu ms', r => r.menuMs)
  compare('To gameplay ms', r => r.playableMs)
  compare('Gameplay CPU %', r => summarizeProcesses(matched(r).flatMap(s => s.samples)).total.cpu)
  compare('Mean physical MiB', r => {
    const sizes = matched(r).map(s => s.physicalMiB?.total)
    return sizes.every(Number.isFinite) ? mean(sizes) : null
  })
  compare('Misses per 1,000 draws', r => {
    const draws = measurements(r)
    return +(1000 * sum(draws, 'missed') / sum(draws, 'frames')).toFixed(2)
  })
  compare('HUD writes per draw', r => {
    const draws = measurements(r)
    return r.options.hud ? +(sum(draws, 'hudChanges') / sum(draws, 'frames')).toFixed(2) : null
  })
  compare('Minimized CPU %', r => r.background?.minimized ? summarizeProcesses([r.minimized]).total.cpu : null)
  return { common, rows }
}

export function desktopReport(result, baseline) {
  const reports = [baseline, result].filter(Boolean)
  const lines = ['# Chopper Valley desktop benchmark', '']
  if (baseline) lines.push('Rows marked Before come from the comparison file. Check the settings below before interpreting differences.', '')
  const label = r => r === baseline ? 'Before' : 'Run'
  const rows = (header, data) => {
    lines.push('| ' + header.join(' | ') + ' |', '|' + ' --- |'.repeat(header.length))
    for (const row of data) lines.push('| ' + row.map(v => v ?? '–').join(' | ') + ' |')
    lines.push('')
  }
  if (baseline) {
    const changes = compareRuns(baseline, result)
    if (changes.common.length) {
      lines.push('Gameplay comparisons cover ' + changes.common.join(', ') + '. CPU averages the one-second samples. Physical memory averages route-end samples.', '')
    } else lines.push('The two reports have no gameplay routes in common.', '')
    rows(['Metric', 'Before', 'Run', 'Run minus before'], changes.rows)
  }
  for (const r of reports) {
    const { viewport: v, runtime: rt } = r
    lines.push('**' + label(r) + '** ' + rt.title + ' · ' + r.date + ' · ' + rt.platform + ' ' + rt.arch +
      ' · Electron ' + rt.electron + ' · Chromium ' + rt.chrome + ' · ' + v.width + '×' + v.height + ' @ ' + v.dpr +
      '× · ' + +rt.refreshHz.toFixed(2) + ' Hz · ' + (r.options.fullscreen ? 'fullscreen' : 'windowed') +
      ' · ' + (r.options.warm ? 'repeat launch' : 'fresh profile') + ' · ' + (r.scenes[0]?.graphics.profile ?? 'original') +
      ' · ' + r.scenes[0]?.graphics.device, '')
    if (r.machine) lines.push([r.machine.model, r.machine.logicalProcessors + ' logical processors',
      r.machine.memoryMiB + ' MiB installed', 'OS release ' + r.machine.osRelease].join(' · '), '')
    const flags = Object.entries(r.options).filter(([key, value]) => !!value && ![
      'json', 'executable', 'compare', 'product', 'scenes', 'size', 'seconds', 'warm', 'fullscreen', 'graphics', 'stable', 'preview',
    ].includes(key)).map(([key, value]) => '--' + key + (typeof value === 'boolean' || key === 'cpu' || key === 'trace' ? '' : '=' + value))
    if (flags.length) lines.push('Enabled probes and overrides include `' + flags.join(' ') + '`.', '')
    if (rt.features) lines.push(['webgl', 'gpu_compositing', '2d_canvas', 'rasterization', 'skia_graphite']
      .filter(key => rt.features[key]).map(key => key + ' ' + rt.features[key]).join(' · '), '')
  }
  rows(['Build', 'Menu ms', 'To gameplay ms', 'Menu CPU %', 'Minimized CPU %', 'Minimized GPU process CPU %', 'Idle wakeups/s', 'Minimized draws', 'Minimized callbacks', 'Minimized polls'],
    reports.map(r => [label(r), r.menuMs, r.playableMs, summarizeProcesses([r.menu]).total.cpu,
      summarizeProcesses([r.minimized]).total.cpu, summarizeProcesses([r.minimized]).byType.GPU?.cpu,
      summarizeProcesses([r.minimized]).total.wakeups, r.background?.minimized ? r.background.draws : null,
      r.background?.minimized ? r.background.callbacks : null, r.background?.minimized ? r.background.polls : null]))
  const trips = reports.flatMap(r => (r.trips ?? []).flatMap(t => ['play', 'title'].map(view => {
    const item = t[view]
    return [label(r), t.cycle, view, item.heapMiB, item.bufferMiB, sum(item.processes, 'workingMiB'),
      item.physicalMiB?.total, item.dom.documents, item.dom.nodes, item.dom.jsEventListeners]
  })))
  if (trips.length) rows(['Build', 'Visit', 'Screen', 'Heap MiB', 'Buffers MiB', 'Working MiB', 'Physical MiB', 'Documents', 'Nodes', 'Listeners'], trips)
  const scenes = reports.flatMap(r => r.scenes.map(s => ({ ...s, hud: r.options.hud, label: label(r), summary: s.summary ?? summarizeScene(s) })))
  if (scenes.some(s => s.physicalMiB)) rows(['Build', 'Route', 'Physical MiB', 'Browser MiB', 'Renderer MiB', 'GPU process MiB'],
    scenes.filter(s => s.physicalMiB).map(({ label, name, physicalMiB: p }) =>
      [label, name, p.total, p.byType.Browser, p.byType.Tab, p.byType.GPU]))
  rows(['Build', 'Route', 'Load ms', 'CPU %', 'Working MiB', 'Peak MiB', 'Δ MiB', 'Heap MiB', 'Δ heap MiB', 'File writes', 'Worst write ms'],
    scenes.map(({ label, name, readyMs, summary: s }) => {
      const p = s.processes.total
      return [label, name, readyMs, p.cpu, p.workingMiB, p.peakMiB, p.changeMiB, s.heapMiB.median, s.heapChangeMiB,
        s.fileWritesMs.count, s.fileWritesMs.worst]
    }))
  rows(['Build', 'Route', 'Scene', 'Buffer', 'FPS', 'p95 ms', 'p99 ms', 'Worst ms', 'Missed', 'Refresh p99 ms', 'Callback ms', 'GPU ms', 'GPU p99 ms', 'HUD writes/frame'],
    scenes.flatMap(s => s.measurements.map(m => [s.label, s.name, m.scene, m.sizes, m.perSecond, m.p95Ms, m.p99Ms,
      m.worstMs, m.missed, m.refreshP99, m.callbackMs, m.gpuMs, m.gpuP99, s.hud ? (m.hudChanges / m.frames).toFixed(1) : null])))
  rows(['Build', 'Route', 'Process', 'CPU %', 'Wakeups/s', 'Working MiB', 'Peak MiB'],
    scenes.flatMap(s => Object.entries(s.summary.processes.byType).map(([type, p]) =>
      [s.label, s.name, type, p.cpu, p.wakeups, p.workingMiB, p.peakMiB])))
  const latency = scenes.filter(s => s.trace || s.probes?.length)
  const instruments = scenes.filter(s => s.hud).flatMap(s => s.measurements.filter(m => m.hudMs != null).map(m => [
    s.label, m.scene, m.hudMs, m.hudP99, m.callbackMs, m.callbackP99,
  ]))
  if (instruments.length) rows(['Build', 'Scene', 'Instruments ms', 'Instruments p99 ms', 'Callback ms', 'Callback p99 ms'], instruments)
  const controller = scenes.flatMap(s => s.measurements.filter(m => m.pollHz != null).map(m => [
    s.label, m.scene, m.targetHz, m.callbackHz, m.pollHz, m.pulses, m.resets,
  ]))
  if (controller.length) rows(['Build', 'Scene', 'Target FPS', 'Callback Hz', 'Polls/s', 'Rumble requests', 'Stops'], controller)
  if (latency.length) rows(['Build', 'Route', 'Probes', 'Poll ms', 'Poll to clear ms', 'Draw ms', 'Presented ms', 'Presented p95 ms', 'In flight', 'Presentation p99 ms', 'Worst GC ms'],
    latency.map(({ label, name, summary: s, trace: t }) => [label, name, s.pollMs.count, s.pollMs.median, s.pollToClearMs?.median, s.responseMs.median,
      t?.inputToPresentationMs.median, t?.inputToPresentationMs.p95, t?.earlierFramesInFlight.median,
      t?.presentationIntervalsMs.p99, t?.gcMs.worst]))
  const saves = scenes.filter(s => s.checkpoints?.length || s.writes?.length || s.diskWrites?.length)
  if (saves.length) rows(['Build', 'Route', 'Snapshots', 'Worst JSON ms', 'Worst save interval ms', 'Worst localStorage ms', 'File writes', 'Worst file ms'],
    saves.map(({ label, name, summary: s }) => [label, name, s.snapshotMs?.count, s.snapshotMs?.worst,
      s.saveIntervalMs?.worst, s.localStorageMs.worst, s.fileWritesMs.count, s.fileWritesMs.worst]))
  lines.push('Gameplay timing counts WebGL world draws. Missed counts estimate skipped target intervals. Refresh p99 uses display timestamps for callbacks that drew the world. Callback and GPU times are medians unless marked p99. GPU timer queries cover the portion from the first clear, including shadow passes, to the end of the callback. Tracing and sampling add overhead.', '',
    'Working sets are sampled and summed across processes, including shared pages. Physical memory is a separate macOS footprint sample after each route when requested. Changes compare the first and last windows of up to 30 samples. Heap covers used renderer JS memory. Idle wakeups and process CPU are power proxies. Minimized counts span 3.5 seconds. The driver uses Playwright and an isolated profile.', '',
    'Save intervals span consecutive world draws around a flight snapshot. JSON measures the main snapshot serialization. File writes measure storage work in the main process. Navigation and initial checkpoints are separate in the JSON.', '',
    'Input uses a simulated controller and optional virtual rumble actuator. Poll to clear includes simulation through the first color clear. Draw measures through the callback that displayed the changed light state. Presented uses Chromium frame timestamps when available. Neither includes physical controller or panel latency.', '')
  return lines.join('\n')
}
