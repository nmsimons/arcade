import { segments, fixtures, rails, type Segment } from './roads.ts'
import { buildings } from '../buildings/inventory.ts'
import { randomStream } from '../valley.ts'
import { fuelTank } from '../hose.ts'
import {
  boundary,
  crossings,
  fields,
  lots,
  pads,
  parking,
  parked,
  pastures,
  river,
  waterWidth,
  widths,
} from './plan.ts'
import type { Tree, Survey, SolidVisitor } from '../region.ts'

export const tileSize = 144
export const spacing = 8
const key = (i: number, j: number) => i * 2048 + j
const cell = (x: number, y: number) => key(Math.floor(x / tileSize), Math.floor(y / tileSize))
const clamp = (t: number) => Math.min(1, Math.max(0, t))
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export { segments }
const nearby = new Map<number, Segment[]>()
for (const span of segments) {
  const { a, b } = span
  for (
    let i = Math.floor((Math.min(a[0], b[0]) - 160) / tileSize);
    i <= Math.floor((Math.max(a[0], b[0]) + 160) / tileSize);
    i++
  )
    for (
      let j = Math.floor((Math.min(a[1], b[1]) - 160) / tileSize);
      j <= Math.floor((Math.max(a[1], b[1]) + 160) / tileSize);
      j++
    ) {
      const k = key(i, j)
      if (!nearby.has(k)) nearby.set(k, [])
      nearby.get(k)!.push(span)
    }
}
export function nearestRoad(x: number, y: number) {
  let d = Infinity,
    z = 0,
    width = 0
  for (const { a, b, dx, dy, length, kind } of nearby.get(cell(x, y)) ?? []) {
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (length * length))
    const r = (x - a[0] - t * dx) ** 2 + (y - a[1] - t * dy) ** 2
    if (r < d) {
      d = r
      z = a[2] + (b[2] - a[2]) * t
      width = widths[kind]
    }
  }
  return { d: Math.sqrt(d), z, width }
}
// A warped set of eroded ridgelines. Interpolate a deterministic lattice
// rather than repeating the same wave along the entire valley wall.
function noise(x: number, y: number, scale: number) {
  const i = Math.floor(x / scale),
    j = Math.floor(y / scale)
  const a = smooth(x / scale - i),
    b = smooth(y / scale - j)
  function sample(i: number, j: number) {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
  }
  return (
    (sample(i, j) * (1 - a) + sample(i + 1, j) * a) * (1 - b) +
    (sample(i, j + 1) * (1 - a) + sample(i + 1, j + 1) * a) * b
  )
}
// Terraces for the two alpine shelters and the inhabited passes. Cut into
// the natural slope before grading the approach road across the shoulder.
const benches = [
  [-5580, -990, 176, 88, 156],
  [4590, 2980, 158, 96, 128],
  [3160, -2210, 150, 94, 62],
  [5710, -4070, 104, 94, 205],
  [-4150, 3960, 88, 76, 194],
  [350, 3950, 135, 105, 0],
  [1400, 5990, 120, 88, 0],
]
export function elevation(x: number, y: number) {
  const u = river(y)
  const edge = Math.abs(x - u) - waterWidth(y)
  if (edge < 9) return Math.min(0, Math.max(-2.2, (edge - 7) / 6))
  // The gorge narrows upstream. Two forested spurs divide the catchments
  // on each side. The road to the gap follows a low saddle across the range.
  const throat = smooth((y - 1800) / 1800)
  const apron = (1 - throat) * 1820 + throat * 440
  const centre = u * (0.24 + 0.76 * throat)
  const warp = 240 * noise(x, y, 650) + 65 * noise(x, y, 207)
  const ripple = noise(x + warp, y, 545)
  const rise = Math.max(0, Math.abs(x - centre) - apron + 330 * ripple)
  const ridge = 1 - Math.abs(noise(x, y + warp, 1070))
  const facet = 1 - Math.abs(noise(x + warp, y, 325))
  const grade = 0.029 + 0.043 * ridge + 0.015 * facet
  const texture = 44 * ripple + 11 * noise(x, y, 127) + 3 * noise(x, y, 41)
  let h = Math.max(0, rise * grade + smooth(rise / 550) * texture)
  const gap = Math.abs(y + 1100 + 240 * Math.sin(x * 0.002))
  if (x < 0) h *= 1 - 0.43 * smooth(1 - gap / 1400)
  if (y > 2600)
    h += smooth((y - 2600) / 1600) * smooth((edge - 125) / 240) * (55 + 36 * ridge + texture * 0.34)
  h *= smooth((edge - 35) / 230)
  for (const [cx, cy, w, d, z] of benches) {
    const a = smooth(
      1 - Math.hypot(Math.max(0, Math.abs(x - cx) - w), Math.max(0, Math.abs(y - cy) - d)) / 210,
    )
    if (a) h += (z - h) * a
  }
  const road = nearestRoad(x, y)
  const apronWidth = road.width / 2 + 11
  const gradeWeight = smooth(1 - (road.d - apronWidth) / 142)
  return h + (road.z - h) * gradeWeight
}
// Physics samples exactly the same two triangles as the visible hillside.
const grids = new Map<number, Float32Array>()
const n = tileSize / spacing
export function lattice(i: number, j: number) {
  const k = key(i, j)
  let a = grids.get(k)
  if (!a) {
    a = new Float32Array((n + 1) ** 2)
    for (let v = 0; v <= n; v++)
      for (let u = 0; u <= n; u++)
        a[v * (n + 1) + u] = elevation(i * tileSize + u * spacing, j * tileSize + v * spacing)
    // A high turn can touch over a thousand tiles between terrain and
    // forest sampling. Keep about 3 MiB of shared elevation samples.
    if (grids.size >= 2048) grids.delete(grids.keys().next().value!)
    grids.set(k, a)
  }
  return a
}
export function terrainHeight(x: number, y: number) {
  const i = Math.floor(x / tileSize),
    j = Math.floor(y / tileSize),
    g = lattice(i, j)
  const a = (x - i * tileSize) / spacing,
    b = (y - j * tileSize) / spacing,
    u = Math.min(n - 1, Math.floor(a)),
    v = Math.min(n - 1, Math.floor(b)),
    r = a - u,
    t = b - v
  const index = v * (n + 1) + u,
    z = g[index],
    far = g[index + n + 2]
  return r >= t
    ? z * (1 - r) + g[index + 1] * (r - t) + far * t
    : z * (1 - t) + g[index + n + 1] * (t - r) + far * r
}
type Box = { x: number; y: number; w: number; d: number; top: number }
const extras: Box[] = pastures.map((p) => ({ x: p.trough, y: p.water, w: 2.4, d: 0.58, top: 0.74 }))
for (const lot of lots) {
  const { x, y, z, id, turn } = lot,
    b = buildings[id],
    s = turn ? -1 : 1
  if (['hangar', 'packing', 'shearing', 'farmhouse'].includes(id))
    extras.push({
      x: x + s * (b.width / 2 + 2.35),
      y: y + s * (id === 'farmhouse' ? -0.85 : 2),
      w: 2.85,
      d: 4,
      top: z + 4.5,
    })
  if (id === 'sawmill' || id === 'dairy')
    extras.push({
      x: x + s * (b.width / 2 + 2.2),
      y: y - 3 * s,
      w: 2.15,
      d: 2.15,
      top: z + (id === 'sawmill' ? 10.29 : 4.76),
    })
  if (id === 'hospital')
    extras.push(
      { x: x - 11, y: y - 9.5, w: 3, d: 2.2, top: z + 19.32 },
      { x: x + 11, y: y - 10, w: 2, d: 2, top: z + 17.5 },
    )
  if (id === 'chapel') extras.push({ x, y: y + s * (b.depth / 2 - 1.93), w: 1.6, d: 1.6, top: z + 16.3 })
  if (id === 'station')
    extras.push({ x: x + (s * b.width) / 2, y: y - s * (b.depth / 2 - 2), w: 1.85, d: 2.1, top: z + 14.55 })
  if (['chapel', 'hall', 'school'].includes(id))
    extras.push({
      x,
      y: y + (s * b.depth) / 2,
      w: id === 'school' ? 3 : 2,
      d: 1.9,
      top: z + (id === 'school' ? 6.35 : 5.42),
    })
}
for (const [x, y, z] of parking)
  extras.push({ x, y, w: y === 1127 ? 2.96 : 2.2, d: 1, top: z + (y === 1127 ? 2.61 : 1.84) })
