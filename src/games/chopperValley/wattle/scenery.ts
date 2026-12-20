import { clearing } from './clearing.ts'
import { fuelTank } from '../hose.ts'
import { bowser } from '../yards.ts'
import { acrossHighway, acrossStreet } from './roads.ts'
import { footways, roadside } from './roadside.ts'
import { pavement } from './pavement.ts'
import type { Tile } from '../region.ts'
import { Mesh, landingPad } from '../geometry.ts'
import { at } from '../buildings/structure.ts'
import { buildings } from '../buildings/inventory.ts'
import { exterior } from './facades.ts'
import { utility, vehicle } from '../vehicles.ts'
import { pads, lots, crossings, parked, pastures, fields } from './plan.ts'
import { tileSize, spacing, lattice, elevation, segments } from './survey.ts'

const paint = [0x96a651, 0xafae60, 0x81974c, 0xc7ac63, 0x9c9f4d]
const parts = new Map<number, ((m: Mesh) => void)[]>()
const key = (i: number, j: number) => i * 2048 + j
function add(x: number, y: number, fn: (m: Mesh) => void) {
  const k = key(Math.floor(x / tileSize), Math.floor(y / tileSize))
  if (!parts.has(k)) parts.set(k, [])
  parts.get(k)!.push(fn)
}
pavement(add)
add(fuelTank.x, fuelTank.y, (m) => {
  m.material = 8
  bowser(m, fuelTank.x, fuelTank.y)
})
roadside(add)
footways(add)
for (const { x, y, foot, length } of crossings)
  add(x, y, (m) => {
    const r = foot ? 1.28 : 4.35
    m.material = 0
    m.box(x - length / 2, y - r, -0.46, length, 2 * r, 0.46, 0x837769)
    for (const s of [-1, 1]) {
      const v = y + s * r
      m.box(x - length / 2, v - 0.085, 0.89, length, 0.17, 0.17, 0xe4ded0)
      m.box(x - length / 2, v - 0.05, 0.38, length, 0.1, 0.09, 0xaba899)
      for (let a = -40; a <= 40; a += 4) m.box(x + a - 0.08, v - 0.08, 0, 0.16, 0.16, 1, 0x788786)
      for (const a of [-13, 13]) m.box(x + a - 1, v - s * r * 0.64 - 0.48, -2.8, 2, 0.96, 2.8, 0x8d887d)
    }
  })
for (const [i, [x, y, w, d]] of fields.entries())
  add(x + w / 2, y + d / 2, (m) => {
    m.material = 0
    m.sheet(x, y, 0.008, w, d, paint[i % paint.length])
    if (i >= 24 && i <= 35) {
      // Contoured rows of orchard trees are planted by the grove sampler.
      for (let k = 5; k < w - 3; k += 9) m.sheet(x + k, y, 0.013, 3, d, 0x8a733c)
    } else {
      for (let k = 0; k < d - 7; k += 14) m.sheet(x, y + k, 0.012, w, 6, paint[i % paint.length] - 0x060604)
    }
    for (const s of [0, 1]) {
      const gate = s ? 0 : 8
      m.box(x, y + s * d, 0.46, w - 30 - gate, 0.058, 0.064, 0x826841)
      m.box(x + w - 30, y + s * d, 0.46, 30, 0.058, 0.064, 0x826841)
      m.box(x + s * w, y, 0.46, 0.058, d, 0.064, 0x826841)
      for (let u = 0; u < w; u += 10)
        if (s || u < w - 38 || u > w - 30) m.box(x + u, y + s * d, 0, 0.12, 0.12, 0.96, 0x705535)
      for (let u = 0; u < d; u += 10) m.box(x + s * w, y + u, 0, 0.12, 0.12, 0.96, 0x705535)
    }
  })
