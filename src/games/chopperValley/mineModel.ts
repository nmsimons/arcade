import type { Cell, Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { ladderFrame } from './access.ts'
import { lettering } from './lettering.ts'
import { minePassage, reflectivePaint } from './finishes.ts'
import { chimneyEdges, chimneyShoulder } from './chimney.ts'
import { pitch } from './gym.ts'
import { cascade, crag } from './mineWater.ts'
import { brokenWheel, chimney, chimneyRim, inHollow, limestone, crankAngle, gateX, mineBounds, mineHeight, mineLadder, mineSign, wheel, wheelPoint } from './mine.ts'

const oak = 0x976343, tie = 0x75513f, end = 0xc5935c, iron = 0x434955
const gold = 0xffb338, enamel = 0x22605c
// East, south, west, north. Use the surveyed face, independent of
// facet normals, for the wall and everything fastened to it.
const wallFace = 13, northWall = wallFace + 3
const identity = (p: Point) => p

function arch(m: Mesh, x: number, y: number, z: number, half: number) {
  const kind = m.material
  for (const side of [-1, 1]) {
    if (kind === 3) m.material = 19
    const edge = y + side * half
    m.box(x - .17, edge - .16, z - .18, .34, .32, 3.92, oak)
    m.box(x - .19, edge - .18, z + .14, .38, .36, .32, iron)
    m.box(x - .18, edge - .17, z + .55, .36, .34, .15, gold)
    for (const h of [2.48, 3.43]) m.tube([x - .19, edge, z + h], [x + .19, edge, z + h], .062, iron, 6)
    if (kind === 3) m.material = 17
    m.tube([x, edge, z + 2.3], [x, edge - side * 1.19, z + 3.66], .21, end, 4)
  }
  m.box(x - .22, y - half - .29, z + 3.55, .44, 2 * half + .58, .38, oak)
  m.material = kind
}

function lantern(m: Mesh, x: number, y: number, z: number) {
  const kind = m.material
  if (kind === 8) m.material = 40
  m.box(x - .14, y - .14, z - .17, .28, .28, .37, 0xffcc65)
  m.material = kind
  for (const h of [-.21, .19]) m.box(x - .17, y - .17, z + h, .34, .34, .06, iron)
  m.tube([x, y, z + .22], [x, y, z + .58], .022, iron, 5)
}

// On the far side of the path from the main landing. The arrow points
// east on both faces and picks up the orange caps farther up the trail.
function trailSign(cell: Cell) {
  const { x, y, w, d, h } = mineSign
  const m = cell(x, y), place = m.transform, kind = m.material
  const start = m.data.length, parts = m.parts.length
  m.material = 8
  m.box(x - .11, y - .095, h - 2.46, .22, .19, 1.89, tie)
  m.box(x - .13, y - .11, h - 2.17, .26, .22, .31, iron)
  m.box(x - w, y - d, h - .89, 2 * w, d * 2, .89, oak)
  m.box(x - w, y - d, h - .054, 2 * w, d * 2, .061, end)
  for (const side of [-1, 1]) {
    m.transform = ([a, b, z]) => [x + side * a, y + side * b, h - .45 + z]
    m.box(-w + .058, -d - .026, -.37, 2 * w - .116, .03, .74, enamel)
    for (const z of [-.33, .33]) m.box(-.034, -d - .047, z - .022, .068, .022, .044, iron)
    m.material = reflectivePaint
    lettering(m, 'MINE', -.32 * side, -d - .031, -.222, .09, 0xffefc7)
    for (let i = -3; i <= 3; i++) {
      const tip = 1.21 - Math.abs(i) * .091
      m.box(side * tip - .09, -d - .034, i * .09 - .045, .18, .01, .09, 0xffa22d)
    }
    m.box(.864 * side - .294, -d - .036, -.065, .588, .011, .13, 0xffa22d)
    m.material = 8
  }
  m.parts.length = parts
  m.part(start, mineSign)
  m.transform = place
  m.material = kind
}

function chimneyMouth(cell: Cell) {
  const { x, y, z } = chimney
  const m = cell(x, y), kind = m.material
  m.material = minePassage
  const center: Point = [x, y + 2.5, z]
  for (let i = 0; i < chimneyRim.length; i++) {
    const [a, b] = chimneyRim[i], [u, v] = chimneyRim[(i + 1) % chimneyRim.length]
    m.vertex(center, 0x0b1420)
    m.vertex([x + a, y + b, z], 0x142136)
    m.vertex([x + u, y + v, z], 0x142136)
  }
  m.material = 8
  for (const side of [-1, 1]) {
    const ax = x + 2.26 * side
    m.object(() => {
      m.cone(ax, y - .57, z - .09, .23, .204, .23, 0x404045, 7)
      m.cone(ax, y - .57, z + .14, .083, .079, .47, iron, 6)
      m.material = reflectivePaint
      m.cone(ax, y - .57, z + .39, .107, .092, .24, 0xff7920, 6)
      m.cone(ax, y - .57, z + .51, .11, .11, .064, 0xffebbe, 6)
      m.material = 8
      m.tube([ax, y - .57, z + .12], [ax + .53 * side, y - 1.13, z + .07], .052, gold, 6)
      m.cone(ax + .53 * side, y - 1.13, z - .17, .14, .085, .29, iron, 6)
    })
  }
  for (let i = 0; i < 42; i++) {
    const loop = (j: number): Point => [x + 3.12 + .31 * Math.cos(j * .68),
      y - .66 + .19 * Math.sin(j * .68), z + .025 + .006 * j]
    m.tube(loop(i), loop(i + 1), .034, i % 4 ? 0xc57836 : gold, 5)
  }
  // Low broken rocks pick out the far rim against the canyon wall.
  for (const [i, [a, b]] of chimneyRim.entries()) {
    if (b < 1) continue
    const r = .21 + .26 * noise(a, b, 0)
    m.cone(x + a * 1.48, y + 2.5 + (b - 2.5) * 1.46, z - .24, r * 1.25, r * .59, r + .12, stone[i % 6], 5)
  }
  m.material = kind
}

export function mineTrail(cell: Cell, ground: (x: number, y: number) => number) {
  trailSign(cell)
  chimneyMouth(cell)
  // Orange cairns mark the trail to the climbing wall.
  for (const [x, y] of [[1067, 39.5], [1088, 37], [1142, 40], [1184, 49], [1224, 35], [1249, 13.8],
    [1270, -.3], [1294, 4.67], [1297.68, 8.2], [1290.24, 13.53]]) {
    const m = cell(x, y), z = ground(x, y)
    const kind = m.material
    m.material = 8
    m.object(() => {
      m.cone(x, y, z - .17, .43, .32, .42, 0x66676a, 6, .82)
      m.cone(x + .03, y, z + .25, .32, .25, .17, 0xb1a490, 5, .93)
      m.cone(x - .06, y, z + .42, .25, .16, .14, 0x868080, 6)
      m.material = reflectivePaint
      m.cone(x, y, z + .56, .14, .12, .11, 0xf39332, 5)
    })
    m.material = kind
  }
}

const rock = [0x687180, 0x596476, 0x576578, 0x777e82, 0x657482, 0x46576b]
const stone = [0x8c796c, 0x806d63, 0x796a5d, 0x908074, 0x7e7169, 0x948576]
function noise(x: number, y: number, i: number) {
  const v = Math.sin(x * 91.13 + y * 36.41 + i * 113.27) * 43758.5453
  return v - Math.floor(v)
}

function shade(rgb: number, amount: number) {
  return Math.round((rgb >> 16) * amount) << 16 |
    Math.round(((rgb >> 8) & 255) * amount) << 8 | Math.round((rgb & 255) * amount)
}

// Earth from the dig mixes into the grey wash at both ends of the
// lower track. Sample in world space so the palette crosses tile edges.
function sediment(x: number, y: number, cave: boolean) {
  if (y < 14) return cave ? 0x868881 : 0x94765b
  const rough = .94 * (noise(x, y, 33) - .5) + .35 * Math.sin(.76 * y)
  const ore = Math.min(1, Math.max(0, Math.min(x - 1366, 1386 - x) * .21 + rough * .36))
  return Math.round(134 + 14 * ore) << 16 | Math.round(136 - 18 * ore) << 8 | Math.round(129 - 38 * ore)
}

function floorTone(x: number, y: number, z: number, cave: boolean) {
  const high = (a: number, b: number) => {
    const h = mineHeight(a, b)
    return h === undefined || (!inHollow(a, b) && Math.abs(h - z) > .05)
  }
  const edge = high(x - 1, y - 1) || high(x, y - 1) || high(x - 1, y) || high(x, y)
  return shade(sediment(x, y, cave), (edge ? .55 : .82) + .21 * noise(x, y, 1))
}

// Break the flat survey into low facets of sand and scree. Shared corner
// colours carry the contact shade of the walls, especially at a riser.
function floor(m: Mesh, x: number, y: number, z: number, cave: boolean) {
  const color = sediment(x + .5, y + .5, cave)
  const corner = (u: number, v: number) => floorTone(u, v, z, cave)
  const pin: Point = [x + .22 + .56 * noise(x, y, 2), y + .21 + .58 * noise(x, y, 3), z]
  const corners: Point[] = [[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]]
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4]
    m.vertex(a, corner(a[0], a[1]))
    m.vertex(b, corner(b[0], b[1]))
    m.vertex(pin, shade(color, .82 + .21 * noise(x, y, i)))
  }
  if (noise(x, y, 8) > .87) {
    const n = 2 + 5 * noise(x, y, 9)
    for (let i = 0; i < n; i++) {
      const r = .025 + .11 * noise(x, y, i)
      m.cone(x + .13 + .74 * noise(y, x, i), y + .1 + .8 * noise(y, i, x), z - .015,
        r, .54 * r, r * .51, (cave ? rock : stone)[i % 6], 5, .68)
    }
  }
}

