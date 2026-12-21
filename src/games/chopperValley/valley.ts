import { practiceCar, practiceDecks, rigging, practiceTree, crossing, span } from './gym.ts'
import { riverbed } from './riverbed.ts'
import { fuelTank } from './hose.ts'
import { pavementHeight } from './townPaving.ts'
import type { Parking } from './parking.ts'
import type { Site, SolidVisitor } from './region.ts'
import { cargo, deliveries, timberY, lines } from './access.ts'
// Metres, positive z up. Scenery and contacts share the same survey.

import { boundary, bank, creek, terrainHeight as surveyHeight, lookout } from './relief.ts'
import { ridgeHeight } from './practiceRidge.ts'
import { cottages, dam, lakeDocks, lakePad, moorings, cottagePorch, porchPillars, upstream, walks, west } from './lake.ts'
import { roofHeight } from './buildings/roofHeight.ts'
import { buildings } from './buildings/inventory.ts'
export { boundary, bank, creek, dam, west }

// The gym has its own closely spaced rock faces in the level apron.
export function terrainHeight(x: number, y: number) {
  return y >= 32 && y < 44 && x >= 8 && x < 24 ? ridgeHeight(x, y) : surveyHeight(x, y)
}

export const bridge = { x: 24, y: creek(24), width: 6, length: 34, height: 0.6 }
// Road and river share the crossing. Only these piles reach the water.
export const bridgePiles = [-1, 1].flatMap((side) =>
  Array.from({ length: 7 }, (_, i) => ({
    x: bridge.x + side * 2.55,
    y: bridge.y + 5 * (i - 3) + 0.25,
    half: 0.25,
  })),
)
export function underBridge(x: number, y: number, margin = 0) {
  return Math.abs(x - bridge.x) <= bridge.width * 0.5 + margin && Math.abs(y - bridge.y) < bridge.length * 0.5
}

export const blocks = [
  { use: 'hospital', x: 358, y: 93, w: 28, d: 25, h: 16 },
  { use: 'ward', x: 389, y: 93, w: 28, d: 19, h: 10 },
  { use: 'bakery', x: 299, y: 102, w: 12, d: 14, h: 6.8 },
  { use: 'produce', x: 312, y: 101, w: 13, d: 16, h: 4.6 },
  { use: 'hardware', x: 326, y: 101, w: 14, d: 16, h: 8.7 },
  { use: 'flats', x: 303, y: 141, w: 19, d: 17, h: 12.5 },
  { use: 'hotel', x: 325, y: 142, w: 16, d: 19, h: 9.8 },
  { use: 'depot', x: 390, y: 150, w: 26, d: 11, h: 6.3 },
  { use: 'station', x: 359, y: 143, w: 21, d: 15, h: 7 },
]
// The pavement remains open below the shop awnings. Reaching hands,
// boots above the pavement and the mesh all use the same pitched plane.
export const shopFront = { glass: 0.09, door: 0.235, pull: 0.346, half: 1.28, handle: 0.19 }
export const shopCover = { back: 3.3, lip: 2.92, fascia: 0.28 }
export function canopyPlan(b: (typeof blocks)[number]) {
  const direction = b.y < 121 ? 1 : -1
  const front = b.y + (direction * b.d) / 2
  const depth = b.use === 'hospital' || b.use === 'ward' ? 4.6 : 1.84
  // Leave the last bay open when the fire ladder comes down the
  // shopfront. Its rungs must be clear from roof to pavement.
  const ladder = lines.find((l) => l.ladder && Math.abs(l.x - b.x) < b.w / 2 && Math.abs(l.y - front) < 0.5)
  const width = ladder ? 2 * (Math.abs(ladder.x - b.x) - 0.88) : b.w
  return {
    x: b.x,
    direction,
    depth,
    front,
    width,
    back: shopCover.back,
    lip: shopCover.lip,
    clearance: shopCover.lip - shopCover.fascia,
    posts: depth > 4 ? [b.x - 5 + 0.145, b.x + 5 + 0.145] : [],
  }
}
const market = blocks.find((b) => b.use === 'produce')!
export const produceStand = {
  left: market.x - market.w / 2 + 1,
  front: market.y + market.d / 2 + 0.2,
  count: 6,
  width: 0.73,
  depth: 0.82,
  spacing: 0.77,
}
const rowWidth = produceStand.width + (produceStand.count - 1) * produceStand.spacing
const awnings = blocks.filter((b) => b.use !== 'station' && b.use !== 'depot').map(canopyPlan)
// A glove lands on the glass or the door pull. Braking has to
// allow room for the shoulders on either side of the same point.
export function displayDepth(x: number, y: number, width = 0) {
  if (!inTown(x, y)) return 0
  for (const b of awnings) {
    const u = Math.abs(x - b.x)
    if (Math.abs(y - b.front) > 0.045 || u > b.width / 2) continue
    if (Math.abs(u - shopFront.handle) < 0.044 + width) return shopFront.pull
    return u < shopFront.half + width ? shopFront.door : shopFront.glass
  }
  return 0
}

// The veranda is a second walking surface. Its posts and furniture
// stay solid at street level but the space between them is open.
export const porch = {
  sill: 0.23,
  glass: 0.067,
  eave: 0.36,
  lip: 1.7,
  post: 1.6,
  drop: 1.4,
  beam: 1.59,
}
export function porchDisplay(use: string) {
  if (['store', 'bakery', 'packing', 'wharf', 'grange', 'orchard', 'harvester'].includes(use)) return 'crates'
  if (['cottage', 'mess', 'bunkhouse', 'ferryman'].includes(use)) return 'bench'
}
function porchHeight(h: number, offset: number) {
  return h - porch.drop + (0.28 * (porch.lip - Math.max(porch.eave, offset))) / (porch.lip - porch.eave)
}
// The rim, opening and posts serve both the reaching hands and
// the camera looking under them. No position search scans the mesh.
export function coverAt(x: number, y: number) {
  if (Math.abs(y - span.y) <= span.d + 1e-7 && Math.abs(x-span.x)<=span.w) return crossing
  for (const b of inTown(x, y) ? awnings : verandas) {
    if (Math.abs(x - b.x) > b.width / 2) continue
    const d = (y - b.front) * b.direction
    if (d > 0 && d <= b.depth + 1e-8) return b
  }
}

export function coverHeight(x: number, y: number) {
  const b = coverAt(x, y)
  return b ? b.back - ((b.back - b.lip) * Math.abs(y - b.front)) / b.depth : 0
}

