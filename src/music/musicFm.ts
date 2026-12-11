// The FM instrument's patch: four sine operators in the manner of the classic 1980s FM synths, wired by one of
// eight algorithms, each operator with its own frequency ratio, level and envelope, a feedback loop on operator 4,
// a chorus that doubles the voice, and a delayed vibrato. Plain JSON, kept on a track (musicVoices.ts plays it).
import { LFO_SHAPES, LFO_SYNC_BEATS } from './musicPatch.ts'
import type { Envelope, LfoShape } from './musicPatch.ts'

export interface FmOperator {
  /** Frequency as a multiple of the note's: whole numbers ring harmonic, others clang like metal (0.5 to 16). */
  ratio: number
  /** Fine tune in cents, -50 to +50. */
  detune: number
  /** For a carrier, how loud it is; for a modulator, how much it brightens what it modulates (0 to 1). */
  level: number
  /** How much velocity scales the level: 0 none, 1 fully. On a modulator, harder notes come out brighter. */
  velocity: number
  /** Seconds, except `sustain`, the share of `level` held while the note is down. */
  env: Envelope
}

/** An LFO for the whole voice, restarted with each note and faded in over `delay` seconds: vibrato onto every
 * operator's pitch (in cents) and tremolo onto the output (0 to 1). */
export interface FmLfo { shape: LfoShape; rate: number; sync: number; delay: number; pitch: number; amp: number }

export interface FmPatch {
  /** Which algorithm wires the operators: 1 to 8 (FM_ALGORITHMS). */
  algorithm: number
  operators: [FmOperator, FmOperator, FmOperator, FmOperator]
  /** Operator 4 modulating itself, from a pure sine (0) towards a buzzing saw (1). */
  feedback: number
  /** A second copy of the voice detuned by this many cents and spread across the stereo field: 0 is off. */
  chorus: number
  /** How much the modulators back off above middle C, so high notes stay sweet instead of harsh (0 to 1). */
  keyScale: number
  lfo: FmLfo
}

/** An algorithm: which operator modulates which (`[from, to]`), and which are heard (carriers). Operator numbers
 * are 1 to 4; operator 4 is always at the top of a stack and carries the feedback. */
export interface FmAlgorithm { label: string; modulates: readonly (readonly [number, number])[]; carriers: readonly number[] }
export const FM_ALGORITHMS: readonly FmAlgorithm[] = [
  { label: '4→3→2→1', modulates: [[4, 3], [3, 2], [2, 1]], carriers: [1] },
  { label: '(3+4)→2→1', modulates: [[4, 2], [3, 2], [2, 1]], carriers: [1] },
  { label: '(3→2 + 4)→1', modulates: [[3, 2], [2, 1], [4, 1]], carriers: [1] },
  { label: '(4→3 + 2)→1', modulates: [[4, 3], [3, 1], [2, 1]], carriers: [1] },
  { label: '2→1, 4→3', modulates: [[2, 1], [4, 3]], carriers: [1, 3] },
  { label: '4→(1, 2, 3)', modulates: [[4, 1], [4, 2], [4, 3]], carriers: [1, 2, 3] },
  { label: '4→3, 1, 2', modulates: [[4, 3]], carriers: [1, 2, 3] },
  { label: '1, 2, 3, 4', modulates: [], carriers: [1, 2, 3, 4] },
]
export const isCarrier = (patch: FmPatch, operator: number) => FM_ALGORITHMS[patch.algorithm - 1].carriers.includes(operator)

/** The ratios a ratio's coarse setting steps through; fine tuning multiplies it by up to almost 2. */
export const FM_COARSE = [.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] as const
/** A modulator at full level modulates with this index (the peak deviation over the modulator's frequency). */
export const FM_MAX_INDEX = 12
/** A modulator's level as its modulation index: squared, so the low levels that only colour a tone have room. */
export const fmIndex = (level: number) => FM_MAX_INDEX * level * level

export const FM_RANGES = {
  ratio: [.5, 16], detune: [-50, 50], level: [0, 1], velocity: [0, 1], feedback: [0, 1], chorus: [0, 30], keyScale: [0, 1],
  attack: [.001, 8], decay: [.005, 12], sustain: [0, 1], release: [.01, 12],
  lfoRate: [.05, 20], lfoDelay: [0, 4], lfoPitch: [0, 100], lfoAmp: [0, 1],
} as const

