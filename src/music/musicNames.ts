// Music file names (docs/music.md), apart from the synth and the library's readers, so a game or a level can name a
// song without loading either.

/** A music file's name in public/music/<kind>: lower-case words joined by hyphens, ending in .json. */
export const isMusicFileName = (file: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(file) && file.length <= 70