export const pads: Site[] = [
  { x: 0, y: 0, z: 0, name: 'Riverside' },
  { x: -18, y: -72, z: 6, name: 'Mill roof', surface: 'roof' },
  { x: 93, y: 22, z: 0, name: 'East field' },
  { x: -85, y: 57, z: 0, name: 'Bush clinic' },
  lookout,
  { x: 18, y: 111, z: 0, name: 'Stockyard' },
  { x: 358, y: 93, z: 16, name: 'District hospital', surface: 'roof' },
  { x: -677, y: 54, z: 0, name: 'Dam works' },
  { x: 32, y: -495, z: 0, name: 'Logging camp' },
  { x: 12, y: 503, z: 0, name: 'South muster' },
  { x: 612, y: 68, z: 0, name: 'River ferry' },
  lakePad,
]
// Centrelines of the four timber posts under a veranda. The hanging
// pilot can swing under the span but has to clear each upright.
export function verandaPosts(x: number, w: number) {
  return [0, 1, 2, 3].map((i) => x - w / 2 + (w * i) / 3 + 0.06)
}

export const porchDoor = (use: string) =>
  ['cottage', 'bunkhouse', 'surgery', 'bakery', 'store', 'mess', 'ferryman', 'wharf'].includes(use)
export const doorCap = { height: 2.41, depth: 0.34, width: 1.78 }

export const houses = [
  { use: 'sawmill', x: -18, y: -72, w: 17, d: 17, h: 6 },
  { use: 'kiln', x: -33, y: -72, w: 9, d: 13, h: 4 },
  { use: 'hangar', x: -17, y: 6, w: 8, d: 6, h: 3.6 },
  { use: 'ferryman', x: 45, y: -38, w: 12, d: 8, h: 5 },
  { use: 'packing', x: 47, y: 40, w: 14, d: 9, h: 5 },
  { use: 'pump', x: 110, y: 28, w: 7, d: 12, h: 4 },
  { use: 'surgery', x: -86, y: 36, w: 19, d: 10, h: 5.1 },
  { use: 'ambulance', x: -106, y: 40, w: 11, d: 8, h: 4.2 },
  { use: 'bakery', x: -63, y: 38, w: 10, d: 7, h: 4.4 },
  { use: 'cottage', x: -60, y: 62, w: 11, d: 7, h: 4 },
  { use: 'store', x: -40, y: 42, w: 10, d: 7, h: 4.1 },
  { use: 'bunkhouse', x: -43, y: 62, w: 9, d: 8, h: 4.3 },
  { use: 'orchard', x: -107, y: 65, w: 12, d: 9, h: 4.4 },
  { use: 'stable', x: 47, y: 106, w: 17, d: 10, h: 5.6 },
  { use: 'dairy', x: 48, y: 88, w: 9, d: 7, h: 4.1 },
  { use: 'harvester', x: -75, y: -100, w: 13, d: 9, h: 4.2 },
  { use: 'grange', x: 71, y: -83, w: 15, d: 8, h: 5 },
  { use: 'powerhouse', x: -658, y: 48, w: 13, d: 14, h: 5 },
  { use: 'mess', x: 10, y: -498, w: 14, d: 8, h: 5 },
  { use: 'shearing', x: 46, y: 511, w: 14, d: 11, h: 5.4 },
  { use: 'wharf', x: 637, y: 65, w: 14, d: 9, h: 4.5 },
]
export const clinicCover = { width: 6, depth: 2.9, thickness: 0.18, post: 2.8 }
const verandas = houses
  .filter((b) => b.use !== 'sawmill')
  .map(({ x, y, d, w, h }) => {
    const lip = h - porch.drop
    return {
      x,
      direction: 1,
      depth: porch.lip - porch.eave,
      front: y + d / 2 + porch.eave,
      width: w + 0.64,
      back: lip + 0.28,
      lip,
      clearance: h - porch.beam,
      posts: verandaPosts(x, w),
    }
  })
const surgery = houses.find((b) => b.use === 'surgery')!
const portico = {
  x: surgery.x,
  direction: 1,
  front: surgery.y + surgery.d / 2 + porch.lip,
  width: clinicCover.width,
  depth: clinicCover.depth,
  back: surgery.h - porch.drop,
  lip: surgery.h - porch.drop,
  clearance: surgery.h - porch.drop - clinicCover.thickness,
  posts: [surgery.x - clinicCover.post + 0.08, surgery.x + clinicCover.post + 0.08],
}
verandas.push(portico)
export const hipWidth = (use: string, w: number) =>
  ['cottage', 'orchard', 'bunkhouse', 'ferryman', 'mess'].includes(use) ? w * 0.31 : 0
export const trucks = [
  [-12, -0.8],
  [41, -30.9],
  [-24, -61.7],
  [112, 15],
  [-94, 45],
  [-65, 45],
  [-44, 56],
  [53, 99.5],
  [-73, -92.55],
  [66, -76],
  [14, -487],
  [-659, 60],
  [634, 74],
  [40, 502],
]
export const fences = [
  [-24, -4, 5, 2.6, 0],
  [-14.8, -4, 5, 0, -2.55],
  [11, 3, 4, 2.4, 0],
  [11, 12, 4, 2.4, 0],
  [14, -50, 4, 2.4, 0],
  [-23, -60, 5, 2.6, 0],
  [57, 11, 12, 2.6, 0],
  [-31, 79, 14, 2.6, 0],
  [-31, 79, 14, 0, 2.6],
  [-31, 115.4, 14, 2.6, 0],
  [5.4, 79, 6, 0, 2.6],
  [5.4, 103, 5, 0, 2.48],
  [-17, 460, 16, 2.6, 0],
  [-17, 460, 22, 0, 2.6],
  [-17, 517.2, 16, 2.6, 0],
  [24.6, 460, 10, 0, 2.6],
  [58, 56, 17, 2.65, 0],
  [-108, 75, 10, 2.6, 0],
  [-62, 71, 10, 2.4, 0],
] as const
// Half extents for towers, machinery and stacked stock.
export const fixtures = [
  { use: 'windsock', x: 11, y: -6, w: 0.15, d: 0.15, h: 5.6 },
  { use: 'bowser', ...fuelTank },
  { use: 'grain', x: 39, y: 92, w: 2.65, d: 2.65, h: 11.2 },
  { use: 'grain', x: 60, y: 105, w: 2.6, d: 2.6, h: 10.5 },
  { use: 'cyclone', x: -42, y: -75, w: 2.3, d: 2.3, h: 13 },
  { use: 'timber', x: -18, y: -92, w: 5, d: 3.5, h: 2.8 },
  { use: 'timber', x: -32, y: -90, w: 5, d: 3.5, h: 2.8 },
  { use: 'lookout', x: -164, y: -124, w: 3.4, d: 3.4, h: 55 },
  { use: 'water', x: 98, y: 38, w: 3.4, d: 3.4, h: 13 },
  { use: 'chimney', x: -100, y: 36, w: 1, d: 1, h: 8 },
  { use: 'bin', x: 65, y: -96, w: 2, d: 2, h: 9 },
  { use: 'bin', x: -78, y: -112, w: 2, d: 2, h: 9 },
  { use: 'timber', x: 9, y: -514, w: 5, d: 3.5, h: 2.8 },
  { use: 'timber', x: 22, y: -515, w: 5, d: 3.5, h: 2.8 },
  { use: 'grain', x: 59, y: 513, w: 2.6, d: 2.6, h: 11 },
  { use: 'water', x: -649, y: 47, w: 3.4, d: 3.4, h: 13 },
  { use: 'floodlight', x: 13, y: 4, w: 0.4, d: 0.4, h: 4 },
]
// Twin penstocks emerge from the hillside above the turbine hall.
export const penstock = Array.from({ length: 17 }, (_, i) => {
  const t = i / 16
  return { x: -689 + 31 * t, y: 24 + 18 * t, w: 2, d: 2, h: 6.6 - 3.3 * t }
})
export const fleet = [
  { x: 360, y: 113, length: 5.8, color: 0x268476 },
  { x: 380, y: 139, length: 10.4, color: 0xe69621 },
  { x: 391, y: 130, length: 10.4, color: 0xe69621 },
  { x: 357, y: 131, length: 6.6, color: 0xc64327 },
  { x: 298, y: 113.25, length: 4, color: 0x638593 },
  { x: 316, y: 113.25, length: 4, color: 0xb95436 },
  { x: 325, y: 113.25, length: 4, color: 0xf0d49d },
  { x: 387, y: 82, length: 4, color: 0x557f75 },
  practiceCar,
]
// Same ordering as fleetModels. Only bodies knocked loose leave the
// static survey and enter the moving-vehicle and shadow passes.
export const bays = [...trucks.map(([x, y]) => ({ x, y, length: 4.4, color: 0 })), ...fleet].map(
  ({ x, y, length, color }, index) => ({
    x,
    y,
    index,
    length,
    color,
    width: length > 8 ? 1.15 : length > 5 ? 1.03 : color ? 0.89 : 0.95,
    mass: length > 8 ? 5.6 : length > 6 ? 3.6 : length > 5 ? 1.85 : color ? 0.77 : 1,
    height: length > 8 ? 3.26 : length > 5 ? 2.63 : color ? 1.65 : 1.85,
    kerb: y === 113 || y === 113.25,
  }),
)