// Broken limestone, with strata continuing through the grade. Use the
// same diagonal as the foot solver. Seams between cells share a colour.
function shale(m: Mesh, x: number, y: number) {
  const corners: Point[] = [[x, y, limestone(x, y)], [x + 1, y, limestone(x + 1, y)],
    [x + 1, y + 1, limestone(x + 1, y + 1)], [x, y + 1, limestone(x, y + 1)]]
  const tones = corners.map(([a, b, z]) => floorTone(a, b, z, true))
  for (const i of [0, 1, 2, 0, 2, 3]) m.vertex(corners[i], tones[i])
  if (noise(x, y, 32) < .69) return
  const a = x + .3 + .4 * noise(x, y, 1), b = y + .34 + .32 * noise(x, y, 9)
  for (let i = 0; i < 5; i++) {
    const u = a - .29 + .58 * noise(y, i, x), v = b - .22 + .44 * noise(x, i, y)
    const r = .024 + .134 * noise(x, y, i)
    crag(m, u, v, mineHeight(u, v)! - r * .29, r, r * .74, r * .77)
  }
}

function lip(m: Mesh, a: number, b: number, u: number, v: number, z: number, high: number) {
  // One battered section of the haulage deck is exposed on each side.
  if (z === 11.3) {
    m.quad([a, b, z], [u, v, z], [u, v, high], [a, b, high], 0x3d302c)
    for (let j = 0; j < 5; j++)
      m.box(a - .04, Math.min(b, v), z + j * .34, .08, 1, .31, (j + b) % 2 ? tie : oak)
    return
  }
  const mid: Point = [
    (a + u) / 2 - (v - b) * .18, (b + v) / 2 + (u - a) * .18,
    z + (high - z) * (.21 + .57 * noise(a, b, 9)),
  ]
  const corners: Point[] = [[a, b, z], [u, v, z], [u, v, high], [a, b, high]]
  for (let i = 0; i < 4; i++) {
    const color = rock[Math.floor(6 * noise(a, b, i))]
    for (const p of [corners[i], corners[(i + 1) % 4], mid]) m.vertex(p, color)
  }
}

