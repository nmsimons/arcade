import type { Lot } from './buildings/inventory.ts'

// The railway follows one contour. The old spring walk descends from
// the tunnel end, leaving the gully open beneath the trestle.
export const station = { name: 'Lost Timber', x: 1376, y: 616 }
// Both front sills open straight onto the original timber decks.
export const depot: Lot = {
  id: 'cabin', x: 1378, y: 623, z: 71.98, turn: Math.PI,
  envelope: {
    use: 'railway', width: 8.4, depth: 4.8, eaves: 3.17,
    windows: [-1, 1].flatMap(s => [
      { x: s * 2.45, y: 2.4, z: .95, w: 1.52, h: 1.18, turn: 0 },
      { x: s * 4.2, y: .5, z: 1.16, w: 1.26, h: .92, turn: -s * Math.PI / 2 },
    ]),
  },
}
export const bathhouse: Lot = {
  id: 'cabin', x: 1246, y: 688, z: 24.06, turn: -Math.PI / 2,
  envelope: {
    use: 'baths', width: 4.4, depth: 4.2, eaves: 2.68,
    windows: [-1, 1].map(s => ({ x: s * 2.2, y: .38, z: 1.72, w: 1.47, h: .53, turn: -s * Math.PI / 2 })),
  },
}
export const timberLots = [depot, bathhouse]
export const roofRise = (lot: Lot) => lot === depot ? 1.28 : .95

export const rail = { start: 1256, end: 1392, y: station.y, z: 72, half: 1.65 }
// Follow the contour first, then turn on four broad shoulders. Both
// the worn trail and its bench use these centreline stations.
export const springWalk = [
  [1262, 616], [1262, 619], [1262, 622], [1257, 626], [1249, 628], [1238, 632],
  [1226, 635], [1222, 638], [1223, 641], [1228, 643], [1238, 642], [1253, 637],
  [1266, 634], [1276, 633], [1289, 629], [1296, 630], [1299, 634], [1298, 638],
  [1293, 641], [1281, 644], [1270, 649], [1255, 650], [1244, 653], [1236, 658],
  [1236, 662], [1240, 665], [1246, 664], [1255, 659], [1266, 657], [1275, 658],
  [1279, 661], [1278, 665], [1274, 668], [1267, 669], [1260, 669], [1260, 671],
]
export const clearings = [{ x: station.x, y: 592 }, { x: 1256, y: 704 }]
// Only the two meadows are landing sites. The sightseeing fixes sit on
// the locomotive and the middle span, away from both landing centres.
export const stationMeadow = { ...clearings[0], name: station.name, z: 71.85 }
export const springMeadow = { ...clearings[1], name: 'Hot springs', z: 24 }
export const mailTrain = { name: 'Mail train', x: 1364, y: rail.y, z: rail.z + 2.6 }
export const trestle = { name: 'Trestle', x: 1308, y: rail.y, z: rail.z }
export const bathhouseDoor = { x: bathhouse.x + 4, y: bathhouse.y, z: 24.16, yaw: 0 }
export const springLevel = 23.625
export const steamPools = { name: 'Steaming pools', x: 1258, y: 681, z: springLevel }
export const pools = [
  { x: 1251, y: 678, r: 6.6, aspect: .78, depth: 1.78 },
  { x: 1266, y: 676, r: 4.65, aspect: .85, depth: 1.26 },
  { x: 1266, y: 687, r: 3.7, aspect: .78, depth: .67 },
]
// Include dry shore around the water, so a wader's feet and the
// aircraft's approach can sample both sides of the waterline.
export const springBasin = (x: number, y: number) => y >= 668 && y <= 694 && x >= 1241 && x <= 1274
export function poolRadius(pool: typeof pools[number], a: number) {
  return pool.r * (1 + .095 * Math.cos(a * 3 + pool.r) + .069 * Math.sin(a * 5 - pool.r))
}

export const wreck = { x: 1394, y: 668 }
export const hillside = (y: number) => 60.4 - .31 * (y - wreck.y)

