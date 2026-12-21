import { homes } from './district.ts'
import type { Survey } from './region.ts'
import { buildings, canopyPosts, palette, type Lot } from './buildings/inventory.ts'
import { channel, riverLevel, width } from './canyon.ts'

// The two surveys meet just beyond the fishing pier.
export const creek = (x: number) => x > 648 ? channel(x) : -26 + 6 * Math.sin(x * 0.052) + 13 * Math.sin(x * 0.021)
export const bank = (x: number) => x > 648 ? width(x) : 10 + 2 * Math.cos(x * 0.082)
export const dam = { x: -740, y: creek(-740), crest: 27.42, pool: 23 }
export const west = -1544
export const poolEdge = dam.x - 2
export const upstream = (x: number) => x < poolEdge
export const waterLevel = (x: number, region?: Survey) => region ? -1 : upstream(x) ? dam.pool : riverLevel(x)
export const lakePad = { name: 'Lake shore', corners: true, surface: 'grass' as const, x: -1088, y: -248, z: 24 }

export const southPad = { name: 'South cove', corners: true, surface: 'grass' as const, x: -1280, y: 224, z: 24 }
export const lakePads = [lakePad, southPad]

// Two small settlements on opposing gravel shelves. Doors face the water.
export const cottages: Lot[] = [
  { id: 'cottage', household: 'ito', x: -1136, y: -282, z: 26, turn: 0, metal: palette.blue },
  { id: 'chalet', x: -1112, y: -292, z: 26, turn: 0 },
  { id: 'cottage', household: 'pine', x: -1053, y: -280, z: 26, turn: 0, metal: palette.pine },
  { id: 'cabin', household: 'north', x: -1264, y: 255, z: 25, turn: Math.PI },
  { id: 'cottage', household: 'birch', x: -1238, y: 250, z: 25, turn: Math.PI },
]

// The cabin and cottages have a sloped veranda. Keep the posts separate
// from the top so the pilot can walk under it or land on it from above.
const porches = [...cottages,...homes].filter((l) => l.id !== 'chalet').map(({ x, y, z, id, turn }) => {
  const s = turn ? -1 : 1
  const width = buildings[id].width - 0.24, depth = id === 'cabin' ? 1.7 : 2.12
  return { x, y: y + s * buildings[id].depth / 2, top: z + 2.74, s, width, depth }
})
export const porchPillars = porches.flatMap((p) => canopyPosts(p.width).map((dx) => ({
  x: p.x + dx, y: p.y + p.s * (p.depth - 0.24), w: 0.14, d: 0.14, h: p.top - 0.32, pillar: true,
})))

export function cottagePorch(x: number, y: number, fromZ: number) {
  for (const p of porches) {
    const d = (y - p.y) * p.s
    if (fromZ >= p.top - 0.6 && d >= 0 && d <= p.depth && Math.abs(x - p.x) <= p.width / 2)
      return p.top - 0.32 * d / p.depth
  }
}

// The outer piles and the clear intervals between them are shared with
// the swimming, mantle and walking contacts.
function dock(x: number, shore: number, end: number, width: number) {
  const left = x - width / 2, right = x + width / 2
  const count = Math.round(Math.abs(end - shore) / 3.5)
  const step = (Math.abs(end - shore) - 0.4) / count
  return {
    left, right, end, shore, height: dam.pool + 0.72,
    sides: [left + 0.12, right - 0.12],
    rows: Array.from({ length: count + 1 }, (_, i) => Math.min(shore, end) + 0.2 + i * step),
    radius: 0.14, cap: dam.pool + 1.15,
  }
}
export const lakeDocks = [dock(-1127, -264, -242, 2.6), dock(-1061, -257, -243, 2.2), dock(-1253, 232, 216, 2.4)]
export const moorings = [lakeDocks[0], lakeDocks[2]].map((d,i) => ({
  id: i ? 'southBoat' as const : 'surveyBoat' as const,
  name: i ? 'Hydro tender' : 'Survey boat',
  x: d.right + 1.09, y: d.end + Math.sign(d.shore - d.end) * 3.12,
  w: 0.92, d: 2.32, h: dam.pool + 0.78, dock: d,
}))
export const walks = [
  [[-1136, -277], [-1134, -273], [-1127, -269], [-1127, -264]],
  [[-1127, -269], [-1116, -272], [-1108, -270], [-1097, -274], [-1086, -273], [-1071, -269], [-1060, -270], [-1053, -275]],
  [[-1112, -286], [-1112, -278], [-1116, -272]],
  [[-1088, -254], [-1089, -263], [-1086, -273]],
  [[-1060, -270], [-1063, -265], [-1061, -257]],
  [[-1264, 250], [-1262, 246], [-1253, 240], [-1243, 242], [-1238, 245]],
  [[-1253, 240], [-1253, 232]],
  [[-1280, 230], [-1276, 236], [-1262, 246]],
]