extras.push({ x: 11, y: -6, w: 0.11, d: 0.11, top: 5.45 })
extras.push({ ...fuelTank, top: fuelTank.h })
for (const bridge of crossings)
  for (const s of [-1, 1])
    extras.push({ x: bridge.x, y: bridge.y + s * (bridge.foot ? 1.28 : 4.35), w: 41, d: 0.14, top: 1.08 })
// The near rail has an eight-metre gate. Group the contact volumes by
// terrain tile so a rotor sweep does not visit fences across the valley.
for (const [x, y, w, d] of fields) {
  extras.push(
    { x: x + (w - 38) / 2, y, w: (w - 38) / 2, d: 0.07, top: 0.64 },
    { x: x + w - 15, y, w: 15, d: 0.07, top: 0.64 },
    { x: x + w / 2, y: y + d, w: w / 2, d: 0.07, top: 0.64 },
  )
  for (const u of [x, x + w]) extras.push({ x: u, y: y + d / 2, w: 0.07, d: d / 2, top: 0.64 })
}
for (const { x, y, turn } of lots)
  if (y === 1229 || y === 1300) {
    const s = turn ? -1 : 1
    extras.push({ x, y: y - 26 * s, w: 10.5, d: 0.18, top: 0.67 })
    for (const side of [-1, 1]) extras.push({ x: x + side * 10.5, y: y - 7 * s, w: 0.21, d: 19, top: 0.64 })
  }
