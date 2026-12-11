import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_MUSIC_SETTINGS, musicGain, musicVolume, readMusicSettings } from '../src/music/musicSettings.ts'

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

test('each game keeps its own setting, and L.A.B. keeps the key it always had', async () => {
  const { loadMusicSettings, musicSettingsKey, saveMusicSettings } = await import('../src/music/musicSettings.ts')
  assert.equal(musicSettingsKey('jumping'), 'jumping:music')
  assert.equal(musicSettingsKey('hard-vacuum'), 'hard-vacuum:music')
  const stored = new Map()
  globalThis.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }
  try {
    saveMusicSettings(musicSettingsKey('urban-fire'), { volume: .4, muted: true })
    assert.deepEqual(loadMusicSettings(musicSettingsKey('urban-fire')), { volume: .4, muted: true })
    assert.deepEqual(loadMusicSettings(musicSettingsKey('bumper-ball')), DEFAULT_MUSIC_SETTINGS)
    // Storage that refuses (a private window, a full disk): the default, and saving keeps the choice for the visit.
    globalThis.localStorage = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    assert.deepEqual(loadMusicSettings('jumping:music'), DEFAULT_MUSIC_SETTINGS)
    assert.doesNotThrow(() => saveMusicSettings('jumping:music', { volume: .5, muted: false }))
  } finally { delete globalThis.localStorage }
})

test('the address turns a game\'s music off or on, or names a song to try', async () => {
  const { readMusicSource } = await import('../src/music/musicSource.ts')
  assert.deepEqual(readMusicSource('', false, '/'), { base: '/' })
  assert.deepEqual(readMusicSource('?music=0', false, '/arcade/'), { base: null })
  // Automated browsers play without music unless asked.
  assert.deepEqual(readMusicSource('', true, '/'), { base: null })
  assert.deepEqual(readMusicSource('?music=1', true, '/'), { base: '/' })
  assert.deepEqual(readMusicSource('?music=urgent-theme.json', true, '/'), { base: '/', song: 'urgent-theme.json' })
  assert.deepEqual(readMusicSource('?level=2&music=main-theme.json', false, '/'), { base: '/', song: 'main-theme.json' })
  // Anything else is not a song: it is ignored, as before.
  for (const search of ['?music=../secret.json', '?music=Main Theme', '?music=yes']) {
    assert.deepEqual(readMusicSource(search, false, '/'), { base: '/' }, search)
    assert.deepEqual(readMusicSource(search, true, '/'), { base: null }, search)
  }
})
