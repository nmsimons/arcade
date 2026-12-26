import type { Flight } from './flight.ts'
import type { Greeting } from './greeting.ts'
import type { Phrase } from './cadence.ts'
import type { Spoken } from './speech.ts'
import { ease } from './gait.ts'
import { voiceOf } from './voiceCast.ts'

// A soft glottal pulse through three moving vocal resonances. Keep
// the onsets breathy and the mouth partly closed so no words form.
// Work at a fixed rate for the short mono buffer, even on a 96 kHz device.
export const voiceRate = 22050
const tau = Math.PI * 2

function resonance(width: number, tolerance = 0) {
  const r = Math.exp(-Math.PI * width / voiceRate)
  let a = 0, b = 0, held = -1e9, feedback = 0, gain = 0
  return (sample: number, hz: number) => {
    // Trigonometry is most of the cost. A few hertz can't be heard.
    if (Math.abs(hz - held) > tolerance) {
      const angle = tau * hz / voiceRate
      feedback = 2 * r * Math.cos(angle)
      gain = (1 - r) * Math.sin(angle)
      held = hz
    }
    const next = feedback * a - r * r * b + gain * sample
    b = a
    a = next
    return next
  }
}

export function voices(g: Greeting, person: string) {
  const data = new Float32Array(Math.ceil(g.end * voiceRate))
  // The same voice every time. Vary the rhythm on each visit.
  const cast = voiceOf(person)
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
    const register = pilot ? 144 : cast.pitch
    const base = register * (pilot ? 1 : g.pitch) * (.905 + .18 * rand())
    const size = pilot ? .93 : cast.mouth
    const lilt = pilot ? 1 : cast.lilt, breathy = pilot ? 1 : cast.breath, gravel = pilot ? 0 : cast.gravel
    const brisk = g.mood === 'anxious'
    const quiet = g.mood === 'grumpy' || g.mood === 'awkward'
    const units = pilot || quiet ? 1 : brisk ? 3 : 2
    const count = Math.max(1, units + Number(rand() > .32) - Number(g.repeated))
    const first = resonance(126), second = resonance(162), third = resonance(224)
    const offset = Math.round(start * voiceRate)
    let phase = 0, turn = 1, flutter = 0, wind = 0
    let lastPitch = .94, lastF1 = 290, lastF2 = 1230
    let cursor = 0, peak = 0
    for (let i = 0; i < count; i++) {
      const last = i === count - 1
      // Unequal syllables, with a short gap for breath at each end.
      const stop = Math.floor(length * voiceRate * (last ? 1 : (i + .64 + rand() * .53) / count))
      const width = stop - cursor
      const stress = i === 0 || (last && !pilot && g.mood === 'awkward') ? 1 : .72 + .24 * rand()
      const bend = lilt * (last ? (pilot ? .02 + .24 * rand() : g.rise) : .51 * rand() - .27)
      const pitch = .89 + .14 * stress + (rand() - .5) * .2
      const f1 = (pilot ? 380 + 260 * rand() : 395 + 325 * rand()) * size
      const f2 = (pilot ? 1050 + 740 * rand() : 980 + 1220 * rand()) * size
      const airiness = (.32 + .43 * rand()) * breathy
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
        const target = pitch + lilt * arch * Math.sin(t * Math.PI) + bend * ease(t)
        const noise = rand() * 2 - 1
        flutter += .025 * (noise - flutter)
        wind += .21 * (noise - wind)
        phase += base * (lastPitch + (target - lastPitch) * u + (.155 + .5 * gravel) * flutter) / voiceRate
        // A rough voice catches on every other pulse.
        if (phase >= 1) { phase -= 1; turn = -turn }
        // Open and close the glottis at different speeds. Move the
        // resonances continuously so the sound bends between vowels.
        const pulse = (turn > 0 ? 1 : 1 - .6 * gravel) * (phase < .44 ? .47 * Math.sin(Math.PI * phase / .44)
          : phase < .65 ? -Math.sin(Math.PI * (phase - .44) / .21) : 0)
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

// The voice from the greeting, with the weight and tune of the phrase.
export function phraseSamples(person: string, phrase: Phrase, started: number) {
  let identity = 17
  for (const c of person) identity = Math.imul(identity ^ c.charCodeAt(0), 16777619) >>> 0
  let seed = identity ^ Math.round(started * 60)
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const { pitch: base, mouth: size, breath: breathy, lilt, gravel } = voiceOf(person)
  const first = resonance(126, 3), second = resonance(162, 6), third = resonance(224, 9)
  const data = new Float32Array(Math.ceil((phrase.length + .03) * voiceRate))
  let phase = 0, turn = 1, flutter = 0, wind = 0, lastPitch = 1.02, lastF1 = 290, lastF2 = 1230, peak = 0
  phrase.beats.forEach((beat, n) => {
    const from = Math.round(beat.at * voiceRate), width = Math.round((beat.at + beat.length) * voiceRate) - from
    const next = phrase.beats[n + 1], last = !next, weight = Math.min(1.5, beat.stress)
    // The voice drifts down through a phrase and lifts where it leans.
    const along = beat.at / phrase.length
    const pitch = 1.08 + lilt * (.17 * weight - .15 * along - .05) + (rand() - .5) * .05
    const bend = lilt * (last ? phrase.rise : -.05 * weight)
    const reach = .45 + .55 * Math.min(1, weight)
    const f1 = (520 + (rand() - .5) * 330 * reach) * size, f2 = (1540 + (rand() - .5) * 1220 * reach) * size
    const f1End = last ? 305 * size : f1 * (.73 + .34 * rand()), f2End = f2 + (rand() - .45) * 660 * reach
    const airiness = (.32 + .43 * rand()) * breathy, arch = lilt * (.03 + .07 * weight)
    const attack = beat.joined ? .16 : .1, tail = next?.joined ? .2 : .26
    // Syllables of one word run together. Words part a little.
    const start = beat.joined ? .42 : .06, end = next?.joined ? .42 : .06
    const loud = .42 + .5 * Math.min(1.25, weight)
    for (let i = 0; i < width; i++) {
      const t = i / width, u = ease(t * 3.4), v = ease((t - .48) * 2.1)
      const open = ease(t / .22) * ease((1 - t) / .36)
      const target = pitch + arch * Math.sin(t * Math.PI) + bend * ease(t)
      const noise = rand() * 2 - 1
      flutter += .025 * (noise - flutter)
      wind += .21 * (noise - wind)
      phase += base * (lastPitch + (target - lastPitch) * u + (.155 + .5 * gravel) * flutter) / voiceRate
      if (phase >= 1) { phase -= 1; turn = -turn }
      const pulse = (turn > 0 ? 1 : 1 - .6 * gravel) * (phase < .44 ? .47 * Math.sin(Math.PI * phase / .44) : phase < .65 ? -Math.sin(Math.PI * (phase - .44) / .21) : 0)
      const breath = airiness * (.29 * noise + .34 * wind), air = breath * (.47 + 1.75 * (1 - open))
      const voice = (.25 + .75 * open) * pulse + air
      const low = first(voice, lastF1 + (f1 - lastF1) * u + (f1End - f1) * v)
      const high = second(low + .78 * voice, lastF2 + (f2 - lastF2) * u + (f2End - f2) * v)
      const edge = third(high + .53 * voice, size * (2710 + 260 * open))
      const env = Math.min(start + (1 - start) * ease(t / attack), end + (1 - end) * ease((1 - t) / tail)) *
        (n ? 1 : ease(t / .08)) * (last ? ease((1 - t) / .12) : 1)
      const y = env * loud * (.13 * Math.sin(tau * phase) + .88 * low + (.74 + .96 * open) * high + edge * 1.37 + air * .035)
      data[from + i] = y
      peak = Math.max(peak, Math.abs(y))
    }
    lastPitch = pitch + bend
    lastF1 = f1End
    lastF2 = f2End
  })
  // Small speakers lose the bottom of a deep voice, so give it a little more.
  const level = .09 * (200 / Math.min(200, base)) ** .35
  return data.map(v => v * level / Math.max(.01, peak))
}

// The key going down or coming up, and the breath of static behind it.
export function radioClick(opening: boolean) {
  const data = new Float32Array(Math.ceil((opening ? .075 : .12) * voiceRate))
  let seed = opening ? 71 : 193, rough = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / voiceRate
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    rough += .55 * (seed / 2147483648 - 1 - rough)
    // The end has a tail of static first, then the click.
    const snap = opening ? t : t - .078
    const tick = snap < 0 ? 0 : Math.exp(-snap * 420) * Math.sin(tau * 1750 * snap) + .6 * Math.exp(-snap * 190) * Math.sin(tau * 640 * snap)
    const static_ = opening ? Math.exp(-t * 32) * ease(t / .004) : ease(t / .012) * ease((.088 - t) / .01)
    data[i] = .065 * tick + .045 * rough * static_
  }
  return data
}

// Says one line at a time. Each phrase is made a frame ahead of the last, so
// a long sentence never holds up the picture.
export function speaking(ctx: BaseAudioContext, output: AudioNode) {
  let line: { spoken: Spoken; at: number; next: number; gain: GainNode; into: AudioNode; sources: AudioBufferSourceNode[] } | undefined
  let hiss: AudioBuffer | undefined
  const clicks = new Map<boolean, AudioBuffer>()
  const buffer = (data: Float32Array<ArrayBuffer>) => {
    const b = ctx.createBuffer(1, data.length, voiceRate)
    b.copyToChannel(data, 0)
    return b
  }
  function play(b: AudioBuffer, into: AudioNode, when: number, stop?: number) {
    const source = ctx.createBufferSource()
    source.buffer = b
    source.loop = stop !== undefined
    source.connect(into)
    source.start(when)
    if (stop !== undefined) source.stop(stop)
    line!.sources.push(source)
  }
  // A small speaker: no lows, no highs, and a little overdriven.
  function speaker(to: AudioNode) {
    const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter()
    const drive = ctx.createWaveShaper(), level = ctx.createGain()
    low.type = 'highpass'
    low.frequency.value = 520
    high.type = 'lowpass'
    high.frequency.value = 2450
    high.Q.value = 2
    drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 22) * .075)
    level.gain.value = 1
    low.connect(high).connect(drive).connect(level).connect(to)
    return low
  }
  function stop(now: number) {
    if (!line) return
    line.gain.gain.setTargetAtTime(0, now, .012)
    for (const source of line.sources) source.stop(now + .07)
    line = undefined
  }
  return {
    say(spoken: Spoken, now = ctx.currentTime, loud = 1) {
      stop(now)
      const gain = ctx.createGain()
      gain.gain.value = loud
      gain.connect(output)
      line = { spoken, at: now + .01, next: 0, gain, into: spoken.radio ? speaker(gain) : gain, sources: [] }
      if (spoken.radio) {
        for (const opening of [true, false]) if (!clicks.has(opening)) clicks.set(opening, buffer(radioClick(opening)))
        const open = line.at + spoken.phrases[0].at - .12, close = line.at + spoken.duration + .05
        play(clicks.get(true)!, gain, open)
        play(clicks.get(false)!, gain, close)
        if (!hiss) {
          const noise = new Float32Array(voiceRate)
          let seed = 5
          for (let i = 0; i < noise.length; i++) {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
            noise[i] = .0045 * (seed / 2147483648 - 1)
          }
          hiss = buffer(noise)
        }
        play(hiss, line.into, open + .02, close + .08)
      }
      this.update(now)
    },
    update(now = ctx.currentTime) {
      if (!line) return
      const { spoken, at } = line
      const phrase = spoken.phrases[line.next]
      if (phrase) {
        play(buffer(phraseSamples(spoken.id, phrase, at)), line.into, Math.max(now, at + phrase.at))
        line.next++
      } else if (now > at + spoken.duration + .3) line = undefined
    },
    stop,
    get id() { return line?.spoken.id },
    get pending() { return !!line && line.next < line.spoken.phrases.length },
  }
}