for (const { x, y, height } of fixtures)
  extras.push({ x, y, w: 0.12, d: 0.12, top: terrainHeight(x, y) + height })
function indexBoxes(boxes: Box[]) {
  const index = new Map<number, Box[]>()
  for (const b of boxes) {
    for (let i = Math.floor((b.x - b.w - 3) / tileSize); i <= Math.floor((b.x + b.w + 3) / tileSize); i++)
      for (let j = Math.floor((b.y - b.d - 3) / tileSize); j <= Math.floor((b.y + b.d + 3) / tileSize); j++) {
        const k = key(i, j)
        if (!index.has(k)) index.set(k, [])
        index.get(k)!.push(b)
      }
  }
  return index
}
const blocks = indexBoxes(extras)
const walls = indexBoxes(lots.map(({ x, y, z, id }) => {
  const b = buildings[id]
  return { x, y, w: b.width / 2, d: b.depth / 2, top: z + b.eaves }
}))

export function obstruction(x: number, y: number, margin = 0) {
  let top = 0
  for (const b of blocks.get(cell(x, y)) ?? [])
    if (Math.abs(x - b.x) <= b.w + margin && Math.abs(y - b.y) <= b.d + margin) top = Math.max(top, b.top)
  for (const { a, b } of safety.get(cell(x, y)) ?? []) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))
    if ((x - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2 < (0.14 + margin) ** 2)
      top = Math.max(top, terrainHeight(x, y) + 0.84)
  }
  return top
}
export function ground(x: number, y: number) {
  for (const l of lots) {
    const u = Math.abs(x - l.x),
      v = Math.abs(y - l.y)
    if (u > 17 || v > 16) continue
    const b = buildings[l.id]
    if (u > b.width / 2 + 0.25 || v > b.depth / 2 + 0.25) continue
    const pitch =
      b.roof === 'long'
        ? (2 * v) / b.depth
        : b.roof === 'hip'
          ? Math.max(1 - (b.width / 2 - u) / Math.min(b.depth / 2, b.width * 0.375), (2 * v) / b.depth)
          : (2 * u) / b.width
    return l.z + b.eaves + (b.roof === 'flat' ? 0 : b.rise * Math.max(0, 1 - pitch))
  }
  for (const b of crossings)
    if (Math.abs(x - b.x) < b.length / 2 && Math.abs(y - b.y) < (b.foot ? 1.4 : 4.5)) return 0
  return Math.max(-1, terrainHeight(x, y))
}
export function fieldAt(x: number, y: number) {
  return fields.findIndex(([a, b, w, d]) => x >= a && x <= a + w && y >= b && y <= b + d)
}
// Thin guard rails use a distance test so corner cuts do not leave
// rectangular invisible walls across a curved shoulder.
const safety = new Map<number, typeof rails>()
for (const rail of rails) {
  const { a, b } = rail
  for (
    let i = Math.floor((Math.min(a[0], b[0]) - 2) / tileSize);
    i <= Math.floor((Math.max(a[0], b[0]) + 2) / tileSize);
    i++
  )
    for (
      let j = Math.floor((Math.min(a[1], b[1]) - 2) / tileSize);
      j <= Math.floor((Math.max(a[1], b[1]) + 2) / tileSize);
      j++
    ) {
      const k = key(i, j)
      if (!safety.has(k)) safety.set(k, [])
      safety.get(k)!.push(rail)
    }
}
// Reuse the local collision tiles. The rails follow the road and need
// their actual tangent, especially where a shoulder bends around a gate.
function nearbySolids(x: number, y: number, visit: SolidVisitor) {
  const k = cell(x, y)
  const boxes = blocks.get(k)
  if (boxes) for (const b of boxes) visit(b.x, b.y, b.w, b.d, b.top)
  const segments = safety.get(k)
  if (segments)
    for (const { a, b } of segments) {
      if (
        x < Math.min(a[0], b[0]) - 1 || x > Math.max(a[0], b[0]) + 1 ||
        y < Math.min(a[1], b[1]) - 1 || y > Math.max(a[1], b[1]) + 1
      ) continue
      const dx = b[0] - a[0],
        dy = b[1] - a[1]
      const length = Math.hypot(dx, dy)
      visit(a[0] + dx / 2, a[1] + dy / 2, length / 2, 0.14, terrainHeight(x, y) + 0.84, dx / length, dy / length)
    }
  const houses = walls.get(k)
  if (houses) for (const b of houses) visit(b.x, b.y, b.w, b.d, b.top)
}

