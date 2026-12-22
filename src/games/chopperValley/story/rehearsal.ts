import type { Booking } from '../daybook.ts'
import { dayIDs, personalScene } from './library.ts'
import { afterWork, linesFor, opening, requestFor, respond, type Memories, type StoryState } from './runtime.ts'
import {
  dayMissions,
  eventScene,
  isRescue,
  type Choice,
  type Mission,
  type Phase,
  type Story,
  type StoryEvent,
} from './schema.ts'

function stage(type: Mission['type']): Phase {
  if (type === 'freight') return 'waiting'
  if (isRescue(type)) return 'search'
  return 'open'
}

// Rehearsal only models the board, acceptance and payment. Use those
// real transitions for dispatch copy without guessing a journey or reply.
export function dispatchState(book: Story, day: number, bookings: Booking[]): StoryState {
  const jobs: StoryState['jobs'] = []
  let memories: Memories = {}
  for (const { id, offer, paid } of bookings) {
    if (offer === 'standby') continue
    const m = book.missions[id]
    if (paid) memories = afterWork(memories, day, m.client, id)
    const phase = paid ? 'paid' : offer && isRescue(m.type) ? 'open' : stage(m.type)
    jobs.push({ id, phase })
  }
  return { day, jobs, memories }
}

// Construct the circumstances of an encounter. Then let the game's
// normal precedence and memory rules decide what the player will hear.
export function situation(book: Story, key: string, cue?: StoryEvent, afterDay = 0): StoryState {
  const entry = book.events.find((e) => e.effect === 'scene' && e.scene === key)
  const owner =
    cue?.effect === 'request'
      ? cue.target
      : Object.keys(book.missions).find((id) => [book.missions[id].before, book.missions[id].after].includes(key))
  const trigger = { ...entry?.when, ...cue?.when }
  const job = trigger.mission ?? owner
  const scheduled =
    job && dayIDs(book, job).find((n) => n > afterDay && (!owner || dayMissions(book.days[n - 1]).includes(owner)))
  const personal = !job && !cue && personalScene(book, key)
  if (personal) {
    const work = dayMissions(book.days[personal.day - 1])
    const paid =
      personal.period === 'morning'
        ? []
        : personal.period === 'evening'
          ? work
          : work.filter((id) => book.missions[id].client !== book.scenes[key].person).slice(0, 1)
    return { ...personal, jobs: paid.map((id) => ({ id, phase: 'paid' as const, started: true })) }
  }
  const day = trigger.day ?? (scheduled || 1)
  const memories: Memories = {}
  const jobs: StoryState['jobs'] = []
  if (job || trigger.day) {
    // Give an unscheduled draft a private shift, without accidentally
    // adding a second booking for the same customer on day one.
    const list = new Set(job && !scheduled && !trigger.day ? [] : book.days[day - 1]?.jobs)
    if (job) list.add(job)
    if (owner) list.add(owner)
    // A later call can involve someone whose earlier errand has just
    // ended. Rehearse the same prerequisites as the dispatch radio.
    const paid = new Set<string>()
    const calls = book.days[day - 1]?.calls
    for (const id of list) {
      const call = calls?.find((c) => c.id === id)
      if (call?.when === 'completed' || call?.when === 'accepted') {
        list.add(call.after)
        if (call.when === 'completed') paid.add(call.after)
      }
    }
    for (const id of list) {
      const m = book.missions[id]
      if (!m) continue
      let phase = m.after === key || paid.has(id) ? 'paid' : stage(m.type)
      if (id === trigger.mission && trigger.phase && trigger.phase !== 'open') phase = trigger.phase
      const evidence = id === trigger.mission ? { transport: trigger.transport, whistle: trigger.whistle } : {}
      jobs.push({ id, phase, started: ['sight', 'toured', 'aboard', 'paid'].includes(phase), ...evidence })
      if (phase === 'paid') memories[m.client] = { helped: { [id]: day } }
    }
  }
  if (trigger.completed) {
    const previous = trigger.completed
    const who = book.missions[previous]?.client
    if (who) {
      const helped = {
        ...memories[who]?.helped,
        [previous]:
          dayIDs(book, previous)
            .filter((n) => n <= day)
            .at(-1) ?? day,
      }
      memories[who] = { ...memories[who], helped }
    }
  }
  for (const when of [entry?.when, cue?.when]) {
    const signal = when?.heard?.[0]
    if (!signal) continue
    const scene = book.scenes[signal.split('.')[0]]
    if (!scene) continue
    const who = scene.person
    const completed = when?.completed
    const client = completed && book.missions[completed]?.client
    const date = (completed && client && memories[client]?.helped?.[completed]) || day
    memories[who] = { ...memories[who], heard: { ...memories[who]?.heard, [signal]: date } }
  }
  if (!job && !trigger.day) {
    // An everyday conversation belongs on a day when this person
    // is free. For instance Kit is busy with the relay on day one.
    for (const [i, d] of book.days.entries()) {
      if (i < afterDay) continue
      const state = {
        day: i + 1,
        memories,
        jobs: d.jobs.map((id) => ({ id, phase: stage(book.missions[id].type) })),
      }
      const script = opening(book, state, book.scenes[key].person)
      if (script?.key === key && (!cue || script.matched.includes(cue.id))) return state
    }
  }
  return { jobs, day, memories }
}