for (const lot of lots)
  add(lot.x, lot.y, (m: Tile) => {
    const { id, x, y, z, turn } = lot
    at(m, x, y, z, turn, () => {
      const b = buildings[id],
        d = b.depth / 2,
        w = b.width / 2
      m.material = 9
      m.sheet(-w - 1.2, -d - 1, 0.013, 2 * w + 2.4, 2 * d + 3.6, 0xa39880)
      const direction = turn ? -1 : 1
      let distance = Infinity
      for (const { a, dx, dy } of segments) {
        if (!dx || (x - a[0]) / dx < 0 || (x - a[0]) / dx > 1) continue
        const r = (a[1] + ((x - a[0]) * dy) / dx - y) * direction
        if (r > d && r < distance) distance = r
      }
      if (distance < 72) {
        const span = b.bay ? w : b.group === 'Main Street' ? w : 0.94
        m.sheet(-span, d, 0.022, span * 2, distance - d, 0xb2a78e)
      }
      const start = m.data.length / 5
      m.stamp(exterior(id))
      // A rooftop pad belongs to the exterior draw range, including its
      // shadow. Cut it away with the roof when the pilot goes inside.
      const pad = pads.find((site) => site.x === x && site.y === y && site.z > z)
      if (pad) landingPad(m, 0, 0, pad.z - z)
      m.facades ??= new Map()
      m.facades.set(lot, [start, m.data.length / 5])
    })
  })
for (const { x, y, z, id } of pads)
  add(x, y, (m) => {
    if (['spur', 'hut', 'gorge', 'stock', 'orchard', 'dairy', 'pass'].includes(id)) {
      // Bush landing grounds are recognisable clearings without painted asphalt.
      m.material = 0
      m.cone(x, y, z - 0.04, 10.4, 10.2, 0.064, 0xa5a65c, 18, 0.82)
      for (const s of [-1, 1])
        for (const t of [-1, 1]) m.sheet(x + s * 6 - 0.5, y + t * 5 - 0.16, z + 0.04, 1, 0.32, 0xfff0c8)
    } else if (!lots.some((lot) => lot.x === x && lot.y === y && lot.z < z)) landingPad(m, x, y, z)
  })
for (const { x, y, z, length, paint } of parked)
  add(x, y, (m) => {
    const body = new Mesh()
    if (length) vehicle(body, length, paint)
    else utility(body, x)
    at(m, x, y, z + 0.032, 0, () => m.stamp(body))
  })
// Grass airstrip with a paved taxiway clear of the highway to the north.
for (let y = -30; y < 770; y += 100)
  add(152, y, (m) => {
    m.material = 0
    m.sheet(132, y, 0.009, 40, 100, 0x91a35c)
    m.sheet(141, y, 0.016, 22, 100, 0xb2b16c)
    for (const side of [-1, 1])
      for (let i = 0; i < 100; i += 25) m.sheet(152 + 11 * side - 0.4, y + i, 0.027, 0.8, 2.3, 0xfff2c8)
    if (y === -30 || y === 670)
      for (let j = -4; j <= 4; j++) m.sheet(151.6 + 2 * j, y + (y < 0 ? 5 : 87), 0.028, 0.8, 8, 0xfff9da)
  })
