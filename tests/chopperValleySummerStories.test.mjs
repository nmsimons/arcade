import test from 'node:test'
import assert from 'node:assert/strict'
import { startDay, summerMorning, tomorrow } from '../src/games/chopperValley/workingDay.ts'
import { exchange, stepExchanges } from '../src/games/chopperValley/exchanges.ts'
import { charterWindow } from '../src/games/chopperValley/summerCalendar.ts'
import { breakfastWaiting } from '../src/games/chopperValley/bakery.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { summerLetters } from '../src/games/chopperValley/summerStories.ts'
import { practiceSession, summerSession } from '../src/games/chopperValley/autosave.ts'
import { flash } from '../src/games/chopperValley/searchlight.ts'
import { exercises } from '../src/games/chopperValley/exercises.ts'
import { dt, hoverLever, neutral, step } from '../src/games/chopperValley/flight.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { chartRoute } from '../src/games/chopperValley/heldChart.ts'
import { checkJobs, jobHint, jobSite, jobSites, order, selectJob } from '../src/games/chopperValley/jobs.ts'
import { handleMark, leaveErrand, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { settleSummer } from '../src/games/chopperValley/season.ts'
import { bonus, cleanDayBonus, declineCost, settle, workShare } from '../src/games/chopperValley/daybook.ts'
import { checkRide } from '../src/games/chopperValley/sentiment.ts'
import { subjects } from '../src/games/chopperValley/aerial.ts'
import { landmarkHint, noteDirections, repeatDirections, unmarkedFlight } from '../src/games/chopperValley/landmarks.ts'
import { fieldView, hoseView } from '../src/games/chopperValley/view.ts'
import { nozzleAt, valveAt } from '../src/games/chopperValley/lumber.ts'
import { watchTime } from '../src/games/chopperValley/sawdust.ts'
import { oldRoutes, pencilledRoute, pierOffset } from '../src/games/chopperValley/oldCrossings.ts'
import { smokeSource, surveyAreas } from '../src/games/chopperValley/fieldSurvey.ts'
import { deck, footbridge, centreDeck, crossingState, timberMark } from '../src/games/chopperValley/footbridge.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { riverLevel } from '../src/games/chopperValley/canyon.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'

function morning(number, keepsakes = {}, seed = 7) {
  const m = summerMorning(seed)
  m.number = number
  m.season.keepsakes = keepsakes
  m.season.plan = summerPlan(m.season, number)
  return m
}

function open(m) {
  let value = JSON.stringify({ morning: m })
  const store = { getItem: () => value, setItem: (_, data) => { value = data } }
  const s = summerSession(store)
  s.flight.time = 3
  return { s, f: s.flight, restore: () => summerSession(store) }
}

function passengers(number, kind, seed = 7, extra) {
  const task = open(morning(number, {}, seed))
  const { s, f } = task
  const index = f.day.jobs.findIndex(j => j.terms.pass === kind || j.id === kind)
  s.board('open')
  if (extra) assert.ok(s.board({ order: extra, acceptRisk: true }))
  assert.ok(s.board(index))
  const job = f.day.jobs[index]
  for (const [i, id] of order(job).party.entries()) {
    const at = f.staff.findIndex(a => a.profile.id === id)
    assert.ok(at >= 0)
    const [person] = f.staff.splice(at, 1)
    leaveErrand(f, person)
    f.riders.push({ person, mode: 'riding', path: [], side: -1, seat: i ? -1 : 1, clock: 0, ground: 0, wait: 0 })
  }
  return { ...task, job }
}
function hover(f, { x, y, z }, yaw = 0) {
  Object.assign(f, { x, y, z, yaw, grounded: false, rpm: 1, autoHover: true, hoverAnchor: { x, y },
    steadyTime: 1, lever: hoverLever(f.riders.length), vx: 0, vy: 0, vz: 0, roll: 0, pitch: 0, yawRate: 0 })
  Object.assign(f.pilot, { x, y, z, yaw, mode: 'seated', focus: 0 })
  f.engine = engine(false)
  f.rooms.update(f, dt)
}
function holdView(f) {
  for (let i = 0; i < 105; i++) checkJobs(f)
}
const site = name => jobSites().find(p => p.name === name)
function pay(f, job) {
  settle(f.day, job, order(job).fare, 20, job.id)
  return settleSummer(f.day, {}).keepsakes
}

test('passing on a booking only puts unearned, still available pay at risk', () => {
  const { day } = startDay(morning(14))
  const [only] = day.jobs
  assert.deepEqual(declineCost(day, only), { share: workShare, bonus: cleanDayBonus })
  day.record.total = 500
  assert.deepEqual(declineCost(day, only), { share: workShare, bonus: 0 })
  const busy = startDay(morning(52)).day
  const [climb, river] = busy.jobs
  assert.deepEqual(declineCost(busy, climb), { share: 0, bonus: cleanDayBonus })
  climb.closed = 'declined'
  assert.deepEqual(declineCost(busy, river), { share: 0, bonus: 0 })
  const paid = startDay(morning(3)).day
  paid.jobs[1].paid = true
  assert.deepEqual(declineCost(paid, paid.jobs[0]), { share: 0, bonus: cleanDayBonus })
})

test('a missed outing leaves a pickup by another route and expires after the return', () => {
  for (const [date, pickup] of [[2, 4], [21, 23], [52, 56]]) {
    const { s, f, restore } = open(morning(date))
    s.board('open')
    assert.ok(s.board({ decline: f.day.jobs.findIndex(j => j.id === 'crag') }))
    const past = settleSummer(restore().flight.day, {}).keepsakes
    const key = pickup === 56 ? 'last-step' : 'return'
    const back = startDay(morning(pickup, past))
    const request = book => order(book.day.jobs.find(j => j.id === key)).request
    assert.match(request(back), pickup === 56 ? /walked in/ : /lighter rope/)
    assert.doesNotMatch(request(startDay(morning(pickup))), /walked in|lighter rope/)
    assert.equal(settleSummer(back.day, {}).keepsakes.walkIn, undefined)
  }
  for (const survey of ['channel', 'crossing', undefined]) {
    const { s, f } = open(morning(52, { survey }))
    s.board('open')
    assert.ok(s.board({ decline: f.day.jobs.findIndex(j => j.id === 'quiet-water') }))
    const { keepsakes } = settleSummer(f.day, {})
    const { restore } = open(morning(53, keepsakes))
    const { day } = restore().flight
    const ride = order(day.jobs.find(j => j.id === 'paddle-back'))
    assert.match(ride.request, /caught a lift|rode in/)
    assert.equal(ride.from, survey === 'channel' ? 'South cove' : 'Dam works')
    assert.equal(settleSummer(day, {}).keepsakes.roadLift, undefined)
  }
})

test('the same regulars know the flights they actually took and leave the pilot breakfast', () => {
  let past = {}
  for (const [date, title] of [[4, 'Two extra rolls'], [14, 'The bridge from above'], [23, 'Down for breakfast'],
    [28, 'The long way up'], [58, 'One for Jason']]) {
    const f = startDay(morning(date, past))
    const j = f.day.jobs.find(j => j.id === 'two-rolls')
    assert.ok(selectJob(f, f.day.jobs.indexOf(j)))
    assert.equal(order(j).title, title)
    assert.equal(breakfastWaiting(f.day), false)
    const count = past.breakfasts ?? 0
    assert.equal(settleSummer(f.day, {}).keepsakes.breakfasts ?? 0, count)
    past = pay(f, j)
    assert.equal(past.breakfasts, count + 1)
    assert.equal(breakfastWaiting(f.day), date === 58)
    assert.equal(f.day.morning.season.keepsakes.breakfasts ?? 0, count)
  }
  const late = startDay(morning(58))
  assert.equal(order(late.day.jobs.find(j => j.id === 'two-rolls')).title, 'Two extra rolls')
  assert.equal(breakfastWaiting(startDay(morning(59, past)).day), true)
  assert.equal(breakfastWaiting(startDay(morning(60, past)).day), true)
})

test('Jo and June let the pilot choose a bank, both step out there and remember the walk', () => {
  let fare
  for (const name of ['North bank', 'Box Canyon']) {
    const { f, s, restore } = open(morning(23, { breakfasts: 2 }))
    const j = f.day.jobs.find(j => j.id === 'two-rolls')
    const index = f.day.jobs.indexOf(j)
    s.board('open')
    assert.ok(s.board(index))
    const group = order(j).party
    for (const [i, id] of group.entries()) {
      const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === id), 1)
      leaveErrand(f, person)
      f.riders.push({ person, group, mode: 'riding', seat: i ? -1 : 1, side: -1, path: [], clock: 0, wait: 0, ground: 0 })
    }
    hover(f, { ...site('Box Canyon'), z: 58 })
    holdView(f)
    assert.equal(j.visits, 1)
    const { x, y, z } = site(name)
    Object.assign(f, { x, y, z, yaw: -Math.PI / 2, rpm: 0, grounded: true, autoHover: false, hoverAnchor: null, lever: 0 })
    f.engine = engine(true)
    assert.equal(jobSites()[jobSite(f)].name, name)
    const chart = chartRoute(f)
    assert.equal(chart.stops[chart.index].name, name)
    assert.deepEqual(chart.stops.slice(1).map(p => p.name), ['Box Canyon', 'North bank'])
    assert.equal(chart.stops[chart.alternate].name, name === 'Box Canyon' ? 'North bank' : 'Box Canyon')
    const mark = handleMark(f, -1)
    Object.assign(f.pilot, { mode: 'walking', x: mark.x, y: mark.y, z, yaw: mark.yaw, focus: 1 })
    f.rooms.update(f, dt)
    stand(f.pilot)
    assert.match(passengerAction(f).label, /^Open door/)
    s.tick({ ...neutral(), interact: true }, 0)
    for (let i = 0; i < 210; i++) s.tick(neutral(), 0)
    assert.equal(f.day.earnings, 0)
    s.save()
    const back = restore()
    assert.equal(back.warning, '')
    for (let i = 0; i < 620; i++) back.tick(neutral(), 0)
    const g = back.flight
    assert.equal(g.riders.length, 0)
    for (const id of group) {
      const person = g.staff.find(a => a.profile.id === id)
      assert.ok(Math.hypot(person.x - x, person.y - y) < 18)
    }
    assert.ok(g.day.jobs[index].paid)
    fare ??= j.agreed
    assert.equal(g.day.earnings, fare)
    const next = morning(28, settleSummer(g.day, {}).keepsakes)
    const request = next.season.plan.jobs.find(b => b.id === 'two-rolls').terms.request
    assert.match(request, name === 'North bank' ? /rolls hot/ : /butter/)

    let session = back
    const find = id => session.flight.staff.find(a => a.profile.id === id)
    const pose = id => workingPose(find(id), session.flight.time).prop
    assert.equal(pose('june'), 'basket')
    assert.notEqual(pose('jo'), 'glasses')
    assert.notEqual(pose('ray'), 'sandwich')
    let crossing = false
    for (let i = 0; i < (name === 'North bank' ? 32 : 118) / dt; i++) {
      session.tick(neutral(), 0)
      const june = find('june')
      if (june.y < footbridge.y + footbridge.half && june.y > footbridge.y - footbridge.half) {
        assert.ok(Math.abs(june.x - footbridge.x) < footbridge.w - .08)
        assert.ok(Math.abs(june.z - deck(june.y)) < .04)
        if (!crossing && june.y <= footbridge.y) {
          assert.equal(find('ray').trip.company, 'waiting')
          session.save()
          session = restore()
          assert.equal(session.warning, '')
          assert.equal(find('june').y, june.y)
          assert.equal(pose('june'), 'basket')
          crossing = true
        }
      }
    }
    assert.equal(crossing, name === 'Box Canyon')
    assert.equal(find('ray').trip.company, 'present')
    assert.equal(pose('ray'), 'sandwich')
    assert.equal(find('june').trip.action, 'Handing out warm rolls')
    assert.equal(session.flight.day.earnings, fare)
  }
})

