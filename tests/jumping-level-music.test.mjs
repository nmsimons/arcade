import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { blankTrial, parseLevel } from '../src/games/jumping/level.ts'
import { GAME_SONG, NO_MUSIC, levelSong } from '../src/games/jumping/music/songChoice.ts'

// A level's `music` (docs/jumping-music.md): a song in public/music/songs, "none", or left out for the game's song.
const level = music => ({ ...blankTrial(), ...(music === undefined ? {} : { music }) })

test('a level names its song by file, or none, and plays the game song without one', () => {
  assert.equal(parseLevel(level()).music, undefined)
  assert.equal(levelSong(parseLevel(level()).music), GAME_SONG)
  assert.equal(parseLevel(level('synth-demo.json')).music, 'synth-demo.json')
  assert.equal(levelSong('synth-demo.json'), 'synth-demo.json')
  assert.equal(parseLevel(level(NO_MUSIC)).music, NO_MUSIC)
  assert.equal(levelSong(NO_MUSIC), null)
  const copy = parseLevel(JSON.parse(JSON.stringify(parseLevel(level('synth-demo.json')))))
  assert.equal(copy.music, 'synth-demo.json', 'it survives saving and loading')
})

test('a level music value that is not a song file name is refused', () => {
  for (const music of ['../secrets.json', 'Synth Demo.json', 'synth-demo', '', 'none.json.json/..', 5, null, {}])
    assert.throws(() => parseLevel(level(music)), `${JSON.stringify(music)} should be refused`)
})

test('every built-in level that names a song names one in the music library', () => {
  const root = new URL('../public/levels/jumping/', import.meta.url)
  // Every level file, facility areas included, not only the campaign's index.
  for (const file of readdirSync(root).filter(name => name.endsWith('.json') && name !== 'index.json')) {
    const { music } = JSON.parse(readFileSync(new URL(file, root), 'utf8'))
    const song = levelSong(music)
    if (song) assert.ok(existsSync(new URL(`../public/music/songs/${song}`, import.meta.url)), `${file} plays ${song}, which is not in public/music/songs`)
  }
})
