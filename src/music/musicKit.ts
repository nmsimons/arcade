// Drum kits: each of the drum instrument's six sounds with its own pitch, decay, tone and level (musicVoices.ts).
// Plain JSON, kept on a drums track and as kit files in public/music/kits (musicLibrary.ts).

export type DrumSound = 'openHat' | 'closedHat' | 'clap' | 'snare' | 'rim' | 'kick'
/** The kit's sounds, by the pitch that plays them, top to bottom as the piano roll lists them. */
export const DRUM_SOUNDS: readonly { sound: DrumSound; pitch: number; name: string }[] = [
  { sound: 'openHat', pitch: 46, name: 'Open hat' }, { sound: 'closedHat', pitch: 42, name: 'Closed hat' }, { sound: 'clap', pitch: 39, name: 'Clap' },
  { sound: 'snare', pitch: 38, name: 'Snare' }, { sound: 'rim', pitch: 37, name: 'Rim' }, { sound: 'kick', pitch: 36, name: 'Kick' },
]
export const drumAt = (pitch: number) => DRUM_SOUNDS.find(d => d.pitch === pitch)?.sound ?? null

/** One drum: tuned in semitones (-12 to +12), its ring scaled (0.25 to 4 times its own), its tone from dark to
 * bright (0 to 1), and its level. */
export interface Drum { pitch: number; decay: number; tone: number; level: number }
export type Kit = Record<DrumSound, Drum>
export const KIT_RANGES = { pitch: [-12, 12], decay: [.25, 4], tone: [0, 1], level: [0, 1] } as const

const drum = (pitch = 0, decay = 1, tone = .5, level = 1): Drum => ({ pitch, decay, tone, level })
export const DEFAULT_KIT: Kit = { openHat: drum(), closedHat: drum(), clap: drum(), snare: drum(), rim: drum(), kick: drum() }

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
/** A complete kit from any JSON: missing drums or settings take the default kit's, numbers are clamped. */
export function readKit(value: unknown): Kit {
  const raw = record(value), kit = {} as Kit
  for (const { sound } of DRUM_SOUNDS) {
    const d = record(raw[sound]), base = DEFAULT_KIT[sound], r = KIT_RANGES
    kit[sound] = { pitch: Math.round(clamp(d.pitch, r.pitch, base.pitch)), decay: clamp(d.decay, r.decay, base.decay), tone: clamp(d.tone, r.tone, base.tone), level: clamp(d.level, r.level, base.level) }
  }
  return kit
}
