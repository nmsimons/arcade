import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { falls, limestone, mineHeight } from './mine.ts'

// Cross sections relative to the rock island, from the plunge pool to
// the sink. The two banks are independent, even in the narrow turns.
const cuts = [
  [1.3, -.96, 2.85], [1.85, -1.83, 3.73], [2.55, -2.75, 4.89],
  [3.16, -2.96, 5.08], [3.92, -2.83, 4.56], [4.53, -2.1, 4.09],
  [4.86, -.72, 3.67], [5.34, .65, 3.33], [5.91, .41, 3.37],
  [6.76, -.62, 2.13], [7.45, -1.5, .48], [8.07, -2.32, -.18],
  [8.8, -2.95, -.87], [9.55, -3.19, -1.25], [10.35, -3.02, -1.2],
  [11.19, -3.61, -1.78], [12.14, -4.97, -2.89], [12.96, -5.71, -3.63],
  [13.59, -6.52, -4.07], [14.54, -6.81, -4.54], [15.68, -6.92, -5.17],
  [16.42, -6.43, -5.37],
]

// Runoff surfaces beside a spring above the hollow, winds around the
// fin and sinks into rubble before the first rail. The two streams
// share their surveyed banks with the boot solver and paper map.
const spring = [
  [14.08, 1351.14, 1351.38], [14.31, 1351.14, 1352.41], [14.72, 1351.4, 1353.56],
  [15.23, 1352.36, 1354.03], [15.62, 1353.4, 1354.44], [16.16, 1354.06, 1354.73],
  [16.7, 1354.41, 1354.99], [17.08, 1354.81, 1356.23], [17.49, 1355.39, 1357.97],
  [17.93, 1356.74, 1358.42], [18.43, 1357.54, 1358.69], [19, 1358.22, 1359.14],
  [19.57, 1358.36, 1360.14], [20.08, 1358.55, 1360.94], [20.63, 1359.87, 1361.23],
  [21.1, 1360.5, 1361.34], [21.68, 1360.76, 1361.54], [22.2, 1360.64, 1361.47],
  [22.63, 1360.76, 1361.62], [23.25, 1360.81, 1361.84], [23.75, 1360.43, 1362.34],
  [24.3, 1360.21, 1363.08], [24.83, 1361.18, 1363.68], [25.32, 1362.25, 1363.52],
  [25.85, 1362.67, 1363.06],
]

function grain(x: number, k: number) {
  const v = Math.sin(x * 73.22 + k * 302.17) * 43758.5453
  return v - Math.floor(v)
}

function shoreline(cuts: number[][], x = 0, y = 0) {
  function section(i: number, t: number, axis: number) {
    const a = cuts[Math.max(0, i - 1)][axis], b = cuts[i][axis]
    const c = cuts[i + 1][axis], d = cuts[Math.min(i + 2, cuts.length - 1)][axis]
    return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  }
  return cuts.slice(0, -1).flatMap((_, i) => Array.from({ length: 6 }, (_, j) => {
    const t = j / 6
    const shore = (axis: number) => x + section(i, t, axis) + .146 * (grain(i * 6 + j, axis) - .5)
    return { y: y + section(i, t, 0), west: shore(1), east: shore(2) }
  }))
}

export const streamLevel = falls.z + .076
export const banks = shoreline(cuts, falls.x, falls.y)
export const runnel = shoreline(spring)
export function streamSurface(x: number, y: number) {
  return x < 1370 ? (mineHeight(x, y) ?? limestone(x, y)) + .048 : streamLevel
}

// Test the same strip as the rendered surface for each boot plant.
export function inStream(x: number, y: number) {
  const strip = x < 1370 ? runnel : banks
  if (y < strip[0].y || y >= strip.at(-1)!.y) return false
  let lo = 0, hi = strip.length - 1
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1
    if (strip[mid].y <= y) lo = mid
    else hi = mid
  }
  const a = strip[lo], b = strip[hi], t = (y - a.y) / (b.y - a.y)
  return x > a.west + (b.west - a.west) * t && x < a.east + (b.east - a.east) * t
}

// Water materials use the paint bytes for local flow coordinates.
function ink(u: number, v: number, tone: number) {
  const byte = (f: number) => Math.round(Math.min(1, Math.max(0, f)) * 255)
  return byte(u) << 16 | byte(v) << 8 | byte(tone)
}

type Sample = [Point, number]
function join(m: Mesh, a: Sample[], b: Sample[]) {
  for (let i = 1; i < a.length; i++) {
    for (const p of [a[i - 1], a[i], b[i], a[i - 1], b[i], b[i - 1]]) m.vertex(...p)
  }
}

