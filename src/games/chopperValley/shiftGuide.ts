import { supperDay } from './summerCalendar.ts'
import { breadStop } from './bread.ts'
import { lastStop } from './lastRoad.ts'
import { activeCall, fuelBudget, offDuty, wakeTime } from './daybook.ts'
import { currentPhoto, inCharge, orderClock, serviceDue } from './extraWork.ts'
import { mechanic, serviceHint } from './maintenance.ts'
import { atControls, controls, inMill, millClosed, millDoor } from './millStation.ts'
import { roadManifest } from './dispatchHelp.ts'
import { collection } from './consignments.ts'
import { atTurnoff, homeLot, movedIn, tinSite, yard } from './home.ts'
import { cabinClearing, cabinPad, riverside, turnoff } from './district.ts'
import { local, worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import type { WorkingFlight } from './workingDay.ts'
import type { Goal } from './goals.ts'
import { arrivalHint, arrivalMark } from './arrivalGuide.ts'
import { passBearing, passHint, timberBends } from './timberRoute.ts'
import { jobVia, order } from './jobs.ts'

type Spot = Goal['site']
type Guide = Spot & Pick<Goal, 'subject' | 'door' | 'vehicles'> & {
  pad: string
  label: string
  flyover?: boolean
  mapOnly?: boolean
  favour?: boolean
  vehicle?: boolean
  height?: number
  radius?: number
}

function visit(f: WorkingFlight, person: WorkingFlight['staff'][number], pad: string, label: string, house = label): Guide {
  const door = person.trip?.inside
  if (door && f.rooms?.showing?.lot !== door) {
    const { entry } = walkAt(door)(0).floor
    return { ...worldPoint(door, entry.x, entry.y), z: door.z, door, pad, label: house, favour: true }
  }
  return { x: person.x, y: person.y, z: person.z, subject: person, pad, label, favour: true }
}

function dinnerHost(f: WorkingFlight) {
  const { morning } = f.day
  if (!morning.season?.winterWeek || morning.number !== supperDay ||
      f.memories?.nate?.met === supperDay || f.memories?.fran?.met === supperDay) return
  return f.staff.find(a => a.profile.id === 'nate')
}

export function shiftMark(f: WorkingFlight, extra = false): Guide | undefined {
  const { day, kit, truck, pilot } = f
  const shift = day.shift
  if (!shift || (!extra && activeCall(day))) return
  const end = lastStop(f)
  if (end) return { ...end, favour: true, radius: 5 }
  if (day.arrival && day.arrival.stage !== 'bed') return arrivalMark(f)
  const { orders, recovery } = shift
  if (serviceDue(day)) {
    if (kit.place === 'ground' && !kit.delivered) {
      const receive = collection('relay', 'Freight depot')
      if (kit.shelf && !f.rooms?.contains(kit.x, kit.y, kit.z))
        return { ...receive.entrance, vehicles: Math.hypot(pilot.x - kit.x, pilot.y - kit.y) > 65 ? 'truck' : undefined, pad: 'Freight depot', label: 'Receiving' }
      return { x: kit.x, y: kit.y, z: kit.z, subject: kit, pad: 'Freight depot', label: 'Parts' }
    }
    if (kit.place === 'truck' && pilot.mode === 'walking' && Math.hypot(truck.x, truck.y) < 48)
      return { x: truck.x - 2.9 * truck.c, y: truck.y - 2.9 * truck.s, z: truck.z, pad: 'Riverside', label: 'Parts', subject: kit }
    if (kit.place === 'truck' && pilot.mode !== 'driving' ||
        kit.place === 'hands' && Math.hypot(pilot.x, pilot.y) > 48)
      return { x: truck.x - 2.9 * truck.c, y: truck.y - 2.9 * truck.s, z: truck.z, pad: 'Riverside', label: 'SUV', vehicles: 'truck' }
    const bo = mechanic(f)!
    const busy = shift.service?.stage === 'fitting'
    return { x: bo.x, y: bo.y, z: bo.z, subject: busy ? undefined : bo, pad: 'Riverside', label: 'Bo' }
  }
  if (!extra && day.selected >= 0 && day.finished === null && !day.jobs[day.selected]?.paid) return
  if (recovery && recovery.stops < roadManifest.length) {
    const stop = roadManifest[recovery.stops]
    return { ...stop, vehicles: 'truck', label: stop.name, pad: stop.name, radius: 14 }
  }
  if (orders.active && (extra || !inCharge(f))) {
    if (orders.active === 'rack' && millClosed(f)) return
    if (orders.active === 'rack') return inMill(f)
      ? { ...controls, label: 'Crane controls', pad: 'Mill yard', mapOnly: true }
      : { ...millDoor, label: 'Mill entrance', pad: 'Mill yard', door: riverside.sawmill.lot }
    const photo = currentPhoto(orders)!
    if (!extra && pilot.mode !== 'seated') return { x: f.x, y: f.y, z: f.z, pad: photo.site, label: 'Heli', vehicles: 'helicopter' }
    return { ...photo, label: photo.name, pad: photo.site, flyover: true, radius: 16 }
  }
  const bread = !extra && breadStop(f)
  if (bread) return { ...bread, label: bread.pad, favour: true, radius: 6, vehicles: 'truck' }
  if (!extra && day.dusk === null && shift.cabin?.stage === 'search') {
    const guide = { pad: 'South muster', favour: true }
    if (pilot.mode === 'seated') return { ...guide, ...cabinClearing, radius: 6, label: 'Clearing' }
    if (pilot.mode === 'driving') return { ...guide, ...yard, door: turnoff, label: 'Turnoff Cabin' }
    if (f.rooms?.name && f.rooms.cut?.lot === turnoff) return { ...guide, ...tinSite, subject: tinSite, label: 'Photographs' }
    const front = local(turnoff, pilot.x, pilot.y).y >= 0
    const entrance = walkAt(turnoff, day)(0).floor.doors.find(d => d.outside && (d.y > 0) === front)!
    return { ...guide, ...worldPoint(turnoff, entrance.x, entrance.y), z: turnoff.z, door: turnoff, label: 'Turnoff Cabin' }
  }
  if (!extra && day.dusk === null && shift.cabin?.stage === 'photos') {
    const ruth = f.staff.find(a => a.profile.id === 'ruth')
    if (ruth) return visit(f, ruth, 'Mill yard', 'Ruth')
  }
  const host = !extra && dinnerHost(f)
  if (host) return visit(f, host, 'Town green', 'Nate', 'Hart House')
  if (day.finished != null && movedIn(day)) {
    if (pilot.mode === 'seated' && !(f.grounded && atTurnoff(day, f))) {
      if (f.parking.upgrades.helipad) return { ...cabinPad, label: 'Home', pad: 'South muster' }
      return { x: 0, y: 0, z: 0, label: 'Base', pad: 'Riverside' }
    }
    const door = homeLot(day)
    return { ...(pilot.mode === 'driving' ? yard : door), door, label: 'Home', pad: 'Riverside' }
  }
  if (day.finished != null && !shift.off && !offDuty(day))
    return { ...homeLot(day), door: homeLot(day), label: 'Home', pad: 'Riverside' }
}

export function shiftHint(f: WorkingFlight, pad: boolean, extra = false) {
  const { day } = f
  const shift = day.shift
  if (!shift || f.time < wakeTime) return
  if (day.arrival && day.arrival.stage !== 'bed') return arrivalHint(f)
  const action = pad ? 'X / □' : 'E'
  const board = pad ? 'D-pad ↑' : 'J'
  const end = lastStop(f)
  if (end) return end.hint + ' · ' + board + ' Return to the call'
  const { orders, recovery } = shift
  if (f.hose.place === 'connected' && !f.engine.refuelling && !fuelBudget(day))
    return 'Pump stopped · ' + board + ' for Dispatch help'
  if (activeCall(day)) return
  if (serviceDue(day)) return serviceHint(f)
  if (orders.mill?.operating || orders.camera.open) return ''
  if (!extra && day.selected >= 0 && day.finished === null && !day.jobs[day.selected]?.paid) return
  if (recovery && recovery.stops < roadManifest.length) {
    const stop = roadManifest[recovery.stops]
    return 'Park at ' + stop.name + ' · ' + stop.load
  }
  if (orders.active) {
    if (orders.active === 'rack') {
      if (millClosed(f)) return 'Cole Timber closed · ' + board + ' to release the order'
      const hint = atControls(f) ? action + (orders.started ? '  Resume crane' : '  Operate crane') :
        inMill(f) ? 'Crane controls · Yellow console' :
          'Mill yard · Cole Timber south door'
      return hint + (orders.started && !orders.practice ? ' · ' + orderClock(orders) : '')
    }
    const target = currentPhoto(orders)!
    const via = f.pilot.mode === 'seated' && timberBends(f, target)[0]
    if (via) return passHint(via, f.z) + (orders.practice ? '' : ' · ' + orderClock(orders))
    return 'Photo · ' + target.name + ' · ' + target.height + ' m above' +
      (f.pilot.mode === 'seated' && !f.grounded ? ' · ' + (pad ? 'A / ×' : 'Space') + ' for camera' : '') +
      (orders.practice ? ' · Practice' : ' · Orders ' + orderClock(orders))
  }
  const bread = !extra && breadStop(f)
  if (bread) return bread.task + ' · Park the SUV at ' + bread.pad
  if (day.finished !== null && f.pilot.mode === 'seated') {
    const via = jobVia(f)
    if (via && passBearing(via)) return passHint(via, f.z)
  }
  if (!extra && shift.ceremony && !shift.alarm && !shift.ceremony.photo && day.finished !== null && day.dusk === null)
    return 'Fran & Nate · Wedding at Canyon camp · Walk past the tents to the pier'
  if (day.finished !== null || offDuty(day)) {
    if (f.rider) return 'See your passenger off before bed'
    if (!f.grounded) return 'Land and shut down before bed'
    if (f.engine.stage !== 'off') return f.pilot.mode === 'seated'
      ? 'Lower collective · Hold ' + (pad ? 'RB / R1' : 'I') + ' to shut down'
      : 'Return to the helicopter and shut down before bed'
  }
  if (!extra && day.dusk === null && shift.cabin?.stage === 'search') {
    if (f.pilot.mode === 'seated') return 'Before the Rain · Land on the grass west of the cabin'
    if (f.rooms?.name && f.rooms.cut?.lot === turnoff) return 'Before the Rain · Pick up the red tin on the kitchen table'
    if (Math.hypot(f.pilot.x - turnoff.x, f.pilot.y - turnoff.y) < 30)
      return 'Before the Rain · Go inside and look for the red tin on the kitchen table'
    return 'Before the Rain · Turn west at the red mailbox north of South muster'
  }
  if (!extra && day.dusk === null && shift.cabin?.stage === 'photos')
    return 'Before the Rain · Take the photographs to Ruth Cole'
  if (!extra && dinnerHost(f)) return 'Dinner at Hart House · Say hi to Fran or Nate'
  if (day.finished != null && movedIn(day) && !shift.off && f.rooms?.cut?.lot !== homeLot(day)) {
    if (atTurnoff(day, f.pilot.mode === 'seated' ? f : f.pilot)) return 'Home · Turn in at the bedroom'
    return 'Head home · Turn west at the red mailbox north of South muster'
  }
  if (shift.off && day.dusk === null) return 'Day off · ' + board + ' Extra work'
  if (day.finished !== null && day.dusk === null)
    return 'All clear · ' + board + ' Extra work · Sleep at your cabin'
  if (day.dusk !== null && day.finished === null) {
    const due = day.jobs.find(j => j.priority === 'duty' && !j.paid && !j.closed)
    if (due) return 'Night duty · ' + order(due).title + ' · ' + board
  }
}
