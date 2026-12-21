import {
  trees,
  houses,
  blocks,
  trucks,
  fixtures,
  lanes,
  throughRoads,
  fences,
  crops,
  pads,
  penstock,
} from './valley.ts'
import { cottages, walks, lakePad } from './lake.ts'
import { buildings } from './buildings/inventory.ts'
import { mapCenter } from './relief.ts'

// One texel per metre. Red stores sky occlusion, green stores worn ground.
// Static marks share the collision survey and cost one filtered fetch in flight.
export const surfaceHeight = 1600
export const surfaceWidth = surfaceHeight - 2 * mapCenter
export const surfaceOrigin = surfaceWidth / 2 - mapCenter
export const surfaceIndex = (x: number, y: number) =>
  2 * ((Math.floor(y) + surfaceHeight / 2) * surfaceWidth + Math.floor(x) + surfaceOrigin)
export function bakeSurface() {
  const data = new Uint8Array(surfaceWidth * surfaceHeight * 2)
  function stamp(x: number, y: number, w: number, d: number, r: number, shade: number, wear: number) {
    const a = x + surfaceOrigin - 0.5,
      b = y + surfaceHeight / 2 - 0.5,
      inv = 1 / (r * r)
    for (let j = Math.max(0, Math.ceil(b - d - r)); j <= Math.min(surfaceHeight - 1, b + d + r); j++) {
      const dy = Math.max(0, Math.abs(j - b) - d)
      for (let i = Math.max(0, Math.ceil(a - w - r)); i <= Math.min(surfaceWidth - 1, a + w + r); i++) {
        const dx = Math.max(0, Math.abs(i - a) - w)
        const k = 1 - (dx * dx + dy * dy) * inv
        if (k <= 0) continue
        const index = (j * surfaceWidth + i) * 2
        data[index] = Math.max(data[index], shade * k * k)
        data[index + 1] = Math.max(data[index + 1], wear * k)
      }
    }
  }
  function trail(r: number, wear: number, points: number[][]) {
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1],
        [u, v] = points[i]
      const steps = Math.ceil(Math.hypot(u - x, v - y))
      for (let k = 0; k <= steps; k++) {
        const t = k / steps
        stamp(x + (u - x) * t, y + (v - y) * t, 0, 0, r, 0, wear)
      }
    }
  }
  for (const { x, y, h, kind } of trees) {
    stamp(x + 0.35, y + 0.17, 0, 0, h * (kind === 2 ? 0.82 : 0.64), 164, 0)
    stamp(x, y, 0, 0, 1.9, 239, 0)
  }
  for (const points of lanes) trail(throughRoads.has(points) ? 4.65 : 3.6, 245, points)
  for (const path of walks) trail(1.63, 221, path)
  for (const { id, x, y } of cottages) {
    const { width, depth } = buildings[id]
    stamp(x, y, width / 2, depth / 2, 2.9, 218, 117)
  }
  stamp(lakePad.x, lakePad.y, 0, 0, 8.5, 69, 255)
  for (const { x, y, w, d } of [...houses, ...blocks]) {
    stamp(x, y, w / 2, d / 2, 4.1, 208, 91)
    stamp(x, y, w / 2, d / 2, 1.65, 255, 119)
  }
  for (const { x, y, w, d } of [...fixtures, ...penstock]) stamp(x, y, w, d, 2.75, 211, 136)
  for (const { x, y, w, d, orchard } of crops) stamp(x, y, w * 0.62, d * 0.62, orchard ? 2.4 : 1.35, 202, 0)
  for (const [x, y] of [
    [-27, 107],
    [-13, 511],
  ])
    stamp(x, y, 2, 0.65, 4.7, 172, 197)
  for (const [x, y] of trucks) stamp(x, y, 1.74, 0.75, 1.94, 0, 197)
  for (const [x, y, n, dx, dy] of fences)
    stamp(x + (n * dx) / 2, y + (n * dy) / 2, Math.abs(n * dx) / 2, Math.abs(n * dy) / 2, 1.25, 90, 0)
  for (const { x, y, z } of pads) if (!z || z === 42) stamp(x, y, 0, 0, 11, 69, 255)
  // Hardstands, loading areas, coach terminal shoulders and pen gateways.
  for (const [x, y, w, d, r] of [
    [-12, 0, 2.4, 6.6, 4],
    [-9, 5, 2, 2, 5],
    [-26, -78, 17, 16, 6],
    [-6, -72, 3, 7, 4],
    [14, -502, 14, 16, 6],
    [-95, 45, 13, 1.8, 5],
    [47, 97, 9, 1.7, 5],
    [6, 99, 1, 1, 6],
    [25, 492, 1, 1, 5],
    [627, -28, 3, 3, 5],
    [627, 0, 3, 2, 5],
    [629, 70, 4, 3, 5],
    [-656, 57, 8, 1.5, 5],
    [345, 121, 66, 39, 9],
    [346, 94, 48, 14, 10],
    [59, 509, 3, 5, 6],
    [-77, -95, 7, 2, 5],
  ])
    stamp(x, y, w, d, r, 0, 205)
  for (const points of [
    [
      [-164, -122],
      [-162, -119],
      [-164, -114],
    ],
    [
      [1, -11],
      [1, -7],
    ],
    [
      [-86, 51],
      [-81, 44],
      [-74, 41],
      [-75, 36],
    ],
    [
      [-107, 51],
      [-101, 56],
      [-99, 65],
    ],
    [
      [-54, 62],
      [-53, 57],
      [-56, 51],
      [-57, 38],
    ],
    [
      [-38, 62],
      [-36, 57],
      [-37, 50],
      [-34, 42],
    ],
    [
      [39, -71],
      [45, -72],
      [68, -77],
      [78, -83],
    ],
    [
      [35, -39],
      [40, -32],
      [52, -32],
      [52, -38],
    ],
    [
      [43, 21],
      [48, 32],
      [56, 36],
      [55, 44],
      [48, 46],
    ],
    [
      [99, 20],
      [109, 20],
      [115, 24],
      [115, 32],
      [100, 38],
    ],
    [
      [-78, -92],
      [-82, -98],
      [-82, -111],
      [-78, -112],
    ],
    [
      [55, 96],
      [58, 103],
      [57, 108],
    ],
    [
      [-17, 94],
      [-9, 100],
      [5, 99],
      [12, 105],
    ],
    [
      [4, 479],
      [13, 488],
      [24, 492],
      [39, 485],
    ],
    [
      [43, 485],
      [39, 501],
      [54, 503],
      [55, 511],
    ],
    [
      [15, -470],
      [19, -486],
      [18, -498],
    ],
    [
      [-645, 56],
      [-654, 59],
    ],
    [
      [602, 64],
      [609, 74],
      [626, 74],
    ],
  ])
    trail(2.4, 191, points)
  // Swaths join the farm lanes through the gaps between fields.
  for (const approach of [
    [
      [-68, -93],
      [-66, -103],
      [-66, -109],
      [-57, -109],
    ],
    [
      [-92, -90],
      [-95, -102],
      [-96, -109],
    ],
    [
      [78, -76],
      [81, -93],
      [79, -101],
      [67, -101],
      [65, -95],
    ],
    [
      [-54, 62],
      [-53, 66],
      [-61, 67],
    ],
    [
      [-38, 62],
      [-36, 67],
      [-43, 67],
    ],
    [
      [-100, 63],
      [-99, 72],
      [-110, 74],
      [-113, 81],
    ],
    [
      [-164, -122],
      [-163, -119],
      [-165, -115],
    ],
    [
      [-101, 45],
      [-106, 47],
      [-108, 51],
    ],
    [
      [48, 46],
      [53, 50],
      [53, 59],
      [60, 62],
    ],
    [
      [97, 38],
      [94, 52],
      [98, 58],
      [98, 63],
    ],
    [
      [-186, 50],
      [-180, 73],
      [-170, 80],
    ],
    [
      [162, 44],
      [158, 66],
      [150, 75],
    ],
    [
      [53, 97],
      [61, 97],
      [70, 99],
    ],
    [
      [108, 30],
      [101, 26],
      [96, 26],
    ],
  ])
    trail(2.9, 236, approach)
  // Keep the clinic approach open and join the two cottage verandas to
  // the lane. The narrow gravel paths show through the grass at low level.
  for (const [x, y] of [
    [-60, 62],
    [-43, 62],
    [-107, 65],
  ]) {
    trail(1.62, 255, [
      [x + 3, 51],
      [x + 7, 55],
      [x + 7, y + 3],
      [x + 5, y + 6],
      [x, y + 6],
    ])
  }
  return data
}
