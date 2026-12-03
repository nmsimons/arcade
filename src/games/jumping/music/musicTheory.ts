// Generative music: scales, chords and the notes each part plays in a bar. Pure functions of the preset, the
// seed and the bar number, so a preset always plays the same piece, and changing a level or a mix never changes
// what is composed, only what is heard (docs/jumping-music.md).

export const SCALES = {
  'minor': [0, 2, 3, 5, 7, 8, 10],
  'dorian': [0, 2, 3, 5, 7, 9, 10],
  'phrygian': [0, 1, 3, 5, 7, 8, 10],
  'major': [0, 2, 4, 5, 7, 9, 11],
  'lydian': [0, 2, 4, 6, 7, 9, 11],
  'mixolydian': [0, 2, 4, 5, 7, 9, 10],
  'minor pentatonic': [0, 3, 5, 7, 10],
  'major pentatonic': [0, 2, 4, 7, 9],
  'whole tone': [0, 2, 4, 6, 8, 10],
} as const satisfies Record<string, readonly number[]>
export type ScaleName = keyof typeof SCALES
export const SCALE_NAMES = Object.keys(SCALES) as ScaleName[]
export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const
export const BEATS_PER_BAR = 4
/** Bars in a phrase: the pulse keeps a pattern and the chords a progression for this long. */
export const PHRASE_BARS = 4
const CHORDS_PER_PHRASE = 4

export const midiToHz = (note: number) => 440 * 2 ** ((note - 69) / 12)

/** A repeatable number in [0, 1) for a seed and a list of keys (a part, a bar, a step). */
export function random(seed: number, ...keys: number[]) {
  let h = (seed | 0) ^ 0x9e3779b9
  for (const key of keys) {
    h = Math.imul(h ^ (key | 0), 0x85ebca6b); h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16
  }
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12
  return (h >>> 0) / 4294967296
}
const SALT = { chord: 1, pad: 2, pulse: 3, bells: 4 } as const

/** The MIDI note of a scale degree counted from the root; degrees past the scale's length climb octaves. */
export function scaleNote(root: number, scale: ScaleName, degree: number) {
  const steps = SCALES[scale], octave = Math.floor(degree / steps.length)
  return root + 12 * octave + steps[degree - octave * steps.length]
}

/** Favoured chord roots for seven-note scales: the tonic, the fourth, the fifth and the sixth. */
const DEGREE_WEIGHTS = [3, .5, 1.5, 3, 3, 2.5, .8]
function nextDegree(scale: ScaleName, from: number, r: number) {
  const size = SCALES[scale].length
  const weights = Array.from({ length: size }, (_, d) => d === from ? 0 : size === 7 ? DEGREE_WEIGHTS[d] : d === 0 ? 2 : 1)
  let pick = r * weights.reduce((a, b) => a + b, 0)
  for (let d = 0; d < size; d++) if ((pick -= weights[d]) < 0) return d
  return 0
}
/** The chord root (a scale degree) of the nth chord. Each phrase starts on the tonic, and each progression is
 * played twice before the next. */
export function chordDegree(seed: number, scale: ScaleName, chord: number) {
  const phrase = Math.floor(chord / CHORDS_PER_PHRASE), at = chord - phrase * CHORDS_PER_PHRASE, variant = Math.floor(phrase / 2)
  let degree = 0
  for (let k = 1; k <= at; k++) degree = nextDegree(scale, degree, random(seed, SALT.chord, variant, k))
  return degree
}
/** A triad stacked in the scale's thirds, its root kept low in the octave. */
export function chordDegrees(scale: ScaleName, degree: number) {
  const base = degree >= 4 ? degree - SCALES[scale].length : degree
  return [base, base + 2, base + 4]
}
export function chordName(root: number, scale: ScaleName, degree: number) {
  const [a, b] = chordDegrees(scale, degree).map(d => scaleNote(root, scale, d))
  const name = NOTE_NAMES[((a % 12) + 12) % 12]
  return b - a === 3 ? `${name}m` : b - a === 4 ? name : `${name}°`
}

export type EventPart = 'pad' | 'pulse' | 'bells'
/** Notes to start `beat` beats into a bar, held for `beats` beats. */
export interface NoteEvent { part: EventPart; beat: number; notes: number[]; beats: number; velocity: number }
/** What composing needs from a preset (MusicPreset). */
export interface Composition {
  seed: number; root: number; scale: ScaleName; chordBars: number
  pad: { octave: number; color: number }
  pulse: { octave: number; density: number }
  bells: { octave: number; density: number }
}

export function chordAt(c: Composition, bar: number) {
  const chord = Math.floor(bar / c.chordBars)
  return { chord, degree: chordDegree(c.seed, c.scale, chord), starts: bar % c.chordBars === 0 }
}

/** Everything the note-playing parts start in a bar. */
export function composeBar(c: Composition, bar: number): NoteEvent[] {
  const events: NoteEvent[] = [], { chord, degree, starts } = chordAt(c, bar), triad = chordDegrees(c.scale, degree)
  // The pad: the chord, held for its bars, sometimes with its ninth.
  if (starts) {
    const degrees = random(c.seed, SALT.pad, chord) < c.pad.color ? [...triad, triad[0] + 8] : triad
    events.push({ part: 'pad', beat: 0, notes: degrees.map(d => scaleNote(c.root + 12 * c.pad.octave, c.scale, d)), beats: c.chordBars * BEATS_PER_BAR, velocity: 1 })
  }
  // The pulse: a sixteenth-note pattern on the chord's root and fifth, kept for a phrase so the ear can follow it.
  if (c.pulse.density > 0) {
    const pattern = Math.floor(bar / PHRASE_BARS), base = c.root + 12 * c.pulse.octave
    for (let step = 0; step < 16; step++) {
      const weight = step % 4 === 0 ? 1.6 : step % 2 === 0 ? 1 : .45
      if (step > 0 && random(c.seed, SALT.pulse, pattern, step) >= c.pulse.density * weight) continue
      const r = random(c.seed, SALT.pulse, pattern, step, 1)
      const note = scaleNote(base, c.scale, r < .7 ? triad[0] : triad[2]) + (r > .9 ? 12 : 0)
      events.push({ part: 'pulse', beat: step / 4, notes: [note], beats: .25, velocity: step % 4 === 0 ? 1 : .7 })
    }
  }
  // The bells: sparse eighth notes over two octaves, mostly the chord's own.
  if (c.bells.density > 0) {
    const size = SCALES[c.scale].length, base = c.root + 12 * c.bells.octave
    for (let slot = 0; slot < 8; slot++) {
      if (random(c.seed, SALT.bells, bar, slot) >= c.bells.density * (slot % 2 === 0 ? .4 : .2)) continue
      const r = random(c.seed, SALT.bells, bar, slot, 1), pick = random(c.seed, SALT.bells, bar, slot, 2)
      const d = r < .7 ? triad[Math.floor(pick * 3)] + (pick > .5 ? size : 0) : Math.floor(pick * size * 2)
      events.push({ part: 'bells', beat: slot / 2, notes: [scaleNote(base, c.scale, d)], beats: 1, velocity: .55 + .45 * random(c.seed, SALT.bells, bar, slot, 3) })
    }
  }
  return events
}
