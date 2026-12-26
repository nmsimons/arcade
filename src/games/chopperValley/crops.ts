import type { Point } from './flight.ts'
import type { Cell, Mesh } from './geometry.ts'
import type { vegetables } from './valley.ts'

type Plant = (typeof vegetables)[number]

// Cupped outer leaves around a pale, tightly folded heart.
function cabbage(m: Mesh, x: number, y: number, r: number, angle: number) {
  const foot: Point = [x, y, -0.016]
  const bud: Point = [x, y, 0.445 * r]
  const ring = (i: number): Point => {
    const a = angle + i * 2 * Math.PI / 5
    return [x + 0.25 * r * Math.cos(a), y + 0.25 * r * Math.sin(a), (0.324 + 0.032 * Math.cos(a * 2)) * r]
  }
  m.material = 4
  const heart = r > 1 ? 0xb8ce7a : 0xa3c36c
  for (let i = 0; i < 5; i++) {
    const a = angle + (i + 0.5) * 2 * Math.PI / 5
    const u = ring(i), v = ring((i + 1) % 5)
    for (const p of [bud, u, v]) m.vertex(p, heart)
    for (const p of [foot, v, u]) m.vertex(p, 0x81a454)
    const size = (0.43 + 0.05 * Math.cos(2 * a)) * r
    const leaf = (dir: number, height: number): Point =>
      [x + size * Math.cos(dir), y + size * Math.sin(dir), height * r]
    const edge = 0.255 + 0.079 * Math.sin(a * 3)
    m.quad(
      foot, leaf(a - 0.67, edge - 0.095), leaf(a, edge), leaf(a + 0.67, edge - 0.04),
      i % 2 ? 0x49825a : 0x619249,
    )
  }
}

// Each vine reaches out from a low crown. Tip and fold heights change
// independently, so the leaves overlap and cast separate shadows.
function vine(m: Mesh, plant: Plant, angle: number) {
  const { x, y, size, crop } = plant
  const r = size * (crop === 'pumpkin' ? 1.06 : 1.22)
  const foot: Point = [x, y, -0.014]
  const green = crop === 'pumpkin' ? 0x59803e : 0x508357
  const leaf = (p: Point, color: number) => {
    // Match the grass response to rotor wash, keeping the roots pinned.
    m.material = 10 + Math.max(0, p[2]) / 4
    m.vertex(p, color)
  }
  for (let i = 0; i < 5; i++) {
    const a = angle + 0.97 + 1.09 * i + 0.19 * Math.sin(y + i * 5.23)
    const c = Math.cos(a), s = Math.sin(a)
    const reach = r * (0.96 + 0.25 * Math.cos(5 * a + y))
    const height = size * (0.33 + 0.13 * Math.sin(2 * a + x))
    const point = (u: number, v: number, h: number): Point =>
      [x + u * c * reach - v * s * r, y + u * s * reach + v * c * r, height * h]
    const tip = point(1, 0.1 * Math.cos(3 * a), 0.44), fold = point(0.57, 0, 1.12)
    const paint = i % 2 ? green : green + 0x1c1904
    for (const side of [-1, 1]) {
      const edge = point(0.58 + side * 0.09, 0.39 * side, 0.82 + side * 0.09)
      for (const p of [foot, edge, fold]) leaf(p, paint - 0x101408)
      for (const p of [fold, edge, tip]) leaf(p, paint)
    }
  }
}

function squash(cell: Cell, m: Mesh, plant: Plant, angle: number) {
  const pumpkin = plant.crop === 'pumpkin'
  const c = Math.cos(angle), s = Math.sin(angle)
  const x = plant.x + 0.55 * c, y = plant.y + 0.55 * s
  const r = (0.29 + 0.054 * Math.sin(angle * 2)) * plant.size
  const h = (pumpkin ? 1.32 : 1.18) * r
  const color = pumpkin ? (c > 0.75 ? 0xf49628 : 0xe8721c) : (c > 0 ? 0xd2b95d : 0xb4ae57)
  const top: Point = [x, y, h * 0.88]
  const point = (i: number, radius: number, z: number, sides = 7): Point => {
    const a = angle + i * 2 * Math.PI / sides
    return [x + Math.cos(a) * radius * r, y + Math.sin(a) * radius * r, z * h]
  }
  m.material = 0
  for (let i = 0; i < 7; i++) {
    const j = (i + 1) % 7
    const left = point(i, 1, 0.46), right = point(j, 1, 0.46)
    const a = point(i, 0.68, 0.95), b = point(j, 0.68, 0.95)
    m.quad(point(i, 0.55, 0), point(j, 0.55, 0), right, left, color - 0x1a1407)
    m.quad(left, right, b, a, color)
    for (const p of [top, a, b]) m.vertex(p, color + 0x081409)
  }
  // Just the short tapered stalk can disappear at flight distance.
  const detail = cell(x, y, 1)
  detail.material = 0
  const tip: Point = [x - 0.066 * c, y - 0.066 * s, h + 0.113]
  for (let i = 0; i < 4; i++)
    for (const p of [point(i, 0.21, 0.87, 4), point(i + 1, 0.21, 0.87, 4), tip]) detail.vertex(p, 0x65612c)
}