export const fields = [
  [-100, -132, 40, 25],
  [-57, -132, 48, 25],
  [47, -131, 60, 28],
  [56, 62, 27, 32],
  [86, 62, 32, 32],
  [-114, 80, 63, 27],
  [-109, 110, 60, 18],
  [63, 99, 43, 19],
  [-282, 83, 74, 45],
  [-203, 78, 64, 51],
  [136, 74, 69, 37],
  [139, 114, 68, 39],
  [-94, 257, 70, 60],
  [58, 322, 56, 71],
  [-81, 408, 59, 64],
]

const cropRandom = randomStream(9342)
export const crops = fields.flatMap(([x, y, w, d], i) => {
  const orchard = i === 5 || i === 8 || i === 10
  const rows = i % 3 === 1
  const crop = []
  for (let b = 1.4; b < d - 1; b += orchard ? 5 : rows ? 1.48 : 3.6) {
    if (orchard) {
      for (let a = 2.5; a < w - 1; a += 5) crop.push({ x: x + a, y: y + b, w: 1.35, d: 1.35, h: 3.28, orchard: true })
    } else if (!rows) {
      for (let a = 3 + cropRandom() * 6; a < w - 3; a += 13 + cropRandom() * 5)
        crop.push({ x: x + a, y: y + b, w: 0.75, d: 0.7, h: 1.53, orchard: false })
    }
  }
  return crop
})
// A pair at the trough, loose groups in pasture and a clear path through
// the gate. The last coordinate sets the grazing direction in radians.
export const cattle = [
  [-28, 105.2, 1.42],
  [-25.8, 105.1, 1.84],
  [-23, 101, 0.68],
  [-20, 102, 0.55],
  [-16, 93, 3.76],
  [-17.4, 90.6, 3.45],
  [-25, 85, 5.72],
  [-9, 88, 2.53],
  [-8, 107.3, 1.1],
  [-5.6, 105.4, 0.92],
  [0.4, 97, 5.85],
  [-1.5, 94.7, 5.65],
  [-13.9, 509.2, 1.37],
  [-11.8, 509, 1.83],
  [-5, 500, 2.37],
  [0.3, 503, 1.44],
  [16, 478, 0.74],
  [14, 476, 1.9],
  [-4, 468, 2.61],
  [-8, 471, 2.87],
  [-6, 475, 2.32],
  [12, 492, 4.43],
  [2, 487, 4.25],
  [0.4, 480, 1.37],
].map(([x, y, heading]) => ({ x, y, heading }))
// A boot or a palm should find the same lip as the roof mesh.
// Width and depth here, as for other obstacles, are half extents.
const hospital = blocks.find((b) => b.use === 'hospital')!
export const liftCab = {
  x: hospital.x - hospital.w / 2 + 2.05,
  y: hospital.y - hospital.d / 2 + 2.5,
  w: 1.68,
  d: 2.13,
  h: hospital.h + 3.01,
  deck: true,
}
export const condensers = blocks
  .filter(({ use }) => use !== 'depot' && use !== 'station' && use !== 'hospital')
  .map((b) => {
    const fans = b.use === 'produce' || b.use === 'ward' ? 3 : 1
    const w = 0.955 + (fans - 1) * 1.2
    return {
      building: b,
      fans,
      x: b.x - b.w / 2 + 2 + w,
      y: b.y - b.d / 2 + 3.23,
      w,
      d: 1.23,
      h: b.h + 1.1,
      deck: true,
    }
  })

// The same piles delimit the open sections swimmers can climb through.
export const jettyDeck = {
  left: 0.08,
  right: 2.32,
  end: -19.6,
  shore: -10.7,
  height: 0.18,
  sides: [0.18, 2.18],
  rows: [-19.4, -16.58, -13.76, -10.94],
  radius: 0.145,
  cap: 0.62,
}

export const skiff = { x: 3.46, y: -17.7, w: 0.85, d: 2.38, h: 0.11 }
export const ferryHull = { x: 628, y: creek(628), w: 4.6, d: 2.25, h: 3.15 }
export const slips = [-1, 1].map((side) => {
  const { x, y } = ferryHull
  const end = y + (side > 0 ? 2.3 : -6)
  const shore = side > 0 ? 6 : -28
  const rows: number[] = []
  for (let j = Math.min(shore, end) + 0.3; j < Math.max(shore, end); j += 3) rows.push(j)
  return {
    left: x - 2,
    right: x + 2,
    end,
    shore,
    height: 0.22,
    sides: [x - 1.92, x + 1.92],
    rows,
    radius: 0.16,
    cap: 0.81,
  }
})

