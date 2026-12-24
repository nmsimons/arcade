import { roofing, siding } from './finishes.ts'
import { windowedBox } from './buildings/windows.ts'
import type { Pane } from './buildings/inventory.ts'
import { highwayHalfWidth, highwayShoulder, sealEnd, streetLevel } from './townPaving.ts'
import { appleBin, varieties } from './apples.ts'
import { bridgeRoad, cabinLane, highway, highwaySections, trunk, hospitalDrive, landingDrive } from './roadSurvey.ts'
import { pitchedRoof, awning, roofDrop } from './roofs.ts'
import { apronEnd, roadHeight, turnEnd, turnStart } from './riversidePaving.ts'
import { laneWear } from './roadSurface.ts'
import type { Mesh } from './geometry'
import type { Point } from './flight'
import {
  porch,
  clinicCover,
  porchDisplay,
  verandaPosts,
  hipWidth,
  pads,
  lanes,
  throughRoads,
  bridge,
  guides,
  randomStream,
  fences,
} from './valley.ts'

type Cell = (x: number, y: number) => Mesh
const tau = 2 * Math.PI

// Irregular shoulders and a sloping cap give each rock a distinct silhouette.
export function stone(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  color: number,
  rand: () => number,
) {
  // Retain the ordinary prop finish. The second flag links the loose
  // stones to the bank when a low chase camera passes inside a hill.
  m.material = 32
  const start = m.data.length
  const rim: Point[] = [],
    foot: Point[] = []
  const tilt = rand() * 0.24,
    angle = rand() * tau
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * tau) / 6,
      u = Math.cos(a) * r,
      v = Math.sin(a) * r * 0.86
    const t = 0.5 + rand() * 0.42
    rim.push([x + u * t, y + v * t, z + h * (1 + Math.sin(a) * tilt)])
    foot.push([x + u, y + v, z])
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6
    m.quad(foot[i], foot[j], rim[j], rim[i], color)
    m.vertex(rim[i], color)
    m.vertex(rim[j], color)
    m.vertex([x, y, z + h * 1.12], color)
  }
  if (h > 0.5) m.part(start)
  m.material = 0
}

export function tussock(m: Mesh, x: number, y: number, r: number, rand: () => number) {
  const light = rand() > 0.45
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + x * 0.83 + y * 2.3,
      c = Math.cos(a) * r,
      s = Math.sin(a) * r
    const color = light ? (i % 2 ? 0xc1af5e : 0xad9d44) : i % 2 ? 0x737a3a : 0x929044
    // Retain local height for the wind pass when baked onto a raised bank.
    m.material = 10
    m.vertex([x + c * 0.12 + s * 0.26, y + s * 0.12 - c * 0.26, 0], color)
    m.vertex([x + c * 0.12 - s * 0.26, y + s * 0.12 + c * 0.26, 0], color)
    const h = r * (0.39 + rand() * 0.87)
    m.material = 10 + h / 4
    m.vertex([x + c, y + s, h], color)
  }
  m.material = 10
}

