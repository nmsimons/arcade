import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { panels } from './forms.ts'

const cream = 0xffedc8,
  steel = 0x334349,
  red = 0xd64620

// Moored skiffs have a low gunwale and an open cockpit aft of the foredeck.
export function dinghy(m: Mesh) {
  const side = 0xa8bab5,
    rail = 0x2e5459
  const stations = [
    [-1.93, 0.797, 0.586],
    [-1.41, 0.891, 0.61],
    [0.41, 0.929, 0.64],
    [1.03, 0.869, 0.68],
    [1.69, 0.645, 0.78],
    [2.101, 0.343, 0.851],
    [2.327, 0.031, 0.907],
  ]
  for (const s of [-1, 1]) {
    function section([x, y, h]: number[]): Point[] {
      const w = y * s
      return [
        [x * 0.903 - 0.126, w * 0.538, -0.157],
        [x * 0.968 - 0.04, w * 0.794, 0.237],
        [x, w, h - 0.174],
        [x, w, h - 0.076],
        [x, w, h],
        [x, w * 0.891, h],
        [x * 0.97 - 0.03, w * 0.746, 0.226],
        [x * 0.97 - 0.03, 0, 0.226],
      ]
    }
    const rings = stations.map(section)
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i]
      const colors = [steel, side, side, rail, rail, side, 0x887560]
      for (let j = 0; j < colors.length; j++) m.quad(a[j], b[j], b[j + 1], a[j + 1], colors[j])
      if (i >= 5) m.quad(a[5], b[5], [b[5][0], 0, b[5][2]], [a[5][0], 0, a[5][2]], cream)
    }
  }
  m.box(-1.931, -0.78, -0.091, 0.102, 1.56, 0.67, side)
  panels(
    m,
    [
      [-2.206, -1.94, 0.138, -0.17, 0.049],
      [-2.333, -1.843, 0.255, 0.633, 0.08],
      [-2.318, -1.82, 0.251, 0.801, 0.08],
      [-2.251, -1.861, 0.202, 0.887, 0.079],
    ],
    [steel, red, steel],
  )
  for (const x of [-1.49, -0.283, 0.987]) m.box(x, -0.739, 0.395, 0.321, 1.478, 0.08, 0xefb267)
  for (const s of [-1, 1]) m.tube([-0.984, s * 0.578, 0.511], [1.636, s * 0.509, 0.707], 0.042, cream, 5)
}
