import { basis } from './aircraft.ts'
import type { Flight } from './flight.ts'

export function searchLamp(f: Flight) {
  const stage = f.engine.stage
  return f.searchlight && !f.crash && (stage === 'idle' || stage === 'running')
}

// A stabilised lamp on the chin. Both the light shader and the person
// watching for it use this origin, forward throw and downward aim.
export function searchBeam(f: Flight) {
  const pitch = .44 + Math.min(.32, Math.hypot(f.vx, f.vy) * .014)
  const [x, y, z] = basis(f.yaw, f.pitch, f.roll)(1.76, 0, -.91)
  return {
    x: f.x + x, y: f.y + y, z: f.z + 1.45 + z,
    dx: Math.cos(f.yaw) * Math.sin(pitch), dy: Math.sin(f.yaw) * Math.sin(pitch), dz: -Math.cos(pitch),
  }
}

export function inBeam(f: Flight, p: { x: number; y: number; z: number }) {
  if (!searchLamp(f) || f.grounded || f.pilot.mode !== 'seated') return false
  const b = searchBeam(f)
  const x = p.x - b.x, y = p.y - b.y, z = p.z + 1.2 - b.z
  const along = x * b.dx + y * b.dy + z * b.dz
  if (along <= 0 || along > 155) return false
  const radius = Math.min(19, 1.28 + along * .216)
  return x*x + y*y + z*z - along*along < radius*radius
}

export const flash = (t: number) => (t >= .42 && t < .72) || (t >= 1.03 && t < 1.33)
