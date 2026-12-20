import type { Point } from './flight.ts'

type RoadBody = {
  x: number
  y: number
  z: number
  c: number
  s: number
  slope: number
  grade?: number
  pitch?: number
  roll?: number
  lift?: number
}

// Rotate from level onto the plane through the four tyre contacts.
// A shear would leave the windscreen vertical and stretch the wheelbase.
// Suspended parts roll about axle height while the tyres follow the road.
export function roadFrame(body: RoadBody, sprung = true, load = 1, floor = 0) {
  const { x, y, c, s } = body
  const a = load * (body.slope + (sprung ? (body.pitch ?? 0) : 0))
  const b = load * ((body.grade ?? 0) + (sprung ? (body.roll ?? 0) : 0))
  const up = 1 / Math.sqrt(1 + a * a + b * b)
  const u = a * up,
    v = b * up,
    k = 1 / (1 + up)
  const pivot = 0.398
  const z = body.z + (body.lift ?? 0) + pivot / up + (1 - load) * floor
  function place([l, r, h]: Point): Point {
    const d = l * u + r * v
    const t = h - pivot + k * d
    const forward = l - t * u,
      side = r - t * v
    return [x + c * forward - s * side, y + s * forward + c * side, z + (h - pivot) * up + d]
  }
  function local([px, py, pz]: Point): Point {
    const l = (px - x) * c + (py - y) * s,
      r = (py - y) * c - (px - x) * s
    const d = l * u + r * v
    const t = pz - z - k * d
    return [l + t * u, r + t * v, pivot + (pz - z) * up - d]
  }
  return { place, local }
}
