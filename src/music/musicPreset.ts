// Music presets: everything the engine plays (musicEngine.ts) and composes (musicTheory.ts) from, as plain JSON.
// A level or facility area would name one of these as its mix (docs/jumping-music.md).
import { SCALE_NAMES } from './musicTheory.ts'
import type { Composition, ScaleName } from './musicTheory.ts'
import { WAVEFORMS, readPatch } from './musicPatch.ts'
import type { SynthPatch, Waveform } from './musicPatch.ts'
import { DRUM_SOUNDS, readKit } from './musicKit.ts'
import type { Kit } from './musicKit.ts'
import { readFmPatch } from './musicFm.ts'
import type { FmPatch } from './musicFm.ts'
export { WAVEFORMS }
export type { Waveform }
/** Delay times in beats: a sixteenth, an eighth, a dotted eighth, a quarter, a dotted quarter and a half. */
export const DELAY_BEATS = [.25, .5, .75, 1, 1.5, 2] as const

/** Every part's mixer strip: its level, its place in the stereo field and how much it sends to each effect. */
export interface Strip { level: number; pan: number; reverb: number; delay: number }
export interface DroneSettings extends Strip { octave: number; brightness: number; movement: number; detune: number }
export interface PadSettings extends Strip { octave: number; brightness: number; attack: number; release: number; detune: number; color: number }
export interface PulseSettings extends Strip { octave: number; density: number; decay: number; brightness: number; wave: Waveform }
export interface BellSettings extends Strip { octave: number; density: number; decay: number; brightness: number }
export interface TextureSettings extends Strip { color: number; movement: number }
export interface MusicParts { drone: DroneSettings; pad: PadSettings; pulse: PulseSettings; bells: BellSettings; texture: TextureSettings }
export type PartName = keyof MusicParts
export const PART_NAMES: readonly PartName[] = ['drone', 'pad', 'pulse', 'bells', 'texture']

/** A sequenced track's sound (musicVoices.ts). */
export type Instrument = 'synth' | 'fm' | 'keys' | 'pad' | 'pluck' | 'bass' | 'lead' | 'bell' | 'drums'
export const INSTRUMENTS: readonly Instrument[] = ['synth', 'fm', 'keys', 'pad', 'pluck', 'bass', 'lead', 'bell', 'drums']
/** A note in a clip: its MIDI pitch, and its start and length in sixteenth-note steps from the clip's start. */
export interface Note { pitch: number; start: number; length: number; velocity: number }
/** A loop of notes, 1 to 32 bars long, in one of a track's slots. Once launched it loops on its own length, so clips
 * of different lengths drift against each other. */
export interface Clip {
  name?: string
  /** Its colour in the studio's grid, as `#rrggbb`; without one it takes its track's. */
  color?: string
  bars: number
  notes: Note[]
  /** Settings drawn over the clip, each a line through points that loops with it (musicSequence.ts). */
  automation?: Automation
}
/** A clip placed on a track's arrangement (the studio's timeline): from bar `start`, `bars` long, its clip looping
 * across it from `offset` bars into its loop. The clip is the region's own copy. */
export interface Region { start: number; bars: number; offset?: number; clip: Clip }
/** A sequenced track: an instrument, through its own mixer strip, alongside the generative parts, playing one of its
 * clips at a time. Its clips sit in slots, one per scene (a row of the studio's session grid); an empty slot is null.
 * A game plays the first scene's clips. */
export interface Track extends Strip {
  name: string; instrument: Instrument
  /** Its colour in the studio, as `#rrggbb`, and its clips' unless they have their own; without one, a colour by its
   * place. */
  color?: string
  /** The envelope in seconds (for drums, `release` scales how long they ring), and the tone from dark to bright. */
  attack: number; release: number; brightness: number
  clips: (Clip | null)[]
  /** Its part of the song's arrangement, in order and not overlapping: what plays while the track follows the
   * arrangement instead of the session grid (musicArrangement.ts). */
  arrangement?: Region[]
  /** The Synth instrument's patch (musicPatch.ts); kept if the track changes instrument and back. */
  synth?: SynthPatch
  /** The FM instrument's patch (musicFm.ts); kept if the track changes instrument and back. */
  fm?: FmPatch
  /** The library patch or kit this track's sound was loaded from (musicLibrary.ts); its own copy may differ. */
  patch?: string
  /** A drums track's kit (musicKit.ts). */
  kit?: Kit
}
/** A point on an automation lane: a sixteenth-note step in the clip, and the setting's value there, 0 to 1. */
export interface AutomationPoint { step: number; value: number }
/** What a clip can automate: every track's mixer strip, and on a Synth track its filter and mixer. Values are 0 to
 * 1 across the setting's own range (pan: left to right). */
