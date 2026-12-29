import { mineSign } from './mine.ts'
import { inPowerClearing, powerFootings } from './powerGrid.ts'
import { northWoods, ridge as foxRidge } from './northWoods.ts'
import { blocks, houses, homes, inCabinClearing, cabinMast, dipBars, mailbox, pullUpBar, porchSwing, weddingArch, weddingChairs, turnoff, shopFront, flues, ridge, overhang, riverside, hospitalGarden, gardenGate } from './district.ts'
import { freightPad, freightSolids, freightHeight, tunnel, underPortal } from './blackwood.ts'
import { footpaths, backPaths, yardTracks } from './paths.ts'
import { watch, towerHeight, washroom } from './lookout.ts'
import { tankDeck, yardTowers } from './yardTowers.ts'
import { gallery } from './reservoir.ts'
import { bays, suv, vehicleDeck } from './motorPool.ts'
export { bays }
import { practiceDecks, rigging, crossing, span } from './gym.ts'
import { riverbed } from './riverbed.ts'
import { cabinTank, fuelTank, fuelDeck, fuelSolids } from './hose.ts'
import { forecourtSolids, paving, pumpRoof } from './fillingStation.ts'
import { pavementHeight } from './roadSurface.ts'
import { bridge, eastReturn, lanes, throughRoads, turnouts, westReturn } from './roadSurvey.ts'
export { bridge, lanes, throughRoads, turnouts, roadStart, roadEnd, track } from './roadSurvey.ts'
import type { Parking } from './parking.ts'
import type { Site, SolidVisitor } from './region.ts'
import { cargo, deliveries, timberY, lines, schoolLines, ladderSolids } from './access.ts'
// Metres, positive z up. Scenery and contacts share the same survey.

import { boundary, bank, creek, terrainHeight as surveyHeight, lookout } from './relief.ts'
import { ridgeHeight } from './practiceRidge.ts'
import { east, landing, mouth, sink } from './canyon.ts'
import { campSolids, campRoof, campUpgrades, flyHeight, picnicSites } from './camp.ts'
import { timberSolids, timberFloor, timberClearing, oldGrowth } from './lostTimber.ts'
import { bridgeSurface } from './footbridge.ts'
import { relicHeight } from './oldCrossings.ts'
import { sawdustHeight } from './sawdust.ts'
import { besideTrack, canyonForest } from './canyonForest.ts'
import { granite } from './granite.ts'
import { pitches } from './cliffRoutes.ts'
import { cottages, dam, lakeDocks, lakePad, lakePads, southPad, moorings, cottagePorch, upstream, waterLevel, walks, west } from './lake.ts'
import { exteriorFixtures } from './buildings/fixtures.ts'
import { cabinDrip, cabinOverhead, eaves, roofHeight } from './buildings/roofHeight.ts'
import { buildings } from './buildings/inventory.ts'
export { boundary, bank, creek, dam, west, east }
export const canyonRock = granite(randomStream(715))

export const terrainHeight = surveyHeight
export function soilUnder(p: { parking?: Parking }) {
  return p.parking?.training ? ridgeHeight : naturalGround
}

// Solid terrain along a camera sightline, including the climbable faces.
export function rockHeight(x: number, y: number) {
  const base = terrainHeight(x, y)
  return x < mouth ? base : canyonRock.height(x, y, base)
}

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

export { blocks, houses }
// The pavement remains open below the shop awnings. Reaching hands,
// boots above the pavement and the mesh all use the same pitched plane.
export { shopFront }
export const shopCover = { back: 3.3, lip: 2.92, fascia: 0.28 }
export function canopyPlan(b: (typeof blocks)[number]) {
  const direction = b.y < 121 ? 1 : -1
  const front = b.y + (direction * b.d) / 2
  const inn = b.use === 'hotel'
  const depth = inn ? 2.54 : 1.84
  // Leave the last bay open when the fire ladder comes down the
  // shopfront. Its rungs must be clear from roof to pavement.
  const ladder = lines.find((l) => l.ladder && Math.abs(l.x - b.x) < b.w / 2 && Math.abs(l.y - front) < 0.84)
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
    postY: front + direction * (depth - 0.24),
    posts: inn ? [b.x - width/2 + .34, b.x + width/2 - .34] : [],
  }
}
const market = blocks.find((b) => b.use === 'produce')!
export const produceStand = {
  left: market.x - market.w / 2 + 1,
  front: market.y + market.d / 2 + 0.2,
  count: 3,
  width: 0.73,
  depth: 0.82,
  spacing: 0.77,
}
const rowWidth = produceStand.width + (produceStand.count - 1) * produceStand.spacing
const awnings = [...blocks.filter((b) => b.use !== 'station' && b.use !== 'depot').map(canopyPlan), pumpRoof]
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
export function coverAt(x: number, y: number, training = false, parking?: Parking) {
  if (parking?.upgrades.shelter && Math.abs(x - campRoof.x) <= campRoof.width / 2 &&
      y >= campRoof.front && y <= campRoof.front + campRoof.depth) return campRoof
  if (training) return Math.abs(y - span.y) <= span.d + 1e-7 && Math.abs(x - span.x) <= span.w ? crossing : undefined
  for (const b of inTown(x, y) ? awnings : verandas) {
    if (Math.abs(x - b.x) > b.width / 2) continue
    const d = (y - b.front) * b.direction
    if (d > 0 && d <= b.depth + 1e-8) return b
  }
}

export function coverHeight(x: number, y: number, training = false, parking?: Parking) {
  const b = coverAt(x, y, training, parking)
  return b ? b.back - ((b.back - b.lip) * Math.abs(y - b.front)) / b.depth : 0
}

export const townGreen: Site = { x: 363, y: 94, z: 0, name: 'Town green', surface: 'grass', corners: true }
export const pads: Site[] = [
  { x: 0, y: 0, z: 0, name: 'Riverside' },
  { x: 6, y: -76, z: 0, name: 'Mill yard', surface: 'gravel' },
  { x: 93, y: 22, z: 0, name: 'East field', surface: 'grass' },
  lookout,
  { x: 18, y: 111, z: 0, name: 'Stockyard', surface: 'grass' },
  townGreen,
  { x: -677, y: 54, z: 0, name: 'Dam works', surface: 'gravel', corners: true },
  { x: 32, y: -495, z: 0, name: 'Logging camp', surface: 'gravel' },
  { x: 12, y: 503, z: 0, name: 'South muster', surface: 'grass' },
  { x: 612, y: 68, z: 0, name: 'Canyon camp', surface: 'grass' },
  lakePad,
  freightPad,
  landing,
  southPad,
  ...northWoods,
]
const inYards = (x:number,y:number) =>
  (Math.abs(x-turnoff.x)<9 && Math.abs(y-turnoff.y)<9) ||
  y>14 && y<137 && (x< -16 && x> -142 || x>35 && x<61 || x>601 && x<620) || (x>265 && x<415 && y>85 && y<170)
