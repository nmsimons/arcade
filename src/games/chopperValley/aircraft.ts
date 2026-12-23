export const tankLitres = 240

// Dimensions are in the aircraft frame. Both types share the same front
// bulkhead, controls, door, step height and full-size pilot rig.
// Heights are measured from the skid contact plane.
export const flightSeat = { x: 0.465, side: 0.54, cushion: 1.158 }

export const utilityShip = {
  name: 'Utility',
  rearSeats: true,
  blades: 4,
  restAngle: Math.PI / 4,
  rotor: 5.45,
  tail: -6.41,
  nose: 2.61,
  aft: -1.95,
  beacon: 2.09,
  skid: 1.45,
  filler: -1.82,
  paint: 0xf9610d,
}
export type Aircraft = typeof utilityShip

export const trainer: Aircraft = {
  name: 'Finch',
  rearSeats: false,
  blades: 2,
  restAngle: 0.25,
  rotor: 4.12,
  tail: -4.88,
  nose: 2.1,
  aft: -1.19,
  beacon: 1.21,
  skid: 1.15,
  filler: -0.35,
  paint: 0xfb5a19,
}

export type Point = [number, number, number]
// Local axes forward, right, up. Positive pitch and roll lower the corresponding side.
export function basis(yaw: number, pitch: number, roll: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    p = Math.sin(pitch),
    q = Math.cos(pitch),
    r = Math.sin(roll),
    t = Math.cos(roll)
  return (x: number, y: number, z: number): Point => {
    const a = t * z - r * y,
      b = t * y + r * z,
      f = q * x + p * a
    return [c * f - s * b, s * f + c * b, q * a - p * x]
  }
}

// The renderer and wire tests use the same skid runners and struts.
// Keep the space between the two runners open.
export const utilitySkids: [Point, Point, number][] = []
for (const s of [-1, 1]) {
  const out = s * .99
  utilitySkids.push(
    [[-1.83, out, -1.39], [1.85, out, -1.39], .061],
    [[1.85, out, -1.39], [2.23, out, -1.2], .061],
  )
  for (const a of [-1.08, 1.08]) utilitySkids.push([[a * .86, s * .46, -.65], [a, out, -1.39], .056])
}
