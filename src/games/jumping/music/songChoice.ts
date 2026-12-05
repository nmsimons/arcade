// Which song a level plays (docs/jumping-music.md). Apart from the synth and the library's readers, so a level can
// name a song, and the studio list one, without loading either.

/** A music file's name in public/music/<kind>: lower-case words joined by hyphens, ending in .json. */
export const isMusicFileName = (file: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(file) && file.length <= 70
/** The song a level plays when it names none, a file in public/music/songs. */
export const GAME_SONG = 'untitled-song.json'
/** A level's `music` that plays no music at all. Not a file name (no .json), so no song can take it. */
export const NO_MUSIC = 'none'
/** What a level's `music` may be: a song file's name, or `NO_MUSIC`. */
export const isLevelMusic = (value: unknown): value is string => typeof value === 'string' && (value === NO_MUSIC || isMusicFileName(value))
/** The song file a level plays, or null for none. */
export const levelSong = (music: string | undefined): string | null => music === NO_MUSIC ? null : music ?? GAME_SONG