export function pierAt(x: number, y: number, margin = 0) {
  if (upstream(x))
    return lakeDocks.find((d) =>
      x >= d.left - margin && x <= d.right + margin &&
      y >= Math.min(d.shore, d.end) - margin && y <= Math.max(d.shore, d.end) + margin)
  const deck = Math.abs(x - ferryHull.x) <= 2 + margin ? slips[y < ferryHull.y ? 0 : 1] : jettyDeck
  if (
    x >= deck.left - margin &&
    x <= deck.right + margin &&
    y >= Math.min(deck.shore, deck.end) - margin &&
    y <= Math.max(deck.shore, deck.end) + margin
  )
    return deck
}

const obstacles = [
  ...[jettyDeck, ...slips, ...lakeDocks].flatMap(({ sides, rows, radius, cap }) =>
    sides.flatMap((x) =>
      rows.map((y) => ({ x, y, w: radius, d: radius, h: cap, pillar: true, walkOnly: true })),
    ),
  ),
  ...[-1,1].map(side=>({x:bridge.x+side*2.89,y:bridge.y,w:.09,d:bridge.length/2,h:bridge.height+.67})),
  ...[-1,1].flatMap(end=>[-1,1].map(side=>({
    x:bridge.x+side*2.89,y:bridge.y+end*bridge.length/2,w:.15,d:.19,h:bridge.height+.982,
  }))),
  ...cargo,
  ...practiceDecks,
  ...rigging,
  ...crops,
  { x: -6.6, y: -78.1, w: 1.4, d: 2.32, h: 1.35 },
  { x: -6.8, y: timberY, w: 1.4, d: 1.3, h: 1.65 },
  {
    x: portico.x,
    y: portico.front + portico.depth / 2,
    w: portico.width / 2,
    d: portico.depth / 2,
    h: portico.lip,
    canopy: true,
  },
  ...portico.posts.map((x) => ({
    x,
    y: portico.front + portico.depth - 0.22,
    w: 0.08,
    d: 0.08,
    h: portico.lip,
    pillar: true,
  })),
  ...penstock,
  ...[-1, 1].flatMap((s) => [
    { x: dam.x, y: dam.y + s * 15, w: 3.4, d: 2.42, h: dam.crest + 4.35 },
    { x: dam.x, y: dam.y + s * 28, w: 2, d: 0.2, h: dam.crest + 1.6 },
  ]),
  ...bays.map(bay => ({ bay, x:bay.x, y:bay.y, w:bay.length/2,d:bay.color?1.22:.95,h:bay.height })),
  { x: 299, y: 128.4, w: 2.24, d: 1.06, h: 2.71 },
  ...deliveries.map(([x, y]) => ({ x: x + 2, y: y + 0.55, w: 2, d: 0.55, h: 0.95 })),
  { x: 349, y: 83, w: 1, d: 0.39, h: 16.98 },
  liftCab,
  ...condensers,
  ...blocks
    .filter(({ use }) => use === 'bakery' || use === 'hotel')
    .flatMap(({ x, y, h }) =>
      [0, 1.64].map(a => ({ x: x + a + 0.44, y: y + 0.415, w: 0.54, d: 0.515, h: h + 2.49 })),
    ),
  ...fixtures,
  ...houses
    .filter((b) => b.use !== 'sawmill')
    .flatMap(({ x, y, w, d, h, use }) => {
      const front = y + d / 2
      const fixtures = verandaPosts(x, w).map((u) => ({
        x: u,
        y: front + porch.post,
        w: 0.06,
        d: 0.06,
        h: h - porch.drop,
        pillar: true,
      }))
      const display = porchDisplay(use)
      if (display === 'crates')
        fixtures.push({ x: x - w / 2 + 1.61, y: front + 0.58, w: 1.28, d: 0.43, h: 0.86, pillar: false })
      if (display === 'bench')
        fixtures.push({ x: x - 0.05, y: front + 0.62, w: 1.45, d: 0.27, h: 1, pillar: false })
      return fixtures
    }),
  ...awnings.flatMap((b) =>
    b.posts.map((x) => ({ x, y: b.front + 4.145, w: 0.145, d: 0.145, h: 3, pillar: true })),
  ),
  {
    x: produceStand.left + rowWidth / 2,
    y: produceStand.front + produceStand.depth / 2,
    w: rowWidth / 2,
    d: produceStand.depth / 2,
    h: 0.92,
  },
  ...houses
    .filter((b) => hipWidth(b.use, b.w) || b.use === 'bakery')
    .map((b) => ({
      x: b.x - 0.3 * b.w + 0.31,
      y: b.y,
      w: 0.4,
      d: 0.42,
      h: b.h + (b.use === 'bakery' ? 2 : 0.99),
    })),
  ...[
    [-27, 107],
    [-13, 511],
  ].map(([x, y]) => ({ x, y, w: 2, d: 0.61, h: 0.78 })),
  skiff,
  ferryHull,
  ...moorings,
  ...porchPillars,
  ...[295, 306, 319, 330, 351, 367, 382, 397].map((x) => ({
    x,
    y: 128,
    w: 0.22,
    d: 0.22,
    h: 5.22,
    pillar: true,
  })),
  ...fences.map(([x, y, n, dx, dy]) => ({
    x: x + (n * dx) / 2,
    y: y + (n * dy) / 2,
    w: Math.abs(n * dx) / 2 + 0.08,
    d: Math.abs(n * dy) / 2 + 0.08,
    h: 1.1,
  })),
]

// Index the contact envelopes once. A disc sweep only tests its own patch.
type Obstacle = (typeof obstacles)[number] & { bay?: (typeof bays)[number] }
const bins = new Map<number, Obstacle[]>()
function indexObstacle(b: (typeof obstacles)[number]) {
  for (let i = Math.floor((b.x - b.w - 3) / 24); i <= Math.floor((b.x + b.w + 3) / 24); i++)
    for (let j = Math.floor((b.y - b.d - 3) / 24); j <= Math.floor((b.y + b.d + 3) / 24); j++) {
      const k = i * 512 + j
      if (!bins.has(k)) bins.set(k, [])
      bins.get(k)!.push(b)
    }
}
for (const b of obstacles) indexObstacle(b)

