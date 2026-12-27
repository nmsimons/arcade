import assert from 'node:assert/strict'
import test from 'node:test'
import { story } from '../src/games/chopperValley/story/book.ts'
import { markEdits, reopenSeason, seasonBook } from '../src/games/chopperValley/story/edition.ts'
import { defaults, unreachable } from '../src/games/chopperValley/story/conversations.ts'
import { checkedStory, validateStory } from '../src/games/chopperValley/story/validate.ts'
import { beginScene, exchange, stepExchanges, validExchanges } from '../src/games/chopperValley/exchanges.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'

const reference = seasonBook(story)
const line = (id, speaker, text, rule = 'auto', to = 'end', otherwise) =>
  ({ id, speaker, text, rule, to, ...(otherwise && { otherwise }) })
const script = {
  title: 'Fog on the ridge', start: { day: 1, when: 'morning' },
  lines: [line('l1','nate','Still there, {pilot}?','reply','next','l3'),
    line('l2','jason','Loud and clear.'), line('l3','fran','I’ll call later.')],
}
function load(t, talks) {
  const draft = structuredClone(reference)
  draft.conversations = talks
  const saved = checkedStory(JSON.parse(JSON.stringify({ ...story, summer: markEdits(draft, reference) })))
  const old = story.summer
  t.after(() => {
    if (old) story.summer = old
    else delete story.summer
  })
  story.summer = saved.summer
  assert.deepEqual(reopenSeason(story.summer, reference).conversations, talks)
}
function morning() {
  const m = summerMorning(7)
  m.season.plan = summerPlan(m.season,1)
  let data = JSON.stringify({morning:m})
  const store = { getItem: () => data, setItem: (_, str) => { data = str } }
  const session = summerSession(store)
  session.flight.time = 9
  return { f: session.flight, reload: () => { session.save(); return summerSession(store).flight } }
}
function advance(f, reply=false) {
  if (!reply && exchange(f)) f.time = exchange(f).until + .01
  stepExchanges(f, { ...neutral, reply })
  return exchange(f)
}

test('a new exchange plays once, restores mid-question and follows either reply or silence', t => {
  load(t, { 'talk-fog': script })
  const {f, reload} = morning()
  const cue = advance(f)
  assert.equal(cue.text, 'Nate · Still there, Jason?')
  assert.ok(cue.reply)
  const resumed = reload()
  assert.deepEqual(exchange(resumed), cue)
  assert.equal(advance(resumed, true).text, 'Jason · Loud and clear.')
  assert.ok(validExchanges(resumed.day.shift.firstWeek))
  assert.equal(advance(f).text, 'Fran · I’ll call later.')
  assert.equal(advance(f), undefined)
  assert.equal(advance(f), undefined)
  assert.deepEqual(f.day.shift.firstWeek.answered, [])
})

test('an original game cue can change speaker and route around the pilot without rewriting shared text', t => {
  const road = structuredClone(defaults.road)
  Object.assign(road.lines[0], { speaker:'fran', rule:'auto', to:'s2' })
  load(t, { road })
  const {f} = morning()
  beginScene(f, 'road')
  assert.match(exchange(f).text, /^Fran · Welcome to Blackwood/)
  assert.equal(exchange(f).reply,false)
  assert.match(advance(f).text, /^Kit · You’re two hours late/)
  assert.deepEqual(unreachable(road.lines),[2])
})

test('a mission can trigger an exchange and its payment can change the next line', t => {
  const talk = structuredClone(script)
  talk.start = {day:1, when:'accepted', mission:'relay'}
  Object.assign(talk.lines[0], { rule:'paid', mission:'relay' })
  load(t, { 'talk-fog': talk })
  for (const paid of [true,false]) {
    const {f} = morning()
    const job = f.day.jobs.find(j=>j.id==='relay')
    assert.equal(advance(f),undefined)
    delete job.offer
    assert.equal(advance(f).reply,false)
    job.paid = paid
    assert.equal(advance(f).text, paid ? 'Jason · Loud and clear.' : 'Fran · I’ll call later.')
  }
})

test('reject unknown speakers, backward links, invalid references and off-calendar triggers', () => {
  const check = mutate => {
    const talk = structuredClone(script)
    mutate(talk)
    const problems = validateStory({ ...reference, conversations: { 'talk-fog':talk } })
    assert.equal(problems[0]?.id,'talk-fog')
    assert.equal(problems[0].section,'dialogue')
  }
  check(t => t.lines[1].to = 'l1')
  check(t => t.lines[0].otherwise = 'missing')
  check(t => t.lines[1].speaker = 'unknown')
  check(t => t.lines[0].text = '')
  check(t => t.start.day = 61)
  check(t => t.start = {day:1,when:'rider',person:'kit'})
  check(t => t.start = {day:1,when:'near',person:'mina'})
  check(t => t.start = {day:1,when:'paid',mission:'last-watch'})
})
