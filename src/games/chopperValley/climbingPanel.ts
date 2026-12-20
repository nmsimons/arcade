import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { climbingFace, type Face, type Hold } from './holds.ts'

// Face coordinates run to the climber's right and up, in metres. The
// last two values on a hold are its usable width and how far it projects.
export const climbingWall = { x: 16.27, y: 23.64, w: 4.37, d: 1.33, h: 8.26, deck: true }
const { x, y, w, d, h } = climbingWall
const lip = y - d

const ember = 0xfc5417,
  blue = 0x12578a,
  pine = 0x098772,
  plum = 0xaf3856
const chalk = 0xffefcb,
  rail = 0x375863,
  gold = 0xffac27

// Broad changes of grade. Keep the lip flush with the walkable roof.
const profile = [
  [0, 0.018],
  [1.72, 0.003],
  [3.67, 0.159],
  [5.39, 0.044],
  [6.86, 0.114],
  [h - 0.22, 0],
]
export function faceDepth(z: number) {
  for (let i = 1; i < profile.length; i++) {
    const [b, q] = profile[i]
    if (z > b) continue
    const [a, p] = profile[i - 1]
    return p + (q - p) * Math.max(0, (z - a) / (b - a))
  }
  return 0
}

// A vertical line of large jugs, a wandering flank, a broken route
// over the bulge and a line of side pulls. The short rails tie them together.
export const trainingHolds: Hold[] = []
function route(color: number, points: [number, number, number?, number?][]) {
  for (const [u, z, width = 0.31, rise = 0.1] of points)
    trainingHolds.push({ u, z, width, depth: faceDepth(z) + rise, color })
}
route(ember, [
  [-0.27, 0.23, 0.43],
  [0.35, 0.62, 0.26],
  [-0.29, 1.13],
  [0.28, 1.61, 0.43],
  [-0.48, 2.02, 0.39],
  [0.06, 2.47],
  [-0.53, 2.92, 0.31],
  [-0.01, 3.29, 0.5, 0.135],
  [-0.7, 3.79],
  [0.07, 4.28, 0.27],
  [-0.38, 4.64, 0.39],
  [0.39, 5.13, 0.27],
  [-0.13, 5.61],
  [0.66, 6.02, 0.42],
  [0.03, 6.43],
  [0.59, 6.89, 0.24],
  [-0.18, 7.32, 0.36],
  [0.36, 7.81, 0.43],
])
route(pine, [
  [1.86, 0.29, 0.32],
  [2.5, 0.68, 0.28],
  [1.7, 1.16, 0.22],
  [2.24, 1.53, 0.37],
  [1.45, 2.06, 0.26],
  [2.1, 2.38, 0.36],
  [1.62, 2.93, 0.4],
  [2.44, 3.31, 0.29],
  [1.99, 3.83, 0.28],
  [2.78, 4.24, 0.49, 0.15],
  [2.2, 4.79, 0.25],
  [2.8, 5.22, 0.33],
  [2.01, 5.55, 0.27],
  [2.46, 6.09],
  [1.77, 6.42, 0.23],
  [2.25, 6.99, 0.42],
  [1.61, 7.34, 0.31],
  [2.24, 7.78, 0.43],
])
route(blue, [
  [-2.34, 0.31, 0.28],
  [-1.73, 0.77, 0.36],
  [-2.51, 1.29, 0.33],
  [-1.96, 1.69, 0.46],
  [-2.76, 2.12, 0.34],
  [-2.13, 2.59, 0.29],
  [-2.65, 3.03, 0.28],
  [-1.83, 3.54, 0.5, 0.144],
  [-2.35, 3.89, 0.31],
  [-2.06, 5.02, 0.53, 0.16],
  [-2.78, 5.41, 0.29],
  [-2.19, 5.95, 0.34],
  [-2.96, 6.39, 0.21],
  [-2.48, 6.82, 0.27],
  [-3.19, 7.32, 0.39],
  [-2.55, 7.87, 0.5],
])
route(plum, [
  [3.23, 0.29, 0.35],
  [3.84, 0.92, 0.23],
  [3.2, 1.48, 0.29],
  [3.84, 1.94, 0.42],
  [3.11, 2.55, 0.27],
  [3.63, 2.91, 0.31],
  [3.21, 3.44, 0.23],
  [3.73, 3.97, 0.25],
  [3.42, 4.52, 0.32],
  [3.83, 5.14, 0.28],
  [3.16, 6.43, 0.5, 0.159],
  [3.84, 6.78, 0.23],
  [3.12, 7.31, 0.29],
  [3.67, 7.76, 0.32],
])
route(chalk, [
  [-3.88, 0.39, 0.26],
  [-3.38, 0.87, 0.47],
  [-3.84, 1.46, 0.27],
  [-3.35, 1.85, 0.33],
  [-3.92, 2.36, 0.28],
  [-3.48, 2.9, 0.35],
  [-3.98, 3.57, 0.22],
  [-3.37, 4.11, 0.4],
  [-3.86, 4.63, 0.27],
  [-3.38, 5.21, 0.3],
  [-3.91, 5.64, 0.24],
  [-3.54, 6.18, 0.37],
  [-3.89, 6.75, 0.34],
])
route(rail, [
  [-1.17, 0.46, 0.22],
  [-1.36, 1.21, 0.26],
  [-1.12, 1.83, 0.31],
  [-1.44, 2.52, 0.26],
  [-0.94, 3.26, 0.33],
  [0.94, 0.84, 0.25],
  [0.91, 1.93, 0.3],
  [0.74, 2.71, 0.28],
  [1.12, 3.65, 0.34],
  [0.67, 4.48, 0.3],
  [1.5, 5.08, 0.35],
  [1.28, 5.82, 0.24],
  [1.13, 7.11, 0.31],
  [-1.21, 4.56, 0.41],
  [-1.7, 5.94, 0.27],
  [-1.06, 6.44, 0.3],
  [-1.72, 7.31, 0.48],
  [-1.05, 5.27, 0.3],
  [-0.89, 7.07, 0.23],
  [-1.16, 7.78, 0.29],
  [2.78, 1.98, 0.29],
  [2.91, 2.84, 0.23],
  [0.77, 3.22, 0.21],
])
export const starts = [-3.59, -2.22, 0, 2.11, 3.54]

