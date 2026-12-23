import assert from 'node:assert/strict'
import test from 'node:test'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { checkFlying } from '../src/games/chopperValley/flyingRules.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { greeting } from '../src/games/chopperValley/greeting.ts'
import { people } from '../src/games/chopperValley/residents.ts'
import { checkRide, moods, sentiment, upset } from '../src/games/chopperValley/sentiment.ts'
import { afterWork } from '../src/games/chopperValley/story/runtime.ts'
import { voices, voiceRate } from '../src/games/chopperValley/voices.ts'
import { firstMorning, startDay, stepDay, tomorrow } from '../src/games/chopperValley/workingDay.ts'

const morning = () => startDay(firstMorning(), false, [])
const person = (f, id) => f.staff.find(a => a.profile.id === id)
function seat(f, id, truck = false) {
  const guest = person(f, id)
  f.staff.splice(f.staff.indexOf(guest), 1)
  f.riders.push({ person: guest, mode: 'riding', path: [], truck, side: f.rider ? -1 : 1, clock: 0, ground: 0, wait: 0 })
  return guest
}

test('every household reacts to a sustained low pass over its own home, including campers and flats', () => {
  for (const { id, home, visitor } of people) {
    const f = morning()
    const a = person(f, id)
    const { x, y, z = 0 } = home.lot ?? home
    Object.assign(f, { x, y, z: z + 26, grounded: false, time: 5 })
    for (let i = 0; i < 50; i++) checkFlying(f, false)
    f.z = z + 19
    for (let i = 0; i < 23; i++) checkFlying(f, false)
    assert.equal(sentiment(f, a), visitor ? 'awkward' : 'happy', id)
    checkFlying(f, false)
    assert.equal(sentiment(f, a), 'grumpy', id)
    a.injury = { kind: 'arm', side: 1 }
    assert.equal(sentiment(f, a), 'anxious', id)
    assert.equal(f.day.record.total, 0)
    const bystander = person(f, x > -500 ? 'ken' : 'bo')
    assert.equal(sentiment(f, bystander), 'happy')
  }
})

test('an emergency and a brief pass leave the next household undisturbed', () => {
  const f = morning()
  const fly = (id, n) => {
    const { x, y, z } = person(f, id).profile.home.lot
    Object.assign(f, { x, y, z: z + 12, grounded: false, time: 10 })
    for (let i = 0; i < n; ++i) checkFlying(f, false)
  }
  fly('ken', 24)
  fly('joy', 23)
  f.engine.stage = 'flameout'
  fly('joy', 60)
  f.engine.stage = 'running'
  fly('joy', 3)
  assert.equal(sentiment(f, person(f, 'ken')), 'grumpy')
  assert.equal(sentiment(f, person(f, 'joy')), 'happy')
  assert.equal(f.day.record.total, 0)
})

test('a night pass can still upset a resident at a height that is quiet by day, without a fine', () => {
  const f = morning()
  const ken = person(f, 'ken')
  const { x, y, z } = ken.profile.home.lot
  Object.assign(f, { x, y, z: z + 32, grounded: false, time: 100 })
  for (let i = 0; i < 60; i++) checkFlying(f, false)
  assert.equal(sentiment(f, ken), 'happy')
  f.day.dusk = 0
  for (let i = 0; i < 60; i++) checkFlying(f, false)
  assert.equal(sentiment(f, ken), 'grumpy')
  assert.equal(f.day.record.total, 0)
  assert.equal(f.day.record.advisory, '')
})

