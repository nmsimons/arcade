import type { Flight } from './flight.ts'
import { activeCall, notify, type Day } from './daybook.ts'
import { occupant } from './visitors.ts'
import { picnicSites } from './camp.ts'

const breakfast = {
  start: ['Say hello to Mina', 'hello', 'Mina · Jason? Where’s Pepper?\nJason · Still with me. Four years into that weekend.'],
  hello: ['Catch up with Mina', 'invited', 'Mina · How long have you got this time?\nJason · End of summer.\nMina · I meant this morning. I was going to buy you breakfast.'],
  invited: ['Stay for breakfast', 'table', 'Mina · I kept the kitchen table after we split up.\nJason · We sanded that thing in the parking lot till two in the morning.'],
  table: ['Ask how she moved it', 'stairs', 'Mina · Took the legs off. Three flights down, one piece at a time.\nJason · I thought I’d be back to help.\nMina · So did I.'],
  stairs: ['Tell her about winter', 'winter', 'Jason · Eddie’s got a spot for me up north again.\nMina · You always knew the day you were leaving. Coming back was “sometime in March.”'],
  winter: ['Ask about next summer', 'race', 'Mina · I’m organizing a trail race next June. I need a hand at the last water stop. Here’s the date.\nJason · You’d put me on the list?\nMina · In pencil.'],
} as const
export type MinaVisit = typeof breakfast[keyof typeof breakfast][1] | 'pinned'
export function validVisit(value: unknown): value is MinaVisit {
  return value === 'pinned' || Object.values(breakfast).some(([, next]) => next === value)
}

export function breakfastMorning(day: Day) {
  return day.shift && occupant('sylvie', day.morning.number) === 'mina' &&
    !day.jobs.some(j => j.terms?.client === 'mina' || j.terms?.companions?.includes('mina'))
}

export function minaNote(day: Day) {
  const seen = day.shift?.mina
  if (seen === 'pinned') return
  if (seen === 'race') return 'You’ve got Mina’s race card. You can put it on the fridge at home.'
  if (breakfastMorning(day))
    return 'Mina Cho · I’ll be at the picnic table on the east side of Town green most mornings through day 27. Bring Pepper if she’s up.'
}

type Person = Flight['staff'][number]
export const picnic = picnicSites[0]
export function atBreakfast(person: Person) {
  return person.profile.id === 'mina' && person.trip?.period === 'morning' && person.trip.wait > 0 &&
    Math.hypot(person.x - picnic.x, person.y - picnic.y) < 1.8
}

// Each exchange takes one ordinary greeting. Walking away leaves the
// next line available, even if they don't meet again until another day.
export function minaExchange(f: Flight, person: Person) {
  const day = f.day
  if (!atBreakfast(person) || !day?.shift || day.dusk !== null || day.shift.alarm || activeCall(day)) return
  const stage = day.shift.mina ?? 'start'
  if (stage === 'race' || stage === 'pinned') return
  return breakfast[stage]
}

export function talkToMina(f: Flight, person: Person) {
  const line = minaExchange(f, person)
  const day = f.day
  if (!line || !day?.shift) return
  const [, next, text] = line
  const dog = f.pepper
  const broughtPepper = dog?.awake && !dog.ride && Math.hypot(dog.x - person.x, dog.y - person.y) < 6
  day.shift.mina = next
  notify(day, f.time, next === 'hello' && broughtPepper
    ? 'Mina · Pepper! You remember which pocket?\nJason · She checks my left one too. Every morning.'
    : text)
  day.until = f.time + 10
}