// Fractured slate, with a darker wet foot and a sloping crown.
export function crag(m: Mesh, x: number, y: number, z: number, rx: number, ry: number, h: number, moss = false) {
  const sides = rx > .65 ? 8 : 6
  const seed = x + y * 8.13 + z
  const rock = [0x455363, 0x394958, 0x384557, 0x4f6271, 0x4c5968, 0x455863]
  const cap = moss ? [0x548474, 0x6e9581, 0x4a7973] : [0x667584, 0x566977, 0x788993]
  const knots = Array.from({ length: sides }, (_, i) => {
    const a = (i + .29 * grain(seed, i)) * 2 * Math.PI / sides
    const k = .83 + .29 * grain(seed, i + 3)
    const point = (r: number, height: number): Point =>
      [x + r * k * rx * Math.cos(a), y + r * k * ry * Math.sin(a), z + height * h]
    return [point(.83, 0), point(1, .33 + .19 * grain(seed, i + 6)),
      point(.5 + .31 * grain(seed, i + 7), .68 + .24 * grain(seed, i + 21))]
  })
  const peak: Point = [x - .22 * rx, y + .1 * ry, z + h]
  for (let i = 0; i < sides; i++) {
    const a = knots[i], b = knots[(i + 1) % sides]
    const k = Math.floor(6 * grain(i, seed))
    m.quad(a[0], b[0], b[1], a[1], 0x283645)
    for (const p of [a[1], b[1], a[2]]) m.vertex(p, rock[k])
    for (const p of [b[1], b[2], a[2]]) m.vertex(p, rock[(k + 1) % 6])
    for (const p of [a[2], b[2], peak]) m.vertex(p, cap[k % 3])
  }
}

function channel(m: Mesh, strip: typeof banks) {
  const sloped = strip === runnel
  const span = [.0, .034, .093, .18, .33, .5, .67, .82, .907, .966, 1]
  let last: Sample[] | undefined
  for (let i = 0; i < strip.length; i++) {
    const { y, west, east } = strip[i]
    const width = east - west
    const row = span.map((u, j): Sample => {
      const x = west + width * u
      const depth = Math.min(1, width * Math.min(u, 1 - u) * 1.38)
      const z = streamSurface(x, y) - (sloped ? .036 : .055) * (1 - depth) + depth * .016 * (grain(i, j) - .5)
      return [[x, y, z], ink(u, sloped ? (y - 14) / 12 : (y - falls.y) / 17, depth)]
    })
    m.material = sloped ? 24 : 6
    if (last) join(m, last, row)
    last = row
    m.material = 2
    for (const side of [-1, 1]) {
      const x = side < 0 ? west : east
      const r = grain(i, 4 * side)
      if (r < .66 || !sloped && y < 24) continue
      const size = (.054 + .36 * r ** 7) * (sloped ? .72 : 1)
      const centre = x + side * size * (grain(i, side) - .37)
      const bed = sloped ? limestone(centre, y) : falls.z
      crag(m, centre, y, bed - .043, size, size * 1.13, size * .75 + .034, r > .93)
      for (let k = 0; k < 3; k++) {
        const s = .034 + .12 * grain(i, side + k)
        crag(m, centre + side * (size + .15 * grain(i, k)), y + size * (k - 1),
          bed - .014, s, s * .76, .65 * s)
      }
    }
  }
}

// Horizontal velocity is constant after the lip. Sample equal time
// intervals down each arc so the streaks accelerate with the water.
function sheet(m: Mesh, x: number, y: number, z: number, width: number, drop: number,
  throwY: number, drift: number, seed: number) {
  m.material = 4
  let last: Sample[] | undefined
  const columns = Math.max(5, Math.round(width * 11))
  for (let i = 0; i <= 18; i++) {
    const t = i / 18
    const row = Array.from({ length: columns + 1 }, (_, j): Sample => {
      const u = j / columns, a = u - .5
      const spread = width * (1 - t * .31 + t * t * .5)
      const curl = .13 * Math.sin(a * 6 + seed) + .08 * (grain(j, seed) - .5)
      const point: Point = [
        x + t * drift + a * spread + t * (.077 * Math.sin(t * 5.7 + seed + a * 2.3) + .055 * grain(j, i)),
        y + t * (throwY + curl) + .058 * Math.sin(a * 4 + seed * 2) - a * a * .41,
        z - drop * t * t + .042 * Math.sin(a * 6 + seed),
      ]
      return [point, ink(u, t, seed)]
    })
    if (last) join(m, last, row)
    last = row
  }
}

