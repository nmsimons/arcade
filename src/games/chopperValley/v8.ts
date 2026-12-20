import type { Flight } from './flight.ts'
import { ease } from './gait.ts'
import type { motors } from './motor.ts'

// Each edit has 100 ms of wrapped audio either side of the loop for codec
// padding and resampling. See docs/chopper-valley-audio.md for sources.
export const v8Loops = {
  idle: [0.1, 3.7],
  low: [3.9, 6.54],
  high: [6.74, 9.22],
  exhaust: [9.42, 11.674],
} as const

const banks = new WeakMap<BaseAudioContext, Promise<AudioBuffer | undefined>>()
export function loadV8(ctx: BaseAudioContext) {
  let bank = banks.get(ctx)
  if (!bank) {
    bank = fetch(new URL('./v8.mp3', import.meta.url))
      .then(async (response) => (response.ok ? ctx.decodeAudioData(await response.arrayBuffer()) : undefined))
      .catch(() => undefined)
    banks.set(ctx, bank)
  }
  return bank
}

// The converter lets the engine pick up before the truck moves. Keep
// gaining revs all the way to 100 km/h, even at full throttle in third.
export function pickupRpm(speed: number, gear: number, load: number) {
  const ratio = gear === 3 ? 132 : gear === 2 ? 210 : gear === -1 ? 290 : 358
  return Math.hypot(760 + load * 545, speed * ratio) + load * 90
}

function recordedMotor(ctx: BaseAudioContext, output: AudioNode, bank: AudioBuffer) {
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = -2
  tone.connect(output)
  function loop([start, end]: readonly [number, number]) {
    const source = ctx.createBufferSource()
    const level = ctx.createGain()
    source.buffer = bank
    source.loop = true
    source.loopStart = start
    source.loopEnd = end
    level.gain.value = 0
    source.connect(level).connect(tone)
    source.start(0, start)
    return (t: number, pitch: number, volume: number) => {
      source.playbackRate.setTargetAtTime(pitch, t, 0.083)
      level.gain.setTargetAtTime(volume, t, 0.047)
    }
  }
  const idle = loop(v8Loops.idle)
  const low = loop(v8Loops.low)
  const high = loop(v8Loops.high)
  const exhaust = loop(v8Loops.exhaust)
  return (t: number, rpm: number, load: number, on: boolean) => {
    const pull = ease((rpm - 840) / 620)
    const rev = ease((rpm - 1730) / 1390)
    const gain = on ? 0.143 + 0.06 * pull + 0.165 * load : 0
    // Keep the exhaust audible on overrun as the intake closes.
    idle(t, rpm / 870, gain * Math.sqrt(1 - pull))
    low(t, rpm / 1500, gain * Math.sqrt(pull * (1 - 0.69 * rev)))
    high(t, rpm / 3750, gain * Math.sqrt(rev) * (0.53 + 0.25 * load))
    exhaust(t, 0.53 + rpm / 6600, gain * pull * (0.56 - 0.11 * load))
    tone.frequency.setTargetAtTime(765 + rpm * 0.21 + 2200 * load, t, 0.065)
  }
}

export function pickupEngine(ctx: BaseAudioContext, output: AudioNode, motor: ReturnType<typeof motors>) {
  let recorded: ReturnType<typeof recordedMotor> | undefined
  let fallback: ReturnType<typeof motor> | undefined
  let gear = 0, shifted = -1
  // Begin decoding while the driver climbs into the cab. Keep the old
  // motor available for a slow connection or a failed audio decode.
  void loadV8(ctx).then((bank) => {
    if (bank && ctx.state !== 'closed') recorded = recordedMotor(ctx, output, bank)
  })
  return (d: Flight['truck'], on: boolean, t: number) => {
    if (!on && !gear) return
    if (on && gear > 0 && d.gear > gear) shifted = t
    gear = on ? d.gear : 0
    const load = d.power * (0.22 + 0.78 * ease((t - shifted - 0.045) / 0.16))
    const rpm = pickupRpm(d.speed, d.gear, load)
    if (recorded) {
      recorded(t, rpm, load, on)
      fallback?.(t, rpm, load, 0)
      fallback = undefined
    } else if (on || fallback) {
      fallback ??= motor(output)
      fallback(t, rpm, load, on ? 0.055 + 0.046 * Math.min(1, Math.abs(d.speed) / 15) + 0.092 * load : 0)
    }
  }
}
