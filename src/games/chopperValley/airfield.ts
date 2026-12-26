import { fieldName } from './placeNames.ts'
import { trainer } from './aircraft.ts'
import { bayCentres } from './buildings/dimensions.ts'
import { exteriorFixtures } from './buildings/fixtures.ts'
import { bays, buildings, door, type Lot } from './buildings/inventory.ts'
import { local } from './buildings/axes.ts'
import { eaves, roofHeight, wingHeight } from './buildings/roofHeight.ts'
import { practiceTree, span } from './gym.ts'
import { ridgeHeight } from './practiceRidge.ts'
import { fuelTank, fuelDeck, fuelSolids } from './hose.ts'
import { createParking } from './parking.ts'
import type { Site, Survey, Tree } from './region.ts'
import {
  control,
  controlHeight,
  deckHalf,
  overDeck,
  rooftop,
} from './schoolBuildings.ts'
import { deckHeight, nearbySolids, obstruction, randomStream, signalMast } from './valley.ts'

export { rooftop } from './schoolBuildings.ts'

export const fieldLimit = 200
export const runway = { x: 58, halfWidth: 11, end: 156 }
export const home = { name: 'Alpha', x: 0, y: 0, z: 0 }
export const bravo = { name: 'Bravo', x: 0, y: -40, z: 0 }
export const charlie = { name: 'Charlie', x: 34, y: -40, z: 0 }
export const meadow: Site = { name: 'Meadow', x: -107, y: 82, z: 0, surface: 'grass', corners: true }
export const circuit = [
  { name: 'North end', x: runway.x, y: -121, z: 0 },
  { name: 'West turn', x: -107, y: -108, z: 0 },
  meadow,
  { name: 'South end', x: runway.x, y: 121, z: 0 },
]
export const trainingPads = [home, bravo, charlie, rooftop, meadow]
export const firstAid = { x: -8, y: 9.7, z: 0 }
export const readyRoom: Lot = {
  id: 'cabin',
  x: -18,
  y: 0.63,
  z: 0,
  turn: -Math.PI / 2,
  metal: 0x286c70,
  envelope: { use: 'ready', width: 6, depth: 8, eaves: 2.85 },
}
const hangar = buildings.hangar
const hangarBay = {
  x: bayCentres(hangar)[0],
  width: bays.aircraft.width,
  height: bays.aircraft.height,
  doorX: hangar.width / 2 - 1.12,
  doorWidth: door.width,
  panel: hangar.trim,
}
export const hangars: Lot[] = [-35, -67].map((x, i) => ({
  id: 'hangar',
  x,
  y: -32,
  z: 0,
  turn: 0,
  metal: i ? 0xb34e32 : 0x31717c,
  envelope: {
    use: i ? 'briefing' : 'maintenance',
    width: hangar.width,
    depth: hangar.depth,
    eaves: hangar.eaves,
    shutter: hangarBay,
  },
}))
export const schoolLots = [readyRoom, ...hangars]
export const rails = [3, 12].map((y) => ({ x: 15.8, y, w: 4.88, d: 0.08, h: 1.1 }))
export const pylons = [circuit[1], meadow].flatMap((p) =>
  [-1, 1].map((side) => ({
    x: p.x + side * 14,
    y: p.y,
    w: 0.72,
    d: 0.72,
    h: 6,
  })),
)
export const planes = hangars.map((l, i) => ({
  x: l.x + hangarBay.x,
  y: -8,
  paint: i ? 0xe04b28 : 0x228599,
}))
// The fuselage tapers down both sides of the cabin. The high wing and
// tailplane take precedence wherever they cover the body.
function fuselage(a: number) {
  if (a < -1.3) return 1.78 + 0.115 * (a + 1)
  if (a > 1.2) return 1.65 - 0.1 * (a - 1.2)
  return 2.06 - 0.67 * Math.max(0, Math.abs(a) - 0.7)
}
const airframes = planes.flatMap(({ x, y }) => [
  { x, y: y - 0.8, w: 0.66, d: 3.82, h: 2.14, deck: (_u: number, v: number) => fuselage(v - y) },
  { x, y, w: 5.26, d: 0.83, h: 2.23 },
  { x, y: y - 4.14, w: 1.82, d: 0.48, h: 1.49 },
])
const buildingFixtures = schoolLots.flatMap(exteriorFixtures)
export const fieldFixtures = [signalMast, fuelTank, ...rails, ...pylons, ...airframes, ...buildingFixtures]
const landingSurfaces = [
  ...airframes,
  ...hangars.map(({ x, y }) => ({
    x: x + 12.5, y: y + 2, w: 2.8, d: 4, h: 3.42, deck: (u: number) => wingHeight(u, x + 12.5),
  })),
]
type FieldFixture = { x: number; y: number; w: number; d: number; h: number; deck?: (x: number, y: number) => number }
const walkingFixtures: FieldFixture[] = [signalMast, ...rails, ...pylons, ...landingSurfaces, ...buildingFixtures]
const practiceParking = createParking(undefined, true)
export const loadingBay = { x: rooftop.x + deckHalf, y: rooftop.y - 6, width: 9, depth: 12 }
export const apron = { left: -81, right: 26, top: -20, bottom: 11 }
export const taxiway = { top: bravo.y - 7, right: runway.x - runway.halfWidth, half: 7 }

