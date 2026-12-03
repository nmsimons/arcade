// The Synth instrument's patch: a classic subtractive voice in the manner of the analogue monosynths, with three
// oscillators and noise into a driven, resonant four-pole low-pass filter, each with its own envelope, plus glide
// and a modulation matrix: two LFOs, a third envelope and velocity, each routed to any of the voice's settings
// (musicVoices.ts). Plain JSON, kept on a track.

export type Waveform = 'sine' | 'triangle' | 'square' | 'sawtooth'
export const WAVEFORMS: readonly Waveform[] = ['sine', 'triangle', 'square', 'sawtooth']

export interface Oscillator {
  wave: Waveform
  /** Octaves from the note: -2 to +2. */
  octave: number
  /** Fine tune in cents, -50 to +50: a few cents between oscillators gives the beating, fat sound. */
  detune: number
  level: number
}
/** Seconds, except `sustain`, the level (0 to 1) held while the note is down. */
export interface Envelope { attack: number; decay: number; sustain: number; release: number }

/** An LFO's shape: the four waves, or `random`, a new random level each cycle (sample and hold). */
export type LfoShape = Waveform | 'random'
export const LFO_SHAPES: readonly LfoShape[] = ['sine', 'triangle', 'sawtooth', 'square', 'random']
/** LFO lengths in beats when synced to the tempo, from a sixteenth note to four bars. */
export const LFO_SYNC_BEATS = [.25, .5, 1, 2, 4, 8, 16] as const
/** An LFO, restarted with each note. `sync` is its cycle in beats, or 0 to run free at `rate` hertz. */
export interface Lfo { shape: LfoShape; rate: number; sync: number }

export type ModSource = 'lfo1' | 'lfo2' | 'modEnv' | 'velocity'
export const MOD_SOURCES: readonly ModSource[] = ['lfo1', 'lfo2', 'modEnv', 'velocity']
export type ModDestination = 'pitch' | 'cutoff' | 'resonance' | 'osc1' | 'osc2' | 'osc3' | 'noise' | 'amp' | 'pan'
export const MOD_DESTINATIONS: readonly ModDestination[] = ['pitch', 'cutoff', 'resonance', 'osc1', 'osc2', 'osc3', 'noise', 'amp', 'pan']
/** What a full-scale amount (1) does at each destination: pitch an octave, cutoff four octaves, resonance most of
 * its range, a level or pan its whole range, the amp half its level. */
export const MOD_SCALE: Record<ModDestination, number> = { pitch: 1200, cutoff: 4800, resonance: 15, osc1: 1, osc2: 1, osc3: 1, noise: 2.5, amp: .5, pan: 1 }
/** One route through the matrix: a source scaled by `amount` (-1 to 1) onto a destination. */
export interface ModRoute { source: ModSource; destination: ModDestination; amount: number }
export const MAX_ROUTES = 8

export interface SynthPatch {
  oscillators: [Oscillator, Oscillator, Oscillator]
  noise: number
  /** The filter's cutoff (0 to 1, about 40 Hz to 18 kHz), resonance (0 to 1, up to a ringing peak), how hard the
   * mix drives into it (0 to 1, clean to saturated), and how far the cutoff follows the note (0 to 1). */
  cutoff: number; resonance: number; drive: number; keyTrack: number
  /** How far the filter envelope moves the cutoff, in octaves: -6 to +6. */
  envAmount: number
  filterEnv: Envelope
  ampEnv: Envelope
  /** Seconds to slide from the last note's pitch to this one's. */
  glide: number
  /** One note at a time: a new note cuts off the last, as on a monosynth. */
  mono: boolean
  lfos: [Lfo, Lfo]
  /** The third envelope, from 0 to 1, for the matrix. */
  modEnv: Envelope
  matrix: ModRoute[]
}

export const PATCH_RANGES = {
  octave: [-2, 2], detune: [-50, 50], level: [0, 1], noise: [0, 1],
  cutoff: [0, 1], resonance: [0, 1], drive: [0, 1], keyTrack: [0, 1], envAmount: [-6, 6],
  attack: [.001, 6], decay: [.005, 6], sustain: [0, 1], release: [.01, 8],
  glide: [0, 1], lfoRate: [.05, 20], amount: [-1, 1],
} as const

/** Where the cutoff knob's 0 to 1 lands, in hertz, and the resonance knob's, as the filter's Q. */
export const CUTOFF_LOW = 40, CUTOFF_HIGH = 18000
export const cutoffHz = (cutoff: number) => CUTOFF_LOW * (CUTOFF_HIGH / CUTOFF_LOW) ** cutoff
export const CUTOFF_OCTAVES = Math.log2(CUTOFF_HIGH / CUTOFF_LOW)
export const resonanceQ = (resonance: number) => .7 + resonance ** 2 * 17