function fade(distance: number, span: number) {
  const t = Math.max(0, Math.min(1, 1 - distance / span))
  return t * t * (3 - 2 * t)
}

export function timberGrade(x: number, y: number, z: number) {
  const apron = Math.max(1352 - x, x - 1392, 576 - y, y - 632)
  const slope = Math.max(Math.abs(x - wreck.x) - 14, Math.abs(y - wreck.y) - 12)
  z += (71.85 - z) * fade(apron, 16)
  return z + (hillside(y) - z) * fade(slope, 16)
}

const runs = springWalk.slice(2, -1).map(([u, v], i) => {
  const [x, y] = springWalk[i + 1]
  const dx = u - x, dy = v - y
  return { x, y, dx, dy, length: Math.hypot(dx, dy), start: 0 }
})
let distance = 0
for (const run of runs) {
  run.start = distance
  distance += run.length
}
const fall = (71.85 - 24) / distance

// The three spring shelves join the narrower neck below the boardwalk.
// Keep a level rotor clearing in the meadow, then let the old hillside
// reach back in between lobes of grass and along folds in the rock.
function springHollow(x: number, y: number) {
  const u = x - clearings[1].x, v = y - clearings[1].y
  const bank = Math.min(
    Math.hypot(.88 * (x - 1250) + .19 * (y - 681), .89 * (y - 681)) - 9.8,
    Math.hypot(x - 1265 - .15 * (y - 682), .64 * (y - 682)) - 8.2,
    Math.hypot(x - 1258, .66 * (y - 694)) - 7.4,
    Math.hypot(.85 * u, .91 * v) - 10.7,
  )
  const fold = 1.3 * Math.sin(.42 * u + .23 * v) + .87 * Math.sin(.57 * v - .21 * u)
  return fade(bank + fold, 10)
}

// A metre grid resolves both sides of a switchback. Keep the tread
// level across its width, then interpolate the cut banks between runs.
export function springGrade(x: number, y: number, z: number) {
  const portal = Math.max(1256 - x, x - 1264, 608 - y, y - 619)
  z += (71.85 - z) * fade(portal, 8)
  z += (24 - z) * springHollow(x, y)
  if (y < 677) {
    let sum = 0, weight = 0, nearest = Infinity
    for (const r of runs) {
      const u = x - r.x, v = y - r.y
      const t = Math.max(0, Math.min(1, (u * r.dx + v * r.dy) / (r.length * r.length)))
      const d = Math.hypot(u - t * r.dx, v - t * r.dy)
      if (d > 16) continue
      nearest = Math.min(d, nearest)
      const w = fade(d - 3, 13) / (1 + d ** 4)
      sum += w * (71.85 - fall * (r.start + t * r.length))
      weight += w
    }
    const lip = 666.5 + 4 * fade(1260 - x, 10)
    if (weight) z += (sum / weight - z) * fade(nearest - 2.5, 13.5) * fade(619 - y, 6) * fade(y - lip, 6)
  }
  if (springBasin(x, y) && Math.abs(x - 1260) > 1) for (const pool of pools) {
    const u = x - pool.x, v = (y - pool.y) / pool.aspect
    const r = Math.hypot(u, v) / poolRadius(pool, Math.atan2(v, u))
    if (r < 1.18) {
      const bed = springLevel + pool.depth * (r ** 1.55 - 1)
      z = Math.min(z, bed + Math.max(0, r - 1) * 1.18)
    }
  }
  return z
}

