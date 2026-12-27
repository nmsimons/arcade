import dialogue from './gameDialogue.ts'
import { collection } from './consignments.ts'
import { dayClear, notify, tracking } from './daybook.ts'
import { waitHere } from './jobs.ts'
import { serviceDue } from './extraWork.ts'
import { takeWalk } from './dailyLife.ts'
import { pause, trail } from './errands.ts'
import { startTransfer } from './supplies.ts'
import { beginScene } from './exchanges.ts'
import type { WorkingFlight } from './workingDay.ts'
import type { Flight } from './flight.ts'

// Starboard service panel, clear of the runner, rear step and the fuel
// port on the opposite side. The pad is booked on service mornings.
const workshop = { x: 1.62, y: 1.73, z: 0 }

export function stageParts(f: WorkingFlight) {
  const service = f.day.shift?.service
  if (!service) return
  const { x, y, z, yaw, shelf } = collection('relay', 'Freight depot')
  Object.assign(f.kit, { freight: 'relay', x, y, z, yaw, shelf, delivered: false })
  const bo = mechanic(f)!
  waitHere(bo, workshop, Math.PI, 'Waiting for the ' + service.part)
}

export const mechanic = (f: Flight) => f.staff.find(a => a.profile.id === 'bo')
export function nearBo(f: Flight) {
  const bo = mechanic(f)
  const p = f.pilot
  return bo && p.mode === 'walking' && p.travel.mode === 'ground' && Math.abs(p.z - bo.z) < .45 &&
    Math.hypot(p.x - bo.x, p.y - bo.y) < 2.45
}

export function handToBo(f: Flight) {
  return serviceDue(f.day) && f.day?.shift?.service?.stage !== 'fitting' &&
    f.kit.place === 'hands' && !f.kit.transfer && nearBo(f)
}

export function stepService(f: WorkingFlight, handoff: boolean) {
  const { day, kit, time } = f
  const service = day.shift?.service
  if (!service || service.stage === 'ready') return
  if (service.stage === 'fitting') {
    if (kit.transfer) return
    if (kit.place !== 'ground') {
      service.stage = 'return'
      delete service.since
      return
    }
    const person = mechanic(f)!
    if (!kit.delivered) {
      kit.delivered = true
      service.since = time
      Object.assign(person.trip!, { motion: 'repair', action: 'Fitting the ' + service.part, elapsed: 0 })
    }
    if (time - service.since! < 4.6) return
    service.stage = 'ready'
    if (day.selected >= 0 && tracking(day, day.selected) && !tracking(day, -1)) day.slot = 'B'
    // Don't ask the pilot to back away. Walk around the end that is
    // clear of the person who just delivered the case.
    const y = f.pilot.y > person.y ? -.42 : 3.95
    takeWalk(person, [
      trail(person.x, person.y, person.z), trail(1.64, y), trail(4.38, y),
      pause(trail(7.25, 4.5), 'Signing off the service sheet', Infinity, -2.75, 'list'),
    ], 'arrival')
    if (day.morning.number === 48 && nearBo(f) && !day.shift?.firstWeek?.turn)
      beginScene(f, 'winterList', { near: 'bo' })
    else notify(day, time, 'Service complete · Cleared for flight')
    if (dayClear(day)) day.finished = time
    return
  }
  if (service.stage === 'collect' && kit.place === 'hands') {
    service.stage = 'return'
    notify(day, time, 'Pack the yellow case at the back of the SUV · Bo is at Riverside')
  }
  if (!handoff) return
  const person = mechanic(f)!
  // From close range the case would land on Bo's boots. Turn toward the
  // nearest free patch on either side using the normal set-down animation.
  const bearing = Math.atan2(person.y - f.pilot.y, person.x - f.pilot.x)
  const placed = [0, 1, -1, 2, -2, 3, -3, 4].some(i => startTransfer(f, 'put', bearing + i * Math.PI / 4))
  if (!placed) {
    notify(day, time, 'Bo · ' + dialogue.incidental.boSpace)
    return
  }
  service.stage = 'fitting'
  service.since = time
  person.trip!.motion = 'list'
  person.trip!.action = 'Checking the part number'
}

export function serviceHint(f: WorkingFlight) {
  const service = f.day.shift?.service
  if (!service || service.stage === 'ready') return ''
  if (service.stage === 'fitting') return 'Bo is fitting the ' + service.part
  if (handToBo(f)) return ''
  if (f.kit.place === 'truck') return 'Drive back to Riverside · Unpack the case at the tailgate'
  if (f.kit.place === 'hands') return Math.hypot(f.pilot.x, f.pilot.y) < 48 ?
    'Give the case to Bo beside the helicopter' : 'Stow the case at the back of the SUV'
  if (f.kit.place === 'aboard') return 'Take the case out to Bo'
  if (!f.kit.shelf) return 'Pick up the yellow parts case'
  return 'Drive to Freight depot · Collect the ' + service.part + ' at Receiving'
}
