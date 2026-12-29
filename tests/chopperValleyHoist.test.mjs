import assert from 'node:assert/strict'
import test from 'node:test'
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { searchAreas, searchRadius, searchStart } from '../src/games/chopperValley/backcountry.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { searchFootprint } from '../src/games/chopperValley/searchlight.ts'
import { chartRoute } from '../src/games/chopperValley/heldChart.ts'
import { rearPosition, rearSeat, riderFor, takeSeat } from '../src/games/chopperValley/boarding.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { neutral, hoverLever } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { jobGoal, jobHint, waypoint } from '../src/games/chopperValley/jobs.ts'
import { atLine, lineLength, pilotStation, rig } from '../src/games/chopperValley/rappel.ts'
import { rescueAction, rescueHint } from '../src/games/chopperValley/rescue.ts'
import { atWinch, winchSite } from '../src/games/chopperValley/rescueWinch.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { landings } from '../src/games/chopperValley/story/schema.ts'
import { firstMorning, startDay, stepDay, summerMorning } from '../src/games/chopperValley/workingDay.ts'

// Use authored pickup rules and real residents, even for combinations
// of client, injury and site that aren't on the summer roster.
function call(changes) {
  const terms = { ...story.missions.gate, ...changes }
  const f = startDay(firstMorning(), false, [{ id: 'gate', terms }])
  f.time = 3
  return f
}

function rescue(f) {
  const job = f.day.jobs.find(j => j.rescue)
  const r = job.rescue, p = f.pilot
  const person = f.staff.find(a => a.profile.id === r.id)
  const name = person.profile.name.split(' ')[0]
  function hover(dx, dy, side = 1, yaw = -Math.PI / 2, height = 24) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const x = person.x + dx - pilotStation.along * c + side * pilotStation.across * s
    const y = person.y + dy - pilotStation.along * s - side * pilotStation.across * c
    const z = person.z + height
    Object.assign(f, { x, y, z, yaw, grounded: false, rpm: 1, lever: hoverLever(f.riders.length),
      engine: engine(false), autoHover: true, hoverAnchor: { x, y }, steadyTime: 1 })
    Object.assign(p, { mode: 'seated', side, x, y, z, yaw, focus: 0 })
    stand(p)
  }
  function tick(n, walk = {}, controls = {}) {
    const input = { ...neutral(), walk: { x: 0, y: 0, climb: 0, across: 0, ...walk }, ...controls }
    for (let i = 0; i < n; i++) stepDay(f, input, 0)
    assert.ok(!f.crash && !f.fall && !f.stopped)
  }
  const press = key => tick(1, {}, { [key]: true })
  function until(check, walk, limit = 1500) {
    for (let i = 0; i < limit && !check(); i++) tick(1, walk)
    assert.ok(check(), 'Timed out at ' + [p.x, p.y, p.z, p.travel.mode, f.carry?.winch?.phase])
  }
  function descend() {
    tick(20)
    const line = rig(f)
    assert.ok(line)
    press('vehicle')
    assert.equal(p.rappel.side, line.side)
    until(() => p.mode === 'walking')
    until(() => p.travel.mode === 'ground', { climb: -1 })
    tick(32)
    assert.ok(atLine(f))
    return p.rappel
  }
  function lift() {
    assert.equal(rescueAction(f), 'Carry ' + name)
    press('action')
    assert.equal(f.carry?.person, person)
    until(() => !f.carry.move)
    assert.equal(waypoint(f).label, 'Hoist')
    assert.ok(!f.staff.includes(person))
  }
  function board() {
    const line = p.rappel
    assert.equal(atWinch(f).side, line.side)
    assert.ok(rescueHint(f, true).includes('Hoist ' + name))
    press('action')
    until(() => p.travel.mode === 'hoist')
    until(() => f.carry.winch.phase === 'board', { climb: 1 })
    assert.equal(p.rappel, line)
    assert.equal(f.carry.person, person)
    assert.ok(!riderFor(f, r.id))
    until(() => p.mode === 'seated')
    assert.equal(rearSeat(f, line.side).person, person)
    assert.equal(riderFor(f, r.id).assisted, true)
    assert.equal(r.stage, 'pickup')
    assert.equal(job.transport, 'helicopter')
    assert.ok(job.aboard && !job.paid && !f.carry && !p.rappel && f.autoHover)
    assert.equal(f.riders.filter(guest => guest.person === person).length, 1)
  }
  return { p, person, job, r, hover, tick, press, until, descend, lift, board }
}