const env = (attack: number, decay: number, sustain: number, release: number): Envelope => ({ attack, decay, sustain, release })
const op = (ratio: number, level: number, e: Envelope, velocity = .5, detune = 0): FmOperator => ({ ratio, detune, level, velocity, env: e })

/** A new FM track's patch until one is loaded from the library (public/music/patches): a two-pair electric piano. */
export const DEFAULT_FM_PATCH: FmPatch = {
  algorithm: 5,
  operators: [
    op(1, .8, env(.002, 2.5, .2, .6), .6), op(1, .3, env(.002, 1.2, .1, .5), .7),
    op(1, .5, env(.002, 1.5, .15, .5), .6, 3), op(14, .12, env(.001, .25, 0, .2), .8),
  ],
  feedback: 0, chorus: 6, keyScale: .4,
  lfo: { shape: 'sine', rate: 5, sync: 0, delay: .6, pitch: 0, amp: 0 },
}

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
function readEnvelope(value: unknown, base: Envelope): Envelope {
  const raw = record(value), r = FM_RANGES
  return { attack: clamp(raw.attack, r.attack, base.attack), decay: clamp(raw.decay, r.decay, base.decay), sustain: clamp(raw.sustain, r.sustain, base.sustain), release: clamp(raw.release, r.release, base.release) }
}
/** A complete FM patch from any JSON: missing settings take the default patch's, numbers are clamped. */
export function readFmPatch(value: unknown, base: FmPatch = DEFAULT_FM_PATCH): FmPatch {
  const raw = record(value), r = FM_RANGES, operators = Array.isArray(raw.operators) ? raw.operators : [], lfo = record(raw.lfo)
  return {
    algorithm: Math.round(clamp(raw.algorithm, [1, FM_ALGORITHMS.length], base.algorithm)),
    operators: base.operators.map((b, i) => {
      const o = record(operators[i])
      return { ratio: Math.round(clamp(o.ratio, r.ratio, b.ratio) * 1000) / 1000, detune: clamp(o.detune, r.detune, b.detune),
        level: clamp(o.level, r.level, b.level), velocity: clamp(o.velocity, r.velocity, b.velocity), env: readEnvelope(o.env, b.env) }
    }) as FmPatch['operators'],
    feedback: clamp(raw.feedback, r.feedback, base.feedback),
    chorus: clamp(raw.chorus, r.chorus, base.chorus),
    keyScale: clamp(raw.keyScale, r.keyScale, base.keyScale),
    lfo: {
      shape: LFO_SHAPES.includes(lfo.shape as LfoShape) ? lfo.shape as LfoShape : base.lfo.shape,
      rate: clamp(lfo.rate, r.lfoRate, base.lfo.rate),
      sync: lfo.sync === 0 || LFO_SYNC_BEATS.includes(lfo.sync as typeof LFO_SYNC_BEATS[number]) ? lfo.sync as number : base.lfo.sync,
      delay: clamp(lfo.delay, r.lfoDelay, base.lfo.delay), pitch: clamp(lfo.pitch, r.lfoPitch, base.lfo.pitch), amp: clamp(lfo.amp, r.lfoAmp, base.lfo.amp),
    },
  }
}

/** One cycle of a sine that modulates itself by `feedback` (0 to 1), as operator 4's loop does, for a
 * PeriodicWave: the harmonics' sine and cosine parts. Feedback at the audio rate is a one-sample loop, which Web
 * Audio cannot build from nodes, so the loop is solved here once and the operator plays its waveform. */
export function feedbackHarmonics(feedback: number, harmonics = 48) {
  const n = 2048, beta = feedback * 1.7, wave = new Float32Array(n)
  // Averaging the last two outputs, as the hardware did, keeps strong feedback from breaking into noise.
  let y1 = 0, y2 = 0
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) {
    const y = Math.sin(2 * Math.PI * i / n + beta * (y1 + y2) / 2)
    y2 = y1; y1 = y; wave[i] = y
  }
  const real = new Float32Array(harmonics + 1), imag = new Float32Array(harmonics + 1)
  for (let k = 1; k <= harmonics; k++) {
    let re = 0, im = 0
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * k * i / n; re += wave[i] * Math.cos(a); im += wave[i] * Math.sin(a) }
    real[k] = 2 * re / n; imag[k] = 2 * im / n
  }
  return { real, imag }
}
