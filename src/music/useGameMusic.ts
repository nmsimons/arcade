import { useEffect, useState } from 'react'
import { MusicChannel } from './musicChannel'
import type { MusicControlsProps } from './MusicControls'
import { loadMusicSettings, musicGain, musicSettingsKey, saveMusicSettings, type MusicSettings } from './musicSettings'
import { musicSource } from './musicSource'

/**
 * A game's music (docs/music.md), for a game with one song: its channel, which the game attaches to its own audio
 * context once it has one and tells when it pauses, and the player's volume and mute for its pause menu, kept on this
 * device under `<game>:music`. `song` is the game's song, a file in public/music/songs, or null for none; a song named
 * in the address (`?music=urgent-theme.json`) plays in its place, to try one. `controls` is undefined while the game
 * plays no music, so the pause menu offers none.
 */
export function useGameMusic(game: string, song: string | null, level?: number) {
  const [source] = useState(musicSource)
  const playing = source.base === null ? null : source.song ?? song
  const [channel] = useState(() => new MusicChannel(source.base, playing, level))
  const [settings, setSettings] = useState<MusicSettings>(() => loadMusicSettings(musicSettingsKey(game)))
  useEffect(() => { channel.setSong(playing) }, [channel, playing])
  useEffect(() => { channel.setVolume(musicGain(settings)) }, [channel, settings])
  // Leaving the game stops its music, even where the game leaves its own audio context open.
  useEffect(() => () => channel.dispose(), [channel])
  const onChange = (next: MusicSettings) => { setSettings(next); saveMusicSettings(musicSettingsKey(game), next) }
  const controls: MusicControlsProps | undefined = playing === null ? undefined : { ...settings, onChange }
  return { channel, controls }
}