function spray(m: Mesh, x: number, y: number, z: number, width: number, amount: number) {
  // Low tumbling foam and smaller free droplets use different flights.
  for (let i = 0; i < amount; i++) {
    const foam = i < amount * .5
    m.material = foam ? 7 : 9
    const u = grain(x, i), v = grain(y, i)
    const a = x + width * (u - .5), b = y + .44 * (v - .36)
    const r = foam ? .036 + .127 * grain(i, x + 8) : .008 + .026 * grain(i, y + 4)
    const code = ink(grain(i, 17), grain(i, 92), grain(i, 13))
    const top: Point = [a - .19 * r, b, z + (foam ? .69 : 1.6) * r]
    const base: Point = [a, b, z - r * .68]
    const sides = foam ? 6 : 4
    const points = Array.from({ length: sides }, (_, j): Point => {
      const t = 2 * Math.PI * j / sides + i
      return [a + Math.cos(t) * r, b + Math.sin(t) * r, z + .24 * r * grain(i, j)]
    })
    for (let j = 0; j < sides; j++) {
      const a = points[j], b = points[(j + 1) % sides]
      for (const p of [a, b, top, a, base, b]) m.vertex(p, code)
    }
  }
}

export function cascade(m: Mesh) {
  channel(m, runnel)
  channel(m, banks)
  // A slot in the column feeds the main fall. A broken buttress on
  // its west edge catches the smaller spill and splits it in two.
  m.material = 3
  const blocks = [
    [-.12, 1.99, -.3, 1.28, .87, 5.85], [2.45, 2.02, -.4, 1.07, .71, 6.9],
    [1.05, 1.9, 3.65, 1.54, .67, 2.29], [1.2, 1.87, 6.38, 2.16, .79, .98],
    [2.79, 1.98, 5.37, .69, .78, 2.18], [-.86, 2.25, -.47, .91, .87, 2.78],
    [-.44, 2.44, 1.38, .85, .65, 1.31], [-1.44, 2.36, -.36, .73, .74, 1.37],
    [2.44, 2.42, -.2, .84, .88, 3.13], [3.16, 2.32, -.16, .77, .86, 1.78],
    [3.8, 2.68, -.14, .81, .79, .95], [4.61, 3.39, -.19, .66, .46, .87],
    [-2.36, 2.86, -.18, .79, .53, .7], [-1.43, 4.58, -.18, .72, .47, .47],
    [3.12, 4.67, -.17, .67, .56, .53], [-.28, 3.81, -.11, .47, .36, .42],
  ]
  for (const [i, [x, y, z, rx, ry, h]] of blocks.entries())
    crag(m, falls.x + x, falls.y + y, falls.z + z, rx, ry, h, i >= 5 && i % 3 !== 1)
  // Dark clefts keep the source and the downstream sink legible.
  crag(m, 1391.08, 37.83, 8.68, .72, .62, 1.68, true)
  crag(m, 1393.26, 37.91, 8.74, .89, .68, 1.98)
  crag(m, 1392.17, 37.91, 9.63, 1.44, .71, 1.09)
  crag(m, 1393.78, 37.43, 8.69, .72, .53, .87, true)
  m.material = 10
  m.quad([1391.08, 37.59, 8.96], [1393.23, 37.59, 8.96], [1393.17, 37.59, 9.99], [1391.4, 37.59, 10.2], 0x0e2128)
  m.material = 3
  crag(m, 1397.38, 24.79, 10.46, .67, .63, 1.21)
  crag(m, 1397.7, 24.26, 13.46, .53, .55, 1.73)
  crag(m, 1398.65, 24.17, 13.68, .91, .62, 1.4)
  crag(m, 1399.87, 24.08, 14.29, .91, .54, .71)
  crag(m, 1398.61, 24.12, 15.26, 1.46, .68, .84)
  crag(m, 1399.84, 24.04, 15.09, .82, .59, .98)
  crag(m, 1397.81, 24.23, 15.03, .84, .63, .55)
  m.material = 10
  m.quad([1397.86, 24.29, 14.56], [1400.32, 24.32, 14.61], [1400.21, 24.33, 15.47], [1397.78, 24.3, 15.39], 0x0a2435)
  sheet(m, 1399.09, 24.33, 15.04, 1.38, 6.09, 1.26, .21, .06)
  sheet(m, 1399.92, 24.25, 14.91, .44, 5.95, .94, .22, .37)
  sheet(m, 1398.14, 24.33, 14.97, .82, 3.47, .72, -.48, .63)
  sheet(m, 1398.58, 24.36, 14.94, .18, 5.99, 1.32, -.21, .45)
  sheet(m, 1399.83, 24.35, 15.03, .26, 6.09, 1.44, .14, .51)
  sheet(m, 1397.6, 25, 11.6, .72, 2.66, .77, -.17, .81)
  sheet(m, 1397.18, 24.94, 11.49, .32, 2.53, .46, -.41, .94)
  spray(m, 1399.43, 25.55, streamLevel, 2.11, 330)
  spray(m, 1397.57, 25.04, 11.56, .71, 80)
  spray(m, 1397.26, 25.66, streamLevel, 1.19, 154)
  m.material = 2
}
