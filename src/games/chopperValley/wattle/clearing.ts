import type { Mesh } from '../geometry.ts'
import type { Point } from '../flight.ts'
import { stone, tussock } from '../scenery.ts'
import { randomStream } from '../valley.ts'

// The landing ground at Gorge Bend is flat. The main track skirts the
// cabin and reaches the Gorge walk. Shorter paths wear in at both doors.
export function clearing(m: Mesh) {
  const random = randomStream(13941)
  function tread(points: number[][], z: number) {
    let previous: Point[] = []
    for (let i = 0; i < points.length; i++) {
      const [x, y, r, height = z] = points[i]
      const [x0, y0] = points[Math.max(0, i - 1)]
      const [x1, y1] = points[Math.min(points.length - 1, i + 1)]
      const len = Math.hypot(x1 - x0, y1 - y0)
      const row: Point[] = []
      for (const u of [-1.26, -0.94, 0.94, 1.26]) {
        const span = (u + (random() - 0.5) * 0.16) * r
        row.push([x + (span * (y1 - y0)) / len, y - (span * (x1 - x0)) / len, height])
      }
      m.material = 9
      if (previous.length)
        for (let j = 0; j < 3; j++)
          m.quad(previous[j], previous[j + 1], row[j + 1], row[j], j === 1 ? 0xb59a74 : 0x958952)
      previous = row
    }
  }
  tread(
    [
      [312.5, 3917, 1.28, 0.004],
      [313.6, 3920, 0.96, 0.004],
      [314.3, 3924, 0.8],
      [314.45, 3928, 0.87],
      [315.3, 3932, 0.86],
      [316.8, 3936, 0.79],
      [318, 3940, 0.78],
      [318.5, 3944, 0.84],
      [319.45, 3948, 0.9],
      [320, 3951, 0.85],
      [320, 3955, 0.94],
    ],
    0.018,
  )
  tread(
    [
      [319.3, 3947, 0.49],
      [321, 3949, 0.55],
      [324, 3951, 0.63],
      [326, 3954, 0.55],
      [327, 3959, 0.64],
      [326.6, 3963, 0.59],
      [325, 3966, 0.63],
      [322.2, 3968, 0.64],
      [320, 3969, 0.8],
    ],
    0.016,
  )
  tread(
    [
      [320, 3964, 0.96],
      [320, 3968, 0.85],
      [319, 3972, 0.8],
      [318.4, 3977, 0.69],
      [319, 3982, 0.76],
      [320.5, 3986, 0.64],
      [321.4, 3992, 0.72],
      [322, 3997, 0.66],
      [322, 4001, 0.69],
    ],
    0.019,
  )
  // Dressed banks sit outside the walking line. Low stones stay below
  // boot height so the surface can still be crossed anywhere.
  for (const [x, y, r] of [
    [310, 3922, 0.75],
    [317.5, 3926, 0.53],
    [310.8, 3931, 0.85],
    [312, 3932, 0.38],
    [322, 3937, 0.67],
    [315.2, 3943, 0.64],
    [325.3, 3947, 0.63],
    [315.7, 3952, 0.51],
    [328.4, 3956, 0.7],
    [313.6, 3961, 0.83],
    [323.5, 3966, 0.41],
    [316, 3972, 0.46],
    [322, 3977, 0.64],
    [317, 3985, 0.48],
  ]) {
    for (let j = 0; j < 3; j++) {
      const size = j ? r * (0.22 + 0.31 * random()) : r
      stone(
        m,
        x + (j ? random() * 1.6 - 0.8 : 0),
        y + j * 0.49,
        -0.035,
        size,
        size * 0.22,
        j ? 0x9e916e : 0x887e68,
        random,
      )
    }
    for (let j = 0; j < 8; j++)
      tussock(m, x + random() * 2.9 - 1.45, y + random() * 3 - 1, 0.17 + 0.28 * random(), random)
  }
}
