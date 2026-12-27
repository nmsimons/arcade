import assert from 'node:assert/strict'
import test from 'node:test'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { acceptOffer, checkBoard, settle } from '../src/games/chopperValley/daybook.ts'
import { checkJobs, jobSites, order, waitHere } from '../src/games/chopperValley/jobs.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { sistersAtCounter } from '../src/games/chopperValley/summerStories.ts'
import { exchange, stepExchanges } from '../src/games/chopperValley/exchanges.ts'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { updateParking } from '../src/games/chopperValley/parking.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { updateWildlife } from '../src/games/chopperValley/wildlife.ts'
import { ground } from '../src/games/chopperValley/valley.ts'

function shift(number, seed = 0) {
  const morning = summerMorning(seed)
  morning.number = number
  morning.season.keepsakes = { shears: true }
  morning.season.plan = summerPlan(morning.season, number)
  const store = {
    value: JSON.stringify({ morning }),
    getItem() { return this.value },
    setItem(_, value) { this.value = value },
  }
  let session = summerSession(store)
  let f = session.flight
  f.time = 3
  checkBoard(f.day, f.time)
  const person = id => f.staff.find(a => a.profile.id === id)
  const booking = key => f.day.jobs.find(j => j.id === key)
  function accept(key) {
    const job = booking(key)
    assert.ok(acceptOffer(f.day, job, f.time), key)
    return job
  }
  // Start at the last step off the skids. The usual handoff, payment,
  // errands and appointments run from here, including across a save.
  function land(key) {
    const j = accept(key), task = order(j)
    j.aboard = true
    j.transport = 'helicopter'
    j.visits = task.sights?.length ?? 0
    const site = jobSites().find(p => p.name === task.to)
    for (const [i, id] of task.party.entries()) {
      waitHere(person(id), { x: site.x + 2, y: site.y - 2*i, z: site.z }, 0, 'Stepping clear')
    }
    checkJobs(f)
    assert.ok(j.paid)
  }
  function pay(key) {
    const j = accept(key)
    settle(f.day, j, order(j).fare, f.time, j.id)
    assert.ok(j.paid)
  }
  function walk(seconds, check) {
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      f.time += dt
      if (f.parking.mask) updateParking(f, dt)
      updateStaff(f, dt)
      check?.(f)
    }
  }
  function reload(edit) {
    session.save()
    if (edit) {
      const save = JSON.parse(store.value)
      edit(save.state)
      store.value = JSON.stringify(save)
    }
    const time = f.time
    session = summerSession(store)
    assert.equal(session.warning, '')
    f = session.flight
    assert.equal(f.time, time)
  }
  const decline = id => assert.ok(session.board({ decline: f.day.jobs.indexOf(booking(id)) }))
  return { person, land, walk, reload, pay, decline, get f() { return f } }
}

test('turning down a climb gives Doug a new morning walk that survives a mid-stride save', () => {
  const s = shift(21, 2)
  s.decline('crag')
  s.reload()
  s.walk(30)
  const { x, y, trip } = s.person('doug')
  assert.ok(trip.next > 1 && trip.next < trip.path.length)
  assert.equal(trip.period, 'morning')
  s.reload()
  const back = s.person('doug')
  assert.deepEqual([back.x, back.y, back.trip.next], [x, y, trip.next])
  assert.equal(back.trip.path.length, trip.path.length)
  assert.equal(back.trip.path.at(-1).action, trip.path.at(-1).action)
  s.walk(3)
  assert.ok(Math.hypot(back.x - x, back.y - y) > 1)

  // The previous build kept his walking index but omitted these stops.
  s.reload(state => {
    const saved = state.staff.find(a => a.id === 'doug')
    delete saved.stops
    delete saved.trip.rerouted
  })
  s.walk(8)
  const old = s.person('doug').trip
  assert.ok(old.next <= old.path.length)
  assert.equal(s.f.day.jobs.find(j => j.id === 'crag').closed, 'declined')
})

