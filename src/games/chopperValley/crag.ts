import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { climbingFace, type Face, type Hold } from './holds.ts'

export const cliff = { x: 7.48, y: 23.88, w: 1.94, d: 1.99, h: 6.18, deck: true }
const { x, y, w, d, h } = cliff
const left = -w + 0.35,
  right = w - 0.21
const layers = [
  [-0.055, 0.076],
  [1.8, 0.02],
  [3.08, 0.098],
  [3.7, 0.04],
  [5.12, 0.089],
  [h, 0],
]
export function depth(z: number) {
  for (let i = 1; i < layers.length; i++) {
    const [high, b] = layers[i]
    if (z > high) continue
    const [low, a] = layers[i - 1]
    return a + (b - a) * Math.max(0, (z - low) / (high - low))
  }
  return 0
}

// The ends of split rock shelves are usable by both boots and fingers.
// A flake breaks short of the upper seam on the left. The central
// crack stays continuous and a traverse rejoins it around the break.
function seam(color: number, ledges: [number, number, number, number?][]) {
  return ledges.map(([u, z, width, rise = 0.108]) => ({ u, z, width, depth: depth(z) + rise, color }))
}
const middle = seam(0xe5cd9c, [
  [-0.34, 0.25, 0.48],
  [0.29, 0.72, 0.4],
  [-0.24, 1.17, 0.42],
  [0.3, 1.69, 0.56],
  [-0.41, 2.06, 0.37],
  [0.15, 2.51, 0.34],
  [-0.38, 3.03, 0.48, 0.14],
  [0.22, 3.54, 0.42],
  [-0.16, 3.91, 0.41],
  [0.46, 4.35, 0.35],
  [-0.22, 4.89, 0.54],
  [0.34, 5.37, 0.39],
  [-0.33, 5.82, 0.49],
])
const west = seam(0xd3b28a, [
  [-1.21, 0.45, 0.62],
  [-0.83, 0.93, 0.53],
  [-1.33, 1.55, 0.36],
  [-0.83, 2.01, 0.31],
  [-1.32, 2.57, 0.39],
  [-0.95, 3.17, 0.55, 0.148],
  [-1.15, 4.4, 0.68, 0.153],
  [-0.71, 4.86, 0.36],
  [-1.28, 5.34, 0.41],
  [-0.88, 5.78, 0.38],
])
const east = seam(0xd7c5a7, [
  [1.17, 0.46, 0.61],
  [0.83, 1.1, 0.43],
  [1.46, 1.6, 0.4],
  [0.92, 2.09, 0.46],
  [1.4, 2.48, 0.55],
  [0.69, 2.98, 0.34],
  [1.29, 3.35, 0.58, 0.132],
  [0.84, 3.89, 0.32],
  [1.42, 4.32, 0.47],
  [0.96, 4.77, 0.59],
  [1.47, 5.32, 0.38],
  [0.87, 5.76, 0.4],
])
export const shelves = [...middle, ...west, ...east]
let routes: Face | undefined
export function cliffFace() {
  return (routes ??= climbingFace(shelves, depth, h))
}

// Trace two fractures up through the beds. Each cut gives the elevation,
// the two splits and the usable lips in the three slabs, from left to right.
// Unbroken stone carries across the gap in the western climb.
const cuts: [number, number, number, Hold?, Hold?, Hold?][] = [
  [-0.056, -0.92, 0.35],
  [0.35, -0.75, 0.52, west[0], middle[0], east[0]],
  [0.81, -0.43, 0.62, west[1], middle[1]],
  [1.23, -0.61, 0.36, undefined, middle[2], east[1]],
  [1.62, -0.76, 0.79, west[2], middle[3], east[2]],
  [2.04, -0.63, 0.46, west[3], middle[4], east[3]],
  [2.55, -0.74, 0.41, west[4], middle[5], east[4]],
  [3.12, -0.65, 0.35, west[5], middle[6], east[5]],
  [3.42, -0.82, 0.44, undefined, middle[7], east[6]],
  [3.97, -0.95, 0.56, undefined, middle[8], east[7]],
  [4.34, -0.71, 0.89, west[6], middle[9], east[8]],
  [4.85, -0.51, 0.4, west[7], middle[10], east[9]],
  [5.41, -0.68, 0.62, west[8], middle[11], east[10]],
  [5.73, -0.66, 0.45, west[9], middle[12], east[11]],
  [h, -0.48, 0.28],
]

const at = (u: number, z: number, q: number): Point => [x + u, y + d + q, z]

// Bridge successive, offset lips with broad planes. Take the shorter
// diagonal so an off-centre flake doesn't pull a fan across the slab.
function bridge(m: Mesh, low: Point[], high: Point[], color: number) {
  const span = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  let i = 0,
    j = 0
  while (i + 1 < low.length || j + 1 < high.length) {
    const a = low[i],
      b = high[j]
    const next = low[i + 1],
      other = high[j + 1]
    const facesOut = (p: Point) => (b[2] - a[2]) * (p[0] - a[0]) > (b[0] - a[0]) * (p[2] - a[2])
    const advance = !other || (next && facesOut(next) && (!facesOut(other) || span(next, b) < span(other, a)))
    const c = advance ? low[++i] : high[++j]
    // Thin pockets in the bedding taper away before the next fracture.
    const start = advance ? a : b
    const tip = advance ? b : a
    const grain = Math.sin(17 * start[2] + 7 * c[0])
    if (c[0] - start[0] > 0.24 && grain > 0.1) {
      const p: Point = [
        start[0] * 0.42 + c[0] * 0.45 + tip[0] * 0.13,
        start[1] * 0.42 + c[1] * 0.45 + tip[1] * 0.13 - 0.02,
        start[2] * 0.42 + c[2] * 0.45 + tip[2] * 0.13,
      ]
      for (const v of [c, a, p]) m.vertex(v, advance ? color - 0x282219 : color)
      for (const v of [a, b, p]) m.vertex(v, color)
      for (const v of [b, c, p]) m.vertex(v, advance ? color : color - 0x282219)
    } else {
      for (const v of [a, b, c]) m.vertex(v, color)
    }
  }
}

