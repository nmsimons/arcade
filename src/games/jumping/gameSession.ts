import type { Run } from './challenge.ts'
import type { FacilityPlace } from './facility.ts'
import type { JumpLevel } from './level.ts'
import { STEP } from './model.ts'
import type { TrialOutcome } from './trials.ts'

/** Scores follow simulated time. A stalled frame can advance at most six steps. */
export class GameClock {
  private previous: number | null = null
  private remainder = 0
  private held: number | null = null
  steps = 0
  discardedMs = 0
  get shown() { return this.steps - 1 + (this.held ?? this.remainder / STEP) }

  frame(now: number, playing: boolean) {
    const elapsed = this.previous === null ? 0 : Math.max(0, now - this.previous)
    this.previous = now
    const dt = Math.min(.05, elapsed / 1000)
    this.discardedMs = playing ? Math.max(0, elapsed - 50) : 0
    const resumed = playing && this.held !== null
    if (playing) { this.held = null; this.remainder += dt }
    else { this.held ??= this.remainder / STEP; this.remainder = 0 }
    return { dt, resumed }
  }
  takeStep(updateMs = 0) {
    if (this.remainder < STEP) return false
    // Once physics has spent a full 30 Hz frame, let the browser paint and
    // deliver input before doing more work. Keep the interpolation fraction
    // and count excess whole ticks like the elapsed-time cap above.
    if (updateMs >= 1000 / 30) {
      const excess = Math.floor(this.remainder / STEP) * STEP
      this.remainder -= excess
      this.discardedMs += excess * 1000
      return false
    }
    this.remainder -= STEP
    this.steps++
    return true
  }
  finish() { this.remainder = 0 }
}

/** Own requested and active locations independently. The router can supersede a pending
 * preparation without turning its destination into the place that gets autosaved. */
export class GameSession {
  place: FacilityPlace | null = null
  ready = false
  pending: { controller: AbortController; place: FacilityPlace | null } | null = null
  // A direct load may still be planning robot routes after the room opens
  // and pending is cleared. Cached facility workers have their own lifetime.
  private preparation?: AbortController
  private readonly finished = new WeakSet<Run>()
  private attempt: { run: Run; key: string; resumes: boolean } | null = null

  prepare(place: FacilityPlace | null) {
    this.cancel()
    this.ready = false
    this.preparation = new AbortController()
    return this.pending = { controller: this.preparation, place }
  }
  cancel() {
    this.preparation?.abort()
    this.preparation = undefined
    this.pending = null
  }
  activate(request: NonNullable<GameSession['pending']>) {
    if (this.pending !== request) return false
    this.place = request.place
    return true
  }
  leave() { this.cancel(); this.place = null; this.ready = false }

  begin(run: Run | null, key: string, playtest: boolean) {
    this.attempt = run && !run.hub && !playtest && key
      ? { run, key, resumes: run.level.timing === 'untimed' && this.place?.level === run.level.id } : null
  }
  forgetAttempt() { this.attempt = null }
  end(finished: boolean, leaving: boolean): { key: string; outcome: TrialOutcome } | null {
    const current = this.attempt
    this.attempt = null
    if (!current?.run.started || leaving && current.resumes && !finished) return null
    return { key: current.key, outcome: current.run.failed ? 'fail' : finished ? 'pass' : 'restart' }
  }
  claimFinish(run: Run) {
    if (!run.finished || this.finished.has(run)) return false
    this.finished.add(run)
    return true
  }
}

/** Browser history keeps only an ID. Never recycle an ID after evicting its level. */
export class PlaytestHistory {
  private next = 0
  private readonly entries = new Map<number, { path: string; builderPath: string; level: JumpLevel }>()
  private readonly limit = 12
  add(level: JumpLevel, path: string, builderPath: string) {
    const id = ++this.next
    this.entries.set(id, { path, builderPath, level: structuredClone(level) })
    if (this.entries.size > this.limit) this.entries.delete(id - this.limit)
    return id
  }
  get(id: number) { return this.entries.get(id) }
}
