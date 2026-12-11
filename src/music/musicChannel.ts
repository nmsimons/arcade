// A game's music channel (docs/music.md): what a game holds from its first frame, before audio unlocks. It keeps the
// song, mood, volume and under-water state the game asks for, and once the game has an audio context (`attach`), loads
// the synth (a separate chunk, so no game starts slower) and the song into it, on a channel of its own.
import type { GameMusic, MusicMood } from './gameMusic.ts'

export type { MusicMood }

export class MusicChannel {
  /** The site's base URL, to load songs from; null when the game plays no music (`?music=0`, an automated browser). */
  readonly base: string | null
  private readonly level: number | undefined
  private ctx: BaseAudioContext | null = null
  private music: GameMusic | null = null
  /** The context the synth is loading into, so it loads once. */
  private loading: BaseAudioContext | null = null
  private song: string | null
  private mood: MusicMood = 'playing'
  private volume = 1
  private underwater = false

  /** `song` is a file in public/music/songs, or null for none yet; `level` the music's level at full volume, under
   * the game's own sound (gameMusic.ts `MUSIC_LEVEL` if not given). */
  constructor(base: string | null, song: string | null, level?: number) {
    this.base = base; this.song = song; this.level = level
  }

  /** Whether the game plays music at all. */
  get hasMusic() { return this.base !== null }

  /** Play into this audio context, once the game has one. The synth and the song load as soon as there is a song to
   * play, so a game playing none loads neither. Attaching to another context (the game made a new one) starts the
   * music over in it; the same one again changes nothing. */
  attach(ctx: BaseAudioContext) {
    if (this.base === null || ctx === this.ctx) return
    this.music?.dispose(); this.music = null; this.ctx = ctx
    if (this.song !== null) this.load(ctx, this.base)
  }

  private load(ctx: BaseAudioContext, base: string) {
    if (this.loading === ctx) return
    this.loading = ctx
    void import('./gameMusic.ts').then(({ GameMusic }) => {
      if (this.ctx !== ctx) return
      this.music = new GameMusic(ctx, base, this.song, { level: this.level })
      this.music.setMood(this.mood); this.music.setUnderwater(this.underwater); this.music.setVolume(this.volume)
    }).catch(() => { /* Music is optional. */ })
  }

  /** The song to play, or null for none. A change crossfades once the new song has loaded. */
  setSong(file: string | null) {
    if (file === this.song) return
    this.song = file
    if (this.music) this.music.setSong(file)
    else if (file !== null && this.ctx && this.base !== null) this.load(this.ctx, this.base)
  }

  /** How loud the music is for the screen the game is on. */
  setMood(mood: MusicMood) { this.mood = mood; this.music?.setMood(mood) }

  /** The player's volume, 0 (muted) to 1 (musicSettings.ts `musicGain`). */
  setVolume(volume: number) { this.volume = volume; this.music?.setVolume(volume) }

  setUnderwater(on: boolean) { this.underwater = on; this.music?.setUnderwater(on) }

  /** Stop the music and let it go. What the game asked for is kept, so attaching again (React's development remount,
   * or a context the game made again) plays on from there. */
  dispose() { this.music?.dispose(); this.music = null; this.ctx = null; this.loading = null }
}