const layers = [8.93, 9.67, 10.83, 12.36, 13.29, 14.86, 16.94, 20.82]
function granite(a: number, b: number, k: number): Point {
  // A ledge ends on the survey line. Keep the rock on that same
  // vertical edge up to the higher floor, including the corners of
  // the shaft. Displacing the two independently opens a slit.
  let low = Infinity, high = -Infinity, count = 0, east = 0, south = 0
  for (let x = a - 1; x <= a; x++) for (let y = b - 1; y <= b; y++) {
    const z = mineHeight(x, y)
    if (z !== undefined) {
      count++
      east += x === a ? 1 : -1
      south += y === b ? 1 : -1
      low = Math.min(low, z)
      high = Math.max(high, z)
    }
  }
  const hollow = a <= 1370 && b >= 14 && b <= 27
  const joined = !hollow && (a === mineBounds.left || (a >= 1352 && a <= 1357 && b === 8) || (low < high && (!k || layers[k - 1] <= high + .42)))
  // Bevel isolated corners of the natural passage into the next
  // facet. The survey still defines the two mouths and all holds.
  const curve = hollow && b > 14 && b < 27 && a < 1370 ?
    (count === 1 ? .32 : count === 3 ? -.32 : 0) : 0
  const relief = joined ? 0 : [.04, .49, .72, .57, .46, .74, 1.05, 1.16][k]
  // Keep the roof clear of the timber lintels even at the lowest facet.
  const tunnel = a <= 1382 && (b >= 24 && a >= 1370 ? k === 4 : k === 6)
  return [
    a + east * curve + relief * (noise(a, b, k) - .5),
    b + south * curve + relief * (noise(a, b, k + 2) - .5),
    layers[k] + (tunnel ? .52 : 0) + (k ? .84 * (noise(a, b, k + 5) - .5) : 0),
  ]
}

// The fault over the grotto narrows to a point at each end. Share the
// cuts between adjoining facets so the sliver of sky stays continuous.
function skylight(m: Mesh, a: Point, b: Point, c: Point, d: Point, y: number) {
  function split(p: Point, q: Point, row: number, side: number): Point {
    const t = [.53, .41, .65, .56][row] + side * [0, .21, .16, 0][row]
    return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]
  }
  const left = split(a, b, y - 3, -1), right = split(a, b, y - 3, 1)
  const nextLeft = split(d, c, y - 2, -1), nextRight = split(d, c, y - 2, 1)
  m.quad(a, left, nextLeft, d, 0x789194)
  m.quad(left, right, nextRight, nextLeft, 0xfffada)
  m.quad(right, b, c, nextRight, 0x677987)
}

// Short quartz lips follow the same pitch as the pilot's hands and toes.
// Only the near fault continues below the shoulder to the survey floor.
function chimneyHolds(m: Mesh) {
  for (const [i, e] of chimneyEdges.entries()) {
    const x = chimney.inside.x + (e.x - chimney.x)
    const y = chimney.inside.y + (e.y - chimney.y)
    for (let row = 0; ; row++) {
      const z = chimney.floor + .27 + row * pitch
      if (z > chimney.z - .17) break
      if (i && z < chimneyShoulder) continue
      m.material = z < chimneyShoulder ? northWall : 22
      const point = (u: number, out: number, h: number): Point =>
        [x + u * e.dx + out * e.dy, y + u * e.dy - out * e.dx, z + h]
      let start = .02 + Math.min(e.length * .13, .32) * noise(row, i, 9)
      for (let j = 0; start < e.length - .16; j++) {
        const n = (k: number) => noise(i, row, 7 * j + k)
        const end = Math.min(e.length - .02, start + .31 + 1.18 * n(0))
        const reach = .032 + .057 * n(1)
        const tilt = .14 * (n(2) - .5)
        const a = point(start, -.11, tilt), b = point(end, -.11, -tilt)
        const c = point(end - .07, reach * .72, -tilt), d = point(start + .06, reach, tilt)
        const toe = point(start + (.14 + .7 * n(3)) * (end - start), .019, -.055 - .24 * n(4))
        const tone = n(5) < .15 ? 0xc8a883 : 0xa2b6c1
        const vein = noise(row, i, 1) + n(6)
        m.quad(a, b, c, d, shade(tone, .51 + .28 * vein))
        m.quad(d, c, toe, a, shade(tone, .45 + .12 * n(0)))
        for (const p of [c, b, toe]) m.vertex(p, shade(tone, .47))
        start = end + .018 + .31 * n(5)
      }
    }
  }
}

// Continue the rock behind a cut through the shaft. The centre of this
// section clears the widest corner of the opening at every azimuth. Its
// two wings come forward to meet the exposed sides at the lip.
function shaftBacking(m: Mesh) {
  const { x, y, z } = chimney.inside
  m.material = 23
  const at = (i: number, k: number): Point => {
    const wing = Math.min(2.94, Math.max(0, Math.abs(i) - 1) * 1.39)
    return [x + i * 1.94 + .45 * noise(i, k, 23),
      y + 2.5 + 3.32 - wing + noise(i, k, 19) * .2,
      z - (k ? k * 2.15 + noise(i, k, 19) : 0)]
  }
  for (let i = -9; i < 9; i++) for (let k = 0; k < 7; k++) {
    const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1)
    const light = rock[Math.floor(noise(i, k, 27) * rock.length)]
    const dark = rock[Math.floor(noise(i, k, 29) * rock.length)]
    for (const v of [a, b, c]) m.vertex(v, light)
    for (const v of [a, c, d]) m.vertex(v, dark)
  }
}

