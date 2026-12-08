// The synth's instruments: one note each, built from native Web Audio nodes and scheduled on the audio clock.
// Sequenced tracks play any of them; the generative parts play the pad, pluck and bell (musicEngine.ts).
import { midiToHz } from './musicTheory.ts'
import type { Instrument, Waveform } from './musicPreset.ts'
import { DEFAULT_PATCH, MOD_SCALE, cutoffHz, resonanceQ } from './musicPatch.ts'
import type { Envelope, Lfo, ModDestination, ModSource, SynthPatch } from './musicPatch.ts'
import { DEFAULT_KIT, drumAt } from './musicKit.ts'
import type { Kit } from './musicKit.ts'
import { DEFAULT_FM_PATCH, FM_ALGORITHMS, feedbackHarmonics, fmIndex } from './musicFm.ts'
import type { FmPatch } from './musicFm.ts'

/** What a voice needs from the engine that plays it. */
export interface VoiceHost {
  readonly ctx: BaseAudioContext
  /** A few seconds of white noise, shared by every voice that needs it. */
  readonly noise: AudioBuffer
  /** Track a source until it ends, then disconnect it and `nodes`. `envelope`, if given, is faded when the music
   * stops, so held notes do not ring on. `cleanup` runs when it ends. */
  keep(source: AudioScheduledSourceNode, nodes?: AudioNode[], envelope?: GainNode, cleanup?: () => void): void
}
/** A note's shape: attack and release in seconds, and its tone from dark (0) to bright (1). */
export interface VoiceShape {
  attack: number; release: number; brightness: number; detune?: number; wave?: Waveform; synth?: SynthPatch; kit?: Kit; fm?: FmPatch
  /** Seconds in a beat, for LFOs synced to the tempo. */
  beat?: number
  /** A Synth track's automation lanes (musicEngine.ts): each a signal added to the matching setting of every note. */
  lanes?: SynthLanes
}
/** Automation that reaches inside a Synth note: offsets to its filter cutoff (cents), resonance (Q), oscillator and
 * noise levels. */
export type SynthLanes = Partial<Record<'cutoff' | 'resonance' | 'osc1' | 'osc2' | 'osc3' | 'noise', AudioNode>>
/** A mono synth track's last note: where the next note glides from, and the envelope it cuts off. */
export interface MonoState { pitch: number | null; until: number; envelope: GainNode | null }

/** 0 to 1 onto a frequency between `low` and `high`, evenly in pitch. */
export const sweep = (amount: number, low: number, high: number) => low * (high / low) ** amount
/** Instruments that take their tone from the track's own filter, not from inside the note. */
export const FILTERED_INSTRUMENTS: readonly Instrument[] = ['pad', 'lead']

/** Play one note of `kind` into `out`, starting at `at` and held for `length` seconds (Infinity: let it ring). */
export function playVoice(host: VoiceHost, kind: Instrument, pitch: number, at: number, length: number, velocity: number, shape: VoiceShape, out: AudioNode, mono?: MonoState) {
  if (kind === 'drums') return drum(host, pitch, at, velocity, shape, out)
  if (kind === 'synth') return synth(host, pitch, at, length, velocity, shape.synth ?? DEFAULT_PATCH, out, shape, mono)
  if (kind === 'fm') return fm(host, pitch, at, length, velocity, shape.fm ?? DEFAULT_FM_PATCH, out, shape)
  const f = midiToHz(pitch)
  switch (kind) {
    case 'pad': return pad(host, f, at, length, velocity, shape, out)
    case 'keys': return keys(host, f, at, length, velocity, shape, out)
    case 'pluck': return pluck(host, f, at, length, velocity, shape, out)
    case 'bass': return bass(host, f, at, length, velocity, shape, out)
    case 'lead': return lead(host, f, at, length, velocity, shape, out)
    case 'bell': return bell(host, f, at, velocity, shape, out)
  }
}

