import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

// Walkable glass shares the roof plane. Tile the metal, trim and panes
// edge to edge instead of layering a second roof over the running line.
export type RoofGlazing = {
  left: number
  top: number
  width: number
  depth: number
  spacing: number
  columns: number
  rows: number
  glass: number
  trim: number
  rail: number
}
export function flatRoof(
  m: Mesh,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  color: number,
  light?: RoofGlazing,
) {
  if (!light) return m.sheet(x, y, h, w, d, color)
  const { left, top, width, depth, columns, rows, spacing, glass, trim, rail } = light
  const bottom = top + depth
  m.sheet(x, y, h, w, top - y, color)
  m.sheet(x, bottom, h, w, y + d - bottom, color)
  const pitch = (depth + rail) / rows
  let cursor = x
  for (let column = 0; column < columns; column++) {
    const a = left + column * spacing
    m.sheet(cursor, top, h, a - cursor, depth, color)
    for (let j = 0; j < rows; j++) {
      const edge = top + j * pitch
      m.sheet(a, edge, h, width, pitch - rail, glass)
      if (j < rows - 1) m.sheet(a, edge + pitch - rail, h, width, rail, trim)
    }
    cursor = a + width
  }
  m.sheet(cursor, top, h, x + w - cursor, depth, color)
}

type Stripe = [left: number, right: number, color: number, endLeft?: number, endRight?: number]
export type AwningMark = {
  half: number
  ground: number
  rows: [end: number, ...stripes: Stripe[]][]
}

// Fascia and underside meet the upper surface along a single rim. The
// stripes wrap over the edge and share a seam with the next panel.
export function awning(
  m: Mesh,
  x: number,
  width: number,
  back: number,
  front: number,
  high: number,
  low: number,
  drop: number,
  colors: number[],
  mark?: AwningMark,
) {
  const start = m.data.length
  const point = (u: number, v: number): Point => [x + u, back + (front - back) * v, high + (low - high) * v]
  // With a centre mark the stripe sequence mirrors on either side.
  const n = colors.length
  const count = mark ? n * 2 + 1 : n
  const wing = (width / 2 - (mark?.half ?? 0)) / n
  const panel = (i: number): Point[] => {
    const u = !mark
      ? x + width * (i / n - 0.5)
      : i <= n
        ? x - width / 2 + i * wing
        : x + width / 2 - (count - i) * wing
    return [
      [u, back, high],
      [u, front, low],
      [u, front, low - drop],
      [u, back, high - 0.105],
    ]
  }
  const a = panel(0),
    b = panel(count)
  for (let i = 0; i < count; i++) {
    const l = panel(i),
      r = panel(i + 1)
    const center = mark && i === n
    const color = center ? mark.ground : colors[i < n ? i : count - 1 - i]
    if (!center) m.quad(l[0], r[0], r[1], l[1], color)
    m.quad(l[1], r[1], r[2], l[2], color)
  }
  // Printed marks are part of the fabric. Each band tiles the
  // reserved strip exactly once, including its unpainted margins.
  if (mark) {
    let v = 0
    for (const [end, ...ink] of mark.rows) {
      let a = -mark.half,
        b = a
      const band = (l: number, r: number, c: number) => {
        m.quad(point(a, v), point(l, v), point(r, end), point(b, end), c)
        a = l
        b = r
      }
      for (const [lo, hi, color, lo2 = lo, hi2 = hi] of ink) {
        if (lo > a || lo2 > b) band(lo, lo2, mark.ground)
        band(hi, hi2, color)
      }
      band(mark.half, mark.half, mark.ground)
      v = end
    }
  }
  m.quad(a[2], b[2], b[3], a[3], colors[0])
  m.quad(a[3], b[3], b[0], a[0], colors[0])
  m.quad(a[0], a[1], a[2], a[3], colors[0])
  m.quad(b[0], b[1], b[2], b[3], mark ? colors[0] : colors[n - 1])
  m.overhang(start)
}

export const roofDrop = 1.12
const below = ([x, y, z]: Point): Point => [x, y, z - 0.142]
function fascia(m: Mesh, a: Point, b: Point, color: number) {
  m.quad(a, b, below(b), below(a), color)
}

export function pitchedRoof(
  m: Mesh,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  hip: number,
  paint: number,
  use: string,
) {
  const width = w / 2 + 0.32,
    depth = d / 2 + 0.36
  const daylight = ['kiln', 'packing', 'dairy', 'powerhouse', 'hangar', 'shearing', 'stable'].includes(use)
  for (const side of [-1, 1]) {
    const point = (u: number, v: number): Point => [x + u, y + depth * side * v, h - roofDrop * Math.abs(v)]
    const a = point(-width + hip, 0),
      b = point(width - hip, 0),
      c = point(width, 1),
      e = point(-width, 1)
    m.quad(below(a), below(b), below(c), below(e), paint)
    fascia(m, c, e, paint)
    if (hip) {
      const near = point(side * width, 1),
        far = point(side * width, -1),
        ridge = point(side * (width - hip), 0)
      for (const p of [near, far, ridge]) m.vertex(p, paint)
      for (const p of [near, far, ridge]) m.vertex(below(p), paint)
      fascia(m, near, far, paint)
    } else {
      fascia(m, a, e, paint)
      fascia(m, b, c, paint)
    }
    // Cut the skylights and rescue marking directly into the pitch.
    // Neither needs a raised sheet above a walkable roof.
    const seam = 0.092 / depth,
      end = width - hip * (1 - seam)
    const left = point(-end, seam),
      right = point(end, seam)
    m.quad(a, b, right, left, paint + 0x201a12)
    const patch = (l: number, r: number, top: number, bottom: number, color = paint) => {
      top = Math.max(seam, top)
      m.quad(point(l, top), point(r, top), point(r, bottom), point(l, bottom), color)
    }
    if (use === 'surgery' && side < 0) {
      const paper = 0xf9edc7,
        green = 0x318376
      patch(-width, -2, 0, 1)
      patch(2, width, 0, 1)
      patch(-2, 2, 0, 0.14)
      patch(-2, 2, 0.88, 1)
      patch(-2, 2, 0.14, 0.23, paper)
      patch(-2, 2, 0.79, 0.88, paper)
      for (const [top, bottom, half] of [
        [0.23, 0.426, 0.42],
        [0.426, 0.592, 1.49],
        [0.592, 0.79, 0.42],
      ]) {
        patch(-2, -half, top, bottom, paper)
        patch(-half, half, top, bottom, green)
        patch(half, 2, top, bottom, paper)
      }
    } else if (daylight) {
      const bays = Math.max(2, Math.floor(w / 3.3))
      let edge = -width
      for (let i = 0; i < bays; i++) {
        const start = w * ((i + 0.5) / bays - 0.5) - 0.69
        patch(edge, start, 0, 1)
        edge = start + 1.38
        patch(start, edge, 0, 0.21)
        patch(start, edge, 0.21, 0.72, 0x82a5a5)
        patch(start, edge, 0.72, 0.77, 0xaac2b8)
        patch(start, edge, 0.77, 1)
      }
      patch(edge, width, 0, 1)
    } else m.quad(left, right, c, e, paint)
  }
}