// Match the twenty surveyed roof edges to the irregular outline in the
// granite cap. The near face stays plumb for the pilot's boot contacts.
function chimneyWalls(m: Mesh) {
  const { x, y, z } = chimney.inside
  const rim: Point[] = []
  const pieces = [5, 1, 1, 1, 1, 1, 3, 1, 1, 2, 1, 2]
  for (let i = 0; i < pieces.length; i++) {
    const [a, b] = chimneyRim[i], [u, v] = chimneyRim[(i + 1) % pieces.length]
    for (let j = 0; j < pieces[i]; j++) {
      const t = j / pieces[i]
      rim.push([x + a + (u - a) * t, y + b + (v - b) * t, z])
    }
  }
  m.material = 22
  let ring = rim.map((_, i) => granite(x + 2.5 - Math.min(i, 5) + Math.min(5, Math.max(0, i - 10)),
    y + Math.min(5, Math.max(0, i - 5)) - Math.max(0, i - 15), 6))
  for (let k = 0; k <= 9; k++) {
    const next = k === 9 ? rim : rim.map(([a, b], i): Point => {
      const relief = i <= 5 ? 0 : .022 * noise(i, k, 0)
      const h = chimneyShoulder + (z - chimneyShoulder) * k / 9
      return [a + (a - x) * relief, b + (b - y - 2.5) * relief,
        h + (k ? .93 * (noise(i, k, 1) - .5) : 0)]
    })
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length
      const tone = Math.floor(6 * noise(i, k, 2))
      for (const v of [ring[i], ring[j], next[i]]) m.vertex(v, rock[tone])
      for (const v of [next[i], ring[j], next[j]]) m.vertex(v, rock[(tone + 1) % 6])
    }
    ring = next
  }
  chimneyHolds(m)
  shaftBacking(m)
  // Daylight looking straight up from the bottom.
  m.material = 8
  for (let i = 0; i < rim.length; i++) {
    for (const v of [rim[i], rim[(i + 1) % rim.length], [x, y + 2.5, z] as Point]) m.vertex(v, 0xffffff)
  }
}

function geology(m: Mesh) {
  chimneyWalls(m)
  const { left, right, top, bottom } = mineBounds
  for (let x = left; x < right; x++) for (let y = top; y < bottom; y++) {
    const z = mineHeight(x, y)
    if (z === undefined) continue
    const hollow = inHollow(x, y)
    const cave = x >= 1382 || x < 1358 || hollow
    const palette = cave ? rock : stone
    // The inspection view can look straight up. Fit the roof to the
    // same rings as the walls and leave a sliver of sky over the quartz.
    m.material = 8
    const roof = x >= 1382 ? 7 : x >= 1370 && y >= 24 ? 4 : 6
    const a = granite(x, y, roof), b = granite(x + 1, y, roof)
    const c = granite(x + 1, y + 1, roof), d = granite(x, y + 1, roof)
    if (x === 1399 && y < 6) skylight(m, a, b, c, d, y)
    else if (x === 1358 && y >= 17 && y < 20) skylight(m, a, b, c, d, y - 14)
    else if (!(x >= 1352 && x < 1357 && y >= 8 && y < 13)) {
      for (const p of [a, b, c]) m.vertex(p, palette[(x + y) % 6])
      for (const p of [a, c, d]) m.vertex(p, palette[(x + y + 2) % 6])
    }
    // Where each low tunnel opens into the cavern, close the space
    // between the two ceilings with the same rings as the side walls.
    if (x === 1381) {
      for (let k = roof; k < 7; k++)
        m.quad(granite(x + 1, y, k), granite(x + 1, y + 1, k),
          granite(x + 1, y + 1, k + 1), granite(x + 1, y, k + 1), rock[(y + k) % 6])
    }
    if (x === 1369 && y >= 24) {
      for (let k = 4; k < 6; k++)
        m.quad(granite(x + 1, y, k), granite(x + 1, y + 1, k),
          granite(x + 1, y + 1, k + 1), granite(x + 1, y, k + 1), rock[k])
    }
    m.material = 1
    if (hollow) shale(m, x, y)
    else if (!cave && y < 14 && z === 13) m.sheet(x, y, z, 1, 1, 0x533d33)
    else floor(m, x, y, z, cave)
    for (let i = 0; i < 4; i++) {
      const dx = [1, 0, -1, 0][i], dy = [0, 1, 0, -1][i]
      const high = mineHeight(x + dx, y + dy)
      if (high !== undefined && (high <= z || hollow || inHollow(x + dx, y + dy))) continue
      const a = x + .5 + .5 * (dx + dy), b = y + .5 + .5 * (dy - dx)
      const u = a - dy, v = b + dx
      if (high !== undefined) {
        m.material = 2
        lip(m, a, b, u, v, z, high)
        continue
      }
      m.material = wallFace + i
      // Shared strata meet around corners. The deeper face continues
      // below the higher ledge, so no light leaks through at the lip.
      const foot = hollow ? Math.min(limestone(a, b), limestone(u, v)) : z
      // Fan the floor out under the rock face so a slanted slab
      // cannot leave a black seam along the foot of the wall.
      if (hollow) {
        m.material = 2
        const za = limestone(a, b), zb = limestone(u, v)
        m.quad([a, b, za], [u, v, zb], [u + .7 * dx, v + .7 * dy, zb - .19],
          [a + .7 * dx, b + .7 * dy, za - .19], 0x424955)
        m.material = wallFace + i
      }
      for (let k = 0; k < layers.length - 1; k++) {
        if (layers[k + 1] < foot - .47) continue
        if (k === 6 && x >= 1352 && x < 1357 && y === 8 && dy === -1) continue
        const tone = Math.floor(noise(a, b, k) * 6)
        const A = granite(a, b, k), B = granite(u, v, k)
        const C = granite(u, v, k + 1), D = granite(a, b, k + 1)
        for (const point of [A, B, C]) m.vertex(point, palette[tone])
        for (const point of [A, C, D]) m.vertex(point, palette[(tone + 2) % 6])
      }
      // Loose talus tucked into the edge, clear of the walking line.
      for (let j = 0; j < (cave ? 3 : 1); j++) {
        const size = .12 + (cave ? .48 : .27) * noise(u, v, j)
        const t = (j + .5) / 3
        if (hollow) {
          const x = a - dy * t, y = b + dx * t
          crag(m, x + dx * size * .24, y + dy * size * .24, limestone(x, y) - .14,
            size, size * .84, size * (.72 + noise(a, b, j)), j === 1)
          continue
        }
        m.cone(a - dy * t + dx * size * .4, b + dx * t + dy * size * .4, z - .05,
          size, .45 * size, size * (.6 + noise(a, b, j)), palette[(x + y + j) % 6], 5)
      }
    }
  }
}

function sleeper(m: Mesh, x: number, y: number, z: number) {
  const skew = .17 * (noise(x, y, 3) - .5)
  m.box(x, y - 1.02 + skew, z + .024, .21, 2.04, .05, shade(tie, .78 + .39 * noise(x, y, 4)))
  for (const side of [-1, 1]) {
    const edge = y + side * .65
    m.sheet(x + .016, edge - .159, z + .079, .178, .318, 0x453a39)
    m.box(x + .061, edge + .115 * side - .029, z + .08, .062, .058, .026, 0x836657)
  }
}