// See what the writer's completed work changes later in this rotation.
// Stage the encounter, but replace its invented backstory with receipts
// from the dispatch rehearsal. Both readings use the game's precedence.
export function laterLines(book: Story, day: number, paid: string[]) {
  let memories: Memories = {}
  for (const id of paid) memories = afterWork(memories, day, book.missions[id].client, id)
  const lines = []
  for (const event of book.events) {
    const job = event.when.completed
    if (!job || !paid.includes(job) || event.when.heard) continue
    const key = eventScene(book, event)
    const person = book.scenes[key]?.person
    if (!person) continue
    const stage = situation(book, key, event, day)
    if (stage.day <= day || stage.jobs.some((j) => j.id === job && j.phase === 'paid')) continue
    const without = structuredClone(memories)
    delete without[book.missions[job].client].helped?.[job]
    const atEncounter = (receipts: Memories) => {
      for (const future of stage.jobs)
        if (future.phase === 'paid') {
          receipts = afterWork(receipts, stage.day, book.missions[future.id].client, future.id)
        }
      return { ...stage, memories: receipts }
    }
    const current = atEncounter(memories)
    const skipped = atEncounter(without)
    const result = { id: event.id, day: stage.day, job, memories, without }
    if (event.effect === 'request') {
      const message = requestFor(book, current, event.target)
      if (message.event !== event.id) continue
      const prior = requestFor(book, skipped, event.target).line
      if (message.line !== prior) lines.push({ ...result, line: message.line, prior, target: event.target })
    } else {
      const talk = opening(book, current, person)
      if (!talk?.matched.includes(event.id)) continue
      const isQuestion = event.effect === 'question'
      const line = isQuestion ? event.question.prompt : talk.line
      const prior = isQuestion ? 'This question is unavailable.' : opening(book, skipped, person)?.line
      if (line !== prior) lines.push({ ...result, line, prior, person, isQuestion })
    }
  }
  return lines.sort((a, b) => a.day - b.day || Number('target' in b) - Number('target' in a))
}

export type Step = { say: string } | { return: true }
export function readThrough(book: Story, key: string, steps: Step[], cue?: StoryEvent) {
  const scene = book.scenes[key]
  const state = situation(book, key, cue)
  const inGame = () => opening(book, state, scene.person)
  const selected = inGame()
  const request = cue?.effect === 'request' ? requestFor(book, state, cue.target) : undefined
  const active =
    selected?.key === key && (!cue || (request ? request.event === cue.id : selected.matched.includes(cue.id)))
  const connected =
    book.cast[scene.person].scene === key ||
    !!personalScene(book, key) ||
    book.events.some((e) => e.effect === 'scene' && e.scene === key) ||
    Object.values(book.missions).some((m) => [m.before, m.after].includes(key))
  const read = () => (active ? inGame()! : linesFor(book, state, key, cue ? [cue] : [])!)
  let { line, choices, greeting } = read()
  const transcript: { pilot: boolean; line: string }[] = []
  let depth = 0
  let last: Choice | undefined
  for (const step of steps) {
    if ('return' in step) {
      const revisit = read()
      line = revisit.line
      choices = revisit.choices
      greeting = revisit.greeting
      depth = 0
      last = undefined
      transcript.length = 0
    } else {
      const c = choices.find((choice) => choice.id === step.say)
      if (!c) break
      state.memories = respond(
        state.memories,
        state.day,
        scene.person,
        key,
        c,
        depth ? choices : undefined,
        greeting,
      )
      transcript.push({ pilot: false, line }, { pilot: true, line: c.prompt })
      line = c.answer
      choices = c.replies ?? []
      depth++
      last = c
    }
  }
  return { line, choices, transcript, last, active, connected, request, other: selected?.key }
}