// The service track runs around both thresholds. Its two spurs connect
// the workshop and the high deck without crossing the runway.
const bend = 38,
  inset = fieldLimit - 18,
  centre = inset - bend
const loop = Array.from({ length: 4 }, (_, corner) => {
  const x = corner === 0 || corner === 3 ? centre : -centre
  const y = corner < 2 ? centre : -centre
  const curve = Array.from({ length: 13 }, (_, i) => {
    const a = ((corner + i / 12) * Math.PI) / 2
    return { x: x + bend * Math.cos(a), y: y + bend * Math.sin(a) }
  })
  const last = curve[12]
  for (let i = 1; i < 16; i++) {
    const t = 1 - i / 8
    curve.push({ x: corner % 2 ? last.x : x * t, y: corner % 2 ? y * t : last.y })
  }
  return curve
}).flat()
loop.push(loop[0])
function spur(start: number, y: number, end: number) {
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24
    return { x: start + (Math.sign(start) * inset - start) * t, y: y + (end - y) * t * t * (3 - 2 * t) }
  })
}
export const trackHalf = 2.15
export const serviceTracks = [
  loop,
  spur(apron.left, 4, -6),
  spur(loadingBay.x + loadingBay.width, rooftop.y, 19),
]
function onTrack(x: number, y: number) {
  if (x > apron.left && x < rooftop.x + deckHalf && Math.abs(y) < centre) return false
  for (const path of serviceTracks) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const dx = b.x - a.x,
        dy = b.y - a.y
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)))
      if ((x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2 < trackHalf ** 2) return true
    }
  }
  return false
}

// The field stays level through the entire playable square. Broken foothills
// continue beyond the fence so a low camera can look out of the circuit.
export function hills(x: number, y: number) {
  const r = Math.max(Math.abs(x), Math.abs(y))
  const rise = Math.max(0, Math.min(1, (r - fieldLimit - 10) / 148))
  return (
    rise *
    rise *
    (3 - 2 * rise) *
    (67 +
      27 * Math.sin(x / 49 + Math.cos(y / 55)) +
      20 * Math.cos(y / 34) +
      11 * Math.sin((x + y) / 24) +
      5 * Math.cos((x - y) / 12))
  )
}
function terrain(x: number, y: number) {
  return y >= 32 && y < 44 && x >= 8 && x < 24 ? ridgeHeight(x, y) : hills(x, y)
}

// The ready room's drip edge, and the strip it covers down both sides.
const drip = 2.85 - 2.55 * eaves / 3
function underEaves(q: { x: number; y: number }, margin = 0) {
  return Math.abs(q.x) > 3 && Math.abs(q.x) <= 3 + eaves + margin && Math.abs(q.y) <= 4 + eaves + margin
}

function structure(x: number, y: number, fromZ: number) {
  if (overDeck(x, y)) return rooftop.z
  const tower = controlHeight(x, y, fromZ)
  if (tower) return tower
  const q = local(readyRoom, x, y)
  // The roof carries on down past the side walls. A jump has to catch its
  // outer edge, or the body rises through the eaves.
  if (Math.abs(q.x) <= 3 && Math.abs(q.y) <= 4 || underEaves(q)) return 2.85 + 2.55 * (1 - Math.abs(q.x) / 3)
  for (const l of hangars) if (Math.abs(x - l.x - 12.65) < 2.65 && Math.abs(y - l.y - 2) < 4) return 3.42
  return roofHeight(hangars, x, y)
}
function ground(x: number, y: number, fromZ = Infinity) {
  if (fromZ >= span.h - 0.28 && Math.abs(y - span.y) <= span.d && Math.abs(x - span.x) <= span.w)
    return span.h
  return structure(x, y, fromZ) || deckHeight(x, y, 0, false, practiceParking) || terrain(x, y)
}

