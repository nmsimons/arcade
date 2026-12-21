import { climbingWall, climbingPanel, starts, trainingFace } from './climbingPanel.ts'
import { cliff, cliffFace, splitRock } from './crag.ts'
import { pitches } from './cliffRoutes.ts'
import { ridge, scrambleRidge } from './practiceRidge.ts'
import type { Cell, Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

// Riverside rescue yard. The vehicle joins the normal parking survey,
// the apron and roofs use the same world units as the collision field.
export const practiceCar = { training: true, x: 1.55, y: 15.67, length: 4, color: 0xf0d49d }
export const tower = { x: 1.55, y: 24.25, w: 2.04, d: 1.97, h: 5.15, deck: true }
export { cliff }
export const practiceLadder = {
  x: tower.x - tower.w - 0.34,
  y: tower.y + 0.72,
  dx: 1,
  dy: 0,
  top: tower.h,
  ladder: true,
}

const timber = [
  { x: practiceCar.x, y: 19.62, w: 1.62, d: 0.85, h: 2.32 },
  { x: -4.46, y: 16.86, w: 1.58, d: 0.45, h: 0.94 },
  { x: -4.46, y: 20.01, w: 1.38, d: 0.78, h: 1.83 },
  { x: -4.46, y: 24.14, w: 1.6, d: 1.72, h: 3.38 },
]
const crags = [
  { x: 6.12, y: 16.11, w: 1.03, d: 0.96, h: 1.03 },
  { x: 8.47, y: 17.64, w: 1.18, d: 1.21, h: 2.38 },
  { x: 6.47, y: 20.03, w: 1.24, d: 1.03, h: 3.76 },
  { x: 9.25, y: 20.31, w: 1.05, d: 1.43, h: 4.83 },
  cliff,
]

// The west lane continues across two pendulums. The far deck spans an
// open passage so both ends have purchase and the middle hangs free.
export const swings = [28.56, 34.01].map((y) => ({ x: -4.46, y, top: 9.72, tail: 1.25 }))
export const swingPosts = swings.map(({ x, y, top }) => ({
  x: x + 2.49,
  y,
  w: 0.125,
  d: 0.125,
  h: top + 0.32,
  pillar: true,
}))
const supports = [-4.46, 5.1].map((x) => ({ x, y: 38.03, w: 1.65, d: 1.53, h: 3.04 }))
export const swingLandings = [timber[3], supports[0]]
export const span = {
  x: (supports[0].x + supports[1].x) / 2,
  y: supports[0].y,
  h: supports[0].h,
  w: (supports[1].x - supports[0].x) / 2 - supports[0].w,
  d: supports[0].d,
  canopy: true,
}
export const crossing = {
  x: span.x,
  direction: 1,
  front: span.y - span.d,
  depth: 2 * span.d,
  width: 2 * span.w,
  back: span.h,
  lip: span.h,
  clearance: span.h - 0.23,
  posts: [] as number[],
}
export { climbingWall }
// Site coordinates are independent of the material. The approach normal
// also defines the climber's right when crossing a face.
const climbs = [
  {
    x: climbingWall.x,
    y: climbingWall.y - climbingWall.d,
    w: climbingWall.w - 0.12,
    bottom: 0,
    normal: 1,
    face: trainingFace,
  },
  { x: cliff.x, y: cliff.y + cliff.d, w: cliff.w - 0.3, normal: -1, face: cliffFace, bottom: 0 },
]
// The follow camera can project lateral travel to the face. Physical
// contact and HUD prompts always use the current position.
export function atHolds(px: number, py: number, reach: number, drift = 0, training = false) {
  if (px <= 650 && !training) return
  for (const site of px > 650 ? pitches : climbs) {
    const gap = (site.y - py) * site.normal
    if (gap >= -0.018 && gap <= reach && Math.abs(px + drift * gap - site.x) < site.w) return site
  }
}
export const practiceRope = {
  x: climbingWall.x + climbingWall.w + 0.36,
  y: climbingWall.y,
  dx: -1,
  dy: 0,
  top: climbingWall.h,
  ladder: false,
}
export const pitch = 0.44
export const practiceTree = { x: 24.42, y: 27.55, kind: 2, z: 0, h: 9.53 }
export const practiceDecks = [
  tower,
  climbingWall,
  ...[...timber, ...crags, ...supports].map((b) => ({ ...b, deck: true })),
]
export const rigging = [
  ...swingPosts,
  span,
  ...swings.map(({ x, y, top }) => ({ x: x + 1.16, y, h: top + 0.32, w: 1.52, d: 0.12, canopy: true })),
]

type Block = { x: number; y: number; w: number; d: number; h: number }

const ember = 0xd94e27,
  cream = 0xffefcb,
  gold = 0xffaf28,
  steel = 0x365760
const plank = 0xbe8856

// A beam around the crown gives the whole course one readable grip line.
function platform(m: Mesh, b: Block) {
  const { x, y, w, d, h } = b
  const a = x - w,
    back = y - d
  m.box(a + 0.048, back + 0.048, -0.03, 2 * w - 0.096, 2 * d - 0.096, h - 0.148, 0xa26d4b)
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      m.box(x + sx * (w - 0.092) - 0.087, y + sy * (d - 0.092) - 0.087, 0, 0.174, 0.174, h - 0.17, steel)
    }
  if (h > 1.3)
    for (const side of [-1, 1]) {
      const sy = y + side * (d - 0.035)
      m.box(a + 0.125, sy - 0.032, 0.22, 2 * w - 0.25, 0.064, 0.15, plank)
      m.box(a + 0.125, sy - 0.032, h - 0.432, 2 * w - 0.25, 0.064, 0.168, plank)
    }
  m.box(a, back, h - 0.182, 2 * w, 2 * d, 0.108, gold)
  m.box(a, back, h - 0.074, 2 * w, 2 * d, 0.074, 0xe4b877)
  for (const sign of [-1, 1])
    m.sheet(x + sign * (w - 0.28) - 0.052, back + 0.012, h + 0.009, 0.104, 2 * d - 0.024, cream)
}

