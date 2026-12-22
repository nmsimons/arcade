import test from 'node:test'
import assert from 'node:assert/strict'
import { boardJobs, checkBoard, settle, updateRadio } from '../src/games/chopperValley/daybook.ts'
import { jobSites, order, selectJob, routeWind, checkJobs, waypoint } from '../src/games/chopperValley/jobs.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { brief } from '../src/games/chopperValley/story/brief.ts'
import { missionTemplate } from '../src/games/chopperValley/story/library.ts'
import { dispatchState, laterLines } from '../src/games/chopperValley/story/rehearsal.ts'
import {
  collectionPoints,
  dayMissions,
  handoffs,
  migrateStory,
  consignments,
  kinds,
} from '../src/games/chopperValley/story/schema.ts'
import { schedule, takeOffDay, earliestPeriod, partIn } from '../src/games/chopperValley/story/planning.ts'
import { dayOf, opening, requestFor, respond } from '../src/games/chopperValley/story/runtime.ts'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import { price, dayQuote, callPremium } from '../src/games/chopperValley/story/rates.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'
import { storyState } from '../src/games/chopperValley/conversation.ts'
import { filterBench, collection } from '../src/games/chopperValley/consignments.ts'
import { routeFrame } from '../src/games/chopperValley/routeChart.ts'

const sites = jobSites()
const at = (name) => sites.find((s) => s.name === name)
const prices = (id, radio = false) => price(story.missions[id], sites, radio)
const begin = (n) => startDay({ ...firstMorning(), number: n })
const earn = (f, j) => settle(f.day, j, order(j).fare, f.time, order(j).title)

test('every day has work to do, all calls can arrive, and every invoice agrees with the editor', () => {
  const residents = new Set()
  for (let n = 1; n <= story.days.length; n++) {
    const plan = story.days[n - 1]
    const f = begin(n)
    const { day } = f
    assert.deepEqual(
      day.jobs.map((j) => j.id),
      dayMissions(plan),
    )
    for (const id of Object.keys(plan.lives ?? {})) residents.add(id)
    assert.ok(day.jobs.length >= 2)
    assert.deepEqual(
      day.jobs.filter((j) => j.offer === 'board').map((j) => j.id),
      plan.jobs,
    )
    assert.equal(day.finished, null)
    f.time = 10
    checkBoard(day, f.time)
    let expected = 0
    for (let step = 0; step < day.jobs.length; step++) {
      if (day.jobs.every((j) => j.paid || j.offer === 'standby')) {
        assert.ok(Number.isFinite(day.radioAt), 'No way to reach the next job on day ' + n)
        f.time = day.radioAt
        updateRadio(day, f.time)
      }
      const slot = day.jobs.findIndex((j) => !j.paid && j.offer !== 'standby')
      const j = day.jobs[slot]
      assert.ok(j, 'No reachable job on day ' + n)
      assert.equal(j.offer, j.call ? 'radio' : 'board')
      assert.ok(selectJob(f, slot))
      const value = prices(j.id, !!j.call).fare
      assert.equal(order(j).fare, value)
      assert.equal(j.agreed, value)
      assert.equal(day.finished, null)
      expected += value
      f.time += 120
      updateRadio(day, f.time)
      earn(f, j)
      earn(f, j)
      assert.equal(day.earnings, expected)
    }
    assert.equal(day.finished, f.time)
    const estimate = dayQuote(story, plan, sites)
    assert.equal(estimate.total, day.earnings)
    assert.equal(estimate.booked + estimate.radio, day.earnings)
    assert.equal(
      estimate.metres,
      day.jobs.reduce((sum, job) => sum + prices(job.id).metres, 0),
    )
    assert.equal(day.radioAt, undefined)
    assert.deepEqual(
      begin(n + story.days.length).day.jobs.map((j) => j.id),
      dayMissions(plan),
    )
  }
  assert.deepEqual([...residents].sort(), Object.keys(story.cast).sort())
})

test('each chart keeps all stops visible from the shortest hop to a route across the whole valley', () => {
  const routes = sites.flatMap((from) => sites.map((to) => [from, to]))
  routes.push(sites)
  for (const path of routes) {
    for (const [w, h] of [
      [219, 88],
      [337, 112],
      [541, 112],
      [619, 152],
      [810, 168],
    ]) {
      for (const display of ['editor', 'board']) {
        const { x, y, zoom } = routeFrame(path, w, h, display)
        for (const p of path) {
          const px = x + p.x * zoom,
            py = y + p.y * zoom
          const board = display === 'board'
          assert.ok(px >= (board ? 87 : 40) && px <= w - 40, display + ' ' + p.name + ' horizontal')
          assert.ok(py >= 23 && py <= h - 14, display + ' ' + p.name + ' vertical')
        }
      }
    }
  }
})