// The two farm kitchens have a lower return roof off the main range.
const kitchens = homes.filter(l=>l.id==='farmhouse').map(l=>({
  x:l.x-7.5, y:l.y+0.85, w:2.75,d:3.4,h:3.25,
}))
// The hospital's outer spans use wall brackets to keep the ambulance
// bay clear. The renderer, walking and climbing share the remaining posts.
export function verandaPosts(x: number, w: number, use: string, direction = 1) {
  const supports = use === 'surgery' ? [1, 2] : [0, 1, 2, 3]
  return supports.map((i) => x - w / 2 + (w * i) / 3 + direction * 0.06)
}

export { porchDoor } from './buildings/glazing.ts'
export const doorCap = { height: 2.41, depth: 0.34, width: 1.78 }

export const clinicCover = { width: 6, depth: 2.9, thickness: 0.18, post: 2.8 }
const verandas = houses
  .filter((b) => b.use !== 'sawmill')
  .map(({ x, y, d, w, h, use, direction }) => {
    const lip = h - porch.drop
    return {
      x,
      direction,
      depth: porch.lip - porch.eave,
      front: y + direction * (d / 2 + porch.eave),
      width: w + 0.64,
      back: lip + 0.28,
      lip,
      clearance: h - porch.beam,
      posts: verandaPosts(x, w, use, direction),
    }
  })
const surgery = riverside.surgery
const portico = {
  x: surgery.x,
  direction: surgery.direction,
  front: surgery.y + surgery.direction * (surgery.d / 2 + porch.lip),
  width: clinicCover.width,
  depth: clinicCover.depth,
  back: surgery.h - porch.drop,
  lip: surgery.h - porch.drop,
  clearance: surgery.h - porch.drop - clinicCover.thickness,
  posts: [-1, 1].map(side => surgery.x + side * clinicCover.post + surgery.direction * 0.08),
}
verandas.push(portico)
export const hipWidth = (use: string, w: number) =>
  ['cottage', 'orchard', 'bunkhouse', 'ferryman', 'mess'].includes(use) ? w * 0.31 : 0
export const fences = [
  // Timber rails divide the household plots from the delivery drives.
  [270,135,4,2.4,0], [271,135,7,0,2.4],
  [291,131,2,2.05,0], [298.6,131,4,2.25,0], [307.6,131,6,0,2.4],
  [289,154,3,2.35,0], [306,154,3,2.35,0],
  [395,108,1,2.55,0], [403,109,4,2.45,0],
  [309,87,4,2.4,0], [318.6,87,3,0,2.35],
  [368,134,5,0,2.53],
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
  [-17, 460, 16, 2.52, 0],
  [-17, 460, 22, 0, 2.6],
  [-17, 517.2, 16, 2.6, 0],
  [23.32, 460, 10, 0, 2.6],
  [58, 56, 14, 2.65, 0], [100, 56, 2, 2.4, 0],
  [-108, 75, 10, 2.6, 0],
  [-62, 71, 10, 2.4, 0],
  // Continue both rear corners to the lane, leaving the back walk open.
  [hospitalGarden.left, hospitalGarden.back, 3, 0, hospitalGarden.depth / 3],
  [hospitalGarden.right, hospitalGarden.back, 3, 0, hospitalGarden.depth / 3],
  [hospitalGarden.left, gardenGate[1], 4, (surgery.w - hospitalGarden.opening) / 8, 0],
  [gardenGate[0] + hospitalGarden.opening / 2, gardenGate[1], 4, (surgery.w - hospitalGarden.opening) / 8, 0],
] as const
// Each staggered row supports boots across the seams between adjacent logs.
// The sawn ends vary a little in x, so use their mean length for footing.
export const logRadius = 0.33, logHalfLength = 4.52
export const timberRows = Array.from({ length: 4 }, (_, row) => {
  const count = 10 - row, z = 0.35 + 0.586 * row
  return { count, z, d: count * logRadius, h: z + logRadius }
})

// Half extents for towers, machinery and stacked stock.
export const signalMast = { use: 'windsock', x: 11, y: -6, w: 0.15, d: 0.15, h: 5.6 }
export const fixtures: (typeof signalMast | (typeof yardTowers)[number])[] = [
  signalMast,
  { use: 'bowser', ...fuelTank },
  ...yardTowers,
  { use: 'cyclone', x: -42, y: -75, w: 2.3, d: 2.3, h: 13 },
  { use: 'timber', x: -18, y: -92, w: 5, d: 3.5, h: 2.8 },
  { use: 'timber', x: -32, y: -90, w: 5, d: 3.5, h: 2.8 },
  { use: 'lookout', x:watch.x, y:watch.y, w:watch.half, d:watch.depth, h:watch.deck+watch.eaves+watch.rise },
  { use: 'timber', x: 9, y: -514, w: 5, d: 3.5, h: 2.8 },
  { use: 'timber', x: 22, y: -515, w: 5, d: 3.5, h: 2.8 },
  { use: 'floodlight', x: 13, y: 2.4, w: 0.4, d: 0.4, h: 4 },
]
export const timberPiles = fixtures.filter(b => b.use === 'timber')
export const campStack = timberPiles.find(b => b.x === 22)!
export const millStack = timberPiles.find(b => b.x === -18)!
const stock = timberRows.map((_, i) => timberRows.slice(0, i + 1))
function logStock(b: object, parking?: Parking | null) {
  return b === campStack && parking?.campRows ? stock[parking.campRows - 1] : timberRows
}

// A pilot saved on the dirt under the logs needs room for both boots.
// Keep their position where possible, moving in to the last full log
// if they were underneath one of the narrow outer rows.
export function timberFooting(x: number, y: number, parking?: Parking) {
  for (const b of timberPiles) {
    if (Math.abs(x - b.x) > logHalfLength || Math.abs(y - b.y) > timberRows[0].d) continue
    const top = logStock(b, parking).at(-1)!
    const w = logHalfLength - logRadius, d = top.d - logRadius
    return {
      x: Math.max(b.x - w, Math.min(b.x + w, x)),
      y: Math.max(b.y - d, Math.min(b.y + d, y)),
      z: top.h,
    }
  }
}