function lookout(m: Mesh) {
  const { x, y, w, d, h } = tower
  const a = x - w,
    b = y - d
  m.box(a + 0.086, b + 0.086, -0.02, 2 * w - 0.172, d * 2 - 0.172, 2.53, steel)
  m.box(a + 0.09, b + 0.09, 2.51, w * 2 - 0.18, d * 2 - 0.18, 0.22, cream)
  m.box(a + 0.086, b + 0.086, 2.73, w * 2 - 0.172, d * 2 - 0.172, h - 2.97, ember)
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const X = x + sx * (w - 0.12),
        Y = y + sy * (d - 0.12)
      m.box(X - 0.108, Y - 0.108, 0, 0.216, 0.216, h - 0.24, 0x28414b)
      m.box(X - 0.116, Y - 0.116, 0.06, 0.232, 0.232, 0.33, 0x8b9995)
    }
  for (const s of [-1, 1]) {
    // Two broad openings suggest the rooms on each landing of the drill tower.
    for (const z of [1.07, 3.59]) {
      m.box(x + s * (w - 0.085) - 0.021, y - 0.81, z, 0.042, 1.62, 0.85, 0x193745)
      m.box(x + s * (w - 0.052) - 0.046, y - 0.91, z - 0.106, 0.092, 1.82, 0.106, 0xd1c2a4)
    }
    const face = y + s * (d - 0.067)
    m.box(x - 1.22, face - 0.026, 0.91, 2.44, 0.052, 0.89, 0x193745)
    m.box(x - 1.28, face - 0.083, 0.798, 2.56, 0.166, 0.126, 0xd0bd9f)
    // Rescue chevron on both approaches, readable from the road.
    for (const side of [-1, 1]) {
      const p = (u: number, z: number): Point => [x + side * u, face + s * 0.02, z]
      m.quad(p(0, 4.49), p(0.94, 3.845), p(0.94, 3.43), p(0, 4.075), cream)
    }
  }
  m.box(a, b, h - 0.24, 2 * w, 2 * d, 0.19, cream)
  m.box(a, b, h - 0.05, 2 * w, 2 * d, 0.05, 0x527278)
  // Bright takeoff rails mark the two clear running jumps.
  for (const s of [-1, 1]) m.sheet(x + s * (w - 0.21) - 0.073, y - 0.99, h + 0.012, 0.146, 1.98, gold)
}

