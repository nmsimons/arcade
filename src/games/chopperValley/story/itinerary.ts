import { dayOf } from './runtime.ts'
import type { Period, Story } from './schema.ts'
import type { Activity } from './stations.ts'

// These are the same directions in the timeline, a rehearsal and a
// working day. A booking takes over as soon as the person asks for a ride.
export function itinerary(book: Story, n: number, id: string, part: Period, meeting = false) {
  const page = book.days[dayOf(book, n) - 1]
  const steps = page?.lives?.[id]?.[part]?.steps ?? (meeting ? undefined : book.cast[id]?.routine?.[part])
  const ids = book.edition?.originals
  if (!ids || !steps?.some(s => s.after && ids[s.after.mission])) return steps
  return steps.map(s => s.after && ids[s.after.mission] ?
    { ...s, after: { ...s.after, mission: ids[s.after.mission] } } : s)
}

export const bedside = {
  rest: 'Rest',
  eat: 'Eat a sandwich',
  letter: 'Read a letter',
  list: 'Write on a clipboard',
}
export function onWard(book: Story, n: number, id: string, part: Period): Activity {
  const step = itinerary(book, n, id, part, true)?.at(-1)
  return step?.at === 'here' && Object.hasOwn(bedside, step.motion)
    ? step
    : { at: 'here', motion: 'rest', action: 'Resting in Treatment' }
}

// Changing a client or moving a call to the board should update
// the rehearsal, the editor and the actual morning in the same way.
export function beforePickup(book: Story, n: number, id: string, rescue: boolean, radio: boolean): Activity[] {
  const steps = itinerary(book, n, id, 'morning', true) ?? []
  if (!radio) return rescue ? [] : steps.slice(0, 1)
  if (rescue && !steps.length)
    return [{ at: 'here', motion: 'look', action: 'Taking in the view' }]
  return steps.map((s) => ({
    at: rescue ? 'here' : s.at,
    motion: rescue && s.motion === 'paw' ? 'look' : s.motion,
    action: s.action,
    seconds: s.seconds,
  }))
}