// Clumps around the Gorge Bend approach frame the walk without
// overhanging the rotor clearance or either cabin door.
const planted: Tree[] = [
  [299, 3923, 9],
  [303, 3925, 6],
  [304, 3930, 10],
  [324, 3923, 7],
  [328, 3926, 12],
  [307, 3938, 8],
  [311, 3940, 5],
  [324, 3939, 6],
  [331, 3944, 10],
  [311, 3949, 9],
  [307, 3956, 11],
  [311, 3965, 7],
  [329, 3952, 6],
  [332, 3962, 10],
  [330, 3968, 6],
  [311, 3974, 9],
  [326, 3976, 6],
  [328, 3978, 11],
].map(([x, y, h], i) => ({ x, y, h, z: 0, kind: i % 3 ? 1 : 0 }))
for (const y of [1128, 1144, 1203, 1217, 1313, 1327])
  for (let x = -97; x < 281; x += 13) {
    if (
      fixtures.some((p) => Math.hypot(p.x - x, p.y - y) < 3) ||
      nearestRoad(x, y).d < 5.7 ||
      parking.some(([a, b]) => Math.hypot(a - x, b - y) < 4)
    )
      continue
    if (lots.some((l) => Math.abs(y - l.y) < 23 && Math.abs(l.x - x) < (buildings[l.id].bay ? 12 : 3)))
      continue
    if ((y === 1327 && Math.abs(x + 24) < 5) || (y === 1203 && x < 47) || (y === 1128 && x > 120)) continue
    planted.push({ x, y, z: 0, h: 5 + 2 * Math.sin(x * 0.17 + y), kind: 2 })
  }
for (let x = -95; x < 270; x += 11)
  for (const y of [1164, 1262, 1371]) {
    if (Math.abs(x - 90) < 14 || (x > 102 && y === 1164 && x < 245) || (x > -54 && x < 58 && y === 1371))
      continue
    planted.push({ x, y: y + 4 * Math.sin(x * 0.31), z: 0, h: 7 + 2 * Math.sin(x), kind: 2 })
  }