// Twin penstocks emerge from the hillside above the turbine hall.
export const penstock = Array.from({ length: 17 }, (_, i) => {
  const t = i / 16
  return { x: -689 + 31 * t, y: 24 + 18 * t, w: 2, d: 2, h: 6.6 - 3.3 * t }
})
// Gate positions follow the farm tracks. Leave the headlands and a clear
// run from each gate for the tractor. Low crops are soft underfoot.
export const fields = [
  [-100, -132, 40, 25, 'hay'],
  [-57, -132, 48, 25, { crop: 'cabbage', gateY: -109 }],
  [47, -131, 60, 28, 'hay'],
  [56, 62, 27, 32, 'hay'],
  [86, 62, 32, 32, { crop: 'pumpkin', gateX: 98 }],
  [-114, 80, 63, 27, { apple: 'red', gateX: -103, bins: [[-100, 81.2], [-98.65, 81.2], [-106, 91.2]] }],
  [-109, 110, 60, 18, 'hay'],
  [63, 99, 43, 19, { crop: 'cabbage', gateY: 111 }],
  [-282, 83, 74, 45, { apple: 'green', gateX: -261, bins: [[-264.6, 84.1], [-258, 103.4]] }],
  [-203, 78, 64, 51, 'hay'],
  [136, 74, 69, 37, { apple: 'gold', gateX: 180, bins: [[183.4, 75.2], [177, 94.8], [183, 109.5]] }],
  [139, 114, 68, 39, 'hay'],
  [-94, 257, 70, 60, 'hay'],
  [58, 322, 56, 71, { crop: 'squash', gateY: 357 }],
  [-81, 408, 59, 64, 'hay'],
] as const

export const orchards = fields.flatMap(([x, y, w, d, use]) =>
  typeof use === 'object' && 'apple' in use ? [{ x, y, w, d, ...use }] : [],
)
export const appleBins = orchards.flatMap(({ apple, bins }) =>
  bins.map(([x, y]) => ({ x, y, w: 0.595, d: 0.47, h: 0.74, deck: true, apple })),
)

// Rows run down to the headland. Each side of the picking lane is
// planted separately, leaving room to bring a vehicle through the gate.
const appleTrees = orchards.flatMap(({ x, y, w, d, gateX, apple }) => {
  const random = randomStream(1251 + x * 31 + y * 73)
  const trees = []
  const count = Math.round((d - 3.8) / 4.6)
  for (const [start, end] of [[x, gateX - 1.5], [gateX + 1.5, x + w]]) {
    const rows = Math.round((end - start) / 5.4)
    for (let i = 0; i < rows; i++) {
      const u = start + (i + 0.5) * (end - start) / rows
      const shift = (random() - 0.5) * 0.86
      for (let j = 0; j < count; j++) {
        if (random() < 0.046) continue
        const v = y + 1.9 + (j + 0.5) * (d - 3.8) / count
        const h = 2.85 + random() * 0.53
        const radius = h * 0.44
        trees.push({
          x: u + (random() - 0.5) * 0.32, y: v + shift + (random() - 0.5) * 0.37,
          w: radius, d: radius, h, orchard: true as const, apple,
        })
      }
    }
  }
  return trees
})
export type AppleTree = (typeof appleTrees)[number]

const cropRandom = randomStream(9342)
const bales = fields.flatMap(([x, y, w, d, use]) => {
  const crop = []
  if (use === 'hay')
    for (let b = 1.4; b < d - 1; b += 3.6)
      for (let a = 3 + cropRandom() * 6; a < w - 3; a += 13 + cropRandom() * 5)
        crop.push({ x: x + a, y: y + b, w: 0.75, d: 0.7, h: 1.53, orchard: false as const })
  return crop
})
export const crops = [...bales, ...appleTrees]

