import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import { compareRuns, readFrameTrace, summarizeProcesses, summarizeScene } from '../scripts/chopper-valley/desktop-report.mjs'
import { installFlightMeter } from '../scripts/chopper-valley/playback.mjs'

test('GPU samples include shadow clears, count two views once and discard disjoint timers', () => {
  const calls = []
  let disjoint = false
  class WebGL2RenderingContext {
    COLOR_BUFFER_BIT = 1
    DEPTH_BUFFER_BIT = 2
    getExtension(name) {
      if (name === 'EXT_disjoint_timer_query_webgl2') return { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }
    }
    getParameter(id) { return id === 2 ? disjoint : 'test' }
    getContextAttributes() { return {} }
    createQuery() { return {} }
    beginQuery() { calls.push('start') }
    endQuery() { calls.push('end') }
    deleteQuery() { calls.push('delete') }
    QUERY_RESULT_AVAILABLE = 3
    getQueryParameter(_, key) { return key === 3 ? true : 4300000 }
    clear(mask) { calls.push(mask) }
  }
  const gl = new WebGL2RenderingContext()
  const timeline = { currentTime: 0 }
  const window = { requestAnimationFrame: fn => fn(++timeline.currentTime) }
  // Execute the same self-contained initializer Playwright injects.
  runInNewContext('(' + installFlightMeter + ')({ gpu: true })', {
    window, navigator: {}, WebGL2RenderingContext, document: { timeline }, performance, Storage: class {},
  })
  window.requestAnimationFrame(() => gl.clear(1))
  calls.length = 0
  const twoViews = () => window.requestAnimationFrame(() => {
    gl.clear(2)
    gl.clear(3)
    gl.clear(3)
  })
  twoViews()
  assert.deepEqual(calls, ['start', 2, 3, 3, 'end', 'delete'])
  assert.equal(window.draws.length, 2)
  assert.equal(window.draws[1].passes, 2)
  assert.equal(window.draws[1].gpuMs, 4.3)
  disjoint = true
  twoViews()
  assert.equal(window.draws[2].gpuMs, undefined)
})

test('desktop samples add helpers of the same type, tolerate turnover and compare early to late windows', () => {
  const samples = Array.from({ length: 90 }, (_, index) => [
    { type: 'Browser', cpu: 1, workingMiB: 100, wakeups: 12 },
    { type: 'Tab', cpu: 3, workingMiB: 70 },
    { type: 'Tab', cpu: 1, workingMiB: index < 30 ? 20 : 40 },
    ...(index === 40 ? [{ type: 'GPU', cpu: 9, workingMiB: 120 }] : []),
  ])
  const { total, byType } = summarizeProcesses(samples)
  assert.equal(total.cpu, 5.1)
  assert.equal(total.changeMiB, 20)
  assert.equal(total.peakMiB, 330)
  assert.equal(total.wakeups, 12)
  assert.equal(byType.Tab.wakeups, null)
  assert.equal(summarizeProcesses([[{ type: 'Browser', wakeups: null }]]).total.wakeups, null)
  assert.equal(byType.Tab.cpu, 4)
  assert.equal(byType.Tab.workingMiB, 110)
  assert.equal(byType.GPU.workingMiB, 0)
  assert.equal(summarizeProcesses([]).total.cpu, null)
  const result = summarizeScene({ samples: samples.slice(0, 3),
    diskWrites: [{ ms: 4 }, { ms: 7 }], checkpoints: [{ ms: .1 }, { ms: .2, intervalMs: 17 }],
    probes: [{ pollMs: 2, responseMs: 7 }],
  })
  assert.equal(result.processes.total.changeMiB, null)
  assert.equal(result.fileWritesMs.worst, 7)
  assert.equal(result.saveIntervalMs.worst, 17)
  assert.equal(result.snapshotMs.worst, .2)
  assert.equal(result.pollMs.count, 1)
  assert.equal(result.responseMs.median, 7)
})

test('the comparison uses common routes, normalizes frame counts and omits unsupported metrics', () => {
  const scene = (name, cpu, frames) => ({
    name, samples: [[{ type: 'Tab', workingMiB: 42, cpu }]],
    measurements: [{ frames, missed: 2, hudChanges: frames * 3 }],
  })
  const before = { options: { hud: true }, menuMs: 600, scenes: [scene('summer', 6, 1000), scene('night', 80, 10)] }
  const run = { options: { hud: true }, menuMs: 650, scenes: [scene('summer', 4, 2000)] }
  assert.deepEqual(compareRuns(before, run), {
    common: ['summer'],
    rows: [['Menu ms', 600, 650, '+50'], ['Gameplay CPU %', 6, 4, '-2'],
      ['Misses per 1,000 draws', 2, 1, '-1'], ['HUD writes per draw', 3, 3, '0']],
  })
  run.scenes = []
  assert.deepEqual(compareRuns(before, run).rows, [['Menu ms', 600, 650, '+50']])
})

test('frame trace pairs the response with its own presentation and skips controller-only callbacks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-trace-'))
  const file = join(dir, 'events.json')
  const frame = (id, ts) => ({ name: 'AnimationFrame', ph: 'b', args: { id }, ts, pid: 1 })
  const present = (id, ts) => ({ name: 'AnimationFrame::Presentation', args: { id }, ts, pid: 1 })
  const mark = (name, ts) => ({ name: 'valley-' + name, ts, pid: 1 })
  try {
    const rows = [
      mark('input-1', 500), frame(1, 1000), mark('draw', 2000), mark('response-1', 2200),
      frame(2, 9000), present(2, 15000),
      frame(3, 17000), mark('draw', 18500), present(1, 33000), present(3, 49000),
      mark('input-2', 28000), frame(4, 34000), mark('draw', 36000), mark('response-2', 36200),
      { name: 'Layout', ph: 'X', pid: 1, dur: 2000 }, { name: 'MinorGC', ph: 'X', pid: 1, dur: 400 },
      { name: 'MajorGC', ph: 'X', pid: 2, dur: 7000 },
    ]
    writeFileSync(file, '{"traceEvents":[\n' + rows.map(row => JSON.stringify(row)).join(',\n') + '\n]}')
    const result = await readFrameTrace(file)
    assert.equal(result.frameToPresentationMs.count, 2)
    assert.equal(result.presentationIntervalsMs.median, 16)
    assert.equal(result.earlierFramesInFlight.worst, 1)
    assert.equal(result.inputToPresentationMs.count, 1)
    assert.equal(result.inputToPresentationMs.median, 32.5)
    assert.equal(result.gcMs.worst, .4)
    assert.equal(result.layoutMs.worst, 2)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
