// The player's music setting (docs/music.md): a volume and a mute, from a game's pause menu. Each game keeps its own,
// on this device, apart from the synth, so the game reads it without loading the music.

/** Where a game keeps the setting, as JSON: `{ "volume": 0.7, "muted": false }`. L.A.B.'s is `jumping:music`. */
export const musicSettingsKey = (game: string) => `${game}:music`
/** The volume slider's steps: 0 to 100% in tens. */
const MUSIC_VOLUME_STEPS = 10
export const MUSIC_VOLUME_STEP = 1 / MUSIC_VOLUME_STEPS

export interface MusicSettings {
  /** A share of the game's music level (gameMusic.ts `MUSIC_LEVEL`, or the game's own), 0 to 1. */
  volume: number
  /** Silent, keeping the volume for when the music comes back. */
  muted: boolean
}
export const DEFAULT_MUSIC_SETTINGS: MusicSettings = { volume: 1, muted: false }

/** A volume on the slider's steps, from 0 to 1; anything else is full volume. */
export const musicVolume = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(1, Math.max(0, value)) * MUSIC_VOLUME_STEPS) / MUSIC_VOLUME_STEPS : 1

/** The setting stored at a game's key, or the default when there is none or it cannot be read. */
export function readMusicSettings(text: string | null): MusicSettings {
  if (!text) return DEFAULT_MUSIC_SETTINGS
  try {
    const value = JSON.parse(text) as Partial<MusicSettings> | null
    if (!value || typeof value !== 'object') return DEFAULT_MUSIC_SETTINGS
    return { volume: musicVolume(value.volume), muted: value.muted === true }
  } catch { return DEFAULT_MUSIC_SETTINGS }
}

/** How loud the music plays for this setting, as a share of the game's music level. */
export const musicGain = (settings: MusicSettings) => settings.muted ? 0 : settings.volume

/** A game's setting from this device's storage (`musicSettingsKey`), or the default where storage is unavailable. */
export function loadMusicSettings(key: string): MusicSettings {
  try { return readMusicSettings(localStorage.getItem(key)) } catch { return DEFAULT_MUSIC_SETTINGS }
}
/** Keep a game's setting on this device. Without storage, it lasts for this visit. */
export function saveMusicSettings(key: string, settings: MusicSettings) {
  try { localStorage.setItem(key, JSON.stringify(settings)) } catch { /* Keep the choice for this visit. */ }
}