function rails(m: Mesh, left: number, right: number, y: number, z: number, deck: boolean) {
  m.material = 2
  for (let x = left; x < right; x += .5) {
    if (deck) {
      const plank = shade(oak, .74 + noise(x, y, 0) * .28)
      m.box(x, y - 2.96, z - .19, .476, 5.92, .21, plank)
      if (x % 1 === 0) for (const side of [-1, 1])
        m.box(x + .17, y + side * 2.01, z + .022, .084, .084, .016, iron)
    }
    sleeper(m, x, y, z)
  }
  for (const side of [-1, 1]) {
    m.box(left, y + side * .65 - .052, z + .075, right - left, .104, .07, 0x6b5349)
    m.box(left, y + side * .65 - .055, z + .145, right - left, .11, .018, 0xb7a582)
    for (let x = left + 2; x < right - .5; x += 4) {
      m.box(x - .14, y + side * .65 - .074, z + .086, .36, .148, .048, iron)
      m.sheet(x, y + side * .65 - .054, z + .166, .038, .108, 0x433937)
    }
  }
}

function trestle(m: Mesh) {
  rails(m, 1358, 1364, 11, 13, true)
  rails(m, 1368, 1380, 11, 13, true)
  for (const side of [-1, 1]) {
    // Buckled rail ends and the scattered ties below pick out both
    // edges, even when the floor of the gap is out of view.
    const y = 11 + side * .65
    m.tube([1364, y, 13.108], [1364.52 + .22 * side, y + .07, 12.86], .065, 0x996644, 5)
    m.tube([1368, y, 13.108], [1367.48 + .21 * side, y - .14, 12.73], .065, 0xba8152, 5)
    m.tube([1364, 11 + side * 2.2, 12.79], [1366.4, 11 + side * 1.8, 11.36], .126, oak, 4)
    m.tube([1368, 11 + side * 2.27, 12.8], [1366.6, 11 + side * 2.2, 11.35], .105, tie, 4)
    for (const x of [1363.65, 1368.22]) {
      m.box(x, 11 + side * 1.84 - .11, 13.03, .14, .22, .83, oak)
      m.box(x - .01, 11 + side * 1.84 - .12, 13.6, .16, .24, .23, gold)
    }
    // Split planks hang off both edges. Keep their ends below the
    // contact plane so the takeoff line is still easy to judge.
    for (const lip of [1364, 1368]) {
      const dir = lip === 1364 ? 1 : -1
      for (let i = 0; i < 6; i++) {
        const b = 11 + side * (.2 + i * .44)
        const length = .16 + .6 * noise(b, lip, 2)
        const skew = .13 * (noise(lip, b, 3) - .5)
        const fall = .05 + length * (.11 + .48 * noise(b, side, 3))
        const wood = i % 2 ? 0x715046 : 0xa77953
        if (noise(b, lip, 4) < .25) continue
        const a: Point = [lip + dir * length, b - .044 + skew, 12.94 - fall]
        const c: Point = [lip + dir * (length - .085), b + .09 + skew, 12.92 - fall]
        m.quad([lip, b - .08, 13], [lip, b + .095, 13], c, a, wood)
        m.quad(a, c, [c[0], c[1], c[2] - .07], [a[0], a[1], a[2] - .065], 0xc28b62)
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = 1364.3 + 3.1 * noise(i, side, 2), b = 11 + side * (.65 + noise(i, side, 0))
      m.tube([x, b, 11.32], [x + .54 - noise(i, 0, 1), b + side * .76, 11.36],
        .053 + .057 * noise(i, side, 0), i % 3 ? tie : end, 4)
    }
  }
}

function siding(m: Mesh) {
  rails(m, 1373, 1379, 16, 13, false)
  for (const y of [15.34, 16.66]) for (const x of [1375.2, 1376.8]) {
    m.tube([x, y - .09, 13.46], [x, y + .09, 13.46], .32, iron, 10)
    m.tube([x, y - .12, 13.46], [x, y + .12, 13.46], .112, 0x766961, 8)
  }
  m.box(1374.7, 15.24, 13.55, 2.6, 1.52, 1.13, 0xb45531)
  for (const x of [1374.8, 1377.04]) {
    m.box(x, 15.2, 13.58, .12, 1.6, 1.17, iron)
    for (const z of [13.72, 14.47]) m.tube([x + .06, 15.16, z], [x + .06, 16.84, z], .032, end, 6)
  }
  m.box(1374.62, 15.16, 14.6, 2.76, 1.68, .16, iron)
  lettering(m, '07', 1376, 15.227, 13.92, .075)
  m.box(1374.74, 15.223, 13.61, 2.52, .038, .085, 0x683f34)
  for (const x of [1375.13, 1376.78]) {
    m.box(x, 15.18, 13.52, .11, .08, 1.08, 0x553c30)
    for (const z of [13.71, 14.43]) m.tube([x + .055, 15.155, z], [x + .055, 15.19, z], .03, end, 6)
  }
  // Oxidised paint and broken pieces of ore around the wheels.
  for (let i = 0; i < 24; i++) {
    const x = 1374.91 + (i + .12 * noise(9, 3, i)) * (2.04 / 24)
    const length = .04 + .25 * noise(2, i, 11)
    m.quad([x, 15.236, 14.6], [x + .071, 15.236, 14.6], [x + .054, 15.236, 14.6 - length],
      [x + .04, 15.236, 14.58 - length], i % 2 ? 0x7e4934 : 0x95432b)
    const r = .037 + .145 * noise(i, 5, 2)
    m.cone(1374.65 + 2.53 * noise(i, 1, 3), 14.72 + .51 * noise(5, 1, i), 13, r, .37 * r, r * .83, rock[i % 6], 5)
  }
  for (let i = 0; i < 7; i++)
    m.cone(1375 + i * .3, 15.75 + (i % 2) * .55, 14.71, .41, .14, .28 + noise(0, i, 0) * .32, rock[i % 6], 6)
  // The frame spans the far wall of the bay, leaving the entire
  // siding clear between the cart and the through track.
  m.material = 3
  m.box(1373, 17.63, 16.25, 6, .31, .32, oak)
  for (const x of [1373.22, 1378.78]) m.box(x - .15, 17.59, 13, .3, .38, 3.26, tie)
  lantern(m, 1376, 17.62, 15.77)
}

function shaft(m: Mesh) {
  m.material = 2
  ladderFrame(m, mineLadder, gold)
  const { x, y, top } = mineLadder
  for (const side of [-1, 1]) {
    const a = x + side * 1.3
    m.box(a - .08, y - .53, top - .09, .16, .16, .81, oak)
    m.box(a - .09, y - .54, top + .48, .18, .18, .26, gold)
    m.box(a - .1, y - .65, top, .2, .64, .06, iron)
    for (let i = 0; i < 5; i++)
      m.sheet(x + side * (.59 + i * .14) - .07, y - .58, top + .01, .14, .26, i % 2 ? iron : gold)
  }
  m.tube([x - 1.3, y - .46, top + .69], [x - 1.3, y - .46, top + 1.62], .04, iron, 5)
  m.tube([x - 1.3, y - .46, top + 1.6], [x - 1.3, y - .83, top + 1.6], .04, iron, 5)
  lantern(m, x - 1.3, y - .82, top + 1.04)
}

function services(m: Mesh, y: number, z: number) {
  const near = y - 2.68, start = y === 11 ? 1358 : 1370, end = y === 11 ? 1380 : 1382
  for (const h of [1.12, 1.52]) {
    // The rock juts into the joints in places. Heavy collars secure
    // each length to the wall with a pair of steel straps.
    m.tube([start, near, z + h], [end, near, z + h], .068, 0x976341, 7)
    for (let x = start + 4; x < end; x += 4) {
      m.tube([x - .091, near, z + h], [x + .091, near, z + h], .096, iron, 7)
      m.tube([x - .024, near, z + h], [x + .024, near, z + h], .115, 0x886852, 7)
    }
  }
  let previous: Point | undefined
  for (let i = 0; i <= 56; i++) {
    const x = 1353 + .5 * i
    if (x < start || x >= end) continue
    const t = (i % 8) / 8
    const h = z + 2.78 - (1.05 + .42 * Math.sin(i * .33)) * t * (1 - t)
    const next: Point = [x, near + .108, h]
    if (previous) m.tube(previous, next, .029, 0x332e30, 5)
    if (i % 8 === 0) {
      m.box(x - .067, near - .35, h - .12, .134, .54, .1, iron)
      m.cone(x, near + .111, h - .026, .063, .06, .155, 0x99b9b2, 6)
    }
    previous = next
  }
}

function workings(m: Mesh) {
  trestle(m)
  rails(m, 1369, 1386, 27, 9, false)
  m.material = 3
  for (const [y, z] of [[11, 13], [27, 9]]) {
    for (const x of y === 11 ? [1361, 1371, 1379] : [1371, 1381]) {
      arch(m, x, y, z, 2.72)
      if (x === 1371 && y === 27 || x === 1361) {
        m.material = wallFace + 1
        m.box(x - .068, y + 2.06, z + 3.46, .136, .69, .09, iron)
        lantern(m, x, y + 2.14, z + 2.89)
        m.material = 3
      }
    }
    m.material = northWall
    services(m, y, z)
    m.material = 3
  }
  siding(m)
  shaft(m)
  m.material = 3
  arch(m, gateX, 27, 9, 2.74)
  // Guide channels continue above the lintel. The cables wrap round
  // the overhead drum and lift the gate by its two bottom corners.
  for (const end of [24.38, 29.62]) {
    m.box(gateX - .146, end - .072, 9, .292, .144, 4.35, 0x413b3b)
    m.tube([gateX + .085, end - .15, 12.59], [gateX + .085, end + .15, 12.59], .273, iron, 12)
    for (const side of [-1, 1]) {
      const u = end + side * .14
      m.tube([gateX + .085, u - .028, 12.59], [gateX + .085, u + .028, 12.59], .309, 0xba7044, 12)
    }
    for (const z of [9.33, 10.41, 11.51, 12.28])
      m.box(gateX - .204, end - .17, z, .41, .34, .098, iron)
  }
  m.tube([gateX + .085, 24.12, 12.59], [gateX + .085, 29.82, 12.59], .098, iron, 8)
  gateDrive(m, false)
  gateDrive(m, true)
}

// Both stations ran off the same drum. Only the west side still has
// a complete drive. Its moving wheel is drawn with the gate below.
function gateDrive(m: Mesh, broken: boolean) {
  const { x, y } = wheel
  const place = m.transform
  if (broken) m.transform = ([a, b, h]) => place([brokenWheel.x - (a - x), b, h])
  // Lift each overhead assembly independently of its control box.
  const drive = broken ? 21 : 20
  m.material = drive
  m.box(x - .09, 24, 12.1, .18, 1.13, .16, tie)
  lantern(m, x, y, 11.6)
  m.material = northWall
  m.box(x - .26, 24.06, 9, .52, .71, 1.66, iron)
  m.tube([x - .24, 24.67, 10.19], [x + .23, 24.96, 10.19], .13, 0xaa8a50)
  m.tube([x - .27, 24.59, 10.19], [x + .07, 24.83, 10.19], .29, 0x623b28, 10)
  m.box(x - .34, 24.03, 9, .71, .82, .19, 0x604335)
  m.material = drive
  for (const side of [-1, 1]) {
    const a = x + .16 * side
    if (broken) {
      const elbow: Point = [a, 24.61, 12.05]
      const tip: Point = [a + .25 * side, 24.78, 11.44 + .31 * side]
      m.tube([a, 24.46, 12.61], elbow, .038, 0x322e30, 5)
      m.tube(elbow, tip, .037, 0x462d23, 5)
      for (const wire of [-1, 0, 1])
        m.tube(tip, [tip[0] + .092 * wire, tip[1] + .045, tip[2] - (wire ? .14 : .21)], .014, 0xc68b57, 4)
    } else m.tube([a, 24.46, 10.21], [a, 24.46, 12.61], .038, 0x322e30, 5)
    m.tube([gateX + .08, 24.46, 12.59 + .16 * side], [x, 24.46, 12.59 + .16 * side], .038, 0x322e30, 5)
    m.box(x - .29, 24.573, 9.43 + .18 * side, .582, .23, .067, 0x737175)
  }
  m.tube([x, 24.06, 12.59], [x, 24.57, 12.59], .22, 0x663f32, 10)
  m.tube([x, 24.55, 12.59], [x, 24.62, 12.59], .14, iron, 8)
  if (broken) wreckedWheel(m)
  m.transform = place
}

function wreckedWheel(m: Mesh) {
  m.material = northWall
  const rust = 0x98462c, red = 0xbd3320, brass = 0xcb843b
  const hub = wheelPoint(0, 0)
  m.tube(wheelPoint(0, 0, -.26), wheelPoint(0, 0, .08), .113, rust, 8)
  m.tube(wheelPoint(0, 0, .08), wheelPoint(0, 0, .11), .062, iron, 6)
  // A bent crescent is still hanging by two spokes. Leave bright
  // fracture faces where the other spokes sheared through.
  const rim = (i: number) => wheelPoint(i * Math.PI / 8, .5, Math.max(0, i - 11) * .055)
  for (let i = 6; i < 15; i++) m.tube(rim(i), rim(i + 1), .076, i === 6 || i === 14 ? rust : red, 6)
  for (const i of [8, 12]) m.tube(hub, rim(i), .042, brass, 5)
  for (const a of [0, Math.PI / 2]) {
    m.tube(hub, wheelPoint(a, .205, -.034), .043, rust, 5)
    m.tube(wheelPoint(a, .205, -.034), wheelPoint(a, .236, -.029), .042, 0xffcc7c, 5)
  }
  // The missing rim and grip lie in the dust by the pedestal.
  const fallen = (i: number): Point => {
    const a = i * Math.PI / 8
    return [wheel.x + .31 + Math.cos(a) * .48, wheel.y - .11 + Math.sin(a) * .49, 9.082]
  }
  for (let i = 0; i < 6; i++) m.tube(fallen(i), fallen(i + 1), .075, i % 3 ? red : rust, 6)
  const pin = fallen(2)
  m.tube(pin, [pin[0], pin[1], 9.31], .056, iron, 6)
  m.tube([pin[0], pin[1], 9.17], [pin[0], pin[1], 9.33], .077, end, 6)
}

function crystals(m: Mesh, x: number, y: number, z: number, size: number) {
  const place = m.transform
  const colors = [0x9dd5ca, 0x79adaa, 0xbce9d8, 0x91bbc1, 0x638e9c]
  for (let i = 0; i < 9; i++) {
    const r = (.07 + .18 * noise(x, y, i)) * size
    const angle = 2.4 * i, dx = Math.cos(angle), dy = Math.sin(angle)
    const lean = .42 * noise(y, i, x)
    const h = (.32 + noise(x, i, y) * 1.38) * size
    // A fan of different inclinations, capped with pale pyramids.
    m.transform = ([a, b, u]) => [x + a + dx * (.29 + u * lean), y + b + dy * (.3 + u * lean), z + u]
    m.cone(0, 0, -.04, r, r * .81, h + .04, colors[i % 5], 5)
    m.cone(0, 0, h, r * .81, 0, 1.86 * r, 0xdcfff8, 5)
  }
  m.transform = place
}

// A few slumped courses of stone and fluted calcite catch the beam
// at the edges of the wash. Keep the walking line and the grips bare.
function flowstone(m: Mesh, x: number, y: number, z: number, radius: number, height: number) {
  const place = m.transform
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4, r = radius * (.19 + .38 * noise(x, y, i))
    const a = x + radius * .67 * Math.cos(t), b = y + radius * .66 * Math.sin(t)
    const h = height * (.26 + .71 * noise(y, i, x))
    const tone = shade(i % 3 ? 0x889292 : 0xa6a68e, .75 + .24 * noise(y, x, i))
    m.transform = ([u, v, w]) => [a + u + .06 * w * Math.cos(t), b + v + .029 * w, z + w]
    m.cone(0, 0, -.26, r, r * .59, h * .4 + .26, tone, 6, .81)
    m.cone(0, 0, h * .4, r * .59, r * .087, h * .6, tone, 6, .81)
  }
  m.transform = place
}

