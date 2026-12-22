import { tents } from './camp.ts'
import { contactBreak, fines, money, notify, phaseOfDay, type Violation } from './daybook.ts'
import { homes, mainStreet, riverside } from './district.ts'
import { cottages } from './lake.ts'
import { people } from './residents.ts'
import { upset } from './sentiment.ts'
import { onDeck, onStreet } from './roadSurface.ts'
import { inTown, townGreen } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

const complaintTicks = 24
const residences = [
  ...homes, ...cottages, riverside.ferryman.lot, riverside.cottage.lot, riverside.bunkhouse.lot,
  mainStreet.hotel.lot,
]
// A fine covers a whole neighbourhood. Reactions depend on the time
// over each actual address, including flats above shops and camp pitches.
const households = people.flatMap(({ id, home }) => {
  const place = home.lot ?? tents.find(t => t === home)
  return place ? [{ id, x: place.x, y: place.y, z: home.lot?.z ?? 0 }] : []
})
export const quietHeight = { day: 25, night: 40 }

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
  notify(day, time, fine.title + ' · Fine −' + money(fine.cents))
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
    record.lowTicks = 0
    record.homeTicks = undefined
    if (f.grounded && landing && record.landingContact === undefined) {
      record.landingContact = time
      if (exempt) notify(day, time, 'Emergency landing · Fine waived')
      else charge(f, landing)
    }
    return
  }

  // Neighbouring houses share one pass. Use the home's surveyed elevation
  // so a roof or a dip in the terrain cannot change the limit mid-pass.
  const night = phaseOfDay(day, time) === 'Night'
  const limit = night ? quietHeight.night : quietHeight.day
  let low = false
  let near = false
  for (const home of residences) {
    const height = z - home.z
    if (height >= limit + 8) continue
    const d2 = (x - home.x) ** 2 + (y - home.y) ** 2
    if (d2 < 36 ** 2) near = true
    if (d2 < 18 ** 2 && height < limit) low = true
  }
  for (const home of households) {
    const { id } = home
    if (z - home.z >= limit || (x - home.x) ** 2 + (y - home.y) ** 2 >= 18 ** 2) {
      if (record.homeTicks?.[id]) delete record.homeTicks[id]
      continue
    }
    const ticks = record.homeTicks ??= {}
    ticks[id] = (ticks[id] ?? 0) + 1
    if (ticks[id] === complaintTicks) upset(f, id)
  }

  if (low) {
    if (record.lastComplaint !== null) record.lastComplaint = time
    else if (++record.lowTicks >= complaintTicks) {
      charge(f, night ? 'night' : 'noise')
      record.lastComplaint = time
    }
  } else {
    record.lowTicks = 0
    if (record.lastComplaint !== null && time - record.lastComplaint >= 4) record.lastComplaint = null
  }

  if (low || (near && !landing && !onGreen(x, y)))
    record.advisory = (night ? 'Night · ' : '') + 'Keep ' + limit + ' m above homes'
  else if (landing === 'town' && z < 42)
    record.advisory = 'Town green only · White corners north of Main Street'
  else if (landing === 'road' && z < 12)
    record.advisory = 'Keep the road clear · Land off the carriageway'
}
