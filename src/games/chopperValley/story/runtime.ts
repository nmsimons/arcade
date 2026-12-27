import type { Mission, Story } from './schema.ts'
import { brief } from './brief.ts'

// Only facts about the pilot's history survive a meeting. Keep the
// morning immutable so restarting a day also rolls back its encounters.
type Memory = {
  met?: number
  days?: number
  upset?: number
  helped?: Record<string, number>
  visited?: Record<string, number>
}
export type Memories = Record<string, Memory>
export const dayOf = (story: Story, day: number) => 1 + ((day - 1) % story.days.length)

// Count distinct days, including a handoff without a separate hello.
// Repeated presses and other members of the same booking cannot farm trust.
function contact(before: Memory | undefined, day: number) {
  const days = before?.days ?? (before?.met ? 1 : 0)
  return { ...before, met: day, days: Math.min(3, days + Number(before?.met !== day)) }
}

export function afterWork(memory: Memories | undefined, day: number, person: string, job: string): Memories {
  const before = memory?.[person]
  return { ...memory, [person]: { ...contact(before, day), helped: { ...before?.helped, [job]: day } } }
}

export function afterMeeting(memory: Memories | undefined, day: number, person: string, greet = true): Memories {
  const before = memory?.[person]
  const next = contact(before, day)
  if (greet) {
    for (const [job, paid] of Object.entries(before?.helped ?? {}))
      if (paid === day) next.visited = { ...next.visited, [job]: day }
  }
  return { ...memory, [person]: next }
}

export function overnight(memory: Memories | undefined, day: number) {
  if (!memory) return
  const next = { ...memory }
  for (const [person, m] of Object.entries(memory)) {
    if (m.upset === undefined || m.upset >= day) continue
    next[person] = { ...m }
    delete next[person].upset
    if (!Object.keys(next[person]).length) delete next[person]
  }
  return next
}

// Early saves remembered individual lines. Recover the last actual day
// of contact and completed work, discarding all dialogue and choices.
export function restoreMemories(saved?: Memories): Memories | undefined {
  if (!saved) return
  const result: Memories = {}
  for (const [id, memory] of Object.entries(saved)) {
    const old = memory as { heard?: Record<string, number>; met?: Record<string, number> | number }
    const visits = { ...old.heard, ...(typeof old.met === 'object' && old.met) }
    const m: Memory = {}
    const last = typeof old.met === 'number' ? old.met : Math.max(0, ...Object.values(visits))
    if (last) m.met = last
    if (memory.days && Number.isInteger(memory.days) && memory.days > 0 && memory.days <= 3) m.days = memory.days
    if (memory.helped) m.helped = memory.helped
    if (memory.visited) m.visited = memory.visited
    if (memory.upset !== undefined) m.upset = memory.upset
    for (const [job, paid] of Object.entries(m.helped ?? {}))
      if (Object.entries(visits).some(([key, day]) => key.split('.')[0] === 'after-' + job && day === paid))
        m.visited = { ...m.visited, [job]: paid }
    result[id] = m
  }
  return result
}

// A brief can depend on work done earlier in this rotation. An optional
// visit means the pilot went back to the client after payment that day.
export function requestFor(book: Story, day: number, id: string, memories?: Memories, terms?: Mission) {
  const mission = terms ?? book.missions[id]
  // On the summer calendar these are short follow-ups, independent of
  // the old story rotation. An accident cannot pick up a fortnight-old
  // trail or imply that yesterday's delivery was made weeks ago.
  const start = terms ? day - (id === 'ledge' ? 2 : 6) : day - dayOf(book, day)
  const match = mission.briefs?.slice().reverse().find(b => {
    const prior = terms && book.summer
    const client = (prior && prior.missions[b.after]?.client) || book.missions[b.after]?.client
    const key = (prior && prior.edition?.originals[b.after]) || b.after
    const m = memories?.[client]
    const paid = m?.helped?.[key]
    return paid && paid > start && paid <= day && (!b.visit || m?.visited?.[key] === paid)
  })
  return match?.request ?? brief(mission)
}
