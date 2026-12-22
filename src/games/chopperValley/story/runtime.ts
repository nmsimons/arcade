import {
  chooseIn,
  type Choice,
  type Mission,
  type Period,
  type Phase,
  type Story,
  type StoryEvent,
  type Trigger,
} from './schema.ts'

import { brief } from './brief.ts'

// Durable keys only. A morning can outlive the words, punctuation or
// order of choices that originally created this memory.
type Memory = {
  scene?: string
  answer?: string
  greeting?: string
  day?: number
  heard?: Record<string, number>
  helped?: Record<string, number>
}
export type Memories = Record<string, Memory>
export type StoryState = {
  day: number
  period?: Period
  jobs: ({ id: string; phase: Phase; started?: boolean; terms?: Mission } & Pick<
    Trigger,
    'transport' | 'whistle'
  >)[]
  memories?: Memories
}
export const dayOf = (story: Story, day: number) => 1 + ((day - 1) % story.days.length)

// Keep receipts separate from conversations. Completing a job never
// implies the pilot chose a particular answer at either end.
export function afterWork(memory: Memories | undefined, day: number, person: string, job: string): Memories {
  const before = memory?.[person]
  const helped = { ...before?.helped, [job]: day }
  return { ...memory, [person]: { ...before, helped, scene: undefined, answer: undefined } }
}

function heard(story: Story, state: StoryState, key: string) {
  const person = story.scenes[key.split('.')[0]]?.person
  return state.memories?.[person]?.heard?.[key]
}

export function applies(story: Story, state: StoryState, when: Trigger) {
  if (when.day && dayOf(story, state.day) !== when.day) return false
  if (when.mission) {
    const job = state.jobs.find((j) => j.id === when.mission)
    if (!job || job.terms) return false
    if (when.transport && when.transport !== job.transport) return false
    if (when.whistle && !job.whistle) return false
    const phase = when.phase ?? 'open'
    if (
      phase === 'open'
        ? job.phase === 'paid'
        : phase === 'aboard'
          ? !job.started || job.phase === 'paid'
          : phase !== job.phase
    )
      return false
  }
  if (when.completed) {
    const person = story.missions[when.completed]?.client
    const done = state.memories?.[person]?.helped?.[when.completed]
    // A flight from a previous turn of the rota cannot establish that
    // the pilot was present yesterday on a day they skipped this time.
    if (!done || done <= state.day - dayOf(story, state.day)) return false
  }
  // A promise made on an earlier trip doesn't count if the pilot
  // stayed quiet on the most recent one.
  return (
    !when.heard ||
    when.heard.some((key) => {
      const said = heard(story, state, key)
      if (!said) return false
      const scene = key.split('.')[0]
      const belongsTo = (id: string) => {
        const job = story.missions[id]
        return (
          job &&
          (scene === job.before ||
            scene === job.after ||
            story.events.some((e) => e.effect === 'scene' && e.when.mission === id && e.scene === scene))
        )
      }
      if (when.completed && belongsTo(when.completed)) {
        const person = story.missions[when.completed].client
        return said === state.memories?.[person]?.helped?.[when.completed]
      }
      if (when.mission && belongsTo(when.mission)) return said === state.day
      return true
    })
  )
}

export function requestFor(story: Story, state: StoryState, id: string) {
  const terms = state.jobs.find((j) => j.id === id)?.terms
  if (terms) return { line: brief(terms) }
  for (let i = story.events.length - 1; i >= 0; i--) {
    const e = story.events[i]
    if (e.effect === 'request' && e.target === id && applies(story, state, e.when))
      return { line: e.line, event: e.id }
  }
  return { line: brief(story.missions[id]) }
}

export function opening(story: Story, state: StoryState, person: string) {
  const plans = story.days[dayOf(story, state.day) - 1].lives?.[person]
  let key = plans?.[state.period ?? 'morning']?.scene ?? story.cast[person]?.scene
  const booking = state.jobs.find((job) => (job.terms ?? story.missions[job.id])?.client === person)
  if (booking) {
    const job = booking.terms ?? story.missions[booking.id]
    const scene = booking.phase === 'paid' ? job.after : job.before
    if (story.scenes[scene]?.person === person) key = scene
  }
  // Select the situation before applying lines or extra questions. Later
  // matches on the same line can make a more specific callback.
  const events = story.events.filter(
    (e) => e.effect !== 'request' && story.scenes[e.scene]?.person === person && applies(story, state, e.when),
  )
  for (const event of events) if (event.effect === 'scene') key = event.scene
  return linesFor(story, state, key, events)
}

export function linesFor(story: Story, state: StoryState, key: string, events: StoryEvent[]) {
  const script = story.scenes[key]
  if (!script) return
  const person = script.person
  const memory = state.memories?.[person]
  const recent =
    memory?.scene === key && memory.answer && (memory.day === state.day || key === story.cast[person]?.scene)
  const last = recent ? memory?.answer : undefined
  let line = script.opening
  let sceneEvent, lineEvent, questionEvent
  let extra: Choice | undefined
  let prior = last ? chooseIn(script.choices, last) : undefined
  for (const event of events) {
    if (event.effect === 'request' || event.scene !== key) continue
    if (event.effect === 'scene') sceneEvent = event.id
    if (event.effect === 'opening') {
      line = event.line
      lineEvent = event.id
    }
    if (event.effect === 'question') {
      if (last && !prior) prior = chooseIn([event.question], last)
      if (!heard(story, state, key + '.' + event.question.id)) {
        extra = event.question
        questionEvent = event.id
      }
    }
  }
  // A new greeting can be the consequence of the pilot's last answer.
  // Only reuse the ordinary reply if the situation is still the same.
  const greeting = lineEvent
  if (prior?.recall && memory?.greeting === greeting) {
    line = prior.recall
    lineEvent = undefined
  }
  const matched = [sceneEvent, lineEvent, questionEvent].filter((id) => id !== undefined)
  const choices = script.choices.slice()
  if (last && choices[0]?.id === last) choices.push(choices.shift()!)
  if (extra) choices.unshift(extra)
  return { key, line, choices, matched, greeting }
}

export function respond(
  memory: Memories | undefined,
  day: number,
  person: string,
  key: string,
  choice: Choice,
  alternatives?: Choice[],
  greeting?: string,
) {
  const before = memory?.[person]
  const heard = { ...before?.heard }
  // Mutually exclusive replies should not both be recalled as promises.
  function forget(other: Choice) {
    delete heard[key + '.' + other.id]
    other.replies?.forEach(forget)
  }
  for (const other of alternatives ?? []) if (other.id !== choice.id) forget(other)
  heard[key + '.' + choice.id] = day
  return { ...memory, [person]: { ...before, scene: key, answer: choice.id, day, heard, greeting } }
}
