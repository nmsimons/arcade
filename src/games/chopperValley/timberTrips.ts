import { takeWalk, walkBetween } from './dailyLife.ts'
import type { Booking } from './daybook.ts'
import { localPoint, pause, trail } from './errands.ts'
import type { Flight } from './flight.ts'
import { depot, springMeadow, stationMeadow } from './lostTimber.ts'

type Person = Flight['staff'][number]
type Spot = Pick<Flight, 'x' | 'y' | 'z'>

const nearby = (p: Spot, meadow: Spot) =>
  Math.abs(p.z - meadow.z) < .42 && Math.hypot(p.x - meadow.x, p.y - meadow.y) <= 19

export const byStation = (p: Spot) => nearby(p, stationMeadow)
export const springPickup = (job: Booking) => job.id === 'plant-press' && job.terms?.from === springMeadow.name
export const stationStop = (job: Booking) => !!job.terms?.stopover && !job.visits
const start = (guest: Person) => trail(guest.x, guest.y, guest.z)
// Wait on the station side of the clearing, in reach of the aircraft
// without walking into a tail boom pointing back towards the platform.
function meeting(f: Flight) {
  const x = Math.max(1374, Math.min(1382, f.x))
  return pause(trail(x, Math.min(613, f.y + 12), 72), 'Waiting by the station', Infinity, -Math.PI / 2, 'signal')
}

// The office is a stop on Vera's walk, so a save on either side of the
// door uses the same itinerary as every other errand. Count the visit
// only once she has had time to read the ledger at the counter.
export function visitingOffice(guest: Person) {
  return guest.trip?.period === 'pickup' && guest.trip.path.some(p => p.lot === depot)
}

export function readLedger(f: Flight, guest: Person) {
  if (!visitingOffice(guest)) {
    if (!f.grounded || !byStation(f) || !byStation(guest)) return false
    const counter = localPoint(depot, 0, { x: 2.45, y: .1 })
    const ledger = pause(counter, 'Checking the date in the ledger', 6, -.75, 'read')
    takeWalk(guest, walkBetween([start(guest), ledger, meeting(f)]), 'pickup')
  }
  const trip = guest.trip!
  return trip.inside === depot && trip.motion === 'read' && trip.elapsed >= 3
}

// The invitation stays live until the normal rear-door approach can
// take over. The pilot and Ines can walk the trail at their own pace.
export function walkToAircraft(f: Flight, guest: Person) {
  const up = byStation(f)
  if (!up && !nearby(f, springMeadow)) return false
  const stop = up ? meeting(f) : pause(trail(1259, 696, 24), 'Waiting by the springs', Infinity, 1.8, 'signal')
  const last = guest.trip?.path.at(-1)
  if (last?.x !== stop.x || last.y !== stop.y) {
    stop.pace = up ? 'pilot' : 2.8
    takeWalk(guest, walkBetween([start(guest), stop]), 'pickup')
  }
  return true
}
