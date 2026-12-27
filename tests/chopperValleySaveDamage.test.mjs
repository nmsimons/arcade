import test from 'node:test'
import assert from 'node:assert/strict'
import { approach } from '../src/games/chopperValley/approaches.ts'
import { saveKey, summerSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { savedMornings } from '../src/games/chopperValley/savedDay.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { randomFrom } from './helpers/chopperValleySaves.mjs'

const starts = ['day', 'arrival', 'hoist', 'mine-chimney', 'dark-pier', 'last-watch', 'warm-rolls']

function storage(value = null) {
  const slots = new Map(value ? [[saveKey, value]] : [])
  return { slots, getItem: key => slots.get(key) ?? null, setItem: (key, data) => slots.set(key, data) }
}

function healthySave(name) {
  const store = storage()
  if (name === 'day') summerSession(store, undefined, summerMorning)
  else if (name === 'arrival') summerSession(store)
  else workingSession(store, () => approach(name).day.morning)
  const session = summerSession(store)
  if (name !== 'day' && name !== 'arrival') {
    const f = approach(name)
    Object.assign(session.flight, f)
    session.flight.riders = f.riders
  }
  for (let i = 0; i < 400; i++) session.tick(neutral(), 0)
  session.save()
  return store.getItem(saveKey)
}

const controls = (f, i) => f.pilot.mode === 'seated' ? neutral() : {
  ...neutral(), callPepper: i === 20, action: i % 50 === 7,
  walk: { x: i % 60 < 30 ? .6 : -.6, y: .2, jump: i === 90, across: 0, climb: 0 },
}

// The same steps as the game: retry once, walk down the list while the save
// is settling, then ask. The second click is always "Restart this morning".
function reopen(store) {
  let from, retried = false, clicks = 1
  for (;;) {
    const s = summerSession(store, from)
    try {
      for (let i = 0; i < 180; i++) s.tick(controls(s.flight, i), 0)
      s.save()
      const again = summerSession(store)
      for (let i = 0; i < 30; i++) again.tick(neutral(), 0)
      return { session: s, clicks }
    } catch (error) {
      const next = s.recovery
      from = next && s.point === 'live' && !retried ? 'live' : next
      retried ||= !!next
      if (!from) {
        clicks++
        from = 'morning'
      }
      if (clicks > 2) throw error
    }
  }
}

function fields(value, path = [], found = []) {
  if (value && typeof value === 'object') for (const key of Object.keys(value)) {
    // Three of a kind cover a list. The other sheep are the same sheep.
    if (Array.isArray(value) && Number(key) > 2) break
    found.push([...path, key])
    fields(value[key], [...path, key], found)
  }
  return found
}

const damages = {
  delete: (o, k) => delete o[k],
  null: (o, k) => { o[k] = null },
  text: (o, k) => { o[k] = 'x' },
  empty: (o, k) => { o[k] = Array.isArray(o[k]) ? [] : {} },
}

function damage(data, path, kind) {
  const save = JSON.parse(data)
  damages[kind](path.slice(0, -1).reduce((o, key) => o[key], save), path.at(-1))
  return JSON.stringify(save)
}

test('a missing boot side is restored before the pilot walks or the next autosave runs', () => {
  const data = healthySave('day')
  for (const side of [0, 1]) {
    const store = storage(damage(data, ['state', 'pilot', 'feet', side, 'side'], 'delete'))
    const { session } = reopen(store)
    assert.equal(session.point, 'live')
    assert.deepEqual(session.flight.pilot.feet.map(foot => foot.side), [-1, 1])
    assert.deepEqual(JSON.parse(store.getItem(saveKey)).state.pilot.feet.map(foot => foot.side), [-1, 1])
  }
})

test('damage to any one field of a save reaches the same summer in at most two clicks', () => {
  const random = randomFrom(60)
  let recovered = 0
  for (const name of starts) {
    const data = healthySave(name)
    const { morning: { number, season: { seed } } } = JSON.parse(data)
    const paths = fields(JSON.parse(data))
    for (let i = 0; i < 90; i++) {
      const path = paths[Math.floor(random() * paths.length)]
      const kind = Object.keys(damages)[Math.floor(random() * 4)]
      const label = `${name}: ${kind} ${path.join('.')}`
      const broken = damage(data, path, kind)
      const store = storage(broken)
      let result
      try {
        result = reopen(store)
      } catch (cause) {
        throw Error('Trapped by ' + label, { cause })
      }
      const { morning } = result.session.flight.day
      assert.equal(result.session.problem, undefined, label)
      assert.equal(morning.number, number, label)
      if (path.at(-1) !== 'seed' && path.join('.') !== 'morning.season') assert.equal(morning.season?.seed, seed, label)
      if (result.session.point !== 'live') {
        recovered++
        assert.equal(store.slots.get(saveKey + ':recovery'), broken, label + ': original bytes')
      }
    }
  }
  assert.ok(recovered > 20)
})

test('a shift that crashes as it opens goes back to the morning on its own and stays there', () => {
  const data = healthySave('day')
  for (const path of [['state', 'pilot', 'feet', 1], ['state', 'wildlife'], ['state', 'pilot', 'speed']]) {
    const store = storage(damage(data, path, 'text'))
    const { session, clicks } = reopen(store)
    assert.equal(clicks, 1, path.join('.'))
    assert.equal(session.point, 'morning')
    assert.match(session.warning, /morning/)
    assert.equal(summerSession(store).warning, '')
  }
})

test('a shift that crashes as it opens keeps the work paid before its safe stop', () => {
  const save = JSON.parse(healthySave('warm-rolls'))
  assert.equal(typeof save.stop, 'object')
  const paid = save.stop.day.earnings
  save.state.wildlife = null
  const { session, clicks } = reopen(storage(JSON.stringify(save)))
  assert.equal(clicks, 1)
  assert.equal(session.point, 'stop')
  assert.ok(paid > 0)
  assert.equal(session.flight.day.earnings, paid)
})

test('trouble after the first moments is left for the pilot to decide', () => {
  const session = summerSession(storage(healthySave('day')))
  assert.equal(session.recovery, 'morning')
  for (let i = 0; i < 130; i++) session.tick(neutral(), 0)
  assert.equal(session.recovery, undefined)
})

test('a pilot with no position is never written to the save', () => {
  const store = storage(healthySave('day'))
  const session = summerSession(store)
  const before = store.getItem(saveKey)
  session.flight.pilot.x = NaN
  assert.throws(() => session.tick(neutral(), 0), /place in the valley/)
  assert.equal(store.getItem(saveKey), before)
})

test('a damaged ledger is repaired from the shift with its photographs, on the title and in play', () => {
  const save = JSON.parse(healthySave('day'))
  save.morning.season.postcard = 'kept'
  delete save.morning.season.owing
  assert.equal(savedMornings(save)[0], undefined)
  const spare = savedMornings(save).find(Boolean)
  assert.equal(spare.number, save.morning.number)
  assert.equal(spare.season.postcard, 'kept')
  const session = summerSession(storage(JSON.stringify(save)))
  assert.equal(session.point, 'live')
  assert.match(session.warning, /Repaired/)
  assert.ok(session.flight.time > 5)
  assert.equal(session.flight.day.morning.season.seed, save.morning.season.seed)
})
