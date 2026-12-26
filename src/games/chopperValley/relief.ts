import { turnoff, cabinClearing } from './district.ts'
import { turnoffLane } from './roadSurvey.ts'
import { timberRange } from './timberRange.ts'
import { springGrade, timberGrade } from './lostTimber.ts'
import { lookoutTrail } from './lookout.ts'
import { reservoirWalks } from './reservoir.ts'
import { tunnel } from './blackwood.ts'
import { bank, creek, dam, lakeHeight, west } from './lake.ts'
import { canyonHeight, east, mouth } from './canyon.ts'
export { bank, creek }

// The survey and the rendered triangles share the same diagonal in each 8 m square.
const spacing = 8
export const extent = 848
export const boundary = 744
export const mapCenter = (east + west) / 2
export const mapRadius = (east - west) / 2
export const overviewRadius = Math.ceil(Math.hypot(mapRadius, boundary) / spacing) * spacing + 16
const left = west - (extent - boundary)
const stride = (east + extent - boundary - left) / spacing + 1
const rows = (2 * extent) / spacing + 1
export const lookout = { x: -164, y: -108, z: 42, name: 'Fire lookout', surface: 'grass' as const, corners: true }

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
  if (x >= 864) return canyonHeight(x, y, folded)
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
  if (x >= mouth) {
    const join = smooth(48, 170, Math.abs(y + 16))
    const t = 1 - join * (1 - smooth(784, 864, x))
    return original + (canyonHeight(x, y, folded) - original) * t
  }
  // The ridge comes right down to the portal. The last two road
  // triangles are cut out below, leaving the full slope over the bore.
  if (y >= 600 && y <= 704 && Math.abs(x - tunnel.x) < 48) {
    const dx = Math.abs(x - tunnel.x)
    const edge = smooth(24, 48, dx)
    // Leave the operator's desk and both doorsteps on the same bench.
    const ledge = smooth(8, 24, dx) * smooth(x>tunnel.x && dx<=24 ? 624 : 620, 654, y)
    const rock = Math.max(original, 17 + folded * 0.19)
    const crown = tunnel.roof + (rock - tunnel.roof) * smooth(648, 673, y)
    const grade = Math.max(rock * ledge, y < 648 ? 0 : crown)
    return grade + (original - grade) * edge
  }
  if (x >= dam.x - 4) return original
  const transition = smooth(4, 108, dam.x - x)
  return original + (lakeHeight(x, y, folded) - original) * transition
}

// Bench the hikes once, on the same survey used for feet, shadows and
// the rendered triangles. The grade eases back into the rock at the edges.
function bench(x:number,y:number,z:number,paths:number[][][], shelf=7.5) {
  let best=15,level=z
  for(const path of paths) for(let i=1;i<path.length;i++) {
    const [a,b,h]=path[i-1],[u,v,k]=path[i]
    if(x<Math.min(a,u)-best||x>Math.max(a,u)+best||y<Math.min(b,v)-best||y>Math.max(b,v)+best)continue
    const t=Math.max(0, Math.min(1, ((x-a)*(u-a)+(y-b)*(v-b))/((u-a)**2+(v-b)**2)))
    const d=Math.hypot(x-a-(u-a)*t,y-b-(v-b)*t)
    if(d>=best)continue
    best=d
    level=h+(k-h)*t
  }
  return z+(level-z)*(1-smooth(shelf,15,best))
}

// Cut a gentle grade into the spur, easing onto level ground at each end.
function cabinHill(x: number, y: number, z: number) {
  // A broad shoulder follows the lane. Taper back into the pasture
  // before either fence, leaving the hayfields at their original level.
  let distance = 48
  for (const [u, v] of turnoffLane) distance = Math.min(distance, Math.hypot(x - u, y - v))
  const shoulder = (1 - smooth(12, 48, distance)) * smooth(320, 336, y) * smooth(408, 392, y)
  const road = z + (turnoff.z * smooth(-48, -160, x) - z) * shoulder
  // Keep the porch, parking and grass landing area on the same level.
  // Include the corners of the terrain triangles under the skids.
  const yard = Math.hypot(Math.max(0, Math.abs(x - turnoff.x) - 12),
    Math.max(0, Math.abs(y - turnoff.y + 7) - 14))
  const grass = Math.hypot(x - cabinClearing.x, y - cabinClearing.y) - 14
  return turnoff.z + (road - turnoff.z) * smooth(7, 31, Math.min(yard, grass))
}

const grid = Float32Array.from({ length: stride * rows }, (_, i) => {
  const x=(i%stride)*spacing+left,y=Math.floor(i/stride)*spacing-extent
  const z=survey(x,y)
  if (x > -248 && x < -32 && y > 296 && y < 408) return cabinHill(x, y, z)
  if(x>-198 && x< -112 && y> -194 && y< -120) return bench(x,y,z,[lookoutTrail])
  if(x>=-1256 && x< -680 && y>=-292 && y<=298) {
    if(x>=-696 && y>=24)return z
    // Seat the steel deck just above the lip on both abutments. A vertex
    // flush with the deck would flicker and tilt a boot towards the gorge.
    if(Math.abs(x-dam.x)<=4 && Math.abs(y-dam.y)<42) {
      const offset=Math.abs(y-dam.y)
      if(offset>30) return dam.crest-.058
      if(offset>21) return dam.crest-5
    }
    return bench(x,y,z,reservoirWalks,x> -785 ? 10.75 : 8.5)
  }
  return z
})
export const cut = { left: mouth, right: 1408, top: -184, bottom: 128, step: 2 }
export const treeLine = 82
const cliffRise = 1.5 * Math.SQRT2 * cut.step