test('Doug meets the returning pilot by the bridge and only a paid lift gets his correction to Owen', () => {
  const { f, s, restore } = open(morning(24))
  const [rescue, ride] = f.day.jobs
  assert.ok(s.board('report'))
  assert.ok(s.board(0))
  const before = pay(f, rescue)
  assert.equal(before.mapCorrection, undefined)
  assert.equal(ride.offer, 'radio')
  assert.equal(order(ride).from, 'North bank')
  assert.ok(s.board(1))
  for (let i = 0; i < 15 / dt; i++) s.tick(neutral(), 0)
  s.save()
  const next = restore()
  assert.equal(next.warning, '')
  const guest = next.flight.staff.find(a => a.profile.id === 'doug')
  const pad = site('North bank')
  assert.ok(Math.hypot(guest.x - pad.x, guest.y - pad.y) < 10)
  assert.equal(guest.trip.next, guest.trip.path.length)
  const after = pay(next.flight, next.flight.day.jobs[1])
  for (const seed of [3, 7]) {
    const brief = past => morning(49, past, seed).season.plan.jobs.find(j => j.terms.client === 'owen').terms.request
    assert.doesNotMatch(brief(before), /Doug/)
    assert.match(brief(after), /Doug/)
  }
})

test('later briefs and the two notes in Kit’s final account follow real deliveries', () => {
  const request = (date, id, past = {}) => morning(date, past).season.plan.jobs.find(j => j.id === id).terms.request
  let keepsakes = {}
  assert.deepEqual(summerLetters(morning(60).season), [])
  for (const [date, id, after, next, phrase] of [
    [12, 'provisions', 60, 'last-watch', /washed out/],
    [29, 'generator', 57, 'old-mill', /old generator/],
    [34, 'missing-marker', 55, 'hot-connection', /orange ball/],
    [42, 'flowers', 43, 'wedding-boat', /boutonnieres you brought/],
    [45, 'long-lens', 46, 'ledge', /one last timber photo/],
  ]) {
    assert.doesNotMatch(request(after, next, keepsakes), phrase)
    const f = startDay(morning(date, keepsakes))
    const j = f.day.jobs.find(j => j.id === id)
    assert.ok(selectJob(f, f.day.jobs.indexOf(j)))
    keepsakes = pay(f, j)
    assert.match(request(after, next, keepsakes), phrase)
  }
  const seen = new Set()
  for (let seed = 0; seed < 32; seed++) {
    const final = { seed, keepsakes }
    const notes = summerLetters(final)
    assert.deepEqual(notes, summerLetters(JSON.parse(JSON.stringify(final))))
    assert.equal(notes.length, 2)
    assert.notEqual(notes[0].from, notes[1].from)
    for (const note of notes) seen.add(note.from)
    const photo = { ...keepsakes, birthday: { id: 'dam', image: 'data:image/jpeg;base64,/9j/wA==' } }
    assert.equal(summerLetters({ seed, keepsakes: photo })[0].from, 'Sylvie')
  }
  assert.deepEqual([...seen].sort(), ['Fran', 'Ken', 'Lena', 'Ray'])
})