// A single eight-metre master for every distance and both shadow maps.
// Changing which way we look must never change the outline of a crown.
export function bushTree(m: Mesh, kind: number, reflected = false) {
  m.material = 68
  const trunk = 0x67503a
  const fan = (ring: Point[], tip: Point, paint: number) => {
    for (let i = 0; i < ring.length; i++) {
      m.vertex(ring[i], paint)
      m.vertex(ring[(i + 1) % ring.length], paint)
      m.vertex(tip, paint)
    }
  }
  // End caps would be buried in the soil or the crown. Taper each
  // fork into its branch, keeping the wood visible through the gaps.
  function branch(a: Point, b: Point, r: number, top: number, sides: number) {
    const at = (p: Point, width: number, k: number): Point =>
      [p[0] + width * Math.cos(tau * k / sides), p[1] + width * Math.sin(tau * k / sides), p[2]]
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides
      m.quad(at(a,r,k), at(a,r,next), at(b,top,next), at(b,top,k), trunk)
    }
  }
  // At the resolution of the ripples a whole crown may only span
  // two pixels. Keep its outline, height and lean without drawing all
  // the scallops, forks and roots a second time.
  if (reflected) {
    branch([0,0,-.8], [0,0,4.3], .27, .12, 3)
    m.material = 100
    const ring = (r: number, z: number, x = 0): Point[] => Array.from({ length: 5 }, (_, i) => {
      const a = i * tau / 5 + kind
      return [x + Math.cos(a) * r, Math.sin(a) * r, z]
    })
    if (kind === 2) {
      const boughs = ring(3.3, 4.86, .17)
      fan(boughs, [0,0,2.88], 0x426437)
      fan(boughs, [-.13,0,7.82], 0x6c8b45)
    } else {
      const tall = kind === 1
      fan(ring(tall ? 1.93 : 2.24, tall ? 1.99 : 1.47), [0,0,6.76], tall ? 0x365f48 : 0x426445)
      const x = tall ? -.22 : .23
      fan(ring(1.32, 4.65, x), [1.4*x,0,8], tall ? 0x528455 : 0x638a4a)
    }
    return
  }
  // The broadleaf crowns have a closed shell. Only these thin fins
  // need a second winding when we skip the hidden faces of those trees.
  function fin(a: Point, b: Point, c: Point, color: number) {
    m.vertex(a, color)
    m.vertex(b, color)
    m.vertex(c, color)
    if (kind === 2) {
      m.vertex(c, color)
      m.vertex(b, color)
      m.vertex(a, color)
    }
  }
  // Flared roots hold the trunk against sloping ground.
  for (let i = 0; i < (kind === 2 ? 4 : 2); i++) {
    const a = 2.4 * i + kind,
      c = Math.cos(a),
      s = Math.sin(a)
    const r = 0.45 + 0.25 * Math.sin(3.7 * i + kind)
    const foot: Point = [c * r, s * r, -0.06],
      knee: Point = [0.1 * c, 0.1 * s, 0.81]
    for (const d of [-1, 1]) {
      fin(foot, [0.14 * c - d * 0.16 * s, 0.14 * s + d * 0.16 * c, -0.11], knee, trunk)
    }
    if (i % 2) continue
    for (let j = -1; j <= 1; j++) {
      const x = 0.58 * c - 0.14 * s * j,
        y = 0.58 * s + 0.14 * c * j
      const shade = j === 0 ? 0x8e964c : 0x6d803f
      fin(
        [x + 0.11 * s, y - 0.11 * c, -0.03],
        [x - 0.11 * s, y + 0.11 * c, -0.03],
        [x + 0.25 * c - 0.23 * j * s, y + 0.25 * s + 0.23 * j * c, 0.44 + 0.12 * Math.cos(j * 3 + i)],
        shade,
      )
    }
  }
  if (kind === 2) {
    // A spreading fork carries several overlapping masses. Stagger the
    // shoulders so each side of the tree has a different silhouette.
    branch([0,0,-.57], [.08,-.05,2.68], .305,.181,5)
    branch([.08,-.05,2.6], [.39,-.23,6.07], .18,.085,4)
    const colors = [0x426437, 0x527642, 0x6c8b45, 0x87a34d]
    for (let i = 0; i < 7; i++) {
      const angle = 2.4 * i
      const r = [1.48, 1.38, 1.59, 1.42, 1.53, 1.34, 1.46][i]
      const dist = 1.62 + 0.64 * Math.sin(1 + i * 1.5) - 0.14 * i
      const x = Math.cos(angle) * dist,
        y = Math.sin(angle) * dist,
        z = 4.18 + i * 0.387
      m.material = 68
      if (i < 5) branch([.06, -.04, 1.94 + .18 * i], [x, y, z], .18, .062, 3)
      m.material = 100
      const n = 4
      const ring = (width: number, h: number, phase: number): Point[] =>
        Array.from({ length: n }, (_, j) => {
          const a = angle + (tau * j) / n + phase
          const w = width * r * (1 + 0.12 * Math.sin(j * 5 + i))
          return [x + w * Math.cos(a), y + 0.9 * w * Math.sin(a), z + h * r * 0.88 + 0.21 * Math.cos(a * 2)]
        })
      const edge = ring(1.06, -.1, 0)
      const top = ring(.68, .553, -.69)
      const band = Math.floor(i / 3)
      fan(edge.slice().reverse(), [x * .84, y * .84, z - .76 * r], colors[band])
      for (let j = 0; j < n; j++) {
        const next = (j + 1) % n
        m.quad(edge[j], edge[next], top[next], top[j], colors[band + 1])
      }
      fan(top, [x * .93, y * .93, z + .735 * r], colors[band + 1])
    }
    return
  }
  const tall = kind === 1
  branch([0,0,-.8], [0,0,5.42], .263,.061,5)
  m.material = 100
  const shades = tall
    ? [0x2e523e, 0x365f48, 0x3f704e, 0x528455, 0x699556]
    : [0x39573e, 0x426445, 0x507749, 0x638a4a, 0x80a150]
  // Branches sweep up toward the leader, with gaps between the low
  // boughs. The uppermost spray tapers into a single sunlit shoot.
  for (let j = 0; j < 5; j++) {
    const z = (tall ? 1.99 : 1.47) + j * (tall ? 0.98 : 1.04)
    const width = (tall ? 1.77 : 2.08) * (1 - j * 0.139)
    const x = (tall ? -0.078 : 0.067) * j
    const lobes = j % 2 ? 4 : 5
    const skirt: Point[] = []
    for (let k = 0; k < lobes; k++) {
      const a = (tau * k) / lobes + 1.83 * j + kind
      const r = width * (1 + 0.19 * Math.cos(k * 2.45 + 3 * j))
      const drop = 0.26 * Math.cos(k * 4.15 + j)
      skirt.push([x + Math.cos(a) * r, Math.sin(a) * r, z + drop])
      const b = a + (tau * 0.43) / lobes
      skirt.push([x + Math.cos(b) * width * 0.66, Math.sin(b) * width * 0.66, z + 0.37 + drop * 0.43])
    }
    fan(skirt, [x + 0.095, 0.083, Math.min(8, z + 2.68)], shades[j])
  }
}

