// The music library: songs, patches and kits as JSON files in public/music, made and edited in the music studio
// (src/musicApp/MusicApp.tsx) and written by the development server (scripts/dev-music.ts). A track loads a copy of a patch or
// kit; saving it back updates the library for every song that loads it next.
import { DEFAULT_PRESET, INSTRUMENT_DEFAULTS, INSTRUMENTS, newTrack, readPreset } from './musicPreset.ts'
import type { Instrument, MusicPreset, Track } from './musicPreset.ts'
import { readPatch } from './musicPatch.ts'
import type { SynthPatch } from './musicPatch.ts'
import { readKit } from './musicKit.ts'
import { readFmPatch } from './musicFm.ts'
import type { FmPatch } from './musicFm.ts'
import type { Kit } from './musicKit.ts'

export type LibraryKind = 'songs' | 'patches' | 'kits'
export const LIBRARY_KINDS: readonly LibraryKind[] = ['songs', 'patches', 'kits']
/** The directory each kind is kept in, under public/. */
export const LIBRARY_DIRECTORY = 'music'
export const MAX_MUSIC_FILE_BYTES = 2_000_000

/** A melodic sound: an instrument and its settings. Synth patches carry the full synth panel (musicPatch.ts), FM
 * patches their four operators (musicFm.ts); the simpler instruments, an envelope and tone. */
export type PatchInstrument = Exclude<Instrument, 'drums'>
export interface PatchFile { name: string; instrument: PatchInstrument; attack: number; release: number; brightness: number; synth?: SynthPatch; fm?: FmPatch }
export interface KitFile { name: string; kit: Kit }
export type SongFile = MusicPreset
export interface LibraryEntry<T> { file: string; data: T }
export interface Library { songs: LibraryEntry<SongFile>[]; patches: LibraryEntry<PatchFile>[]; kits: LibraryEntry<KitFile>[] }

const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
const nameOf = (value: unknown, fallback: string) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 60) : fallback

export function readPatchFile(value: unknown): PatchFile {
  const raw = record(value), instrument = INSTRUMENTS.includes(raw.instrument as Instrument) && raw.instrument !== 'drums' ? raw.instrument as PatchInstrument : 'synth'
  const defaults = INSTRUMENT_DEFAULTS[instrument]
  return { name: nameOf(raw.name, 'Untitled patch'), instrument,
    attack: clamp(raw.attack, .001, 4, defaults.attack), release: clamp(raw.release, .05, 8, defaults.release), brightness: clamp(raw.brightness, 0, 1, defaults.brightness),
    ...(instrument === 'synth' ? { synth: readPatch(raw.synth) } : {}), ...(instrument === 'fm' ? { fm: readFmPatch(raw.fm) } : {}) }
}
export function readKitFile(value: unknown): KitFile {
  const raw = record(value)
  return { name: nameOf(raw.name, 'Untitled kit'), kit: readKit(raw.kit) }
}
export const readSongFile = (value: unknown): SongFile => readPreset(value)
export const READERS = { songs: readSongFile, patches: readPatchFile, kits: readKitFile } as const

/** A file name from a name: lower case, words joined by hyphens. */
export function fileName(name: string) {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '')
  return `${slug || 'untitled'}.json`
}
export { isMusicFileName } from './musicNames.ts'

/** A track's sound as a patch file, to save to the library. */
export function patchOf(track: Track, name: string): PatchFile {
  return readPatchFile({ name, instrument: track.instrument, attack: track.attack, release: track.release, brightness: track.brightness, synth: track.synth, fm: track.fm })
}
/** Load a library patch onto a track: its instrument and a copy of its settings. The notes and mixer stay. */
export function withPatch(track: Track, patch: PatchFile): Track {
  const { name, instrument, attack, release, brightness, synth, fm } = readPatchFile(patch), next: Track = { ...track, instrument, attack, release, brightness, patch: name }
  if (synth) next.synth = synth
  if (fm) next.fm = fm
  delete next.kit
  return next
}
export function withKit(track: Track, kit: KitFile): Track {
  const next: Track = { ...track, instrument: 'drums', ...INSTRUMENT_DEFAULTS.drums, kit: readKit(kit.kit), patch: kit.name }
  delete next.synth
  return next
}
/** Whether a track's sound differs from the library patch or kit it was loaded from. */
export function edited(track: Track, library: Library) {
  if (!track.patch) return false
  if (track.instrument === 'drums') {
    const kit = library.kits.find(k => k.data.name === track.patch)
    return !kit || JSON.stringify(kit.data.kit) !== JSON.stringify(readKit(track.kit))
  }
  const patch = library.patches.find(p => p.data.name === track.patch)
  return !patch || JSON.stringify(patchOf(track, patch.data.name)) !== JSON.stringify(patch.data)
}

/** The sounds a new song's eight tracks start with, by library name: any that are missing keep the defaults. */
const NEW_SONG_SOUNDS: readonly [string, string][] = [
  ['Bass', 'Fat bass'], ['Lead', 'Lead'], ['Strings', 'Strings'], ['Keys', 'Electric piano'],
  ['Pluck', 'Pluck'], ['Bells', 'Glass bell'], ['Drums', 'Standard'], ['Pad', 'Soft pad'],
]
/** A new song: eight empty tracks with sounds from the library, and the generative parts all off. */
export function newSong(library: Library, name = 'Untitled song'): SongFile {
  const parts = structuredClone(DEFAULT_PRESET.parts)
  for (const part of Object.values(parts)) part.level = 0
  const tracks = NEW_SONG_SOUNDS.map(([trackName, sound]) => {
    const kit = library.kits.find(k => k.data.name === sound), patch = library.patches.find(p => p.data.name === sound)
    const base = newTrack(trackName, kit ? 'drums' : 'synth')
    return kit ? withKit(base, kit.data) : patch ? withPatch(base, patch.data) : base
  })
  return readPreset({ ...DEFAULT_PRESET, name, seed: 1, tempo: 100, root: 48, scale: 'minor', parts, tracks })
}