test('medical calls can use either side of every surveyed pickup site', () => {
  // Route fixes also include sightseeing targets such as the mail train.
  for (const from of landings) {
    if (from === 'Riverside') continue
    for (const side of [-1, 1]) {
      const f = call({ from, side, client: side > 0 ? 'joy' : 'june' })
      const { hover, descend, lift, board } = rescue(f)
      hover(-1.35 * side, 0, side)
      assert.equal(descend().side, side, from)
      lift()
      board()
    }
  }
})

test('a blocked skid uses the clear side on the cliff and pier, keeping the same rope for the return', () => {
  for (const [start, yaw, walk] of [['cliff', -Math.PI / 2, { x: .35 }], ['arm', Math.PI, { y: -.35 }]]) {
    const f = practiceSession(start).flight
    const { p, job, hover, tick, until, descend, lift, board } = rescue(f)
    hover(0, 0, 1, yaw, 28)
    assert.match(jobHint(f, job, true), /left skid/)
    assert.equal(p.side, 1)
    const line = descend()
    assert.equal(line.side, -1)
    until(() => !!rescueAction(f), walk)
    tick(23)
    assert.doesNotMatch(jobHint(f, job), /rig both ropes|ashore/i)
    lift()
    assert.equal(atWinch(f), undefined)
    until(() => Math.hypot(p.x - line.x, p.y - line.y) < .6, { x: -(walk.x ?? 0), y: -(walk.y ?? 0) })
    tick(25)
    assert.equal(p.rappel, line)
    board()
  }
})

test('a solo clip-in offers the return trip even beside an injured passenger', () => {
  const f = practiceSession('hoist').flight
  const { p, job, r, descend, press, tick, until } = rescue(f)
  descend()
  press('vehicle')
  until(() => p.travel.mode === 'rappel')
  assert.match(jobHint(f, job), /Returning to the chopper/)
  tick(100, { climb: 1 })
  assert.match(jobHint(f, job), /Returning to the chopper/)
  until(() => p.mode === 'seated', { climb: 1 })
  assert.equal(r.stage, 'search')
  assert.match(jobHint(f, job), /Hoist Tom/)
})

test('other passengers leave the hoist seat clear without switching doors on a cancelled lift', () => {
  for (const seats of [[1], [-1, 1], [0, -1]]) {
    const f = practiceSession('ankle').flight, side = seats.at(-1)
    const { p, r, hover, press, until, descend, lift, board } = rescue(f)
    const riders = seats.map((seat, index) => {
      const id = index ? 'evie' : 'nate'
      const indexOfGuest = f.staff.findIndex(a => a.profile.id === id)
      assert.ok(indexOfGuest >= 0)
      const [person] = f.staff.splice(indexOfGuest, 1)
      const rider = { person, mode: 'riding', seat, side: seat || side, path: [], clock: 0, ground: 0, wait: 0 }
      takeSeat(f, rider)
      return rider
    })
    hover(-1.3, 0, side, 0, lineLength)
    descend()
    lift()
    press('interact')
    until(() => f.carry.winch.phase === 'clip')
    until(() => !f.carry.winch, { drop: true })
    assert.equal(p.travel.mode, 'ground')
    assert.deepEqual(riders.map(o => o.seat), seats)
    board()
    assert.equal(f.riders.length, seats.length + 1)
    assert.equal(new Set(f.riders.map(o => o.seat ?? o.side)).size, f.riders.length)
    assert.equal(riderFor(f, r.id).side, side)
    for (const rider of riders) assert.ok(f.riders.includes(rider) && !rider.slide && rider.side === -side)
  }
})

function leadFromMuster() {
  const f = call({ from: 'South muster' })
  const run = rescue(f)
  const { p, person, r, tick, press } = run
  Object.assign(p, { mode: 'walking', x: person.x - 1.27, y: person.y, z: person.z, yaw: 0, focus: 1 })
  stand(p)
  tick(5)
  press('interact')
  assert.equal(r.stage, 'guide')
  return { f, ...run }
}