add(0, 0, (m) => {
  m.material = 9
  m.sheet(-43, -12.5, 0.014, 65, 45, 0x8c8c7e)
  m.sheet(20, 2, 0.023, 121, 12, 0x918f7e)
  m.material = 0
  for (const side of [-1, 1]) m.sheet(-42, side * 10 - 0.08, 0.026, 60, 0.16, 0xffca54)
  for (let x = 24; x < 139; x += 8) m.sheet(x, 8, 0.036, 4, 0.19, 0xffd66e)
  m.box(11, -6, 0, 0.11, 0.11, 5.45, 0xf7ede2)
  for (let i = 0; i < 6; i++)
    m.tube(
      [11 + 0.34 * i, -6, 5.33 - 0.085 * i],
      [11 + 0.34 * (i + 1), -6, 5.245 - 0.085 * i],
      0.31 - 0.031 * i,
      i % 2 ? 0xf9ebda : 0xf05524,
    )
})
export function tile(i: number, j: number) {
  const m = new Mesh(),
    x0 = i * tileSize,
    y0 = j * tileSize
  const h = lattice(i, j),
    n = tileSize / spacing
  // Blend grass and exposed rock across the same triangles used for contact.
  // Sample just the outer ring at tile edges, matching lattice's Float32 heights
  // without generating or retaining a whole neighbouring tile.
  const colors = new Uint32Array(h.length)
  for (let b = 0; b <= n; b++)
    for (let a = 0; a <= n; a++) {
      const k = b * (n + 1) + a,
        x = x0 + a * spacing,
        y = y0 + b * spacing,
        z = h[k]
      const west = a ? h[k - 1] : Math.fround(elevation(x - spacing, y))
      const east = a < n ? h[k + 1] : Math.fround(elevation(x + spacing, y))
      const north = b ? h[k - n - 1] : Math.fround(elevation(x, y - spacing))
      const south = b < n ? h[k + n + 1] : Math.fround(elevation(x, y + spacing))
      const rise = Math.abs(z - west) + Math.abs(z - east) + Math.abs(z - north) + Math.abs(z - south)
      const grade = Math.min(255, Math.round((255 * rise) / (2 * spacing)))
      colors[k] = (grade << 16) | 0x8080
    }
  const water: number[] = []
  let lake = true
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      const k = b * (n + 1) + a,
        x = x0 + a * spacing,
        y = y0 + b * spacing
      const z = h[k],
        u = h[k + 1],
        v = h[k + n + 2],
        w = h[k + n + 1]
      const lo = Math.min(z, u, v, w),
        hi = Math.max(z, u, v, w)
      if (lo <= -1) water.push(k)
      if (hi > -2.2) lake = false
      m.material = lo < 0 ? 20 : hi > 1 ? 11 : 1
      m.write(x, y, z, colors[k], m.material)
      m.write(x + spacing, y, u, colors[k + 1], m.material)
      m.write(x + spacing, y + spacing, v, colors[k + n + 2], m.material)
      m.write(x + spacing, y + spacing, v, colors[k + n + 2], m.material)
      m.write(x, y + spacing, w, colors[k + n + 1], m.material)
      m.write(x, y, z, colors[k], m.material)
    }
  // Match the same diagonal as the terrain. Interpolate the bed height
  // through the water to paint shallows that follow the actual shoreline.
  m.material = 2
  const surface = (k: number) => {
    const depth = Math.max(0, Math.min(255, Math.round(255 * (1 + h[k] / 2.2))))
    m.write(x0 + (k % (n + 1)) * spacing, y0 + Math.floor(k / (n + 1)) * spacing, -1, depth << 16, 2)
  }
  if (lake) m.sheet(x0, y0, -1, tileSize, tileSize, 0)
  else for (const k of water) {
    surface(k)
    surface(k + 1)
    surface(k + n + 2)
    surface(k + n + 2)
    surface(k + n + 1)
    surface(k)
  }
  for (const draw of parts.get(key(i, j)) ?? []) draw(m)
  return m
}