export type AutomationTarget = 'level' | 'pan' | 'reverb' | 'delay' | 'cutoff' | 'resonance' | 'osc1' | 'osc2' | 'osc3' | 'noise'
export const STRIP_TARGETS: readonly AutomationTarget[] = ['level', 'pan', 'reverb', 'delay']
export const SYNTH_TARGETS: readonly AutomationTarget[] = ['cutoff', 'resonance', 'osc1', 'osc2', 'osc3', 'noise']
export type Automation = Partial<Record<AutomationTarget, AutomationPoint[]>>
export const MAX_POINTS = 512
export const STEPS_PER_BAR = 16, MAX_TRACKS = 16, MAX_NOTES = 2048
/** A clip is 1 to 32 bars long. */
export const MAX_LOOP_BARS = 32
/** Rows in the session grid. */
export const MAX_SCENES = 32, DEFAULT_SCENES = 8
/** How long an arrangement can be, in bars, and how many regions a track's can hold. */
export const MAX_ARRANGEMENT_BARS = 512, MAX_REGIONS = 256
export const newClip = (bars = 4, notes: Note[] = []): Clip => ({ bars, notes })
/** The drum kit's sounds, by the pitch that plays them, top to bottom as the piano roll lists them. */
export const DRUM_NOTES: readonly { pitch: number; name: string }[] = DRUM_SOUNDS
/** Each instrument's starting envelope and tone, set again when a track changes instrument. */
export const INSTRUMENT_DEFAULTS: Record<Instrument, { attack: number; release: number; brightness: number }> = {
  synth: { attack: .005, release: .3, brightness: .5 }, fm: { attack: .005, release: .5, brightness: .5 },
  keys: { attack: .005, release: .6, brightness: .5 }, pad: { attack: 1.2, release: 2.5, brightness: .45 },
  pluck: { attack: .005, release: .35, brightness: .5 }, bass: { attack: .005, release: .15, brightness: .35 },
  lead: { attack: .03, release: .3, brightness: .55 }, bell: { attack: .005, release: 2.5, brightness: .4 },
  drums: { attack: .005, release: .5, brightness: .7 },
}
/** A new track; given notes, they make a four-bar clip in its first slot. */
export function newTrack(name: string, instrument: Instrument, notes: Note[] = [], patch?: SynthPatch): Track {
  const track: Track = { level: .6, pan: 0, reverb: .3, delay: .1, name, instrument, ...INSTRUMENT_DEFAULTS[instrument], clips: notes.length ? [newClip(4, notes)] : [] }
  if (instrument === 'synth' || patch) track.synth = readPatch(patch)
  if (instrument === 'fm') track.fm = readFmPatch(undefined)
  if (instrument === 'drums') track.kit = readKit(undefined)
  return track
}
const DEFAULT_TRACKS: readonly Track[] = [
  newTrack('Keys', 'keys'), newTrack('Bass', 'bass'), newTrack('Pad', 'pad'), newTrack('Pluck', 'pluck'),
  newTrack('Bells', 'bell'), newTrack('Lead', 'lead'), newTrack('Drums', 'drums'), newTrack('Pad 2', 'pad'),
]

export interface MusicPreset {
  name: string
  /** Which piece: the same seed always composes the same chords, patterns and bells. */
  seed: number
  /** Beats per minute. */
  tempo: number
  /** The key, as the MIDI note of its root in the third octave (48 is C3). */
  root: number
  scale: ScaleName
  /** How many bars each chord lasts. */
  chordBars: number
  volume: number
  reverb: { size: number; brightness: number; level: number }
  delay: { beats: number; feedback: number; tone: number; level: number }
  parts: MusicParts
  /** At least one; eight to start with. */
  tracks: Track[]
  /** How many rows the session grid shows: at least as many as any track has slots. */
  scenes: number
}

