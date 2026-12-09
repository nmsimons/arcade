import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_MUSIC_SETTINGS, musicGain, musicVolume, readMusicSettings } from '../src/games/jumping/music/musicSettings.ts'

test('the music setting reads back what the pause menu saved, on the slider\'s steps', () => {
  assert.deepEqual(readMusicSettings(JSON.stringify({ volume: .7, muted: true })), { volume: .7, muted: true })
  assert.deepEqual(readMusicSettings(JSON.stringify({ volume: .64 })), { volume: .6, muted: false })
  assert.equal(musicVolume(2), 1)
  assert.equal(musicVolume(-1), 0)
})

test('a missing or broken setting plays the music at full volume', () => {
  for (const text of [null, '', 'not json', 'null', '[]', JSON.stringify({ volume: 'loud', muted: 'yes' })]) {
    const settings = readMusicSettings(text)
    assert.equal(settings.volume, 1, String(text)); assert.equal(settings.muted, false, String(text))
  }
  assert.deepEqual(DEFAULT_MUSIC_SETTINGS, { volume: 1, muted: false })
})

test('muting silences the music and keeps its volume', () => {
  assert.equal(musicGain({ volume: .8, muted: true }), 0)
  assert.equal(musicGain({ volume: .8, muted: false }), .8)
})