test('each owner choice adds one optional booking with a free crew and keeps every scheduled job', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 16; seed++) for (let booked = 30; booked <= 102; booked++) {
    const owned = Math.min(booked, 60)
    const slot = charterWindow(seed, booked, owned)
    if (!slot) continue
    const { date, hydro, lift } = slot
    assert.ok(date > booked && date <= booked + 14)
    assert.notEqual(date, 60)
    const s = { ...summerMorning(seed).season, owing: 0, owned }
    const plan = summerPlan(s, date)
    assert.ok(!plan.part && !plan.off && !plan.clock)
    for (const id of [hydro, lift]) {
      const { jobs } = summerPlan({ ...s, charter: { id, date, booked } }, date)
      const extra = jobs.at(-1)
      assert.equal(extra.priority, 'outing')
      assert.equal(extra.id, id)
      assert.deepEqual(jobs.slice(0, -1).map(j => j.id), plan.jobs.map(j => j.id))
      for (const j of plan.jobs) {
        assert.notEqual(j.priority, 'rescue')
        assert.notEqual(j.terms.type, 'sling')
        assert.ok(!j.terms.line)
        assert.ok(![j.terms.client, ...j.terms.companions ?? []].includes(extra.terms.client))
      }
      seen.add(id)
    }
  }
  assert.deepEqual([...seen].sort(), ['generator', 'hot-connection', 'line-patrol', 'missing-marker', 'return-motor'])
})