// The middle vertex of each lip is the exact contact used by the climber.
// Taper both ends into the surrounding slab and return the two open edges.
function shelf(m: Mesh, g: Hold | undefined, lo: Point, hi: Point, stone: number, skew: number) {
  const lip: Point[] = [],
    back: Point[] = [],
    flake: Point[] = []
  if (!g) return { back, flake }
  const tilt = Math.cos(g.z * 9 + g.u * 13)
  for (const side of [-1, 0, 1]) {
    const offset = side * g.width * (0.46 + side * skew * 0.04)
    const pos = Math.max(lo[0] - x + 0.052, Math.min(hi[0] - x - 0.052, g.u + offset))
    const level = g.z + side * skew * 0.044
    const q = g.depth - Math.abs(side) * (0.022 + side * tilt * 0.021)
    lip.push(at(pos, level, q))
    back.push(at(pos, level + 0.02 + 0.013 * tilt, depth(level) - 0.033 + side * 0.023 * skew))
    flake.push(
      at(
        pos - (pos - g.u) * (0.17 + 0.12 * tilt),
        level - 0.113 - 0.062 * Math.sin(2 * side + 16 * g.z),
        q - 0.02 + side * 0.02 * skew,
      ),
    )
  }
  for (const p of [lip[0], lo, back[0], lip[2], back[2], hi]) m.vertex(p, stone)
  for (const p of [lip[0], flake[0], lo, lip[2], hi, flake[2]]) m.vertex(p, stone - 0x100f0d)
  for (let i = 0; i < 2; i++) {
    m.quad(lip[i], back[i], back[i + 1], lip[i + 1], g.color)
    m.quad(flake[i], lip[i], lip[i + 1], flake[i + 1], stone + (skew < -0.35 ? 0x090705 : 0x251e13))
  }
  return { back, flake }
}

export function splitRock(m: Mesh) {
  for (let slab = 0; slab < 3; slab++) {
    let previous: Point[] = []
    for (const [z, a, b, ...holds] of cuts) {
      const g = holds[slab]
      const u = [left, a, b, right]
      const skew = Math.sin(13 * z + slab * 7)
      const end = (index: number, side: number) => {
        const outer = index === 0 || index === 3
        const split = Math.sin(2.7 * z + index * 4)
        const gap = outer ? 0.058 + 0.034 * skew : 0.036 + 0.024 * split
        const root = at(u[index], z, outer || z === h ? 0 : depth(z) - gap * (0.48 + split))
        const edge = at(u[index] + side * gap, z, z === h ? 0 : depth(z) + 0.044 * skew * side)
        return side > 0 ? [root, edge] : [edge, root]
      }
      const l = end(slab, 1),
        r = end(slab + 1, -1)
      const bed = z + 0.22 * slab
      const stone =
        (bed < 1.7 ? 0x927965 : bed < 3.3 ? 0xad8b6a : bed < 4.7 ? 0x978574 : 0xbfa17c) +
        Math.round(skew * 14) * 0x010101
      const { back, flake } = shelf(m, g, l[1], r[0], stone, skew)
      if (previous.length) {
        const n = previous.length
        m.quad(previous[0], l[0], l[1], previous[1], slab === 0 ? stone : stone - 0x17140f)
        bridge(m, previous.slice(1, -1), [l[1], ...flake, r[0]], stone)
        m.quad(previous[n - 2], r[0], r[1], previous[n - 1], slab === 2 ? stone : stone - 0x211c15)
      }
      previous = [...l, ...back, ...r]
    }
  }

  // Sparse grass takes root at the margins of the ledges.
  for (const [g, side, size] of [
    [west[6], -1, 0.19],
    [east[6], 1, 0.13],
    [east[2], 1, 0.2],
    [west[1], -1, 0.12],
    [east[11], 1, 0.16],
  ] as const) {
    const u = g.u + side * g.width * 0.38
    for (let i = 0; i < 11; i++) {
      const fan = Math.sin(i * 5 + u)
      const spread = fan * size
      const base = u + spread * 0.24
      const color = [0x949346, 0xb5a956, 0x757932][i % 3]
      m.vertex(at(base - 0.021, g.z - 0.045, g.depth - 0.063), color)
      m.vertex(at(base + 0.021, g.z - 0.045, g.depth - 0.036), color)
      m.vertex(
        at(
          u + spread,
          g.z + size * (0.87 + 0.44 * Math.cos(i * 3.5) - 0.33 * Math.abs(fan)),
          g.depth + size * (0.34 + 0.43 * Math.sin(i * 3)),
        ),
        color,
      )
    }
  }
}
