import { cues } from '../src/games/chopperValley/story/cues.ts'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import {
  firstDraft, fountain, loadDraft, manuscript, readings, revise, scriptBlocks,
} from '../dev/chopper-valley/teleplay/manuscript.mjs'
import { comparison, rehearsal } from '../dev/chopper-valley/teleplay/review.mjs'
import { lookup, patchLines, problemWithLine, variableFor } from '../dev/chopper-valley/teleplay/gameLines.ts'
import { devStoryMiddleware } from '../scripts/dev-story.ts'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { money } from '../src/games/chopperValley/daybook.ts'
import { purchasePrice } from '../src/games/chopperValley/season.ts'
import { pilotName } from '../src/games/chopperValley/pilotName.ts'

const folder = new URL('../dev/chopper-valley/teleplay/', import.meta.url)
const read = path => readFile(new URL(path, folder), 'utf8')
const files = (await readdir(new URL('episodes/', folder))).filter(name => name.endsWith('.fountain')).sort()
const book = manuscript(await Promise.all(files.map(name => read('episodes/' + name))), await read('other-takes.fountain'))
const original = firstDraft()
const beat = key => book.lines.get('game-' + key)
const change = (draft, key, text) => revise(draft, beat(key), [{ ...beat(key).original, text }])

test('the season follows Blackwood’s calendar and exports clean teleplays in all four cuts', () => {
  assert.equal(book.episodes.length, 8)
  for (const winter of ['stay', 'north']) for (const aircraft of ['owner', 'dispatch']) {
    const draft = { ...original, aircraft, winter }
    const scenes = book.cut(draft)
    const days = scenes.map(scene => parseInt(scene.day))
    assert.deepEqual(days, days.toSorted((a, b) => a - b))
    assert.equal(days[0], 0)
    assert.equal(days.at(-1), winter === 'north' ? 60 : 63)
    const ids = scenes.map(scene => scene.id)
    for (const id of ['tin', 'breakfast', 'invitation', 'picture', 'bread', 'last-watch', 'roster']) assert.ok(ids.includes(id))
    assert.equal(ids.includes('keys'), aircraft === 'dispatch')
    assert.equal(ids.includes('title'), aircraft === 'owner')
    assert.equal(ids.includes('save-room'), winter === 'north')
    assert.equal(ids.includes('tuesday'), winter === 'stay')
    const output = fountain(book, draft)
    assert.equal(output.match(/END OF EPISODE/g).length, 8)
    assert.doesNotMatch(output, /\[\[|undefined|\{pilot\}|\{price\}/)
    for (const { number } of book.episodes) {
      const script = scriptBlocks(book, draft, number)
      assert.deepEqual(script.filter(b => b.type === 'act').map(b => b.text), ['TEASER', 'ACT ONE', 'ACT TWO', 'TAG'])
      assert.equal(script.find(b => b.type === 'slug').number, 1)
    }
  }
})

test('all linked speeches use real game keys, including the repeated lines on different branches', async () => {
  const game = new URL('../src/games/chopperValley/', import.meta.url)
  const sources = (await readdir(game)).filter(name => /\.tsx?$/.test(name))
  const code = (await Promise.all(sources.map(file => readFile(new URL(file, game), 'utf8')))).join('\n')
  const keys = Object.entries(dialogue).flatMap(([group, lines]) => Object.keys(lines).map(key => group + '.' + key))
  assert.deepEqual(new Set([...book.lines.values()].map(b => b.source).filter(Boolean)), new Set(keys.filter(id => !id.startsWith('incidental.'))))
  const spoken = new Set(Object.values(cues).flat(1).flatMap(line => line.keys))
  for (const id of keys) {
    assert.ok(spoken.has(id) || code.includes('dialogue.' + id), id)
    assert.equal(problemWithLine(id, lookup(dialogue, id)), undefined, id)
  }
  const edited = change(original, 'winter.closed', 'Last watch over?')
  for (const winter of ['stay', 'north']) assert.match(fountain(book, { ...edited, winter }, 8), /Last watch over\?/)
})

test('links after a game write only open supported temporary rehearsals', () => {
  const plays = new Set([...book.lines.values()].filter(b => b.source).map(b => rehearsal(b.source)?.[0]).filter(Boolean))
  assert.ok(plays.has('wedding') && plays.has('mina') && plays.has('winter'))
  assert.ok(plays.has('stars') && plays.has('sisters') && plays.has('supper') && plays.has('porch-swing'))
  assert.ok(plays.has('smoke-drill') && plays.has('new-map') && plays.has('wrong-smoke'))
  for (const name of plays) assert.ok(practiceSession(name)?.flight.day, name)
  assert.ok(practiceSession('stars').flight.day.shift.skywatch)
  assert.equal(practiceSession('supper').flight.day.morning.number, 63)
})

test('an older first episode draft follows a newly linked speech and a renumbered script-only line', () => {
  const line = beat('firstLook.how')
  const direction = book.scenes.get('tunnel').beats.find(b => b.original?.text === 'Well, don’t get too excited.')
  const prior = { ...original, revisions: {
    'tunnel.3': { before: line.original, after: [{ ...line.original, text: 'How did you know?' }] },
    'tunnel.5': { before: direction.original, after: [] },
  } }
  const reloaded = loadDraft(book, JSON.stringify(prior))
  assert.equal(readings(reloaded, line)[0].text, 'How did you know?')
  assert.deepEqual(readings(reloaded, direction), [])
  assert.throws(() => loadDraft(book, JSON.stringify({ ...original, revisions: { 'price.2': prior.revisions['tunnel.3'] } })), /changed in the master/)
})

test('backups preserve insertions and cuts on both branches and reject mismatched originals', () => {
  const a = beat('winter.room')
  const b = beat('winter.stay')
  const added = { cue: 'KIT', aside: 'over the radio', text: 'See you\non the ridge.', added: true }
  const draft = revise(revise(original, a, []), b, [b.original, added])
  const backup = loadDraft(book, JSON.stringify(draft))
  assert.deepEqual(backup, draft)
  assert.deepEqual(readings(backup, a), [])
  assert.match(fountain(book, backup, 8), /KIT\n\(over the radio\)\nSee you\non the ridge\./)
  assert.ok(!fountain(book, { ...backup, winter: 'north' }).includes(a.original.text))
  assert.deepEqual(revise(revise(backup, b, [b.original]), a, [a.original]), original)
  const stale = structuredClone(backup)
  stale.revisions[b.key].before.text = 'Some other line.'
  assert.throws(() => loadDraft(book, JSON.stringify(stale)), /changed in the master/)
  assert.throws(() => loadDraft(book, '{}'), /season one draft/)
})

// The dialogue file is deliberately editable. Simulate a clean checkout
// from the master instead of forcing the writer to keep the original words.
function cleanCopy() {
  const lines = structuredClone(dialogue)
  const variables = { pilot: pilotName, price: money(purchasePrice) }
  for (const { source, original } of book.lines.values()) {
    if (!source) continue
    const [group, key] = source.split('.')
    const token = variableFor(source)
    lines[group][key] = token ? original.text.replace(variables[token], '{' + token + '}') : original.text
  }
  return lines
}

test('review sends only matching speeches, keeps substitutions, and leaves external edits unchecked', () => {
  const live = cleanCopy()
  assert.deepEqual(comparison(book, original, live), { pending: [], skipped: [], inGame: 0 })
  let draft = change(original, 'arrival.price', 'The price is ' + money(purchasePrice) + '.')
  draft = change(draft, 'arrival.welcome', 'Morning, ' + pilotName + '.')
  const a = beat('winter.newGuy')
  const b = beat('mina.table')
  draft = revise(draft, a, [{ ...a.original, cue: 'KIT' }])
  draft = revise(draft, b, [{ ...b.original, text: 'Added speech', added: true }])
  draft = change(draft, 'cabin.board', 'This\nstays on the page.')
  const { pending, skipped } = comparison(book, draft, live)
  assert.deepEqual(skipped.map(s => s.key).sort(), ['cabin.board', 'mina.table', 'winter.newGuy'])
  assert.ok(pending.every(p => p.selected))
  const selected = Object.fromEntries(pending.map(p => [p.key, p.updated]))
  assert.deepEqual(selected, { 'arrival.price': 'The price is {price}.', 'arrival.welcome': 'Morning, {pilot}.' })
  const updated = patchLines(live, selected)
  assert.equal(comparison(book, draft, updated).inGame, 2)
  assert.equal(comparison(book, draft, updated).pending.length, 0)
  const revert = comparison(book, original, updated)
  assert.ok(revert.pending.every(p => !p.selected))
  assert.deepEqual(patchLines(updated, Object.fromEntries(revert.pending.map(p => [p.key, p.updated]))), live)
  assert.throws(() => patchLines(live, { 'dispatch.lastBoat': 'x'.repeat(201) }))
  assert.throws(() => patchLines(live, { 'wedding.three': '{pilot}' }))
  assert.throws(() => patchLines(live, { 'winter.stay': ' ' }))
  assert.throws(() => patchLines(live, { 'constructor.name': 'unknown' }))
})

test('the local dialogue endpoint applies one validated batch and rejects a stale second tab', async t => {
  const root = await mkdtemp(join(tmpdir(), 'blackwood-dialogue-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, 'src/games/chopperValley')
  const file = join(dir, 'dialogue.json')
  const lines = cleanCopy()
  await mkdir(dir, { recursive: true })
  await writeFile(file, JSON.stringify(lines))
  const handler = devStoryMiddleware(root)
  function request(body, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
        method: body ? 'POST' : 'GET', url: '/__arcade/blackwood-dialogue',
        socket: { remoteAddress: '127.0.0.1' },
        headers: { host: 'localhost:4210', origin: 'http://localhost:4210', 'content-type': 'application/json', ...headers },
      })
      let status
      handler(req, {
        writeHead: code => { status = code },
        end: data => resolve({ status, ...JSON.parse(data) }),
      }, reject)
    })
  }
  const current = await request()
  assert.deepEqual(current.dialogue, lines)
  const { token, revision } = current
  const session = { 'x-blackwood-session': token }
  const changes = { 'wedding.firstNight': 'On my first night in that tower…' }
  assert.equal((await request(null, { origin: 'https://example.org' })).status, 403)
  assert.equal((await request({ revision, changes })).status, 403)
  assert.equal((await request({ revision, changes: { ...changes, 'fake.quote': 'No' } }, session)).status, 400)
  assert.deepEqual(JSON.parse(await readFile(file)), lines)
  const writes = await Promise.all([changes, { 'mina.eddie': 'He kept my place.' }].map(changes =>
    request({ revision, changes }, session)))
  assert.deepEqual(writes.map(w => w.status).sort(), [200, 409])
  const saved = await request()
  assert.deepEqual(saved.dialogue, patchLines(lines, writes[0].status === 200 ? changes : { 'mina.eddie': 'He kept my place.' }))
  assert.equal(saved.revision, writes.find(w => w.status === 200).revision)
  assert.deepEqual(await readdir(dir), ['dialogue.json'])
})
