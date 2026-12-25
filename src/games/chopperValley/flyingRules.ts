import { tents } from './camp.ts'
import { contactBreak, fines, money, notify, phaseOfDay, type Violation } from './daybook.ts'
import { occupant } from './visitors.ts'
import { people } from './residents.ts'
import { upset } from './sentiment.ts'
import { onDeck, onStreet } from './roadSurface.ts'
import { inTown, townGreen } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

// Residents remember sustained low passes over their own address,
// including flats above shops and camp pitches. Only landings incur fines.
const disturbanceTicks = 24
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
  if (wasGrounded && f.grounded) return
  const landing = landingRule(x, y)
  const exempt = emergency(f)
  if (f.grounded || exempt) {
    record.homeTicks = undefined
    if (f.grounded && landing && record.landingContact === undefined) {
      record.landingContact = time
      if (exempt) notify(day, time, 'Emergency landing · Fine waived')
      else charge(f, landing)
    }
    return
  }

  const disturbanceHeight = phaseOfDay(day, time) === 'Night' ? 40 : 25
  for (const home of households) {
    const id = day.shift ? occupant(home.id, day.morning.number) : home.id
    if (z - home.z >= disturbanceHeight || (x - home.x) ** 2 + (y - home.y) ** 2 >= 18 ** 2) {
      if (record.homeTicks?.[id]) delete record.homeTicks[id]
      continue
    }
    const ticks = record.homeTicks ??= {}
    ticks[id] = (ticks[id] ?? 0) + 1
    if (ticks[id] === disturbanceTicks) upset(f, id)
  }

  // Crossing town is fine at any height. Only speak up when the pilot is
  // slowing down to land in the street.
  if (landing === 'town' && z < 18 && Math.hypot(f.vx, f.vy) < 9)
    record.advisory = 'Land on Town green · White corners north of Main Street'
  else if (landing === 'road' && z < 12)
    record.advisory = 'Keep clear of the road'
}