/** Each number's range: [min, max]. Values outside are clamped when a preset is read. */
export const RANGES = {
  tempo: [40, 140], root: [48, 59], chordBars: [1, 8], volume: [0, 1],
  reverb: { size: [.5, 12], brightness: [0, 1], level: [0, 1] },
  delay: { feedback: [0, .9], tone: [0, 1], level: [0, 1] },
  strip: { level: [0, 1], pan: [-1, 1], reverb: [0, 1], delay: [0, 1] },
  octave: [-2, 2], brightness: [0, 1], movement: [0, 1], detune: [0, 1], color: [0, 1], density: [0, 1],
  attack: [.05, 8], release: [.2, 12], pulseDecay: [.05, 1.5], bellDecay: [.3, 8],
  trackAttack: [.001, 4], trackRelease: [.05, 8], pitch: [0, 127], velocity: [0, 1],
} as const

const strip = (level: number, pan = 0, reverb = .3, delay = 0): Strip => ({ level, pan, reverb, delay })
export const DEFAULT_PRESET: MusicPreset = {
  name: 'Untitled', seed: 1, tempo: 70, root: 57, scale: 'minor', chordBars: 2, volume: .8,
  reverb: { size: 5, brightness: .5, level: .6 },
  delay: { beats: .75, feedback: .45, tone: .5, level: .5 },
  parts: {
    drone: { ...strip(.6, 0, .3), octave: -1, brightness: .3, movement: .4, detune: .3 },
    pad: { ...strip(.5, 0, .5, .1), octave: 0, brightness: .4, attack: 2.5, release: 4, detune: .4, color: .3 },
    pulse: { ...strip(0, -.2, .2, .3), octave: -1, density: .35, decay: .25, brightness: .4, wave: 'square' },
    bells: { ...strip(.3, .25, .6, .5), octave: 1, density: .3, decay: 3, brightness: .4 },
    texture: { ...strip(.15, 0, .4), color: .4, movement: .5 },
  },
  tracks: DEFAULT_TRACKS.map(track => ({ ...track, clips: [] })),
  scenes: DEFAULT_SCENES,
}

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
const roundOctave = (value: unknown, fallback: number) => Math.round(clamp(value, RANGES.octave, fallback))

function readStrip(raw: Record<string, unknown>, base: Strip): Strip {
  const r = RANGES.strip
  return { level: clamp(raw.level, r.level, base.level), pan: clamp(raw.pan, r.pan, base.pan), reverb: clamp(raw.reverb, r.reverb, base.reverb), delay: clamp(raw.delay, r.delay, base.delay) }
}

const integer = (value: unknown, range: readonly [number, number], fallback: number) => Math.round(clamp(value, range, fallback))
function readNote(value: unknown): Note | null {
  const raw = record(value)
  if (typeof raw.pitch !== 'number' || typeof raw.start !== 'number') return null
  return { pitch: integer(raw.pitch, RANGES.pitch, 60), start: integer(raw.start, [0, MAX_LOOP_BARS * STEPS_PER_BAR - 1], 0),
    length: integer(raw.length, [1, MAX_LOOP_BARS * STEPS_PER_BAR], 4), velocity: clamp(raw.velocity, RANGES.velocity, .8) }
}
function readAutomation(value: unknown): Automation | null {
  const raw = record(value), automation: Automation = {}
  for (const target of [...STRIP_TARGETS, ...SYNTH_TARGETS]) {
    if (!Array.isArray(raw[target])) continue
    const points = new Map<number, number>()
    for (const point of (raw[target] as unknown[]).slice(0, MAX_POINTS)) {
      const p = record(point)
      if (typeof p.step !== 'number' || typeof p.value !== 'number') continue
      points.set(integer(p.step, [0, MAX_LOOP_BARS * STEPS_PER_BAR], 0), clamp(p.value, [0, 1], 0))
    }
    if (points.size) automation[target] = [...points].sort((a, b) => a[0] - b[0]).map(([step, value]) => ({ step, value }))
  }
  return Object.keys(automation).length ? automation : null
}
const readColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? { color: value.toLowerCase() } : {}
function readClip(value: unknown): Clip {
  const raw = record(value)
  const notes = Array.isArray(raw.notes) ? raw.notes.slice(0, MAX_NOTES).map(readNote).filter((n): n is Note => !!n) : []
  const automation = readAutomation(raw.automation)
  return {
    ...(typeof raw.name === 'string' && raw.name.trim() ? { name: raw.name.trim().slice(0, 30) } : {}),
    ...readColor(raw.color),
    bars: integer(raw.bars, [1, MAX_LOOP_BARS], 4),
    notes: notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch),
    ...(automation ? { automation } : {}),
  }
}
/** A track's slots. A track from before clips (one clip: `loopBars`, `notes`, `automation`) gets it in the first slot,
 * if it had any notes or automation. Empty slots at the end are dropped. */