// Spacing along a row, distance between rows and the unplanted half-width
// of the lane. The surface atlas and the foliage share the planting plan.
const planting = {
  cabbage: { spacing: 0.99, pitch: 1.22, verge: 1.65 },
  pumpkin: { spacing: 1.79, pitch: 2.06, verge: 2.25 },
  squash: { spacing: 2.22, pitch: 2.48, verge: 2.25 },
}
export const vegetables = fields.flatMap(([x, y, w, d, use]) => {
  if (typeof use === 'string' || 'apple' in use) return []
  const random = randomStream(341 + x * 23 + y * 73)
  const north = 'gateX' in use
  const gate = north ? use.gateX - x : use.gateY - y
  const span = north ? w : d, length = north ? d : w
  const { crop } = use
  const cabbage = crop === 'cabbage'
  const { spacing, pitch, verge } = planting[crop]
  const plants = []
  for (const [start, end] of [[1.6, gate - verge], [gate + verge, span - 1.6]]) {
    const count = Math.round((end - start) / spacing)
    if (count < 1) continue
    let row = 0
    for (let v = 2.4; v < length - 2.4; v += pitch) {
      // Narrow picking walks between groups, with a few short or missed rows.
      const first = random() < 0.14 ? Math.floor(count * random() * 0.45) : 0
      const phase = random() * 2 * Math.PI
      for (let i = first; i < count; i++) {
        if (random() < (cabbage ? 0.05 : 0.09)) continue
        const u = start + (end - start) * (i + 0.36 + random() * 0.28) / count
        const t = v + pitch * (0.084 * Math.sin(phase + u * 0.44) + 0.14 * (random() - 0.5))
        const size = 0.83 + 0.12 * Math.sin(u * 0.52 + v * 0.33) + 0.26 * random()
        plants.push({ x: x + (north ? u : t), y: y + (north ? t : u), crop, size })
      }
      if (++row % (cabbage ? 5 : 6) === 0) v += cabbage ? 0.78 : 1.36
    }
  }
  return plants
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

export const skiff = { id:'dispatchBoat' as const, name:'Riverside skiff', x: 3.46, y: -17.7, w: 0.85, d: 2.38, h: 0.11 }
// From the tent clearing, a footpath leads to a narrow fishing pier.
// Keep the channel and the opposite bank completely open.
export const fishingPier = {
  left: 626.88, right: 629.12, end: -8.32, shore: 1.85, height: .22,
  sides: [627,629], rows: [-8,-4.78,-1.56,1.56], radius:.116, cap:.62,
}

export function pierAt(x: number, y: number, margin = 0) {
  if (upstream(x))
    return lakeDocks.find((d) =>
      x >= d.left - margin && x <= d.right + margin &&
      y >= Math.min(d.shore, d.end) - margin && y <= Math.max(d.shore, d.end) + margin)
  const deck = x > 320 ? fishingPier : jettyDeck
  if (
    x >= deck.left - margin &&
    x <= deck.right + margin &&
    y >= Math.min(deck.shore, deck.end) - margin &&
    y <= Math.max(deck.shore, deck.end) + margin
  )
    return deck
}

const obstacles = [
  ...timberSolids,
  mineSign,
  ...forecourtSolids,
  ...[jettyDeck, fishingPier, ...lakeDocks].flatMap(({ sides, rows, radius, cap }) =>
    sides.flatMap((x) =>
      rows.map((y) => ({ x, y, w: radius, d: radius, h: cap, pillar: true, walkOnly: true })),
    ),
  ),
  ...[-1,1].map(side=>({x:bridge.x+side*2.89,y:bridge.y,w:.09,d:bridge.length/2,h:bridge.height+.67})),
  ...[-1,1].flatMap(end=>[-1,1].map(side=>({
    x:bridge.x+side*2.89,y:bridge.y+end*bridge.length/2,w:.15,d:.19,h:bridge.height+.982,
  }))),
  ...cargo,
  ...lines.flatMap(ladderSolids),
  ...schoolLines.flatMap(ladderSolids).map(b => ({ ...b, training: true })),
  ...campSolids,
  ...campUpgrades,
  ...powerFootings,
  ...picnicSites,
  ...practiceDecks.map(b=>({...b,training:true})),
  ...pitches.map(p => ({
    x: p.x, y: p.y + p.normal, w: p.w, d: 1, h: p.bottom + p.height, deck: true,
  })),
  ...freightSolids,
  ...rigging.map(b=>({...b,training:true})),
  ...crops,
  ...appleBins,
  { x: -6.6, y: -78.1, w: 1.4, d: 2.32, h: 1.35, deck: true },
  { x: -6.8, y: timberY, w: 1.4, d: 1.3, h: 1.65, deck: true },
  {
    x: portico.x,
    y: portico.front + portico.direction * portico.depth / 2,
    w: portico.width / 2,
    d: portico.depth / 2,
    h: portico.lip,
    canopy: true,
  },
  ...portico.posts.map((x) => ({
    x,
    y: portico.front + portico.direction * (portico.depth - 0.22),
    w: 0.08,
    d: 0.08,
    h: portico.lip,
    pillar: true,
  })),
  ...penstock.map(b => ({ ...b, deck: true })),
  ...gallery.map(l=>({x:l.x,y:l.y,w:2.9,d:2,h:l.z+4.06})),
  ...[-1,1].flatMap(s=>[
    {x:dam.x+s*2.2,y:dam.y,w:.09,d:30,h:dam.crest+.98},
    ...[-1,1].map(t=>({x:dam.x+s*1.48,y:dam.y+t*28,w:.62,d:.17,h:dam.crest+2.5})),
  ]),
  ...bays.map(bay => ({ bay, x:bay.x, y:bay.y, w:bay.length/2,d:bay.width,h:bay.height, training: bay.training })),
  ...deliveries.map(([x, y]) => ({ x: x + 2, y: y + 0.55, w: 2, d: 0.55, h: 0.95, deck: true })),
  mailbox,
  ...[-1, 1].flatMap(s => [
    { upgrade: 'gym' as const, x: pullUpBar.x + s * pullUpBar.half, y: pullUpBar.y, w: .085, d: .085, h: pullUpBar.z + pullUpBar.height + .14 },
    { upgrade: 'gym' as const, x: dipBars.x + s * dipBars.half, y: dipBars.y, w: .045, d: .94, h: dipBars.z + dipBars.height + .04 },
  ]),
  ...[-1, 1].map(side => ({ upgrade: 'ceremony' as const, x: weddingArch.x + side * weddingArch.half, y: weddingArch.y, w: .1, d: .1, h: 3.1 })),
  ...weddingChairs.map(chair => ({ upgrade: 'ceremony' as const, ...chair, w: .28, d: .26, h: .91 })),
  { ...porchSwing, upgrade: 'swing' as const },
  { ...cabinTank, upgrade: 'helipad' as const, use: 'bowser' },
  { ...cabinMast, upgrade: 'helipad' as const },
  ...flues,
  ...fixtures,
  ...yardTowers.map(tower => tower.landing),
  ...houses
    .filter((b) => b.use !== 'sawmill')
    .flatMap(({ x, y, w, d, h, use, direction }) => {
      const front = y + direction * d / 2
      const fixtures = verandaPosts(x, w, use, direction).map((u) => ({
        x: u,
        y: front + direction * porch.post,
        w: 0.06,
        d: 0.06,
        h: h - porch.drop,
        pillar: true,
        deck: false,
      }))
      const display = porchDisplay(use)
      if (display === 'crates')
        fixtures.push({ x: x + direction * (1.61 - w / 2), y: front + direction * 0.58, w: 1.28, d: 0.43, h: 0.86, pillar: false, deck: true })
      if (display === 'bench')
        fixtures.push({ x: x + direction * (1.96 - w / 2), y: front + direction * 0.62, w: 1.45, d: 0.27, h: 1, pillar: false, deck: true })
      return fixtures
    }),
  ...awnings.flatMap((b) =>
    b.posts.map((x) => ({ x, y: b.postY, w: 0.13, d: 0.13, h: b.clearance, pillar: true })),
  ),
  {
    x: produceStand.left + rowWidth / 2,
    y: produceStand.front + produceStand.depth / 2,
    w: rowWidth / 2,
    d: produceStand.depth / 2,
    h: 0.92,
    deck: true,
  },
  ...houses
    .filter((b) => hipWidth(b.use, b.w) || b.use === 'bakery')
    .map((b) => ({
      x: b.x - 0.3 * b.w + 0.31,
      y: b.y,
      w: 0.4,
      d: 0.42,
      h: b.h + (b.use === 'bakery' ? 2 : 0.99),
      deck: true,
    })),
  ...[
    [-27, 107],
    [-13, 511],
  ].map(([x, y]) => ({ x, y, w: 2, d: 0.61, h: 0.78, deck: true })),
  // The outboard sets the aircraft clearance. Boots meet the thwarts.
  { ...skiff, seat: -1 + 0.475 },
  ...moorings.map(b => ({ ...b, seat: dam.pool + 0.475 })),
  ...[...cottages, ...homes].flatMap(exteriorFixtures),
  ...[312,335,351].map((x) => ({
    x,
    y: 128,
    w: 0.22,
    d: 0.22,
    h: 5.22,
    pillar: true,
  })),
  ...fences.map(([x, y, n, dx, dy]) => ({
    fence: true,
    x: x + (n * dx) / 2,
    y: y + (n * dy) / 2,
    w: Math.abs(n * dx) / 2 + 0.08,
    d: Math.abs(n * dy) / 2 + 0.08,
    h: 1.1,
  })),
]

// Index the contact envelopes once. A disc sweep only tests its own patch.
type Obstacle = (typeof obstacles)[number] & { bay?: (typeof bays)[number]; training?: boolean; seat?: number }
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

// The underside of any cabin eaves within a shoulder's width.
export function eavesAbove(x: number, y: number) {
  if (!upstream(x) && !inYards(x, y)) return
  for (const l of upstream(x) ? cottages : homes) {
    if (l.id !== 'cabin') continue
    const under = cabinOverhead(x - l.x, y - l.y)
    if (under !== undefined) return l.z + under
  }
}

// The deck survey includes overhangs. At shoulder height use the walls
// underneath, leaving verandas, open spans and the space between posts free.
export function nearbySolids(x: number, y: number, visit: SolidVisitor, parking: Parking, z = 0) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  if (local)
    for (const b of local) {
      if (!!b.training !== parking.training || ('upgrade' in b && b.upgrade && !parking.upgrades[b.upgrade])) continue
      if ('canopy' in b || ('pillar' in b && b.pillar)) continue
      if ('use' in b && b.use === 'timber') {
        for (const row of logStock(b, parking)) visit(b.x, b.y, logHalfLength, row.d, row.h)
      } else if ('use' in b && b.use === 'bowser') {
        fuelSolids(y, visit, 'upgrade' in b)
      } else if ('use' in b && b.use === 'water') {
        visit(b.x, b.y, tankDeck.half, tankDeck.half, tankDeck.top)
        visit(b.x, b.y, 2.8, 2.8, b.h)
      } else if (b.bay) {
        if (parking.mask & (1 << b.bay.index)) continue
        const base = b.bay.tray ? 0.01 : 0.007
        visit(b.x, b.y, b.w, b.bay.width, base + vehicleDeck(b.bay, b.bay.c*(x - b.x), b.bay.c*(y - b.y)))
      } else visit(b.x, b.y, b.w, b.d, b.seat ?? b.h)
    }
  if (parking.training) return
  if (upstream(x) || inYards(x,y)) for (const l of upstream(x) ? cottages : homes) {
    if (Math.abs(x - l.x) > 10 || Math.abs(y - l.y) > 10) continue
    const b = buildings[l.id]
    visit(l.x, l.y, b.width / 2, b.depth / 2, l.z + b.eaves)
    // Off the ground the head is level with a cabin's eaves. Hold the body
    // outside them until the boots are above the edge.
    if (l.id === 'cabin' && z > l.z + 0.5)
      visit(l.x, l.y, b.width / 2 + eaves, b.depth / 2 + eaves, l.z + cabinDrip)
  }
  if (inYards(x,y)) for (const k of kitchens)
    if (Math.abs(k.x-x)<5 && Math.abs(k.y-y)<6) visit(k.x,k.y,k.w,k.d,k.h)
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
    const base = d.z + d.lift
    visit(d.x, d.y, 2.135, .897, base + suv.bonnet, d.c, d.s)
    const centre = (suv.back + suv.front) / 2
    visit(d.x + centre * d.c, d.y + centre * d.s, (suv.front - suv.back) / 2, suv.halfWidth, base + suv.roof, d.c, d.s)
  }
}

