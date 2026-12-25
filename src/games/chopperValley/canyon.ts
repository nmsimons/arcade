import { chimney, mineClimb, upperPitch } from './mine.ts'
import type { Site } from './region.ts'
import { abutments, footbridge } from './footbridge.ts'
import { descent, summit, summitHeight } from './summit.ts'

// The two arms of Riverside share an origin at the rescue yard. The
// road ends at the campground. Beyond the narrows the river has no outlet
// at the surface, even on the far side of the ridge.
export const east = 1544
export const mouth = 656
export const brink = 1328
export const plungePool = brink + 8
export const sink = 1352
export const landing: Site = { name: 'Box Canyon', x: 1064, y: 56, z: 6, surface: 'grass' }

function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Centre, half width and the foot of the two walls. The slot turns
// twice before the long view into the bowl opens up. At the far end
// the two sides almost touch above the falling water.
const reaches = [
  [648, -10.2, 8.1, -46, 40],
  [656, -10, 8, -44, 38],
  [682, -16, 10, -40, 27],
  [710, -23, 8, -38, 13],
  [742, -20, 6.4, -34, 1],
  [778, -33, 8, -46, -10],
  [806, -43, 7.4, -65, -19],
  [838, -38, 13, -83, 10],
  [892, -1, 17, -67, 63],
  [940, 1, 11, -53, 85],
  [986, -22, 10, -83, 51],
  [1046, -28, 22, -112, 96],
  [1092, -12, 16, -79, 113],
  [1148, 13, 12, -47, 68],
  [1188, 5, 10, -89, 100],
  [1224, -19, 15, -125, 84],
  [1268, -40, 18, -97, 27],
  [1304, -30, 10, -60, 20],
  [brink, -24, 8, -40, -7],
  [plungePool, -20, 11, -32, -9],
  [1344, -19, 9, -29, -11],
  [sink, -16, 3, -20, -13],
]
// Interpolate on each side of a bend using the direction of the
// neighbouring reaches, so the current has no kinks at the stations.
function course(x: number, k: number) {
  let i = 1
  while (i < reaches.length - 1 && x > reaches[i][0]) ++i
  const a = reaches[i - 1], b = reaches[i]
  const before = reaches[Math.max(0, i - 2)], after = reaches[Math.min(reaches.length - 1, i + 1)]
  const d = b[0] - a[0]
  const t = Math.max(0, Math.min(1, (x - a[0]) / d))
  const enter = d * (b[k] - before[k]) / (b[0] - before[0])
  const leave = d * (after[k] - a[k]) / (after[0] - a[0])
  return a[k] + (b[k] - a[k]) * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * enter - t * leave)
}
export const channel = (x: number) => course(x, 1)
export const width = (x: number) => course(x, 2)

// Each fall starts and ends on a surveyed row of the river mesh.
export function riverLevel(x: number) {
  if (x <= 684) return -1
  if (x >= brink) return -7 - 22 * Math.min(1, (x - brink) / (plungePool - brink))
  if (x >= 810) return -7
  const a = Math.floor(x / 2) * 2
  const level = (x: number) => -1 - 1.4 * smooth(684, 704, x) - 2.2 * smooth(726, 746, x) - 2.4 * smooth(778, 810, x)
  return level(a) + 0.5 * (x - a) * (level(a + 2) - level(a))
}

// Pack the surveyed depth, distance across the current and turbulence
// into the existing water vertices. The shader moves the whitewater.
export function flowPaint(x: number, y: number, depth: number) {
  const byte = (v: number) => Math.round(255 * Math.max(0, Math.min(v, 1)))
  const cross = y - channel(x)
  const broken = smooth(669, 692, x) * (1 - smooth(811, 840, x))
  const sill = Math.max(0, 1 - depth / 2.1)
  const wave = Math.abs(Math.sin(0.16 * x + 0.42 * cross) + 0.48 * Math.cos(0.38 * x - 0.29 * cross))
  const rush = broken * (0.25 + 0.56 * sill + 0.38 * wave) + smooth(1306, brink, x) * (0.62 + 0.24 * wave)
  return byte(0.67 - depth / 6) << 16 | byte(0.5 + cross / 72) << 8 | byte(rush)
}

// A single walking track from the slip. Its surveyed heights cut a
// narrow bench into the south wall of the gorge, above the rapids.
export const trail = [
  [627, 35, 0], [639, 38, 0], [650, 28, 0], [656, 22, 0], [669, 12, 1.2],
  [692, 7, 6], [709, 1, 10], [730, -2, 14], [748, -4, 16],
  [770, -10, 12], [788, -17, 11], [804, -24, 14], [818, -23, 13],
  [836, -11, 9], [853, 5, 7], [870, 19, 4], [889, 32, 4],
  [904, 36, 4], [926, 29, 3], [940, 30, 4], [965, 21, 6],
  [980, 9, 5], [997, 4, 3], [1013, 12, 3], [1028, 29, 6], [1049, 41, 6],
  [1066, 42, 6], [1087, 39, 6], [1111, 45, 5], [1142, 42, 3],
  [1158, 47, 4], [1184, 51, 7], [1202, 49, 6], [1224, 37, 4],
  [1249, 16, 6], [1270, 2, 8], [1294, 2, 8], [1312, -4, 10], [1326, -9, 12],
]