test('a walking patient can switch directly from following the pilot to a hoist', () => {
  const { r, hover, descend, lift, board } = leadFromMuster()
  hover(-1.28, 0)
  descend()
  assert.equal(r.stage, 'guide')
  assert.equal(r.resting, undefined)
  lift()
  board()
})

test('the pilot can return for a patient set down away from the pickup and carry them back to the new line', () => {
  const { f, p, person, r, job, hover, tick, press, until, descend, lift, board } = leadFromMuster()
  const from = person.x
  press('carry')
  until(() => !f.carry.move)
  tick(253, { x: -.58 })
  tick(35)
  press('carry')
  until(() => !f.carry)
  assert.ok(r.resting && person.x < from - 8)
  hover(3.5, 0, 1, 0)
  assert.match(jobHint(f, job), /Hoist Joy/)
  const line = descend()
  until(() => !!rescueAction(f), { x: -.33 })
  tick(25)
  lift()
  assert.equal(waypoint(f).x, line.x)
  assert.equal(r.resting, undefined)
  until(() => !!atWinch(f), { x: .41 })
  tick(25)
  board()
})

test('a forest search with an injury supports the collar and still keeps the search location hidden', () => {
  const f = call({ from: 'Logging camp', type: 'woods', client: 'val', injury: { kind: 'head' } })
  const { job, hover, descend, lift, board } = rescue(f)
  hover(-1.28, 0, -1, Math.PI / 2)
  assert.match(jobHint(f, job), /Search northeast/)
  descend()
  lift()
  board()
  const unhurt = practiceSession('forest').flight
  const search = rescue(unhurt)
  search.hover(-1.28, 0)
  search.descend()
  search.press('carry')
  assert.equal(unhurt.carry, null)
  assert.equal(search.r.stage, 'search')
})

test('the pilot can see when the line falls short or the rear cabin is full before stepping out', () => {
  const f = practiceSession('hoist').flight
  const { p, job, person, hover, descend, press } = rescue(f)
  hover(-1.3, 0, 1, -Math.PI / 2, lineLength + 2)
  assert.match(jobHint(f, job), /2 m short/)
  assert.equal(winchSite(f, rig(f)), undefined)
  assert.equal(p.rappel, null)
  for (const side of [-1, 0, 1]) {
    const [guest] = f.staff.splice(f.staff.findIndex(a => a !== person), 1)
    takeSeat(f, { person: guest, mode: 'riding', side: side || 1, seat: side, path: [], clock: 0, ground: 0, wait: 0 })
  }
  hover(-1.3, 0)
  assert.match(jobHint(f, job), /Make room/)
  descend()
  assert.equal(atWinch(f), undefined)
  press('carry')
  assert.equal(f.carry, null)
  assert.ok(f.staff.includes(person))
})

test('Lou can be hoisted straight from the torch sighting without a ground search', () => {
  const f = practiceSession('two-whistles').flight
  const { r, hover, tick, press, descend, lift, board } = rescue(f)
  hover(38, 20, 1, -Math.PI / 2, 45)
  press('toggleLight')
  tick(100)
  assert.ok(!r.found && r.torch === undefined)
  hover(0, 20, 1, -Math.PI / 2, 45)
  tick(90)
  assert.ok(r.found && !r.answered)
  assert.equal(chartRoute(f).stops[0].name, 'Clearing')
  hover(-1.35, 0)
  descend()
  lift()
  board()
  assert.equal(chartRoute(f).index, 1)
})