// Keep the swinging limbs clear of a wall or upright while passing it.
// Express the contact planes in the same local frame as the pilot rig.
export type ContactPlane = { x: number; y: number; gap: number; top?: number }
export function nearbyPost(x: number, y: number, z: number, training = false) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  if (!local) return
  let nearest: Obstacle | undefined,
    limit = 1.4 ** 2
  for (const b of local) {
    if (b.training && !training) continue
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
    const front = b.front - b.direction * porch.eave
    const depth = (y - front) * b.direction
    if (b === portico || depth < 0 || depth > 1.3) continue
    const side = b.width / 2 - 0.32
    const end = b.x + (x < b.x ? -side : side)
    if (Math.abs(end - x) <= 1.3) return { x: end, y: front + b.direction * porch.glass }
  }
}

type Passage = { post?: ContactPlane; wall?: ContactPlane; opposite?: ContactPlane }

export function passage(x: number, y: number, z: number, yaw: number, training = false): Passage | undefined {
  if (z > 2) return
  let wall: ContactPlane | undefined
  const b = nearbyPost(x, y, z, training)
  let post: ContactPlane | undefined
  if (b) {
    const dx = b.x - x,
      dy = b.y - y
    const angle = Math.atan2(dy, dx) - yaw
    post = { x: Math.cos(angle), y: Math.sin(angle), gap: Math.hypot(dx, dy) - (b.w + 0.112), top: b.h - z }
  }
  if (inTown(x, y)) {
    const b = coverAt(x, y)
    if (b && b !== pumpRoof) {
      const gap = Math.abs(y - b.front) - displayDepth(x, b.front, 0.18) - 0.099
      if (gap < 1.03) wall = { x: -b.direction * Math.sin(yaw), y: -b.direction * Math.cos(yaw), gap }
    }
  } else
    for (const b of verandas) {
      // Use the closest point on the actual facade when coming
      // around a corner. The post is a separate, narrower constraint.
      const dx = Math.abs(b.x - x) - b.width / 2
      const dy = (y - b.front) * b.direction + porch.eave
      if (dx > 0.88 || dy < 0 || dy > 2.0 || b === portico) continue
      // A hand can brush the end of the roof during a drop.
      if (dx > 0 && dy > porch.eave && z > b.lip - 1.85 && z < b.lip - 0.35) {
        const sign = Math.sign(b.x - x)
        post = { x: sign * Math.cos(yaw), y: -sign * Math.sin(yaw), gap: dx - 0.094 }
      } else {
        const end = Math.max(0, dx + 0.32)
        const d = Math.hypot(end, dy)
        if (d > 1.2) continue
        const angle = Math.atan2(-dy * b.direction, b.x > x ? end : -end) - yaw
        wall = { x: Math.cos(angle), y: Math.sin(angle), gap: d - porch.glass - 0.102 }
      }
      break
    }
  if (post || wall) return { post, wall }
}

