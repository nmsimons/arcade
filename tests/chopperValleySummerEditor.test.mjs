import assert from 'node:assert/strict'
import test from 'node:test'
import { story } from '../src/games/chopperValley/story/book.ts'
import { jobSites } from '../src/games/chopperValley/jobs.ts'
import { dayQuote } from '../src/games/chopperValley/story/rates.ts'
import { seasonBook, markEdits, reopenSeason } from '../src/games/chopperValley/story/edition.ts'
import { checkedStory, validateStory } from '../src/games/chopperValley/story/validate.ts'
import { newSummer, seasonLength } from '../src/games/chopperValley/season.ts'
import { defaultPlan, summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { activitiesFor } from '../src/games/chopperValley/summerLife.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'
import { schedule } from '../src/games/chopperValley/story/planning.ts'

const reference = seasonBook(story)
const save = book => checkedStory(JSON.parse(JSON.stringify({
  ...story, summer: markEdits(book, reference),
}))).summer

test('the whole summer round trips without freezing random routes, weather, callbacks or winter', () => {
  const book = save(reference)
  assert.equal(book.days.length, seasonLength)
  assert.deepEqual(book.edition.fields, {})
  assert.deepEqual(book.edition.schedules, [])
  for (const seed of [0, 1, 7, 209]) {
    const season = { ...newSummer(seed), keepsakes: { shears: true, breakfasts: 2 } }
    for (let date=1; date<=seasonLength+7; date++)
      assert.deepEqual(summerPlan(season,date,book), defaultPlan(season,date))
  }
})

test('day-specific missions, radio triggers, visitor appointments and rest days reach the playable shift', () => {
  const draft = structuredClone(reference)
  draft.days[59].title = 'Almost winter'
  draft.days[59].note = 'Bring the logbook.'
  draft.missions['pier-day-42'].request = 'Wave twice from the pier.'
  draft.missions.errand = { ...draft.missions.relay, title: 'On the way home' }
  schedule(draft.days[59], 'errand', 'completed')
  const steps = [{ at: 'green', motion: 'look', action: 'Waiting for the last bus' }]
  draft.days[59].lives ??= {}
  draft.days[59].lives.mae = { morning: { note:'', steps } }
  const book = save(draft)
  const season = newSummer(1)
  assert.deepEqual(summerPlan(season,2,book), defaultPlan(season,2))
  const night = summerPlan(season,42,book).jobs.find(j => j.overnight)
  assert.equal(night.terms.request, 'Wave twice from the pier.')
  const prior = story.summer
  try {
    story.summer = book
    season.plan = summerPlan(season,60)
    assert.ok(validSummerPlan(season))
    const f = startDay({ ...firstMorning(), number:60, season })
    assert.equal(f.day.shift.title, 'Almost winter')
    assert.equal(f.day.shift.note, 'Bring the logbook.')
    assert.deepEqual(f.day.jobs.at(-1).call, { id:'errand', when:'completed', after:'last-watch' })
    assert.deepEqual(activitiesFor(f.day,'mae','morning'), steps)
    assert.ok(summerPlan(season,51).off)
  } finally {
    if (prior) story.summer = prior
    else delete story.summer
  }
})

test('invalid rosters, missing dates, visitors away and duplicate variants are rejected', () => {
  const draft = structuredClone(reference)
  draft.days[59].jobs.push('footing')
  draft.days[0].jobs.push('relay-day-41')
  const problems = validateStory(draft)
  assert.match(problems.find(p => p.id === '60').message, /away/)
  assert.ok(problems.some(p => p.message.includes('one version')))
  draft.days.pop()
  assert.match(validateStory(draft)[0].message, /60 summer/)
})

test('other seasonal drawings remain independently editable, including an optional passenger', () => {
  const book = structuredClone(reference)
  const changes = Object.entries(book.edition.alternatives)
  assert.equal(changes.length,5)
  for (const [id] of changes) book.missions[id].title = 'Rewrite ' + id
  const edited = save(book)
  for (const [id, option] of changes) {
    const plans = [0,1,7].map(seed => summerPlan({ ...newSummer(seed), keepsakes: { shears: true } }, option.date, edited))
    assert.ok(plans.some(p => p.jobs.some(j => j.terms.title === 'Rewrite ' + id)))
    if (option.replaces) assert.ok(plans.some(p => p.jobs.every(j => j.terms.title !== 'Rewrite ' + id)))
  }
  assert.ok(!summerPlan(newSummer(1),31,edited).jobs.some(j => j.terms.hitch))
})

test('each summer shift starts, including a marked change to the note for every day', () => {
  const draft = structuredClone(reference)
  for (const day of draft.days) day.note += ' Bring Pepper.'
  const book = save(draft)
  for (let date=1; date<=60; date++) {
    const season = newSummer(7)
    season.plan = summerPlan(season,date,book)
    assert.ok(validSummerPlan(season))
    const f = startDay({ ...firstMorning(), number:date, season })
    assert.equal(f.day.shift.note, draft.days[date-1].note)
  }
})

test('reopening retains authored changes and picks up new game defaults', () => {
  const draft = structuredClone(reference)
  draft.days[59].title = 'Almost winter'
  draft.days[59].jobs = []
  draft.missions.relay.title = 'One more relay'
  draft.cast.kit.note = 'Takes tea with milk.'
  draft.days[59].lives ??= {}
  draft.days[59].lives.kit = { morning: { note: 'An early start', steps: [{ at: 'green', motion: 'look', action: 'Watching the road' }] } }
  const stored = save(draft)
  const next = structuredClone(reference)
  next.days[59].note = 'New forecast'
  next.missions.relay.request = 'A new dispatch line.'
  const reopened = reopenSeason(stored, next)
  assert.equal(reopened.days[59].title, 'Almost winter')
  assert.deepEqual(reopened.days[59].jobs, [])
  assert.equal(reopened.days[59].note, 'New forecast')
  assert.equal(reopened.missions.relay.title, 'One more relay')
  assert.equal(reopened.missions.relay.request, 'A new dispatch line.')
  assert.equal(reopened.cast.kit.note, draft.cast.kit.note)
  assert.deepEqual(reopened.days[59].lives.kit, draft.days[59].lives.kit)
  assert.deepEqual(markEdits(reopened, next).edition, stored.edition)
})

test('every day plan quotes the same fares as dispatch, including overnight rescues and holiday trips', () => {
  const season = newSummer(7)
  for (const [i, day] of reference.days.entries()) {
    const live = defaultPlan(season, i + 1)
    assert.equal(dayQuote(reference, day, jobSites()).total,
      live.jobs.reduce((total, job) => total + job.agreed, 0), 'day ' + (i + 1))
  }
})

test('each search area and the overnight timing survive a calendar edit, save and reopen', () => {
  const draft = structuredClone(reference)
  const day = 'orange-cross', night = 'two-flashes'
  assert.equal(draft.missions[day].type, 'sar')
  assert.equal(draft.missions[night].type, 'sar')
  assert.equal(draft.missions.lost.type, 'sar')
  assert.equal(draft.missions.lost.from, 'North woods')
  draft.missions[day].from = 'Southeast woods'
  schedule(draft.days[25], day, 'board')
  draft.edition.nights[26] = day
  delete draft.edition.nights[57]
  const book = save(draft)
  const reopened = reopenSeason(book, reference)
  assert.equal(reopened.edition.nights[26], day)
  assert.equal(reopened.edition.nights[57], undefined)
  const season = newSummer(7)
  const evening = summerPlan(season, 26, book)
  const rescue = evening.jobs.find(j => j.id === day)
  assert.equal(rescue.terms.from, 'Southeast woods')
  assert.ok(rescue.overnight && evening.clock)
  assert.ok(validSummerPlan({ ...season, plan: evening }))
  const morning = summerPlan(season, 57, book)
  assert.ok(!morning.clock && !morning.jobs.find(j => j.id === night).overnight)
  draft.missions[day].from = 'Mill yard'
  assert.ok(validateStory(draft).some(issue => issue.message.includes('search area')))
})