test('a sweep in the southeast finds Paz only after her torch reply, then the pilot can hoist her out', () => {
  const f = practiceSession('two-flashes').flight
  const { job, r, person, tick, hover, descend, lift, board, press } = rescue(f)
  assert.equal(f.day.morning.number, 57)
  assert.ok(job.overnight && f.day.shift.alarm)
  assert.match(jobHint(f, job), /L .*Searchlight/)
  assert.equal(chartRoute(f).stops[0].name, 'Southeast woods')
  assert.equal(jobGoal(f, chartRoute(f).stops[0]), undefined)
  hover(0, 20, 1, -Math.PI / 2, 45)
  tick(24)
  assert.ok(!r.found && r.torch === undefined)
  hover(38, 20, 1, -Math.PI / 2, 45)
  press('toggleLight')
  tick(10)
  assert.ok(f.searchlight && !r.found && r.torch === undefined)
  const beam = searchFootprint(f)
  for (const wide of [false, true]) {
    const frame = framing(f, 0, 1280, 800, wide, false, 0)
    const projected = frame.project(beam.x, beam.y, f.ground(beam.x, beam.y))
    assert.ok(projected.y > 80 && projected.y < 660, 'beam centre should clear the flight instruments')
  }
  hover(0, 20, 1, -Math.PI / 2, 45)
  tick(3)
  assert.ok(r.torch > 0 && !r.found)
  const pool = searchFootprint(f)
  assert.ok(Math.hypot(pool.x - person.x, pool.y - person.y) < pool.radius)
  press('toggleLight')
  tick(190)
  assert.ok(r.found && !job.aboard && !job.paid)
  assert.equal(chartRoute(f).stops[0].name, 'Paz')
  assert.equal(jobGoal(f, chartRoute(f).stops[0]).site.x, person.x)
  hover(-1.35, 0)
  descend()
  lift()
  board()
  assert.equal(chartRoute(f).index, 1)
})

test('a low pass reveals the northern glade and Ray can be carried to a landed helicopter', () => {
  const f = practiceSession('orange-cross').flight
  const { job, r, p, person, tick, hover, press, until } = rescue(f)
  assert.equal(f.day.morning.number, 26)
  assert.equal(chartRoute(f).stops[0].name, 'North woods')
  hover(0, 0, 1, 0, 90)
  tick(6)
  assert.ok(!r.found)
  hover(0, 0)
  tick(6)
  assert.ok(r.found)
  assert.equal(chartRoute(f).stops[0].name, 'Ray')
  const x = person.x - 5, y = person.y
  Object.assign(f, { x, y, z: f.ground(x, y), yaw: -Math.PI/2, grounded: true, autoHover: false,
    hoverAnchor: null, engine: engine(true), rpm: 0, lever: 0, vz: 0 })
  Object.assign(p, { x: person.x - 1, y, z: f.ground(person.x - 1,y), mode: 'walking', yaw: 0 })
  stand(p, true)
  tick(5)
  assert.equal(rescueAction(f), 'Lead Ray back')
  press('carry')
  until(() => f.carry && !f.carry.move)
  const door = rearPosition(f, 1, 2.48, -2.28)
  Object.assign(p, { x: door.x, y: door.y, z: f.ground(door.x, door.y), yaw: -Math.PI })
  stand(p, true)
  press('interact')
  until(() => !!riderFor(f, r.id))
  assert.equal(riderFor(f, r.id).person, person)
  assert.ok(!job.paid && !f.crash && !f.rotorScrape)
})

test('every search glade is inside its circle and allows touchdown with the rotor turning', () => {
  for (const area of searchAreas) {
    const seen = new Set()
    for (let seed = 0; seed < 60 && seen.size < 3; seed++) {
      const spot = searchStart(area.name, 26, seed)
      if (seen.has(spot.x)) continue
      seen.add(spot.x)
      assert.ok(Math.hypot(spot.x - area.x, spot.y - area.y) < searchRadius)
      const morning = summerMorning(seed)
      morning.number = 26
      delete morning.season.plan
      const f = startDay(morning, false, [{ id: 'search', terms: {
        ...story.missions.gate, type: 'sar', from: area.name,
      } }])
      const person = f.staff.find(a => a.profile.id === f.day.jobs[0].rescue.id)
      assert.equal(person.x, spot.x)
      assert.equal(person.y, spot.y)
      const x = spot.x - 5, y = spot.y
      const z = f.ground(x, y) + .25
      Object.assign(f, { x, y, z, yaw: 0, grounded: false, rpm: 1, engine: engine(false), lever: .25, vz: -.65 })
      Object.assign(f.pilot, { x, y, z, mode: 'seated' })
      for (let i = 0; i < 100 && !f.grounded; i++) stepDay(f, neutral(), 0)
      assert.ok(f.grounded && !f.crash && !f.rotorScrape && !f.wet, area.name + ' at ' + x + ', ' + y)
    }
    assert.equal(seen.size, 3)
  }
})
