import type { Flight } from './flight.ts'
import { worldPoint } from './buildings/axes.ts'
import type { Day } from './daybook.ts'
import { atRiverside, inCabinClearing, neighbours, turnoff } from './district.ts'

// The key is permission to work on the house. Changing address is a
// separate decision, even after the last repair. Supplies ride on the SUV
// independently of the one paid consignment in its cargo bay.
type Repair = 'loaded' | 'fixed'
export type Cabin = {
  stage: 'search' | 'photos' | 'found' | 'offered' | 'key' | 'home'
  homecoming?: true
  swing?: true
  roof?: Repair
  stove?: Repair
}

export function validCabin(c: Cabin) {
  if (!c || !['search', 'photos', 'found', 'offered', 'key', 'home'].includes(c.stage)) return false
  if (c.swing !== undefined && (c.swing !== true || c.roof !== 'fixed')) return false
  if (c.stage === 'home') return c.roof === 'fixed' && c.stove === 'fixed'
  return [c.roof, c.stove].every(r => r === undefined || (c.stage === 'key' && (r === 'loaded' || r === 'fixed')))
}

export const photoTin = { x: 3.02, y: -.82 }
// Walking goals use the floor elevation, even for an object on a table.
export const tinSite = { ...worldPoint(turnoff, photoTin.x, photoTin.y), z: turnoff.z }
export const favourTitle = 'Before the Rain'
export const ruthsFavour = (day: Day) => {
  const cabin = day.shift?.cabin
  if (!day.shift || day.arrival || day.morning.number < 6) return
  if (!cabin) return 'available'
  if (cabin.stage === 'search' || cabin.stage === 'photos') return cabin.stage
}

export const movedIn = (day?: Day) => day?.shift?.cabin?.stage === 'home'
export function ruthVisiting(day: Day) {
  return day.morning.number === 51 && movedIn(day) && day.shift?.cabin?.swing
}
export const homeLot = (day?: Day) => movedIn(day) ? turnoff : neighbours.pilot.lot
// Profiles are shared between games. Change only this summer’s copy.
export function returnCabinKey(f: Flight) {
  if (!movedIn(f.day)) return
  const kit = f.staff.find(a => a.profile.id === 'kit') ?? f.riders.find(r => r.person.profile.id === 'kit')?.person
  if (kit && kit.profile.home.lot !== neighbours.pilot.lot)
    kit.profile = { ...kit.profile, home: neighbours.pilot }
}

// Beside the foot of the double bed, just clear of the bathroom pocket door.
export const dogBed = { x: -4.31, y: -.78, radius: .54, aspect: .78, cushion: .068 }
export const dogBedCentre = worldPoint(turnoff, dogBed.x, dogBed.y)
export const yard = { x: turnoff.x + 1, y: turnoff.y - 14, z: turnoff.z }
export const atTurnoff = (day: Day | undefined, p: { x: number; y: number }) =>
  movedIn(day) && (inCabinClearing(p) || Math.hypot(p.x - yard.x, p.y - yard.y) < 29)
export const parkedForNight = (f: Flight) => f.grounded && (atRiverside(f, 'air') || atTurnoff(f.day, f))