// Colour the few touching lane ends with two non-intersecting heights.
// The interior of each route keeps a single flat roadbed.
const raisedLanes = new Set<number[][]>()
for (const [i, path] of lanes.entries()) {
  // The village ribbon joins both approaches edge to edge.
  if (highwaySections.has(path)) continue
  const [a, b] = path[0],
    [u, v] = path.at(-1)!
  for (const other of lanes.slice(0, i)) {
    if (raisedLanes.has(other) || throughRoads.has(path) !== throughRoads.has(other)) continue
    if (other.some(([x, y]) => (x - a) ** 2 + (y - b) ** 2 < 4 || (x - u) ** 2 + (y - v) ** 2 < 4)) {
      raisedLanes.add(path)
      break
    }
  }
}

// Draw wheel ruts as parallel curves, with a continuous shoulder between them.
function lane(cell: Cell, points: number[][], route=points) {
  const main = points === highway || points === bridgeRoad
  const wide = main || throughRoads.has(route)
  // A branch arriving at a junction must land above the ribbon it
  // joins. Keep every layer below the paint, including the bridge road.
  const upper = raisedLanes.has(route)
  const bed = main ? streetLevel : route===trunk ? .016 : wide ? (upper ? .014 : .012) : upper ? .010 : .008
  // Consecutive surveys of one road need the same tangent and full
  // tread across the joint. A side entrance instead wears into the bed.
  const same = (a: number[], b: number[]) => a[0] === b[0] && a[1] === b[1]
  const start = route[0], end = route.at(-1)!
  const before = wide ? [...throughRoads].find((p) => same(p.at(-1)!, start)) : undefined
  const after = wide ? [...throughRoads].find((p) => same(p[0], end)) : undefined
  const wear = points.map(([x, y]) => {
    if (main && x < sealEnd + 12) return 255
    const from = before ? Infinity : Math.hypot(x - start[0], y - start[1])
    const to = after ? Infinity : Math.hypot(x - end[0], y - end[1])
    return Math.round(255 * Math.min(from / 4, to / 4, laneWear(main?lanes[12]:route, x, y, before, after)))
  })
  const offsets = points.map(([x, y], i) => {
    const [u, v] = points[i + 1] ?? after?.[1] ?? points[i]
    const [a, b] = points[i - 1] ?? before?.at(-2) ?? points[i]
    const len = Math.hypot(u - a, v - b)
    // Recess the gravel where a track joins a level landing apron.
    // Preserve the relative order of connecting road ribbons.
    const apron = pads.some((p) => !p.surface && !p.z && (x - p.x) ** 2 + (y - p.y) ** 2 < 14 ** 2)
    return (r: number, z: number): Point => {
      const px = x + ((v-b)*r)/len, py = y - ((u-a)*r)/len
      return [px, py, points === bridgeRoad ? roadHeight(px,py) : apron ? z * .2 : z]
    }
  })
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      m = cell(x, y)
    const [prevX, prevY] = points[i - 1]
    const transition = main && prevX < sealEnd + 7
    const a = offsets[i - 1],
      b = offsets[i]
    // The atlas supplies the roadbed. Interpolate distance across it for
    // the narrow tyre marks and let them dissolve at both junctions.
    m.material = 19
    for (const [edge, side, index] of [
      [a, -1, i - 1],
      [a, 1, i - 1],
      [b, 1, i],
      [b, 1, i],
      [b, -1, i],
      [a, -1, i - 1],
    ] as const) {
      // At a sealed junction the shoulder ends at the kerb. Carry the
      // bitumen right up to the shared vertices of the adjoining fan.
      const at = points[index][1]
      const joined = points === bridgeRoad
        ? side > 0 ? at <= apronEnd : at >= turnStart && at <= turnEnd
        : points === highway && index === 0
      const width = joined ? highwayHalfWidth : wide ? highwayShoulder : 1.85
      const red = joined ? (side > 0 ? 225 : 30) : side > 0 ? 255 : 0
      const paint = (red << 16) | (wear[index] << 8) | (transition ? 128 : wide ? 255 : 0)
      m.vertex(edge(side * width, bed), paint)
    }
    if (main && prevY <= 600 && x < sealEnd - 3) {
      // Metre-spaced markings stay continuous and keep their cadence
      // across changes in the spacing of the survey points.
      const run = Math.hypot(x - prevX, y - prevY)
      const mark = (t: number, r: number): Point => {
        const u = a(r, 0),
          v = b(r, 0)
        return [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1]), (points === bridgeRoad ? u[2] + t * (v[2] - u[2]) : streetLevel) + .012]
      }
      m.material = 3
      // A faded centre dash is the only paint on this country road.
      for (let k = Math.floor(length / 7) * 7; k < length + run; k += 7) {
        const t = Math.max(0, (k - length) / run),
          u = Math.min(1, (k + 3 - length) / run)
        if (u > t) m.quad(mark(t, -0.058), mark(t, 0.058), mark(u, 0.058), mark(u, -0.058), 0xd8b86d)
      }
      length += run
    }
  }
}