// A long cut across the fall line pleats a cliff, exposing a sunlit
// tooth every two metres. Above the trees, take the shorter diagonal
// only if BOTH original faces are steeper than the 55° scramble limit.
// Each contains the same diagonal, so its rise alone is a lower bound.
export function cliffDiagonal(a: number, b: number, c: number, d: number) {
  return Math.min(a, b, c, d) > treeLine && Math.abs(a - c) > Math.max(Math.abs(b - d), cliffRise)
}

function sample(grid: Float32Array, stride: number, a: number, b: number, fine = false) {
  const i = Math.floor(a),
    j = Math.floor(b),
    u = a - i,
    v = b - j
  const n = j * stride + i
  const nw = grid[n], ne = grid[n + 1], se = grid[n + stride + 1], sw = grid[n + stride]
  if (fine && cliffDiagonal(nw, ne, se, sw)) {
    return u + v <= 1
      ? nw * (1 - u - v) + ne * u + sw * v
      : se * (u + v - 1) + sw * (1 - u) + ne * (1 - v)
  }
  return u > v
    ? nw * (1 - u) + ne * (u - v) + se * v
    : nw * (1 - v) + sw * (v - u) + se * u
}

// Give the narrow walking benches, whitewater and climbing approaches a
// two-metre mesh. All four edges interpolate the coarser triangles, so
// there is no seam to catch the light or a descending boot.
const nx = (cut.right - cut.left) / cut.step + 1
const ny = (cut.bottom - cut.top) / cut.step + 1
const detail = Float32Array.from({ length: nx * ny }, (_, i) => {
  const u = i % nx, v = Math.floor(i / nx)
  const x = cut.left + u * cut.step, y = cut.top + v * cut.step
  if (!v || v === ny - 1 || u === nx - 1 || (!u && (y < -64 || y > 32)))
    return sample(grid, stride, (x - left) / spacing, (y + extent) / spacing)
  return survey(x, y)
})
// Keep the forest seed sequence tied to the original hills, then seat
// surviving trees on the excavated terrain just like boots and skids.
const timberLeft = 440, timberTop = 136
const timberRight = left + spacing * (stride - 1)
const timberStride = (timberRight - timberLeft) / spacing + 1
const graded = Float32Array.from({ length: timberStride * ((extent - timberTop) / spacing + 1) }, (_, i) => {
  const x = timberLeft + (i % timberStride) * spacing, y = timberTop + Math.floor(i / timberStride) * spacing
  const edge = Math.min(x - timberLeft, y - timberTop, timberRight - x, extent - y)
  return timberGrade(x, y, timberRange(x, y, forestHeight(x, y), edge))
})
function timberHeight(x: number, y: number) {
  return sample(graded, timberStride, (x - timberLeft) / spacing, (y - timberTop) / spacing)
}
export const springs = { left: 1200, right: 1320, top: 600, bottom: 728, step: 1 }
export const springColumns = Array.from({ length: springs.right - springs.left + 1 }, (_, i) => springs.left + i)
export const springContours = Array.from({ length: springs.bottom - springs.top + 1 }, (_, i) => springs.top + i)
const springGrid = Float32Array.from({ length: springColumns.length * springContours.length }, (_, i) => {
  const x = springColumns[i % springColumns.length], y = springContours[Math.floor(i / springColumns.length)]
  return springGrade(x, y, timberHeight(x, y))
})
export function terrainHeight(x: number, y: number) {
  if (x >= springs.left && x < springs.right && y >= springs.top && y < springs.bottom)
    return sample(springGrid, springColumns.length, x - springs.left, y - springs.top)
  if (x >= timberLeft && x < timberRight && y >= timberTop && y < extent) return timberHeight(x, y)
  return forestHeight(x, y)
}

export function forestHeight(x: number, y: number) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 110) return 0
  if (y > 640 && y < 648 && Math.abs(x - tunnel.x) < 8) return 0
  if (x >= cut.left && x < cut.right && y >= cut.top && y < cut.bottom)
    return sample(detail, nx, (x - cut.left) / cut.step, (y - cut.top) / cut.step, true)
  const a = (x - left) / spacing, b = (y + extent) / spacing
  if (a < 0 || b < 0 || a >= stride - 1 || b >= rows - 1) return survey(x, y)
  return sample(grid, stride, a, b)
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
export const reachColumns = Array.from({ length: nx }, (_, i) => cut.left + i * cut.step)
export const reachContours = Array.from({ length: ny }, (_, i) => cut.top + i * cut.step)