// Passing null queries fixed scenery only. Vehicles then resolve contact
// with one another using their oriented bodies and relative velocities.
export function obstruction(x: number, y: number, margin = 0, parking?: Parking | null, upgrades = parking?.upgrades) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  let h = 0
  if (local)
    for (const b of local) {
      if (!!b.training !== !!parking?.training || ('upgrade' in b && b.upgrade && !upgrades?.[b.upgrade])) continue
      // The low mooring caps constrain individual limbs. The jetty
      // deck already supplies the aircraft's broad contact surface.
      if ('walkOnly' in b && b.walkOnly) continue
      // The aircraft sweeps the roof. A car fits underneath it.
      if (parking === null && 'driveThrough' in b) continue
      if (b.bay && (parking === null || (parking && parking.mask & (1 << b.bay.index)))) continue
      if (Math.abs(x - b.x) < b.w + margin && Math.abs(y - b.y) < b.d + margin) {
        const top = b === campStack && parking && parking.campRows < 4 ? logStock(b, parking).at(-1)!.h : b.h
        h = Math.max(h, top)
      }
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

// Vertical ray against the same pitched and rolled local decks as
// roadFrame. The SUV's roof spans both rows and the cargo compartment.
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
  // At rest the two open doors project different distances behind
  // the bumper. Leave the gap between them clear for loading.
  if (d.cargoOpen && u < -1.7) {
    const back = -(u + a * (pivot + 1.08)) - 2.148
    const side = v + b * (pivot + 1.08)
    if (back > -margin && back < (side > 0 ? .82 : .39) + margin) {
      const edge = suv.tailHinge - .19 * back - .035
      if (Math.abs(Math.abs(side) - edge) < margin + .042) return base + 1.795 * scale
      if (side > .5 - margin && side < .88 + margin && back > .06 - margin)
        return base + 1.518 * scale
    }
  }
  const roof = suv.roof
  const along = u + a * (pivot + roof)
  if (
    along >= suv.back - margin &&
    along <= suv.front + margin &&
    Math.abs(v + b * (pivot + roof)) <= suv.halfWidth + margin
  )
    return base + roof * scale
  const height = suv.bonnet
  if (
    Math.abs(u + a * (pivot + height)) > 2.135 + margin ||
    Math.abs(v + b * (pivot + height)) > 0.897 + margin
  )
    return 0
  return base + height * scale
}

// The broad aircraft envelopes include mirrors and the empty space over
// a car roof. On foot the pilot can land on the individual decks.
// Match the local axes, camber and roof panels in vehicles.ts and life.ts.
export function deckHeight(
  x: number,
  y: number,
  margin = 0,
  includeBarriers: boolean | 'body' | 'ball' = false,
  parking?: Parking,
) {
  const local = bins.get(Math.floor(x / 24) * 512 + Math.floor(y / 24))
  // A tennis ball fits under a truck and between individual timber
  // rails. Its flight tests those surfaces directly in ballContact.
  const ball = includeBarriers === 'ball'
  let z = !ball && parking?.truck ? pickupDeck(parking.truck, x, y, margin) : 0
  if (local)
    for (const b of local) {
      if (!!b.training !== !!parking?.training || ('upgrade' in b && b.upgrade && !parking?.upgrades[b.upgrade])) continue
      const a = x - b.x,
        lateral = y - b.y
      // A drop off a vehicle has to clear its deck. Even when that
      // margin goes to zero the shoulders still have to pass a post.
      if (includeBarriers === 'body' && 'pillar' in b && b.pillar) {
        if (a * a + lateral * lateral < (0.54 + b.w) ** 2) z = Math.max(z, b.h)
        continue
      }
      if (Math.abs(a) > b.w + margin || Math.abs(lateral) > b.d + margin) continue
      if (ball && (b.bay || 'fence' in b)) continue
      if ('canopy' in b) continue
      if ('rise' in b && typeof b.rise === 'number') {
        z=Math.max(z,b.h-b.rise*Math.abs(a)/b.w)
        continue
      }
      if ('fly' in b) {
        z=Math.max(z,flyHeight(b,a,lateral))
        continue
      }
      if ('use' in b && b.use === 'timber') {
        if (Math.abs(a) <= logHalfLength + margin)
          for (const row of logStock(b, parking))
            if (Math.abs(lateral) <= row.d + margin) z = Math.max(z, row.h)
      } else if (b.bay) {
        const bay = b.bay
        if (parking && parking.mask & (1 << bay.index)) continue
        if (Math.abs(lateral) <= bay.width + margin)
          z = Math.max(
            z,
            vehicleDeck(bay, a*bay.c, lateral*bay.c) + (bay.tray ? 0.01 : 0.007),
          )
      } else if ('orchard' in b) {
        // The low branches stop a walker, but leave the corners of the
        // aircraft's clearance box open for cutting between rows.
        if (!b.orchard) z = Math.max(z, 0.75 + Math.sqrt(Math.max(0.18, 0.76 ** 2 - a * a)))
        else if (includeBarriers && a * a + lateral * lateral < (b.w + margin) ** 2) z = Math.max(z, b.h)
      } else if ('use' in b && b.use === 'bowser') {
        z = Math.max(z, fuelDeck(x, y, margin, 'upgrade' in b))
      } else if (b.seat !== undefined) {
        // Zero means no deck. The river boat sits below the airfield datum.
        z = z ? Math.max(z, b.seat) : b.seat
      } else if ('use' in b && (b.use === 'grain' || b.use === 'bin' || b.use === 'cyclone' || b.use === 'water')) {
        const r = Math.hypot(a, lateral)
        if (b.use === 'water' && r > 2.8 + margin) {
          if (Math.max(Math.abs(a), Math.abs(lateral)) <= tankDeck.half + margin) z = Math.max(z, tankDeck.top)
          continue
        }
        const drop = b.use === 'water' ? 0.87 * (r - 0.41) / 2.53 : (r - 0.29) / (b.w - 0.17)
        z = Math.max(z, b.h - Math.max(0, Math.min(1, drop)))
      } else if ('use' in b && b.use === 'lookout') {
        z = Math.max(z, towerHeight(x, y, Infinity))
      } else if (includeBarriers || ('deck' in b && b.deck) || cargo.includes(b)) z = Math.max(z, b.h)
    }
  if (!ball && parking?.mask)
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
  if (underPortal(x, y)) return pavementHeight(x, y, stride)
  return ground(x, y) || pavementHeight(x, y, stride)
}

export function walkingHeight(x: number, y: number, fromZ: number, parking?: Parking, stride = 0, ballRadius = 0) {
  const deck = deckHeight(x, y, ballRadius, ballRadius ? 'ball' : false, parking)
  if (parking?.training) {
    const canopy = coverHeight(x, y, true)
    return (fromZ >= canopy - 0.28 && canopy) || deck || ridgeHeight(x, y)
  }
  // Furniture and stock can sit under a veranda or a roof overhang.
  // Coming from above, the higher surface still catches the pilot.
  const floor = ground(x, y, fromZ, parking?.washedOut) || pavementHeight(x, y, stride)
  const base = beach(x, y, deck ? Math.max(deck, floor) : floor)
  if (parking?.upgrades.shelter && fromZ >= campRoof.lip - .28 && Math.abs(x - campRoof.x) <= campRoof.width / 2) {
    const roof = coverHeight(x, y, false, parking)
    if (roof && fromZ >= roof - .28) return Math.max(base, roof)
  }
  if (fromZ < shopCover.lip - 0.28 || !inTown(x, y)) return base
  const top = coverHeight(x, y)
  return top > base && top <= fromZ + 0.28 ? top : base
}