function hollowRocks(m: Mesh) {
  m.material = 3
  for (const [x, y, r, h] of [[1351.15, 14.2, .77, 2.64], [1357.93, 15.1, .58, 1.7],
    [1356.4, 20, .97, 2.97], [1360.6, 17.04, .81, 1.95], [1365.94, 20.83, 1.13, 4.4],
    [1362.17, 25.85, .88, 2.37], [1353.8, 23.7, .73, 2.18]]) {
    const z = limestone(x, y)
    flowstone(m, x, y, z, r, h)
    for (let i = 0; i < 4; i++) {
      const d = (i + .21) * 2.36
      const a = x + .59 * Math.cos(d), b = y + .64 * Math.sin(d)
      const size = (.31 + .54 * noise(i, x, y)) * r
      crag(m, a, b, limestone(a, b) - .23, size, size * .87, size + .16, i % 2 === 0)
    }
  }
  // Small quartz pockets on either side of the fin. The far one
  // is tucked out of view unless you walk behind the rock.
  for (const [x, y, r] of [[1357.77, 20.33, .53], [1351.37, 19.91, 1.44], [1354.48, 23.62, .71],
    [1364.73, 18.66, .76], [1364.59, 22.73, .39]]) crystals(m, x, y, limestone(x, y), r)
  // The timbers peter out on broken ground at both ends of the gate.
  for (const [x, dir] of [[1369, -1], [1386, 1]]) {
    m.material = 2
    for (const side of [-1, 1]) {
      m.tube([x, 27 + .65 * side, 9.12], [x + dir * (.73 + .37 * side), 27 + .83 * side, 9.015],
        .064, 0x855a43, 5)
      for (let i = 0; i < 16; i++) {
        const a = x + dir * (2.26 * noise(x, i, side) - .37)
        const b = 27 + side * (.53 + .89 * noise(side, x, i))
        const r = .059 + noise(i, side, x) ** 3 * .27
        crag(m, a, b, 8.96, r, .86 * r, .71 * r, i % 5 === 0)
      }
    }
  }
  m.material = 3
  // The upper spur has been buried, leaving the ore cart stranded.
  for (let i = 0; i < 28; i++) {
    const a = 1379.51 + .51 * noise(i, 0, 9)
    const b = 8 + 6 * noise(1, i, 2)
    const size = .33 + .87 * noise(i, 6, 3)
    crag(m, a, b, 12.82, size * .71, size, size * (1.36 + .98 * noise(i, 37, 7)))
  }
  m.tube([1379.43, 8.57, 15.93], [1379.19, 12.56, 13.21], .16, tie, 5)
  m.tube([1379.38, 12.68, 15.33], [1379.68, 13.22, 13.01], .14, oak, 5)
}