function oscillator(ctx: BaseAudioContext, type: OscillatorType, frequency: number, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.detune.value = detune; return o
}
function gain(ctx: BaseAudioContext, value: number) { const g = ctx.createGain(); g.gain.value = value; return g }
/** Rise to `peak` from silence: a straight ramp for quick attacks (no click), an easing curve for slow ones. */
function rise(env: GainNode, at: number, peak: number, attack: number) {
  env.gain.setValueAtTime(0, at)
  if (attack < .05) env.gain.linearRampToValueAtTime(peak, at + Math.max(.002, attack))
  else env.gain.setTargetAtTime(peak, at, attack / 3)
}

/** Detuned saws over a triangle: slow to rise, slow to fade. */
function pad(host: VoiceHost, f: number, at: number, length: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const ctx = host.ctx, env = ctx.createGain(), cents = (s.detune ?? .4) * 14, end = at + length
  rise(env, at, .3 * velocity, s.attack); env.gain.setTargetAtTime(0, end, s.release / 4)
  env.connect(out)
  const stop = end + s.release * 1.6
  const parts = [oscillator(ctx, 'sawtooth', f, -cents), oscillator(ctx, 'sawtooth', f, cents), oscillator(ctx, 'triangle', f)]
  parts.forEach((o, i) => {
    const g = gain(ctx, i === 2 ? .7 : .5); o.connect(g).connect(env); o.start(at); o.stop(stop)
    host.keep(o, i === 2 ? [g, env] : [g], i === 2 ? env : undefined)
  })
}

/** An electric piano: FM at a 1:1 ratio, bright on the strike and mellowing as it decays. */
function keys(host: VoiceHost, f: number, at: number, length: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const ctx = host.ctx, carrier = oscillator(ctx, 'sine', f), modulator = oscillator(ctx, 'sine', f), index = ctx.createGain(), env = ctx.createGain()
  const end = at + length, release = Math.max(.03, s.release), stop = end + release * 1.5 + .05
  index.gain.setValueAtTime(f * (.6 + 3 * s.brightness) * (.6 + .4 * velocity), at); index.gain.setTargetAtTime(f * .15, at, .25)
  const peak = .32 * velocity
  rise(env, at, peak, s.attack); env.gain.setTargetAtTime(peak * .35, at + Math.max(.003, s.attack), .7); env.gain.setTargetAtTime(0, end, release / 4)
  modulator.connect(index).connect(carrier.frequency); carrier.connect(env).connect(out)
  modulator.start(at); modulator.stop(stop); carrier.start(at); carrier.stop(stop)
  host.keep(modulator, [index]); host.keep(carrier, [env], env)
}

/** A plucked string: a bright filter snap that closes as the note decays over `release`. */
function pluck(host: VoiceHost, f: number, at: number, length: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const ctx = host.ctx, o = oscillator(ctx, s.wave ?? 'sawtooth', f), filter = ctx.createBiquadFilter(), env = ctx.createGain()
  const cutoff = sweep(s.brightness, 180, 5000), decay = Math.max(.03, s.release)
  filter.type = 'lowpass'; filter.Q.value = 3
  filter.frequency.setValueAtTime(cutoff * 3.5, at); filter.frequency.setTargetAtTime(cutoff, at, decay / 3)
  rise(env, at, .3 * velocity, Math.min(s.attack, .05)); env.gain.setTargetAtTime(0, at + Math.max(.004, Math.min(s.attack, .05)), decay / 3)
  if (Number.isFinite(length)) env.gain.setTargetAtTime(0, at + length, .02)
  o.connect(filter).connect(env).connect(out)
  o.start(at); o.stop(Math.min(at + decay * 2.2, Number.isFinite(length) ? at + length + .15 : Infinity) + .05)
  host.keep(o, [filter, env], env)
}