test('a writer can fly each kind of mission before writing any dialogue or dispatch copy', () => {
  const b = structuredClone(story)
  for (const type of Object.keys(kinds)) {
    const id = missionTemplate(b, type, 'robin', 'Another job', 'filters')
    const m = b.missions[id]
    b.days.push({ title: 'Another shift', note: '', jobs: [id] })
    assert.deepEqual(validateStory(b, story), [])
    const text = brief(m)
    assert.ok(text.length > 50 && text.length <= 360)
    assert.doesNotMatch(text, /undefined|null/)
    assert.equal(requestFor(b, { day: b.days.length, jobs: [] }, id).line, text)
    const f = startDay({ ...firstMorning(), number: b.days.length }, false, [{ id, terms: m }])
    assert.equal(order(f.day.jobs[0]).request, text)
    assert.equal(requestFor(story, storyState(f), id).line, text)
    m.request = 'Text I wrote by hand.'
    assert.equal(brief(m), m.request)
  }
  const med = { ...b.missions.gate, request: '' }
  assert.match(brief(med), /Joy Rhodes.*South muster.*Left arm in a sling.*Sal in Treatment/)
  assert.equal(brief(med).match(/left arm/gi).length, 1)
  assert.match(brief({ ...med, clue: 'White hat just ahead', injury: { kind: 'head' } }), /Head injury/)
  const box = { ...b.missions.relay, request: '', parcel: 'shears', from: 'Freight depot', to: 'Fire lookout' }
  assert.match(brief(box), /red toolbox.*freight depot.*tower ladder/)
})

test('the same mission can be booked and later called in without making a second copy', () => {
  const plan = { title: 'Two flights', note: '', jobs: ['hiking', 'clinic'] }
  schedule(plan, 'clinic', 'completed')
  assert.deepEqual(plan.calls, [{ id: 'clinic', when: 'completed', after: 'hiking' }])
  assert.equal(earliestPeriod(plan, 'clinic'), 'afternoon')
  schedule(plan, 'crag', 'accepted')
  plan.calls[1].after = 'clinic'
  assert.equal(earliestPeriod(plan, 'crag'), 'afternoon')
  schedule(plan, 'clinic', 'either')
  assert.equal(earliestPeriod(plan, 'crag'), 'morning')
  assert.deepEqual(plan.calls[0], { id: 'clinic', when: 'either', seconds: 45, after: 'hiking' })
  plan.calls[0].seconds = 75
  schedule(plan, 'clinic', 'delay')
  assert.deepEqual(plan.calls[0], { id: 'clinic', when: 'delay', seconds: 75 })
  schedule(plan, 'clinic', 'board')
  schedule(plan, 'clinic', 'board')
  assert.deepEqual(dayMissions(plan), ['hiking', 'clinic', 'crag'])
  takeOffDay(plan, 'crag')
  assert.equal(plan.calls, undefined)
})

test('simultaneous and chained calls arrive once, leave the current customer alone, and respect check-in time', () => {
  const f = startDay(firstMorning(), false, [
    { id: 'relay', offer: 'board' },
    ...[
      { id: 'crag', when: 'accepted', after: 'hiking' },
      { id: 'hiking', when: 'delay', seconds: 20 },
      { id: 'relief', when: 'completed', after: 'crag' },
      { id: 'rounds', when: 'delay', seconds: 20 },
      { id: 'clinic', when: 'delay', seconds: 38 },
    ].map((call) => ({ id: call.id, call, offer: 'standby' })),
  ])
  const d = f.day
  updateRadio(d, 200)
  assert.ok(!d.transmission)
  f.time = 250
  checkBoard(d, f.time)
  assert.equal(d.radioAt, 270)
  assert.ok(selectJob(f, 0))
  assert.ok(!selectJob(f, 1))
  checkBoard(d, 265)
  updateRadio(d, 269.99)
  assert.ok(!d.transmission)
  f.time = 270
  updateRadio(d, f.time)
  assert.deepEqual(
    d.jobs.map((j) => j.offer),
    [undefined, 'standby', 'radio', 'standby', 'radio', 'standby'],
  )
  assert.deepEqual(
    boardJobs(d).map((j) => j.id),
    ['rounds', 'hiking', 'relay'],
  )
  assert.equal(d.radioAt, 288)
  assert.equal(d.selected, 0)
  assert.deepEqual(
    storyState(f).jobs.map((j) => j.id),
    ['relay'],
  )
  assert.ok(selectJob(f, 2))
  assert.equal(d.transmission, 'crag')
  assert.deepEqual(
    boardJobs(d).map((j) => j.id),
    ['crag', 'rounds', 'relay', 'hiking'],
  )
  assert.equal(d.jobs[3].offer, 'standby')
  assert.ok(selectJob(f, 1))
  assert.equal(boardJobs(d)[0].id, 'rounds')
  earn(f, d.jobs[1])
  assert.equal(d.jobs[3].offer, 'radio')
  assert.equal(d.transmission, 'relief')
  assert.equal(d.radioAt, 288)
  updateRadio(d, 288)
  assert.equal(d.transmission, 'clinic')
  assert.equal(d.radioAt, undefined)
  assert.equal(d.jobs[1].paid, true)
  assert.equal(d.jobs[1].offer, undefined)
  assert.equal(d.finished, null)
})