export function station(cell: Cell) {
  const random = randomStream(273)
  for (const { x, y, c, s, side, chevron } of guides) {
    const m = cell(x, y)
    m.material = 0
    m.box(x - 0.065, y - 0.065, 0, 0.13, 0.13, chevron ? 1.17 : 0.73, 0x907052)
    if (!chevron) {
      m.box(x - 0.072, y - 0.072, 0.73, 0.144, 0.144, 0.15, 0xffefce)
      const point = (dx: number, z: number): Point => [
        x + dx * s * 0.071 + c * 0.091,
        y - dx * c * 0.071 + s * 0.091,
        z,
      ]
      m.quad(point(-1, 0.738), point(1, 0.738), point(1, 0.802), point(-1, 0.802), 0xd64c20)
      continue
    }
    // Opposite faces point into the same curve from either direction.
    for (const face of [-1, 1]) {
      const p = (u: number, z: number, d = 0.031): Point => [
        x - u * s * side + c * d * face,
        y + u * c * side + s * d * face,
        z,
      ]
      m.quad(p(-0.31, 0.87), p(0.31, 0.87), p(0.31, 1.49), p(-0.31, 1.49), 0xffab19)
      for (const t of [-1, 1])
        m.quad(
          p(-0.227, 1.18, 0.04),
          p(-0.034, 1.18, 0.04),
          p(0.196, 1.18 + t * 0.292, 0.04),
          p(0.003, 1.18 + t * 0.292, 0.04),
          0x303937,
        )
    }
  }
  lane(cell,bridgeRoad)
  lane(cell,highway)
  for (const points of lanes) {
    if (highwaySections.has(points) || points === hospitalDrive || points === landingDrive) continue
    if (points === trunk) {
      lane(
        cell,
        points.filter(([, y]) => y <= Math.ceil(bridge.y - bridge.length / 2)),
        trunk,
      )
    } else if (points === lanes[4]) lane(cell,cabinLane,points)
    else lane(cell, points)
  }
  const line = (x: number, y: number, n: number, dx: number, dy: number) => {
    for (let i = 0; i <= n; i++) {
      const u = x + i * dx,
        v = y + i * dy,
        m = cell(u, v)
      const start = m.data.length
      m.material = 0
      m.box(u - 0.075, v - 0.075, 0, 0.15, 0.15, 1 + random() * 0.12, 0x76553a)
      if (i < n) for (const z of [0.38, 0.84]) m.box(u, v, z, dx || 0.054, dy || 0.054, 0.08, 0x856342)
      m.part(start)
      if (random() < 0.7) tussock(m, u + 0.3, v, 0.4, random)
    }
  }
  for (const [x, y, n, dx, dy] of fences) line(x, y, n, dx, dy)
}

