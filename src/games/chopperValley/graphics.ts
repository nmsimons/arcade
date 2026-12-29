export const profiles = ['Quality', 'Balanced', 'Handheld'] as const
export type GraphicsProfile = (typeof profiles)[number]
export const graphicsHelp = {
  Quality: 'Full shadows and water reflections.',
  Balanced: 'Smaller shadow maps with water reflections.',
  Handheld: 'Simpler shadows and water. Targets 40 fps at 40, 80 or 120 Hz.',
}

// Poll the controller on every display tick. Simulation, sound and rumble
// keep the fixed physics step, even between two 40 Hz presentations.
export class FlightClock {
  private last?: number
  private acc = 0
  private lastDraw = 0
  private matches = 0
  private misses = 0
  private hz = 0
  private readonly dt: number
  steps = 0
  draw = false

  constructor(dt: number) { this.dt = dt }

  reset() {
    this.last = undefined
    this.steps = this.acc = this.lastDraw = this.matches = this.misses = this.hz = 0
    this.draw = false
  }

  get targetHz() { return this.matches >= 24 ? 40 : 60 }

  // A 40 Hz cap works at whole multiples of the refresh period. Measure
  // the actual callbacks, since the player can change displays mid-flight.
  private observe(ms: number) {
    const hz = Math.abs(ms - 12.5) < .55 ? 80 : Math.abs(ms - 25 / 3) < .4 ? 120 :
      Math.abs(ms - 25) < .7 ? 40 : 0
    if (!hz) {
      if (++this.misses >= 3) this.hz = this.matches = 0
    } else {
      this.misses = 0
      // A skipped 80 Hz refresh looks exactly like a 40 Hz tick. Once
      // locked, keep the cap across all compatible intervals instead of
      // spending another 24 frames switching between 60 and 40 fps.
      if (this.matches >= 24) return
      this.matches = this.hz === hz ? this.matches + 1 : 1
      this.hz = hz
    }
  }

  advance(now: number, handheld: boolean, resized = false) {
    const first = this.last === undefined
    const elapsed = Math.max(0, now - (this.last ?? now))
    this.last = now
    if (!handheld || resized) this.hz = this.matches = this.misses = 0
    else this.observe(elapsed)
    // Centre the step boundary between 240 Hz refreshes for timestamp
    // jitter. Limit catch-up after a stall to six 60 Hz steps.
    this.acc = first ? this.dt / 8 : this.acc + Math.min(.1, elapsed / 1000)
    this.steps = 0
    while (this.acc >= this.dt) {
      this.steps++
      this.acc -= this.dt
    }
    this.draw = first || resized || (this.targetHz === 40 ? now - this.lastDraw >= 23 : this.steps > 0)
    if (this.draw) this.lastDraw = now
  }
}