// Broken corners, tilted bedding planes and large shaded faces keep
// the practice crag legible alongside the faceted natural stone.
function rock(m: Mesh, block: Block, n: number) {
  const { x, y, w, d, h } = block
  const split = block === cliff
  if (split) splitRock(m)
  const band = h < 2 ? 1 : h < 4 ? 2 : 3
  const shelf: [number, number][] = [
    [-w + 0.29, -d],
    [w - 0.38, -d],
    [w, -d + 0.22],
    [w, d - 0.41],
    [w - 0.21, d],
    [-w + 0.35, d],
    [-w, d - 0.28],
    [-w, -d + 0.29],
  ]
  const ring = (j: number) =>
    shelf.map(([u, v], i): Point => {
      const base = j === 0,
        top = j === band
      const variation = Math.sin(n * 12 + i * 7 + j * 3)
      const change = top ? 0 : base ? 0.07 : 0.096 * variation + 0.02
      const z = base ? -0.056 : top ? h : (h * j) / band + 0.36 * variation + 0.182 * u
      if (split && (i === 4 || i === 5)) return [x + u, y + v, z]
      return [x + u + Math.sign(u) * change, y + v + Math.sign(v) * change, z]
    })
  const original = m.material
  let from = ring(0)
  for (let j = 1; j <= band; j++) {
    const to = ring(j)
    const color = [0x827666, 0x9b8871, 0xb09d82][j - 1]
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8
      const light = (i + n * 3 + j) % 6
      if (!split || i !== 4) {
        // Only the steep sides need a wider shadow filter below the lip.
        m.material = 14
        m.quad(
          from[i],
          from[k],
          to[k],
          to[i],
          light < 2 ? color + 0x090706 : light > 4 ? color - 0x080806 : color,
        )
        m.material = original
      }
      if (j === band) {
        for (const p of [[x, y, h] as Point, to[i], to[k]]) m.vertex(p, 0xc5b79a)
      }
    }
    from = to
  }
}

function apron(m: Mesh) {
  const path = [
    [-6.85, 15.77],
    [-5.37, 13.8],
    [6.22, 13.8],
    [10.81, 16.37],
    [11.23, 22.33],
    [10.55, 28.86],
    [1.27, 29.17],
    [-5.79, 27.4],
    [-7.21, 20.01],
  ]
  for (let i = 0; i < path.length; i++) {
    const a = path[i],
      b = path[(i + 1) % path.length]
    m.vertex([a[0], a[1], 0.014], 0xc3a26d)
    m.vertex([b[0], b[1], 0.014], 0xc3a26d)
    m.vertex([2, 22, 0.014], 0xc3a26d)
  }
  // The stencil reads from the pad. Each of the three lanes starts
  // at a painted dash and ends on a surface you can jump from.
  const stencil = [
    '1111 10001 10001',
    '1000 10001 11011',
    '1011 01010 10101',
    '1001 00100 10001',
    '1111 00100 10001',
  ]
  const left = practiceCar.x + 1.28
  m.sheet(left - 2.92, 12.79, 0.022, 3.28, 1.016, steel)
  for (const [row, letters] of stencil.entries()) {
    for (const run of letters.matchAll(/1+/g))
      m.sheet(
        left - ((run.index ?? 0) + run[0].length) * 0.16,
        13.698 - (row + 1) * 0.16,
        0.037,
        run[0].length * 0.16,
        0.16,
        cream,
      )
  }
  // A short starting stripe at each lane and a blue landing mat.
  for (const x of [-4.46, 1.55, 6.12]) m.sheet(x - 1.04, 14.045, 0.024, 2.08, 0.14, cream)
  m.box(cliff.x - cliff.w, 26, 0.01, 2 * cliff.w, 2.29, 0.047, 0x29767c)
  for (const side of [-1, 1])
    m.sheet(cliff.x + side * (cliff.w - 0.184) - 0.046, 26.12, 0.068, 0.092, 2.05, cream)
}

