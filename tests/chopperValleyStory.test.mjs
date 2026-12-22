import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { devStoryMiddleware } from '../scripts/dev-story.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { opening, requestFor, respond } from '../src/games/chopperValley/story/runtime.ts'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import {
  assignClient,
  library,
  missionTemplate,
  newChoice,
  shiftDay,
} from '../src/games/chopperValley/story/library.ts'
import { readThrough, situation } from '../src/games/chopperValley/story/rehearsal.ts'
import { rehearseConversation } from '../src/games/chopperValley/story/practice.ts'
import { dayMissions, eventScene, kinds, migrateStory, places } from '../src/games/chopperValley/story/schema.ts'
import { price } from '../src/games/chopperValley/story/rates.ts'
import { startDay, firstMorning, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { checkJobs, jobs, jobSites, bookings, order } from '../src/games/chopperValley/jobs.ts'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { rescueAction, rescueGoal, rescueTask } from '../src/games/chopperValley/rescue.ts'
import { storyState } from '../src/games/chopperValley/conversation.ts'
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

test('the reader and the physical rehearsal agree in every encounter, including returns and conditional lines', () => {
  const encounters = [
    ...Object.keys(story.scenes).map((key) => [key]),
    ...story.events.map((e) => [eventScene(story, e), e]),
  ]
  for (const [key, cue] of encounters) {
    const reader = readThrough(story, key, [], cue)
    const state = situation(story, key, cue)
    const label = cue?.id || key
    if (!reader.connected) continue // Unattached scenes can be work in progress.
    assert.ok(reader.active, label)
    const morning = { ...firstMorning(), number: state.day }
    // A time-of-day rehearsal leaves the day's other offers on the
    // board. Omitting them can start dusk during an afternoon visit.
    const f = startDay(
      morning,
      false,
      state.period
        ? undefined
        : state.jobs.map(({ id }) => ({
            id,
            call: story.days[state.day - 1].calls?.find((c) => c.id === id),
          })),
    )
    assert.ok(rehearseConversation(f, key, state), label)
    const tick = (input = {}) => stepDay(f, { ...neutral(), ...input }, 0)
    for (let n = 0; n < 40; n++) tick()
    assert.equal(f.conversation?.line, reader.line, label)
    assert.deepEqual(f.conversation?.choices, reader.choices, label)
    if (cue?.effect === 'opening') assert.equal(reader.line, cue.line, label)
    if (cue?.effect === 'question') assert.equal(reader.choices[0], cue.question, label)
    if (cue?.effect === 'request') {
      assert.deepEqual(requestFor(story, storyState(f), cue.target), reader.request, label)
      assert.equal(reader.request.line, cue.line, label)
    }
    const first = reader.choices[0]
    tick({ action: true })
    assert.equal(f.conversation?.line, first.answer, label)
    tick({ talk: 'leave' })
    tick({ talk: 'open' })
    const again = readThrough(story, key, [{ say: first.id }, { return: true }], cue)
    assert.equal(f.conversation?.line, again.line, label)
    assert.deepEqual(f.conversation?.choices, again.choices, label)
  }
})

test('Robin recalls the actual last promise, only for a trip that happened this time round', () => {
  const meet = story.missions.hiking.before
  const options = story.scenes[meet].choices.find((c) => c.id === 'personal').replies
  const first = respond(undefined, 9, 'robin', meet, options[0], options)
  const second = respond(first, 9, 'robin', meet, options[1], options)
  assert.ok(first.robin.heard[meet + '.first'])
  assert.equal(second.robin.heard[meet + '.first'], undefined)
  const line = (id) => story.events.find((e) => e.id === id).line
  const morning = (memories, done = 9, day = 10) =>
    opening(
      story,
      {
        day,
        jobs: [{ id: 'ledge', phase: 'search' }],
        memories: { robin: { ...memories.robin, helped: { hiking: done } } },
      },
      'robin',
    ).line
  const base = story.scenes[story.missions.ledge.before].opening
  assert.equal(morning(first), line('stick'))
  assert.equal(morning(second), line('drawing'))
  assert.equal(morning({}, 9), line('pencil'))
  assert.equal(morning(second, 0), base)
  assert.equal(morning(second, 9, 10 + story.days.length), base)
  assert.equal(morning(second, 9 + story.days.length, 10 + story.days.length), line('pencil'))
})

test('the joke on the ledge needs Doug’s advice and the joke in Treatment needs Robin’s answer', () => {
  const day = story.days.findIndex((d) => dayMissions(d).includes('ledge')) + 1
  const state = { day, jobs: [{ id: 'ledge', phase: 'search' }] }
  const talk = (person) => opening(story, state, person)
  const hear = (person, scene, c, replies) => {
    state.memories = respond(state.memories, day, person, scene, c, replies)
  }
  const doug = talk('doug')
  const advice = doug.choices.find((c) => c.id === 'personal')
  assert.equal(talk('robin').matched.includes('breakfast-on-the-ledge'), false)
  hear('doug', doug.key, advice)
  hear(
    'doug',
    doug.key,
    advice.replies.find((c) => c.id === 'second'),
    advice.replies,
  )
  assert.equal(talk('robin').matched.includes('breakfast-on-the-ledge'), false)
  hear(
    'doug',
    doug.key,
    advice.replies.find((c) => c.id === 'first'),
    advice.replies,
  )
  const ledge = talk('robin')
  assert.ok(ledge.matched.includes('breakfast-on-the-ledge'))
  const topic = ledge.choices[0]
  hear('robin', ledge.key, topic)
  assert.ok(!talk('robin').matched.includes('breakfast-on-the-ledge'))
  const atHospital = () => opening(story, { ...state, jobs: [{ id: 'ledge', phase: 'paid' }] }, 'robin')
  assert.ok(!atHospital().matched.includes('breakfast-thanks'))
  for (const answer of topic.replies) {
    hear('robin', ledge.key, answer, topic.replies)
    assert.ok(atHospital().matched.includes('breakfast-thanks'))
  }
  state.day += story.days.length
  assert.ok(!talk('robin').matched.includes('breakfast-on-the-ledge'))
  assert.ok(!atHospital().matched.includes('breakfast-thanks'))
})

test('Ken reacts to the actual last leg and Lou only hears a whistle that reached the clearing', () => {
  for (const ride of ['truck', 'helicopter', 'neither']) {
    const f = startDay(firstMorning(), false, ['relay'])
    const delivery = f.day.jobs[0]
    Object.assign(f.kit, { place: 'truck', shelf: 0 })
    checkJobs(f)
    assert.equal(delivery.transport, undefined)
    if (ride !== 'neither') {
      f.truck.speed = -2
      checkJobs(f)
      assert.equal(delivery.transport, 'truck')
    }
    f.kit.place = 'aboard'
    f.grounded = ride !== 'helicopter'
    checkJobs(f)
    const porch = jobs.relay.porch
    Object.assign(f.kit, { place: 'ground', x: porch.x, y: porch.y + porch.d / 2 + 1.15, z: porch.lot.z })
    checkJobs(f)
    assert.ok(delivery.paid)
    const script = opening(story, storyState(f), 'ken')
    const cue = story.events.find((e) => e.when.mission === 'relay' && e.when.transport === ride)
    assert.equal(script.line, cue?.line ?? story.scenes[story.missions.relay.after].opening)
  }
  const f = startDay({ ...firstMorning(), number: 5 }, false, ['lost'])
  const r = f.day.jobs.find((j) => j.id === 'lost').rescue
  const who = f.staff.find((a) => a.profile.id === r.id)
  const loud = () => opening(story, storyState(f), r.id).matched.includes('lou-heard')
  assert.equal(loud(), false)
  r.lastCall = 1
  f.time = 3
  checkJobs(f)
  assert.equal(loud(), false)
  r.lastCall = 3
  r.answer = undefined
  Object.assign(f.pilot, { x: who.x - 26, y: who.y })
  f.time = 4.2
  checkJobs(f)
  assert.equal(r.bearing, 0)
  assert.equal(loud(), true)
  r.bearing = undefined
  assert.equal(loud(), true)
})

test('a newly earned greeting takes precedence once and a promise belongs to its own shift', () => {
  const key = story.missions.relay.after
  const read = (steps) => readThrough(story, key, steps)
  const steps = [{ say: 'second' }, { return: true }]
  assert.equal(read(steps).line, story.events.find((e) => e.id === 'next-chair').line)
  assert.equal(read([...steps, { say: 'first' }, { return: true }]).line, story.scenes[key].choices[0].recall)
  const note = story.events.find((e) => e.id === 'kit-promised-road')
  const state = situation(story, note.scene, note)
  assert.equal(opening(story, state, 'kit').choices[0], note.question)
  state.day += story.days.length
  assert.equal(opening(story, state, 'kit').choices.length, 2)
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
  assert.equal(requestFor(story, storyState(amended.flight), 'relay').line, story.missions.relay.request)
  // Simulate an earlier version of the filters booking that used the relay.
  old.state.day.jobs[0].id = 'filters'
  data = JSON.stringify(old)
  const resume = workingSession(store)
  const f = resume.flight,
    job = f.day.jobs[0]
  assert.ok(resume.resumed)
  assert.equal(order(job).parcel, f.kit.freight)
  assert.equal(requestFor(story, storyState(f), 'filters').line, original.request)
  assert.equal(opening(story, storyState(f), original.client).key, original.before)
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

test('Doug’s note follows the promise, and only one extra question is offered at a time', () => {
  const state = { day: 4, jobs: [{ id: 'return', phase: 'open' }] }
  assert.equal(requestFor(story, state, 'return').line, story.missions.return.request)
  const key = story.missions.crag.after
  state.memories = respond({}, 2, 'doug', key, story.scenes[key].choices[1])
  assert.equal(requestFor(story, state, 'return').event, undefined)
  state.memories.doug.helped = { crag: 2 }
  assert.equal(requestFor(story, state, 'return').event, 'passing-note')
  assert.equal(requestFor(story, { ...state, day: 4 + story.days.length }, 'return').event, undefined)
  const b = structuredClone(story)
  const question = b.events.find((e) => e.id === 'heard-martin')
  question.when = { day: 4 }
  const next = {
    ...question,
    id: 'other',
    question: { ...question.question, id: 'other', recall: 'Another memory.' },
  }
  b.events.push(next)
  const ask = () => opening(b, state, 'martin')
  assert.equal(ask().choices[0], next.question)
  assert.ok(!ask().matched.includes(question.id))
  state.memories = respond(state.memories, 4, 'martin', next.scene, next.question)
  assert.equal(ask().line, next.question.recall)
  assert.equal(ask().choices[0], question.question)
})

test('new bookings have independent scenes, and moving a day keeps day-specific cues with it', () => {
  const b = structuredClone(story)
  for (const type of Object.keys(kinds)) {
    const id = missionTemplate(b, type, 'doug', 'A very early start', 'relay')
    const m = b.missions[id]
    assert.equal(m.client, 'doug')
    assert.equal(b.scenes[m.before].person, 'doug')
    assert.equal(b.scenes[m.after].person, 'doug')
    assert.deepEqual(
      situation(b, m.before).jobs.map((j) => j.id),
      [id],
    )
    assert.ok(!story.scenes[m.before] && !story.scenes[m.after])
    assert.notEqual(m.before, m.after)
    m.request = 'Can we leave at dawn?'
    const c = newChoice()
    const s = b.scenes[m.before]
    s.choices.push({ ...c, prompt: 'How early?', answer: 'Before the bakers wake up.', recall: 'Is it dawn yet?' })
    b.days.push({ title: 'Dawn patrol', jobs: [id], note: '' })
  }
  b.events.push({ id: 'call', title: 'Call ahead', when: { day: 2 }, scene: 'kit', effect: 'scene' })
  const before = b.days[1]
  shiftDay(b, 1, -1)
  assert.equal(b.days[0], before)
  assert.equal(b.events.at(-1).when.day, 1)
  assert.deepEqual(validateStory(b, story), [])
})

test('a second job for the same person never imports the previous brief, injury or promises', () => {
  const b = structuredClone(story)
  for (const m of [b.missions.ledge, b.missions.relay, b.missions.crag, b.missions.gate]) {
    const id = missionTemplate(b, m.type, m.client, 'Another visit', m.parcel ?? 'relay')
    const fresh = b.missions[id]
    assert.equal(fresh.request, '')
    assert.equal(fresh.clue, undefined)
    assert.equal(fresh.contacts, undefined)
    if (m.type === 'cliff') assert.equal(fresh.injury, undefined)
    for (const key of ['before', 'after']) {
      assert.notEqual(fresh[key], m[key])
      assert.notEqual(b.scenes[fresh[key]].opening, b.scenes[m[key]].opening)
    }
    fresh.request = 'Can I book you again?'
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
    const terms = { ...story.missions.tour, sights }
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
      assert.equal(storyState(f).jobs[0].phase, i === sights.length - 1 ? 'toured' : 'sight')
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

test('changing a client keeps the job dialogue without taking the original speaker’s other lines', () => {
  const b = structuredClone(story)
  const job = b.missions.crag
  job.before = b.cast.doug.scene
  assignClient(b, 'crag', 'jo')
  assert.equal(b.scenes[b.cast.doug.scene].person, 'doug')
  assert.equal(b.scenes[job.before].person, 'jo')
  assert.equal(b.scenes[job.after].person, 'jo')
  assert.equal(job.after, story.missions.crag.after)
  assert.equal(b.scenes[job.after].opening, story.scenes[job.after].opening)
  delete b.missions.relay
  const id = missionTemplate(b, 'freight', 'ken', 'Late relay', 'relay')
  const m = b.missions[id]
  assert.equal(m.to, 'Dam works')
  assert.equal(m.parcel, 'relay')
  assert.notEqual(m.before, job.before)
})

test('the author sees actionable errors before creating impossible shifts or broken branches', () => {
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
  check((b) => (b.missions.crag.before = 'martin'), /belong to the client/)
  check((b) => (b.missions.tour.sights = ['Riverside', 'Riverside']), /different sights/)
  check((b) => (b.missions.relay.fare = -10), /fare/)
  check((b) => (b.events[0].when.phase = 'toured'), /stage/)
  check((b) => (b.events[0].when.whistle = true), /forest search/)
  check((b) => (b.events[0].when.dayy = 1), /Unknown condition/)
  check((b) => (b.events[0].when.transport = 'truck'), /vehicle/)
  check((b) => (b.events.find((e) => e.effect === 'request').target = 'junk'), /request to change/)
  check((b) => (b.missions.crag.waitingPose = 'stroll'), /pose/)
  check((b) => (b.events[0].when.heard = ['missing.reply']), /reply this event remembers/)
  check((b) => (b.scenes.doug.choices[0].id = 'personal'), /same memory/)
  check((b) => (b.scenes.doug.choices[0].answer = ''), /answer/)
  check((b) => {
    delete b.missions.crag
  }, /saved games/)
  check((b) => {
    delete b.cast.kit
  }, /residents/)
  for (const invalid of [null, {}, { version: 1 }, 'hello', { ...story, events: [undefined] }])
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
  function request(body, headers = {}, ip = '127.0.0.1') {
    return new Promise((resolve, reject) => {
      const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
        method: body ? 'POST' : 'GET',
        socket: { remoteAddress: ip },
        url: '/__arcade/blackwood-story',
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
})