test('Kit holds one request across a night, restart, save and a busy morning, with no repeat charge or duplicate job', () => {
  const m = morning(37)
  m.season.owing = 1
  const f = startDay(m)
  assert.equal(settleSummer(f.day, { charter: 'line-patrol' }).charter, undefined)
  const choice = { payment: 1, charter: 'return-motor' }
  const held = { booked: 37, date: 39, id: 'return-motor' }
  const next = tomorrow(f, false, choice)
  assert.equal(next.number, 38)
  assert.deepEqual(next.season.charter, held)
  const { s, restore } = open(next)
  s.save()
  const call = restore()
  assert.deepEqual(call.restart().day.morning.season.charter, held)
  assert.equal(call.flight.day.jobs.some(j => j.id === held.id), false)
  const task = open(tomorrow(call.flight))
  assert.equal(task.s.warning, '')
  const index = task.f.day.jobs.findIndex(j => j.id === held.id)
  assert.ok(task.s.board(index))
  assert.equal(task.f.cargo.lift, 'return')
  task.s.save()
  const again = task.restore()
  assert.equal(again.warning, '')
  assert.equal(again.flight.cargo.lift, 'return')
  assert.equal(again.flight.day.jobs.filter(j => j.id === held.id).length, 1)
  assert.ok(pay(again.flight, again.flight.day.jobs[index]).motor)
  assert.equal(tomorrow(again.flight).season.charter, undefined)
})

test('Town green stays quiet in landmark mode without giving back the route or costing a tip', () => {
  for (const number of [2, 3, 6, 21]) {
    const m = morning(number)
    m.season.worked = number - 1
    m.season.landmarks = true
    const { f, s, restore } = open(m)
    s.board('open')
    assert.ok(s.board(0))
    const job = f.day.jobs[0]
    assert.equal(order(job).from, 'Town green')
    hover(f, { x: 0, y: 0, z: 57 })
    noteDirections(f)
    assert.ok(unmarkedFlight(f))
    if (!job.terms.pass) assert.equal(job.guide, 'landmarks')
    assert.equal(job.clue, undefined)
    assert.equal(landmarkHint(f, true), undefined)
    assert.equal(repeatDirections(f), undefined)
    // Even an old save in the middle of Kit's six-second hint stays quiet.
    job.clue = { place: 'Town green', until: f.time + 4 }
    s.save()
    const back = restore()
    assert.equal(back.warning, '')
    assert.equal(landmarkHint(back.flight, false), undefined)
    assert.ok(unmarkedFlight(back.flight))
    hover(f, { ...site('Town green'), z: 35 })
    assert.equal(unmarkedFlight(f), false)
  }
  // On the way back from the dam the passengers have their own
  // dialogue. Don't give them Kit's old directions to read out, either.
  const { f, s, job } = passengers(3, 'birthday')
  assert.ok(s.board('landmarks'))
  job.visits = order(job).sights.length
  hover(f, { ...site('Dam works'), z: 67 })
  noteDirections(f)
  assert.equal(jobSites()[jobSite(f)].name, 'Town green')
  assert.ok(unmarkedFlight(f))
  assert.equal(landmarkHint(f, false), undefined)
  assert.equal(s.board('directions'), false)
})

test('a flight to Granite crown can use visual directions, ask Kit again and keep the full approach', () => {
  const m = morning(4)
  m.season.worked = 1
  const { f, s, restore } = open(m)
  s.board('open')
  assert.ok(s.board(0))
  hover(f, { x: 0, y: 0, z: 57 })
  assert.equal(landmarkHint(f, false), undefined)
  assert.ok(s.board('landmarks'))
  assert.match(landmarkHint(f, false), /canyon footbridge.*Hold C/)
  assert.match(landmarkHint(f, true), /Hold X/)
  assert.ok(s.board('directions'))
  assert.match(f.day.notice, /1000 m east.*canyon footbridge/)
  const back = restore()
  assert.equal(back.warning, '')
  assert.equal(back.flight.day.shift.landmarks, true)
  assert.equal(tomorrow(f).season.landmarks, true)
  hover(f, { ...site('Granite crown'), z: 150 })
  assert.equal(landmarkHint(f, false), undefined)
  assert.match(repeatDirections(f), /right there/)
  assert.ok(s.board('landmarks'))
  assert.equal(tomorrow(f).season.landmarks, undefined)
  const special = passengers(3, 'birthday')
  special.s.board('landmarks')
  hover(special.f, { x: 120, y: 0, z: 50 })
  assert.equal(landmarkHint(special.f, false), undefined)
  assert.ok(special.s.board('directions'))
  assert.match(special.f.day.notice, /tower on the hill/)
})