test('a declined lift leaves Anita on the landing stage beside the launch', () => {
  const s = shift(35, 2)
  s.pay('bell-cabin')
  s.decline('ride-home')
  const check = () => {
    const a = s.person('anita')
    if (a.x < -1260 || a.y > 231) return
    assert.ok(Math.abs(a.x + 1253) < 1.1)
    assert.ok(Math.abs(a.z - 23.72) < .04)
  }
  s.walk(29, check)
  s.reload()
  s.walk(60, check)
  const a = s.person('anita')
  assert.equal(a.trip.next, a.trip.path.length)
  assert.match(a.trip.action, /launch/)
  assert.ok(Math.hypot(a.x + 1253, a.y - 219.2) < .1)
  assert.equal(s.f.day.jobs.find(j => j.id === 'ride-home').closed, 'unneeded')
})

test('Jo and June share their breakfast at camp if they miss the flight', () => {
  const s = shift(14)
  s.decline('two-rolls')
  s.walk(25)
  s.reload()
  s.walk(85)
  for (const id of ['jo', 'june']) {
    const a = s.person(id)
    assert.equal(a.trip.company, 'present')
    assert.equal(a.trip.motion, 'eat')
    assert.match(a.trip.path.at(-1).destination, /Canyon camp/)
  }
  assert.ok(!s.f.day.jobs[0].paid)
})

test('Hana surprises her sister at the bakery in town whichever job flies first', () => {
  for (const otherFirst of [false, true]) {
    const s = shift(49)
    if (otherFirst) {
      s.pay(s.f.day.jobs[1].id)
      s.walk(75)
    }
    assert.notEqual(s.person('june').trip.company, 'present')
    s.land('park-sisters')
    s.walk(26)
    s.reload()
    s.walk(70)
    assert.ok(sistersAtCounter(s.f))
    for (const id of ['hana', 'june']) {
      const a = s.person(id)
      assert.equal(a.trip.company, 'present')
      assert.match(a.trip.path.at(-1).destination, /June’s Bakery/)
    }
  }
})

test('June and Hana greet each other once, only if Jason is there and they can reach each other', () => {
  const f = practiceSession('sisters').flight
  const june = f.staff.find(a => a.profile.id === 'june')
  const { hana } = sistersAtCounter(f)
  const start = f.pilot.x
  f.pilot.x -= 9
  stepExchanges(f, neutral())
  assert.equal(exchange(f), undefined)
  f.pilot.x = start
  june.x += 1.8
  stepExchanges(f, neutral())
  assert.equal(exchange(f), undefined)
  june.x -= 1.8
  stepExchanges(f, neutral())
  assert.equal(exchange(f).text, 'June · ' + dialogue.oven.early)
  assert.equal(hana.elapsed, 0)
  assert.equal(june.trip.elapsed, 0)
  f.time = exchange(f).until
  stepExchanges(f, neutral())
  assert.equal(exchange(f).text, 'Hana · ' + dialogue.oven.here)
  f.time = exchange(f).until
  stepExchanges(f, neutral())
  stepExchanges(f, neutral())
  assert.equal(exchange(f), undefined)
})

test('on-foot previews open in the actual meeting, with the paid party clear of the helicopter', () => {
  for (const [name, id] of [['warm-rolls', 'two-rolls'], ['kestrels', 'kestrels'], ['sisters', 'park-sisters']]) {
    const s = practiceSession(name)
    const f = s.flight, guest = id => f.staff.find(a => a.profile.id === id)
    assert.equal(s.warning, '')
    assert.ok(f.day.jobs.find(j => j.id === id).paid)
    assert.equal(f.pilot.mode, 'walking')
    assert.equal(f.riders.length, 0)
    if (name === 'warm-rolls') {
      assert.ok(guest('june').y > f.pilot.y && guest('june').y < -4)
      assert.equal(workingPose(guest('june'), f.time).prop, 'basket')
    } else if (name === 'kestrels') {
      assert.ok(f.pilot.z > 20)
      assert.equal(workingPose(guest('lou'), f.time).prop, 'glasses')
    } else {
      assert.equal(f.rooms.name, 'Shop floor')
      assert.equal(guest('hana').trip.company, 'present')
    }
  }
})