export function creekDepth(x: number, y: number) {
  if (x >= mouth) return x < sink ? Math.min(1, Math.max(0, waterLevel(x, y) - terrainHeight(x, y))) : 0
  if (upstream(x)) return Math.min(1, Math.max(0, dam.pool - terrainHeight(x, y)))
  return Math.min(1, Math.max(0, bank(x) + 2 - Math.abs(y - creek(x))) * 0.5)
}
export function onBank(x: number, y: number) {
  if (x >= mouth) return x < sink && Math.abs(terrainHeight(x, y) - waterLevel(x, y)) < 1.1
  if (upstream(x)) return Math.abs(terrainHeight(x, y) - dam.pool) < 0.9
  return Math.abs(y + 26) < 35 && Math.abs(Math.abs(y - creek(x)) - bank(x)) < 4.8
}
function beach(x: number, y: number, z: number) {
  return x < mouth && Math.abs(y + 26) < 35 && z < 0.76 ? riverBank().height(x, y, z) : z
}

export function naturalGround(x: number, y: number) {
  if (x >= mouth) return Math.max(waterLevel(x, y), terrainHeight(x, y))
  if (upstream(x)) return Math.max(dam.pool, terrainHeight(x, y))
  return beach(x, y, terrainHeight(x, y) - creekDepth(x, y) || 0)
}

// Aircraft and boats meet the surface. A boot continues down the
// surveyed lake bed or the same 1:2 grade as the exposed riverbank.
export function streamBed(x: number, y: number, stones = true) {
  if (x >= mouth) return rockHeight(x, y)
  if (upstream(x)) return terrainHeight(x, y)
  const bankDistance = Math.abs(y - creek(x)) - bank(x)
  const z = Math.max(-4, Math.min(0, -1 + 0.5 * bankDistance))
  return stones ? beach(x, y, z) : z
}

