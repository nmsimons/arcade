import {
  type Call,
  type Mission,
  type Story,
  type StoryDay,
  dayMissions,
  isRescue,
  passenger,
  roles,
} from './schema.ts'

export const timings = {
  board: 'Scheduled',
  'check-in': 'At check-in',
  delay: 'After a delay',
  accepted: 'When a job is accepted',
  completed: 'When a job is finished',
  either: 'After a delay or a job',
}
export type Timing = keyof typeof timings
export function callFor(day: StoryDay, id: string) {
  return day.calls?.find((c) => c.id === id)
}

// If dispatch is the only source of work, start the shift with a call.
export function initialTiming(day: StoryDay, radio: boolean): Timing {
  return radio ? (dayMissions(day).length ? 'delay' : 'check-in') : 'board'
}

// Only a payment can advance the daylight. A timer or an acceptance
// can happen before then, unless accepting itself depends on a payment.
export function earliestPeriod(day: StoryDay, id: string) {
  const seen = new Set<string>()
  let call = callFor(day, id)
  while (call?.when === 'accepted' && !seen.has(call.id)) {
    seen.add(call.id)
    call = callFor(day, call.after)
  }
  return call?.when === 'completed' ? 'afternoon' : 'morning'
}
export function describeCall(book: Story, call?: Call) {
  if (!call) return 'On the morning board'
  if (call.when === 'check-in') return 'At first check-in'
  const other = 'after' in call ? '“' + (book.missions[call.after]?.title ?? 'missing job') + '”' : ''
  if (call.when === 'accepted') return 'On accepting ' + other
  if (call.when === 'completed') return 'On finishing ' + other
  const delay = 'seconds' in call ? call.seconds + ' sec after check-in' : ''
  return call.when === 'either' ? delay + ' or on finishing ' + other + ', whichever comes first' : delay
}
function unschedule(day: StoryDay, id: string) {
  day.jobs = day.jobs.filter((k) => k !== id)
  if (day.calls) day.calls = day.calls.filter((c) => c.id !== id)
  if (!day.calls?.length) delete day.calls
}
export function takeOffDay(day: StoryDay, id: string) {
  unschedule(day,id)
  for(const plan of Object.values(day.lives??{}))
    for(const part of Object.values(plan))
      for(const step of part.steps??[])if(step.after?.mission===id)delete step.after
}
export function schedule(day: StoryDay, id: string, when: Timing) {
  const previous = callFor(day, id)
  if (when === 'board') {
    if (!day.jobs.includes(id)) {
      unschedule(day, id)
      day.jobs.push(id)
    }
    return
  }
  const after = previous && 'after' in previous ? previous.after : (dayMissions(day).find((k) => k !== id) ?? '')
  const seconds = previous && 'seconds' in previous ? previous.seconds : 45
  let call: Call
  if (when === 'check-in') call = { id, when }
  else if (when === 'delay') call = { id, when, seconds }
  else if (when === 'either') call = { id, when, after, seconds }
  else call = { id, when, after }
  if (day.calls && previous) day.calls[day.calls.indexOf(previous)] = call
  else {
    unschedule(day, id)
    day.calls ??= []
    day.calls.push(call)
  }
}
export function participants(m: Mission) {
  const cast = new Map<string, string>()
  cast.set(m.client, isRescue(m.type) ? 'Patient' : passenger(m) ? 'Passenger' : 'Client')
  for (const c of m.contacts ?? []) cast.set(c.person, roles[c.role])
  if (isRescue(m.type)) {
    cast.set('sal', 'Doctor')
    if (m.injury) cast.set('anita', 'Paramedic')
  }
  return cast
}
export function partIn(book: Story, id: string, who: string) {
  const m = book.missions[id]
  const role = participants(m).get(who)
  if (role) return role
  for (const e of book.events) {
    if (e.effect === 'scene' && e.when.mission === id && book.scenes[e.scene]?.person === who)
      return 'Conversation'
  }
}
