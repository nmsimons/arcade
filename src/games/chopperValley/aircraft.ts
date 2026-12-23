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
