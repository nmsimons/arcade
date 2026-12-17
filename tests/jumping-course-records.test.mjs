import assert from 'node:assert/strict'
import test from 'node:test'
import { BEST_TIME_KEY } from '../src/games/jumping/challenge.ts'
import { COMPLETION_KEY } from '../src/games/jumping/completion.ts'
import { createCourseRecords } from '../src/games/jumping/courseRecords.ts'
import { TRIALS_KEY } from '../src/games/jumping/trials.ts'

function session() {
  const slots = new Map(), blocked = new Set(), listeners = new Set()
  const storage = {
    getItem: key => slots.get(key) ?? null,
    setItem(key, value) {
      if (blocked.has(key)) throw new Error('No space')
      slots.set(key, value)
      for (const listener of listeners) listener()
    },
  }
  const records = createCourseRecords(storage, listener => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  })
  return { records, storage, blocked }
}

test('a finish publishes one consistent snapshot even when the best time cannot be saved', () => {
  const { records, storage, blocked } = session()
  blocked.add(BEST_TIME_KEY)
  const before = records.snapshot(), changes = []
  const stop = records.subscribe(() => changes.push(records.snapshot()))
  assert.equal(records.finish('one', true, 2), false)
  assert.equal(changes.length, 1)
  assert.equal(changes[0], records.snapshot())
  assert.equal(changes[0].best('one'), 2)
  assert.equal(changes[0].completed('one'), true)
  assert.equal(changes[0].unsaved, true)
  assert.equal(before.best('one'), null)
  assert.equal(before.completed('one'), false)
  assert.deepEqual(JSON.parse(storage.getItem(COMPLETION_KEY)), { one: true })
  blocked.clear()
  assert.equal(records.finish('one', true, 4), true)
  assert.deepEqual(JSON.parse(storage.getItem(BEST_TIME_KEY)), { one: 2 })
  assert.equal(changes.length, 2)
  assert.equal(changes[1].unsaved, false)
  assert.equal(changes[0].unsaved, true)
  stop()
})

test('a blocked completion does not prevent saving a grade and the next finish retries untimed passes', () => {
  const { records, storage, blocked } = session()
  blocked.add(COMPLETION_KEY)
  records.finish('untimed', true, null)
  records.finish('one', true, 0)
  assert.equal(records.snapshot().completed('untimed'), true)
  assert.deepEqual(JSON.parse(storage.getItem(BEST_TIME_KEY)), { one: 0 })
  blocked.clear()
  records.finish('two', true, -1)
  assert.deepEqual(JSON.parse(storage.getItem(COMPLETION_KEY)), { untimed: true, one: true, two: true })
  assert.equal(records.snapshot().unsaved, false)
  assert.equal(storage.getItem(TRIALS_KEY), null)
})

test('a faster external time wins over pending progress and a later clear removes persisted results', () => {
  const { records, storage, blocked } = session()
  blocked.add(BEST_TIME_KEY)
  records.finish('one', true, 2)
  blocked.clear()
  storage.setItem(BEST_TIME_KEY, JSON.stringify({ one: 1 }))
  assert.equal(records.snapshot().best('one'), 1)
  records.finish('two', true, 3)
  assert.equal(records.snapshot().best('one'), 1)
  storage.setItem(BEST_TIME_KEY, '{}')
  storage.setItem(COMPLETION_KEY, '{}')
  assert.equal(records.snapshot().best('one'), null)
  assert.equal(records.snapshot().completed('one'), false)
})

test('restart clears session-only best times and passes', () => {
  const { records, blocked } = session()
  blocked.add(BEST_TIME_KEY); blocked.add(COMPLETION_KEY)
  records.finish('one', true, 2)
  records.finish('untimed', true, null)
  records.reset()
  assert.equal(records.snapshot().unsaved, false)
  assert.equal(records.snapshot().best('one'), null)
  assert.equal(records.snapshot().completed('untimed'), false)
})

test('reading a full save repeatedly only decodes the slots whose contents changed', t => {
  const { records, storage } = session()
  const ids = Array.from({ length: 64 }, (_, i) => 'course-' + i)
  const save = (key, value) => storage.setItem(key, JSON.stringify(Object.fromEntries(ids.map(id => [id, value]))))
  save(BEST_TIME_KEY, 10)
  save(COMPLETION_KEY, true)
  save(TRIALS_KEY, {})
  const parse = t.mock.method(JSON, 'parse')
  for (const id of ids) {
    assert.equal(records.snapshot().best(id), 10)
    assert.equal(records.snapshot().completed(id), true)
    records.snapshot().trials(id)
  }
  assert.equal(parse.mock.callCount(), 3)
  save(BEST_TIME_KEY, 9)
  assert.equal(records.snapshot().best(ids[0]), 9)
  assert.equal(parse.mock.callCount(), 4)
})
