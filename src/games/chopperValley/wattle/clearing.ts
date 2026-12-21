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
      [177.5, 1957, 1.28, 0.004],
      [178.60000000000002, 1960, 0.96, 0.004],
      [179.3, 1964, 0.8],
      [179.45, 1968, 0.87],
      [180.3, 1972, 0.86],
      [181.8, 1976, 0.79],
      [183, 1980, 0.78],
      [183.5, 1984, 0.84],
      [184.45, 1988, 0.9],
      [185, 1991, 0.85],
      [185, 1995, 0.94],
    ],
    0.018,
  )
  tread(
    [
      [184.3, 1987, 0.49],
      [186, 1989, 0.55],
      [189, 1991, 0.63],
      [191, 1994, 0.55],
      [192, 1999, 0.64],
      [191.60000000000002, 2003, 0.59],
      [190, 2006, 0.63],
      [187.2, 2008, 0.64],
      [185, 2009, 0.8],
    ],
    0.016,
  )
  tread(
    [
      [185, 2004, 0.96],
      [185, 2008, 0.85],
      [184, 2012, 0.8],
      [183.39999999999998, 2017, 0.69],
      [184, 2022, 0.76],
      [185.5, 2026, 0.64],
      [186.39999999999998, 2032, 0.72],
      [187, 2037, 0.66],
      [187, 2041, 0.69],
    ],
    0.019,
  )
  // Dressed banks sit outside the walking line. Low stones stay below
  // boot height so the surface can still be crossed anywhere.
  for (const [x, y, r] of [
    [175, 1962, 0.75],
    [182.5, 1966, 0.53],
    [175.8, 1971, 0.85],
    [177, 1972, 0.38],
    [187, 1977, 0.67],
    [180.2, 1983, 0.64],
    [190.3, 1987, 0.63],
    [180.7, 1992, 0.51],
    [193.39999999999998, 1996, 0.7],
    [178.60000000000002, 2001, 0.83],
    [188.5, 2006, 0.41],
    [181, 2012, 0.46],
    [187, 2017, 0.64],
    [182, 2025, 0.48],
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