/** A round sub with a filtered saw on top for definition. */
function bass(host: VoiceHost, f: number, at: number, length: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const ctx = host.ctx, sub = oscillator(ctx, 'sine', f), saw = oscillator(ctx, 'sawtooth', f), subLevel = gain(ctx, .7), sawLevel = gain(ctx, .35)
  const filter = ctx.createBiquadFilter(), env = ctx.createGain(), cutoff = sweep(s.brightness, 90, 2500)
  const end = at + length, release = Math.max(.03, s.release), stop = end + release * 1.5 + .05
  filter.type = 'lowpass'; filter.Q.value = 2
  filter.frequency.setValueAtTime(cutoff * 2.5, at); filter.frequency.setTargetAtTime(cutoff, at, .04)
  rise(env, at, .38 * velocity, s.attack); env.gain.setTargetAtTime(0, end, release / 4)
  sub.connect(subLevel).connect(env); saw.connect(sawLevel).connect(filter).connect(env); env.connect(out)
  for (const o of [sub, saw]) { o.start(at); o.stop(stop) }
  host.keep(sub, [subLevel]); host.keep(saw, [sawLevel, filter, env], env)
}

/** Two detuned saws over a square an octave down, with a slow vibrato that comes in as the note is held. */
function lead(host: VoiceHost, f: number, at: number, length: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const ctx = host.ctx, env = ctx.createGain(), end = at + length, release = Math.max(.03, s.release), stop = end + release * 1.5 + .05
  const vibrato = oscillator(ctx, 'sine', 5.2), depth = ctx.createGain()
  depth.gain.setValueAtTime(0, at); depth.gain.setTargetAtTime(9, at + .25, .3)
  rise(env, at, .2 * velocity, s.attack); env.gain.setTargetAtTime(0, end, release / 4); env.connect(out)
  vibrato.connect(depth); vibrato.start(at); vibrato.stop(stop); host.keep(vibrato, [depth])
  const voices: [OscillatorNode, number][] = [[oscillator(ctx, 'sawtooth', f, -7), .5], [oscillator(ctx, 'sawtooth', f, 7), .5], [oscillator(ctx, 'square', f / 2), .25]]
  voices.forEach(([o, level], i) => {
    const g = gain(ctx, level); depth.connect(o.detune); o.connect(g).connect(env); o.start(at); o.stop(stop)
    host.keep(o, i === voices.length - 1 ? [g, env] : [g], i === voices.length - 1 ? env : undefined)
  })
}

/** Two-operator FM: an inharmonic modulator gives the strike its metal, and fades faster than the tone. Bells ring
 * for their release whatever the note's length. */
function bell(host: VoiceHost, f: number, at: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const ctx = host.ctx, carrier = oscillator(ctx, 'sine', f), modulator = oscillator(ctx, 'sine', f * 3.5), index = ctx.createGain(), env = ctx.createGain()
  const decay = Math.max(.3, s.release), stop = at + decay * 1.6
  index.gain.setValueAtTime(s.brightness * 5 * f * 3.5, at); index.gain.setTargetAtTime(0, at, decay / 6)
  rise(env, at, .32 * velocity, .003); env.gain.setTargetAtTime(0, at + .003, decay / 4)
  modulator.connect(index).connect(carrier.frequency); carrier.connect(env).connect(out)
  modulator.start(at); modulator.stop(stop); carrier.start(at); carrier.stop(stop)
  host.keep(modulator, [index]); host.keep(carrier, [env], env)
}

