import { pitchedRoof, awning } from './roofs.ts'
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
  turnouts,
  bridge,
  sealed,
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
  m.material = 0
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

// Local units are metres for an 8 m specimen. Keep forks, crown centres
// and drooping branch tips aligned when the forest changes resolution.
export function bushTree(m: Mesh, kind: number, distant: boolean) {
  m.material = 68
  const trunk = 0x67503a
  const fan = (ring: Point[], tip: Point, paint: number) => {
    for (let i = 0; i < ring.length; i++) {
      m.vertex(ring[i], paint)
      m.vertex(ring[(i + 1) % ring.length], paint)
      m.vertex(tip, paint)
    }
  }
  // Anchor the trunk on sloping ground. Only the near mesh needs the
  // splayed foot and the small grass fans that grow against its roots.
  if (!distant) {
    for (let i = 0; i < (kind === 2 ? 4 : 2); i++) {
      const a = 2.4 * i + kind,
        c = Math.cos(a),
        s = Math.sin(a)
      const r = 0.45 + 0.25 * Math.sin(3.7 * i + kind)
      const foot: Point = [c * r, s * r, -0.06],
        knee: Point = [0.1 * c, 0.1 * s, 0.81]
      for (const d of [-1, 1]) {
        m.vertex(foot, trunk)
        m.vertex([0.14 * c - d * 0.16 * s, 0.14 * s + d * 0.16 * c, -0.11], trunk)
        m.vertex(knee, trunk)
      }
      if (i % 2) continue
      for (let j = -1; j <= 1; j++) {
        const x = 0.58 * c - 0.14 * s * j,
          y = 0.58 * s + 0.14 * c * j
        const shade = j === 0 ? 0x8e964c : 0x6d803f
        m.vertex([x + 0.11 * s, y - 0.11 * c, -0.03], shade)
        m.vertex([x - 0.11 * s, y + 0.11 * c, -0.03], shade)
        m.vertex(
          [x + 0.25 * c - 0.23 * j * s, y + 0.25 * s + 0.23 * j * c, 0.44 + 0.12 * Math.cos(j * 3 + i)],
          shade,
        )
      }
    }
  }
  if (kind === 2) {
    // A spreading fork carries several overlapping masses. Stagger the
    // shoulders so each side of the tree has a different silhouette.
    m.cone(0, 0, -0.57, 0.286, 0.155, distant ? 5.57 : 3.25, trunk, 5)
    if (!distant) m.tube([0, 0, 2.48], [0.39, -0.23, 5.88], 0.139, trunk, 4)
    const colors = [0x435935, 0x5a743d, 0x718841, 0x8e9f50]
    for (let i = 0; i < 7; i++) {
      const angle = 2.4 * i
      const r = [1.48, 1.38, 1.59, 1.42, 1.53, 1.34, 1.46][i]
      const dist = 1.62 + 0.64 * Math.sin(1 + i * 1.5) - 0.14 * i
      const x = Math.cos(angle) * dist,
        y = Math.sin(angle) * dist,
        z = 4.18 + i * 0.387
      m.material = 68
      if (!distant && i < 5) m.tube([0, 0, 2.05 + 0.12 * i], [x, y, z], 0.135, trunk, 3)
      m.material = 100
      const n = distant ? 4 : 6
      const ring = (width: number, h: number, phase: number): Point[] =>
        Array.from({ length: n }, (_, j) => {
          const a = angle + (tau * j) / n + phase
          const w = width * r * (1 + 0.12 * Math.sin(j * 5 + i))
          return [x + w * Math.cos(a), y + 0.9 * w * Math.sin(a), z + h * r * 0.88 + 0.21 * Math.cos(a * 2)]
        })
      const edge = ring(1, 0, 0)
      const band = Math.floor(i / 3)
      if (!distant) {
        fan(edge, [x * 0.84, y * 0.84, z - 0.76 * r], colors[band])
        const shoulder = ring(0.72, 0.62, 0.21)
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n
          m.quad(edge[j], edge[k], shoulder[k], shoulder[j], colors[band + 1])
        }
        fan(shoulder, [x * 0.93, y * 0.93, z + 0.91 * r], colors[Math.min(3, band + 2)])
      } else fan(edge, [x * 0.93, y * 0.93, z + 0.91 * r], colors[band + 1])
    }
    return
  }
  const tall = kind === 1
  m.cone(0, 0, -0.8, 0.258, 0.098, 5.52, trunk, 4)
  if (!distant) m.tube([0, 0, 4.62], [0, 0, 5.82], 0.083, trunk, 4)
  m.material = 100
  const shades = tall
    ? [0x304e39, 0x365941, 0x436949, 0x547957, 0x668655]
    : [0x384e39, 0x435d3c, 0x536d43, 0x658046, 0x7a8d51]
  // Branches sweep up toward the leader, with gaps between the low
  // boughs. The uppermost spray tapers into a single sunlit shoot.
  for (let j = 0; j < 5; j++) {
    const z = (tall ? 1.99 : 1.47) + j * (tall ? 0.98 : 1.04)
    const width = (tall ? 1.77 : 2.08) * (1 - j * 0.139)
    const x = (tall ? -0.078 : 0.067) * j
    const lobes = distant ? 3 : j % 2 ? 4 : 5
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
  if (turnouts.includes(path)) continue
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

// Round the survey corners of a turning head just as the traffic does,
// keeping both ends pinned where they run into the approach.
function roundTurnout(points: number[][]) {
  for (let pass = 0; pass < 2; pass++) {
    const smooth = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1], [u, v] = points[i]
      smooth.push([0.75 * x + 0.25 * u, 0.75 * y + 0.25 * v], [0.25 * x + 0.75 * u, 0.25 * y + 0.75 * v])
    }
    smooth.push(points.at(-1)!)
    points = smooth
  }
  return points
}