// The gym wagon and climbing rig have the same detailed deck tests as
// Blackwood. Only the dedicated gym fixtures participate in this survey.
function obstacle(x: number, y: number, margin: number, mode: 'flight' | 'barrier' | 'floor') {
  let h = mode === 'flight' ? obstruction(x, y, margin, practiceParking)
    : mode === 'floor' ? 0 : deckHeight(x, y, margin, true, practiceParking)
  if (Math.abs(x) > 130 || Math.abs(y) > 130) return h
  const fixtures: FieldFixture[] = mode === 'flight' ? fieldFixtures : mode === 'floor' ? landingSurfaces : walkingFixtures
  for (const b of fixtures) {
    if (Math.abs(x - b.x) > b.w + margin || Math.abs(y - b.y) > b.d + margin) continue
    h = Math.max(h, mode !== 'flight' && b.deck ? b.deck(x, y) : b.h)
  }
  if (mode !== 'flight') h = Math.max(h, fuelDeck(x, y, margin))
  return h
}

const trees = new Map<number, Tree[]>()
function plant(t: Tree) {
  const k = Math.floor(t.x / 48) * 2048 + Math.floor(t.y / 48)
  if (!trees.has(k)) trees.set(k, [])
  trees.get(k)!.push(t)
}
plant(practiceTree)
const random = randomStream(381)
for (let i = 0; i < 4100; i++) {
  const x = random() * 760 - 380,
    y = random() * 760 - 380
  if (Math.max(Math.abs(x), Math.abs(y)) < 210 + 34 * random()) continue
  plant({ x, y, z: hills(x, y) - 1, h: 7 + 11 * random(), kind: Math.floor(random() * 3) })
}
const borders: Tree[] = [practiceTree]
for (const [cx, cy] of [
  [-86, 34],
  [-67, 52],
  [125, -61],
  [153, 67],
  [-140, -24],
  [-40, 98],
  [-36, 31],
  [30, 56],
]) {
  for (let i = 0; i < 8; i++) {
    const t = {
      x: cx + random() * 20 - 10,
      y: cy + random() * 16 - 8,
      z: 0,
      h: 6 + random() * 6,
      kind: i % 3,
    }
    borders.push(t)
    plant(t)
  }
}
export const grove = (i: number, j: number) => trees.get(i * 2048 + j) ?? []

export const airfield: Survey = {
  name: fieldName,
  training: true,
  aircraft: trainer,
  boundary: fieldLimit,
  ceiling: 65,
  pads: trainingPads,
  pastures: [],
  ground,
  terrainHeight: terrain,
  obstruction: (x, y, margin) => obstacle(x, y, margin, 'flight'),
  walkingDeck: (x, y) => obstacle(x, y, 0, 'floor'),
  walkingBarrier: (x, y, margin) => obstacle(x, y, margin, 'barrier'),
  nearbyTrees: (x, y) => borders.filter((t) => Math.abs(x - t.x) < 12 && Math.abs(y - t.y) < 12),
  overhead: (x, y) => underEaves(local(readyRoom, x, y), 0.25) ? drip - 0.14 : undefined,
  nearbySolids(x, y, visit, z) {
    nearbySolids(x, y, visit, practiceParking)
    fuelSolids(y, visit)
    for (const b of walkingFixtures)
      visit(b.x, b.y, b.w, b.d, b.deck?.(x, y) ?? b.h)
    for (const l of hangars) {
      visit(l.x, l.y, 10, 10.5, 6.15)
      visit(l.x + 12.65, l.y + 2, 2.65, 4, 3.42)
    }
    visit(readyRoom.x, readyRoom.y, 4, 3, 2.85)
    // Off the ground the head is level with the eaves. Hold the body
    // outside them until the boots are above the edge.
    if (z > 0.5) visit(readyRoom.x, readyRoom.y, 4 + eaves, 3 + eaves, drip)
    visit(control.x, control.y, control.shaft, control.shaft, control.deck)
    visit(rooftop.x, rooftop.y, deckHalf, deckHalf, rooftop.z)
  },
  footing(x, y, z) {
    if (z > 0.3) return 'metal'
    if (
      (x > apron.left && x < apron.right && y > apron.top && y < apron.bottom) ||
      (x >= loadingBay.x &&
        x < loadingBay.x + loadingBay.width &&
        y >= loadingBay.y &&
        y < loadingBay.y + loadingBay.depth) ||
      (Math.abs(x - runway.x) < runway.halfWidth && Math.abs(y) < runway.end) ||
      (Math.abs(y - bravo.y) < taxiway.half && x > -7 && x < runway.x) ||
      (Math.abs(x) < 7 && y > bravo.y && y < 0)
    )
      return 'tread'
    return onTrack(x, y) ? 'gravel' : 'grass'
  },
}
