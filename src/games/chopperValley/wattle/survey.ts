import { segments, fixtures, rails, type Segment } from './roads.ts'
import { buildings } from '../buildings/inventory.ts'
import { exteriorFixtures, lodgeLobby } from '../buildings/fixtures.ts'
import { roofHeight, wingHeight } from '../buildings/roofHeight.ts'
import { randomStream } from '../valley.ts'
import { fuelTank, fuelDeck, fuelSolids } from '../hose.ts'
import { vehicleDeck, type Tray } from '../motorPool.ts'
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
  runway,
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
// Keep a level bench under the buildings, their clearings and the path
// out from the pad. Ease the edge into the wider spur before grading roads.
const benches = [
  [-2800, -484, 84, 68, 156],
  [2320, 1500, 111, 70, 128],
  [1600, -1120, 113, 74, 62],
  [2860, -2050, 85, 80, 205],
  [-2090, 1988, 69, 61, 194],
  [179, 1984, 57, 82, 0],
  [830, 2970, 60, 65, 0],
]
export function elevation(x: number, y: number) {
  const u = river(y)
  const edge = Math.abs(x - u) - waterWidth(y)
  if (edge < 9) return Math.min(0, Math.max(-2.2, (edge - 7) / 6))
  // The gorge narrows upstream. Two forested spurs divide the catchments
  // on each side. The road to the gap follows a low saddle across the range.
  // The orchard flats spread out to the north. An east spur narrows
  // the valley above the airstrip. Let the gorge wind independently of
  // the high country, so distant ridges don't copy every river bend.
  const throat = smooth((y - 930) / 870) * smooth((1840 - Math.abs(x)) / 1230)
  const east = x > 0 ? smooth((y + 1920) / 1330) * smooth((1090 - y) / 520) : 0
  const apron = 1080 - 836 * throat - 420 * east
  const centre = u * (0.14 + 0.86 * throat)
  const warp = 120 * noise(x, y, 325) + 32 * noise(x, y, 104)
  const ripple = noise(x + warp, y, 272)
  const rise = Math.max(0, Math.abs(x - centre) - apron + 150 * ripple)
  const ridge = 1 - Math.abs(noise(x, y + warp, 535))
  const facet = 1 - Math.abs(noise(x + warp, y, 163))
  const grade = 0.058 + 0.086 * ridge + 0.023 * facet
  const texture = 51 * ripple + 10 * noise(x, y, 77) + 2.6 * noise(x, y, 32)
  let h = Math.max(0, rise * grade + smooth(rise / 290) * texture)
  const gap = Math.abs(y + 550 + 120 * Math.sin(x * 0.004))
  if (x < 0) h *= 1 - 0.43 * smooth(1 - gap / 700)
  if (y > 1300)
    h += smooth((y - 1300) / 800) * smooth((edge - 80) / 160) * (42 + 40 * ridge + texture * 0.37)
  // The river leaves through a pass beyond the northern station.
  if (y < -3150) h += smooth((-y - 3150) / 860) * smooth((edge - 90) / 600) * (126 + 150 * ridge + texture)
  if (h > 340) h = 340 + 175 * (1 - 175 / (h - 165))
  h *= smooth((edge - 28) / 130)
  for (const [cx, cy, w, d, z] of benches) {
    if (Math.abs(x - cx) > w + 384 || Math.abs(y - cy) > d + 384) continue
    const rim = (Math.hypot((x - cx) / w, (y - cy) / d) - 1) * Math.min(w, d)
    const feather = 190 + 0.28 * warp
    h += (z - h) * smooth(1 - rim / feather)
  }
  const road = nearestRoad(x, y)
  const apronWidth = road.width / 2 + 11
  const gradeWeight = smooth(1 - (road.d - apronWidth) / 132)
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
type Box = {
  x: number; y: number; w: number; d: number; top: number
  deck?: true | ((x: number, y: number, margin: number) => number)
}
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
      deck: u => z + wingHeight(u, x + s * (b.width / 2 + (id === 'farmhouse' ? 2 : 2.5)), id === 'farmhouse'),
    })
  if (id === 'sawmill' || id === 'dairy')
    extras.push({
      x: x + s * (b.width / 2 + 2.2),
      y: y - 3 * s,
      w: 2.15,
      d: 2.15,
      top: z + (id === 'sawmill' ? 10.29 : 4.76),
      deck: (u, v) => {
        const r = Math.hypot(u - x - s * (b.width / 2 + 2.2), v - y + 3 * s)
        return id === 'sawmill' ? z + 9 + 1.29 * clamp((2.13 - r) / 1.73) : z + 4 + 0.76 * clamp((1.58 - r) / 1.27)
      },
    })
  if (id === 'hospital')
    extras.push(
      { x: x - 11, y: y - 9.5, w: 3, d: 2.2, top: z + 19.32 },
      { x: x + 11, y: y - 10, w: 2, d: 2, top: z + 17.5, deck: () => z + b.eaves + 1.07 },
    )
  if (id === 'chapel') extras.push({ x, y: y + s * (b.depth / 2 - 1.93), w: 1.6, d: 1.6, top: z + 16.3 })
  if (id === 'station')
    extras.push({ x: x + (s * b.width) / 2, y: y - s * (b.depth / 2 - 2), w: 1.85, d: 2.1, top: z + 14.55 })
  if (id === 'lodge' || id === 'chapel' || id === 'hall' || id === 'school') {
    const { width, depth, height, rise } = id === 'lodge'
      ? lodgeLobby
      : { width: id === 'school' ? 6 : 4, depth: 1.9, height: id === 'school' ? 4.25 : 3.32, rise: 2.1 }
    extras.push({
      x,
      y: y + (s * b.depth) / 2,
      w: width / 2,
      d: depth,
      top: z + height + rise,
      deck: u => z + height + rise * clamp(1 - 2 * Math.abs(u - x) / width),
    })
  }
}
// Troughs, annexes and rooftop equipment all have solid tops. Poles,
// fences and guard rails below only constrain movement.
for (const b of extras) b.deck ??= true
for (const lot of lots)
  for (const { x, y, w, d, h } of exteriorFixtures(lot)) extras.push({ x, y, w, d, top: h })
