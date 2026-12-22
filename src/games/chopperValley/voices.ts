import type { Flight } from './flight.ts'
import type { Greeting } from './greeting.ts'
import { ease } from './gait.ts'

// A soft glottal pulse through three moving vocal resonances. Keep
// the onsets breathy and the mouth partly closed so no words form.
// Work at a fixed rate for the short mono buffer, even on a 96 kHz device.
export const voiceRate = 22050
const tau = Math.PI * 2

function resonance(width: number) {
  const r = Math.exp(-Math.PI * width / voiceRate)
  let a = 0, b = 0
  return (sample: number, hz: number) => {
    const angle = tau * hz / voiceRate
    const next = 2 * r * Math.cos(angle) * a - r * r * b + (1 - r) * Math.sin(angle) * sample
    b = a
    a = next
    return next
  }
}

export function voices(g: Greeting, person: string) {
  const data = new Float32Array(Math.ceil(g.end * voiceRate))
  // Stable pitch and mouth size per person. Vary the rhythm on each visit.
  let identity = 17
  for (const c of person) identity = Math.imul(identity ^ c.charCodeAt(0), 16777619) >>> 0
  let seed = identity ^ Math.round(g.started * 60)
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }

  function murmur(start: number, length: number, pilot: boolean) {
    // The pilot has a familiar register. The second voice, pace and
    // inflection belong to the resident and the current situation.
    const register = pilot ? 144 : 129 + identity % 105
    const base = register * (pilot ? 1 : g.pitch) * (.905 + .18 * rand())
    const size = pilot ? .93 : .86 + ((identity >>> 9) % 31) / 100
    const brisk = g.mood === 'anxious'
    const quiet = g.mood === 'grumpy' || g.mood === 'awkward'
    const units = pilot || quiet ? 1 : brisk ? 3 : 2
    const count = Math.max(1, units + Number(rand() > .32) - Number(g.repeated))
    const first = resonance(126), second = resonance(162), third = resonance(224)
    const offset = Math.round(start * voiceRate)
    let phase = 0, flutter = 0, wind = 0
    let lastPitch = .94, lastF1 = 290, lastF2 = 1230
    let cursor = 0, peak = 0
    for (let i = 0; i < count; i++) {
      const last = i === count - 1
      // Unequal syllables, with a short gap for breath at each end.
      const stop = Math.floor(length * voiceRate * (last ? 1 : (i + .64 + rand() * .53) / count))
      const width = stop - cursor
      const stress = i === 0 || (last && !pilot && g.mood === 'awkward') ? 1 : .72 + .24 * rand()
      const bend = last ? (pilot ? .02 + .24 * rand() : g.rise) : .51 * rand() - .27
      const pitch = .89 + .14 * stress + (rand() - .5) * .2
      const f1 = (pilot ? 380 + 260 * rand() : 395 + 325 * rand()) * size
      const f2 = (pilot ? 1050 + 740 * rand() : 980 + 1220 * rand()) * size
      const airiness = .32 + .43 * rand()
      const pickup = rand() > .47 ? .05 : .15
      const attack = Math.max(.06, .24 * rand())
      const hold = .27 + rand() * .24
      const accent = rand() > .48
      const arch = .03 + .14 * rand()
      const f1End = last && !pilot ? 305 * size : f1 * (.73 + .34 * rand())
      const f2End = f2 + (rand() - .45) * 660
      for (let n = 0; n < width; n++, cursor++) {
        const t = n / width
        const u = ease((t - pickup) * 4)
        const open = u * ease((1 - t) / hold)
        const target = pitch + arch * Math.sin(t * Math.PI) + bend * ease(t)
        const noise = rand() * 2 - 1
        flutter += .025 * (noise - flutter)
        wind += .21 * (noise - wind)
        phase += base * (lastPitch + (target - lastPitch) * u + .155 * flutter) / voiceRate
        phase -= Math.floor(phase)
        // Open and close the glottis at different speeds. Move the
        // resonances continuously so the sound bends between vowels.
        const pulse = phase < .44 ? .47 * Math.sin(Math.PI * phase / .44)
          : phase < .65 ? -Math.sin(Math.PI * (phase - .44) / .21) : 0
        const breath = airiness * (.29 * noise + .34 * wind)
        const air = breath * (.47 + 1.75 * (1 - open))
        const voice = (.25 + .75 * u) * pulse + air
        const v = ease((t - .48) * 2.1)
        const low = first(voice, (lastF1 + (f1 - lastF1) * u) + (f1End - f1) * v)
        const high = second(low + .78 * voice, (lastF2 + (f2 - lastF2) * u) + (f2End - f2) * v)
        const edge = third(high + .53 * voice, size * (2710 + 260 * open))
        const env = ease(t / attack) * ease((1 - t) / (accent ? .45 : .2))
        const sample = env * stress * (.13 * Math.sin(tau * phase) + .88 * low + (.74 + .96 * open) * high + edge * 1.37 + air * .035)
        data[offset + cursor] = sample
        peak = Math.max(peak, Math.abs(sample))
      }
      lastPitch = pitch + bend
      lastF1 = f1End
      lastF2 = f2End
    }
    const gain = (pilot ? .078 : g.mood === 'cool' ? .084 : .102) / Math.max(.01, peak)
    for (let i = 0; i < cursor; i++) data[offset + i] *= gain
  }

  murmur(.12, g.hello, true)
  murmur(g.reply, g.end - g.reply, false)
  return data
}

export function playGreeting(ctx: BaseAudioContext, output: AudioNode, g: Greeting, person: string, now = ctx.currentTime, offset = 0) {
  const data = voices(g, person)
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = ctx.createBuffer(1, data.length, voiceRate)
  source.buffer.copyToChannel(data, 0)
  source.connect(gain).connect(output)
  source.start(now, offset)
  return (time: number) => {
    gain.gain.setTargetAtTime(0, time, .009)
    source.stop(time + .05)
  }
}

export function greetingSounds(ctx: BaseAudioContext, output: AudioNode) {
  let playing: Flight['conversation']
  let stop: ReturnType<typeof playGreeting> | undefined
  return (f: Flight, active: boolean, now: number) => {
    const current = active ? f.conversation : undefined
    if (playing === current) return
    stop?.(now)
    playing = current
    stop = undefined
    if (current && f.time < current.started + current.end)
      stop = playGreeting(ctx, output, current, current.id, now, Math.max(0, f.time - current.started))
  }
}
