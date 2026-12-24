import { plinth, roofing, siding } from '../finishes.ts'
import { at } from './axes.ts'
import { glazedLeaf } from './glazing.ts'
import { Mesh, type OverhangSide } from '../geometry.ts'
import type { Point } from '../flight.ts'
import { canopyPosts, door, palette, type Building, type Pane } from './inventory.ts'
import { insetWindow, wallFace, windowedBox } from './windows.ts'
import { canopyTrim } from './fixtures.ts'

export const cream = 0xf8ebca,
  glass = 0x274453,
  glint = 0x587682,
  steel = 0x344145,
  stone = 0x918679,
  dark = 0x362d26
const { cedar, bark, larch } = palette
export { at }
export function row(span: number, count: number, draw: (x: number, i: number) => void) {
  for (let i = 0; i < count; i++) draw(span * ((i + 0.5) / count - 0.5), i)
}
export function beam(m: Mesh, a: Point, b: Point, r: number, color: number) {
  m.tube(a, b, r, color, 4)
}
// Let the base, eaves and openings describe the wall. Only long timber
// sheds need the rhythm of structural bays across their blank sides.
const batten = 0.012
function wall(m: Mesh, w: number, top: number, color: number) {
  if (w < 10 || ![cedar, larch, bark, palette.rust].includes(color)) return
  const bays = Math.round(w / 3.5)
  const panes = localWindows(m)
  for (let i = 1; i < bays; i++) {
    const x = w * (i / bays - 0.5)
    wallFace(m, panes, x, 0, 0, .37, .12, top - .37, color - 0x130e0a, batten)
  }
}
export function shell(
  m: Mesh,
  w: number,
  d: number,
  h: number,
  rise: number,
  kind: Building['roof'],
  color: number,
  metal: number,
) {
  // The roof falls past the wall line. Cut the posts and battens to
  // the height at their outer edges so they meet the underside.
  const pitch = kind === 'flat' ? 0 : (2 * rise) / (kind === 'gable' ? w : d)
  const post = 0.15, top = h - (post / 2) * pitch
  const front = kind === 'gable' ? h : h - batten * pitch
  const side = kind === 'long' ? h : h - batten * pitch
  const material = m.material
  m.material = siding
  windowedBox(m, localWindows(m), -w / 2, -d / 2, 0, w, d, h, color)
  m.material = plinth
  m.box(-w / 2 - 0.055, -d / 2 - 0.055, 0, w + 0.11, d + 0.11, 0.36, stone)
  m.material = material
  for (const sign of [-1, 1]) {
    at(m, 0, (sign * d) / 2, 0, sign === 1 ? 0 : Math.PI, () => wall(m, w, front, color))
    at(m, (sign * w) / 2, 0, 0, (-sign * Math.PI) / 2, () => wall(m, d, side, color))
    for (const t of [-1, 1]) {
      m.box((sign * w - post) / 2, (t * d - post) / 2, 0.36, post, post, top - 0.36, color - 0x231e17)
    }
  }
  m.material = roofing
  roof(m, w, d, h, rise, kind, color, metal)
  m.material = material
}
function gable(
  m: Mesh,
  w: number,
  d: number,
  h: number,
  rise: number,
  color: number,
  metal: number,
  hip: boolean,
) {
  const a = w / 2,
    b = d / 2,
    over = 0.49,
    r = a + over,
    end = b + over
  const hipRun = hip ? Math.min(a, b * 0.75) : 0
  const ridge = b - hipRun,
    top = h + rise,
    low = h - (over * rise) / a
  // The underside meets the walls. The outer sheet sits just inside
  // the 2 cm lip of the fascia, clear of the wall and gable edges.
  const sheet = 0.016
  const panes = localWindows(m)
  for (const side of [-1, 1]) {
    if (!hip) {
      // The stock barn's loft window continues above the eaves. Keep
      // the triangle above it and cut the flat section below the head.
      const high = panes.filter(p => Math.abs(p.y - side * b) < .001 &&
        side * Math.cos(p.turn) > .99 && p.z < top && p.z + p.h > h)
      const head = Math.max(h, ...high.map(p => p.z + p.h))
      const half = head > h ? a * (top - head) / rise : a
      const point = (x: number, z: number): Point => [x, b * side, z]
      if (head > h) {
        wallFace(m, high, 0, side * b, side > 0 ? 0 : Math.PI, h, 2 * half, head - h, color)
        for (const s of [-1, 1])
          for (const p of [point(s * a, h), point(s * half, h), point(s * half, head)]) m.vertex(p, color)
      }
      for (const p of [point(-half, head), point(half, head), point(0, top)]) m.vertex(p, color)
      // Verge boards carry the roof well past the end wall.
      for (const t of [-1, 1]) {
        beam(m, [0, side * end, top], [t * r, side * end, low], 0.105, cream)
        beam(
          m,
          [0, side * (b + 0.06), top - 0.24],
          [t * (a - 0.26), side * (b + 0.06), h - 0.098],
          0.085,
          color - 0x221c17,
        )
      }
      if (top - head > 1.25) {
        m.box(-0.36, side * (b + 0.045) - 0.035, head + 0.23, 0.72, 0.07, 0.52, steel)
        for (let i = 0; i < 4; i++)
          m.box(-0.34, side * (b + 0.093) - 0.024, head + 0.28 + 0.116 * i, 0.68, 0.048, 0.048, palette.zinc)
      }
    } else {
      const peak: Point = [0, ridge * side, top]
      for (const dz of [0, sheet]) {
        m.vertex([-r, end * side, low + dz], metal)
        m.vertex([r, end * side, low + dz], metal)
        m.vertex([0, ridge * side, top + dz], metal)
      }
      m.box(-r, end * side - 0.065, low - 0.14, 2 * r, 0.13, 0.16, cream)
      for (const t of [-1, 1]) beam(m, peak, [t * r, end * side, low], 0.08, metal + 0x10100c)
    }
    const run = hip ? ridge : end
    for (const dz of [0, sheet])
      m.quad([0, -run, top + dz], [0, run, top + dz], [side * r, end, low + dz], [side * r, -end, low + dz], metal)
    // The gutter sits outside the fascia, with a separate end cap.
    const fascia = 0.14, gutter = 0.065
    m.box(side * r - fascia / 2, -end, low - 0.15, fascia, 2 * end, 0.17, cream)
    const edge = side * (r + fascia / 2)
    m.box(side < 0 ? edge - gutter : edge, -end, low - 0.095, gutter, 2 * end, 0.1, steel)
    const x = side * (a + 0.135),
      y = -b + 0.2
    m.box(x - 0.05, y - 0.05, 0, 0.1, 0.1, low - 0.37, steel)
    beam(m, [x, y, low - 0.37], [side * r, y, low - 0.06], 0.066, steel)
  }
  m.box(-0.105, hip ? -ridge : -end, top - 0.08, 0.21, 2 * (hip ? ridge : end), 0.15, metal + 0x171718)
}
export function roof(
  m: Mesh,
  w: number,
  d: number,
  h: number,
  rise: number,
  kind: Building['roof'],
  color: number,
  metal: number,
) {
  if (kind === 'flat') {
    m.box(-w / 2 - 0.1, -d / 2 - 0.1, h - 0.19, w + 0.2, d + 0.2, 0.19, metal)
    m.sheet(-w / 2, -d / 2, h + 0.003, w, d, metal)
    for (const s of [-1, 1]) {
      m.box(-w / 2 - 0.11, (s * d) / 2 - 0.115, h - 0.12, w + 0.22, 0.23, 0.44, stone)
      m.box((s * w) / 2 - 0.115, -d / 2, h - 0.12, 0.23, d, 0.44, stone)
      m.box(-w / 2 - 0.15, (s * d) / 2 - 0.15, h + 0.32, w + 0.3, 0.3, 0.07, cream)
      m.box((s * w) / 2 - 0.15, -d / 2, h + 0.32, 0.3, d, 0.07, cream)
    }
  } else if (kind === 'gable') gable(m, w, d, h, rise, color, metal, false)
  else at(m, 0, 0, 0, Math.PI / 2, () => gable(m, d, w, h, rise, color, metal, kind === 'hip'))
}
// Record the position after any wing or facade transforms so both views
// use the same window locations, including the offsets on projecting bays.
export class Exterior extends Mesh {
  windows: Pane[] = []
}