// The deck survey includes overhangs. At shoulder height use the walls
// underneath, leaving verandas, open spans and the space between posts free.
export function nearbySolids(x: number, y: number, visit: SolidVisitor, parking: Parking) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  if (local)
    for (const b of local) {
      if ('canopy' in b || ('pillar' in b && b.pillar)) continue
      if (b.bay) {
        if (parking.mask & (1 << b.bay.index)) continue
        const base = b.bay.kerb ? 0.064 + 0.064 * (y - b.y) : b.bay.color ? 0.007 : 0.01
        visit(b.x, b.y, b.w, b.bay.width, base + vehicleDeck(b.bay, x - b.x, y - b.y))
      } else visit(b.x, b.y, b.w, b.d, b.h)
    }
  if (upstream(x)) for (const l of cottages) {
    if (Math.abs(x - l.x) > 10 || Math.abs(y - l.y) > 10) continue
    const b = buildings[l.id]
    visit(l.x, l.y, b.width / 2, b.depth / 2, l.z + b.eaves)
  }
  for (const b of inTown(x, y) ? blocks : houses) {
    if (Math.abs(x - b.x) > b.w / 2 + 1 || Math.abs(y - b.y) > b.d / 2 + 1) continue
    visit(b.x, b.y, b.w / 2, b.d / 2, b.h)
    const front = b.y + (b.y < 121 ? 1 : -1) * b.d / 2
    const trim = displayDepth(x, front, 0.18)
    if (trim) visit(b.x, b.y + Math.sign(front - b.y) * trim / 2, b.w / 2, (b.d + trim) / 2, shopCover.lip)
  }
  for (const car of parking.moved) {
    const u = (x - car.x) * car.c + (y - car.y) * car.s
    const v = (y - car.y) * car.c - (x - car.x) * car.s
    const top = car.z + u * car.slope + v * car.grade + vehicleDeck(bays[car.index], u, v)
    visit(car.x, car.y, car.length / 2, car.width, top, car.c, car.s)
  }
  const d = parking.truck
  if (d && Math.abs(d.speed) <= 0.15 && !d.blend) {
    // Keep the bonnet and bed below the cab so a step off either
    // end gains clearance gradually as the pilot drops.
    const base = d.z + d.lift
    visit(d.x, d.y, 2.135, 0.897, base + 1.099, d.c, d.s)
    visit(d.x + 0.226 * d.c, d.y + 0.226 * d.s, 0.694, 0.793, base + 1.844, d.c, d.s)
  }
}

// Keep the swinging limbs clear of a wall or upright while passing it.
// Express the contact planes in the same local frame as the pilot rig.
export type ContactPlane = { x: number; y: number; gap: number; top?: number }
export function nearbyPost(x: number, y: number, z: number) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  if (!local) return
  let nearest: Obstacle | undefined,
    limit = 1.4 ** 2
  for (const b of local) {
    if (!('pillar' in b && b.pillar) || z > b.h - 0.29) continue
    const d = (b.x - x) ** 2 + (b.y - y) ** 2
    if (d < limit) {
      limit = d
      nearest = b
    }
  }
  return nearest
}

// A sideways approach reaches the rim of the veranda before the
// front wall can be picked up by a probe along the direction of travel.
export function verandaCorner(x: number, y: number) {
  for (const b of verandas) {
    const front = b.front - porch.eave
    if (b === portico || y < front || y > front + 1.3) continue
    const side = b.width / 2 - 0.32
    const end = b.x + (x < b.x ? -side : side)
    if (Math.abs(end - x) <= 1.3) return { x: end, y: front + porch.glass }
  }
}

type Passage = { post?: ContactPlane; wall?: ContactPlane; opposite?: ContactPlane }

export function passage(x: number, y: number, z: number, yaw: number): Passage | undefined {
  if (z > 2) return
  let wall: ContactPlane | undefined
  const b = nearbyPost(x, y, z)
  let post: ContactPlane | undefined
  if (b) {
    const dx = b.x - x,
      dy = b.y - y
    const angle = Math.atan2(dy, dx) - yaw
    post = { x: Math.cos(angle), y: Math.sin(angle), gap: Math.hypot(dx, dy) - (b.w + 0.112), top: b.h - z }
  }
  if (inTown(x, y)) {
    const b = coverAt(x, y)
    if (b) {
      const gap = Math.abs(y - b.front) - displayDepth(x, b.front, 0.18) - 0.099
      if (gap < 1.03) wall = { x: -b.direction * Math.sin(yaw), y: -b.direction * Math.cos(yaw), gap }
    }
  } else
    for (const b of verandas) {
      // Use the closest point on the actual facade when coming
      // around a corner. The post is a separate, narrower constraint.
      const dx = Math.abs(b.x - x) - b.width / 2
      const dy = y - b.front + porch.eave
      if (dx > 0.88 || dy < 0 || dy > 2.0 || b === portico) continue
      // A hand can brush the end of the roof during a drop.
      if (dx > 0 && dy > porch.eave && z > b.lip - 1.85 && z < b.lip - 0.35) {
        const sign = Math.sign(b.x - x)
        post = { x: sign * Math.cos(yaw), y: -sign * Math.sin(yaw), gap: dx - 0.094 }
      } else {
        const end = Math.max(0, dx + 0.32)
        const d = Math.hypot(end, dy)
        if (d > 1.2) continue
        const angle = Math.atan2(-dy, b.x > x ? end : -end) - yaw
        wall = { x: Math.cos(angle), y: Math.sin(angle), gap: d - porch.glass - 0.102 }
      }
      break
    }
  if (post || wall) return { post, wall }
}

// Passing null queries fixed scenery only. Vehicles then resolve contact
// with one another using their oriented bodies and relative velocities.
export function obstruction(x: number, y: number, margin = 0, parking?: Parking | null) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  let h = 0
  if (local)
    for (const b of local) {
      // The low mooring caps constrain individual limbs. The jetty
      // deck already supplies the aircraft's broad contact surface.
      if ('walkOnly' in b && b.walkOnly) continue
      if (b.bay && (parking === null || (parking && parking.mask & (1 << b.bay.index)))) continue
      if (Math.abs(x - b.x) < b.w + margin && Math.abs(y - b.y) < b.d + margin) h = Math.max(h, b.h)
    }
  if (parking?.mask)
    for (const car of parking.moved) {
      const dx = x - car.x,
        dy = y - car.y
      if (
        Math.abs(dx * car.c + dy * car.s) < car.length / 2 + margin &&
        Math.abs(dy * car.c - dx * car.s) < car.width + margin
      )
        h = Math.max(h, car.z + car.height)
    }
  return h
}

function vehicleDeck(bay: (typeof bays)[number], a: number, lateral: number) {
  if (!bay.color)
    return a > 1.07
      ? 1.085
      : a >= -0.5
        ? 1.844
        : bay.x === -94
          ? 1.847
          : bay.x === -12 && a >= -1.28
            ? 1.54
            : bay.x === -12 && lateral < -0.13
              ? 1.63
              : 1.094
  const wagon = bay.color === 0xf0d49d || bay.color === 0x557f75
  return bay.length > 8
    ? 2.95
    : bay.length > 5
      ? 2.443
      : a > 0.91 || (!wagon && a < -1.39)
        ? 0.949
        : wagon
          ? 1.629
          : 1.562
}