export function ground(x: number, y: number, fromZ = Infinity, washedOut = false) {
  if (y < -93 && y > -106 && x < -5 && x > -49) {
    const wood = sawdustHeight(x, y)
    if (wood) return wood
  }
  if (x > 925 || x < -1245) {
    const relic = relicHeight(x, y)
    if (relic !== undefined) return relic
  }
  if (x >= mouth) {
    const soil = canyonRock.height(x, y, naturalGround(x, y))
    return y > 600 ? timberFloor(x, y, fromZ, soil) : bridgeSurface(x, y, fromZ, soil, washedOut)
  }
  if (y>550 && y<625 && x>=39 && x<=68) {
    const height=freightHeight(x,y,fromZ)
    if(height!==undefined) return height
  }
  if (underPortal(x, y)) {
    if (fromZ < tunnel.roof - 0.28 && Math.abs(x - tunnel.x) < 3) return 0
    return Math.max(tunnel.roof, terrainHeight(x, y))
  }
  if (upstream(x))
    return pierAt(x, y)?.height ?? roofHeight(cottages, x, y) ?? cottagePorch(x, y, fromZ) ?? naturalGround(x, y)
  if (inYards(x,y)) {
    const roof=roofHeight(homes,x,y) ?? cottagePorch(x,y,fromZ)
    if (roof!==undefined) return roof
    for (const k of kitchens) {
      if(Math.abs(k.x-x)<=k.w+.25 && Math.abs(k.y-y)<=k.d+.25)
        return k.h+1.75*Math.max(0,1-Math.abs(k.x-x)/k.w)
    }
  }
  if(Math.abs(x-watch.x)<=watch.edge && Math.abs(y-watch.y)<=watch.edge) return towerHeight(x,y,fromZ)
  if (Math.abs(x - washroom.x) <= washroom.w + .49 && Math.abs(y - washroom.y) <= washroom.d + .49) {
    const over = fromZ > washroom.z + 2 ? .49 : 0
    if (Math.abs(x - washroom.x) <= washroom.w + over && Math.abs(y - washroom.y) <= washroom.d + over)
      return washroom.z + washroom.eaves + washroom.rise * Math.max(0, 1 - Math.abs(x - washroom.x) / washroom.w)
  }
  if (x <= dam.x + 7 && Math.abs(y - dam.y) <= 35) {
    if(Math.abs(x-dam.x) <=2.9 && Math.abs(Math.abs(y-dam.y)-15)<=2) return dam.crest+4.06
    return Math.max(terrainHeight(x, y), dam.crest - Math.max(0, x - dam.x - 2) * 4.9)
  }
  if (inTown(x, y))
    for (const b of blocks) {
      const u=Math.abs(x-b.x)-b.w/2, v=Math.abs(y-b.y)-b.d/2
      if(u<=overhang && v<=overhang && (Math.max(u,v)<=0 || fromZ>=b.h-.5)) return ridge(b,x,y)
    }
  for (const b of houses) {
    if (Math.abs(x - b.x) > b.w / 2 + 0.32) continue
    const offset = Math.abs(y - b.y)
    if (b.use === 'sawmill') {
      if (offset <= b.d / 2) return b.h
    } else {
      const depth = (y - b.y) * b.direction - b.d / 2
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
      if (depth > 0 && depth <= porch.lip) return porchHeight(b.h, depth)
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
export const insideField = (x: number, y: number, margin = 0) =>
  fields.some(([a, b, w, d]) => x >= a - margin && x <= a + w + margin && y >= b - margin && y <= b + d + margin)

const reserved = new Set<number>()
const roadSurveys=[...lanes,...turnouts]
for (const route of roadSurveys)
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
        upstream(x) || x >= mouth || (x > 621 && besideTrack(x,y,3.7)) || (x < dam.x + 20 && Math.abs(y - dam.y) < 52) ||
        inTown(x, y) ||
        (y > 527 && y < 605 && x > 27 && x < 74) ||
        (y > 604 && y < 671 && x > 20 && x < 49) ||
        occupied.has(key) ||
        z > 84 ||
        creekDepth(x, y) > 0 ||
        alongLane(x, y) ||
        (Math.abs(x) < 9 && Math.abs(y) < 95) ||
        // Clear sightlines across the hospital entrance and both turns.
        (x > 0 && x < 47 && y > 11 && y < 36) ||
        (x > 0 && x < 24 && y >= 36 && y < 48) ||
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
      if (lakePads.some(p => Math.hypot(x - p.x, y - p.y) < 20) ||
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
  canyonForest(trees, occupied, randomStream(1542), canyonRock.height)
  // Shade either end of the garden without crowding the path or windows.
  trees.push(
    { x: hospitalGarden.left + 3, y: hospitalGarden.back + 4.8, z: 0, h: 5.6, kind: 2 },
    { x: hospitalGarden.right - 3.2, y: hospitalGarden.back + 3.35, z: 0, h: 4.7, kind: 2 },
  )
  // Keep light over the entrances and grow the forest back between the plots.
  const clusters = [
    [274,129],[279,131],[280,154],[289,139],[307,135],[292,150],[304,150],
    [316,142],[308,156],[323,159],[334,140],[343,137],[347,151],[366,143],
    [380,141],[395,133],[403,140],[377,127],[278,108],[282,101],[286,112],
    [305,105],[318,100],[295,92],[310,91],[328,89],[340,98],[341,108],
    [394,97],[410,102],[412,112],[426,129],
    [347,92],[349,97],[347,102],[354,109],[367,110],[381,110],[385,105],[391,104],
    [392,92],[387,87],[386,97],[378,88],[393,81],[399,86],[405,92],
    [351,78],[361,77],[368,79],[348,72],[354,71],[364,71],[397,71],[408,88],
  ]
  for(const [x,y] of clusters) trees.push({x,y,z:0,h:5+(x%4)*.67,kind:2})
  const edge = randomStream(957), local=trees.filter(t=>t.x>261&&t.x<431&&t.y>58&&t.y<184)
  for(let i=0;i<390;i++) {
    const x=269+edge()*155, y=65+edge()*112
    if(y>96 && y<147 && x>278 && x<400 && edge()<.8) continue
    if(pads.some(p=>Math.hypot(p.x-x,p.y-y)<15) || alongLane(x,y) ||
      blocks.some(b=>Math.abs(b.x-x)<b.w/2+4 && Math.abs(b.y-y)<b.d/2+5.8) ||
      inYard(x,y)||obstruction(x,y,2.7)>0 || local.some(t=>(x-t.x)**2+(y-t.y)**2<4.2**2)) continue
    const tree={x,y,z:0,h:5+edge()*5.6,kind:edge()>.32?1:2}
    trees.push(tree)
    local.push(tree)
  }
  return trees
}
// Preserve the seed of the wider forest. Clear the travelled strip only
// after sampling, so moving a gate cannot move trees across the valley.
const trackClearance = new Set<number>()
const pathKey = (x:number,y:number) => Math.round(x)*2048 + Math.round(y)
for (const path of [...footpaths,...backPaths,...yardTracks]) {
  const radius = yardTracks.includes(path) ? 3.42 : backPaths.includes(path) ? 1.89 : 2.3
  for (let i=1;i<path.length;i++) {
    const [x,y]=path[i-1], [u,v]=path[i]
    const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)))
    for (let k=0;k<=n;k++) {
      const a=x+(u-x)*k/n, b=y+(v-y)*k/n
      for (let j=Math.ceil(b-radius);j<=b+radius;j++)
        for (let h=Math.ceil(a-radius);h<=a+radius;h++)
          if ((h-a)**2+(j-b)**2<=radius**2) trackClearance.add(pathKey(h,j))
    }
  }
}
export const alongPath = (x:number,y:number)=>trackClearance.has(pathKey(x,y))
function inYard(x:number,y:number) {
  // Turning room by the porch and a strip of grass for Pepper.
  if (x > turnoff.x - 12 && x < turnoff.x + 24 && y > turnoff.y - 22 && y < turnoff.y + 8) return true
  if(alongPath(x,y)) return true
  // Leave a small viewing area at the end of the switchbacks. The
  // three pines behind the crest otherwise fill the walking camera.
  if ((x-foxRidge[0])**2+(y-foxRidge[1])**2 < 36) return true
  if(x>379 && x<396 && picnicSites.some(t=>(x-t.x)**2+(y-t.y)**2<2.65**2)) return true
  if (!inYards(x,y)) return false
  for (const l of homes) {
    const b=buildings[l.id]
    if (Math.abs(x-l.x)<b.width/2+2.4 && Math.abs(y-l.y)<b.depth/2+3.25) return true
  }
  for(const k of kitchens) if(Math.abs(k.x-x)<k.w+2 && Math.abs(k.y-y)<k.d+2) return true
  return false
}
export const trees = forest().filter(t=>!inCabinClearing(t) && !timberClearing(t.x, t.y) && !inYard(t.x,t.y) && !inPowerClearing(t.x, t.y, t.z + t.h) &&
  !(t.x > paving.x - paving.w && t.x < 414 && Math.abs(t.y - paving.y) < paving.d + 1.3))
for (const [x, y, h] of oldGrowth) trees.push({ x, y, h, z: terrainHeight(x, y), kind: 1 })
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
    if ((x > 11 && x < 42 && y > 0 && y < 34) || y > 530 || distance < 22 || (path === lanes.at(-1) && Math.abs(y - bridge.y) < 26)) continue
    const c = (u - a) / len,
      s = (v - b) / len
    const curve = (x - a) * (v - y) - (y - b) * (u - x)
    const side = curve > 0 ? -1 : 1
    const px = x - side * s * 4.98,
      py = y + side * c * 4.98
    if (
      [eastReturn, westReturn].some(turn => turn.some(([x,y]) => (x-px)**2 + (y-py)**2 < 4**2)) ||
      alongPath(px,py) || obstruction(px, py, 1.1) ||
      ground(px, py) !== 0 ||
      insideField(px, py, 0.7) ||
      nearbyTrees(px, py).some((t) => Math.hypot(t.x - px, t.y - py) < 1.5) ||
      pads.some((p) => Math.hypot(p.x - px, p.y - py) < 11) ||
      roadSurveys.some((l) => l !== path && l.some(([lx, ly]) => (lx - px) ** 2 + (ly - py) ** 2 < 36))
    )
      continue
    const chevron = (Math.abs(curve) * 8) / len ** 3 > 0.022 && Math.abs(y) > 60
    guides.push({ x: px, y: py, c, s, side, chevron })
    const w = chevron ? 0.31 : 0.085
    indexObstacle({ x: px, y: py, w, d: w, h: chevron ? 1.49 : 0.88 })
    distance = 0
  }
}