/** The drum kit (musicKit.ts): each sound by its pitch, tuned, rung out, toned and levelled by the track's kit. */
function drum(host: VoiceHost, pitch: number, at: number, velocity: number, s: VoiceShape, out: AudioNode) {
  const sound = drumAt(pitch)
  if (!sound) return
  const d = (s.kit ?? DEFAULT_KIT)[sound], ctx = host.ctx, tune = 2 ** (d.pitch / 12), ring = d.decay, v = velocity * d.level
  if (v <= 0) return
  const noise = (type: BiquadFilterType, frequency: number, q: number, level: number, decay: number, bursts = 0) => {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain()
    source.buffer = host.noise; filter.type = type; filter.frequency.value = Math.min(20000, frequency); filter.Q.value = q
    env.gain.setValueAtTime(0, at)
    // A clap is a few quick bursts before its tail.
    for (let i = 0; i < bursts; i++) { env.gain.setValueAtTime(level, at + i * .011); env.gain.setTargetAtTime(0, at + i * .011, .004) }
    const tail = at + bursts * .011
    env.gain.linearRampToValueAtTime(level, tail + .001); env.gain.setTargetAtTime(0, tail + .001, decay)
    source.connect(filter).connect(env).connect(out)
    source.start(at, (pitch * .37 + at * 7.1) % 1); source.stop(tail + decay * 6 + .02)
    host.keep(source, [filter, env], env)
  }
  const tone = (type: OscillatorType, from: number, to: number, level: number, decay: number) => {
    const o = oscillator(ctx, type, from), env = ctx.createGain()
    if (to !== from) o.frequency.setTargetAtTime(to, at, .03)
    rise(env, at, level, .002); env.gain.setTargetAtTime(0, at + .002, decay)
    o.connect(env).connect(out); o.start(at); o.stop(at + decay * 6 + .02)
    host.keep(o, [env], env)
  }
  switch (sound) {
    // Tone: how hard the kick's pitch drops from, and so how much click it has.
    case 'kick': return tone('sine', (90 + 160 * d.tone) * tune, 48 * tune, .75 * v, .12 * ring)
    case 'rim': return tone('triangle', 1700 * tune, 1700 * tune, .35 * v, .012 * ring)
    // Tone: the snare's balance between its drum (dark) and its wires (bright).
    case 'snare': tone('triangle', 190 * tune, 170 * tune, .35 * v * (1.4 - .8 * d.tone), .04 * ring); return noise('bandpass', 1900 * tune, .9, .5 * v * (.6 + .8 * d.tone), .06 * ring)
    case 'clap': return noise('bandpass', sweep(d.tone, 800, 2200) * tune, 1.2, .5 * v, .07 * ring, 3)
    case 'closedHat': return noise('highpass', sweep(d.tone, 4000, 11000) * tune, .7, .3 * v, .015 * ring)
    case 'openHat': return noise('highpass', sweep(d.tone, 4000, 11000) * tune, .7, .28 * v, .12 * ring)
  }
}

/** A saturating curve for the drive: soft clipping that thickens the mix before the filter, as an overdriven
 * analogue mixer does. Shared by every voice with the same amount. */
const driveCurves = new Map<number, Float32Array<ArrayBuffer>>()
function driveCurve(drive: number) {
  const key = Math.round(drive * 20) / 20, saved = driveCurves.get(key)
  if (saved) return saved
  const k = 1 + key * 9, curve = new Float32Array(1025)
  for (let i = 0; i < curve.length; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k) }
  driveCurves.set(key, curve)
  return curve
}
/** An ADSR on `param` from `base` to `peak` and back, for a note held from `at` to `end`. */
function adsr(param: AudioParam, at: number, end: number, base: number, peak: number, e: Envelope) {
  const top = Math.min(at + Math.max(.001, e.attack), end), held = base + (peak - base) * e.sustain
  param.setValueAtTime(base, at); param.linearRampToValueAtTime(peak, top)
  if (top < end) param.setTargetAtTime(held, top, Math.max(.001, e.decay) / 3)
  param.setTargetAtTime(base, end, Math.max(.005, e.release) / 3)
}

/** An LFO for one note, from -1 to 1, restarted with the note. `random` holds a new random level each cycle. */
function lfoSource(host: VoiceHost, lfo: Lfo, beat: number | undefined, at: number, stop: number, seed: number) {
  const rate = lfo.sync && beat ? 1 / (lfo.sync * beat) : lfo.rate
  if (lfo.shape !== 'random') {
    const o = oscillator(host.ctx, lfo.shape, rate); o.start(at); o.stop(stop); host.keep(o); return o
  }
  const held = host.ctx.createConstantSource()
  let state = (seed * 2654435761) >>> 0 || 1
  for (let t = at, k = 0; t < stop && k < 4096; t += 1 / rate, k++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5
    held.offset.setValueAtTime((state >>> 0) / 2147483648 - 1, t)
  }
  held.start(at); held.stop(stop); host.keep(held)
  return held
}

