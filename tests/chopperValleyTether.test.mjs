import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceSession, summerSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { firstMorning, summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { settleSummer } from '../src/games/chopperValley/season.ts'
import { bookings, firstBooking, jobs, jobSites, jobSite } from '../src/games/chopperValley/jobs.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { atGenerator, cargoHint, eyeHeight, hookHeight, slingTrim, stepCargo, tetherLength } from '../src/games/chopperValley/tether.ts'

function fly(session, frames, controls = {}) {
  const input = { ...neutral(), ...controls }
  for (let i = 0; i < frames; i++) session.tick(input, 0)
  assert.equal(session.flight.crash, null)
}
function rig(session) {
  const f = session.flight
  const q = f.cargo
  fly(session, 1, { toggleHover: true })
  fly(session, 40)
  fly(session, 1, { vehicle: true })
  fly(session, 340, { walk: { x: 0, y: 0, climb: -1 } })
  assert.equal(f.pilot.travel.mode, 'ground')
  assert.ok(atGenerator(f))
  assert.equal(q.line, null)
  const lowered = f.pilot.rappel.tether
  assert.ok(Math.abs(lowered.length - (f.z + hookHeight - q.z - eyeHeight)) < .01)
  fly(session, 1, { interact: true })
  assert.equal(q.line, lowered)
  fly(session, 30, { releaseCargo: true })
  assert.equal(q.line, lowered, 'release requires the cockpit')
  assert.ok(q.grounded)
  assert.equal(slingTrim(f), 0)
  assert.equal(q.x, q.from.x)
  assert.equal(q.y, q.from.y)
}

test('the hook travels to the lifting eye without a snap on an off-center pickup in a crosswind', () => {
  const s = practiceSession('tether')
  const f = s.flight, q = f.cargo
  f.y = q.y - 2.5
  const tick = controls => s.tick({ ...neutral(), ...controls }, 3)
  tick({ toggleHover: true })
  for (let i = 0; i < 40; i++) tick()
  tick({ vehicle: true })
  let previous
  for (let i = 0; i < 360; i++) {
    tick(atGenerator(f) ? { interact: true } : { walk: { x: 0, y: 0, climb: -1 } })
    const r = q.line ?? f.pilot.rappel?.tether
    if (!r || r.age < 2) continue
    const points = r.p.slice(0, r.n + 1)
    if (previous) points.forEach(([x, y, z], j) => {
      const a = previous[j]
      assert.ok(Math.hypot(x - a[0], y - a[1], z - a[2]) < .1)
    })
    previous = points.map(p => [...p])
  }
  assert.ok(q.line && q.grounded && f.autoHover)
  assert.deepEqual(previous.at(-1), [q.x, q.y, q.z + eyeHeight])
})

test('the clipped line stays clear of the bridle and settles while the pilot returns to the aircraft', () => {
  const s = practiceSession('tether')
  rig(s)
  const f = s.flight, q = f.cargo, r = q.line
  for (const [height, offset, wind] of [[5, 0, 0], [7, 3.9, -5], [9, 0, 4], [10.5, -3.8, 8]]) {
    Object.assign(f, { x: q.x + offset, y: q.y, z: q.z + height })
    for (let i = 0; i < 120; i++) {
      stepCargo(f, 1 / 60, wind)
      assert.ok(q.grounded && q.line === r)
      assert.deepEqual(r.p[0], [f.x, f.y, f.z + hookHeight])
      assert.deepEqual(r.p[r.n], [q.x, q.y, q.z + eyeHeight])
      for (let j = 1; j <= r.n; j++) {
        assert.ok(r.p[j][2] < r.p[j - 1][2], 'no folded links')
        if (i) assert.deepEqual(r.p[j], r.old[j], 'steady hover has no jitter')
      }
      assert.ok(r.length <= tetherLength && r.length >= height + hookHeight - eyeHeight - 1e-6)
    }
  }
})

function climb(session) {
  fly(session, 1, { vehicle: true })
  fly(session, 720, { walk: { x: 0, y: 0, climb: 1 } })
  assert.equal(session.flight.pilot.mode, 'seated')
  assert.ok(session.flight.autoHover)
  fly(session, 1, { toggleHover: true })
  fly(session, 90, { collectiveTarget: 0.73 })
  fly(session, 210, { collectiveTarget: 0.83 })
  assert.ok(session.flight.cargo.lifted)
  assert.ok(slingTrim(session.flight) > 0.09)
}

test('the mill job recurs, requires a rappel from a held hover and allows a retry after an early release', () => {
  const day = firstBooking('generator')
  assert.ok(bookings(day + 12).includes('generator'))
  assert.ok(!bookings(day + 1).includes('generator'))
  const s = practiceSession('tether')
  const f = s.flight
  assert.equal(jobSites()[jobSite(f)].name, 'Mill yard')
  Object.assign(f.pilot, { mode: 'walking', x: f.x + 1.8, z: 0 })
  fly(s, 1, { interact: true })
  assert.equal(f.cargo.line, null)
  const attempt = practiceSession('tether')
  rig(attempt)
  const a = attempt.flight
  fly(attempt, 1, { interact: true })
  fly(attempt, 700, { walk: { x: 0, y: 0, climb: 1 } })
  fly(attempt, 1, { releaseCargo: true })
  assert.equal(a.cargo.line, null)
  assert.equal(a.day.earnings, 0)
  assert.equal(jobSites()[jobSite(a)].name, 'Mill yard')
  fly(attempt, 1, { interact: true })
  fly(attempt, 340, { walk: { x: 0, y: 0, climb: -1 } })
  fly(attempt, 1, { interact: true })
  assert.ok(a.cargo.line)
})

test('attached slack, a swinging load and a free drop survive saves with no premature fare', () => {
  let value = JSON.stringify({ morning: { ...firstMorning(), number: firstBooking('generator') } })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const s = workingSession(store)
  s.board('open')
  assert.ok(s.board(s.flight.day.jobs.findIndex(job => job.id === 'generator')))
  const f = s.flight
  Object.assign(f, { ...f.cargo.from, time: 3, z: 9, rpm: 1, lever: 0.54, cushion: 0, engine: engine(false), grounded: false, steadyTime: 1 })
  Object.assign(f.pilot, { mode: 'seated', x: f.x, y: f.y, z: f.z, focus: 0 })
  f.rooms.update(f, 1 / 60)
  s.save()
  rig(s)
  // The pilot is still on the rope. Replaying the flight alone would
  // lose the newly accepted passenger or overwrite the suspended load.
  s.board('open')
  assert.ok(s.board(0))
  assert.ok(s.board(1))
  s.save()
  const rejoin = workingSession(store)
  assert.equal(rejoin.warning, '')
  assert.equal(rejoin.flight.day.selected, 1)
  assert.equal(rejoin.flight.day.jobs[0].offer, undefined)
  assert.deepEqual(rejoin.flight.cargo, f.cargo)
  climb(rejoin)
  fly(rejoin, 100, { right: 0.5, collectiveTarget: 0.69 })
  const ship = rejoin.flight
  const q = ship.cargo
  assert.ok(ship.x - q.x > 1)
  rejoin.save()
  const resume = workingSession(store)
  assert.deepEqual(resume.flight.cargo, q)
  for (const active of [resume, rejoin]) fly(active, 35)
  assert.deepEqual(resume.flight.cargo, q)
  const z = q.z, x = q.x
  fly(rejoin, 1, { releaseCargo: true })
  assert.equal(q.line, null)
  assert.ok(q.x > x && Math.abs(q.z - z) < 0.2)
  const dropped = workingSession(store)
  assert.deepEqual(dropped.flight.cargo, q)
  fly(dropped, 220)
  assert.equal(dropped.flight.day.earnings, 0)
  assert.equal(dropped.flight.cargo.x, q.from.x)
  assert.equal(dropped.flight.cargo.grounded, true)
})

// Fly the whole approach through the controls, including braking and descent.
function approach(s, x, y, z) {
  const f = s.flight
  const limit = (v, max) => Math.max(-max, Math.min(max, v))
  const ax = limit((x - f.x) * 0.26 - f.vx, 1.1) + 0.21 * f.vx
  const ay = limit((y - f.y) * 0.26 - f.vy, 1.1) + 0.21 * f.vy
  const c = Math.cos(f.yaw), sn = Math.sin(f.yaw)
  fly(s, 1, {
    forward: limit((c * ax + sn * ay) / 5.6, 0.45),
    right: limit((c * ay - sn * ax) / 5.6, 0.45),
    collectiveTarget: 0.637 + limit((z - f.z) * 0.041 - f.vz * 0.084, 0.23),
  })
}

test('a loaded flight out of Mill yard needs clearance for the swinging tether over the East field feeder', () => {
  for (const descend of [true, false]) {
    const s = practiceSession('tether')
    const f = s.flight, q = f.cargo
    rig(s)
    climb(s)
    fly(s, 180, { collectiveTarget: 0.64 })
    // Clear the trees first. Both passes keep the skids above the line.
    for (let i = 0; i < 1800 && q.line && f.y < 17; i++)
      approach(s, 110, 25, descend && f.y >= -26 ? 15 : 24.5)
    assert.equal(f.day.earnings, 0)
    if (descend) {
      assert.match(f.day.notice, /Tether struck a power line/)
      assert.equal(q.line, null)
      assert.ok(q.grounded && !q.delivered && q.x === q.from.x && q.y === q.from.y)
      assert.ok(f.z > f.impact.z + 5)
    } else {
      assert.ok(q.line && q.y > 12 && !q.grounded)
      assert.equal(f.impact, null)
    }
  }
})

for (const [date, kind, from, to, fact, crew] of [
  [29, 'return', 'Logging camp', 'Mill yard', 'motor', true],
  [29, 'return', 'Logging camp', 'Mill yard', 'motor'],
  [52, 'deck', 'Mill yard', 'North bank', 'bridge'],
]) test('rig, reload and fly the ' + kind + ' load all the way to ' + to + (crew ? ' with Eddie' : ''), () => {
  const morning = summerMorning(1)
  morning.number = date
  morning.season.plan = summerPlan(morning.season, date)
  let value = JSON.stringify({ morning })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const s = summerSession(store)
  s.board('open')
  const index = s.flight.day.jobs.findIndex(j => j.terms.lift === kind)
  assert.ok(s.board(index))
  const f = s.flight
  assert.equal(f.cargo.from.name, from)
  assert.equal(f.cargo.to.name, to)
  assert.ok(cargoHint(f, f.cargo).includes(from))
  Object.assign(f, { ...f.cargo.from, time: 3, z: 9, rpm: 1, lever: .54, cushion: 0, engine: engine(false), grounded: false, steadyTime: 1 })
  Object.assign(f.pilot, { mode: 'seated', x: f.x, y: f.y, z: f.z, focus: 0 })
  f.rooms.update(f, 1 / 60)
  s.save()
  if (crew) {
    fly(s, 1, { toggleHover: true })
    fly(s, 45)
    fly(s, 1, { releaseCargo: true })
    fly(s, 190)
    assert.ok(f.cargo.crewLine)
    assert.equal(f.cargo.line, null)
    assert.equal(f.staff.find(a => a.profile.id === 'eddie').trip.motion, 'work')
  } else rig(s)
  s.save()
  const next = summerSession(store)
  assert.equal(next.warning, '')
  const ship = next.flight, q = ship.cargo
  assert.equal(q.lift, kind)
  if (crew) {
    assert.ok(q.crewLine)
    fly(next, 300)
    assert.ok(q.line)
    assert.equal(ship.pilot.mode, 'seated')
    assert.equal(ship.staff.find(a => a.profile.id === 'eddie').trip.motion, 'signal')
    assert.equal(ship.day.shift.eddie.rigged, true)
    fly(next, 1, { toggleHover: true })
    fly(next, 90, { collectiveTarget: .73 })
    fly(next, 210, { collectiveTarget: .83 })
    assert.ok(q.lifted)
  } else climb(next)
  fly(next, 180, { collectiveTarget: .64 })
  assert.ok(cargoHint(ship, q).includes(to))
  assert.equal(settleSummer(ship.day, {}).keepsakes[fact], undefined)
  for (let i = 0; i < 16000 && !q.grounded; i++) {
    const near = Math.hypot(q.to.x - ship.x, q.to.y - ship.y) < 3
    approach(next, q.to.x, q.to.y, near ? q.to.z + 10.2 : date === 52 ? 109 : 45)
    assert.ok(q.line, ship.day.notice)
  }
  assert.ok(q.grounded)
  assert.equal(ship.day.earnings, 0)
  fly(next, 1, { releaseCargo: true })
  assert.ok(q.delivered)
  assert.equal(ship.day.earnings, ship.day.jobs[index].agreed)
  assert.equal(settleSummer(ship.day, {}).keepsakes[fact], true)
})

test('fly a suspended generator to camp, set down and release once from the cockpit', () => {
  const s = practiceSession('tether')
  const f = s.flight
  const q = f.cargo
  rig(s)
  climb(s)
  fly(s, 180, { collectiveTarget: 0.64 })
  assert.equal(jobSites()[jobSite(f)].name, 'Logging camp')
  for (let i = 0; i < 7200 && !q.grounded; i++) {
    const z = Math.hypot(q.to.x - f.x, q.to.y - f.y) < 3 ? 10.2 : 32
    approach(s, q.to.x, q.to.y, z)
    assert.ok(q.line)
    assert.ok(Math.hypot(q.x - f.x, q.y - f.y, q.z + eyeHeight - f.z - hookHeight) <= tetherLength + 1e-6)
  }
  assert.ok(q.grounded)
  assert.equal(f.day.earnings, 0)
  fly(s, 1, { releaseCargo: true })
  assert.ok(q.delivered)
  assert.equal(q.line, null)
  fly(s, 60, { releaseCargo: true })
  assert.equal(f.day.earnings, jobs.generator.fare)
  assert.equal(f.day.selected, -1)
  assert.equal(jobSite(f), -1)
  s.board('open')
  assert.ok(s.board(0))
  assert.equal(f.day.jobs[f.day.selected].id, 'tour')
})

test('Eddie waits for a request and backs out when the pilot breaks hover', () => {
  const s = practiceSession('eddie')
  const f = s.flight, q = f.cargo
  fly(s, 1, { toggleHover: true })
  fly(s, 90)
  assert.equal(q.crewLine, undefined)
  assert.match(cargoHint(f, q), /Eddie/)
  fly(s, 1, { releaseCargo: true })
  fly(s, 100)
  assert.ok(q.crewLine)
  fly(s, 1, { toggleHover: true })
  assert.equal(q.crewLine, undefined)
  assert.equal(q.line, null)
  assert.equal(f.day.shift.eddie, undefined)
  fly(s, 70, { collectiveTarget: .54 })
  fly(s, 1, { toggleHover: true })
  fly(s, 220)
  fly(s, 1, { releaseCargo: true })
  fly(s, 480)
  assert.ok(q.line)
  assert.equal(f.day.shift.eddie.rigged, true)
})