const osc = (wave: Waveform, octave = 0, detune = 0, level = 1): Oscillator => ({ wave, octave, detune, level })
const env = (attack: number, decay: number, sustain: number, release: number): Envelope => ({ attack, decay, sustain, release })
const lfo = (shape: LfoShape, rate: number, sync = 0): Lfo => ({ shape, rate, sync })
const route = (source: ModSource, destination: ModDestination, amount: number): ModRoute => ({ source, destination, amount })
const patch = (oscillators: SynthPatch['oscillators'], rest: Partial<Omit<SynthPatch, 'oscillators'>>): SynthPatch => ({
  oscillators, noise: 0, cutoff: .45, resonance: .2, drive: .3, keyTrack: .5, envAmount: 2,
  filterEnv: env(.005, .4, .3, .3), ampEnv: env(.005, .3, .8, .25), glide: 0, mono: false,
  lfos: [lfo('sine', 5), lfo('triangle', .5)], modEnv: env(.5, 1, 0, .5), matrix: [], ...rest,
})

/** A new Synth track's patch until one is loaded from the library (public/music/patches): a fat bass. */
export const DEFAULT_PATCH: SynthPatch = patch([osc('sawtooth', -1, -6), osc('sawtooth', -1, 7), osc('square', -2, 0, .7)], {
    cutoff: .28, resonance: .3, drive: .5, keyTrack: .3, envAmount: 3, filterEnv: env(.002, .25, .15, .15), ampEnv: env(.003, .3, .85, .12), mono: true, glide: .04,
    matrix: [route('velocity', 'cutoff', .15)] })

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
function readEnvelope(value: unknown, base: Envelope): Envelope {
  const raw = record(value), r = PATCH_RANGES
  return { attack: clamp(raw.attack, r.attack, base.attack), decay: clamp(raw.decay, r.decay, base.decay), sustain: clamp(raw.sustain, r.sustain, base.sustain), release: clamp(raw.release, r.release, base.release) }
}
function readLfo(value: unknown, base: Lfo): Lfo {
  const raw = record(value)
  return { shape: LFO_SHAPES.includes(raw.shape as LfoShape) ? raw.shape as LfoShape : base.shape, rate: clamp(raw.rate, PATCH_RANGES.lfoRate, base.rate),
    sync: raw.sync === 0 || LFO_SYNC_BEATS.includes(raw.sync as typeof LFO_SYNC_BEATS[number]) ? raw.sync as number : base.sync }
}
function readRoute(value: unknown): ModRoute | null {
  const raw = record(value)
  if (!MOD_SOURCES.includes(raw.source as ModSource) || !MOD_DESTINATIONS.includes(raw.destination as ModDestination)) return null
  return { source: raw.source as ModSource, destination: raw.destination as ModDestination, amount: clamp(raw.amount, PATCH_RANGES.amount, 0) }
}
/** A complete patch from any JSON: missing settings take the default patch's, numbers are clamped. A patch from
 * before the matrix (one `lfo` with vibrato and filter depths) becomes LFO 1 and its routes. */
export function readPatch(value: unknown, base: SynthPatch = DEFAULT_PATCH): SynthPatch {
  const raw = record(value), r = PATCH_RANGES, oscillators = Array.isArray(raw.oscillators) ? raw.oscillators : [], lfos = Array.isArray(raw.lfos) ? raw.lfos : []
  let matrix = Array.isArray(raw.matrix) ? raw.matrix.slice(0, MAX_ROUTES).map(readRoute).filter((m): m is ModRoute => !!m) : base.matrix.map(m => ({ ...m }))
  const old = record(raw.lfo)
  if (!Array.isArray(raw.matrix) && raw.lfo && typeof raw.lfo === 'object') {
    lfos[0] = { shape: 'sine', rate: old.rate, sync: 0 }
    matrix = [
      ...(typeof old.pitch === 'number' && old.pitch > 0 ? [route('lfo1', 'pitch', Math.min(1, old.pitch / MOD_SCALE.pitch))] : []),
      ...(typeof old.filter === 'number' && old.filter > 0 ? [route('lfo1', 'cutoff', Math.min(1, old.filter * .2))] : []),
    ]
  }
  return {
    oscillators: base.oscillators.map((b, i) => {
      const o = record(oscillators[i])
      return { wave: WAVEFORMS.includes(o.wave as Waveform) ? o.wave as Waveform : b.wave, octave: Math.round(clamp(o.octave, r.octave, b.octave)),
        detune: clamp(o.detune, r.detune, b.detune), level: clamp(o.level, r.level, b.level) }
    }) as SynthPatch['oscillators'],
    noise: clamp(raw.noise, r.noise, base.noise),
    cutoff: clamp(raw.cutoff, r.cutoff, base.cutoff), resonance: clamp(raw.resonance, r.resonance, base.resonance),
    drive: clamp(raw.drive, r.drive, base.drive), keyTrack: clamp(raw.keyTrack, r.keyTrack, base.keyTrack),
    envAmount: clamp(raw.envAmount, r.envAmount, base.envAmount),
    filterEnv: readEnvelope(raw.filterEnv, base.filterEnv), ampEnv: readEnvelope(raw.ampEnv, base.ampEnv),
    glide: clamp(raw.glide, r.glide, base.glide), mono: typeof raw.mono === 'boolean' ? raw.mono : base.mono,
    lfos: [readLfo(lfos[0], base.lfos[0]), readLfo(lfos[1], base.lfos[1])],
    modEnv: readEnvelope(raw.modEnv, base.modEnv),
    matrix,
  }
}
