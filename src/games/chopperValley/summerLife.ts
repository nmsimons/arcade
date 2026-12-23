import type { Day } from './daybook.ts'
import { story } from './story/book.ts'
import { itinerary } from './story/itinerary.ts'
import type { Period } from './story/schema.ts'
import type { Activity } from './story/stations.ts'
import { roster, seasonLength } from './summerCalendar.ts'

// A passenger's onward plans belong to the journey, even when that
// journey is drawn for a new date. Keep the authored opening intact.
export function activitiesFor(day: Day, id: string, period: Period, authoredOnly = false): Activity[] | undefined {
  const { shift, morning } = day
  if (!shift) return itinerary(story, morning.number, id, period, authoredOnly)
  const page = shift.page
  const repeat = (n: number) => itinerary(story, n, id, period, authoredOnly)
  if (page) {
    // Joy's gate call has moved to another date.
    if (page === 7 && ['sal', 'joy', 'art', 'anita'].includes(id)) return repeat(0)
    return repeat(page)
  }
  const has = (mission: string) => day.jobs.some(j => j.id === mission && !j.closed)
  if (id === 'sal' && has('rounds')) return repeat(8)
  if (id === 'sal' && has('clinic')) return repeat(9)
  if (id === 'miho' && has('survey')) return repeat(12)
  if (id === 'lou' && has('boat-out') && period !== 'morning')
    return period === 'afternoon'
      ? [{ at: 'eastJetty', motion: 'watch', action: 'Watching the first flies on the water' }]
      : [{ at: 'jettyRail', motion: 'look', action: 'One more cast before bed' }]
  if (id === 'doug') {
    if (has('crag')) return repeat(2)
    if (has('return')) return repeat(4)
    if (roster(morning.season!.seed, morning.number - 1) === 'climb') return repeat(3)
    if (morning.number === 83 || morning.number === 84)
      return [{ at: 'highCamp', motion: period === 'morning' ? 'coil' : 'camp', action: 'Waiting for the rock to dry' }]
  }
  if (id === 'fran' || id === 'nate') {
    if (has('last-watch')) {
      if (id === 'fran') return [{ at: 'greenPath', motion: 'list', meet: 'nate', action: 'Signing the last page of the fire log' }]
      if (period !== 'morning') return [{ at: 'green', motion: 'talk', meet: 'fran', action: 'Making plans for the winter' }]
    }
    if (has('watch')) return repeat(6)
    // Routine changes happen on foot. Keep Nate at the lookout whenever
    // a booking needs him on radio or Fran is out checking smoke.
    const relief = has('relief') || !has('smoke-test') && !has('provisions') && !has('field-glasses') &&
      (shift.off || (morning.number % 5 >= 3 && morning.number !== seasonLength))
    if (relief) {
      if (id === 'fran') return repeat(7)
      if (period === 'morning') return [{ at: 'hartKitchen', motion: 'pour', action: 'Making a pot of coffee' }]
      if (period === 'afternoon') return [{ at: 'hartTable', motion: 'read', action: 'Catching up with the valley paper' }]
      return [{ at: 'hartTable', motion: 'eat', action: 'Supper with Mel' }]
    }
    if (id === 'nate' && has('provisions') && period !== 'morning')
      return [{ at: 'fireMap', motion: 'eat', action: 'The red tin this time', after: { mission: 'provisions', when: 'paid' } }]
  }
  return repeat(0)
}

export function beforeHandOff(day: Day, id: string): Activity[] | undefined {
  if (day.shift?.page !== 0) return
  if (id === 'fran' && day.jobs.some(j => j.id === 'watch'))
    return [{ at: 'watchRadio', motion: 'radio', action: 'Keeping watch until Nate arrives' }]
  if (id === 'nate' && day.jobs.some(j => j.id === 'last-watch' || j.id === 'relief'))
    return [{ at: 'fireMap', motion: 'list', action: 'Closing the fire log' }]
}
