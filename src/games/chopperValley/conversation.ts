import { needsSweep } from './backcountry.ts'
import { breadDone } from './summerStories.ts'
import { gateRepair, supperTonight } from './summerCalendar.ts'
import { watchStation } from './sawdust.ts'
import { ruthVisiting } from './home.ts'
import type { Day } from './daybook.ts'
import { weddingChat, weddingGreeting, weddingGuest } from './wedding.ts'
import { beginScene } from './exchanges.ts'
import { eddieExchange, talkToEddie } from './eddie.ts'
import { atBreakfast, minaExchange, talkToMina } from './mina.ts'
import { roadManifest } from './dispatchHelp.ts'
import type { Controls, Flight } from './flight.ts'
import type { JobId } from './jobs.ts'
import type { ResidentId } from './residents.ts'
import { afterMeeting, afterWork } from './story/runtime.ts'
import { story } from './story/book.ts'
import { treating } from './story/schema.ts'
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
    (profile.id === 'ken' && typeof f.day?.hydroDeparture === 'number') ||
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
    if (r.id === profile.id && (r.stage !== 'search' || needsSweep(r))) return
    if (
      r.id === profile.id &&
      Math.hypot(person.x - f.pilot.x, person.y - f.pilot.y) >= (r.call === 'cliff' ? 1.92 : 1.63)
    )
      return
  }
  return person
}

type Person = Flight['staff'][number]

// Check every booking, even when another job has the wayfinder. A visitor
// can be on a stopover, a patient still on the cot after settlement.
function onAssignment(day: Day, person: Person) {
  const { id } = person.profile
  const { trip } = person
  const shift = day.shift
  if (trip?.period === 'care' || trip?.period === 'arrival' || trip?.motion === 'cot') return true
  if (day.arrival && id === 'kit') return true
  if (id === 'ruth' && ruthVisiting(day)) return true
  if (watchStation(day, id)) return true
  if ((id === 'art' || id === 'joy') && gateRepair(day.morning) && trip?.period !== 'evening') return true
  if (day.morning.number === 49 && (id === 'june' || id === 'hana') && day.jobs.some(j => j.id === 'park-sisters' && j.paid)) return true
  if (supperTonight(day.morning) && (id === 'fran' || id === 'nate' || id === 'mel')) return true
  if (weddingGuest(day, id)) return true
  if (shift?.bread && (id === 'jo' || id === 'june' || (!breadDone(day) && ['art', 'sal', 'ruth'].includes(id)))) return true
  if (shift?.recovery && shift.recovery.stops < roadManifest.length && (id === 'ken' || id === 'bo')) return true
  if (shift && ((id === 'eddie' && [29, 30].includes(day.morning.number)) || atBreakfast(person))) return true
  if (shift?.service && shift.service.stage !== 'ready' && id === 'bo') return true
  if (shift?.orders.active === 'rack' && id === 'leon') return true
  if (shift?.cabin && ['search', 'photos', 'found', 'offered'].includes(shift.cabin.stage) && id === 'ruth') return true
  return day.jobs.some(job => {
    if (job.closed || job.paid || job.offer === 'standby') return false
    const mission = job.terms ?? story.missions[job.id]
    if (job.offer === 'board' && trip?.period !== 'pickup' && !person.injury) return false
    return job.rescue?.id === id || mission.client === id || mission.companions?.includes(id) ||
      mission.contacts?.some(c => c.person === id) || treating(mission, id)
  })
}

function atDinner(day: Day, id: ResidentId) {
  if (!supperTonight(day.morning)) return
  if (id === 'nate') return 'supper'
  if (id !== 'fran') return
  const photo = day.morning.season?.keepsakes?.portrait
  if (!photo?.image) return 'seat'
  return photo.withJason ? photo.first ? 'space' : 'savedSpot' : 'firstPrint'
}

function storyPrompt(f: Flight, person: Person) {
  const { day } = f
  if (!day) return
  const { id, name } = person.profile
  const first = name.split(' ')[0]
  const seen = day.shift?.firstWeek?.seen
  if (id === 'ruth' && ruthVisiting(day)) return seen?.includes('screen') ? undefined : 'Ask Ruth about the swing'
  if (weddingChat(f, id)) return 'Talk to ' + first + ' about the wedding'
  if (breadDone(day) && (id === 'jo' || id === 'june')) {
    const guest = f.staff.find(a => a.profile.id === 'june')?.trip
    if (guest?.company === 'present' && guest.path[guest.next - 1]?.meet === 'jo' && !seen?.includes(id === 'jo' ? 'sinceEaster' : 'wholeList'))
      return 'Ask ' + first + ' about the deliveries'
    return
  }
  const dinner = atDinner(day, id)
  if (dinner) return seen?.includes(dinner) ? undefined : 'Join ' + first + ' for dinner'
  return eddieExchange(f, person)?.prompt ?? minaExchange(f, person)?.[0]
}

// The hint and the action must agree throughout a conversation, including
// Jason's lines and the thank-you that comes before a patient's first reply.
export function greetingTarget(f: Flight, nearby: ReturnType<typeof nearbyPerson>) {
  const person = available(f, nearby)
  if (!person || f.day?.shift?.firstWeek?.turn) return
  const prompt = storyPrompt(f, person)
  if (!prompt) {
    const { day, time } = f
    if (f.conversation || (day && onAssignment(day, person))) return
    if (day) {
      const speaker = person.profile.name.split(' ')[0] + ' · '
      if ((day.until > time && day.notice.startsWith(speaker)) ||
          day.updates?.some(n => n.until > time && n.message.startsWith(speaker))) return
    }
  }
  return { person, prompt }
}

// Helping someone is also a meeting, with no extra gesture or control.
export function rememberMeeting(f: Flight, id: ResidentId) {
  if (f.day) f.memories = afterMeeting(f.memories, f.day.morning.number, id, false)
}

export function startConversation(f: Flight) {
  const person = greetingTarget(f, nearbyPerson(f))?.person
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
  if (f.day?.shift?.ceremony) weddingGreeting(f, id)
  const day = f.day
  if (day && breadDone(day) && (id === 'jo' || id === 'june'))
    beginScene(f, id === 'jo' ? 'sinceEaster' : 'wholeList', { near: id })
  const dinner = day && atDinner(day, id)
  if (dinner) beginScene(f, dinner, { near: id })
  if (id === 'mina') talkToMina(f, person)
  if (id === 'ruth' && day && ruthVisiting(day)) beginScene(f, 'screen', { near: 'ruth' })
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