function highCourse(m: Mesh) {
  // A single sand runout under the pair. Keep the landing marks clear
  // of the poles so the targets read from the first jump.
  m.material = 0
  m.sheet(-7.64, 26.48, 0.009, 15.61, 13.47, 0xc3a26d)
  m.box(-6.27, 26.49, 0.021, 3.62, 9.87, 0.042, 0x357c80)
  for (const x of [-6.06, -2.96]) m.sheet(x, 26.58, 0.075, 0.079, 9.68, cream)
  const right = climbingWall.x + climbingWall.w
  m.sheet(10.15, 18.99, 0.018, right + 0.98 - 10.15, 7.66, 0xc3a26d)
  m.box(climbingWall.x - climbingWall.w, 19.22, 0.021, 2 * climbingWall.w, 2.93, 0.041, 0x357c80)
  for (const u of starts) m.sheet(climbingWall.x - u - 0.3, 19.46, 0.076, 0.6, 0.097, cream)
  m.material = 8
  for (const b of supports) platform(m, b)
  const a = span.x - span.w,
    b = span.y - span.d
  m.box(a, b, span.h - 0.23, 2 * span.w, 2 * span.d, 0.156, gold)
  m.box(a, b, span.h - 0.074, 2 * span.w, 2 * span.d, 0.074, 0xe4b877)
  for (const side of [-1, 1]) {
    m.box(a, span.y + side * (span.d - 0.155) - 0.07, span.h - 0.392, 2 * span.w, 0.14, 0.163, steel)
    m.sheet(
      a + 0.053,
      span.y + side * (span.d - 0.24) - 0.045,
      span.h + 0.009,
      span.w * 2 - 0.106,
      0.09,
      cream,
    )
  }
  for (const { x, y, h, w, d } of swingPosts) {
    m.box(x - w, y - d, -0.062, w * 2, d * 2, h + 0.062, steel)
    m.box(x - 0.16, y - 0.16, -0.01, 0.32, 0.32, 0.36, 0x959c93)
    m.box(x - 0.117, y - 0.117, 0.35, 0.234, 0.234, 0.59, gold)
    m.tube([x, y, h - 1.86], [x - 1.55, y, h - 0.12], 0.11, steel, 5)
  }
  for (const { x, y, top } of swings) {
    m.box(x - 0.36, y - 0.125, top + 0.06, 3.05, 0.25, 0.26, steel)
    m.box(x - 0.19, y - 0.15, top - 0.05, 0.38, 0.3, 0.394, ember)
    m.box(x - 0.046, y - 0.154, top - 0.041, 0.092, 0.308, 0.383, cream)
  }
  m.tube([swingPosts[0].x, swingPosts[0].y, 8.62], [swingPosts[1].x, swingPosts[1].y, 8.62], 0.101, steel, 6)
  climbingPanel(m)
}

export function practiceYard(cell: Cell) {
  const m = cell(tower.x, tower.y)
  m.material = 0
  apron(m)
  m.material = 8
  for (const b of timber) platform(m, b)
  lookout(m)
  crags.forEach((b, i) => rock(m, b, i))
  highCourse(cell(span.x, span.y))
  scrambleRidge(cell(ridge.x, ridge.y))
  m.material = 0
}