// Connected pavements, loading aprons and a marked crossing to the school.
add(64, 1220, (m) => {
  m.material = 9
  for (const y of [1136, 1210, 1320]) {
    for (const x of acrossStreet)
      for (let a = -3; a <= 3; a++) m.sheet(x, y + a - 0.25, 0.052, 2.6, 0.5, 0xede6ca)
  }
  for (const y of acrossHighway)
    for (let u = -3; u <= 3; u++) m.sheet(90 + u - 0.24, y, 0.06, 0.48, 2.6, 0xede6ca)
  // High Street shopfronts, bus bays and a shared emergency forecourt.
  m.sheet(-93, 1198, 0.023, 135, 8, 0xaaa393)
  m.sheet(-93, 1204, 0.029, 135, 2.4, 0xbfb293)
  m.sheet(-82, 1123, 0.019, 143, 9.5, 0x888881)
  m.sheet(126, 1111, 0.019, 137, 21.5, 0x97968e)
  m.sheet(126, 1076, 0.018, 137, 15, 0x989689)
  m.sheet(148, 1164, 0.02, 80, 13, 0x99948a)
  for (const [x, y, n] of [
    [127, 1127, 10],
    [235, 1127, 9],
    [-48, 1126, 10],
    [152, 1170, 18],
  ]) {
    for (let k = 0; k <= n; k++) m.sheet(x + 3.3 * k, y, 0.03, 0.09, 5.4, 0xf7ebcd)
  }
  // A service alley gives deliveries a route behind the row of shops.
  m.sheet(-110, 1171, 0.021, 197, 5, 0xb7a176)
  for (const x of [-79, -57, -42, -24, -5, 30]) m.sheet(x - 1.3, 1175, 0.018, 2.6, 14, 0xb7a176)
  // Lawns and garden boundaries set the houses back from the footpath.
  for (const { x, y, turn } of lots) {
    if (y !== 1229 && y !== 1300) continue
    const dir = turn ? -1 : 1
    m.material = 0
    m.sheet(x - 11, y - (dir > 0 ? 28 : 15), 0.009, 22, 43, 0x899e58)
    for (const side of [-1, 1]) {
      m.box(x + side * 10.5, y - (dir > 0 ? 26 : 12), 0.012, 0.41, 38, 0.62, 0x526b3b)
    }
    m.box(x - 10.5, y - 26 * dir, 0.012, 21, 0.36, 0.66, 0x546f3f)
  }
})
// School oval and a clear emergency landing alternative at street level.
add(28, 1398, (m) => {
  m.material = 0
  m.cone(28, 1398, -0.06, 58, 58, 0.085, 0x879945, 54, 0.71)
  m.cone(28, 1398, 0.026, 53, 53, 0.006, 0xe8dbac, 54, 0.7)
  m.cone(28, 1398, 0.033, 52.7, 52.7, 0.006, 0x81964b, 54, 0.7)
  m.cone(28, 1398, 0.041, 7, 7, 0.006, 0xe8dbac, 36)
  m.cone(28, 1398, 0.048, 6.75, 6.75, 0.005, 0x81964b, 36)
  m.sheet(27.9, 1361, 0.055, 0.2, 74, 0xefe4b6)
})
add(320, 3959, clearing)

// Short pedestrian routes from the pads to the first public threshold.
for (const [x, y, X, Y, z] of [
  [4530, 2957, 4530, 3010, 128],
  [3080, -2187, 3080, -2220, 62],
  [-5560, -1013, -5560, -970, 156],
  [-4140, 3947, -4140, 3990, 194],
  [5700, -4031, 5700, -4070, 205],

  [-226, 1773, -226, 1740, 0],
  [1370, 5977, 1340, 6020, 0],
  [740, -3817, 740, -3830, 0],
  [-1040, -5943, -1040, -5910, 0],
  [-1300, -2173, -1300, -2140, 0],
]) {
  add(x, y, (m) => {
    m.material = 9
    at(m, x, y, z, Math.atan2(Y - y, X - x), () =>
      m.sheet(0, -0.82, 0.016, Math.hypot(X - x, Y - y), 1.64, 0xb9a577),
    )
  })
}

for (const { trough: x, water: y } of pastures)
  add(x, y, (m) => {
    m.material = 0
    m.box(x - 2.4, y - 0.58, 0, 4.8, 1.16, 0.72, 0x878f88)
    m.sheet(x - 2.26, y - 0.43, 0.73, 4.52, 0.86, 0x41696b)
  })
