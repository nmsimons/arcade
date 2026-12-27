import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { devStoryMiddleware } from '../scripts/dev-story.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { afterMeeting, afterWork, requestFor, restoreMemories } from '../src/games/chopperValley/story/runtime.ts'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import {
  assignClient,
  library,
  missionTemplate,
  shiftDay,
} from '../src/games/chopperValley/story/library.ts'
import { dayMissions, kinds, migrateStory, places } from '../src/games/chopperValley/story/schema.ts'
import { price } from '../src/games/chopperValley/story/rates.ts'
import { startDay, firstMorning, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { checkJobs, jobs, jobSites, bookings, order } from '../src/games/chopperValley/jobs.ts'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { rescueAction, rescueGoal, rescueTask } from '../src/games/chopperValley/rescue.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { people } from '../src/games/chopperValley/residents.ts'

test('the chart, board, calendar, cast and story share a single versioned asset', async () => {
  const file = JSON.parse(await readFile(new URL('../public/stories/blackwood.json', import.meta.url)))
  assert.deepEqual(story, migrateStory(file))
  assert.deepEqual(validateStory(story), [])
  assert.deepEqual(new Set(places), new Set(jobSites().map((p) => p.name)))
  assert.deepEqual(Object.keys(story.cast).sort(), people.map((p) => p.id).sort())
  assert.deepEqual(Object.keys(story.missions), Object.keys(jobs))
  const index = library(story)
  for (const k of Object.keys(index)) assert.equal(index[k].length, Object.keys(story[k]).length)
  for (const [i, day] of story.days.entries()) {
    assert.deepEqual(bookings(i + 1), dayMissions(day))
    assert.deepEqual(bookings(i + 1 + story.days.length), dayMissions(day))
  }
})

test('the editor stores mission briefs, notes and routines without dialogue or assigned reactions', () => {
  assert.deepEqual(Object.keys(story).filter(k => k !== 'summer').sort(), ['cast', 'days', 'missions', 'version'])
  const scripts = /"(opening|choices|replies|scene|mood|speaker|dialogue|heard)":/
  assert.doesNotMatch(JSON.stringify(story), scripts)
  assert.equal(Object.values(story.missions).flatMap(m => m.briefs ?? []).length, 6)
  for (const [key, job] of Object.entries(story.missions)) {
    assert.ok(job.request.trim(), key)
    assert.ok(!('before' in job || 'after' in job))
  }
})

test('an earlier story draft keeps its personal plans and alternate briefs without importing lines or choices', () => {
  const old = structuredClone(story)
  old.version = 2
  old.scenes = { doug: { person: 'doug', title: 'The climb', opening: 'Hello', choices: [] } }
  old.cast.doug.scene = 'doug'
  old.days[0].lives.doug.morning.scene = 'doug'
  old.missions.crag.before = 'doug'
  delete old.missions.return.briefs
  old.events = [
    { effect: 'opening', scene: 'doug', line: 'Hello again.' },
    { effect: 'request', target: 'return', line: 'Bring Doug home.', when: { completed: 'crag', heard: ['doug.first'] } },
  ]
  const revised = migrateStory(old)
  assert.deepEqual(validateStory(revised), [])
  assert.deepEqual(revised.cast, story.cast)
  assert.deepEqual(revised.days, story.days)
  assert.deepEqual(revised.missions.return.briefs, [{ after: 'crag', visit: true, request: 'Bring Doug home.' }])
  assert.equal(revised.missions.crag.before, undefined)
  assert.equal(revised.scenes, undefined)
  assert.equal(old.cast.doug.scene, 'doug')
  assert.equal(migrateStory(revised), revised)
  assert.deepEqual(restoreMemories({ doug: { heard: { 'after-crag.first': 2, 'doug.second': 1 }, helped: { crag: 2 } } }),
    { doug: { met: 2, helped: { crag: 2 }, visited: { crag: 2 } } })
})

test('an old hospital draft and an accepted shift retain their terms at the shared landing', () => {
  const old = structuredClone(story)
  old.missions.ledge.to = old.missions.rounds.from = 'Riverside hospital'
  const migrated = migrateStory(old)
  assert.equal(migrated.missions.ledge.to, 'Riverside')
  assert.equal(migrated.missions.rounds.from, 'Riverside')
  assert.equal(old.missions.ledge.to, 'Riverside hospital')
  assert.deepEqual(validateStory(migrated), [])

  let data = JSON.stringify({ morning: { ...firstMorning(), number: 8 } })
  const store = { getItem: () => data, setItem: (_, s) => { data = s } }
  const day = workingSession(store)
  day.board('open')
  assert.ok(day.board(day.flight.day.jobs.findIndex(j => j.id === 'rounds')))
  day.save()
  const save = JSON.parse(data)
  const { state } = save
  delete state.survey
  const job = state.day.jobs.find(j => j.id === 'rounds')
  job.terms.from = 'Riverside hospital'
  job.agreed = 18800
  const sal = state.staff.find(a => a.id === 'sal')
  Object.assign(sal, { x: -92.5, y: 60 })
  for (const stop of sal.stops ?? []) Object.assign(stop, { x: sal.x, y: sal.y })
  Object.assign(state, { x: -85, y: 60 })
  Object.assign(save.morning.aircraft, { x: -85, y: 60 })
  Object.assign(state.pilot, { x: -86, y: 34, z: .075, yaw: 0 })
  data = JSON.stringify(save)
  const restored = workingSession(store)
  assert.ok(restored.resumed)
  const f = restored.flight
  const trip = order(f.day.jobs.find(j => j.id === 'rounds'))
  assert.deepEqual([trip.from, trip.fare], ['Riverside', 18800])
  assert.deepEqual([f.x, f.y], [0, 0])
  assert.equal(f.rooms.cut?.lot.id, 'surgery')
  const guest = f.staff.find(a => a.profile.id === 'sal')
  assert.deepEqual([guest.x, guest.y], [-7.5, 0])
  const checkpoint = restored.restart()
  assert.deepEqual([checkpoint.x, checkpoint.y], [0, 0])
})

test('a changed contract does not strand a saved parcel or rewrite an earned fare', () => {
  let data = null
  const store = {
    getItem: () => data,
    setItem: (_, s) => {
      data = s
    },
  }
  const first = workingSession(store)
  first.board('open')
  assert.ok(first.board(0))
  Object.assign(first.flight.kit, { place: 'truck', shelf: 0 })
  first.save()
  const old = JSON.parse(data)
  const original = old.state.day.jobs[0].terms
  const agreed = old.state.day.jobs[0].agreed
  assert.equal(agreed, price(original, jobSites()).fare)
  assert.equal(original.parcel, 'relay')
  // Text-only edits should use the new book on the very next load.
  original.request = 'Earlier dispatch copy'
  data = JSON.stringify(old)
  const amended = workingSession(store)
  assert.equal(requestFor(story, 1, 'relay', undefined, amended.flight.day.jobs[0].terms), story.missions.relay.request)
  // Simulate an earlier version of the filters booking that used the relay.
  old.state.day.jobs[0].id = 'filters'
  data = JSON.stringify(old)
  const resume = workingSession(store)
  const f = resume.flight,
    job = f.day.jobs[0]
  assert.ok(resume.resumed)
  assert.equal(order(job).parcel, f.kit.freight)
  assert.equal(requestFor(story, 1, 'filters', f.memories, job.terms), original.request)
  const { porch } = order(job)
  Object.assign(f.kit, { place: 'ground', x: porch.x, y: porch.y + porch.d / 2 + 1.15, z: porch.lot.z })
  checkJobs(f)
  assert.ok(job.paid)
  resume.save()
  const finish = workingSession(store)
  assert.ok(finish.resumed)
  assert.equal(finish.flight.day.jobs[0].received, agreed)
  assert.equal(finish.flight.day.earnings, agreed)
  assert.equal(order(finish.restart().day.jobs[0]), jobs.relay)
})

test('Doug’s alternate brief needs a visit after completing his job, in this rotation', () => {
  const base = story.missions.return.request
  const read = (memories, day = 4) => requestFor(story, day, 'return', memories)
  const morning = afterMeeting(undefined, 2, 'doug')
  assert.equal(read(morning), base)
  const paid = afterWork(morning, 2, 'doug', 'crag')
  assert.equal(read(paid), base)
  assert.equal(read(afterMeeting(paid, 2, 'doug', false)), base)
  const visit = afterMeeting(paid, 2, 'doug')
  assert.equal(read(visit), story.missions.return.briefs[0].request)
  assert.equal(read(visit, 4 + story.days.length), base)
  assert.equal(read(paid), base)
})

test('the summit rescue remembers flying Doug down earlier in the same rotation', () => {
  const rescue = story.missions['last-step']
  const helped = afterWork(undefined, 4, 'doug', 'return')
  assert.equal(requestFor(story, 11, 'last-step'), rescue.request)
  assert.equal(requestFor(story, 11, 'last-step', helped), rescue.briefs[0].request)
  assert.equal(requestFor(story, 11 + story.days.length, 'last-step', helped), rescue.request)
})

test('new bookings need no scenes and moving a day preserves its plan', () => {
  const b = structuredClone(story)
  for (const type of Object.keys(kinds)) {
    const id = missionTemplate(b, type, 'doug', 'A very early start', 'relay')
    const m = b.missions[id]
    assert.equal(m.client, 'doug')
    assert.ok(!('before' in m || 'after' in m || 'mood' in m))
    m.request = 'Leave at dawn.'
    b.days.push({ title: 'Dawn patrol', jobs: [id], note: '' })
  }
  const before = b.days[1]
  shiftDay(b, 1, -1)
  assert.equal(b.days[0], before)
  assert.deepEqual(validateStory(b, story), [])
})

test('a second job for the same person never inherits a previous brief or injury', () => {
  const b = structuredClone(story)
  for (const m of [b.missions.ledge, b.missions.relay, b.missions.crag, b.missions.gate]) {
    const id = missionTemplate(b, m.type, m.client, 'Another visit', m.parcel ?? 'relay')
    const fresh = b.missions[id]
    assert.equal(fresh.request, '')
    assert.equal(fresh.clue, undefined)
    assert.equal(fresh.contacts, undefined)
    if (m.type === 'cliff') assert.equal(fresh.injury, undefined)
    assert.equal(fresh.briefs, undefined)
    fresh.request = 'Repeat the trip.'
  }
  assert.deepEqual(validateStory(b, story), [])
})

test('a new rescue uses its own patient, search clue and actual injury all the way to Sal', () => {
  const b = structuredClone(story)
  const landing = jobSites().find((s) => s.name === 'Riverside')
  for (const type of ['woods', 'cliff', 'pier', 'cove', 'medevac']) {
    const id = missionTemplate(b, type, 'doug', 'Last of the daylight', 'relay')
    const m = b.missions[id]
    assert.equal(m.clue, undefined)
    m.request = 'Doug hasn’t come back.'
    m.clue = 'Blue jacket'
    for (const injury of [
      undefined,
      { kind: 'head' },
      ...['arm', 'leg'].flatMap((kind) => [-1, 1].map((side) => ({ kind, side }))),
    ]) {
      const terms = { ...m, injury, arrival: injury ? 'In Treatment' : 'Meeting Sal' }
      const f = startDay(firstMorning(), false, [{ id, terms }])
      const job = f.day.jobs[0],
        r = job.rescue,
        patient = f.staff.find((a) => a.profile.id === r.id)
      const sal = f.staff.find((a) => a.profile.id === 'sal')
      assert.equal(r.id, 'doug')
      assert.equal(r.call, type)
      assert.equal(!!sal.trip.inside, !!injury)
      assert.deepEqual(patient.injury, injury)
      assert.equal(patient.trip.motion, injury?.kind === 'head' ? 'rest' : 'signal')
      Object.assign(f.pilot, { x: patient.x + 1, y: patient.y, z: patient.z })
      f.rooms = undefined
      assert.equal(rescueAction(f), type === 'cliff' ? 'Rig ropes with Doug' : 'Lead Doug back')
      if (type === 'cliff') f.pilot.z -= 2
      if (type === 'pier' || type === 'cove') f.pilot.x += 4
      const hint = rescueTask(f, r, patient, order(job).clue)
      assert.match(hint, /Doug/)
      assert.match(hint, /Blue jacket/)
      if (type === 'cliff') r.stage = 'rig'
      assert.equal(rescueGoal(f, r, patient).label, 'Doug')
      // A healthy arrival meets Sal outside. Any injury needs the hospital
      // handoff, even when the search started in the woods.
      assert.equal(terms.to, landing.name)
      Object.assign(patient, { x: landing.x, y: landing.y, z: landing.z, trip: undefined })
      r.stage = 'pickup'
      job.aboard = true
      checkJobs(f)
      assert.equal(job.paid, !injury)
      if (injury) {
        assert.equal(r.stage, 'escort')
        r.stage = 'treated'
        checkJobs(f)
      }
      assert.equal(job.paid, true)
      assert.equal(patient.trip.action, terms.arrival)
      assert.equal(f.day.earnings, price(terms, jobSites()).fare)
    }
  }
})

test('short and extended tours can finish only after all of their authored viewpoints', () => {
  for (const sights of [['Fire lookout'], ['Dam works', 'Fire lookout', 'Box Canyon']]) {
    const terms = { ...story.missions.tour, companions: undefined, sights }
    const f = startDay(firstMorning(), false, [{ id: 'tour', terms }])
    const person = f.staff.find((p) => p.profile.id === terms.client)
    const job = f.day.jobs[0]
    Object.assign(f, { rider: { person, mode: 'riding' }, grounded: false })
    f.pilot.mode = 'seated'
    const pass = (key) => {
      const p = jobSites().find((s) => s.name === key)
      Object.assign(f, { x: p.x, y: p.y, z: p.z + 50, vx: 0, vy: 0 })
      for (let i = 0; i < 115; i++) checkJobs(f)
    }
    if (sights.length > 1) {
      pass(sights.at(-1))
      assert.equal(job.visits, 0)
    }
    for (const [i, s] of sights.entries()) {
      pass(s)
      assert.equal(job.visits, i + 1)
      assert.ok(!job.paid)
    }
    Object.assign(
      person,
      jobSites().find((p) => p.name === terms.to),
    )
    f.rider = undefined
    checkJobs(f)
    assert.ok(job.paid)
    assert.equal(f.day.earnings, price(terms, jobSites()).fare)
  }
})

test('changing a client keeps the mission brief and the other characters’ personal notes', () => {
  const b = structuredClone(story)
  const job = b.missions.crag
  assignClient(b, 'crag', 'jo')
  assert.equal(job.client, 'jo')
  assert.equal(job.request, story.missions.crag.request)
  assert.deepEqual(b.cast, story.cast)
  delete b.missions.relay
  const id = missionTemplate(b, 'freight', 'ken', 'Late relay', 'relay')
  const m = b.missions[id]
  assert.equal(m.to, 'Dam works')
  assert.equal(m.parcel, 'relay')
  assert.equal(m.briefs, undefined)
})

test('the author sees actionable errors before creating impossible shifts or broken briefs', () => {
  const check = (change, pattern) => {
    const b = structuredClone(story)
    change(b)
    const messages = validateStory(b, story).map((p) => p.message)
    assert.ok(
      messages.some((m) => pattern.test(m)),
      messages.join(' / '),
    )
  }
  check((b) => Object.assign(b.days[0], { jobs: [], calls: [] }), /Schedule a mission/)
  check((b) => (b.days[0].jobs = ['crag', 'return']), /two bookings/)
  check((b) => (b.days[0].jobs = ['relay', 'filters']), /one parcel/)
  check((b) => (b.days[0].jobs = ['ledge', 'lost']), /hospital/)
  check((b) => (b.days[0].jobs = ['rounds', 'ledge']), /treatment team/)
  check((b) => assignClient(b, 'ledge', 'anita'), /treatment team/)
  check((b) => assignClient(b, 'lost', 'sal'), /treatment team/)
  check((b) => (b.missions.lost.clue = 'x'.repeat(45)), /clue/)
  check((b) => (b.days[0].jobs = ['hiking', 'crag']), /same spot/)
  check((b) => (b.missions.crag.from = 'Lost pad'), /known stops/)
  check((b) => Object.assign(b.missions.crag, { from: 'North bank', side: -1 }), /rock/)
  check((b) => (b.missions.tour.sights = ['Riverside', 'Riverside']), /different sights/)
  check((b) => (b.missions.relay.fare = -10), /fare/)
  check((b) => (b.missions.crag.mood = 'grumpy'), /own experience/)
  check((b) => (b.missions.crag.briefs = [{ after: 'missing', request: 'Early.' }]), /earlier mission/)
  check((b) => (b.missions.crag.briefs = [{ after: 'crag', request: 'Early.' }]), /earlier mission/)
  check((b) => (b.missions.crag.briefs = [{ after: 'relay', request: '' }]), /alternate brief/)
  check((b) => (b.missions.crag.briefs[0].visit = 'doug'), /visit/)
  check((b) => b.missions.crag.briefs.push(b.missions.crag.briefs[0]), /same conditions/)
  check((b) => (b.missions.crag.waitingPose = 'stroll'), /pose/)
  check((b) => {
    delete b.missions.crag
  }, /saved games/)
  check((b) => {
    delete b.cast.kit
  }, /residents/)
  for (const invalid of [null, {}, { version: 1 }, 'hello', { ...story, days: [undefined] }])
    assert.ok(validateStory(invalid).length)
})

test('dev saves are local, validated, atomic and conflict-safe across tabs', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'blackwood-editor-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, 'public/stories')
  const file = join(dir, 'blackwood.json')
  await mkdir(dir, { recursive: true })
  await writeFile(file, JSON.stringify(story))
  const handler = devStoryMiddleware(root)
  function request(body, headers = {}, ip = '127.0.0.1', kind = 'story') {
    return new Promise((resolve, reject) => {
      const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
        method: body ? 'POST' : 'GET',
        socket: { remoteAddress: ip },
        url: '/__arcade/blackwood-' + kind,
        headers: {
          host: 'localhost:4210',
          origin: 'http://localhost:4210',
          'content-type': 'application/json',
          ...headers,
        },
      })
      let status
      handler(
        req,
        {
          writeHead: (code) => {
            status = code
          },
          end: (data) => resolve({ status, ...JSON.parse(data) }),
        },
        reject,
      )
    })
  }
  assert.equal((await request(null, {}, '192.0.2.1')).status, 403)
  assert.equal((await request(null, { origin: 'https://other.invalid' })).status, 403)
  assert.equal((await request(null, { 'sec-fetch-site': 'cross-site' })).status, 403)
  const { revision, token, story: original } = await request()
  assert.deepEqual(original, story)
  const headers = { 'x-blackwood-session': token }
  assert.equal((await request({ revision, story })).status, 403)
  assert.equal((await request({ revision, story: { ...story, days: [] } }, headers)).status, 400)
  assert.equal(await readFile(file, 'utf8'), JSON.stringify(story))
  const save = (title) =>
    request(
      { revision, story: { ...story, days: [{ ...story.days[0], title }, ...story.days.slice(1)] } },
      headers,
    )
  const writes = await Promise.all([save('The morning call'), save('The early bell')])
  assert.deepEqual(writes.map((result) => result.status).sort(), [200, 409])
  assert.equal(
    (await request()).story.days[0].title,
    writes[0].status === 200 ? 'The morning call' : 'The early bell',
  )
  assert.deepEqual((await request()).story, JSON.parse(await readFile(file)))

  const { seasonBook, markEdits } = await import('../src/games/chopperValley/story/edition.ts')
  const reference = seasonBook(story)
  const draft = structuredClone(reference)
  draft.days[59].title = 'Closing time'
  const script = join(root,'src/games/chopperValley')
  await mkdir(script, { recursive:true })
  await writeFile(join(script,'dialogue.json'), JSON.stringify({ arrival: { welcome: 'Hello' } }))
  const dialogue = () => request(undefined, {}, '127.0.0.1', 'dialogue')
  const current = await request()
  const both = { revision:current.revision, dialogueRevision:(await dialogue()).revision,
    story:{ ...current.story, summer:markEdits(draft,reference) }, changes:{ 'arrival.welcome': 'Hi, {pilot}!' } }
  assert.equal((await request({ ...both, dialogueRevision:'stale' }, headers)).status,409)
  assert.equal((await request({ ...both, changes:{ 'arrival.welcome': '' } }, headers)).status,400)
  assert.equal((await request()).revision,current.revision)
  assert.equal((await dialogue()).dialogue.arrival.welcome,'Hello')
  const saved = await request(both,headers)
  assert.equal(saved.status,200)
  assert.equal((await request()).story.summer.days[59].title,'Closing time')
  assert.equal((await dialogue()).revision,saved.dialogueRevision)
  assert.equal((await dialogue()).dialogue.arrival.welcome,'Hi, {pilot}!')
  assert.deepEqual(await readdir(dir),['blackwood.json'])
  assert.deepEqual(await readdir(script),['dialogue.json'])
})