// Vertical ray against the same pitched and rolled local decks as
// roadFrame. A parked pickup has three useful surfaces. The bed is
// below the rails, the cab is above them and the bonnet slopes away.
function pickupDeck(d: NonNullable<Parking['truck']>, x: number, y: number, margin: number) {
  const dx = x - d.x,
    dy = y - d.y
  if (Math.abs(dx) > 3.16 + margin || Math.abs(dy) > 3.16 + margin || d.blend > 0 || Math.abs(d.speed) > 0.15)
    return 0
  const u = dx * d.c + dy * d.s,
    v = dy * d.c - dx * d.s
  const a = d.slope + d.pitch,
    b = d.grade + d.roll
  const dot = u * a + v * b
  const scale = Math.sqrt(1 + a * a + b * b)
  const pivot = dot / (scale + 1) - 0.398
  const base = d.z + d.lift + dot
  const roof = 1.844
  const along = u + a * (pivot + roof)
  if (
    along >= -0.468 - margin &&
    along <= 0.92 + margin &&
    Math.abs(v + b * (pivot + roof)) <= 0.793 + margin
  )
    return base + roof * scale
  const height = u < -0.49 ? 1.099 : 1.085
  if (
    Math.abs(u + a * (pivot + height)) > 2.135 + margin ||
    Math.abs(v + b * (pivot + height)) > 0.897 + margin
  )
    return 0
  return base + height * scale
}

// The broad aircraft envelopes include mirrors and the empty space over
// a pickup bed. On foot the pilot can land on the individual decks.
// Match the local axes, camber and roof panels in vehicles.ts and life.ts.
export function deckHeight(
  x: number,
  y: number,
  margin = 0,
  includeBarriers: boolean | 'body' = false,
  parking?: Parking,
) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  let z = parking?.truck ? pickupDeck(parking.truck, x, y, margin) : 0
  if (local)
    for (const b of local) {
      const a = x - b.x,
        lateral = y - b.y
      // A drop off a vehicle has to clear its deck. Even when that
      // margin goes to zero the shoulders still have to pass a post.
      if (includeBarriers === 'body' && 'pillar' in b && b.pillar) {
        if (a * a + lateral * lateral < (0.54 + b.w) ** 2) z = Math.max(z, b.h)
        continue
      }
      if (Math.abs(a) > b.w + margin || Math.abs(lateral) > b.d + margin) continue
      if ('canopy' in b) continue
      if (b.bay) {
        const bay = b.bay
        if (parking && parking.mask & (1 << bay.index)) continue
        if (Math.abs(lateral) <= bay.width + margin)
          z = Math.max(
            z,
            vehicleDeck(bay, a, lateral) + (bay.kerb ? 0.064 + 0.064 * lateral : bay.color ? 0.007 : 0.01),
          )
      } else if ('orchard' in b && !b.orchard) {
        z = Math.max(z, 0.75 + Math.sqrt(Math.max(0.18, 0.76 ** 2 - a * a)))
      } else if (
        'use' in b &&
        b.use === 'bowser' &&
        Math.abs(lateral) < 0.86 + margin &&
        Math.abs(a) < 1.94 + margin
      ) {
        z = Math.max(z, 1.25 + Math.sqrt(Math.max(0.14, 0.86 ** 2 - lateral * lateral)))
      } else if (includeBarriers || ('deck' in b && b.deck) || cargo.includes(b)) z = Math.max(z, b.h)
    }
  if (parking?.mask)
    for (const car of parking.moved) {
      const dx = x - car.x,
        dy = y - car.y,
        a = dx * car.c + dy * car.s,
        b = dy * car.c - dx * car.s
      if (Math.abs(a) <= car.length / 2 + margin && Math.abs(b) <= car.width + margin)
        z = Math.max(z, vehicleDeck(bays[car.index], a, b) + car.z + a * car.slope + b * car.grade)
    }
  return z
}

// Tyres and door steps follow paving, independently of walkable
// vehicle decks and the aircraft's terrain survey.
export function streetGround(x: number, y: number, stride = 0) {
  return ground(x, y) || pavementHeight(x, y, stride)
}

export function walkingHeight(x: number, y: number, fromZ: number, parking?: Parking, stride = 0) {
  const base = beach(
    x,
    y,
    deckHeight(x, y, 0, false, parking) || ground(x, y, fromZ) || pavementHeight(x, y, stride),
  )
  if (fromZ < shopCover.lip - 0.28 || !inTown(x, y)) return base
  const top = coverHeight(x, y)
  return top > base && top <= fromZ + 0.28 ? top : base
}

export function creekDepth(x: number, y: number) {
  if (upstream(x)) return Math.min(1, Math.max(0, dam.pool - terrainHeight(x, y)))
  return Math.min(1, Math.max(0, bank(x) + 2 - Math.abs(y - creek(x))) * 0.5)
}
export function onBank(x: number, y: number) {
  if (upstream(x)) return Math.abs(terrainHeight(x, y) - dam.pool) < 0.9
  return Math.abs(y + 26) < 35 && Math.abs(Math.abs(y - creek(x)) - bank(x)) < 4.8
}
function beach(x: number, y: number, z: number) {
  return Math.abs(y + 26) < 35 && z < 0.76 ? riverBank().height(x, y, z) : z
}

export function naturalGround(x: number, y: number) {
  if (upstream(x)) return Math.max(dam.pool, terrainHeight(x, y))
  return beach(x, y, terrainHeight(x, y) - creekDepth(x, y) || 0)
}

// Aircraft and boats meet the surface. A boot continues down the
// surveyed lake bed or the same 1:2 grade as the exposed riverbank.
export function streamBed(x: number, y: number) {
  if (upstream(x)) return terrainHeight(x, y)
  const bankDistance = Math.abs(y - creek(x)) - bank(x)
  return beach(x, y, Math.max(-4, Math.min(0, -1 + 0.5 * bankDistance)))
}

export function ground(x: number, y: number, fromZ = Infinity) {
  if (fromZ >= span.h - .28 && Math.abs(y - span.y)<=span.d && Math.abs(x-span.x)<=span.w) return span.h
  if (upstream(x))
    return pierAt(x, y)?.height ?? roofHeight(cottages, x, y) ?? cottagePorch(x, y, fromZ) ?? naturalGround(x, y)
  if (x <= dam.x + 7 && Math.abs(y - dam.y) < 46)
    return Math.max(terrainHeight(x, y), dam.crest - Math.max(0, x - dam.x - 2) * 4.9)
  if (inTown(x, y))
    for (const b of blocks) if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.d / 2) return b.h
  for (const b of houses) {
    if (Math.abs(x - b.x) > b.w / 2 + 0.32) continue
    const offset = Math.abs(y - b.y)
    if (b.use === 'sawmill') {
      if (offset <= b.d / 2) return b.h
    } else {
      const depth = y - b.y - b.d / 2
      if (
        b.use === 'surgery' &&
        depth > porch.lip &&
        depth <= porch.lip + clinicCover.depth &&
        Math.abs(x - b.x) <= clinicCover.width / 2 &&
        fromZ + 0.28 >= portico.lip
      )
        return portico.lip
      if (depth > porch.sill && depth <= porch.lip && fromZ + 0.28 < b.h - porch.drop)
        return terrainHeight(x, y) - creekDepth(x, y) || 0
      if (offset <= b.d / 2 + porch.eave) {
        const hip = hipWidth(b.use, b.w)
        const end = hip ? 1 - (b.w / 2 + 0.32 - Math.abs(x - b.x)) / hip : 0
        return b.h - 1.12 * Math.max(end, offset / (b.d / 2 + 0.36))
      }
      if (y > b.y && depth <= porch.lip) return porchHeight(b.h, depth)
    }
  }
  if (Math.abs(x - bridge.x) <= bridge.width / 2) {
    const end = Math.abs(y - bridge.y) - bridge.length / 2
    if (end <= 4) return bridge.height * Math.min(1, 1 - end / 4)
  }
  const pier = pierAt(x, y)
  if (pier) return pier.height
  return terrainHeight(x, y) - creekDepth(x, y) || 0
}