function readClips(raw: Record<string, unknown>): (Clip | null)[] {
  const clips = Array.isArray(raw.clips) ? raw.clips.slice(0, MAX_SCENES).map(c => c && typeof c === 'object' ? readClip(c) : null)
    : (Array.isArray(raw.notes) && raw.notes.length) || readAutomation(raw.automation) ? [readClip({ bars: raw.loopBars, notes: raw.notes, automation: raw.automation })] : []
  while (clips.length && !clips[clips.length - 1]) clips.pop()
  return clips
}
/** A track's arrangement: regions in order, each inside the arrangement, an overlapping one dropped. */
function readRegions(value: unknown): Region[] {
  if (!Array.isArray(value)) return []
  const regions = value.slice(0, MAX_REGIONS).filter(v => record(v).clip && typeof record(v).clip === 'object').map(v => {
    const raw = record(v), clip = readClip(raw.clip), start = integer(raw.start, [0, MAX_ARRANGEMENT_BARS - 1], 0)
    const bars = integer(raw.bars, [1, MAX_ARRANGEMENT_BARS - start], clip.bars), offset = integer(raw.offset, [0, MAX_ARRANGEMENT_BARS], 0) % clip.bars
    return { start, bars, ...(offset ? { offset } : {}), clip }
  }).sort((a, b) => a.start - b.start)
  const kept: Region[] = []
  for (const r of regions) { const last = kept.at(-1); if (!last || r.start >= last.start + last.bars) kept.push(r) }
  return kept
}
function readTrack(value: unknown, base: Track): Track {
  const raw = record(value), instrument = INSTRUMENTS.includes(raw.instrument as Instrument) ? raw.instrument as Instrument : base.instrument
  const defaults = instrument === base.instrument ? base : INSTRUMENT_DEFAULTS[instrument]
  return {
    ...readStrip(raw, base),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 30) : base.name,
    instrument,
    ...readColor(raw.color),
    attack: clamp(raw.attack, RANGES.trackAttack, defaults.attack),
    release: clamp(raw.release, RANGES.trackRelease, defaults.release),
    brightness: clamp(raw.brightness, RANGES.brightness, defaults.brightness),
    clips: readClips(raw),
    ...(() => { const arrangement = readRegions(raw.arrangement); return arrangement.length ? { arrangement } : {} })(),
    ...(instrument === 'synth' || raw.synth !== undefined ? { synth: readPatch(raw.synth ?? base.synth) } : {}),
    ...(instrument === 'fm' || raw.fm !== undefined ? { fm: readFmPatch(raw.fm ?? base.fm) } : {}),
    ...(typeof raw.patch === 'string' && raw.patch.trim() ? { patch: raw.patch.trim().slice(0, 60) } : {}),
    ...(instrument === 'drums' || raw.kit !== undefined ? { kit: readKit(raw.kit) } : {}),
  }
}