test('Ray shows Willa the break in the fence after she checks in with Sal', () => {
  const s = shift(50)
  s.land('lost')
  s.walk(70)
  assert.notEqual(s.person('willa').trip.company, 'present')
  s.land('field-notes')
  s.walk(20)
  s.reload()
  s.walk(60)
  for (const id of ['ray', 'willa']) {
    const a = s.person(id)
    assert.equal(a.trip.company, 'present')
    assert.match(a.trip.path.at(-1).destination, /Riverside Hospital/)
  }
  assert.equal(workingPose(s.person('ray'), s.f.time).prop, 'map')
})

test('Art and Doug get to the right counter, and Miho gets all the way to the turbine', () => {
  for (const [day, first, key, id, host] of [[31, 'shears', 'ride-home', 'art', 'martin'], [46, 'ledge', 'one-star', 'doug', 'val']]) {
    const s = shift(day)
    s.pay(first)
    s.walk(60)
    s.land(key)
    let met = false
    s.walk(108, () => {
      const trip = s.person(id).trip
      if (trip.company === 'present' && trip.path[trip.next - 1].meet === host) met = true
    })
    assert.ok(met, key)
  }
  const s = shift(13)
  s.land('gauge-home')
  s.walk(65)
  const t = s.person('miho').trip
  assert.equal(t.next, t.path.length)
  assert.match(t.path.at(-1).destination, /Turbine/)
})

test('Mina, Robin, Sam and Bea actually run the trail, including after a reload', () => {
  for (const [day, key, seed, pair, seconds] of [
    [22, 'footing', 1, ['mina', 'robin'], 495],
    [22, 'switchbacks', 0, ['mina', 'robin'], 95],
    [36, 'photo-finish', 0, ['sam', 'bea'], 615],
  ]) {
    const s = shift(day, seed)
    s.land(key)
    s.walk(26)
    const positions = pair.map(id => s.person(id).x)
    s.reload()
    assert.deepEqual(pair.map(id => s.person(id).x), positions)
    const moving = new Set()
    s.walk(seconds, () => {
      if (moving.size === 2) return
      for (const id of pair) if (s.person(id).speed > 3) moving.add(id)
    })
    assert.equal(moving.size, 2)
    for (const id of pair) {
      const a = s.person(id)
      assert.equal(a.trip.next, a.trip.path.length, key + ' ' + id)
      if (key === 'switchbacks') assert.ok(a.z > 20)
      else if (id !== 'robin') assert.equal(a.trip.company, 'present', id)
    }
  }
})

test('Lou and Ed finish on the overlook and each follow a different bird', () => {
  const s = shift(31)
  s.land('kestrels')
  s.walk(140)
  const pair = () => s.f.wildlife.flocks.find(g => g.kestrels)
  const x = pair().birds[0].x
  s.reload()
  assert.equal(pair().birds[0].x, x)
  const ids = ['ed', 'lou']
  for (const id of ids) {
    assert.ok(s.person(id).z > 20)
    assert.equal(workingPose(s.person(id), s.f.time).prop, 'glasses')
  }
  s.walk(45, f => {
    updateWildlife(f, dt)
    for (const [i, b] of pair().birds.entries()) {
      const a = s.person(ids[i])
      assert.ok(b.z - ground(b.x, b.y) > 7)
      const bearing = Math.atan2(b.y - a.y, b.x - a.x)
      if (a.trip.facing != null) assert.ok(Math.cos(a.trip.facing - bearing) > .98)
    }
  })
  assert.ok(ids.every(id => s.person(id).trip.facing != null))
})
