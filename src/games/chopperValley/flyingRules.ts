import { neighbours } from './district.ts'
import { movedIn } from './home.ts'
import { tents } from './camp.ts'
import { contactBreak, fines, money, notify, pending, phaseOfDay, type Violation } from './daybook.ts'
import { destination, order } from './jobs.ts'
import { occupant } from './visitors.ts'
import { people } from './residents.ts'
import { upset } from './sentiment.ts'
import { onDeck, onStreet } from './roadSurface.ts'
import { inTown, townGreen } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

// Residents remember sustained low passes over their own address,
// including flats above shops and camp pitches. Only landings incur fines.
const disturbanceTicks = 24
export const roadGrace = 5
const households = people.flatMap(({ id, home }) => {
  const place = home.lot ?? tents.find(t => t === home)
  return place ? [{ id, x: place.x, y: place.y, z: home.lot?.z ?? 0 }] : []
})

function emergency(f: WorkingFlight) {
  if (f.engine.stage === 'flameout') return true
  return f.riders.some(r => !r.truck && r.mode === 'riding' &&
    f.day.jobs.some(j => !j.paid && j.rescue?.id === r.person.profile.id))
}

export const onGreen = (x: number, y: number) =>
  Math.abs(x - townGreen.x) <= 8 && Math.abs(y - townGreen.y) <= 7

function landingRule(x: number, y: number) {
  if (inTown(x, y)) {
    // The corner strips are at ±6 by ±5 m. Allow a skid's width of drift.
    if (!onGreen(x, y)) return 'town'
  } else if (onStreet(x, y) || onDeck(x, y)) return 'road'
}

function charge(f: WorkingFlight, kind: Violation) {
  const { day, time } = f
  const fine = fines[kind]
  day.record.counts[kind]++
  day.record.total += fine.cents
  notify(day, time, fine.title + ' · ' + money(fine.cents) + ' fine')
}

export function checkFlying(f: WorkingFlight, wasGrounded: boolean) {
  const { x, y, z, day, time } = f
  const record = day.record
  record.advisory = ''
  // One arrival includes every bounce. Count clear time from the last
  // contact, including a stop on the ground, not from the first charge.
  if (record.landingContact !== undefined) {
    if (time - record.landingContact >= contactBreak) record.landingContact = undefined
    else if (f.grounded) record.landingContact = time
  }
  // Only continuous time on the pavement counts. A lift-off cancels
  // the warning, while a charged landing still uses the bounce guard.
  if (!f.grounded) record.roadSince = undefined
  if (wasGrounded && f.grounded && record.roadSince === undefined) return
  const landing = landingRule(x, y)
  const exempt = emergency(f)
  if (f.grounded || exempt) {
    record.homeTicks = undefined
    if (landing !== 'road') record.roadSince = undefined
    if (f.grounded && landing && record.landingContact === undefined) {
      if (landing === 'road' && !exempt) {
        record.roadSince ??= time
        const left = roadGrace - (time - record.roadSince)
        if (left > 1e-8) {
          record.advisory = 'Clear the road · ' + Math.ceil(left) + ' s until fine'
          return
        }
      }
      record.roadSince = undefined
      record.landingContact = time
      if (exempt) notify(day, time, 'Emergency landing · Fine waived')
      else charge(f, landing)
    }
    return
  }

  const disturbanceHeight = phaseOfDay(day, time) === 'Night' ? 40 : 25
  for (const home of households) {
    const id = day.shift ? occupant(home.id, day.morning.number) : home.id
    const address = id === 'kit' && movedIn(day) ? neighbours.pilot.lot : home
    if (z - address.z >= disturbanceHeight || (x - address.x) ** 2 + (y - address.y) ** 2 >= 18 ** 2) {
      if (record.homeTicks?.[id]) delete record.homeTicks[id]
      continue
    }
    const ticks = record.homeTicks ??= {}
    ticks[id] = (ticks[id] ?? 0) + 1
    if (ticks[id] === disturbanceTicks) upset(f, id)
  }

  // Lifting out of the green and approaching it can look identical in
  // plan view. Only warn on a low, slow descent outside the markings.
  if (landing === 'town' && !wasGrounded && z < 18 && f.vz < -.35 && Math.hypot(f.vx, f.vy) < 9) {
    // A heavy takeoff can dip again as Jason tilts forward. Don't send
    // him back to a completed pickup. A tour's return leg still counts.
    const job = day.jobs[day.selected]
    if (job?.aboard && pending(job) && order(job).from === townGreen.name && destination(f, job) !== townGreen.name) return
    record.advisory = money(fines.town.cents) + ' fine if you land here'
  } else if (landing === 'road' && z < 12)
    record.advisory = 'Keep clear of the road'
}