// A pitch begins on the floor or the previous balcony. Positive normal
// faces south. Offsets let the next crack begin to one side of the lip.
export const crags = [
  { x: 736, y: 2, normal: 1, z: 15, pitches: [[0, 0, 7]] },
  { x: 898, y: 51, normal: 1, z: 4, pitches: [[0, 0, 8], [3, 6, 13]] },
  summit,
  { x: 1064, y: 84, normal: 1, z: 6, pitches: [[0, 0, 9], [-3, 7, 12], [1, 13, 16]] },
  { x: 1184, y: 70, normal: 1, z: 7, pitches: [[0, 0, 18]] },
  { ...mineClimb, normal: 1, pitches: [[0, 0, upperPitch.z - mineClimb.z],
    [upperPitch.x - mineClimb.x, upperPitch.y - mineClimb.y, chimney.z - upperPitch.z]] },
]
// A shelf on the north wall connects the plunge pool to the upper river.
export const fallsTrail = [[1340, -30], [1340, -40], [1320, -40]]

function fallsShelf(x: number, y: number, z: number) {
  const west = Math.max(0, Math.min(20, 1340 - x))
  const north = Math.max(0, Math.min(10, -30 - y))
  const distance = Math.min(Math.hypot(x - 1340, y + 30 + north), Math.hypot(x - 1340 + west, y + 40))
  // Ease out of the water on a broad beach before the uphill turn.
  const rise = Math.max(-3, Math.min(12, -28 - y))
  const path = Math.min(-5.5, -29 + rise + Math.max(0, west - 1))
  return z + (path - z) * (1 - smooth(3, 6, distance))
}

export const tracks = [
  trail,
  [[736, -2.7], [736, 1.6]],
  [[896, 34], [899, 42], [898, 51]],
  [[997, 4], [994, 0], [footbridge.x, footbridge.y + footbridge.half]],
  [[footbridge.x, footbridge.y - footbridge.half], [994, -50], [990, -58], [990, -68]],
  [[1053, 41], [1055, 47], [1050, 56], [1053, 67], [1064, 74], [1064, 84]],
  [[1184, 51], [1182, 62], [1184, 70]],
  [[1294, 2], [1296, 8], [1292, 15]],
  [[1294, 2], [1304, 3], [1310, 7], [1313, 12]],
  descent,
  fallsTrail,
]

function bench(x: number, y: number, z: number) {
  if (x > trail.at(-1)![0] + 6) return z
  let i = 1
  while (i < trail.length - 1 && x > trail[i][0]) i++
  const a = trail[i - 1], b = trail[i]
  const t = Math.min(1, (x - a[0]) / (b[0] - a[0]))
  const side = y - a[1] - t * (b[1] - a[1])
  const reach = Math.abs(side)
  const slot = smooth(676, 716, x) * (1 - smooth(814, 871, x))
  const w = 4.8 - 2.8 * slot
  const fit = 1 - smooth(w, w + 14 - 8.5 * slot, reach)
  const path = a[2] + (b[2] - a[2]) * t
  const surface = z + (path - z) * fit * (1 - smooth(1326, 1332, x))
  // Grade the uphill shoulder where the trail crosses a hollow in the
  // narrows. Keep a way back to the track without filling the river side.
  const shoulder = path - .83 * Math.max(0, side - w)
  return side > w ? surface + Math.max(0, shoulder - surface) * slot * (1 - smooth(10, 18, side)) : surface
}

