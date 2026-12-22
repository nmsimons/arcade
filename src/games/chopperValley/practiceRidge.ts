import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

// The scramble ridge sits between the pendulums and the east track.
// Approach along the broken west shoulder, traverse onto either steep
// slab, then turn on the crown to practise a feet-first descent.
export const ridge = { x: 17, y: 37.6, h: 5.82 }
const strata = [
  // height, west, east, north, south, cut corners, colour
  [0, 8.77, 23.46, 32.89, 42.61, 1.59, 0],
  [0.5, 9.83, 22.69, 33.61, 41.83, 1.48, 0x867966],
  [1.52, 10.91, 22.04, 34.19, 41.18, 1.33, 0x918575],
  [3.72, 12.51, 20.88, 35.35, 40.05, 1.03, 0x9d8e75],
  [5.03, 13.67, 20.18, 35.99, 39.32, 0.86, 0xa7977f],
  [5.62, 14.38, 19.7, 36.47, 38.83, 0.73, 0xbba685],
  [ridge.h, 15.09, 19.12, 36.83, 38.46, 0.4, 0xceb992],
]

// Bake the mesh and the contact triangles together. The ridge is much
// smaller than one square in the mountain survey in the steep direction.
type Face = { a: Point; b: Point; c: Point; inverse: number; color: number }
const faces: Face[] = []
const bins: Face[][] = Array.from({ length: 8 * 6 }, () => [])
const bin = (x: number, y: number) => Math.floor((y - 32) * 0.5) * 8 + Math.floor((x - 8) * 0.5)
function plane(a: Point, b: Point, c: Point, color: number) {
  const inverse = 1 / ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]))
  const face = { a, b, c, inverse, color }
  faces.push(face)
  const west = Math.min(a[0], b[0], c[0]),
    east = Math.max(a[0], b[0], c[0])
  const north = Math.min(a[1], b[1], c[1]),
    south = Math.max(a[1], b[1], c[1])
  for (let x = 2 * Math.floor(west * 0.5); x <= east; x += 2)
    for (let y = 2 * Math.floor(north * 0.5); y <= south; y += 2) bins[bin(x, y)].push(face)
}

let last: Point[] = []
for (const [i, [z, l, r, n, s, d, color]] of strata.entries()) {
  // Each broad slab has a shallow fold. The wander in the seams lets
  // one side load a boot a little earlier than the other.
  const lip = [0, 0.12, 0.24, 0.35, 0.23, 0.107, 0][i]
  const u = i / (strata.length - 1)
  const rim: Point[] = [
    [l + d, n, z + lip * 0.53],
    [14.14 + 2.12 * u, n - 0.72 * lip, z - lip * 0.84],
    [r - d, n, z + lip * 0.81],
    [r, n + d, z - lip * 0.26],
    [r, s - d, z + lip * 0.49],
    [r - d, s, z - lip * 0.77],
    [14.39 + 1.8 * u, s + lip, z + lip],
    [l + d, s, z - lip * 0.63],
    [l, s - d, z + lip * 0.52],
    [l, n + d, z - lip * 0.77],
  ]
  for (let j = 0; i && j < rim.length; j++) {
    const k = (j + 1) % rim.length
    plane(last[j], last[k], rim[k], color)
    plane(rim[k], rim[j], last[j], color)
    if (i === strata.length - 1) plane(rim[j], rim[k], [ridge.x, ridge.y, z], 0xd3c19c)
  }
  last = rim
}

export function ridgeHeight(x: number, y: number) {
  if (x < 8 || x >= 24 || y < 32 || y >= 44) return 0
  for (const { a, b, c, inverse } of bins[bin(x, y)]) {
    const dx = x - a[0],
      dy = y - a[1]
    const u = (dx * (c[1] - a[1]) - dy * (c[0] - a[0])) * inverse
    const v = (dy * (b[0] - a[0]) - dx * (b[1] - a[1])) * inverse
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
      return Math.max(0, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]))
  }
  return 0
}

export function scrambleRidge(m: Mesh) {
  const start = m.data.length
  m.material = 8
  for (const { a, b, c, color } of faces) {
    m.vertex(a, color)
    m.vertex(b, color)
    m.vertex(c, color)
  }
  // Paint on a single planar patch. The twin chevrons mark the two
  // approaches and are flush with the hill, even at a grazing angle.
  for (const side of [-1, 1]) {
    const x = 17.82
    const y = side > 0 ? 41.044 : 34.385
    const mark = (u: number, d: number): Point => [u, y - side * d, ridgeHeight(u, y - side * d) + 0.023]
    for (const dir of [-1, 1]) {
      const end = x + dir * 0.6
      m.quad(mark(x, 0.149), mark(end, -0.012), mark(end, -0.127), mark(x, 0.034), 0xffe9bd)
    }
  }
  // Leave the entire crest open for a turn or jump.
  for (const side of [-1, 1]) {
    m.sheet(ridge.x - 0.87, ridge.y + side * 0.565 - 0.06, ridge.h + 0.012, 1.74, 0.12, 0xffedc8)
    m.sheet(ridge.x + side * 1.526 - 0.067, ridge.y - 0.312, ridge.h + 0.012, 0.134, 0.624, 0xffa21a)
  }
  m.material = 0
  m.part(start, ridge)
}
