import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { devMusicMiddleware } from '../scripts/dev-music.ts'
import { LIBRARY_KINDS, READERS, edited, fileName, isMusicFileName, newSong, patchOf, withKit, withPatch } from '../src/music/musicLibrary.ts'
import { newTrack } from '../src/music/musicPreset.ts'

// The music studio's files (docs/music.md): songs, patches and kits in public/music, written only through the
// development server's music endpoint.
async function server(t) {
  const project = await mkdtemp(join(tmpdir(), 'music-files-'))
  const middleware = devMusicMiddleware(project), http = createServer((req, res) => middleware(req, res, () => { res.writeHead(404); res.end() }))
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  t.after(async () => { http.close(); await rm(project, { recursive: true, force: true }) })
  const url = `http://127.0.0.1:${http.address().port}/__arcade/music`
  const { token } = await (await fetch(url)).json()
  const call = async (body, headers = {}) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Arcade-Music-Token': token, ...headers }, body: JSON.stringify(body) })
    return { status: response.status, body: await response.json() }
  }
  return { project, call, url }
}

test('every file in the built-in music library reads back exactly as written', () => {
  const root = new URL('../public/music/', import.meta.url)
  let count = 0
  for (const kind of LIBRARY_KINDS) for (const file of readdirSync(new URL(`${kind}/`, root))) {
    assert.ok(isMusicFileName(file), `${kind}/${file} is not a music file name`)
    const data = JSON.parse(readFileSync(new URL(`${kind}/${file}`, root), 'utf8'))
    assert.deepEqual(READERS[kind](data), data, `${kind}/${file} is not complete and in range`)
    assert.equal(fileName(data.name), file, `${kind}/${file} is not named after “${data.name}”`)
    count++
  }
  assert.ok(count >= 20)
})

test('the music endpoint lists, writes, renames and deletes songs, patches and kits', async t => {
  const { project, call } = await server(t)
  assert.deepEqual((await call({ method: 'list' })).body, { songs: [], patches: [], kits: [] })
  const kit = await call({ method: 'write', kind: 'kits', data: { name: 'Big Room', kit: { kick: { pitch: -3, decay: 9 } } }, file: null })
  assert.equal(kit.status, 200); assert.equal(kit.body.file, 'big-room.json')
  assert.equal(kit.body.data.kit.kick.decay, 4, 'written as read: clamped and complete')
  const written = JSON.parse(await readFile(join(project, 'public/music/kits/big-room.json'), 'utf8'))
  assert.deepEqual(written, kit.body.data)
  // Renaming moves the file; a name another file has is refused unless replacing is asked for.
  const renamed = await call({ method: 'write', kind: 'kits', data: { ...kit.body.data, name: 'Small Room' }, file: 'big-room.json' })
  assert.equal(renamed.body.file, 'small-room.json')
  assert.deepEqual(await readdir(join(project, 'public/music/kits')), ['small-room.json'])
  await call({ method: 'write', kind: 'kits', data: { name: 'Big Room', kit: {} }, file: null })
  const clash = await call({ method: 'write', kind: 'kits', data: { name: 'Small room' }, file: 'big-room.json' })
  assert.equal(clash.status, 409)
  assert.equal((await call({ method: 'write', kind: 'kits', data: { name: 'Small room' }, file: 'big-room.json', overwrite: true })).status, 200)
  assert.deepEqual(await readdir(join(project, 'public/music/kits')), ['small-room.json'])
  const song = await call({ method: 'write', kind: 'songs', data: { name: 'First song', tempo: 120 }, file: null })
  assert.equal(song.body.data.tracks.length, 8)
  // Listing leaves out anything that is not a music file.
  await mkdir(join(project, 'public/music/patches'), { recursive: true })
  await writeFile(join(project, 'public/music/patches/notes.txt'), 'hello')
  await writeFile(join(project, 'public/music/patches/broken.json'), '{')
  const list = (await call({ method: 'list' })).body
  assert.deepEqual([list.songs.map(s => s.file), list.patches, list.kits.map(k => k.file)], [['first-song.json'], [], ['small-room.json']])
  await call({ method: 'delete', kind: 'songs', file: 'first-song.json' })
  assert.equal(existsSync(join(project, 'public/music/songs/first-song.json')), false)
})

