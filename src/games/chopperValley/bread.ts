import { activeCall, notify } from './daybook.ts'
import { inCharge } from './extraWork.ts'
import { roadStops } from './roadStops.ts'
import type { WorkingFlight } from './workingDay.ts'
import { breadDone, breadStops } from './summerStories.ts'

export function breadAvailable(f: WorkingFlight) {
  const { day } = f
  const shift = day.shift
  return shift && day.morning.number === 43 && day.dusk === null && !breadDone(day) &&
    !activeCall(day) && !inCharge(f) && !shift.orders.active && !(shift.recovery && shift.recovery.stops < 4)
}

export function breadStop(f: WorkingFlight) {
  const { day } = f
  const run = day.shift?.bread
  if (!run || run.paused || (day.selected >= 0 && day.finished === null) || !breadAvailable(f)) return
  const [pad, task, message] = breadStops[run.stop]
  return { ...roadStops[pad], pad, task, message }
}

export function stepBread(f: WorkingFlight, dt: number) {
  const run = f.day.shift?.bread
  if (!run || breadDone(f.day)) return
  const stop = breadStop(f)
  const { truck } = f
  if (!stop || f.pilot.mode !== 'driving' || Math.abs(truck.speed) > .4 ||
      Math.hypot(truck.x - stop.x, truck.y - stop.y) > 9) {
    run.wait = 0
    return
  }
  run.wait += dt
  if (run.wait < 1.2) return
  run.wait = 0
  run.stop++
  notify(f.day, f.time, stop.message)
}
