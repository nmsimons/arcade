import { fines, money, notify, phaseOfDay, type Violation } from './daybook.ts'
import { homes, mainStreet, riverside } from './district.ts'
import { cottages } from './lake.ts'
import { onDeck, onStreet } from './roadSurface.ts'
import { inTown, townGreen } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

const residences = [
  ...homes, ...cottages, riverside.ferryman.lot, riverside.cottage.lot, riverside.bunkhouse.lot,
  mainStreet.hotel.lot,
]
export const quietHeight = { day: 25, night: 40 }

function emergency(f: WorkingFlight) {
  if (f.engine.stage === 'flameout') return true
  const passenger = f.rider?.mode === 'riding' && !f.rider.truck && f.rider.person.profile.id
  return passenger && f.day.jobs.some(j => !j.paid && j.rescue?.id === passenger)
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
  if (wasGrounded && f.grounded) return
  const landing = landingRule(x, y)
  const exempt = emergency(f)
  if (f.grounded || exempt) {
    record.lowTicks = 0
    if (f.grounded && landing) {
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

  if (low) {
    if (record.lastComplaint !== null) record.lastComplaint = time
    else if (++record.lowTicks >= 24) {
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
