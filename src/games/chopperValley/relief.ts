import { bank, creek, dam, lakeHeight, west } from './lake.ts'
export { bank, creek }

// The survey and the rendered triangles share the same diagonal in each 8 m square.
const spacing = 8
export const extent = 848
export const boundary = 744
export const mapCenter = (boundary + west) / 2
export const mapRadius = (boundary - west) / 2
export const overviewRadius = Math.ceil(Math.hypot(mapRadius, boundary) / spacing) * spacing + 16
const left = west - (extent - boundary)
const stride = (extent - left) / spacing + 1
const rows = (2 * extent) / spacing + 1
export const lookout = { x: -164, y: -108, z: 42, name: 'Fire lookout' }

function smooth(a: number, b: number, n: number) {
  const t = Math.min(1, Math.max(0, (n - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// Walk round the rim from the downstream gorge. Low saddles separate
// the east buttress, southern tableland, dam pinnacles and north arête.
// Heights and setbacks vary independently so the skyline changes in plan too.
const skyline = [
  126, 114, 187, 86, 152, 132, 102, 176, 129, 159, 162, 78, 121, 181, 116, 155, 114, 178, 98, 152, 82, 148, 179, 136,
  120, 168, 116, 91, 157, 129, 190, 123,
]
function alpine(x: number, y: number, distance: number, folded: number) {
  if (distance <= 600) return 0
  const bearing = Math.atan2(y, x)
  const t = (16 * bearing) / Math.PI + 32 + folded * 0.005
  const i = Math.floor(t)
  const h = skyline[i % 32]
  const top = h + (skyline[(i + 1) % 32] - h) * smooth(0.06, 0.94, t - i)
  // Narrow runnels converge towards the crest. Their troughs carve
  // across the bedding, with wider fans of debris at their feet.
  const fold = bearing * 67 + 0.018 * distance + 0.95 * Math.sin(23 * bearing + distance * 0.025)
  const chute = (1 - Math.abs(Math.sin(fold))) ** 2
  const rib = 0.62 * Math.sin(39 * bearing + 0.022 * distance) + 0.38 * Math.cos(99 * bearing - 0.016 * distance)
  const crest = 762 + 15 * Math.sin(bearing * 7) + 10 * Math.cos(bearing * 13) - 0.42 * folded
  const toe = 633 + folded + 17 * Math.cos(bearing * 9)
  const apron = (distance - toe) / (crest - toe)
  const meadow = smooth(0, 0.75, apron) * (34 + 8 * rib)
  const wall = (distance - crest + 80 + 9 * rib - 14 * chute) / 80
  const rise = smooth(-0.14, 1.04, wall)
  const split =
    Math.sin(137 * bearing + 0.031 * distance + Math.sin(34 * bearing)) * Math.cos(55 * bearing + 0.018 * distance)
  const relief = (top - 34) * rise + (12 * rib - 22 * chute + 5 * split) * smooth(0.1, 0.82, apron)
  const z = meadow + relief
  const bed = z + 0.18 * folded + 4 * Math.sin(9 * bearing)
  const bench =
    Math.sin(0.29 * bed) * 2.3 +
    Math.sin(0.133 * bed + 1.2) * 3.4 -
    Math.sin(((z - 7.5 + folded * 0.13) * Math.PI * 2) / 37) * 4.9
  const slope = Math.max(0, z + smooth(19, 57, z) * bench)
  const descent = smooth(crest, crest + 98, distance)
  return smooth(600, 624, distance) * (slope * (1 - descent) + descent * (72 + 24 * rib + folded))
}

function survey(x: number, y: number) {
  // Overlapping spurs, with a low pass where the creek leaves the valley.
  const r = Math.hypot(x, y)
  const gorge = smooth(bank(x) + 9, 66, Math.abs(y - creek(x)))
  const distance = Math.max(Math.abs(x), Math.abs(y), r * 0.82)
  const folded =
    13 * Math.sin(0.041 * x + 0.024 * y) + 10 * Math.sin(0.055 * y - 0.021 * x) + 6 * Math.cos(0.081 * x - 0.062 * y)
  if (x <= dam.x - 108) return lakeHeight(x, y, folded)
  const ridge = 1 - Math.abs(Math.sin(0.021 * x + 0.018 * y + 0.65 * Math.sin(y * 0.061) + 0.46 * Math.cos(0.081 * x)))
  const scree = Math.sin(x * 3 + y) * Math.cos(4 * y - x * 7)
  // Preserve the crest of the spillway, the channel and the graded
  // access roads on the west bank.
  const peaks = alpine(x, y, distance, folded) * gorge
  // The tower occupies a spur of exposed granite. Leave a small level saddle
  // under the pad and tower, with a longer broken ridge to the northwest.
  const dx = x - lookout.x,
    dy = y - lookout.y
  const saddle = 1 - smooth(17, 43, Math.hypot(dx, Math.max(0, Math.abs(dy + 8) - 8)))
  const outcrop = (u: number, v: number, a: number, b: number) =>
    1 - smooth(0.3, 1, Math.hypot((dx - u) / a, (dy - v) / b) + folded * 0.008)
  const shelf = Math.max(
    saddle,
    0.89 * outcrop(-16, -18, 45, 48),
    0.69 * outcrop(-45, -38, 47, 56),
    0.48 * outcrop(-28, 7, 58, 27),
    0.48 * outcrop(22, -40, 24, 64),
    0.37 * outcrop(-68, -77, 65, 78),
    0.41 * outcrop(-3, 25, 20, 32),
  )
  // Timber country is divided by two long spines. Leave the river, the
  // stock road and the town floodplain clear.
  const spur =
    smooth(174, 285, Math.abs(y)) *
    smooth(130, 290, Math.abs(x)) *
    (1 - smooth(490, 690, r)) *
    (0.55 + 0.45 * Math.cos(0.021 * x + 0.009 * y + folded * 0.038))
  const hinterland = spur * (31 + folded * 0.74 + ridge * 48)

  const apron = smooth(0, 27, Math.max(Math.abs(x + 654) - 56, Math.abs(y - 51) - 38))
  const original = (
    (peaks + hinterland) * (1 - shelf) * apron +
    shelf * (lookout.z + (1 - shelf) * (ridge * 18 + folded * 0.54 + scree * 9))
  )
  if (x >= dam.x - 4) return original
  const transition = smooth(4, 108, dam.x - x)
  return original + (lakeHeight(x, y, folded) - original) * transition
}

const grid = Float32Array.from({ length: stride * rows }, (_, i) =>
  survey((i % stride) * spacing + left, Math.floor(i / stride) * spacing - extent),
)
export function terrainHeight(x: number, y: number) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 110) return 0
  const a = (x - left) / spacing,
    b = (y + extent) / spacing
  const i = Math.floor(a),
    j = Math.floor(b),
    u = a - i,
    v = b - j
  if (i < 0 || j < 0 || i >= stride - 1 || j >= rows - 1) return survey(x, y)
  const n = j * stride + i
  return u > v
    ? grid[n] * (1 - u) + grid[n + 1] * (u - v) + grid[n + stride + 1] * v
    : grid[n] * (1 - v) + grid[n + stride] * (v - u) + grid[n + stride + 1] * u
}

// Gradually widen the grid beyond reachable terrain, without cracks at the seam.
function axis(start: number, count: number) {
  return Array.from({ length: count + 24 }, (_, i) => {
    const n = i - 12
    const beyond = Math.max(0, -n, n - count + 1)
    return start + n * spacing + Math.sign(n) * beyond * beyond * 6.8
  })
}
export const columns = axis(left, stride)
export const contours = axis(-extent, rows)