/** A complete preset from any JSON: missing or unknown settings take the defaults, and numbers are clamped. */
export function readPreset(value: unknown): MusicPreset {
  const raw = record(value), base = DEFAULT_PRESET, parts = record(raw.parts)
  const drone = record(parts.drone), pad = record(parts.pad), pulse = record(parts.pulse), bells = record(parts.bells), texture = record(parts.texture)
  const reverb = record(raw.reverb), delay = record(raw.delay), d = base.parts
  const tracks = Array.isArray(raw.tracks) && raw.tracks.length
    ? raw.tracks.slice(0, MAX_TRACKS).map((track, i) => readTrack(track, DEFAULT_TRACKS[i] ?? newTrack(`Track ${i + 1}`, 'keys')))
    : DEFAULT_TRACKS.map(track => ({ ...track, clips: [] }))
  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : base.name,
    seed: typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? Math.trunc(raw.seed) : base.seed,
    tempo: clamp(raw.tempo, RANGES.tempo, base.tempo),
    root: Math.round(clamp(raw.root, RANGES.root, base.root)),
    scale: SCALE_NAMES.includes(raw.scale as ScaleName) ? raw.scale as ScaleName : base.scale,
    chordBars: Math.round(clamp(raw.chordBars, RANGES.chordBars, base.chordBars)),
    volume: clamp(raw.volume, RANGES.volume, base.volume),
    reverb: {
      size: clamp(reverb.size, RANGES.reverb.size, base.reverb.size),
      brightness: clamp(reverb.brightness, RANGES.reverb.brightness, base.reverb.brightness),
      level: clamp(reverb.level, RANGES.reverb.level, base.reverb.level),
    },
    delay: {
      beats: DELAY_BEATS.includes(delay.beats as typeof DELAY_BEATS[number]) ? delay.beats as number : base.delay.beats,
      feedback: clamp(delay.feedback, RANGES.delay.feedback, base.delay.feedback),
      tone: clamp(delay.tone, RANGES.delay.tone, base.delay.tone),
      level: clamp(delay.level, RANGES.delay.level, base.delay.level),
    },
    parts: {
      drone: { ...readStrip(drone, d.drone), octave: roundOctave(drone.octave, d.drone.octave), brightness: clamp(drone.brightness, RANGES.brightness, d.drone.brightness),
        movement: clamp(drone.movement, RANGES.movement, d.drone.movement), detune: clamp(drone.detune, RANGES.detune, d.drone.detune) },
      pad: { ...readStrip(pad, d.pad), octave: roundOctave(pad.octave, d.pad.octave), brightness: clamp(pad.brightness, RANGES.brightness, d.pad.brightness),
        attack: clamp(pad.attack, RANGES.attack, d.pad.attack), release: clamp(pad.release, RANGES.release, d.pad.release),
        detune: clamp(pad.detune, RANGES.detune, d.pad.detune), color: clamp(pad.color, RANGES.color, d.pad.color) },
      pulse: { ...readStrip(pulse, d.pulse), octave: roundOctave(pulse.octave, d.pulse.octave), density: clamp(pulse.density, RANGES.density, d.pulse.density),
        decay: clamp(pulse.decay, RANGES.pulseDecay, d.pulse.decay), brightness: clamp(pulse.brightness, RANGES.brightness, d.pulse.brightness),
        wave: WAVEFORMS.includes(pulse.wave as Waveform) ? pulse.wave as Waveform : d.pulse.wave },
      bells: { ...readStrip(bells, d.bells), octave: roundOctave(bells.octave, d.bells.octave), density: clamp(bells.density, RANGES.density, d.bells.density),
        decay: clamp(bells.decay, RANGES.bellDecay, d.bells.decay), brightness: clamp(bells.brightness, RANGES.brightness, d.bells.brightness) },
      texture: { ...readStrip(texture, d.texture), color: clamp(texture.color, RANGES.color, d.texture.color), movement: clamp(texture.movement, RANGES.movement, d.texture.movement) },
    },
    tracks,
    scenes: Math.max(integer(raw.scenes, [1, MAX_SCENES], DEFAULT_SCENES), ...tracks.map(t => t.clips.length)),
  }
}

/** What composing reads from a preset. */
export function composition(p: MusicPreset): Composition {
  return { seed: p.seed, root: p.root, scale: p.scale, chordBars: p.chordBars,
    pad: { octave: p.parts.pad.octave, color: p.parts.pad.color },
    pulse: { octave: p.parts.pulse.octave, density: p.parts.pulse.density },
    bells: { octave: p.parts.bells.octave, density: p.parts.bells.density } }
}