test('a late request beats the timer on a quick run and can reach the pilot mid-trip on a slow one', () => {
  for (const quick of [true, false]) {
    const f = begin(8)
    const [rounds, val] = f.day.jobs
    f.time = 3
    checkBoard(f.day, 3)
    selectJob(f, 0)
    assert.equal(f.day.radioAt, 73)
    if (quick) {
      f.time = 22
      earn(f, rounds)
    } else {
      updateRadio(f.day, 72)
      assert.equal(val.offer, 'standby')
      updateRadio(f.day, 73)
      assert.equal(f.day.selected, 0)
      assert.deepEqual(
        storyState(f).jobs.map((j) => j.id),
        ['rounds'],
      )
    }
    assert.equal(val.offer, 'radio')
    assert.equal(f.day.radioAt, undefined)
    assert.equal(order(val).fare, prices('four-beds', true).fare)
  }
})

test('every cent follows the route, difficulty and short notice, regardless of names or text', () => {
  const m = story.missions.tour
  const quote = prices('tour')
  const legs = [m.from, ...m.sights, m.to].map(at)
  const metres = legs.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - legs[i].x, p.y - legs[i].y), 0)
  assert.equal(quote.metres, metres)
  assert.equal(
    quote.fare,
    quote.lines.reduce((sum, l) => sum + l.cents, 0),
  )
  assert.deepEqual(price({ ...m, title: 'Same route', client: 'kit', request: 'No rush' }, sites), quote)
  assert.equal(price({ ...m, weather: 'windy' }, sites).fare, quote.fare + 2000)
  const late = prices('tour', true)
  assert.equal(late.fare, quote.fare + Math.round((quote.fare * callPremium) / 10000) * 100)
  assert.equal(late.regular, quote.fare)
  for (const id of ['pier', 'ledge', 'cove']) {
    const paid = prices(id)
    assert.ok(price({ ...story.missions[id], injury: undefined }, sites).fare < paid.fare)
  }
  const sample = story.missions.relay
  assert.notEqual(price({ ...sample, parcel: 'bolts' }, sites).fare, prices('relay').fare)
  assert.notEqual(price({ ...sample, to: 'Fire lookout' }, sites).fare, prices('relay').fare)
})

test('the forecast changes the flight corridor smoothly even if a different trip is selected', () => {
  const m = { ...story.missions.relay, weather: 'windy' }
  const f = startDay(firstMorning(), false, [
    { id: 'relay', terms: m, offer: 'board' },
    { id: 'crag', offer: 'board' },
  ])
  const a = at(m.from),
    b = at(m.to)
  const path = Math.hypot(b.x - a.x, b.y - a.y)
  const wind = (offset, ambient = 0) => {
    f.x = (a.x + b.x) / 2 + (offset * (b.y - a.y)) / path
    f.y = (a.y + b.y) / 2 - (offset * (b.x - a.x)) / path
    return routeWind(f, ambient)
  }
  assert.equal(wind(0), 4)
  assert.equal(wind(57), 4)
  selectJob(f, 1)
  assert.ok(Math.abs(wind(160) - 2) < 1e-8)
  assert.equal(wind(275), 0)
  assert.equal(wind(275, 2), 2)
  assert.equal(wind(0, 5), 5)
  for (let i = 1; i <= 270; i++) assert.ok(Math.abs(wind(i) - wind(i - 1)) < 0.031)
})