export function barn(m: Mesh, x: number, y: number, w: number, d: number, h: number, use: string, windows: Pane[]) {
  const hip = hipWidth(use, w)
  // Terminate walls inside the roof thickness even on the deepest sheds,
  // where the slope at the wall is almost down to the fascia.
  const eave = h - roofDrop,
    edge = w / 2 + 0.32
  const red = ['surgery', 'pump', 'powerhouse'].includes(use)
      ? 0x387675
      : ['dairy', 'packing', 'kiln', 'shearing', 'store', 'harvester'].includes(use)
        ? 0x5c7075
        : ['bunkhouse', 'grange', 'wharf'].includes(use)
          ? 0xa89a71
          : 0xb85535,
    tin = 0xa6aaa3
  const material = m.material
  m.material = siding
  windowedBox(
    m, windows,
    x - w / 2,
    y - d / 2,
    0,
    w,
    d,
    eave,
    ['kiln', 'stable', 'mess', 'shearing'].includes(use) ? 0x985337 : use === 'surgery' ? 0xeae6c6 : 0xcdba92,
  )
  if (!hip)
    for (const s of [-1, 1]) {
      const gable = x + (s * w) / 2
      m.vertex([gable, y - d / 2, eave], 0xe0c8a2)
      m.vertex([gable, y + d / 2, eave], 0xe0c8a2)
      m.vertex([gable, y, h - 0.07], 0xe0c8a2)
    }
  m.material = roofing
  pitchedRoof(m, x, y, w, d, h, hip, red, use)
  m.material = material
  if (use === 'bakery') {
    const u = x - w * 0.3
    m.box(u, y - 0.36, h - 0.4, 0.62, 0.7, 2.1, 0x874635)
    m.box(u - 0.09, y - 0.44, h + 1.62, 0.8, 0.88, 0.19, 0xf4d89e)
    m.cone(u + 0.31, y, h + 1.8, 0.26, 0.26, 0.2, 0x393833, 6)
  }
  const front = y + d / 2
  const striped = use === 'bakery' || use === 'store'
  const count = striped ? Math.floor(w / 1.5) * 2 + 1 : 1
  const trim = use === 'bakery' ? 0xd57430 : use === 'surgery' ? 0x28786e : striped ? 0x3b6681 : tin
  const colors = Array.from({ length: count }, (_, i) => (i % 2 ? 0xffebbc : trim))
  awning(
    m,
    x,
    2 * edge,
    front + porch.eave,
    front + porch.lip,
    eave,
    h - porch.drop,
    striped ? 0.236 : 0.128,
    colors,
  )
  let postIndex = 0
  if (use === 'surgery') {
    const { width, depth, thickness, post } = clinicCover
    const lip = h - porch.drop,
      back = front + porch.lip
    const paint = 0x28786e,
      white = 0xfaf3ce
    awning(m, x, width, back, back + depth, lip, lip, thickness, [0x347473], {
      half: 1.5,
      ground: 0x347473,
      rows: [
        [0.06],
        [0.14, [-1.5, 1.5, white]],
        [0.393, [-1.5, -0.31, white], [-0.31, 0.31, paint], [0.31, 1.5, white]],
        [0.607, [-1.5, -1.05, white], [-1.05, 1.05, paint], [1.05, 1.5, white]],
        [0.86, [-1.5, -0.31, white], [-0.31, 0.31, paint], [0.31, 1.5, white]],
        [0.94, [-1.5, 1.5, white]],
        [1],
      ],
    })
    for (const sign of [-1, 1]) {
      const start = m.data.length
      m.box(x + sign * post, back + depth - 0.3, 0, 0.16, 0.16, lip - 0.12, 0xe0d7b6)
      m.overhang(start, `post-${postIndex++}`)
    }
  }
  for (const post of verandaPosts(x, w, use)) {
    const start = m.data.length
    m.box(post - 0.06, front + porch.post - 0.06, 0, 0.12, 0.12, h - porch.drop, 0x755432)
    m.overhang(start, `post-${postIndex++}`)
  }
  const beam = m.data.length
  if (use === 'surgery') {
    // Brace the two ends back to the wall above vehicle headroom.
    for (const sign of [-1, 1]) {
      const end = x + sign * (w / 2 - .12), top = h - porch.beam
      m.box(end - .08, front, top - .97, .16, .13, 1.14, 0x755432)
      m.box(end - .075, front, top, .15, 1.52, .13, 0x66503f)
      m.tube([end, front + .08, top - .85], [end, front + 1.46, top + .07], .103, 0x755432, 4)
    }
  }
  m.box(x - edge + 0.12, front + 1.52, h - porch.beam, 2 * edge - 0.24, 0.12, 0.138, 0x66503f)
  m.overhang(beam)
  if (porchDisplay(use) === 'crates') {
    for (let i = 0; i < 3; i++) {
      const a = x - w / 2 + 0.36 + i * 0.85
      if (use === 'orchard' || use === 'packing') {
        appleBin(m, a + 0.4, front + 0.58, 0.8, 0.8, 0.86, varieties[i])
        continue
      }
      m.box(a, front + 0.18, 0, 0.8, 0.8, 0.76, 0xa78050)
      for (const z of [0.2, 0.55]) m.box(a - 0.03, front + 0.15, z, 0.86, 0.86, 0.055, 0x694529)
      for (let k = 0; k < 5; k++)
        m.cone(a + 0.12 + k * 0.14, front + 0.64, 0.74, 0.092, 0.063, 0.14, i % 2 ? 0xd85927 : 0x8f9c42, 5)
    }
  } else if (porchDisplay(use) === 'bench') {
    const seat = x - w/2 + 0.51
    m.box(seat, front + 0.46, 0, 2.9, 0.43, 0.49, 0x7d5a37)
    m.box(seat, front + 0.35, 0.44, 2.9, 0.11, 0.56, 0x95673d)
    m.box(x - w * 0.3, y - 0.36, h - 0.34, 0.62, 0.64, 1.19, 0x894632)
    m.box(x - w * 0.3 - 0.07, y - 0.4, h + 0.85, 0.76, 0.72, 0.14, 0x4a4e4a)
  }
}