const plantings = new Map<number, Tree[]>()
for (const tree of planted) {
  const k = key(Math.floor(tree.x / 48), Math.floor(tree.y / 48))
  if (!plantings.has(k)) plantings.set(k, [])
  plantings.get(k)!.push(tree)
}
export function grove(i: number, j: number) {
  const trees = plantings.get(key(i, j))?.slice() ?? [],
    rand = randomStream(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 287)
  // Most patches are well away from any farm or building. Reject those
  // lists once per patch without changing any of the seeded draws.
  const cx = i * 48 + 24, cy = j * 48 + 24
  const hasFields = fields.some(([x, y, w, d]) => x <= cx + 24 && x + w >= cx - 24 && y <= cy + 24 && y + d >= cy - 24)
  const hasPads = pads.some(p => Math.abs(p.x - cx) <= 50 && Math.abs(p.y - cy) <= 50)
  const hasLots = lots.some(p => Math.abs(p.x - cx) <= 47 && Math.abs(p.y - cy) <= 50)
  for (let n = 0; n < 44; n++) {
    const x = (i + rand()) * 48,
      y = (j + rand()) * 48
    if ((x > -90 && x < 192 && y > -100 && y < 805) || (x > -148 && x < 320 && y > 1050 && y < 1450)) continue
    if (
      (hasFields && fieldAt(x, y) !== -1) ||
      (hasPads && pads.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 26 ** 2)) ||
      (hasLots && lots.some((p) => Math.abs(p.x - x) < 23 && Math.abs(p.y - y) < 26))
    )
      continue
    const bank = Math.abs(river(y) - x) - waterWidth(y)
    if (bank < 9) continue
    const cover =
      0.33 * Math.sin(x * 0.027 + y * 0.018) +
      0.32 * Math.sin(y * 0.06 - x * 0.024) +
      0.23 * Math.sin(x * 0.009 + y * 0.012)
    const bush = Math.abs(x) > 1640 || y > 2500 || (Math.abs(x) > 850 && Math.abs(y) < 1100)
    if (rand() > (bush ? 0.57 : bank < 42 ? 0.42 : -0.19) + cover) continue
    const road = nearestRoad(x, y)
    if (road.d < road.width / 2 + 3.5) continue
    const z = terrainHeight(x, y)
    if (z > 315 + cover * 90 || z < 0) continue
    trees.push({ x, y, z, h: 5 + rand() * (bush ? 13 : 7), kind: bush ? (rand() < 0.64 ? 1 : 0) : 2 })
  }
  if (!hasFields) return trees
  // Plant the fruit blocks in rows, keeping trunks out of the lanes.
  for (let x = Math.ceil((i * 48) / 9) * 9; x < (i + 1) * 48; x += 9)
    for (let y = Math.ceil((j * 48) / 8) * 8; y < (j + 1) * 48; y += 8) {
      const field = fieldAt(x, y)
      if (field >= 24 && field <= 35 && nearestRoad(x, y).d > 8)
        trees.push({ x, y, z: terrainHeight(x, y), h: 4.2 + rand(), kind: 2 })
    }
  return trees
}

// Contact queries only span a few neighbouring patches. Keep them hot
// independently of the camera, including when the aircraft is offscreen.
const contacts = new Map<number, Tree[]>()
export function nearbyTrees(x: number, y: number) {
  const trees: Tree[] = []
  for (let i = Math.floor((x - 11) / 48); i <= Math.floor((x + 11) / 48); i++)
    for (let j = Math.floor((y - 11) / 48); j <= Math.floor((y + 11) / 48); j++) {
      const k = key(i, j)
      let patch = contacts.get(k)
      if (!patch) {
        patch = grove(i, j)
        if (contacts.size >= 16) contacts.delete(contacts.keys().next().value!)
        contacts.set(k, patch)
      }
      trees.push(...patch)
    }
  return trees
}
export const survey: Survey = {
  name: 'Wattle Valley',
  parked,
  pastures,
  boundary,
  ceiling: 335,
  footing(x, y, z) {
    if (z > terrainHeight(x, y) + 0.32) return 'tread'
    const { d, width } = nearestRoad(x, y)
    if (d > width * 0.5 + 0.52) return 'grass'
    return width <= widths.track || d > width * 0.5 ? 'gravel' : 'tread'
  },
  riverDistance: (x, y) => Math.abs(x - river(y)) - waterWidth(y),
  pads,
  ground,
  terrainHeight,
  obstruction,
  nearbySolids,
  nearbyTrees,
}
