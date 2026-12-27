import { beginScene } from './exchanges.ts'
import type { Flight } from './flight.ts'
import { activeCall, type Day } from './daybook.ts'
import { occupant } from './visitors.ts'
import { picnicSites } from './camp.ts'

const breakfast = {
  start: ['Say hello to Mina', 'hello', 'weekend'],
  hello: ['Catch up with Mina', 'invited', 'thisMorning'],
  invited: ['Stay for breakfast', 'table', 'table'],
  table: ['Ask how she moved it', 'stairs', 'stairs'],
  stairs: ['Talk about winter', 'winter', 'march'],
  winter: ['Ask about next summer', 'race', 'pencil'],
} as const
export type MinaVisit = typeof breakfast[keyof typeof breakfast][1] | 'pinned'
export function validVisit(value: unknown): value is MinaVisit {
  return value === 'pinned' || Object.values(breakfast).some(([, next]) => next === value)
}

export function breakfastMorning(day: Day) {
  return day.shift && occupant('sylvie', day.morning.number) === 'mina' &&
    !day.jobs.some(j => j.terms?.client === 'mina' || j.terms?.companions?.includes('mina'))
}

// The pickup on North bank takes Jason out of town. Only make a date
// if they exchanged the card before today, even if it's on the fridge.
export function meetingMina(day: Day) {
  const card = day.morning.season?.keepsakes?.mina
  return day.morning.number === 27 && (card === 'race' || card === 'pinned') &&
    !day.shift?.firstWeek?.seen.some(id => id === 'goodbye' || id === 'onTime') && day.dusk === null
}

export function minaNote(day: Day) {
  const seen = day.shift?.mina
  if (meetingMina(day)) return day.shift?.firstWeek?.answered.includes('bus')
    ? 'Kit got through. Mina’s waiting by the picnic table on the east side of Town green.'
    : 'Mina Cho · Meet me at our picnic table on Town green at noon? My bus leaves at twelve fifteen.'
  if (seen === 'pinned') return
  if (seen === 'race') return 'You’ve got Mina’s race card. You can put it on the fridge at home.'
  if (breakfastMorning(day))
    return 'Mina Cho · I’ll be at the picnic table on the east side of Town green most mornings through day 27. Bring Pepper if she’s up.'
}

type Person = Flight['staff'][number]
export const picnic = picnicSites[0]
export function atBreakfast(person: Person) {
  return person.profile.id === 'mina' && (person.trip?.period === 'morning' || person.trip?.period === 'afternoon') && person.trip.wait > 0 &&
    Math.hypot(person.x - picnic.x, person.y - picnic.y) < 1.8
}

// Each exchange takes one ordinary greeting. Walking away leaves the
// next line available, even if they don't meet again until another day.
export function minaExchange(f: Flight, person: Person) {
  const day = f.day
  if (!atBreakfast(person) || !day?.shift || day.dusk !== null || day.shift.alarm || activeCall(day)) return
  const stage = day.shift.mina ?? 'start'
  if (stage === 'race' || stage === 'pinned') {
    const story = day.shift.firstWeek
    if (meetingMina(day)) return ['Say goodbye to Mina', stage, story?.answered.includes('bus') ? 'goodbye' : 'onTime'] as const
    return
  }
  return breakfast[stage]
}

export function talkToMina(f: Flight, person: Person) {
  const line = minaExchange(f, person)
  const day = f.day
  if (!line || !day?.shift) return
  const [, next, scene] = line
  const dog = f.pepper
  const broughtPepper = dog?.awake && !dog.ride && Math.hypot(dog.x - person.x, dog.y - person.y) < 6
  day.shift.mina = next
  beginScene(f, next === 'hello' && broughtPepper ? 'reunion' : scene, { near: 'mina' })
}