test('every box can travel from every authorised counter to every handoff, including the kitchen', () => {
  for (const parcel of Object.keys(consignments))
    for (const from of Object.keys(collectionPoints))
      for (const to of Object.keys(handoffs)) {
        const terms = { ...story.missions.relay, parcel, from, to }
        const f = startDay(firstMorning(), false, [{ id: 'relay', terms }])
        const j = f.day.jobs[0],
          task = order(j),
          counter = collection(parcel, from)
        assert.equal(f.kit.freight, parcel)
        assert.equal(f.kit.x, counter.x)
        assert.equal(f.kit.shelf, counter.shelf)
        assert.equal(waypoint(f).x, counter.entrance.x)
        Object.assign(f.kit, { shelf: 0, place: 'ground' })
        checkJobs(f)
        assert.equal(j.paid, false)
        if ('drop' in task) Object.assign(f.kit, task.drop)
        else Object.assign(f.kit, { x: task.porch.x, y: task.porch.y + task.porch.d / 2 + 1, z: task.porch.lot.z })
        if (to === 'Logging camp') {
          checkJobs(f)
          assert.equal(j.paid, false)
          Object.assign(f.kit, filterBench())
        }
        checkJobs(f)
        assert.equal(j.paid, true, parcel + ' from ' + from + ' to ' + to)
        assert.equal(f.day.earnings, price(terms, sites).fare)
      }
})

test('a watcher, a pilot and a hiker share a story across days, without inventing a flight that was skipped', () => {
  const f = begin(9)
  assert.equal(partIn(story, 'field-glasses', 'nate'), 'Receiver')
  assert.equal(partIn(story, 'field-glasses', 'martin'), 'Sender')
  assert.equal(partIn(story, 'field-glasses', 'fran'), 'Client')
  assert.ok(!opening(story, storyState(f), 'kit').key.includes('manifest'))
  checkBoard(f.day, 3)
  selectJob(f, 1)
  selectJob(f, 2)
  Object.assign(f.kit, order(f.day.jobs[2]).drop, { shelf: 0 })
  checkJobs(f)
  assert.equal(opening(story, storyState(f), 'kit').key, 'manifest')
  const fran = () => opening(story, storyState(f), 'fran')
  assert.ok(fran().matched.includes('still-on-the-green'))
  earn(f, f.day.jobs[1])
  assert.equal(fran().line, story.scenes['after-field-glasses'].opening)
  const state = { day: 10, jobs: [{ id: 'ledge', phase: 'search' }] }
  assert.equal(requestFor(story, state, 'ledge').event, undefined)
  const dougRemembers = () => opening(story, state, 'doug').matched.includes('night-watch')
  assert.equal(dougRemembers(), false)
  state.memories = f.memories
  assert.equal(requestFor(story, state, 'ledge').event, 'no-sighting')
  assert.equal(dougRemembers(), true)
  const sketch = story.scenes['meet-hiking'].choices.find((c) => c.id === 'personal').replies[1]
  state.memories = respond(
    { ...state.memories, robin: { helped: { hiking: 9 } } },
    9,
    'robin',
    'meet-hiking',
    sketch,
  )
  assert.equal(requestFor(story, state, 'ledge').event, 'lost-sketch')
  assert.equal(dougRemembers(), true)
  state.day += story.days.length
  assert.equal(dayOf(story, state.day), 10)
  assert.equal(requestFor(story, state, 'ledge').event, undefined)
  assert.equal(dougRemembers(), false)
})

test('a dispatch rehearsal shows later lines earned by actual jobs without assuming promises or extra flights', () => {
  assert.deepEqual(laterLines(story, 9, []), [])
  assert.deepEqual(laterLines(story, 1, ['relay']), [])
  assert.equal(laterLines(story, 1, ['relay', 'spare-seat'])[0].id, 'return-first')
  assert.deepEqual(
    laterLines(story, 2, ['crag']).map((l) => l.id),
    ['see-you'],
  )
  const both = laterLines(story, 9, ['hiking', 'field-glasses'])
  assert.deepEqual(
    both.map((l) => l.id),
    ['no-sighting', 'pencil', 'night-watch'],
  )
  assert.ok(both.every((l) => l.day === 10 && l.line !== l.prior))
  const notice = both[0]
  assert.equal(notice.prior, story.missions.ledge.request)
  assert.equal(notice.memories.fran.helped['field-glasses'], 9)
  assert.equal(notice.without.fran.helped['field-glasses'], undefined)
  assert.equal(notice.without.robin.helped.hiking, 9)
  for (const memory of [notice.memories, notice.without]) {
    const f = startDay({ ...firstMorning(), number: 10, memories: memory })
    checkBoard(f.day, 3)
    const line = requestFor(story, storyState(f, true), 'ledge').line
    assert.equal(line, memory === notice.memories ? notice.line : notice.prior)
    selectJob(f, 0)
    assert.equal(opening(story, storyState(f), 'robin').line, both[1].line)
    assert.equal(
      opening(story, storyState(f), 'doug').line,
      memory === notice.memories ? both[2].line : both[2].prior,
    )
  }
  const b = structuredClone(story)
  b.days.unshift(b.days[9])
  assert.equal(laterLines(b, 10, ['field-glasses'])[0].day, 11)
  b.days.pop()
  b.days.pop()
  b.days.pop()
  assert.deepEqual(laterLines(b, 10, ['field-glasses']), [])
})