export function vegetable(cell: Cell, plant: Plant) {
  const { x, y, size, crop } = plant
  const m = cell(x, y)
  const angle = x * 5.73 + y * 2.31
  const start = m.data.length
  if (crop === 'cabbage') cabbage(m, x, y, size, angle)
  else {
    vine(m, plant, angle)
    if (Math.sin(x * 8.4 - y * 0.52) > (crop === 'pumpkin' ? -0.55 : 0.26)) squash(cell, m, plant, angle)
  }
  // At a few pixels across, retain a rooted canopy and the colour of each row.
  m.cropDetail(start, far => {
    far.material = 4
    const r = size * (crop === 'cabbage' ? .45 : .89)
    const tint = crop === 'cabbage' ? 0x87ae67 : crop === 'pumpkin' ? 0x66873e : 0x578638
    const tip: Point = [x, y, .42 * size]
    const edges: Point[] = [[x + r, y, 0], [x, y + r, 0], [x - r, y, 0], [x, y - r, 0]]
    for (let i = 0; i < 4; i++) {
      far.vertex(edges[i], tint)
      far.vertex(edges[(i + 1) % 4], tint)
      far.vertex(tip, tint)
    }
  })
}

// Gentle rounded corners where the baler turns. Keep all the stubble on
// one surface so distant straw cannot fight the ground for depth.
export function hayfield(cell: Cell, x: number, y: number, w: number, d: number, random: () => number) {
  const m = cell(x + w / 2, y + d / 2)
  m.material = 3.5 // Cut grass, with stubble aligned along the baler's path.
  const edge = (i: number, right: boolean): Point => {
    const inset = 0.16 + random() * 0.55 + Math.max(0, 3 - Math.min(i, d - i)) ** 2 * 0.33
    return [x + (right ? w - inset : inset), y + i, 0.009]
  }
  let left = edge(0, false), right = edge(0, true)
  for (let i = 1; i <= d; i++) {
    const a = edge(i, false), b = edge(i, true)
    m.quad(left, right, b, a, 0xbfa456)
    left = a
    right = b
  }
}

// One continuous roll with two inset ties. The end faces show the cut
// straw instead of exposing the caps of multiple overlapping cylinders.
export function hayRoll(m: Mesh, x: number, y: number) {
  const start = m.data.length
  m.material = 0
  const point = (i: number, at: number, r: number): Point => {
    const a = ((i + 0.5) * Math.PI) / 4
    return [x + r * Math.sin(a), y + at, 0.765 + 1.03 * r * Math.cos(a)]
  }
  for (let i = 0; i < 8; i++) {
    const strip = (a: number, b: number, r: number, s: number, paint: number) =>
      m.quad(point(i, a, r), point(i + 1, a, r), point(i + 1, b, s), point(i, b, s), paint)
    strip(-0.31, 0.31, 0.8, 0.8, 0xd29b46)
    for (const sign of [-1, 1]) {
      strip(sign * 0.31, sign * 0.38, 0.8, 0.79, 0x926632)
      strip(sign * 0.38, sign * 0.62, 0.79, 0.8, 0xd29b46)
      strip(sign * 0.62, sign * 0.7, 0.8, 0.68, 0xe8b764)
      strip(sign * 0.7, sign * 0.7, 0.68, 0.32, 0xe5b665)
      for (const v of [
        point(i, sign * 0.7, 0.32),
        point(i + 1, sign * 0.7, 0.32),
        [x, y + sign * 0.7, 0.765] as Point,
      ])
        m.vertex(v, 0xd2a157)
    }
  }
  // Keep the octagonal silhouette and both cut faces. Lose the ties and bevels.
  m.cropDetail(start, far => {
    far.material = 0
    for (let i = 0; i < 8; i++) {
      far.quad(point(i, -.7, .8), point(i + 1, -.7, .8), point(i + 1, .7, .8), point(i, .7, .8), 0xd29b46)
      for (const end of [-.7, .7]) {
        far.vertex(point(i, end, .8), 0xe5b665)
        far.vertex(point(i + 1, end, .8), 0xe5b665)
        far.vertex([x, y + end, .765], 0xd2a157)
      }
    }
  })
}