for (const { x, y, z, length, paint } of parked) {
  const tray: Tray | undefined = length ? undefined : x % 2 ? 'canvas' : 'tools'
  const car = { length, color: paint, tray }
  extras.push({
    x, y, w: length === 5.8 ? 2.96 : 2.2, d: 1, top: z + (length === 5.8 ? 2.61 : 1.84),
    deck: (u, v) => z + 0.032 + vehicleDeck(car, u - x, v - y),
  })
}
extras.push({ x: 11, y: -6, w: 0.11, d: 0.11, top: 5.45 })
extras.push({ ...fuelTank, top: fuelTank.h, deck: fuelDeck })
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
  if (y === 629 || y === 700) {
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

function surveyHeight(x: number, y: number, margin: number, mode: 'flight' | 'barrier' | 'floor') {
  let top = 0
  for (const b of blocks.get(cell(x, y)) ?? []) {
    if (mode === 'floor' && !b.deck) continue
    if (Math.abs(x - b.x) > b.w + margin || Math.abs(y - b.y) > b.d + margin) continue
    const height = mode !== 'flight' && typeof b.deck === 'function' ? b.deck(x, y, margin) : b.top
    top = Math.max(top, height)
  }
  if (mode === 'floor') return top
  for (const { a, b } of safety.get(cell(x, y)) ?? []) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))
    if ((x - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2 < (0.14 + margin) ** 2)
      top = Math.max(top, terrainHeight(x, y) + 0.84)
  }
  return top
}
export function obstruction(x: number, y: number, margin = 0) {
  return surveyHeight(x, y, margin, 'flight')
}
export function ground(x: number, y: number) {
  const roof = roofHeight(lots, x, y)
  if (roof !== undefined) return roof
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
  if (boxes) for (const b of boxes) {
    if (b.deck === fuelDeck) fuelSolids(y, visit)
    else visit(b.x, b.y, b.w, b.d, typeof b.deck === 'function' ? b.deck(x, y, 0) : b.top)
  }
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
  [164, 1963, 9],
  [168, 1965, 6],
  [169, 1970, 10],
  [189, 1963, 7],
  [193, 1966, 12],
  [172, 1978, 8],
  [176, 1980, 5],
  [189, 1979, 6],
  [196, 1984, 10],
  [176, 1989, 9],
  [172, 1996, 11],
  [176, 2005, 7],
  [194, 1992, 6],
  [197, 2002, 10],
  [195, 2008, 6],
  [176, 2014, 9],
  [191, 2016, 6],
  [193, 2018, 11],
].map(([x, y, h], i) => ({ x, y, h, z: 0, kind: i % 3 ? 1 : 0 }))
for (const y of [528, 544, 603, 617, 713, 727])
  for (let x = -97; x < 281; x += 13) {
    if (
      fixtures.some((p) => Math.hypot(p.x - x, p.y - y) < 3) ||
      nearestRoad(x, y).d < 5.7 ||
      parking.some(([a, b]) => Math.hypot(a - x, b - y) < 4)
    )
      continue
    if (lots.some((l) => Math.abs(y - l.y) < 23 && Math.abs(l.x - x) < (buildings[l.id].bay ? 12 : 3)))
      continue
    if ((y === 727 && Math.abs(x + 24) < 5) || (y === 603 && x < 47) || (y === 528 && x > 120)) continue
    planted.push({ x, y, z: 0, h: 5 + 2 * Math.sin(x * 0.17 + y), kind: 2 })
  }
for (let x = -95; x < 270; x += 11)
  for (const y of [564, 662, 771]) {
    if (Math.abs(x - 90) < 14 || (x > 102 && y === 564 && x < 245) || (x > -54 && x < 58 && y === 771))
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
    if ((x > -90 && x < 192 && y > -100 && y < runway.start + runway.length + 35) ||
      (x > -148 && x < 320 && y > 450 && y < 850)) continue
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
    const bush = Math.abs(x) > 865 || y > 1250 || (Math.abs(x) > 500 && Math.abs(y) < 545)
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
  walkingDeck: (x, y) => surveyHeight(x, y, 0, 'floor'),
  walkingBarrier: (x, y, margin) => surveyHeight(x, y, margin, 'barrier'),
  terrainHeight,
  obstruction,
  nearbySolids,
  nearbyTrees,
}