test('a radio message can depend on the job that just paid, including in the editor', () => {
  const b = structuredClone(story)
  b.events.push({
    id: 'relay-installed',
    title: 'He can leave',
    when: { completed: 'relay' },
    effect: 'request',
    target: 'spare-seat',
    line: 'The lights came on and the truck left.',
  })
  const f = begin(1)
  const script = () => dispatchState(b, 1, f.day.jobs)
  assert.deepEqual(
    script().jobs.map((j) => j.id),
    ['relay'],
  )
  assert.equal(requestFor(b, script(), 'spare-seat').event, undefined)
  checkBoard(f.day, 0)
  selectJob(f, 0)
  earn(f, f.day.jobs[0])
  assert.deepEqual(
    script().jobs.map((j) => j.id),
    ['relay', 'spare-seat'],
  )
  assert.equal(requestFor(b, script(), 'spare-seat').event, 'relay-installed')
})

test('the gatekeeper only gets the running joke if the pilot knows what he calls the herd', () => {
  const state = { day: 7, jobs: [{ id: 'gate', phase: 'paid' }] }
  const talk = () => opening(story, state, 'art')
  assert.equal(talk().key, 'gate-shift')
  assert.equal(
    talk().choices.some((c) => c.id === 'june'),
    false,
  )
  state.memories = respond(
    undefined,
    6,
    'art',
    'art',
    story.scenes.art.choices.find((c) => c.id === 'personal'),
  )
  const prompt = talk().choices.find((c) => c.id === 'june')
  assert.ok(prompt)
  state.memories = respond(state.memories, 7, 'art', talk().key, prompt)
  assert.equal(talk().line, prompt.recall)
  assert.equal(
    talk().choices.some((c) => c.id === 'june'),
    false,
  )
})

test('old drafts retain timing while bad dependencies, forged fares, owners and trigger fields are rejected', () => {
  const old = structuredClone(story)
  old.version = 1
  old.days = [
    { title: 'One', note: '', jobs: ['crag', 'pier'] },
    { title: 'Two', note: '', jobs: ['lost'] },
  ]
  old.missions.crag.fare = 8000
  const newer = migrateStory(old)
  assert.equal(newer.version, 2)
  assert.equal(old.version, 1)
  assert.deepEqual(newer.days[0].jobs, ['crag'])
  assert.deepEqual(newer.days[0].calls, [{ id: 'pier', when: 'either', after: 'crag', seconds: 45 }])
  assert.deepEqual(newer.days[1].calls, [{ id: 'lost', when: 'check-in' }])
  assert.ok(!('fare' in newer.missions.crag))
  const rejects = (change, pattern) => {
    const b = structuredClone(story)
    change(b, b.days[0])
    assert.match(
      validateStory(b)
        .map((p) => p.message)
        .join(' '),
      pattern,
    )
  }
  rejects((_, d) => schedule(d, 'relay', 'accepted'), /wait for each other/)
  rejects((_, d) => takeOffDay(d, 'relay'), /another mission/)
  rejects((_, d) => (d.calls[0].seconds = 20), /fields/)
  rejects((_, d) => d.jobs.push(d.calls[0].id), /once/)
  rejects((_, d) => (d.calls[0] = { id: 'spare-seat', when: 'delay', seconds: 0 }), /delay/)
  rejects((b) => (b.missions.relay.fare = 1), /fixed fare/)
  rejects((b) => (b.missions.relay.weather = 'storm'), /forecast/)
  rejects((b) => (b.missions.crag.parcel = 'bolts'), /parcel/)
  rejects((b) => (b.missions.relay.from = 'Fire lookout'), /collection counter/)
  rejects((b) => b.missions.relay.contacts.push({ person: 'kit', role: 'caller' }), /one role/)
  rejects((_, d) => (d.lives.ken.morning.scene = 'fran'), /belong/)
})