function grotto(m: Mesh) {
  // Closing the base of the column keeps the cutaway solid when
  // looking out from the passage behind the water.
  m.material = 1
  m.sheet(1397, 20, 8.96, 4, 4, 0x27394a)
  cascade(m)
  m.material = 3
  // The stream has left an undercut bank and a gravel bar near Sam.
  for (const [x, y, size, h] of [[1386.83, 21.97, 1.05, 2.9], [1387, 31.16, .72, 2.32],
    [1403.27, 25.29, .79, 2.38], [1404, 31.5, .92, 4.47], [1399, 33.73, 1.07, 2.64]]) {
    flowstone(m, x, y, 9, size, h)
    crag(m, x, y, 8.81, size * 1.07, size, size * 1.17, true)
  }
  // Quartz outcrops lead around behind the falls. Broken veins continue
  // down the faces, picking out each of the three reachable heights.
  for (const [x, y, h, size] of [
    [1405, 31.81, 9, 1.13], [1413.79, 19, 9, .89], [1413.79, 13, 10.3, 1],
    [1403, 7.2, 11.65, .87], [1399, 3.25, 13, 1.71], [1397.3, 5, 13, .84], [1385.4, 6.2, 13, .86],
    [1395, 37.72, 9, 1.4], [1385.42, 33.56, 9, 1.42], [1407.37, 21.84, 9, .56], [1401, 11.82, 13, .54],
    [1395.37, 17.28, 9, .76], [1401.74, 14.13, 12.1, .68],
  ]) crystals(m, x, y, h, size)
  m.material = 2
  for (const [x, y, z, dx, dy] of [[1414, 18, 10.3, -1, 0], [1414, 12, 11.65, -1, 0], [1402, 7, 13, 0, 1], [1402, 17, 12.1, -1, 0]]) {
    let prev: Point = [x, y, z + .048]
    const n = dx ? 14 : 10
    for (let i = 1; i <= n; i++) {
      const offset = (y === 17 ? -.06 : .27) * noise(x, i, 13)
      const next: Point = [x + dx * i * .5 - dy * offset, y + dy * i * .5 + dx * offset, z + .048]
      m.tube(prev, next, .05 + .051 * noise(i, y, 3), i % 3 ? 0xdaebdc : 0x97bcb3, 5)
      prev = next
    }
  }
  // Flowstone flutes and hanging teeth give the far end of the cavern
  // a different silhouette from the engineered haulage tunnels.
  m.material = 3
  for (const [x, y, z] of [[1385.25, 20.1, 9], [1389.45, 36.41, 9], [1396.84, 36.51, 9],
    [1404.85, 21, 9], [1412.56, 31.53, 9], [1406.67, 7.29, 11.65], [1383.01, 6.33, 13]]) {
    for (let i = 0; i < 8; i++) {
      const a = x + .48 * Math.cos(2.4 * i), b = y + .48 * Math.sin(2.4 * i)
      const r = .19 + .53 * noise(a, b, i), h = r * (2.1 + 3.7 * noise(i, y, 2))
      m.cone(a, b, z - .14, r, r * .19, h, 0x647887, 6)
      m.cone(a, b, 18 - h, .041, r * .92, h + 2, 0x586674, 6)
    }
  }
}