let routes: Face | undefined
export function trainingFace() {
  return (routes ??= climbingFace(trainingHolds, faceDepth, h))
}

// Wide shelves project from a low angular volume. A small incut gets a
// single chisel face, while the larger jugs wrap around both sides.
function jug(m: Mesh, g: Hold) {
  const half = g.width / 2,
    rise = g.depth - faceDepth(g.z)
  const wide = rise > 0.13
  const tall = wide ? 0.53 : rise * 1.12 + half * 0.226
  const lean = Math.sin(g.u * 17 + g.z * 31) * (wide ? 0.066 : 0.37)
  const r = (u: number, z: number, q: number): Point => {
    const level = g.z + z * tall + u * lean * half
    return [x - g.u - u * half, lip - faceDepth(level) - q * rise, level]
  }
  const a = r(-1, 0, -0.201),
    b = r(1, 0, -0.201)
  const c = r(0.81, -0.044, 0.93),
    e = r(-0.77, -0.044, 1)
  m.quad(a, b, c, e, g.color)
  if (wide) {
    const A = r(-1.71, -0.03, -0.26),
      B = r(1.82, 0.04, -0.21)
    const C = r(lean * 17, -1.18, -0.24),
      D = r(-0.28, -0.71, 0.78)
    const i = r(-0.72, -0.208, 0.957),
      j = r(0.799, -0.248, 0.862)
    const base = g.color === ember ? 0x32818a : 0xffe0a4
    m.quad(e, c, j, i, g.color)
    for (const v of [a, e, i, b, j, c]) m.vertex(v, g.color)
    m.quad(i, j, B, A, base)
    for (const v of [A, i, D, i, j, D, j, B, D, B, C, D, C, A, D]) m.vertex(v, base)
  } else if (g.width < 0.28) {
    const f = r(0.31 + lean, -1.08, 0.38),
      i = r(0.63, -0.89, -0.22)
    for (const v of [a, e, f, e, c, f, f, c, i, c, b, i, a, f, i]) m.vertex(v, g.color)
  } else {
    const f = r(0.15 + lean * 0.56, -1.04, 0.72)
    const i = r(0.69, -0.76, -0.2),
      j = r(-0.74, -0.81, -0.2)
    m.quad(e, c, f, j, g.color)
    m.quad(b, i, f, c, g.color)
    for (const v of [a, e, j, i, j, f]) m.vertex(v, g.color)
  }
}

export function climbingPanel(m: Mesh) {
  m.box(x - w, lip + 0.027, -0.05, 2 * w, 2 * d - 0.027, h - 0.17, 0x406366)
  const points = (u: number, i: number): Point => [x - u, lip - profile[i][1], profile[i][0]]
  // A small number of large interlocking faces read as laminated ply.
  const corner = [-2.82, -2.02, -2.78, -1.04, -0.11, -1.13]
  const end = [0.72, 1.51, 1.17, 2.58, 1.85, 2.55]
  for (let i = 1; i < profile.length; i++) {
    const low = [-w, corner[i - 1], end[i - 1], w],
      high = [-w, corner[i], end[i], w]
    for (let j = 0; j < 3; j++) {
      m.quad(
        points(low[j], i - 1),
        points(low[j + 1], i - 1),
        points(high[j + 1], i),
        points(high[j], i),
        [0xcb975c, 0xe6bb7f, 0xdba46a][j],
      )
    }
  }
  for (const hold of trainingHolds) jug(m, hold)
  for (const s of [-1, 1]) {
    m.box(x + s * (w - 0.072) - 0.084, lip - 0.165, -0.01, 0.168, 2 * d + 0.165, h - 0.21, rail)
    m.box(x + s * (w - 0.09) - 0.1, lip - 0.18, h - 0.79, 0.2, 2 * d + 0.204, 0.13, chalk)
  }
  m.box(x - w, lip, h - 0.22, 2 * w, 2 * d, 0.16, gold)
  m.box(x - w, lip, h - 0.06, 2 * w, 2 * d, 0.06, 0x658785)
  for (const u of starts) m.sheet(x - u - 0.31, lip + 0.21, h + 0.009, 0.62, 0.13, chalk)
}