// Split granite rises in broad steps. The buttresses and the top of
// the rim have independent rhythms so the skyline doesn't echo the river.
export function canyonHeight(x: number, y: number, folded: number) {
  const cy = channel(x), bank = width(x), d = Math.abs(y - cy) - bank
  const cut = x - 1350
  const wall = y < cy ? course(x, 3) - y : y - course(x, 4)
  const vein = 0.079 * x + 0.036 * y + 0.033 * folded
  const arch = Math.sin(vein) + 0.7 * Math.cos(1.83 * vein + 0.074 * y)
  const rib = 5.3 * arch + 1.8 * Math.cos(0.21 * x - 0.13 * y)
  const throat = smooth(1288, 1340, x)
  const foot = Math.max(wall + rib * (1 - 0.67 * throat), cut + 0.42 * rib)
  const height = 87 + 19 * Math.sin(0.036 * x + 0.018 * y) + 18 * arch + 0.58 * folded
  const flank = smooth(0, 18, foot) * 29 + smooth(13, 27, foot) * 9 +
    smooth(26, 42, foot) * 32 + smooth(43, 76, foot) * 34
  const peak = (u: number, v: number, w: number, d: number, tilt: number) =>
    Math.max(0, 1 - Math.hypot((x - u + (y - v) * tilt) / w, (y - v) / d))
  const crowns = Math.max(
    94 * peak(831, -118, 80, 151, 0.23), 74 * peak(882, 147, 116, 242, -0.46),
    76 * peak(985, -198, 167, 159, 0.68), 109 * peak(1081, 165, 133, 238, 0.38),
    86 * peak(1134, -139, 81, 245, -0.27), 92 * peak(1226, 211, 147, 217, -0.38),
    101 * peak(1264, -190, 126, 203, -0.49), 102 * peak(1384, -61, 128, 176, -0.58),
    97 * peak(1399, 44, 118, 194, 0.48), 54 * peak(1441, 279, 182, 239, 0.32),
  )
  const high = (flank / 104) * height + crowns * smooth(-8, 38, foot)
  const broken = Math.abs(Math.sin(0.093 * y + 0.021 * x + vein * 0.36))
  const ledges = 7 * Math.sin((high + 0.12 * x - 0.04 * y) * 0.174) - 15 * (1 - broken) ** 3
  const upland = smooth(66, 156, foot)
  let z = Math.max(0, high + ledges * smooth(4, 45, high))
  // Forested saddles separate the big faces from the watershed.
  const spine = Math.max(crowns,
    106 * peak(924, -482, 163, 284, 0.39), 109 * peak(1268, -602, 248, 311, -0.42),
    104 * peak(1112, 564, 224, 337, 0.54), 117 * peak(1486, 559, 192, 258, -0.58),
    88 * peak(1577, -207, 176, 313, 0.76))
  const divide = 39 + spine + 0.67 * folded + 9 * Math.sin(x * 0.022 - y * 0.014) +
    (0.6 * folded + 13 * arch - 14 * (1 - broken) ** 3) * smooth(16, 61, spine)
  z += (divide - z) * upland
  const flat = 2.73 + 0.97 * arch + 1.6 * Math.sin(x * 0.062 - y * 0.044) + 0.063 * folded
  z += flat + smooth(-26, 3, foot) * (6 + 2.8 * Math.sin(vein * 2.2))
  z += smooth(-30, 20, cut) * (51 + 9 * arch) * (1 - smooth(50, 216, Math.abs(y - cy)))
  z *= 0.18 + 0.82 * smooth(658, 732, x)
  if (z > 102) z = 102 + 65 * Math.tanh((z - 102) / 65)

  // The river bed is continuous below the water. It flattens over
  // rock sills in the rapids, then scours a deep pool on each bend.
  const flow = riverLevel(x)
  const edge = d + smooth(mouth, 682, x) * (0.73 * Math.sin(x * 0.45 + y * 0.31) + 0.47 * Math.cos(0.22 * x - 0.38 * y))
  const narrows = smooth(672, 714, x) * (1 - smooth(811, 854, x))
  const step = Math.max(1 - smooth(1, 7, Math.abs(x - 732)), 1 - smooth(1, 8, Math.abs(x - 790)))
  const grade = 0.5 + 0.15 * narrows + 0.38 * throat
  const bed = flow + Math.max(-3.6 + 1.23 * narrows + 2.07 * step, grade * edge)
  const bankRise = smooth(2, 19 - 10 * narrows - 12 * throat, edge)
  const lip = 1 - smooth(1345, sink, x)
  z += (bed - z) * (1 - bankRise) * lip
  if (x < 680) {
    const seam = Math.max(-4, Math.min(0, -1 + d * 0.5))
    z = seam + (z - seam) * smooth(mouth, 680, x)
  }
  if (x >= mouth) z = bench(x, y, z)
  if (x > 1314 && x < 1346 && y < -24 && y > -46) z = fallsShelf(x, y, z)
  for (const c of crags) {
    if (c === summit) continue
    const a = Math.abs(x - c.x), b = (y - c.y) * c.normal
    if (a > 32 || b < -32 || b > 38) continue
    const flat = c.x === 736 ? 4 : 8
    const amount = (1 - smooth(flat, flat + 12, a)) * smooth(c.x === 736 ? -6 : -22, -3, b) *
      (1 - smooth(2, 20, b))
    z += (c.z - z) * amount
  }
  z = abutments(x, y, summitHeight(x,y,z))
  const pad = Math.hypot(x - landing.x, y - landing.y)
  return z + (landing.z - z) * (1 - smooth(13, 31, pad))
}
