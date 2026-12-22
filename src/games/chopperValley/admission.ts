import type { Flight } from './flight.ts'
import { localPoint, pause, begin, journeyFloor, visit, trail, locate, type Point, type Motion } from './errands.ts'
import { local, worldPoint } from './buildings/axes.ts'
import { roomAt, walkAt } from './buildings/walking.ts'
import { cotSide } from './buildings/village.ts'
import { riverside } from './district.ts'
import { stand } from './footwork.ts'
import type { Rescue } from './rescue.ts'
import { bedsideActivity, reportForDuty } from './dailyLife.ts'

type Person = Flight['staff'][number]
const hospital = riverside.surgery.lot
const bed = { x: cotSide.x + .887, y: cotSide.y + .078 }
export const entrance = { ...worldPoint(hospital, 0, riverside.surgery.d / 2 + 1.15), z: hospital.z }
// Just outside the southeast rim of the pad, clear of the access lane.
export const checkIn = { x: 5.75, y: 6.1 }
export const treatmentCot = { ...localPoint(hospital, 0, bed), yaw: hospital.turn }
export const besideCot = (x: number, y = 0) => worldPoint(hospital, bed.x + x, bed.y + y)
export const cot = walkAt(hospital)(0).floor.props.find(p => p.item === 'cot')!

export function inTreatment(f: Flight) {
  return f.rooms?.cut?.lot === hospital && f.rooms.name === 'Treatment'
}

function follow(a: Person, path: Point[]) {
  const trip = begin(path)
  a.trip = trip
  a.tread = undefined
  a.floor = (x, y) => journeyFloor(trip, x, y)
  locate(trip, a.x, a.y)
}

// Uninjured arrivals get a check at the pad. For injuries, Sal waits beside the
// cot, close enough to reach a sling or see the patient's eyes.
export function onDuty(f: Flight, r: Rescue, opening = true) {
  const a = f.staff.find((a) => a.profile.id === 'sal')!
  const patient = f.staff.find((person) => person.profile.id === r.id)!
  const outside = !patient.injury
  const arm = patient.injury?.kind === 'arm'
  const mark = outside ? trail(checkIn.x, checkIn.y) : localPoint(hospital, 0, { x: arm ? -7.16 : -6.48, y: arm ? -2.914 : -2.83 })
  const yaw = outside ? Math.atan2(-mark.y, -mark.x) : hospital.turn + (arm ? -2.15 : patient.injury?.kind === 'head' ? -2.57 : -2.23)
  if (!outside) {
    const paramedic = f.staff.find((a) => a.profile.id === 'anita')!
    const pharmacy = localPoint(hospital, 0, { x: -5.33, y: -0.25 })
    const supplies=pause(pharmacy,'Preparing supplies',Infinity,hospital.turn-Math.PI/2,'work')
    if(opening){
      Object.assign(paramedic, { x: pharmacy.x, y: pharmacy.y, z: pharmacy.z, yaw: supplies.face })
      follow(paramedic, [supplies])
      paramedic.trip!.period = 'care'
      stand(paramedic)
    }else reportForDuty(paramedic,supplies)
  }
  const action = (outside ? 'Looking out for ' : 'Preparing for ') + patient.profile.name.split(' ')[0]
  const position=pause(mark, action, Infinity, yaw, 'list')
  if(!opening)return reportForDuty(a,position)
  Object.assign(a, { x: mark.x, y: mark.y, z: mark.z, yaw })
  follow(a, [position])
  a.trip!.period = 'care'
  stand(a)
}

export function escortInside(a: Person, start: NonNullable<Rescue['admission']>, arrival = 'Waiting for Sal') {
  const route = start.carried ? [] : [trail(start.x, start.y, start.z), ...visit(hospital, 0, { x: -5.61, y: -3.88 })]
  route.push(pause(treatmentCot, arrival, Infinity, treatmentCot.yaw, 'cot'))
  follow(a, route)
  if (start.carried) a.trip!.elapsed = 1.35
}

export function insideTreatment(f: Flight, a: Person) {
  if (!inTreatment(f) || a.trip?.inside !== hospital)
    return false
  if (roomAt(walkAt(hospital)(0).floor, local(hospital, a.x, a.y)) === 'Treatment') return true
  // The pilot may be standing just inside the doorway. Accept the
  // handover there too, then let the patient finish walking to the bed.
  return a.trip.next >= a.trip.path.length - 2 && Math.hypot(a.x - f.pilot.x, a.y - f.pilot.y) < 1.7
}

export function admit(f: Flight, r: Rescue, a: Person, arrival?: string) {
  if (!a.injury) {
    const sal = f.staff.find((person) => person.profile.id === 'sal')!
    const yaw = Math.atan2(sal.y - a.y, sal.x - a.x)
    follow(a, [pause(trail(a.x, a.y, a.z), arrival ?? 'Checking in with Sal', Infinity, yaw, 'rest')])
    a.trip!.period='arrival'
    return
  }
  if (!a.trip) {
    r.admission = { x: a.x, y: a.y, z: a.z }
    escortInside(a, r.admission)
  }
  if (arrival) {
    const trip = a.trip!
    trip.path[trip.path.length - 1].action = trip.action = arrival
  }
}

export const examining = (motion?: Motion) => motion === 'ankle' || motion === 'sling' || motion === 'eyes'

export function examinePatient(f: Flight) {
  const rescue = f.day?.jobs.find(j => j.rescue?.stage === 'treated')?.rescue
  if (!rescue) return
  const patient = f.staff.find(a => a.profile.id === rescue.id)
  if (patient?.trip?.motion !== 'cot' || patient.trip.elapsed <= 1.34) return
  const sal = f.staff.find(a => a.profile.id === 'sal')!.trip!
  const first = patient.profile.name.split(' ')[0]
  const kind = patient.injury?.kind
  const motion = kind === 'head' ? 'eyes' : kind === 'arm' ? 'sling' : 'ankle'
  if (sal.motion === motion) {
    // Keep the arrival visible through intake. Move on to the personal
    // activity during the examination, timed from Sal reaching the cot.
    if(sal.elapsed>=12 && !patient.trip.recovery)bedsideActivity(f,patient,'afternoon')
    return
  }
  if (sal.next<sal.path.length || (sal.period && sal.period !== 'care')) return
  sal.action = motion === 'eyes' ? 'Checking ' + first + '’s vision'
    : 'Examining ' + first + (motion === 'sling' ? '’s arm' : '’s ankle')
  sal.motion = motion
  sal.elapsed = 0
  const assistant = f.staff.find(a=>a.profile.id==='anita')?.trip
  if (assistant?.period==='care') assistant.elapsed=0
}
