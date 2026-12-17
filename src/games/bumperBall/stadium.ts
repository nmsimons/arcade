import { MATCH_TIME_MS } from './match.ts'

/** Advanced only during live play. Resolve a last-tick goal before deciding
 * whether the score at the buzzer calls for overtime. */
export class MatchClock {
  remaining = MATCH_TIME_MS
  overtime = false
  extraSeconds = 0

  advance(dt: number, tied: boolean) {
    if (this.remaining <= 0) {
      if (!tied) return 0
      this.overtime = true
      this.extraSeconds += dt
      return dt
    }
    const play = Math.min(dt, this.remaining / 1000)
    this.remaining = Math.max(0, this.remaining - play * 1000)
    return play
  }
}

export function whistle(ctx: AudioContext, seconds: number) {
  const osc = ctx.createOscillator(), gain = ctx.createGain()
  const now = ctx.currentTime
  const pitch = seconds === 0 ? 1047 : seconds > 5 ? 523 : 784
  const duration = seconds === 0 ? .42 : .125
  osc.frequency.setValueAtTime(pitch, now)
  if (!seconds) osc.frequency.setValueAtTime(1319, now + .16)
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(.075, now + .012)
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start()
  osc.stop(now + duration)
}
