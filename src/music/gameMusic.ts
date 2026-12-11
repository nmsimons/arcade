// A game's music (docs/music.md): songs from the music library, played by the music synth on a channel of their own
// in the game's audio context, for as long as the game keeps it. The game's own sound effects never touch it: pausing
// turns it down, an ending fades it out, and under water it is dulled. Another song crossfades in once it has loaded.
// Losing the focus (another tab or window) stops it; it starts again from the top on return. Games hold it through a
// MusicChannel (musicChannel.ts), which loads this file, and the synth with it, only once audio unlocks.
import { MusicEngine } from './musicEngine.ts'
import { LIBRARY_DIRECTORY, readSongFile } from './musicLibrary.ts'
import type { SongFile } from './musicLibrary.ts'

/** The music's level at full volume, unless a game sets its own (`MusicOptions.level`). Tuned under L.A.B.'s sound:
 * its effects at their loudest sit near -40 dBFS (a coin, a switch) to -48 (a footstep). L.A.B.'s game song, main
 * theme, renders near -25 dBFS RMS on its own, so this puts it near -42, just under a coin (raised from .02 on
 * December 9, when it was too quiet to follow). Demo songs mixed near -13 would come out near -30, over the effects.
 * The player turns it down from the pause menu (musicSettings.ts). */
export const MUSIC_LEVEL = .14
/** How loud the music is on each kind of screen, as a share of the music's level: the game being played, a pause (or
 * a menu over the game), and an ending or anything else the music should fade out under. */
export type MusicMood = 'playing' | 'paused' | 'ending'
const MOOD_LEVEL: Record<MusicMood, number> = { playing: 1, paused: .3, ending: 0 }
const MOOD_FADE: Record<MusicMood, number> = { playing: 1.5, paused: .5, ending: 3 }
/** The music fades in this long once the song arrives, after the first key press or click. */
const FADE_IN = 4
/** One song gives way to the next over this long (a change of level in L.A.B.): the old fading out as the new fades in. */
export const CROSSFADE = 3
/** Losing the focus fades the music out this fast, then stops it. */
const AWAY_FADE = .4
/** A change of the player's volume settles this fast. */
const VOLUME_FADE = .2
const TICK_MS = 25

/** Where a song in the library loads from, under the site's base URL. */
export const songUrl = (base: string, file: string) => `${base}${LIBRARY_DIRECTORY}/songs/${file}`

/** A song playing: its engine, and its own fade into the music channel, for crossfading. */
interface Deck { file: string; engine: MusicEngine; fade: GainNode }

export interface MusicOptions {
  /** The music's level at full volume (default `MUSIC_LEVEL`): set it under the game's own sound. */
  level?: number
  load?: typeof fetch
}

export class GameMusic {
  private readonly ctx: BaseAudioContext
  private readonly channel: GainNode
  private readonly base: string
  private readonly load: typeof fetch
  private readonly level: number
  /** The song playing, and those fading out after a change of song. */
  private deck: Deck | null = null
  private readonly leaving = new Map<Deck, ReturnType<typeof setTimeout>>()
  /** The song asked for last (null for none), and a count of asks, so a slow load cannot win over a later ask. */
  private wanted: string | null | undefined
  private asks = 0
  /** Songs loaded this session: going back to a song (a level's, in L.A.B.) plays it without loading it again. */
  private readonly songs = new Map<string, Promise<SongFile | null>>()
  private readonly timer: ReturnType<typeof setInterval>
  private stopping: ReturnType<typeof setTimeout> | null = null
  private mood: MusicMood = 'playing'
  private underwater = false
  /** The player's volume from the pause menu (musicSettings.ts `musicGain`): a share of the level, 0 when muted. */
  private volume = 1
  /** The tab is hidden or another window has the focus: the music stops, and starts again from the top on return. */
  private away = false
  private disposed = false

