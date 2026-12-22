import type { Controls, Flight } from './flight.ts'
import type { JobId } from './jobs.ts'
import type { ResidentId } from './residents.ts'
import { story } from './story/book.ts'
import { afterWork, opening, respond, type StoryState } from './story/runtime.ts'
import type { Choice, Phase } from './story/schema.ts'
import { nearbyPerson } from './staff.ts'
import { examining } from './admission.ts'
import { dailyPeriod } from './daybook.ts'

export type { Memories } from './story/runtime.ts'
export type TalkInput = 'open' | 'leave' | 'previous' | 'next' | number
export type Conversation = {
  id: ResidentId
  scene: string
  name: string
  role: string
  line: string
  greeting?: string
  choices: Choice[]
  depth: number
  selected: number
  spoken: number
}

const visitorRoles: Partial<Record<ResidentId, string>> = {
  doug: 'Climber',
  lou: 'Birdwatcher',
  robin: 'Hiker',
  sylvie: 'Hotel guest',
}

// Only store stable identifiers. Copying the record on each answer keeps
// this morning's memories intact if the day turns out to be a bad dream.
export function rememberJob(f: Flight, id: ResidentId, helped: JobId) {
  f.memories = afterWork(f.memories, f.day!.morning.number, id, helped)
}

export function storyState(f: Flight, includeOffers = false): StoryState {
  const posted = (f.day?.jobs ?? []).filter(job => !job.offer || (includeOffers && job.offer !== 'standby'))
  const jobs = posted.map(({ id, terms, paid, rescue, visits, aboard, transport }) => {
    const mission = terms ?? story.missions[id]
    let phase: Phase = 'open'
    if (paid) phase = 'paid'
    else if (rescue) phase = rescue.stage === 'search' ? 'search' : 'found'
    else if (mission.type === 'freight') phase = f.kit.place === 'ground' && f.kit.shelf ? 'waiting' : 'collected'
    else if (visits) phase = visits >= (mission.sights?.length ?? 0) ? 'toured' : 'sight'
    return { id, phase, started: aboard, transport, whistle: rescue?.answered, terms }
  })
  return { day: f.day?.morning.number ?? 1, period: dailyPeriod(f.day), jobs, memories: f.memories }
}

export function available(f: Flight, person: ReturnType<typeof nearbyPerson>) {
  if (
    !person ||
    f.crash ||
    f.unattended ||
    f.carry ||
    f.pilot.rappel ||
    f.sliders.handle ||
    f.rider?.person === person ||
    f.kit.transfer ||
    f.kit.place === 'hands' ||
    f.hose.transfer ||
    f.hose.place !== 'pump'
  )
    return
  const { trip, crossing, profile } = person
  // Never stop someone on the stairs, on a crossing, while escorting
  // a patient or before they have finished sitting down in Treatment.
  if (
    crossing ||
    trip?.stairs !== undefined ||
    trip?.climbing !== undefined ||
    examining(trip?.motion) ||
    (trip?.motion === 'cot' && (trip.elapsed < 1.4 || !trip.wait))
  )
    return
  for (const job of f.day?.jobs ?? []) {
    const r = job.rescue
    if (!r || job.paid) continue
    if (r.stage === 'rig' || r.stage === 'descent') return
    if (r.id === profile.id && r.stage !== 'search') return
    if (
      r.id === profile.id &&
      Math.hypot(person.x - f.pilot.x, person.y - f.pilot.y) >= (r.call === 'cliff' ? 1.92 : 1.63)
    )
      return
  }
  return person
}

export function startConversation(f: Flight) {
  const person = available(f, nearbyPerson(f))
  if (!person) return false
  const { id, name, job } = person.profile
  const script = opening(story, storyState(f), id)
  if (!script) return false
  f.conversation = {
    id,
    scene: script.key,
    name,
    role: visitorRoles[id] ?? job,
    line: script.line,
    choices: script.choices,
    depth: 0,
    selected: 0,
    spoken: f.time,
    greeting: script.greeting,
  }
  return true
}

// No pause or dialogue camera. Motion, jumping and boarding still go to
// the pilot. Only the press that asks a question is consumed here.
export function converse(f: Flight, input: Controls, use: boolean) {
  const talk = f.conversation
  const key = input.talk
  if (!talk) return key === 'open' && startConversation(f)
  const { choices, selected, id } = talk
  if (
    key === 'leave' ||
    input.walk?.jump ||
    input.vehicle ||
    input.inspecting ||
    !available(f, nearbyPerson(f, id))
  ) {
    f.conversation = undefined
    return true
  }
  const move = key === 'previous' ? -1 : key === 'next' ? 1 : 0
  const index = move && choices.length > 1 ? (selected + move + choices.length) % choices.length : selected
  if (index !== selected) f.conversation = { ...talk, selected: index }
  // The stick and X can arrive together between two simulation steps.
  if (use || typeof key === 'number') {
    const chosen = choices[typeof key === 'number' ? key : index]
    if (!chosen) {
      f.conversation = undefined
    } else {
      f.memories = respond(
        f.memories,
        f.day?.morning.number ?? 1,
        id,
        talk.scene,
        chosen,
        talk.depth ? choices : undefined,
        talk.greeting,
      )
      f.conversation = {
        ...talk,
        line: chosen.answer,
        choices: chosen.replies ?? [],
        depth: talk.depth + 1,
        selected: 0,
        spoken: f.time,
      }
    }
  }
  return true
}
