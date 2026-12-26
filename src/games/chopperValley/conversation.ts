import { talkToEddie } from './eddie.ts'
import { talkToMina } from './mina.ts'
import type { Controls, Flight } from './flight.ts'
import type { JobId } from './jobs.ts'
import type { ResidentId } from './residents.ts'
import { afterMeeting, afterWork } from './story/runtime.ts'
import { greeting, type Greeting } from './greeting.ts'
import { familiar, sentiment } from './sentiment.ts'
import { nearbyPerson } from './staff.ts'
import { examining } from './admission.ts'

export type { Memories } from './story/runtime.ts'
export type Conversation = Greeting & { id: ResidentId; responded?: boolean }

export function rememberJob(f: Flight, id: ResidentId, helped: JobId) {
  f.memories = afterWork(f.memories, f.day!.morning.number, id, helped)
}

export function available(f: Flight, person: ReturnType<typeof nearbyPerson>) {
  if (
    !person ||
    f.crash ||
    f.unattended ||
    f.carry ||
    f.pilot.rappel ||
    f.sliders.handle ||
    f.riders.some(r => r.person === person) ||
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
    (profile.id === 'bo' && f.day?.shift?.service?.stage === 'fitting') ||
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

// Helping someone is also a meeting, with no extra gesture or control.
export function rememberMeeting(f: Flight, id: ResidentId) {
  if (f.day) f.memories = afterMeeting(f.memories, f.day.morning.number, id, false)
}

export function startConversation(f: Flight) {
  const person = available(f, nearbyPerson(f))
  if (!person) return false
  const { id } = person.profile
  const repeated = f.memories?.[id]?.met === (f.day?.morning.number ?? 1)
  const hello = greeting(sentiment(f, person), repeated, f.time)
  if (hello.mood === 'happy' && familiar(f, id)) {
    hello.lift *= 1.24
    hello.nod *= 1.2
    hello.rise = .14
  }
  f.conversation = { id, ...hello }
  if (id === 'mina') talkToMina(f, person)
  if (id === 'eddie') talkToEddie(f, person)
  return true
}

// Never reserve a movement key or require a dismissal. A second action
// can help a patient or invite a passenger even during the greeting.
export function converse(f: Flight, input: Controls, use: boolean) {
  const talk = f.conversation
  if (!talk) return
  const age = f.time - talk.started
  const day = f.day?.morning.number ?? 1
  if (!talk.responded && age >= talk.reply) {
    talk.responded = true
    f.memories = afterMeeting(f.memories, day, talk.id)
  }
  if (
    age >= talk.duration || use || input.walk?.jump || input.walk?.drop ||
    input.vehicle || input.inspecting || input.carry || input.callPepper ||
    !available(f, nearbyPerson(f, talk.id))
  ) f.conversation = undefined
}
