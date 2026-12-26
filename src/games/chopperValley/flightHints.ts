import { clearance, type Flight } from './flight.ts'
import { landingRange, viewBand } from './jobs.ts'
import type { WorkingFlight } from './workingDay.ts'

type Tip = { action: string; keys: string }

// Height only matters when a passenger has asked for it. Say so just before
// the helicopter drifts out of the view they want, and how to hold it.
const lookAhead = 2.5
const linger = 1.2
const shown = new WeakMap<Flight, { up: boolean; until: number }>()
export function heightHint(f: WorkingFlight, controller: boolean): Tip | undefined {
  const band = f.pilot.mode === 'seated' && !f.grounded && !f.crash && !f.autoHover && f.engine.stage === 'running'
    ? viewBand(f) : undefined
  if (!band) {
    shown.delete(f)
    return
  }
  const next = f.z + f.vz * lookAhead
  let last = shown.get(f)
  if (next < band.low && f.vz < .5) shown.set(f, last = { up: true, until: f.time + linger })
  else if (next > band.high && f.vz > -.5) shown.set(f, last = { up: false, until: f.time + linger })
  // Don't flicker while the pilot is catching it.
  if (!last || f.time > last.until || last.until - f.time > linger + .01) return
  return last.up
    ? { action: f.vz < -.25 ? 'Losing height' : 'Too low for the view', keys: controller ? 'Ease the stick or squeeze RT / R2' : 'Ease tilt or add power with W' }
    : { action: f.vz > .25 ? 'Gaining height' : 'Too high for the view', keys: controller ? 'Ease off RT / R2' : 'Lower power with S' }
}

// Each control is taught once. The first three follow the first take-off.
// Landing waits for the first approach, and only says what's needed next.
export const controlLessons = 15
export const lessonsDone = 30

export function flightLesson(f: WorkingFlight, controller: boolean): Tip | undefined {
  const steps = f.day.firstSteps
  if (!steps || f.pilot.mode !== 'seated' || f.grounded || f.crash || f.autoHover || f.bouncing || f.engine.stage !== 'running') return
  const seconds = steps.airborne ?? 0
  if (seconds < 4) return { action: 'Collective', keys: controller ? 'Ease RT / R2 to the white hover mark' : 'Release W to hold power · S lowers it' }
  if (seconds < 10) return { action: 'Tilt to fly', keys: controller ? 'Left stick · Add power as you tilt' : 'Arrows · Shift + arrows for half tilt' }
  if (seconds < controlLessons) return { action: 'Turn', keys: controller ? 'Right stick left or right' : 'A or D' }
  const range = seconds < lessonsDone ? landingRange(f) : undefined
  if (range === undefined) return
  const speed = Math.hypot(f.vx, f.vy)
  // Too fast to stop at the pad, and not braking yet.
  if (range < 130 && speed > 5 + range / 6 && f.pitch > -.06) return { action: 'Slow down', keys: controller ? 'Pull the left stick back' : 'Tilt back with ↓' }
  if (range < 20 && speed < 5 && f.vz > -.5 && clearance(f) > 2)
    return { action: 'Land', keys: controller ? 'Ease off RT / R2' : 'Lower power with S' }
}
