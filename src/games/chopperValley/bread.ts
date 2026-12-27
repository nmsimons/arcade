import { activeCall, wakeTime } from './daybook.ts'
import { mainStreet } from './district.ts'
import { beginScene } from './exchanges.ts'
import { inCharge } from './extraWork.ts'
import type { Flight } from './flight.ts'
import { roadStops } from './roadStops.ts'
import type { WorkingFlight } from './workingDay.ts'
import { breadDone, breadStops } from './summerStories.ts'

export function breadAvailable(f: Flight) {
  const { day } = f
  const shift = day?.shift
  return day && shift && day.morning.number === 43 && day.dusk === null && !breadDone(day) &&
    !activeCall(day) && !inCharge(f) && !shift.orders.active && !(shift.recovery && shift.recovery.stops < 4)
}

// The bakery is a block from the regular Town green pickup. Let the
// driver pull over anywhere along its frontage, including across the road.
const parking = {
  'Town green': { x: mainStreet.bakery.x, y: 117, z: 0 },
  Stockyard: roadStops.Stockyard,
  Riverside: { x: 12, y: 21, z: 0 },
  'Mill yard': roadStops['Mill yard'],
}

export function breadStop(f: Flight) {
  const { day, truck } = f
  const run = day?.shift?.bread
  if (!day || !run || run.paused || (day.selected >= 0 && day.finished === null) || !breadAvailable(f)) return
  const [pad, task, id, scene] = breadStops[run.stop]
  const spot = parking[pad]
  const label = id === 'june' ? mainStreet.bakery.name : pad
  const parked = Math.abs(truck.speed) <= .4 && Math.hypot(truck.x - spot.x, truck.y - spot.y) <= 18
  const person = f.staff.find(a => a.profile.id === id)!
  return { ...spot, pad, label, task, id, scene, parked, person }
}

function onFoot(f: Flight) {
  const p = f.pilot
  return f.day?.shift?.bread && f.time >= wakeTime && p.mode === 'walking' && p.travel.mode === 'ground' &&
    !f.crash && !f.fall && !f.workout && !f.conversation && !f.pepper?.pet && !f.ball?.play &&
    f.ball?.place !== 'hand' && f.kit.place !== 'hands' && f.hose.place === 'pump' && !f.hose.transfer
}

function handover(f: Flight) {
  if (!onFoot(f)) return
  const stop = breadStop(f)
  if (!stop?.parked) return
  const { person } = stop, p = f.pilot
  if (f.rooms?.cut?.lot === person.trip?.inside && Math.hypot(p.x - person.x, p.y - person.y, p.z - person.z) < 2.2)
    return stop
}

export const breadPrompt = (f: Flight) => handover(f)?.task

export function handleBread(f: WorkingFlight) {
  const stop = handover(f)
  if (!stop) return false
  f.day.shift!.bread!.stop++
  beginScene(f, stop.scene, { near: stop.id })
  return true
}

// Loading and unloading go with getting in and out. Keep the tray in
// Jason’s hands on both walks between the counter and the SUV.
export function carryingTrays(f: Flight) {
  if (!onFoot(f)) return
  const stop = breadStop(f)
  if (!stop || stop.scene === 'trays') return
  const { truck, pilot } = f
  if (Math.hypot(truck.x - pilot.x, truck.y - pilot.y) > 38) return
  if (stop.parked || stop.scene === 'earlyCrew' || stop.scene === 'empties')
    return stop.scene === 'empties' ? 'empty' : 'full'
}