  /** `base` is the site's base URL, which the library is under; `song` is the first song to play, a file in
   * public/music/songs, or null for none yet. */
  constructor(ctx: BaseAudioContext, base: string, song: string | null, { level = MUSIC_LEVEL, load = fetch }: MusicOptions = {}) {
    this.ctx = ctx; this.base = base; this.load = load; this.level = level
    this.channel = ctx.createGain(); this.channel.gain.value = 0; this.channel.connect(ctx.destination)
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.focus); window.addEventListener('focus', this.focus)
      document.addEventListener('visibilitychange', this.focus)
      this.away = document.hidden || !document.hasFocus()
    }
    this.timer = setInterval(() => this.deck?.engine.tick(), TICK_MS)
    this.setSong(song)
  }

  /** Play this song (a file in public/music/songs), or none. A different one crossfades in once it has loaded; one
   * that is missing or broken leaves the music as it was. */
  setSong(file: string | null) {
    if (file === this.wanted) return
    this.wanted = file
    const ask = ++this.asks
    if (file === null) { this.retire(CROSSFADE); return }
    if (file === this.deck?.file) return
    void this.loadSong(file).then(song => {
      if (!song || this.disposed || ask !== this.asks) return
      const first = !this.deck && !this.leaving.size
      this.retire(CROSSFADE)
      const fade = this.ctx.createGain(); fade.gain.value = 0; fade.connect(this.channel)
      const engine = new MusicEngine(this.ctx, song, fade)
      engine.setUnderwater(this.underwater, 0)
      this.deck = { file, engine, fade }
      if (!this.away) this.start(first ? FADE_IN : CROSSFADE)
    })
  }

  /** Until a song has loaded and started, the game plays without music. A missing or broken file leaves it so. */
  private loadSong(file: string) {
    let song = this.songs.get(file)
    if (!song) {
      song = (async () => {
        try {
          // Called on its own: the browser's fetch refuses to run as a method of anything but the window.
          const { load } = this, response = await load(songUrl(this.base, file))
          return response.ok ? readSongFile(await response.json()) : null
        } catch { return null /* Music is optional: the game plays on without it. */ }
      })()
      this.songs.set(file, song)
      // A file that would not load may be there next time (saved from the music studio meanwhile).
      void song.then(loaded => { if (!loaded) this.songs.delete(file) })
    }
    return song
  }

  /** The song playing fades out over `seconds`, then goes. */
  private retire(seconds: number) {
    const deck = this.deck
    if (!deck) return
    this.deck = null
    const now = this.ctx.currentTime
    deck.fade.gain.cancelScheduledValues(now); deck.fade.gain.setTargetAtTime(0, now, seconds / 4)
    deck.engine.stop(seconds)
    this.leaving.set(deck, setTimeout(() => this.drop(deck), (seconds + .5) * 1000))
  }

  private drop(deck: Deck) {
    clearTimeout(this.leaving.get(deck)); this.leaving.delete(deck)
    deck.engine.dispose(); deck.fade.disconnect()
  }

  private start(seconds = FADE_IN) {
    const deck = this.deck
    if (!deck || deck.engine.playing) return
    const now = this.ctx.currentTime
    deck.engine.start(now + .1, seconds)
    deck.fade.gain.cancelScheduledValues(now); deck.fade.gain.setTargetAtTime(1, now, seconds / 4)
    this.fade(FADE_IN); deck.engine.tick()
  }

  private readonly focus = () => {
    const away = document.hidden || !document.hasFocus()
    if (away === this.away) return
    this.away = away
    if (this.stopping !== null) { clearTimeout(this.stopping); this.stopping = null }
    if (!away) { if (this.deck?.engine.playing) this.fade(MOOD_FADE[this.mood]); else this.start(); return }
    // Out quickly, then the transport stops, so nothing plays (or costs anything) while away. A song already on its
    // way out goes now.
    this.fade(AWAY_FADE)
    for (const deck of [...this.leaving.keys()]) this.drop(deck)
    this.stopping = setTimeout(() => { this.stopping = null; if (this.away) this.deck?.engine.stop(.05) }, AWAY_FADE * 1000)
  }

  private fade(seconds: number) {
    if (!this.deck) return
    const now = this.ctx.currentTime, gain = this.channel.gain
    gain.cancelScheduledValues(now); gain.setTargetAtTime(this.away ? 0 : this.level * MOOD_LEVEL[this.mood] * this.volume, now, seconds / 4)
  }

  get playing() { return !!this.deck?.engine.playing }
  /** The song playing, or fading in: a file in public/music/songs. */
  get song() { return this.deck?.file ?? null }

  setMood(mood: MusicMood) {
    if (mood === this.mood) return
    this.mood = mood; this.fade(MOOD_FADE[mood])
  }

  /** The player's volume, 0 (muted) to 1: changes follow the slider quickly. */
  setVolume(volume: number) {
    if (volume === this.volume) return
    this.volume = volume; this.fade(VOLUME_FADE)
  }

  setUnderwater(on: boolean) {
    if (on === this.underwater) return
    this.underwater = on; this.deck?.engine.setUnderwater(on)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    clearInterval(this.timer)
    if (this.stopping !== null) clearTimeout(this.stopping)
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.focus); window.removeEventListener('focus', this.focus)
      document.removeEventListener('visibilitychange', this.focus)
    }
    for (const deck of [...this.leaving.keys()]) this.drop(deck)
    if (this.deck) { this.deck.engine.dispose(); this.deck.fade.disconnect(); this.deck = null }
    this.channel.disconnect()
  }
}