test('a rough arrival affects everyone in the aircraft, never someone left at base', () => {
  for (const vz of [-.44, -1.7, -2.6]) {
    const f = morning()
    Object.assign(f, { time: 3, rooms: undefined, z: .005, vz, lever: .5, rpm: 1, grounded: false })
    f.pilot.mode = 'seated'
    f.engine.stage = 'running'
    const guests = [seat(f, 'bo'), seat(f, 'lou')]
    stepDay(f, neutral(), 0)
    assert.equal(f.touchdown, f.time)
    assert.equal(sentiment(f, guests[0]), vz < -1.5 ? 'grumpy' : 'happy')
    assert.equal(sentiment(f, guests[1]), vz < -1.5 ? 'grumpy' : 'awkward')
    assert.equal(sentiment(f, person(f, 'kit')), 'happy')
  }
})

test('ordinary corrections settle, repeated jolts and sharp road impacts sour only an occupied ride', () => {
  for (const road of [true, false]) {
    const f = morning()
    const guest = seat(f, 'bo', road)
    f.grounded = road
    const move = (rough, ticks) => {
      f.rollRate = rough ? 1.35 : .15
      f.truck.speed = 8
      f.truck.spin = rough ? 1.3 : .14
      for (let i = 0; i < ticks; i++) checkRide(f, dt)
    }
    f.rider.mode = 'boarding'
    move(true, 100)
    f.rider.mode = 'riding'
    move(true, 18)
    move(false, 180)
    move(true, 18)
    assert.equal(sentiment(f, guest), 'happy')
    move(true, 20)
    assert.equal(sentiment(f, guest), 'grumpy')
  }
  const f = morning()
  const passenger = seat(f, 'lou', true)
  f.truck.speed = 8
  checkRide(f, dt)
  f.truck.speed = 2
  checkRide(f, dt)
  assert.equal(sentiment(f, passenger), 'grumpy')
})

test('a bad ride survives a reload, cools overnight and is forgotten the next morning without losing receipts', () => {
  let data = null
  const store = { getItem: () => data, setItem: (_, value) => { data = value } }
  const session = workingSession(store)
  const f = session.flight
  f.time = 4
  f.memories = afterWork(f.memories, 1, 'bo', 'spare-seat')
  upset(f, 'bo')
  upset(f, 'lou')
  assert.equal(f.day.morning.memories, undefined)
  session.save()
  const again = workingSession(store)
  assert.equal(again.resumed, true)
  const same = again.flight
  assert.equal(sentiment(same, person(same, 'bo')), 'grumpy')
  const day2 = startDay(tomorrow(same), false, [])
  for (const id of ['bo', 'lou']) assert.equal(sentiment(day2, person(day2, id)), 'cool')
  const day3 = startDay(tomorrow(day2), false, [])
  assert.equal(sentiment(day3, person(day3, 'bo')), 'happy')
  assert.equal(sentiment(day3, person(day3, 'lou')), 'awkward')
  assert.equal(day3.memories.bo.upset, undefined)
  assert.equal(day3.memories.bo.helped['spare-seat'], 1)
  upset(day2, 'bo')
  assert.equal(day2.day.morning.memories.bo.upset, 1)
  assert.equal(tomorrow(day2).memories.bo.upset, 2)
})

test('each mood has a distinct wordless reply, a pause between voices and a shorter repeat', () => {
  const signatures = new Set()
  for (const mood of Object.keys(moods)) {
    const g = greeting(mood, false, 5)
    const data = voices(g, 'kit')
    const reply = Math.round(g.reply * voiceRate)
    assert.ok(data.every(Number.isFinite))
    assert.ok(data.every(s => Math.abs(s) <= .11))
    assert.ok(data.subarray(0, reply).some(s => Math.abs(s) > .05))
    assert.ok(data.subarray(Math.ceil((.12 + g.hello) * voiceRate), reply).every(s => s === 0))
    assert.ok(data.subarray(reply).some(s => Math.abs(s) > .05))
    assert.ok(greeting(mood, true, 5).duration < g.duration)
    assert.notDeepEqual(data.subarray(reply), voices(g, 'bo').subarray(reply))
    signatures.add([g.reply, g.pitch, g.rise].join())
  }
  assert.equal(signatures.size, Object.keys(moods).length)
})