// Project the survey back onto the current wall, including rotated
// battens, projecting shop bays and the kitchen wing.
export function localWindows(m: Mesh) {
  if (!(m instanceof Exterior)) return []
  const [x, y, z] = m.transform([0, 0, 0])
  const [u, v] = m.transform([1, 0, 0])
  const c = Math.round(u - x), s = Math.round(v - y)
  if (!x && !y && !z && c === 1 && !s) return m.windows
  const turn = Math.atan2(s, c)
  return m.windows.map(p => ({
    ...p, x: (p.x - x) * c + (p.y - y) * s, y: (p.y - y) * c - (p.x - x) * s,
    z: p.z - z, turn: p.turn - turn,
  }))
}
export function windowUnit(m: Mesh, x: number, z: number, w = 1.36, h = 1.35, trim = cream) {
  if (m instanceof Exterior) {
    const [u, v, height] = m.transform([x, 0, z])
    const [right, down] = m.transform([x + 1, 0, z])
    m.windows.push({ x: u, y: v, z: height, w, h, turn: Math.atan2(down - v, right - u) })
  }
  at(m, x, 0, 0, 0, () => insetWindow(m, { z, w, h }, { trim, glass, glint }))
}
export function entry(m: Mesh, x: number, paint: number, double = false) {
  const n = double ? 2 : 1,
    w = door.width * n,
    h = door.height
  // Run the casing back to the wall. An open doorway exposes its back
  // at the edge of the neighbouring shutters and window bands.
  m.box(x - w / 2 - 0.107, 0, 0, w + 0.214, 0.141, h + 0.158, cream)
  row(w, n, (u) => {
    const a = x + u - door.width / 2
    const from = m.data.length
    glazedLeaf(m, a, .143, 0, door.width, .042, h, paint, .12, .99, .95, glass)
    // Seat the crossbar in the stiles beyond the edges of the glass.
    m.box(a + 0.1, 0.097, 1.66, door.width - 0.2, 0.134, 0.04, cream)
    m.box(a + 0.109, 0.122, 0.19, door.width - 0.218, 0.084, 0.58, paint - 0x10100b)
    m.box(a + (u <= 0 ? 0.79 : 0.1), 0.098, 0.89, 0.07, 0.186, 0.16, 0xf1bc63)
    m.hinge(from, [a + (u > 0 ? door.width : 0), .164, 0], u > 0 ? -1 : 1)
  })
  m.box(x - w / 2 - 0.185, 0.03, 0, w + 0.37, 0.36, 0.075, stone)
}
export function canopy(
  m: Mesh,
  w: number,
  d: number,
  h: number,
  metal: number,
  { posts, striped, entrance = 'front' }: { posts?: boolean; striped?: boolean; entrance?: OverhangSide | null },
) {
  const start = m.data.length
  const { drop, fascia, beam: radius, inset, base } = canopyTrim
  const low = h - drop
  const n = striped ? 2 * Math.floor(w / 1.42) + 1 : 1
  row(w, n, (x, i) => {
    const color = i % 2 ? cream : metal,
      a = x - w / (2 * n),
      b = x + w / (2 * n)
    m.quad([a, 0, h], [b, 0, h], [b, d, low], [a, d, low], color)
    m.box(a, d - fascia, low - 0.155, w / n, 2 * fascia, 0.17, color)
  })
  for (const side of [-1, 1]) beam(m, [(side * w) / 2, 0, h], [(side * w) / 2, d, low], radius, steel)
  const rowY = d - inset
  if (posts) m.box(-w / 2, rowY - 0.08, low - 0.19, w, 0.16, 0.13, cream)
  if (entrance) m.overhang(start, entrance)
  if (!posts) return
  for (const [i, x] of canopyPosts(w).entries()) {
    const post = m.data.length
    m.box(x - 0.08, rowY - 0.08, 0, 0.16, 0.16, low - 0.07, cream)
    m.box(x - base, rowY - base, 0, 2 * base, 2 * base, 0.47, stone)
    for (const s of [-1, 1])
      if (Math.abs(x + s * 0.58) < w / 2)
        beam(m, [x, rowY, low - 0.72], [x + s * 0.58, rowY, low - 0.1], 0.077, cream)
    m.overhang(post, `post-${i}`)
  }
}
export function chimney(m: Mesh, x: number, y: number, h: number, broad = false) {
  const r = broad ? 0.58 : 0.32
  m.box(x - r, y - r, 0, 2 * r, 2 * r, h, palette.brick)
  m.box(x - r - 0.09, y - r - 0.09, h - 0.21, r * 2 + 0.18, r * 2 + 0.18, 0.22, stone)
  for (const s of [-1, 1]) m.cone(x + s * r * 0.5, y, h + 0.01, 0.119, 0.14, 0.35, steel, 8)
}
