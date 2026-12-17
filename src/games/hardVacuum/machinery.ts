import type { Expedition, ExpeditionRuntime } from './expedition'
import type { CircuitId } from './stationIds'

export type Feed = CircuitId | 'haven'
export type Drive = { travel: number; light: number }

/** Integrate a linear acceleration ramp. Travel stays continuous as the motor
 * reaches cruising speed, regardless of when the pilot supplied this feed. */
export function motorDrive(state: Expedition, rt: ExpeditionRuntime, feed: Feed, delay = 0): Drive {
  const on = feed === 'haven' ? state.campaign.havenActivated : state.power[feed]
  if (!on) return { travel: 0, light: 0 }
  const start = rt.motorStarts?.[feed]
  if (start === undefined) return { travel: rt.elapsed - delay, light: 1 } // already powered on load
  const age = Math.max(0, rt.elapsed - start - delay)
  const ramp = 1.6
  return {
    travel: age < ramp ? age * age / (2 * ramp) : age - ramp / 2,
    light: Math.min(1, age * 2),
  }
}
