import type { Day } from './daybook.ts'
import { neighbours } from './district.ts'
import { roadStops } from './roadStops.ts'
import type { Plan } from './season.ts'
import type { Mission } from './story/schema.ts'
import type { WorkingFlight } from './workingDay.ts'

// The evening before day 1. The pilot drives in through the tunnel, meets
// Kit, sees the cabin and takes the helicopter up while there's still light.
// Nothing here is paid, billed or fined.
export type Arrival = { stage: 'road' | 'greet' | 'walk' | 'home' | 'flight' | 'bed'; since: number; line: number }
export const arrivalStages = ['road', 'greet', 'walk', 'home', 'flight', 'bed']

export const firstLook = 'first-look'
export const flightTerms: Mission = {
  type: 'tour', title: 'First look', client: 'kit', from: 'Riverside', to: 'Riverside', side: -1, helicopter: true,
  sights: ['Town green', 'Fire lookout'], waitingPose: 'watch', arrivalPose: 'watch',
  plan: 'Waiting beside the helicopter', arrival: 'Watching the light go',
  request: 'Take Kit up for a look at the valley before dark. Over town, past the fire lookout and home.',
}
export const arrivalPlan = (): Plan => ({
  page: 0, title: 'First evening', note: 'Kit’s waiting at Riverside.',
  jobs: [{ id: firstLook, terms: { ...flightTerms }, offer: 'standby', agreed: 0 }],
})

export const kitOf = (f: WorkingFlight) => f.staff.find(a => a.profile.id === 'kit') ??
  f.riders.find(r => r.person.profile.id === 'kit')?.person
export const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
const cabin = neighbours.pilot.lot

// Kit walks out to the helicopter first. Nobody boards from the cabin.
export const beside = (f: WorkingFlight) => {
  const kit = kitOf(f)
  return !kit || !f.staff.includes(kit) || gap(kit, f) < 12
}

export function arrivalMark(f: WorkingFlight) {
  const stage = f.day.arrival?.stage
  if (stage === 'road') return { ...roadStops.Riverside, vehicles: f.pilot.mode === 'driving' ? undefined : 'truck' as const, pad: 'Riverside', label: 'Riverside' }
  const kit = kitOf(f)
  if (stage === 'greet' && kit) return { x: kit.x, y: kit.y, z: kit.z, subject: kit, pad: 'Riverside', label: 'Kit' }
  if (stage === 'walk' || stage === 'home') return { ...cabin, door: cabin, pad: 'Riverside', label: 'Cabin' }
}

export function arrivalHint(f: WorkingFlight) {
  switch (f.day.arrival?.stage) {
    case 'road': return f.pilot.mode === 'driving' ? gap(f.truck, roadStops.Riverside) < 40 ? 'Park beside Dispatch and step out' : 'Drive to Riverside' : 'Take the SUV to Riverside'
    case 'greet': return 'Say hello to Kit'
    case 'walk': return 'Follow Kit to the blue-roofed cabin'
    case 'home': return 'Look around Kit’s Cabin'
    case 'flight': return beside(f) || f.pilot.mode === 'seated' ? undefined : 'Meet Kit at the helicopter'
  }
}

export const validArrival = (day: Day) => !day.morning.arriving ? !day.arrival :
  !!day.arrival && arrivalStages.includes(day.arrival.stage) && Number.isFinite(day.arrival.since) &&
  Number.isInteger(day.arrival.line) && day.arrival.line >= 0
