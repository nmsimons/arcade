// Where a game's music loads from (docs/music.md), from the page's address. Apart from the synth, so a game reads it
// on its first frame without loading the music.
import { isMusicFileName } from './musicNames.ts'

export interface MusicSource {
  /** The site's base URL, which the library is under, or null for no music. */
  base: string | null
  /** A song named in the address (`?music=urgent-theme.json`), for a game to play in place of its own. */
  song?: string
}

/** `?music=0` turns the music off. Automated browsers (Playwright) play without it, so tests of a game's other audio
 * hear only the game, unless `?music=1` or a song is named. */
export function readMusicSource(search: string, automated: boolean, base: string): MusicSource {
  const setting = new URLSearchParams(search).get('music'), song = setting !== null && isMusicFileName(setting) ? setting : undefined
  if (setting === '0' || automated && setting !== '1' && !song) return { base: null }
  return song ? { base, song } : { base }
}

/** This page's music source. */
export const musicSource = (): MusicSource => readMusicSource(window.location.search, navigator.webdriver, import.meta.env.BASE_URL)
