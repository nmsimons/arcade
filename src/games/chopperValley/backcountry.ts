import { draw } from './summerCalendar.ts'
import type { Flight } from './flight.ts'
import type { Booking, Day } from './daybook.ts'
import type { Rescue } from './rescue.ts'

export const nightSearch = (day?: Day) => day?.dawn === null || !!day?.shift?.alarm
export const twoWhistles = (r: Rescue) => r.call === 'sar' && r.id === 'lou'
export const needsSweep = (r: Rescue) => twoWhistles(r) && r.stage === 'search' && !r.found

// Public bearings mark the centre of the sweep. Each glade has room for
// the rotor at its centre, with the patient standing off to the east.
export const searchRadius = 60
export const searchAreas = [
  { name: 'North woods', x: 330, y: -600, z: .11 },
  { name: 'Southeast woods', x: 480, y: 550, z: 0 },
]
const patientOffset = 5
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
  return { x: x + patientOffset, y, yaw: Math.PI }
}

// The torch identifies a landing spot. Lou’s reply fixes his position
// at the edge of it without putting the skids on top of him.
export function clearing(f: Flight, a: { x: number; y: number }) {
  const x = a.x - patientOffset
  return { x, y: a.y, z: f.ground(x, a.y), name: 'Clearing' }
}

// Never move a shared chart site or expose a patient's position in
// another flight, on the dispatch board or before the first sighting.
export function searchContact(f: Flight, job = f.day?.jobs[f.day.selected]) {
  const r = job?.rescue
  if (r?.call !== 'sar' || !r.found || r.stage !== 'search') return
  const a = f.staff.find(p => p.profile.id === r.id)
  if (!a) return
  if (twoWhistles(r) && !r.answered) return clearing(f, a)
  return { x: a.x, y: a.y, z: a.z, name: a.profile.name.split(' ')[0] }
}

export function sweeping(job?: Booking) {
  const r = job?.rescue
  return r?.call === 'sar' && r.stage === 'search' && !r.found
}
