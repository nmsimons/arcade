const CAPACITY = 1024
const WINDOW_MS = 2000
const PUBLISH_MS = 500

export interface PerformanceSummary {
  fps: number
  frameMs: number
  p95Ms: number
  worstMs: number
  updateMs: number
  drawMs: number
  steps: number
  discardedMs: number
  slowFrames: number
  seconds: number
  history: { time: number; ms: number }[]
}

export interface PerformanceSnapshot extends PerformanceSummary {
  width: number
  height: number
  scale: number
  dpr: number
  shadows: 'full' | 'structural'
  lighting: { lights: number; edges: number; bufferBytes: number; backend: 'gpu' | 'canvas' | 'webgl' } | null
}

/** Opt-in, bounded frame history. Uses raw rAF intervals, never the physics dt cap. */
export class PerformanceMonitor {
  private times = new Float64Array(CAPACITY)
  private intervals = new Float64Array(CAPACITY)
  private updates = new Float64Array(CAPACITY)
  private draws = new Float64Array(CAPACITY)
  private discarded = new Float64Array(CAPACITY)
  private stepCounts = new Float64Array(CAPACITY)
  private cursor = 0
  private count = 0
  private previous: number | null = null
  private published = 0

  reset() {
    this.cursor = 0; this.count = 0; this.previous = null; this.published = 0
  }

  record(now: number, updateMs: number, drawMs: number, steps: number, discardedMs = 0): PerformanceSummary | null {
    const previous = this.previous
    this.previous = now
    if (previous === null) { this.published = now; return null }
    const interval = now - previous
    if (interval <= 0) return null
    const index = this.cursor
    this.discarded[index] = discardedMs
    this.times[index] = now; this.intervals[index] = interval
    this.updates[index] = updateMs; this.draws[index] = drawMs; this.stepCounts[index] = steps
    this.cursor = (index + 1) % CAPACITY
    this.count = Math.min(this.count + 1, CAPACITY)
    if (now - this.published < PUBLISH_MS) return null
    this.published = now
    const history: PerformanceSummary['history'] = []
    let elapsed = 0, update = 0, draw = 0, ticks = 0, dropped = 0, slowFrames = 0
    for (let offset = this.count; offset > 0; offset--) {
      const i = (this.cursor - offset + CAPACITY) % CAPACITY
      if (this.times[i] <= now - WINDOW_MS) continue
      const ms = this.intervals[i]
      history.push({ time: this.times[i] - now, ms })
      dropped += this.discarded[i]
      elapsed += ms; update += this.updates[i]; draw += this.draws[i]; ticks += this.stepCounts[i]
      if (ms > 1000 / 30) slowFrames++
    }
    const sorted = history.map(frame => frame.ms).sort((a, b) => a - b), count = sorted.length
    return {
      fps: count * 1000 / elapsed, frameMs: elapsed / count,
      p95Ms: sorted[Math.ceil(count * .95) - 1], worstMs: sorted[count - 1],
      updateMs: update / count, drawMs: draw / count, steps: ticks / count,
      discardedMs: dropped, slowFrames, seconds: elapsed / 1000, history,
    }
  }
}

/** ?hitches=1. Keep just the worst gap in this stretch of play, in memory.
 * Charge time to the callback that preceded the gap, never its catch-up frame.
 * "Between" includes presentation, other browser tasks and normal vsync waits. */
export class HitchMonitor {
  private start = -1
  private frames = 0
  private slow = 0
  private worst = 0
  private summary = ''
  private input = 0
  private simulation = 0
  private audio = 0
  private background = 0
  private draw = 0
  private x = 0
  private renderer = ''

  reset() {
    this.start = -1
    this.frames = this.slow = this.worst = 0
    this.summary = ''
  }

  begin(now: number) {
    if (this.start >= 0) {
      const gap = now - this.start
      this.frames++
      if (gap >= 50) this.slow++
      if (gap > this.worst) {
        this.worst = gap
        const ms = Math.round
        this.summary = `${this.renderer} at x=${ms(this.x)}. Worst ${ms(gap)} ms. Input ${ms(this.input - this.start)}, physics ${ms(this.simulation - this.input)}, audio ${ms(this.audio - this.simulation)}, saves/prep ${ms(this.background - this.audio)}, draw ${ms(this.draw - this.background)}, between frames ${ms(now - this.draw)} ms.`
      }
    }
    this.start = now
  }

  end(input: number, simulation: number, audio: number, background: number, draw: number, x: number, renderer: string) {
    this.input = input; this.simulation = simulation; this.audio = audio
    this.background = background; this.draw = draw; this.x = x; this.renderer = renderer
  }

  report() {
    return this.frames ? `${this.slow}/${this.frames} frames ≥50 ms. ${this.summary}` : 'No frame intervals recorded yet.'
  }
}
