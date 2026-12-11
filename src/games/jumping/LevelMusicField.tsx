import { useEffect, useState } from 'react'
import { copyLevel } from './level'
import type { JumpLevel } from './level'
import { BuilderSelect } from './BuilderSelect'
import { listMusic } from '../../music/musicFiles'
import { GAME_SONG, NO_MUSIC } from './songChoice'

/** The song a level plays (docs/jumping-music.md): the game's song, another from the music library, or none.
 *  The studio is development-only, so the songs come from the dev server's music files. */
export function LevelMusicField({ level, onChange }: { level: JumpLevel; onChange: (level: JumpLevel) => void }) {
  const [songs, setSongs] = useState<{ file: string; name: string }[] | null>(null)
  useEffect(() => {
    let live = true
    listMusic().then(library => { if (live) setSongs(library.songs.map(entry => ({ file: entry.file, name: entry.data.name }))) })
      .catch(() => { if (live) setSongs([]) })
    return () => { live = false }
  }, [])
  const named = (file: string) => songs?.find(song => song.file === file)?.name ?? file
  const choice = level.music ?? ''
  const options = [
    // The game's song is saved by leaving the field out, so a level follows it if it changes.
    { value: '', label: `Game song · ${named(GAME_SONG)}` },
    ...(songs ?? []).map(song => ({ value: song.file, label: song.name })),
    // A song the level names that the library does not have (renamed or deleted) still shows, as missing.
    ...(choice && choice !== NO_MUSIC && songs && !songs.some(song => song.file === choice) ? [{ value: choice, label: `${choice} (missing)` }] : []),
    { value: NO_MUSIC, label: 'No music' },
  ]
  return <>
    <BuilderSelect label="Music" accessibleLabel="Level music" title="The song that plays in this level. Changing level crossfades to the next level's song."
      value={choice} options={options}
      onChange={music => {
        const next = copyLevel(level)
        if (music) next.music = music; else delete next.music
        onChange(next)
      }} />
    <p className="builder-hint">Make and edit songs in the arcade's music studio (/music). A missing song keeps whatever was playing.</p>
  </>
}
