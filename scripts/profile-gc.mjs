/** Chrome can report one pause both as a DevTools collection and as a
 * nested V8 task. Measure their union on the thread that marked the run. */
export function gcPauses(events) {
  const start = events.find(e => e.name === 'TimeStamp' && e.args?.data?.message === 'perf-input')
  if (!start) return null
  const onPage = e => e.pid === start.pid && e.tid === start.tid
  const end = events.find(e => e.name === 'TimeStamp' && e.args?.data?.message === 'perf-end' && onPage(e))
  if (!end || end.ts <= start.ts) return null
  const spans = []
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur || !onPage(e)) continue
    const major = e.name === 'MajorGC' || e.name === 'V8.GC_MARK_COMPACTOR'
    if (!major && e.name !== 'MinorGC' && e.name !== 'V8.GC_SCAVENGER') continue
    const from = Math.max(e.ts, start.ts), to = Math.min(e.ts + e.dur, end.ts)
    if (from < to) spans.push({ from, to, major })
  }
  const pauses = []
  for (const span of spans.sort((a, b) => a.from - b.from)) {
    const last = pauses.at(-1)
    if (last && span.from < last.to) {
      last.to = Math.max(last.to, span.to)
      last.major ||= span.major
    } else pauses.push(span)
  }
  const minor = [], major = []
  for (const span of pauses) (span.major ? major : minor).push((span.to - span.from) / 1000)
  const sum = list => list.reduce((a, b) => a + b, 0)
  const seconds = (end.ts - start.ts) / 1e6
  return {
    seconds: +seconds.toFixed(1),
    minorCount: minor.length, minorMs: +sum(minor).toFixed(1), minorWorstMs: +Math.max(0, ...minor).toFixed(2),
    majorCount: major.length, majorMs: +sum(major).toFixed(1), majorWorstMs: +Math.max(0, ...major).toFixed(2),
    gcPercent: +(100 * (sum(minor) + sum(major)) / 1000 / seconds).toFixed(2),
  }
}
