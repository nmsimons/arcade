import { tunnel } from './blackwood.ts'
import { rideInTruck } from './dogRide.ts'
import { movedIn, yard } from './home.ts'
import { pickup } from './pickup.ts'
import { roadStops } from './roadStops.ts'
import { streetGround } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

// A farewell drive from Town green. The save stays at the phone call,
// so a detour, accident or reload can't change an answer or a receipt.
export function leaveTown(f: WorkingFlight) {
  const { x, y } = roadStops['Town green']
  const z = streetGround(x, y)
  f.truck = Object.assign(pickup(), { x, y, z, c: -1, s: 0, blend: 1, ready: true, headlights: true })
  Object.assign(f.pilot, { x, y, z, yaw: Math.PI, mode: 'driving', feedback: '' })
  if (f.pepper) rideInTruck(f, f.pepper)
  f.day.dusk = f.time
  f.day.until = 0
  return f
}

export function lastStop(f: WorkingFlight) {
  const winter = f.day.shift?.winter
  if (!winter || f.pilot.mode !== 'driving') return
  if (winter.choice === 'north')
    return { x: tunnel.x, y: tunnel.end, z: 0, pad: 'South muster', label: 'Blackwood Tunnel',
      hint: 'Head south past the red mailbox and through Blackwood Tunnel for the highway north.' }
  return movedIn(f.day)
    ? { ...yard, pad: 'South muster', label: 'Turnoff Cabin', hint: 'Take a left at the highway. Turn right at the red mailbox and drive home.' }
    : { ...roadStops.Riverside, pad: 'Riverside', label: 'Riverside', hint: 'Take a right at the highway. Kit left the porch light on.' }
}

export function reachedLastStop(f: WorkingFlight) {
  const end = lastStop(f)
  return end && Math.hypot(f.truck.x - end.x, f.truck.y - end.y) < 9
}