// Draw wheel ruts as parallel curves, with a continuous shoulder between them.
function lane(cell: Cell, survey: number[][], trunk = false) {
  const wide = trunk || throughRoads.has(survey)
  const turnout = turnouts.includes(survey)
  const points = turnout ? roundTurnout(survey) : survey
  // A branch arriving at a junction must land above the ribbon it
  // joins. Keep every layer below the paint, including the bridge road.
  const upper = raisedLanes.has(survey)
  const bed = trunk ? 0.025 : wide ? (upper ? 0.022 : 0.019) : turnout ? 0.008 : upper ? 0.016 : 0.013
  // The two bridge approaches are slices of the same through road.
  const route = trunk ? lanes.at(-1)! : survey
  // Consecutive surveys of one road need the same tangent and full
  // tread across the joint. A side entrance instead wears into the bed.
  const same = (a: number[], b: number[]) => a[0] === b[0] && a[1] === b[1]
  const start = route[0], end = route.at(-1)!
  const before = wide ? [...throughRoads].find((p) => same(p.at(-1)!, start)) : undefined
  const after = wide ? [...throughRoads].find((p) => same(p[0], end)) : undefined
  const wear = points.map(([x, y]) => {
    const from = before ? Infinity : Math.hypot(x - start[0], y - start[1])
    const to = after ? Infinity : Math.hypot(x - end[0], y - end[1])
    return Math.round(255 * Math.min(from / 4, to / 4, laneWear(route, x, y, before, after)))
  })
  const offsets = points.map(([x, y], i) => {
    const [u, v] = points[i + 1] ?? after?.[1] ?? points[i]
    const [a, b] = points[i - 1] ?? before?.at(-2) ?? points[i]
    const len = Math.hypot(u - a, v - b)
    // Recess the gravel where a track joins a level landing apron.
    // Preserve the relative order of connecting road ribbons.
    const apron = pads.some((p) => !p.z && (x - p.x) ** 2 + (y - p.y) ** 2 < 14 ** 2)
    const width = turnout
      ? Math.min(1, 0.51 + 0.08 * Math.min(Math.hypot(x - start[0], y - start[1]), Math.hypot(x - end[0], y - end[1])))
      : 1
    return (r: number, z: number): Point => [
      x + ((v - b) * r * width) / len,
      y - ((u - a) * r * width) / len,
      apron ? z * 0.2 : z,
    ]
  })
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      m = cell(x, y)
    const [prevX, prevY] = points[i - 1]
    const sealedRoad = sealed(points, (x + prevX) * 0.5)
    const transition = (points === lanes[11] && x > 110) || (points === lanes[12] && x < 584)
    const a = offsets[i - 1],
      b = offsets[i]
    // The atlas supplies the roadbed. Interpolate distance across it for
    // the narrow tyre marks and let them dissolve at both junctions.
    m.material = 19
    const paint = (side: number, index: number) =>
      (side > 0 ? 0xff0000 : 0) + (wear[index] << 8)
    for (const [edge, side, index] of [
      [a, -1, i - 1],
      [a, 1, i - 1],
      [b, 1, i],
      [b, 1, i],
      [b, -1, i],
      [a, -1, i - 1],
    ] as const)
      m.vertex(
        edge(side * (wide ? 3.45 : 1.85), bed),
        paint(side, index) | (transition ? 128 : wide ? 255 : 0),
      )
    if (sealedRoad && prevX > 122 && x < 571) {
      // Metre-spaced markings stay continuous and keep their cadence
      // across changes in the spacing of the survey points.
      const run = Math.hypot(x - prevX, y - prevY)
      const mark = (t: number, r: number): Point => {
        const u = a(r, 0),
          v = b(r, 0)
        return [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1]), 0.028]
      }
      m.material = 3
      for (const side of [-1, 1]) {
        const r = side * 2.749
        m.quad(a(r - 0.055, 0.028), a(r + 0.055, 0.028), b(r + 0.055, 0.028), b(r - 0.055, 0.028), 0xe6d7b2)
      }
      for (let k = Math.floor(length / 7) * 7; k < length + run; k += 7) {
        const t = Math.max(0, (k - length) / run),
          u = Math.min(1, (k + 3 - length) / run)
        if (u > t) m.quad(mark(t, -0.073), mark(t, 0.073), mark(u, 0.073), mark(u, -0.073), 0xefbc56)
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
  const trunk = lanes.at(-1)!
  for (const points of lanes) {
    if (points === trunk) {
      lane(
        cell,
        points.filter(([, y]) => y <= Math.ceil(bridge.y - bridge.length / 2)),
        true,
      )
      lane(
        cell,
        points.filter(([, y]) => y >= Math.floor(bridge.y + bridge.length / 2)),
        true,
      )
    } else lane(cell, points)
  }
  const line = (x: number, y: number, n: number, dx: number, dy: number) => {
    for (let i = 0; i <= n; i++) {
      const u = x + i * dx,
        v = y + i * dy,
        m = cell(u, v)
      m.material = 0
      m.box(u - 0.075, v - 0.075, 0, 0.15, 0.15, 1 + random() * 0.12, 0x76553a)
      if (i < n) for (const z of [0.38, 0.84]) m.box(u, v, z, dx || 0.054, dy || 0.054, 0.08, 0x856342)
      if (random() < 0.7) tussock(m, u + 0.3, v, 0.4, random)
    }
  }
  for (const [x, y, n, dx, dy] of fences) line(x, y, n, dx, dy)
}