export function randomStream(seed: number) {
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  next.seed = () => seed
  return next
}
let banks: ReturnType<typeof riverbed> | undefined
export function riverBank() {
  return (banks ??= riverbed(dam.x, bridge.x, randomStream(826)))
}
export const inTown = (x: number, y: number) => x >= 271 && x <= 421 && y >= 68 && y <= 171
export const track = (y: number) => bridge.x + Math.sin(Math.max(0, Math.abs(y - bridge.y) - 21) * 0.036) ** 2 * 12
export const insideField = (x: number, y: number, margin = 0) =>
  fields.some(([a, b, w, d]) => x >= a - margin && x <= a + w + margin && y >= b - margin && y <= b + d + margin)

// Cubic farm lanes. The same samples reserve clearings and paint the chart.
const routes = [
  [-11, 6, -4, 13, 12, 6, track(9), 9],
  [-35, -63, -15, -49, 10, -61, track(-62), -62],
  // Take the riverside bend north of the fence and East Field's landing circle.
  [track(22), 22, 45, 22, 38, -6, 103, 7],
  [track(51), 51, -26, 56, -82, 46, -116, 52],
  [-27, 52, -10, 36, -18, 17, -7.5, 8.75],
  [-34, -62, -68, -62, -41, -96, -99, -89],
  [track(-73), -73, 54, -68, 80, -76, 99, -71],
  [-658, 59, -688, 80, -696, 52, -689, 27],
  [626, 74, 625, 45, 627, 24, 627, 5],
  [-116, 52, -169, 61, -244, 34, -332, 64],
  [-332, 64, -425, 95, -552, 72, -644, 56],
  [103, 7, 209, 20, 228, 121, 280, 121],
  [416, 121, 480, 117, 521, 59, 602, 64],
  [track(-476), -476, 16, -470, 5, -477, 8, -490],
  [track(484), 484, 43, 485, 47, 491, 49, 502],
  [track(97), 97, 37, 95, 47, 99, 57, 96],
  [627, -26, 628, -69, 579, -49, 566, -94],
]
export const lanes = routes.map(([x, y, a, b, c, d, u, v]) =>
  Array.from({ length: 61 }, (_, i) => {
    const t = i / 60,
      s = 1 - t
    return [
      x * s ** 3 + 3 * a * t * s * s + 3 * c * s * t * t + u * t ** 3,
      y * s ** 3 + 3 * b * t * s * s + 3 * d * s * t * t + v * t ** 3,
    ]
  }),
)
// Flared gravel turning heads. The same tyre tracks are baked into the
// terrain, clear the trees and give the longest wheelbase room to turn.
function turningHead(x: number, y: number, c: number, s: number, radius: number) {
  const point = (forward: number, side: number) => [x + c * forward - s * side, y + s * forward + c * side]
  return [
    point(-14, 1.15),
    point(-8, radius * 0.58),
    point(-4, radius),
    ...Array.from({ length: 9 }, (_, i) =>
      point(radius * Math.sin((i * Math.PI) / 8), radius * Math.cos((i * Math.PI) / 8)),
    ),
    point(-4, -radius),
    point(-8, -radius * 0.58),
    point(-14, -1.15),
  ]
}
export const turnouts = [
  turningHead(24, -468, 0, -1, 6.7),
  turningHead(35, 469, 0.43, 0.903, 6.7),
  turningHead(16, 52, 1, 0, 5.8),
  turningHead(-620, 60, -0.986, -0.167, 5.8),
  // Turn off the carriageway at East Field and the town approach.
  turningHead(95, 5.5, -0.986, -0.167, 5.3),
  turningHead(262, 116.4, 0.9, 0.436, 5.3),
]
lanes.push(...turnouts)
export const roadStart = -479,
  roadEnd = 486
lanes.push(Array.from({ length: roadEnd - roadStart + 1 }, (_, i) => [track(roadStart + i), roadStart + i]))
// Through roads carry two streams of traffic. Spur tracks serve one yard.
export const throughRoads = new Set([lanes[2], lanes[3], lanes[9], lanes[10], lanes[11], lanes[12], lanes.at(-1)!])
// Both asphalt approaches end short of the gravel turning circles.
export const sealed = (path:number[][], x:number) =>
  (path===lanes[11] && x>=119) || (path===lanes[12] && x<=574)
const reserved = new Set<number>()
for (const route of lanes)
  for (const [x, y] of route)
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++)
        if (i * i + j * j < 11) reserved.add((Math.round(x / 2) + i) * 2048 + Math.round(y / 2) + j)
