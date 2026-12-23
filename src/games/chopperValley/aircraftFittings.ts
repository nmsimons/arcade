import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { shell } from './forms.ts'
import { trainer } from './aircraft.ts'
import { ease } from './gait.ts'

const steel = 0x57646c, aluminium = 0xaab0ac

// The short flap folds out from beneath the rear slide rail. Bo's right
// hand is free to reach the two bolts beneath it.
export function servicePanel(m: Mesh, age: number) {
  const turn = 1.32 * ease(age / .62) * ease((4.6 - age) / .55)
  m.material = 5
  m.box(-1.982, .73, -.486, .376, .263, .438, 0x273942)
  m.box(-1.937, .988, -.447, .276, .021, .29, steel)
  for (const x of [-1.895, -1.709])
    m.tube([x, 1.002, -.336], [x, 1.047, -.336], .032, aluminium, 6)
  const prev = m.transform
  const c = Math.cos(turn), s = Math.sin(turn)
  m.transform = ([x, y, z]) => prev([x, 1.026 + y * c - z * s, -.05 + z * c + y * s])
  m.box(-1.982, 0, -.435, .376, .024, .44, 0xff6d22)
  m.box(-1.911, .023, -.39, .237, .026, .039, steel)
  m.transform = prev
}

// Sweep and taper the end plates. The nav lights sit on the upper edge.
export function stabiliser(m: Mesh, orange: number) {
  for (const s of [-1, 1]) {
    shell(m, [[0, -5.75, -5.18], [1.13, -5.794, -5.31]].map(([y, rear, nose]) => [
      [rear, y * s, .47], [rear, y * s, .514], [nose - .089, y * s, .562],
      [nose, y * s, .508], [nose - .071, y * s, .456],
    ] as Point[]), () => orange)
    shell(m, [[1.085, .022], [1.176, 0]].map(([y, d]) => [
      [-5.749 + d, y * s, .36], [-5.789 + d, y * s, .659],
      [-5.455, y * s, .659], [-5.282, y * s, .496], [-5.416, y * s, .36],
    ] as Point[]), () => orange)
  }
}

// Return the exhaust lip into a dark recess, clear of the boom.
export function turbine(m: Mesh, side: number) {
  const rings = [[-1.662, .156, 1.015], [-1.821, .168, 1.011], [-2.004, .151, 1.032],
    [-2.009, .12, 1.032], [-1.898, .117, 1.016]].map(([x, radius, height]) =>
    Array.from({ length: 9 }, (_, i): Point => {
      const a = Math.PI * 2 * i / 9
      return [x, side * .396 + radius * Math.sin(a), height + radius * Math.cos(a)]
    }))
  shell(m, rings, band => [steel, 0x8c887b, aluminium, 0x24262a][band])
}

// Close-view equipment. These parts remain fixed to the body through
// boarding, refuelling and rotor start. The lamp lights from inside its cup.
export function aircraftFittings(m: Mesh, utility: boolean) {
  m.material = 5
  m.tube([1.664, 0, -.631], [1.758, 0, -.912], .129, steel, 8)
  m.tube([1.754, 0, -.902], [1.768, 0, -.93], .105, 0xb0c7c8, 8)
  for (const s of [-1, 1]) {
    // Cast sleeves at the four runner joints and the step supports.
    const z = utility ? -1.39 : -1.403
    for (const x of utility ? [-1.08, 1.08] : [-.695, .932])
      m.tube([x - .095, s * .99, z + .019], [x + .095, s * .99, z + .019], utility ? .077 : .061, steel, 6)
    if (utility) {
      m.tube([-.134, s * .169, 1.319], [-.069, s * .201, 1.594], .027, steel, 5)
    } else {
      m.box(-.685, 1.198 * s - .022, -1.039, 1.184, .044, .028, steel)
      m.tube([-.106, .081 * s, 1.485], [-.066, .139 * s, 1.608], .021, aluminium, 5)
    }
  }
  if (utility) m.cone(0, 0, 1.376, .214, .188, .052, steel, 8)
  else {
    // Cooling fan and its rim on the exposed engine, aft of the seats.
    const x = trainer.aft - .042
    for (let i = 0; i < 6; i++) {
      const radial = (r: number, offset: number): Point => {
        const a = i * Math.PI / 3 + offset
        return [x, r * Math.cos(a), -.273 + r * Math.sin(a)]
      }
      m.quad(radial(.086, 0), radial(.254, .17), radial(.254, .691), radial(.086, .661), steel)
    }
    m.tube([x + .013, 0, -.273], [x - .029, 0, -.273], .091, aluminium)
  }
}
