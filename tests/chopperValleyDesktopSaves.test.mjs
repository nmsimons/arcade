import assert from 'node:assert/strict'
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'

function fixture() {
  let data = JSON.stringify({ morning: summerMorning(7) })
  const writes = []
  const store = { getItem: () => data, setItem: (_, value) => { writes.push(value); data = value } }
  const session = summerSession(store)
  writes.length = 0
  let run
  for (let i = 0; i < 380 && !run; i++) session.tick(neutral(), 0, fn => { run = fn })
  assert.equal(typeof run, 'function')
  assert.equal(writes.length, 0)
  return { session, run, store, writes }
}

test('routine desktop saves run after a frame and retain the checkpoint on reload', () => {
  const { run, store, writes, session } = fixture()
  run()
  assert.equal(writes.length, 1)
  assert.equal(summerSession(store).flight.time, session.flight.time)
  run()
  assert.equal(writes.length, 1)
})

test('a light change or explicit pause saves immediately and supersedes a pending disk write', () => {
  for (const event of [false, true]) {
    const { run, writes, session } = fixture()
    if (event) session.tick({ ...neutral(), toggleLight: true }, 0, () => assert.fail('event deferred'))
    else session.save()
    assert.equal(writes.length, 1)
    run()
    assert.equal(writes.length, 1)
  }
})

test('a file changed during the pending task raises the normal save conflict', () => {
  const { run, store, session } = fixture()
  const other = JSON.stringify({ morning: summerMorning(8) })
  store.setItem(null, other)
  run()
  assert.equal(session.problem?.kind, 'conflict')
  assert.equal(store.getItem(), other)
})