test('Sylvie asks once and leaves sustained drift and a second detour to the instruments', () => {
  for (const local of [false, true]) {
    const { f, job, s, restore } = passengers(3, 'birthday')
    if (local) s.board('landmarks')
    const tower = site('Fire lookout')
    hover(f, { x: tower.x + 510, y: tower.y, z: tower.z + 45 }, Math.PI)
    f.day.until = 0
    f.autoHover = false
    const fly = (seconds, vx, yaw) => {
      f.yaw = yaw
      f.vx = vx
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        f.time += dt
        f.x += f.vx * dt
        f.pilot.x = f.x
        noteDirections(f)
        checkJobs(f)
        stepExchanges(f, neutral())
      }
      assert.equal(unmarkedFlight(f), local)
      return jobHint(f, job)
    }
    const quiet = 'Fly over Fire lookout'
    assert.equal(fly(1, -10, Math.PI), quiet)
    assert.match(exchange(f).text, /^Sylvie · .*fire lookout/)
    assert.equal(exchange(f).reply, true)
    assert.equal(fly(6, -10, 0), quiet, 'flying backward toward the target')
    assert.equal(fly(24, -10, Math.PI), quiet)
    assert.equal(exchange(f), undefined)
    assert.deepEqual(f.day.shift.firstWeek.answered, [])
    assert.equal(fly(4, 5, 0), quiet, 'brief turn away')
    assert.equal(fly(2, -10, Math.PI), quiet)
    assert.equal(fly(6.5, 6, 0), 'Fire lookout · Behind you')
    assert.equal(fly(22, 6, 0), quiet)
    fly(1, -5, 0)
    assert.equal(fly(6.5, 6, 0), quiet)
    s.save()
    const back = restore()
    assert.equal(back.warning, '')
    assert.equal(unmarkedFlight(back.flight), local)
    assert.equal(jobHint(back.flight, back.flight.day.jobs[back.flight.day.selected]), quiet)
    hover(f, { ...tower, z: tower.z + 40 })
    assert.equal(unmarkedFlight(f), local)
    holdView(f)
    assert.equal(job.visits, 1)
    assert.equal(unmarkedFlight(f), local)
    hover(f, { ...site('Dam works'), z: 67 })
    assert.equal(unmarkedFlight(f), local, 'the photo uses window cues, too')
  }
})

test('Sylvie waits for a view over the south shoulder before taking the spillway picture', () => {
  const { f, job } = passengers(3, 'birthday')
  job.visits = 1
  const x = -715, y = 80
  const yaw = Math.atan2(subjects.dam.y - y, subjects.dam.x - x) - Math.PI / 2
  hover(f, { x, y, z: 48 }, yaw)
  holdView(f)
  assert.equal(job.visits, 1)
  assert.equal(f.day.shift.birthday, undefined)
  assert.match(jobHint(f, job), /move east/)
  hover(f, { x, y, z: 68 }, yaw)
  holdView(f)
  assert.equal(job.visits, 2)
  assert.ok(f.day.shift.birthday)
})

test('the party on day 3 uses Sylvie’s seat, saves the shutter position, and keeps only a delivered print', () => {
  const { f, s, restore, job } = passengers(3, 'birthday')
  hover(f, { ...site('Fire lookout'), z: site('Fire lookout').z + 36 })
  holdView(f)
  assert.equal(job.visits, 1)
  const dam = site('Dam works')
  const yaw = Math.atan2(subjects.dam.y - dam.y, subjects.dam.x - dam.x) - Math.PI / 2
  hover(f, { ...dam, z: 67 }, yaw + Math.PI)
  holdView(f)
  assert.equal(job.visits, 1)
  assert.match(jobHint(f, job), /right window/)
  f.riders[0].seat = -1
  holdView(f)
  assert.equal(job.visits, 2)
  const shot = f.day.shift.birthday
  assert.equal(shot.score, 100)
  assert.ok(Math.hypot(shot.x - dam.x, shot.y - dam.y) > 1)
  shot.image = 'data:image/jpeg;base64,/9j/1w=='
  f.yaw = yaw
  s.save()
  const second = restore()
  assert.equal(second.warning, '')
  assert.deepEqual(second.flight.day.shift.birthday, shot)
  assert.equal(settleSummer(f.day, {}).keepsakes.birthday, undefined)
  const print = pay(f, job).birthday
  assert.equal(print.image, shot.image)
  assert.equal(print.yaw, undefined)
})

test('Ines can look out a little later while the pools are still in view, with no change to her fare', () => {
  let fare
  for (const approach of ['smooth', 'braced', 'linger', 'leave']) {
    const calm = approach === 'smooth'
    const { f, s, restore } = open(morning(47))
    const job = f.day.jobs.find(j => j.id === 'fern-book')
    assert.ok(s.board(f.day.jobs.indexOf(job)))
    const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'ines'), 1)
    leaveErrand(f, person)
    const rider = { person, mode: 'riding', path: [], seat: 1, side: 1, clock: 0, ground: 0, wait: 0 }
    f.riders.push(rider)
    hover(f, { ...site('Steaming pools'), z: site('Steaming pools').z + 45 })
    f.roll = calm ? 0 : .44
    for (let i = 0; i < 480; i++) checkRide(f, dt)
    assert.equal(rider.outlook, calm ? 1 : -1)
    holdView(f)
    assert.equal(job.visits, 1)
    stepExchanges(f, neutral())
    assert.equal(!!exchange(f)?.reply, calm)
    if (calm) assert.match(exchange(f).text, /pool from my book/)
    s.save()
    const again = restore()
    assert.equal(again.warning, '')
    assert.equal(again.flight.rider.outlook, rider.outlook)
    const g = again.flight
    if (calm) {
      assert.ok(exchange(g)?.reply)
      stepExchanges(g, { ...neutral(), reply: true })
      assert.equal(exchange(g).text, 'Jason · You opened your eyes.')
      g.time = exchange(g).until
      stepExchanges(g, neutral())
      assert.equal(exchange(g).text, 'Ines · One.')
    }
    if (approach === 'linger' || approach === 'leave') {
      const p = site(approach === 'leave' ? 'Lost Timber' : 'Steaming pools')
      hover(g, { ...p, z: p.z + 45 })
      for (let i = 0; i < 780; i++) again.tick(neutral(), 0)
      assert.equal(g.rider.outlook, 1)
      assert.equal(g.day.jobs[g.day.selected].visits, 1)
      assert.equal(g.day.shift.firstWeek.seen.includes('oneEye'), approach === 'linger')
      assert.ok(!g.day.shift.firstWeek.answered.includes('oneEye'))
    }
    const back = g.day.jobs[g.day.selected]
    const past = pay(g, back)
    fare ??= back.received
    assert.equal(back.received, fare)
    const next = startDay(morning(48, past))
    assert.equal(/window seat/.test(order(next.day.jobs[0]).request), calm || approach === 'linger', approach)
  }
})