export const alongLane = (x: number, y: number) => reserved.has(Math.round(x / 2) * 2048 + Math.round(y / 2))
function forest() {
  const rand = randomStream(357)
  const trees: { x: number; y: number; h: number; z: number; kind: number }[] = []
  const occupied = new Set<number>()
  for (let i = 0; i < 6900; i++) {
    const cx = rand() * 1560 - 780,
      cy = rand() * 1560 - 780
    for (let j = 0; j < 7; j++) {
      const x = cx + rand() * 36 - 18,
        y = cy + rand() * 36 - 18,
        z = terrainHeight(x, y),
        h = (4.5 + rand() * 7) * (1 - Math.min(0.4, z / 155))
      const key = Math.floor(x / 3) * 1024 + Math.floor(y / 3)
      if (
        upstream(x) || (x < dam.x + 20 && Math.abs(y - dam.y) < 52) ||
        inTown(x, y) ||
        occupied.has(key) ||
        z > 84 ||
        creekDepth(x, y) > 0 ||
        alongLane(x, y) ||
        (Math.abs(x) < 9 && Math.abs(y) < 95) ||
        // Keep both the approach and the run off the scramble ridge clear.
        (x > 0 && x < 24 && y > 26 && y < 44) ||
        insideField(x, y, 3) ||
        (x > -21 && x < 53 && y > 456 && y < 521) ||
        (x > -4 && x < 48 && y < -484 && y > -524) ||
        (x > -33 && x < 6 && y > 77 && y < 118) ||
        (x > -52 && x < 3 && y < -57 && y > -99) ||
        (x > -117 && x < -30 && y > 31 && y < 73 && rand() < 0.85) ||
        obstruction(x, y, 3) ||
        pads.some((p) => Math.hypot(p.x - x, p.y - y) < 19) ||
        houses.some((b) => Math.abs(b.x - x) < b.w / 2 + 4 && Math.abs(b.y - y) < b.d / 2 + 4)
      )
        continue
      if (
        z > 0 &&
        (Math.abs(terrainHeight(x + 2, y) - terrainHeight(x - 2, y)) > 2.8 ||
          Math.abs(terrainHeight(x, y + 2) - terrainHeight(x, y - 2)) > 2.8)
      )
        continue
      // Treeline follows sheltered folds. Thin the exposed shoulders into
      // glades without consuming random numbers from the valley survey.
      if (z > 6) {
        const shelter =
          Math.sin(x * 0.073 + y * 0.043) +
          0.68 * Math.cos(y * 0.113 - x * 0.022) +
          0.34 * Math.sin(0.22 * x + 0.14 * y)
        if (shelter < -0.55 + (z - 24) * 0.024 || z > 60 + shelter * 11) continue
      }
      occupied.add(key)
      trees.push({ x, y, h, z, kind: z < 6 && h < 7.7 ? 2 : h > 9 ? 1 : 0 })
    }
  }
  // A separate seed keeps every downstream tree and clearing intact.
  // Break the timber into groups with bare ribs above the coves.
  const seed = randomStream(2841)
  for (let i = 0; i < 4200; i++) {
    const cx = west + seed() * (dam.x - west)
    const cy = (2 * seed() - 1) * (boundary + 40)
    for (let j = 0; j < 9; j++) {
      const x = cx + 48 * (seed() - 0.5), y = cy + 48 * (seed() - 0.5)
      if (!upstream(x) || Math.abs(y) > boundary + 40) continue
      const z = terrainHeight(x, y)
      if (z < dam.pool + 1.17 || z > 88) continue
      const key = Math.floor(x / 3.7) * 1024 + Math.floor(y / 3.7)
      const shelter = Math.sin(0.037 * x - 0.046 * y) + Math.cos(0.053 * y + 0.017 * x) +
        0.6 * Math.cos(0.18 * x - 0.119 * y)
      if (occupied.has(key) || z > 54 + 15 * shelter || Math.abs(y - dam.y) < 52 && x > dam.x - 40) continue
      if (Math.hypot(x - lakePad.x, y - lakePad.y) < 20 ||
          cottages.some((c) => Math.abs(c.x - x) < buildings[c.id].width / 2 + 4 &&
            Math.abs(c.y - y) < buildings[c.id].depth / 2 + 5) ||
          walks.some(path => path.some(([a,b], k) => {
            if (!k) return false
            const dx = path[k-1][0] - a, dy = path[k-1][1] - b
            const t = Math.min(1, Math.max(0, ((x-a)*dx + (y-b)*dy) / (dx*dx + dy*dy)))
            return (x-a-t*dx)**2 + (y-b-t*dy)**2 < 3.6**2
          }))) continue
      if (Math.abs(terrainHeight(x + 2, y) - terrainHeight(x - 2, y)) > 2.64 ||
          Math.abs(terrainHeight(x, y + 2) - terrainHeight(x, y - 2)) > 2.64) continue
      occupied.add(key)
      const h = (7 + 6.4 * seed()) * (1 - (z - 24) * 0.008)
      trees.push({ x, y, z, h, kind: z < 32 && h < 8.6 ? 2 : h > 8 ? 1 : 0 })
    }
  }
  trees.push(practiceTree)
  // Shade for passengers waiting across from the hospital and the coach bays.
  for (const x of [290, 301, 310, 322, 330, 374, 401]) {
    trees.push({ x, y: 126, z: 0, h: 5.6 + (x % 3) * 0.52, kind: 2 })
  }
  for (const [x, y] of [
    [290, 135],
    [290, 144],
    [290, 152],
    [300, 85],
    [307, 84],
    [318, 85],
    [373, 149],
    [373, 154],
    [348, 72],
    [354, 71],
    [364, 71],
    [397, 71],
    [408, 88],
    [410, 97],
    [412, 103],
    [416, 110],
    [415, 145],
    [417, 137],
  ]) {
    trees.push({ x, y, z: 0, h: 5 + (x % 4) * 0.65, kind: 2 })
  }
  return trees
}
export const trees = forest()
const groves = new Map<number, typeof trees>()
const key = (x: number, y: number) => Math.floor(x / 24) * 512 + Math.floor(y / 24)
for (const tree of trees) {
  for (const dx of [-11, 0, 11])
    for (const dy of [-11, 0, 11]) {
      const k = key(tree.x + dx, tree.y + dy)
      if (!groves.has(k)) groves.set(k, [])
      const group = groves.get(k)!
      if (group.at(-1) !== tree) group.push(tree)
    }
}
const empty: typeof trees = []
export const nearbyTrees = (x: number, y: number) => groves.get(key(x, y)) ?? empty

// Place guideposts by distance, on the outside of the bend. Keep every
// junction, paddock entrance and turning circle free, including the sight line.
export const guides: { x: number; y: number; c: number; s: number; side: number; chevron: boolean }[] = []
for (const path of throughRoads) {
  let distance = 0
  for (let i = 2; i < path.length - 2; i++) {
    const [x, y] = path[i],
      [a, b] = path[i - 1],
      [u, v] = path[i + 1]
    const len = Math.hypot(u - a, v - b)
    distance += Math.hypot(x - a, y - b)
    if (distance < 22 || (path === lanes.at(-1) && Math.abs(y - bridge.y) < 26)) continue
    const c = (u - a) / len,
      s = (v - b) / len
    const curve = (x - a) * (v - y) - (y - b) * (u - x)
    const side = curve > 0 ? -1 : 1
    const px = x - side * s * 4.98,
      py = y + side * c * 4.98
    if (
      obstruction(px, py, 1.1) ||
      ground(px, py) !== 0 ||
      insideField(px, py, 0.7) ||
      nearbyTrees(px, py).some((t) => Math.hypot(t.x - px, t.y - py) < 1.5) ||
      pads.some((p) => Math.hypot(p.x - px, p.y - py) < 11) ||
      lanes.some((l) => l !== path && l.some(([lx, ly]) => (lx - px) ** 2 + (ly - py) ** 2 < 36))
    )
      continue
    const chevron = (Math.abs(curve) * 8) / len ** 3 > 0.022 && Math.abs(y) > 60
    guides.push({ x: px, y: py, c, s, side, chevron })
    const w = chevron ? 0.31 : 0.085
    indexObstacle({ x: px, y: py, w, d: w, h: chevron ? 1.49 : 0.88 })
    distance = 0
  }
}
