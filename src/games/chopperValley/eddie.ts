import { beginScene } from './exchanges.ts'
import type { SummerScene } from './summerDialogue.ts'
import { worldPoint } from './buildings/axes.ts'
import { porchSwing, turnoff } from './district.ts'
import { activeCall, notify, type Day } from './daybook.ts'
import type { Flight } from './flight.ts'
import type { Point } from './errands.ts'

export type EddieVisit = {
  rigged?: true
  talk?: 'camp' | 'coffee' | 'rooms' | 'may' | 'offer'
}

export function validEddie(value: EddieVisit) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    (value.rigged === undefined || value.rigged === true) &&
    (value.talk === undefined || ['camp', 'coffee', 'rooms', 'may', 'offer'].includes(value.talk))
}

// Decide where Eddie took his truck at dawn. Taking Ruth's key later
// that day shouldn't move him or change the directions on the board.
function uphill(day: Day) {
  const stage = day.morning.season?.cabin?.stage
  return stage === 'key' || stage === 'home'
}

export function eddieRoute(f: Flight): Point[] | undefined {
  const day = f.day
  if (!day?.shift) return
  if (day.morning.number === 29) {
    const load = f.stagedCargo ?? f.cargo
    if (load?.lift !== 'return') return
    const { x, y, z } = load.from
    const outside = { x, y: y + 5, z, face: -Math.PI / 2, wait: Infinity }
    return [
      { ...outside, action: 'Checking the lift plan', motion: 'list' },
      { ...outside, y: y + 1.26, action: 'Securing the hook', motion: 'work' },
      { ...outside, action: 'Checking the lift plan', motion: 'list' },
    ]
  }
  if (day.morning.number === 30) {
    const spot = uphill(day)
      ? { ...worldPoint(turnoff, 1.85, 6.24), z: turnoff.z, terrain: true, face: -Math.PI / 2 }
      : { x: -17, y: 11.6, z: .006, face: Math.PI / 2 }
    return [{ ...spot, action: 'Waiting for Jason with coffee', motion: 'pour', wait: Infinity }]
  }
}

export function eddieNote(day: Day) {
  if (!day.shift || day.morning.number !== 30 || day.shift.eddie?.talk === 'offer') return
  return uphill(day)
    ? 'Eddie Mercer · I’m by your porch at Turnoff Cabin. Ruth showed me an old picture. I brought my tools.'
    : 'Eddie Mercer · I’m out front at Riverside Dispatch. I’ve got two coffees and the winter schedule.'
}

type Person = Flight['staff'][number]
type Exchange = { prompt: string; scene: SummerScene; next?: EddieVisit['talk']; repair?: 'roof' | 'swing' }

export function eddieExchange(f: Flight, person: Person): Exchange | undefined {
  const day = f.day
  if (person.profile.id !== 'eddie' || !day?.shift || day.shift.alarm || activeCall(day)) return
  const { eddie, cabin } = day.shift
  if (day.morning.number === 29) {
    if (!eddie?.talk && !eddie?.rigged && !f.cargo?.line && !f.cargo?.lifted && person.trip?.wait)
      return { prompt: 'Catch up with Eddie', next: 'camp', scene: 'hook' }
    return
  }
  if (day.morning.number !== 30) return
  if (!eddie?.talk || eddie.talk === 'camp') {
    return { prompt: 'Have coffee with Eddie', next: 'coffee', scene: eddie?.rigged ? 'signals' : 'sugar' }
  }
  if (uphill(day) && cabin) {
    if (cabin.roof !== 'fixed') return { prompt: 'Patch the roof together', repair: 'roof',
      scene: cabin.roof === 'loaded' ? 'sheets' : 'roof' }
    if (!cabin.swing) return { prompt: 'Hang Ruth’s porch swing', repair: 'swing', scene: 'swing' }
  }
  if (eddie.talk === 'coffee') return { prompt: 'Ask about the old crew', next: 'rooms', scene: 'rooms' }
  if (eddie.talk === 'rooms') return { prompt: 'Ask what the job pays', next: 'may', scene: 'may' }
  if (eddie.talk === 'may') return { prompt: 'Ask when he needs an answer', next: 'offer', scene: 'offer' }
}

export function talkToEddie(f: Flight, person: Person) {
  const exchange = eddieExchange(f, person)
  const day = f.day
  if (!exchange || !day?.shift) return
  const { next, repair, scene } = exchange
  if (next) day.shift.eddie = { ...day.shift.eddie, talk: next }
  if (repair && day.shift.cabin) {
    if (repair === 'swing' && Math.abs(f.pilot.x - porchSwing.x) < porchSwing.w + .35 &&
        Math.abs(f.pilot.y - porchSwing.y) < porchSwing.d + .35) {
      notify(day, f.time, 'Eddie · Step off the faded boards so we can hang it there.')
      return
    }
    day.shift.cabin = repair === 'roof' ? { ...day.shift.cabin, roof: 'fixed' } : { ...day.shift.cabin, swing: true }
    if (repair === 'swing') f.parking.upgrades = { ...f.parking.upgrades, swing: true }
  }
  beginScene(f, scene, { near: 'eddie' })
}