export function barn(m: Mesh, x: number, y: number, w: number, d: number, h: number, use: string) {
  const hip = hipWidth(use, w)
  const eave = h - 1.05,
    edge = w / 2 + 0.32
  const red = ['surgery', 'ambulance', 'pump', 'powerhouse'].includes(use)
      ? 0x387675
      : ['dairy', 'packing', 'kiln', 'shearing', 'store', 'harvester'].includes(use)
        ? 0x5c7075
        : ['bunkhouse', 'grange', 'wharf'].includes(use)
          ? 0xa89a71
          : 0xb85535,
    tin = 0xa6aaa3
  m.box(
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
      m.vertex([gable, y, h], 0xe0c8a2)
    }
  pitchedRoof(m, x, y, w, d, h, hip, red, use)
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
    eave - 0.07,
    h - porch.drop,
    striped ? 0.236 : 0.128,
    colors,
  )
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
    for (const sign of [-1, 1])
      m.box(x + sign * post, back + depth - 0.3, 0, 0.16, 0.16, lip - 0.12, 0xe0d7b6)
  }
  for (const post of verandaPosts(x, w))
    m.box(post - 0.06, front + porch.post - 0.06, 0, 0.12, 0.12, h - porch.drop, 0x755432)
  m.box(x - edge + 0.12, front + 1.52, h - porch.beam, 2 * edge - 0.24, 0.12, 0.138, 0x66503f)
  if (porchDisplay(use) === 'crates') {
    for (let i = 0; i < 3; i++) {
      const a = x - w / 2 + 0.36 + i * 0.85
      m.box(a, front + 0.18, 0, 0.8, 0.8, 0.76, 0xa78050)
      for (const z of [0.2, 0.55]) m.box(a - 0.03, front + 0.15, z, 0.86, 0.86, 0.055, 0x694529)
      for (let k = 0; k < 5; k++)
        m.cone(a + 0.12 + k * 0.14, front + 0.64, 0.74, 0.092, 0.063, 0.14, i % 2 ? 0xd85927 : 0x8f9c42, 5)
    }
  } else if (porchDisplay(use) === 'bench') {
    m.box(x - 1.5, front + 0.46, 0, 2.9, 0.43, 0.49, 0x7d5a37)
    m.box(x - 1.5, front + 0.35, 0.44, 2.9, 0.12, 0.56, 0x95673d)
    m.box(x - w * 0.3, y - 0.36, h - 0.34, 0.62, 0.64, 1.19, 0x894632)
    m.box(x - w * 0.3 - 0.07, y - 0.4, h + 0.85, 0.76, 0.72, 0.14, 0x4a4e4a)
  }
}