/** The analogue-style subtractive voice (musicPatch.ts): three oscillators and noise, mixed and driven into two
 * resonant two-pole low-pass filters in series (a four-pole slope, 24 dB an octave), a filter envelope and an amp
 * envelope, glide from the last note, and the modulation matrix: two LFOs, a third envelope and velocity, each
 * scaled onto pitch, cutoff, resonance, the levels, the amp or pan. Automation lanes add to the same settings. */
function synth(host: VoiceHost, pitch: number, at: number, length: number, velocity: number, p: SynthPatch, out: AudioNode, shape: VoiceShape, mono?: MonoState) {
  const ctx = host.ctx, f = midiToHz(pitch), end = at + (Number.isFinite(length) ? length : 1), stop = end + p.ampEnv.release * 2.2 + .05
  // A mono track's new note cuts the last one off.
  if (mono && p.mono && mono.envelope && mono.until > at) { mono.envelope.gain.cancelScheduledValues(at); mono.envelope.gain.setTargetAtTime(0, at, .006) }
  const from = mono && p.glide > 0 && mono.pitch !== null ? midiToHz(mono.pitch) : f
  const routes = p.matrix.filter(r => r.amount !== 0), targeted = new Set<ModDestination>(routes.map(r => r.destination)), lanes = shape.lanes ?? {}
  const sum = p.oscillators.reduce((total, o) => total + o.level, 0) + p.noise
  const mixer = gain(ctx, 1 / Math.max(1, sum)), shaper = ctx.createWaveShaper(), env = ctx.createGain()
  shaper.curve = driveCurve(p.drive); shaper.oversample = '2x'
  // Two cascaded low-passes: the first carries the resonance, the second steepens the slope.
  const filters = [ctx.createBiquadFilter(), ctx.createBiquadFilter()]
  filters[0].Q.value = resonanceQ(p.resonance); filters[1].Q.value = .55
  const cutoff = Math.min(18000, cutoffHz(p.cutoff) * (f / 261.63) ** p.keyTrack)
  const peak = Math.min(20000, Math.max(30, cutoff * 2 ** p.envAmount))
  for (const filter of filters) { filter.type = 'lowpass'; adsr(filter.frequency, at, end, cutoff, peak, p.filterEnv) }
  // Strong resonance boosts the level at the cutoff; take some of it back.
  adsr(env.gain, at, end, 0, .3 * velocity * (1 - .45 * p.resonance), p.ampEnv)
  const amp = targeted.has('amp') ? gain(ctx, 1) : null, pan = targeted.has('pan') ? ctx.createStereoPanner() : null
  let last: AudioNode = mixer.connect(shaper).connect(filters[0]).connect(filters[1]).connect(env)
  if (amp) last = last.connect(amp)
  if (pan) last = last.connect(pan)
  last.connect(out)

  const oscillators: OscillatorNode[] = [], levels: (GainNode | null)[] = []
  p.oscillators.forEach((o, i) => {
    const key = `osc${i + 1}` as 'osc1' | 'osc2' | 'osc3'
    if (o.level <= 0 && !targeted.has(key) && !lanes[key]) { levels.push(null); return }
    const ratio = 2 ** o.octave, node = oscillator(ctx, o.wave, f * ratio, o.detune), level = gain(ctx, o.level)
    if (from !== f) { node.frequency.setValueAtTime(from * ratio, at); node.frequency.exponentialRampToValueAtTime(f * ratio, at + p.glide) }
    node.connect(level).connect(mixer); node.start(at); node.stop(stop); host.keep(node, [level])
    oscillators.push(node); levels.push(level)
  })
  let noiseLevel: GainNode | null = null
  if (p.noise > 0 || targeted.has('noise') || lanes.noise) {
    // White noise spreads its energy wide; a resonant filter keeps a little of it, so it is mixed in hotter.
    const noise = ctx.createBufferSource()
    noiseLevel = gain(ctx, p.noise * MOD_SCALE.noise)
    noise.buffer = host.noise; noise.loop = true; noise.connect(noiseLevel).connect(mixer)
    noise.start(at, (pitch * .37 + at * 3.1) % 1); noise.stop(stop); host.keep(noise, [noiseLevel])
  }

  const params = (d: ModDestination): AudioParam[] => {
    switch (d) {
      case 'pitch': return oscillators.map(o => o.detune)
      case 'cutoff': return filters.map(filter => filter.detune)
      case 'resonance': return [filters[0].Q]
      case 'osc1': case 'osc2': case 'osc3': { const level = levels[Number(d[3]) - 1]; return level ? [level.gain] : [] }
      case 'noise': return noiseLevel ? [noiseLevel.gain] : []
      case 'amp': return amp ? [amp.gain] : []
      case 'pan': return pan ? [pan.pan] : []
    }
  }
  const sources = new Map<ModSource, AudioNode>(), scaled: GainNode[] = []
  const source = (name: ModSource) => {
    let node = sources.get(name)
    if (node) return node
    if (name === 'lfo1' || name === 'lfo2') node = lfoSource(host, p.lfos[name === 'lfo1' ? 0 : 1], shape.beat, at, stop, pitch * 31 + Math.round(at * 1000))
    else {
      const constant = ctx.createConstantSource()
      if (name === 'velocity') constant.offset.value = velocity
      else adsr(constant.offset, at, end, 0, 1, p.modEnv)
      constant.start(at); constant.stop(stop); host.keep(constant)
      node = constant
    }
    sources.set(name, node)
    return node
  }
  for (const r of routes) {
    const targets = params(r.destination)
    if (!targets.length) continue
    const depth = gain(ctx, r.amount * MOD_SCALE[r.destination])
    source(r.source).connect(depth); for (const param of targets) depth.connect(param)
    scaled.push(depth)
  }
  const laneLinks: [AudioNode, AudioParam][] = []
  for (const [target, lane] of Object.entries(lanes) as [keyof SynthLanes, AudioNode][]) {
    for (const param of params(target)) { lane.connect(param); laneLinks.push([lane, param]) }
  }
  // The envelope's source: the last node to stop, which lets the shared chain go.
  const tail = ctx.createConstantSource(); tail.offset.value = 0; tail.connect(env); tail.start(at); tail.stop(stop)
  host.keep(tail, [mixer, shaper, ...filters, env, ...[amp, pan].filter((n): n is GainNode | StereoPannerNode => !!n), ...scaled], env,
    () => { for (const [lane, param] of laneLinks) { try { lane.disconnect(param) } catch { /* Already let go. */ } } })
  if (mono) { mono.pitch = pitch; mono.until = stop; mono.envelope = env }
}