export function mineModel(m: Mesh) {
  geology(m)
  workings(m)
  hollowRocks(m)
  grotto(m)
  return new Float32Array(m.data)
}

export function oreGate(m: Mesh, raised: number) {
  m.material = 3
  const z = 9 + 3.4 * raised
  for (let i = 0; i <= 16; i++) m.box(gateX - .05, 24.31 + i * .33, z, .1, .065, 3.42, iron)
  for (const h of [.22, 1.57, 3.13]) m.box(gateX - .09, 24.29, z + h, .18, 5.41, .16, 0xc88242)
  m.box(gateX - .11, 26.41, z + 1.26, .22, 1.18, .68, 0x9f2e1b)
  for (const side of [-1, 1]) {
    m.transform = ([u, v, h]) => [gateX - side * v, 27 + side * u, z + h]
    lettering(m, 'GATE', 0, -.121, 1.44, .067, 0xffefb3)
  }
  m.transform = identity
  const angle = crankAngle(raised)
  for (const y of [24.38, 29.62]) {
    m.tube([gateX + .34, y, z + .15], [gateX + .34, y, 12.59], .039, 0x2e2620, 5)
    m.box(gateX + .058, y - .086, z + .116, .34, .172, .164, 0xbf8d56)
    for (let i = 0; i < 8; i++) {
      const a = angle + i * Math.PI / 4
      const x = gateX + .085 + .28 * Math.cos(a), h = 12.59 + .28 * Math.sin(a)
      m.tube([x, y - .132, h], [x, y + .132, h], .024, i % 2 ? 0x806347 : 0xb59670, 4)
    }
  }
  m.material = northWall
  const tip = (i: number) => wheelPoint(angle + i * Math.PI / 8, .5)
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) m.tube(wheelPoint(0, 0), tip(i), .037, gold, 5)
    m.tube(tip(i), tip(i + 1), .076, 0xe02013, 6)
  }
  m.tube(wheelPoint(0, 0, -.26), wheelPoint(0, 0, .086), .1, gold, 7)
  m.tube(wheelPoint(angle, .317), wheelPoint(angle, .317, .24), .061, iron, 6)
  m.tube(wheelPoint(angle, .317, .11), wheelPoint(angle, .317, .27), .077, end, 6)
  m.material = 0
}