test('Art and Anita offer the spare seat only after the handoff and stay put during a save', () => {
  assert.ok(!morning(31).season.plan.jobs.some(j => j.terms.hitch))
  for (const date of [31, 35]) for (const action of ['take', 'decline', 'fly past']) {
    const { f, s, restore } = open(morning(date, { shears: true }))
    s.board('open')
    const hitch = f.day.jobs.find(j => j.terms.hitch)
    const index = f.day.jobs.indexOf(hitch), p = site(hitch.terms.from)
    if (f.day.shift.service) f.day.shift.service.stage = 'ready'
    assert.equal(hitch.offer, 'standby')
    assert.ok(!s.board(index))
    const who = a => a.profile.id === hitch.terms.client
    const person = f.staff.find(who)
    assert.ok(Math.hypot(person.x - p.x, person.y - p.y) < 20)
    Object.assign(f.pilot, { x: p.x, y: p.y, z: p.z })
    f.rooms.resume(f, 0)
    for (const [i, job] of f.day.jobs.entries()) {
      if (i === index) continue
      assert.ok(s.board(i), job.id)
      assert.equal(hitch.offer, 'standby')
      pay(f, job)
    }
    assert.equal(hitch.offer, 'radio')
    s.save()
    const again = restore()
    assert.equal(again.warning, '')
    const day = again.flight.day
    const job = day.jobs[index]
    assert.equal(job.offer, 'radio')
    assert.deepEqual(declineCost(day, job), { share: 0, bonus: 0 })
    assert.equal(again.flight.staff.find(who).x, person.x)
    const fares = day.earnings
    if (action === 'take') {
      assert.ok(again.board(index))
      again.flight.pilot.x += 120
      checkJobs(again.flight)
      assert.equal(job.closed, undefined)
      pay(again.flight, job)
      assert.equal(day.earnings, fares + job.agreed)
    } else {
      if (action === 'decline') assert.ok(again.board({ decline: index }))
      else {
        again.flight.pilot.x += 120
        checkJobs(again.flight)
      }
      assert.equal(job.closed, 'unneeded')
      assert.equal(day.earnings, fares)
    }
    assert.ok(bonus(day) > 0)
  }
})

test('Beck needs a slow offset pass that fits below the flight ceiling', () => {
  const { f, job } = passengers(19, 'ridge')
  const summit = site('Granite crown')
  hover(f, { ...summit, z: 147 })
  holdView(f)
  assert.equal(job.visits, 0)
  assert.match(jobHint(f, job), /26 m/)
  f.x += 45
  f.vx = 12
  holdView(f)
  assert.equal(job.visits, 0)
  f.vx = 7
  holdView(f)
  assert.equal(job.visits, 1)
})

test('Ada can trace the seam from level flight before lift falls off, then still needs the canyon pass', () => {
  const { f, job } = passengers(39, 'stone-lines')
  const summit = site('Granite crown')
  hover(f, { ...summit, z: summit.z + 6 })
  holdView(f)
  assert.equal(job.visits, 0)
  assert.match(jobHint(f, job), /7 m above Granite crown/)
  f.z = 147
  holdView(f)
  assert.equal(job.visits, 1)
  assert.match(jobHint(f, job), /Box Canyon.*18–100/)
  hover(f, { ...site('Box Canyon'), z: 65 })
  holdView(f)
  assert.equal(job.visits, 2)
})

function aim(s, x, y) {
  const lens = s.flight.lineLens
  for (let i = 0; i < 200; i++) {
    const dx = x - lens.x, dy = y - lens.y
    if (Math.abs(dx) < .22 && Math.abs(dy) < .22) break
    s.tick({ ...neutral(), right: Math.abs(dx) < .22 ? 0 : Math.sign(dx), forward: Math.abs(dy) < .22 ? 0 : -Math.sign(dy) }, 0)
  }
  assert.equal(s.flight.lineLens, lens)
  assert.ok(Math.hypot(x - lens.x, y - lens.y) < .33)
  s.tick({ ...neutral(), camera: true }, 0)
}