/** Operator 4's feedback waveforms (musicFm.ts), made once per context and amount. */
const feedbackWaves = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>()
function feedbackWave(ctx: BaseAudioContext, feedback: number) {
  const key = Math.round(feedback * 40) / 40
  let waves = feedbackWaves.get(ctx)
  if (!waves) { waves = new Map(); feedbackWaves.set(ctx, waves) }
  let wave = waves.get(key)
  if (!wave) { const { real, imag } = feedbackHarmonics(key); wave = ctx.createPeriodicWave(real, imag, { disableNormalization: true }); waves.set(key, wave) }
  return wave
}
/** A carrier at full level and velocity: set so an FM track sits with the other instruments (docs/jumping-music.md). */
const FM_PEAK = .2
/** Above this pitch, the key scale backs the modulators off. */
const MIDDLE_C = 261.63

/** The four-operator FM voice (musicFm.ts): sine operators wired by the patch's algorithm, each modulator's output
 * swinging the frequency of the operators below it by its index times its own frequency, each carrier heard through
 * its own envelope. The chorus plays a second copy detuned and spread in stereo; the LFO fades in after its delay
 * onto every operator's pitch and the output's level. */
function fm(host: VoiceHost, pitch: number, at: number, length: number, velocity: number, p: FmPatch, out: AudioNode, shape: VoiceShape) {
  const ctx = host.ctx, f = midiToHz(pitch), end = at + (Number.isFinite(length) ? length : 1), algorithm = FM_ALGORITHMS[p.algorithm - 1]
  const stop = end + Math.max(...p.operators.map(o => o.env.release)) * 2.2 + .05
  const carrierSum = algorithm.carriers.reduce((sum, i) => sum + p.operators[i - 1].level, 0)
  const keyFactor = f > MIDDLE_C ? (MIDDLE_C / f) ** p.keyScale : 1
  const master = gain(ctx, 1), nodes: AudioNode[] = [master]
  let last: AudioNode = master
  const lfoOn = p.lfo.pitch > 0 || p.lfo.amp > 0
  const tremolo = p.lfo.amp > 0 ? gain(ctx, 1 - p.lfo.amp / 2) : null
  if (tremolo) { last = last.connect(tremolo); nodes.push(tremolo) }
  last.connect(out)
  /** A depth that fades in over the LFO's delay. */
  const delayed = (depth: number) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(0, at)
    if (p.lfo.delay > 0) g.gain.setTargetAtTime(depth, at + p.lfo.delay * .3, p.lfo.delay / 3); else g.gain.setValueAtTime(depth, at)
    nodes.push(g); return g
  }
  const lfo = lfoOn ? lfoSource(host, p.lfo, shape.beat, at, stop, pitch * 31 + Math.round(at * 1000)) : null
  const vibrato = lfo && p.lfo.pitch > 0 ? delayed(p.lfo.pitch) : null
  if (lfo && vibrato) lfo.connect(vibrato)
  if (lfo && tremolo) lfo.connect(delayed(p.lfo.amp / 2)).connect(tremolo.gain)

  const copies = p.chorus > 0 ? [[-p.chorus / 2, -.6], [p.chorus / 2, .6]] : [[0, 0]]
  for (const [cents, side] of copies) {
    let into: AudioNode = master
    if (copies.length > 1) { const pan = ctx.createStereoPanner(), level = gain(ctx, .72); pan.pan.value = side; level.connect(pan).connect(master); nodes.push(pan, level); into = level }
    const oscillators = p.operators.map((o, i) => {
      const node = oscillator(ctx, 'sine', f * o.ratio, o.detune + cents)
      if (i === 3 && p.feedback > 0) node.setPeriodicWave(feedbackWave(ctx, p.feedback))
      if (vibrato) vibrato.connect(node.detune)
      return node
    })
    p.operators.forEach((o, i) => {
      const level = ctx.createGain(), strength = 1 - o.velocity + o.velocity * velocity
      const peak = algorithm.carriers.includes(i + 1)
        ? FM_PEAK * o.level * strength / Math.max(1, carrierSum)
        : fmIndex(o.level) * strength * keyFactor * f * o.ratio
      adsr(level.gain, at, end, 0, peak, o.env)
      oscillators[i].connect(level)
      if (algorithm.carriers.includes(i + 1)) level.connect(into)
      for (const [from, to] of algorithm.modulates) if (from === i + 1) level.connect(oscillators[to - 1].frequency)
      oscillators[i].start(at); oscillators[i].stop(stop); host.keep(oscillators[i], [level])
    })
  }
  // The master's source: the last node to stop, which lets the shared chain go; a stop fades the master.
  const tail = ctx.createConstantSource(); tail.offset.value = 0; tail.connect(master); tail.start(at); tail.stop(stop)
  host.keep(tail, nodes, master)
}