test('the music endpoint refuses other paths, kinds, origins and sessions', async t => {
  const { call, url } = await server(t)
  assert.equal((await call({ method: 'delete', kind: 'songs', file: '../../package.json' })).status, 400)
  assert.equal((await call({ method: 'delete', kind: 'levels', file: 'a.json' })).status, 400)
  assert.equal((await call({ method: 'move' })).status, 400)
  assert.equal((await call({ method: 'list' }, { 'X-Arcade-Music-Token': 'guess' })).status, 403)
  assert.equal((await call({ method: 'list' }, { Origin: 'http://example.com' })).status, 403)
  assert.equal((await fetch(url, { method: 'PUT' })).status, 405)
})

test('a track loads a patch or kit as its own copy, and knows when it has been edited', () => {
  const library = {
    songs: [],
    patches: [{ file: 'warm.json', data: READERS.patches({ name: 'Warm', instrument: 'synth', synth: { cutoff: .2 } }) },
      { file: 'piano.json', data: READERS.patches({ name: 'Piano', instrument: 'keys', release: 1.2 }) }],
    kits: [{ file: 'dusty.json', data: READERS.kits({ name: 'Dusty', kit: { snare: { tone: .1 } } }) }],
  }
  const notes = [{ pitch: 60, start: 0, length: 4, velocity: .8 }]
  const synth = withPatch({ ...newTrack('A', 'bell'), notes, level: .3 }, library.patches[0].data)
  assert.equal(synth.instrument, 'synth'); assert.equal(synth.patch, 'Warm'); assert.equal(synth.synth.cutoff, .2)
  assert.deepEqual([synth.notes, synth.level], [notes, .3], 'the notes and mixer stay')
  assert.equal(edited(synth, library), false)
  assert.equal(edited({ ...synth, synth: { ...synth.synth, cutoff: .5 } }, library), true)
  assert.deepEqual(patchOf({ ...synth, synth: { ...synth.synth, cutoff: .5 } }, 'Warmer').synth.cutoff, .5)
  const fm = withPatch(synth, READERS.patches({ name: 'Glassy', instrument: 'fm', fm: { algorithm: 2, feedback: .4 } }))
  assert.equal(fm.instrument, 'fm'); assert.deepEqual([fm.fm.algorithm, fm.fm.feedback], [2, .4]); assert.equal(fm.synth.cutoff, .2, 'the synth patch is kept for switching back')
  assert.deepEqual(patchOf({ ...fm, fm: { ...fm.fm, chorus: 9 } }, 'Glassier').fm.chorus, 9)
  assert.equal(READERS.patches({ name: 'Plain', instrument: 'fm' }).fm.algorithm, 5, 'an FM patch file always carries its operators')
  const drums = withKit(synth, library.kits[0].data)
  assert.equal(drums.instrument, 'drums'); assert.equal(drums.synth, undefined); assert.equal(drums.kit.snare.tone, .1)
  assert.equal(edited(drums, library), false)
  assert.equal(edited({ ...drums, kit: { ...drums.kit, kick: { ...drums.kit.kick, pitch: 5 } } }, library), true)
  const song = newSong(library, 'Fresh')
  assert.equal(song.name, 'Fresh'); assert.equal(song.tracks.length, 8)
  assert.ok(song.tracks.every(t => !t.clips.length), 'a new song’s tracks start with empty slots')
  assert.ok(Object.values(song.parts).every(part => part.level === 0), 'the generative parts start off')
  assert.equal(fileName('  Lo-fi Kit #2 '), 'lo-fi-kit-2.json'); assert.equal(fileName('???'), 'untitled.json')
})