for (const [seed, kind] of [[3, 'channel'], [7, 'crossing']]) test('Owen marks the ' + kind + ' after two different piers, even across a save', () => {
  const { f, job, s, restore } = passengers(49, kind, seed)
  const area = surveyAreas[kind]
  const { pierX, pierY, x, y } = area
  const first = site(job.terms.sights[0])
  hover(f, { ...first, z: first.z + 38 })
  holdView(f)
  assert.equal(job.visits, 1)
  hover(f, { ...area.pad, z: area.pad.z + 60 })
  holdView(f)
  assert.equal(job.visits, 1)
  assert.equal(pencilledRoute(f.day), undefined)
  assert.match(jobHint(f, job), /stone piers/)
  for (const [w, h] of [[390, 740], [640, 360], [1280, 720]]) {
    const view = fieldView(w, h, kind)
    for (const d of [-1, 1]) {
      const p = view.project(pierX, pierY + d * pierOffset, area.z + 1.32)
      assert.ok(p.x > 28 && p.x < w - 28 && p.y > 85 && p.y < h - 80)
    }
  }
  s.save()
  s.tick({ ...neutral(), camera: true }, 0)
  assert.equal(f.lineLens.field, kind)
  aim(s, area.pileX - x, area.pileY - y)
  assert.ok(f.lineLens.rejected)
  assert.equal(job.firstPier, undefined)
  aim(s, pierX - x, pierY - y - pierOffset)
  assert.equal(job.firstPier, -1)
  const rejoin = restore()
  assert.equal(rejoin.warning, '')
  const g = rejoin.flight, j = g.day.jobs[g.day.selected]
  assert.equal(j.firstPier, -1)
  assert.deepEqual(g.lineLens, f.lineLens)
  aim(rejoin, pierX - x, pierY - y - pierOffset)
  assert.equal(j.visits, 1)
  assert.equal(g.lineLens.same, true)
  aim(rejoin, pierX - x, pierY - y + pierOffset)
  assert.equal(j.visits, 2)
  assert.equal(g.lineLens, undefined)
  assert.equal(pencilledRoute(g.day), oldRoutes[kind])
  assert.equal(settleSummer(g.day, {}).keepsakes.survey, undefined)
  const last = site(j.terms.sights[2])
  hover(g, { ...last, z: last.z + 34 })
  holdView(g)
  assert.equal(j.visits, 3)
  const next = startDay(morning(52, pay(g, j), seed))
  assert.equal(pencilledRoute(next.day), oldRoutes[kind])
  const zed = next.day.jobs.find(j => j.id === 'quiet-water')
  assert.match(zed.terms.request, /Owen/)
  assert.equal(zed.terms.sights[0], area.pad.name)
})

test('a paused photography order cannot take the sight away from Fran or Owen', () => {
  for (const [date, kind] of [[49, 'crossing'], [54, 'smoke']]) {
    const { s, f, job, restore } = passengers(date, kind, 7, 'photos')
    const { pad } = surveyAreas[kind]
    job.visits = kind === 'crossing' ? 1 : 0
    hover(f, { ...pad, z: pad.z + 65 })
    holdView(f)
    assert.ok(job.aboard)
    assert.equal(f.day.shift.orders.active, 'photos')
    s.tick({ ...neutral(), camera: true }, 0)
    assert.equal(f.lineLens?.field, kind)
    assert.equal(f.day.shift.orders.camera.open, false)
    s.save()
    const resumed = restore()
    assert.equal(resumed.flight.lineLens?.field, kind)
    resumed.tick({ ...neutral(), closeLens: true }, 0)
    assert.equal(resumed.flight.lineLens, undefined)
    assert.equal(resumed.flight.day.shift.orders.active, 'photos')
    assert.equal(resumed.flight.day.shift.orders.prints.length, 0)
  }
})

test('Fran distinguishes the stack from the smoke that actually needs reporting', () => {
  const sources = new Set()
  for (let seed = 1; seed <= 8 && sources.size < 2; seed++) {
    const { f, job, s } = passengers(54, 'smoke', seed)
    const { x, y, pad } = surveyAreas.smoke
    hover(f, { ...pad, z: 59 })
    holdView(f)
    assert.equal(job.visits, 0)
    s.tick({ ...neutral(), camera: true }, 0)
    aim(s, -42 - x, -75 - y)
    assert.ok(f.lineLens.rejected)
    const spot = smokeSource(f.day)
    assert.equal(job.smokeMarked, undefined)
    for (const [id, p] of [['ray', nozzleAt(spot)], ['ruth', valveAt(spot)]]) {
      const person = f.staff.find(a => a.profile.id === id)
      assert.deepEqual([person.x, person.y, person.z], [p.x, p.y, 0])
    }
    sources.add(spot.x)
    aim(s, spot.x - x, spot.y - y)
    assert.equal(f.lineLens, undefined)
    assert.equal(job.visits, 1)
    assert.match(jobHint(f, job), /Fire lookout/)
    assert.ok(watchTime(job, f.time) < .1)
  }
  assert.equal(sources.size, 2)
})

test('the mill crew stays in the sight only when Jason asks about Ruth and holds the hover', () => {
  for (const tin of [false, true]) {
    const s = practiceSession('wrong-smoke')
    const f = s.flight
    if (!tin) f.day.shift.cabin = { stage: 'photos' }
    const spot = smokeSource(f.day), { x, y } = surveyAreas.smoke
    s.tick({ ...neutral(), camera: true }, 0)
    aim(s, spot.x - x, spot.y - y)
    assert.match(exchange(f).text, /Ray’s got the hose/)
    assert.equal(hoseView(f, 800, 480), undefined)
    s.tick({ ...neutral(), reply: true }, 0)
    assert.match(exchange(f).text, /Can you see Ruth/)
    assert.ok(hoseView(f, 800, 480)?.survey)
    for (let i = 0; i < 156; i++) s.tick(neutral(), 0)
    assert.match(exchange(f).text, /pump/)
    assert.equal(exchange(f).text.includes('red tin'), tin)
    s.tick({ ...neutral(), toggleHover: true }, 0)
    assert.equal(hoseView(f, 800, 480), undefined)
    assert.match(exchange(f).text, /pump/)
  }
})

test('Nate can lose the bet without Jason having to ask what was at stake', () => {
  const s = practiceSession('smoke-drill'), f = s.flight
  const spot = smokeSource(f.day), { x, y } = surveyAreas.smoke
  s.tick({ ...neutral(), camera: true }, 0)
  aim(s, spot.x - x, spot.y - y)
  assert.ok(exchange(f).reply)
  for (let i = 0; i < 465; i++) s.tick(neutral(), 0)
  assert.equal(exchange(f), undefined)
  assert.ok(!f.day.shift.firstWeek.answered.includes('bet'))
  assert.match(jobHint(f, f.day.jobs[f.day.selected]), /Town green/)
})

