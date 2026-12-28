import test from 'node:test'
import assert from 'node:assert/strict'
import { gcPauses } from '../scripts/profile-gc.mjs'

const marker = (message, ts) => ({ pid: 1, tid: 2, name: 'TimeStamp', ts, args: { data: { message } } })
const start = marker('perf-input', 1000), end = marker('perf-end', 101000)
const pause = (name, ts, dur) => ({ pid: 1, tid: 2, ph: 'X', name, ts, dur })

test('the profiler counts a collection only once when V8 and DevTools both report it', () => {
  const result = gcPauses([start, pause('V8.GC_SCAVENGER', 3010, 470), pause('MinorGC', 3000, 500),
    pause('MajorGC', 21000, 3000), pause('V8.GC_MARK_COMPACTOR', 21010, 2900),
    pause('V8.GC_SCAVENGER', 9000, 200), end])
  assert.deepEqual(result, {
    seconds: .1, minorCount: 2, minorMs: .7, minorWorstMs: .5,
    majorCount: 1, majorMs: 3, majorWorstMs: 3, gcPercent: 3.7,
  })
})

test('time only the measured part of a collection on the page thread', () => {
  assert.equal(gcPauses([start]), null)
  assert.equal(gcPauses([end]), null)
  const result = gcPauses([pause('MinorGC', 750, 500), start, pause('MinorGC', 1250, 500),
    { ...pause('MinorGC', 9000, 1000), pid: 2 }, { ...pause('MinorGC', 8200, 2000), tid: 3 },
    pause('V8.GC_MARK_COMPACTOR', 100250, 5000), end])
  assert.deepEqual(result, {
    seconds: .1, minorCount: 2, minorMs: .8, minorWorstMs: .5,
    majorCount: 1, majorMs: .8, majorWorstMs: .75, gcPercent: 1.5,
  })
})
