import { draw } from './summerCalendar.ts'
import type { Flight } from './flight.ts'
import type { Booking } from './daybook.ts'

// Public bearings mark the centre of the sweep. Each glade has room for
// the rotor at its centre, with the patient standing off to the east.
export const searchRadius = 60
export const searchAreas = [
  { name: 'North woods', x: 330, y: -600, z: .11 },
  { name: 'Southeast woods', x: 480, y: 550, z: 0 },
]
const glades: Record<string, number[][]> = {
  'North woods': [[297, -621], [369, -631], [345, -567]],
  'Southeast woods': [[447, 578], [437, 532], [521, 546]],
}

export function searchArea(name: string) {
  return searchAreas.find(area => area.name === name)
}

export function searchStart(name: string, day: number, seed: number) {
  const options = glades[name]
  const [x, y] = options[draw(seed, day, 271, options.length)]
  return { x: x + 5, y, yaw: Math.PI }
}

// Never move a shared chart site or expose a patient's position in
// another flight, on the dispatch board or before the first sighting.
export function searchContact(f: Flight, job = f.day?.jobs[f.day.selected]) {
  const r = job?.rescue
  if (r?.call !== 'sar' || !r.found || r.stage !== 'search') return
  const a = f.staff.find(p => p.profile.id === r.id)
  if (!a) return
  return { x: a.x, y: a.y, z: a.z, name: a.profile.name.split(' ')[0] }
}

export function sweeping(job?: Booking) {
  const r = job?.rescue
  return r?.call === 'sar' && r.stage === 'search' && !r.found
}
