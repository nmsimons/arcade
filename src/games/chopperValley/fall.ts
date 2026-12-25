import type { Flight } from './flight.ts'

export const maxFall = 10

// Aircraft and pilot accidents share the dream, save and retry path.
// Only an aircraft crash should damage the rotor or leave a wreck.
export const accident = (f: Pick<Flight, 'crash' | 'fall'>) => f.fall ?? f.crash

export function readyToWake(f: Flight) {
  const event = accident(f)
  return event && (f.stopped || f.time - event.start > 2.8)
}

const gravity = 9.81
// A spread body approaches terminal speed smoothly on a long drop.
const drag = gravity / (55 * 55)

export function falling(p: Flight['pilot'], dt: number) {
  const t = p.travel
  const speed = Math.hypot(p.vx, p.vy, t.vz)
  const retain = 1 / (1 + dt * drag * speed)
  p.vx *= retain
  p.vy *= retain
  const start = t.vz
  t.vz = (start - gravity * dt) * retain
  return 0.5 * (start + t.vz) * dt
}

export function untilLanding(vz: number, gap: number, freeFall: boolean) {
  const g = freeFall ? gravity : 24
  return (Math.sqrt(vz * vz + 2 * g * gap) + vz) / g
}
export function fallDistance(vz: number, seconds: number, freeFall: boolean) {
  return seconds * (vz - 0.5 * seconds * (freeFall ? gravity : 24))
}