export function timberFloor(x: number, y: number, fromZ: number, soil: number) {
  for (const lot of timberLots) {
    const { width, depth, eaves } = lot.envelope!
    const a = Math.abs(x - lot.x), b = Math.abs(y - lot.y)
    const side = lot === depot ? a : b, end = lot === depot ? b : a
    const overhang = fromZ > lot.z + 2 ? .43 : 0
    if (side <= width / 2 + overhang && end <= depth / 2 + overhang)
      return lot.z + eaves + roofRise(lot) * (1 - end / (depth / 2 + .43))
  }
  if (Math.abs(x - 1378) <= 7 && y >= 617.5 && y <= 620.6) return 72.05
  if ((Math.abs(x - 1260) <= 1 && Math.abs(y - 681) <= 11) ||
      (Math.abs(y - 688) <= 1 && x >= 1248 && x <= 1259)) return 24.16
  if (x < rail.start || x > rail.end || Math.abs(y - rail.y) > rail.half || fromZ < rail.z - .28) return soil
  return Math.max(rail.z, soil)
}

export function timberClearing(x: number, y: number) {
  if (x < 1200 || y < 560) return false
  return clearings.some(p => (x - p.x) ** 2 + (y - p.y) ** 2 < 19 ** 2) ||
    (x > 1248 && x < 1396 && Math.abs(y - rail.y) < (x > 1350 ? 13 : 4.5)) ||
    (x > 1218 && x < 1303 && y > 617 && y < 672 && runs.some(r => {
      const u = x - r.x, v = y - r.y
      const t = Math.max(0, Math.min(1, (u * r.dx + v * r.dy) / (r.length * r.length)))
      return (u - t * r.dx) ** 2 + (v - t * r.dy) ** 2 < 2.5 ** 2
    })) ||
    (x > 1239 && x < 1274 && y >= 664 && y < 694) ||
    (Math.abs(x - wreck.x) < 11 && Math.abs(y - wreck.y) < 9)
}

export const oldGrowth = [
  [1242, 676, 24], [1241, 684, 27], [1242, 690, 21], [1274, 666, 23], [1271, 691, 26],
  [1243, 696, 11], [1242, 705, 9], [1247, 714, 16], [1243, 707, 5.4],
  [1263, 715, 19], [1268, 709, 11], [1269, 705, 8], [1270, 700, 16],
  [1355, 622, 13], [1390, 626, 15], [1370, 616, 6.8], [1368, 624, 11], [1359, 625, 8],
  [1353, 600, 12], [1356, 605, 8], [1358, 582, 15], [1362, 579, 9], [1387, 579, 14],
  [1390, 584, 9], [1390, 609, 13], [1386, 611, 7], [1354, 611, 9], [1388, 629, 8],
  [1380, 630, 13], [1371, 629, 11], [1361, 629, 12], [1363, 623, 6],
  [1259, 610, 10], [1261, 612, 6], [1266, 621, 8], [1257, 621, 9],
  [1390, 660, 17], [1396, 658, 14], [1391, 654, 10], [1386, 661, 13], [1400, 665, 9],
  [1394, 670, 14], [1385, 664, 17], [1401, 675, 19], [1398, 661, 15], [1387, 675, 12],
]

export const trestles = Array.from({ length: 10 }, (_, i) => 1272 + 8 * i)
export const timberSolids = [
  { x: 1363.85, y: 616, w: 4.15, d: 1.05, h: 75.3 },
  { x: 1370, y: 616, w: 1.7, d: .94, h: 74.1 },
  { x: 1255, y: 616, w: 2, d: 3, h: 78 },
  { x: 1258, y: 616, w: 1.3, d: 1.6, h: 73.1 },
  { x: 1391, y: 616, w: .32, d: 1.2, h: 72.9 },
  ...trestles.flatMap(x => [-1, 1].map(s => ({ x, y: rail.y + s * 1.15, w: .18, d: .18, h: 71.6 }))),
  { x: wreck.x, y: wreck.y - 1, w: 1, d: 4.6, h: 62.2 },
  { x: wreck.x, y: wreck.y + 5, w: .65, d: 2, h: 60.7 },
  { x: wreck.x + 4, y: wreck.y - 1, w: 3, d: 1.2, h: 61.5 },
  { x: wreck.x - 5, y: wreck.y + 2, w: 3, d: 1, h: 60.9 },
].map(b => ({ ...b, deck: true }))