function smooth(lo: number, hi: number, z: number) {
  const t = Math.max(0, Math.min(1, (z - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

// The old channel opens out into a drowned, branching valley. Distances
// are measured across each reach, so its flanks meet the water at the
// same elevation even where two inlets join.
function basin(x: number, y: number) {
  const inlet = (a: number, b: number, w: number, d: number, lean = 0) =>
    (Math.sqrt(((x - a + (y - b) * lean) / w) ** 2 + ((y - b) / d) ** 2) - 1) * Math.min(w, d)
  const floor = Math.min(
    inlet(-1080, -24, 230, 139, -0.36),
    inlet(-1282, -39, 96, 164, -0.51),
    inlet(-1342, -178, 48, 91, -0.26),
    inlet(-1091, -151, 115, 117, -0.18),
    inlet(-1243, 124, 92, 118, 0.46),
    inlet(-964, 119, 55, 150, -0.58),
    inlet(-994, -52, 92, 93, 0.42),
    inlet(-853, -20, 92, 44, -0.88),
    inlet(-783, -29, 62, 28, 0.16),
  )
  // A pair of broken granite spurs above the old river bed.
  return Math.max(floor, -inlet(-1165, -4, 43, 23, -0.85), -inlet(-1222, -40, 14, 9, -0.43))
}

// Shape the surrounding ridges independently of the bank. High fluted
// walls press right up to the western inlet, while the two inhabited
// coves have a wide, gently sloping run down to the beach.
export function lakeHeight(x: number, y: number, folded: number) {
  const d = basin(x + folded * 0.47, y - folded * 0.25) +
    3.2 * Math.sin(0.12 * x + 0.077 * y) + 2.1 * Math.cos(0.084 * x - 0.161 * y)
  const spur = (a: number, b: number, w: number, h: number, lean: number) =>
    1 - Math.hypot((x - a + (y - b) * lean) / w, (y - b) / h)
  const crest = Math.max(
    118 * spur(-1430, -244, 154, 287, -0.19),
    133 * spur(-1480, -64, 168, 222, 0.46),
    121 * spur(-1392, 186, 177, 303, 0.22),
    92 * spur(-1313, 342, 199, 222, 0.55),
    141 * spur(-1060, 378, 140, 320, 0.31),
    111 * spur(-837, 269, 148, 224, -0.44),
    98 * spur(-830, -147, 152, 239, -0.29),
    163 * spur(-931, -350, 161, 232, -0.64),
    109 * spur(-1168, -428, 225, 153, 0.51),
    128 * spur(-1300, -330, 130, 212, 0.46),
    0,
  )
  const vein = x * 0.056 + y * 0.085 + 0.051 * folded + 0.65 * Math.sin(0.058 * y)
  const rib = 7 * Math.sin(vein) - 13 * (1 - Math.abs(Math.sin(vein * 1.64))) ** 2
  const back = smooth(12, 175, d)
  const ridge = Math.max(0, crest * (0.84 + 0.09 * Math.cos(vein * 0.6)) + folded + rib)
  // Bedded rock runs into deep water on the exposed arms. Keep a
  // continuous contour at d = 0, including the ends of the islands.
  const rock = smooth(0.17, 1.04, Math.cos(0.051 * x + 0.023 * y) + 0.64 * Math.sin(vein * 0.62))
  let h = dam.pool + Math.max(-13, Math.min(10, 0.24 * d) + rock * 9 * Math.tanh(d / 12)) +
    smooth(1, 72 - 21 * rock, d) * (ridge + 7 * Math.sin(x * 0.026 + y * 0.022)) +
    back * (38 + 0.72 * folded + 7 * Math.cos(0.041 * y - 0.036 * x))
  // Low island shoulders become small, wooded landings.
  const island = spur(-1165, -4, 55, 28, -0.85)
  if (island > 0) h += 10 * island
  // Shore lines turn at the jetty roots. Keep the ground beneath each
  // house and the landing circle planar, including their outer grid cells.
  if (y < -168 && y > -412 && Math.abs(x + 1092) < 190) {
    const shore = -256 + 3.3 * Math.sin((x + 1096) * 0.044) + 0.9 * Math.cos(0.17 * x)
    const reach = Math.hypot((x + 1092 + (y + 276) * 0.17) / 64, (y + 276) / 46)
    const bluff = smooth(279, 310, -y)
    const apron = 1 - smooth(0.94 + 0.41 * bluff, 2.01 + 0.18 * Math.cos(vein * 0.57) + 0.52 * bluff, reach)
    const grade = dam.pool + Math.min(3, Math.max((shore - y) * 0.152, (-y - 264) * 0.375)) +
      bluff * smooth(0.94, 1.98, reach) * (13 + 5 * Math.sin(vein))
    h += (grade - h) * apron
    // A short gravel point puts the lake in front of the parked pilot.
    // The pad centre and the surrounding eight vertices share one plane.
    const u = x - lakePad.x, v = y - lakePad.y
    const point = Math.hypot(u, v)
    const toe = 20.4 - 0.22 * v + 0.16 * u
    h += (lakePad.z - h) * (1 - smooth(11.4, Math.max(14, toe), point))
  }
  if (y > 138 && y < 366 && Math.abs(x + 1251) < 126) {
    const shore = 227 + 2.6 * Math.sin((x + 1253) * 0.085)
    const reach = Math.hypot((x + 1251 - 0.21 * (y - 236)) / 38, (y - 236) / 41)
    const bluff = smooth(245, 274, y)
    const apron = 1 - smooth(1 + 0.45 * bluff, 2.13 + 0.18 * Math.sin(vein * 0.5) + 0.61 * bluff, reach)
    const grade = dam.pool + Math.min(2, Math.max((y - shore) * 0.15, (y - 232) * 0.25)) +
      bluff * smooth(1, 2.2, reach) * (15 + 6 * Math.sin(vein))
    h += (grade - h) * apron
    // Leave the jetty in open water east of this small gravel spit.
    const point = Math.hypot(x - southPad.x, y - southPad.y)
    h += (southPad.z - h) * (1 - smooth(11.4, 20, point))
  }
  // Round the highest summits off just below the ceiling, retaining
  // channels through the range that can be crossed in level flight.
  return h < 96 ? h : 96 + 68 * Math.tanh((h - 96) / 78)
}
