import type { Flight } from './flight.ts'
import { localPoint, pause, begin, journeyFloor, visit, trail, locate, type Point } from './errands.ts'
import { local } from './buildings/axes.ts'
import { roomAt, walkAt } from './buildings/walking.ts'
import { cotSide } from './buildings/village.ts'
import { riverside } from './district.ts'
import { stand } from './footwork.ts'
import type { Rescue } from './rescue.ts'

type Person = Flight['staff'][number]
const hospital = riverside.surgery.lot
const bed = { x: cotSide.x + .887, y: cotSide.y + .078 }
export const entrance = { x: hospital.x, y: hospital.y + 6.15, z: hospital.z }
export const treatmentCot = localPoint(hospital, 0, bed)

function follow(a: Person, path: Point[]) {
  const trip = begin(path)
  a.trip = trip
  a.tread = undefined
  a.floor = (x, y) => journeyFloor(trip, x, y)
  locate(trip, a.x, a.y)
}

// A cold night in the forest calls for a check at the pad. The ankle
// needs the treatment room. Sal is the same doctor in both places.
export function onDuty(f: Flight, r: Rescue) {
  const a = f.staff.find((a) => a.profile.id === 'sal')!
  const outside = r.call === 'woods'
  const mark = outside ? trail(-85.9, 49.12) : localPoint(hospital, 0, { x: -6.48, y: -2.914 })
  const yaw = outside ? Math.PI / 2 : -2.23
  if (!outside) {
    const paramedic = f.staff.find((a) => a.profile.id === 'anita')!
    const pharmacy = localPoint(hospital, 0, { x: -5.33, y: -0.25 })
    Object.assign(paramedic, { x: pharmacy.x, y: pharmacy.y, z: pharmacy.z, yaw: -Math.PI / 2 })
    follow(paramedic, [pause(pharmacy, 'Preparing pain relief', Infinity, paramedic.yaw, 'work')])
    stand(paramedic)
  }
  Object.assign(a, { x: mark.x, y: mark.y, z: mark.z, yaw })
  follow(a, [pause(mark, outside ? 'Looking out for Lou' : 'Preparing for Robin', Infinity, yaw, 'list')])
  stand(a)
}

export function escortInside(a: Person, start: NonNullable<Rescue['admission']>) {
  const route = visit(hospital, 0, { x: -5.61, y: -3.88 })
  route.push(pause(treatmentCot, 'Waiting for Sal', Infinity, 0, 'cot'))
  follow(a, [trail(start.x, start.y, start.z), ...route])
}

export function insideTreatment(f: Flight, a: Person) {
  if (f.rooms?.cut?.lot !== hospital || f.rooms.name !== 'Treatment' || a.trip?.inside !== hospital)
    return false
  if (roomAt(walkAt(hospital)(0).floor, local(hospital, a.x, a.y)) === 'Treatment') return true
  // The pilot may be standing just inside the doorway. Accept the
  // handover there too, then let Robin finish walking to the bed.
  return a.trip.next >= a.trip.path.length - 2 && Math.hypot(a.x - f.pilot.x, a.y - f.pilot.y) < 1.7
}

export function admit(f: Flight, r: Rescue, a: Person) {
  if (r.call === 'woods') {
    const sal = f.staff.find((person) => person.profile.id === 'sal')!
    const yaw = Math.atan2(sal.y - a.y, sal.x - a.x)
    follow(a, [pause(trail(a.x, a.y, a.z), 'Checking in with Sal', Infinity, yaw, 'rest')])
    return
  }
  if (!a.trip) {
    r.admission = { x: a.x, y: a.y, z: a.z }
    escortInside(a, r.admission)
  }
  if (r.stage === 'treated') {
    const trip = a.trip!
    trip.path[trip.path.length - 1].action = trip.action = 'Having an ankle checked'
    trip.path[trip.path.length - 1].motion = 'cot'
  }
}