test('all practice exercises restart from the original approach even after a crash', () => {
  for (const { id } of exercises) {
    const s = practiceSession(id)
    const describe = f => [f.day.morning, f.day.selected, f.x, f.y, f.z, f.yaw, f.riders.map(r => r.person.profile.id), f.cargo?.lift]
    assert.equal(s.warning, '')
    const start = describe(s.flight)
    assert.equal(s.flight.grounded, false)
    s.flight.crash = { start: s.flight.time }
    s.flight.x += 45
    const next = s.restart()
    assert.equal(next.crash, null)
    assert.deepEqual(describe(next), start)
  }
})

test('a night reply needs a real beam sweep and never grants a rescue or loops in a held beam', () => {
  for (const name of ['dark-pier', 'dark-bank']) {
    const { flight: f } = practiceSession(name)
    const job = f.day.jobs[f.day.selected], r = job.rescue
    checkJobs(f)
    assert.equal(r.torch, undefined)
    const yaw = f.yaw
    f.yaw += Math.PI
    f.searchlight = true
    checkJobs(f)
    assert.equal(r.torch, undefined)
    f.yaw = yaw
    checkJobs(f)
    assert.equal(r.torch, f.time)
    assert.doesNotMatch(jobHint(f, job), /Two flashes/)
    let on = false, flashes = 0
    for (let i = 0; i < 420; i++) {
      f.time += dt
      checkJobs(f)
      const lit = flash(f.time - r.torch)
      if (i === 70) assert.match(jobHint(f, job), /Two flashes/)
      if (!on && lit) flashes++
      on = lit
    }
    assert.equal(flashes, 2)
    assert.equal(r.stage, 'search')
    assert.equal(job.paid, false)
    f.searchlight = false
    checkJobs(f)
    f.searchlight = true
    checkJobs(f)
    assert.equal(r.torch, f.time)
  }
})

test('an older morning keeps its instructions when the new roster would add a bridge delivery', () => {
  const m = morning(52)
  const plan = m.season.plan
  plan.jobs = plan.jobs.filter(j => j.id !== 'washout')
  plan.note = 'Doug’s ready at Town green.'
  const { f, s, restore } = open(m)
  s.board('open')
  assert.ok(s.board(0))
  s.save()
  for (const day of [f.day, restore().flight.day]) {
    assert.equal(day.shift.note, plan.note)
    assert.deepEqual(day.jobs.map(j => [j.id, j.agreed]), plan.jobs.map(j => [j.id, j.agreed]))
  }
})

test('the washout removes exactly eight planks for this shift, including the pilot’s walking surface', () => {
  const { x, y } = footbridge
  const intact = startDay(morning(46))
  const broken = open(morning(47))
  const after = startDay(morning(53, { bridge: true }))
  assert.equal(crossingState(morning(46)), 'split')
  assert.ok(centreDeck(new Mesh(), 'split').includes(0xffd14b))
  assert.ok(!centreDeck(new Mesh(), 'original').includes(0xffd14b))
  assert.equal(crossingState(morning(52)), 'open')
  assert.equal(crossingState(morning(53)), 'open')
  assert.equal(crossingState(morning(53, { bridge: true })), 'repaired')
  for (let n = -30; n <= 30; n++) {
    const b = y + n * .125
    assert.equal(broken.f.ground(x, b), Math.abs(n) < 16 ? riverLevel(x) : deck(b))
    assert.equal(after.ground(x, b), deck(b))
    assert.equal(intact.ground(x, b), deck(b))
  }
  assert.ok(centreDeck(new Mesh(), 'repaired').includes(timberMark))
  assert.ok(!centreDeck(new Mesh(), 'original').includes(timberMark))
  broken.s.save()
  for (const f of [broken.restore().flight, after]) {
    const p = f.pilot
    Object.assign(p, { x, y: y - 5, z: deck(y - 5), yaw: Math.PI / 2, mode: 'walking', focus: 1 })
    stand(p)
    for (let i = 0; i < 184; i++) step(f, { ...neutral(), walk: { x: 0, y: .34 } })
    if (f.day.morning.number === 47) assert.equal(p.travel.mode, 'swim')
    else {
      assert.ok(p.y > y + 2)
      assert.equal(p.travel.mode, 'ground')
      assert.ok(Math.abs(p.z - deck(p.y)) < .01)
    }
  }
})

test('Nell and Pat use the paid-for crossing, turn back, and resume on the correct plank', () => {
  for (const [date, id] of [[53, 'nell'], [60, 'pat']]) {
    const person = f => f.staff.find(a => a.profile.id === id)
    assert.ok(!person(startDay(morning(date))).trip.circuit)
    const { s, f, restore } = open(morning(date, { bridge: true }))
    const a = person(f)
    const tick = f => { f.time += dt; updateStaff(f, dt) }
    for (let i = 0; i < 1600; i++) tick(f)
    assert.ok(Math.abs(a.y - footbridge.y) < 6)
    s.save()
    const loaded = restore()
    assert.equal(loaded.warning, '')
    const b = person(loaded.flight)
    assert.equal(b.trip.next, a.trip.next)
    assert.equal(b.y, a.y)
    const sides = new Set()
    for (let i = 0; i < 6000; i++) {
      tick(loaded.flight)
      const n = b.y - footbridge.y
      if (Math.abs(n) >= footbridge.half) sides.add(Math.sign(n))
      else assert.ok(Math.abs(b.z - deck(b.y)) < .01)
    }
    assert.equal(sides.size, 2)
  }
})
