import { stations } from '../destinations.ts'
import { beforePickup, itinerary, onWard } from './itinerary.ts'
import { dayMissions, isRescue, passenger, party, type Period, type Story } from './schema.ts'

export const places = Object.fromEntries(
  Object.entries(stations)
    .map(([key, spot]) => [key, spot.name])
    .sort((a, b) => a[1].localeCompare(b[1])),
)

export function planFor(book: Story, id: string, part: Period, n?: number) {
  const day = n && book.days[n - 1]
  const booking = day
    ? dayMissions(day).find((k) => {
        const mission = book.missions[k]
        return mission && party(mission).includes(id) && (passenger(mission) || isRescue(mission.type))
      })
    : undefined
  const task = booking && book.missions[booking]
  const ride = part === 'morning' && task
  const accident = !!ride && isRescue(ride.type)
  const cot = !!task && !!task.injury && part !== 'morning'
  const call = !!ride && !!day && !!day.calls?.some((c) => c.id === booking)
  const usual = book.cast[id]?.routine?.[part]
  const custom = day && day.lives?.[id]?.[part]?.steps
  const steps =
    (!n
      ? usual
      : ride
        ? beforePickup(book, n, id, accident, call)
        : cot
          ? [onWard(book, n, id, part)]
          : itinerary(book, n, id, part)) ?? []
  const here = accident
    ? 'At the incident site'
    : cot
      ? 'Treatment · Cot'
      : ride
        ? ride.from + ' · Pickup'
        : part === 'morning'
          ? 'Usual starting point'
          : 'Current location'
  return { task, ride, call, accident, cot, steps, here, custom }
}

export function shortPlan(book: Story, n: number, id: string, part: Period) {
  const { steps, here, ride, call, accident } = planFor(book, id, part, n)
  const stop = steps[0]
  if (ride && !call && !accident) {
    const start = stop && stop.at !== 'here' ? places[stop.at].split(' · ')[0] : undefined
    return start ? start + ' → ' + ride.from : 'Pickup at ' + ride.from
  }
  return stop
    ? stop.action + ' · ' + (stop.at === 'here' ? here : places[stop.at].split(' · ')[0])
    : ride
      ? ride.plan
      : ''
}
