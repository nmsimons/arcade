import { soilMaterial, craterHeight, floorRadius, lip, stretch } from './craters.ts'
import { roughHeight, rubbleHeight } from './ground.ts'
import type { Mesh, Vertex } from './mesh'
import { level } from './region.ts'
import type { Structure, Region } from './region'

function randomAt(x: number, y: number) {
  let seed = (x * 1009 + y * 37) | 0
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

// Scorch marks on roofs and in parking bays stay flat. Ground blasts
// have a sunken floor, a steep bank and a broken crown of displaced soil.
export function blast(mesh: Mesh, x: number, y: number, r: number, z: number, kind: 'roof' | 'wreck' | 'crater') {
  const crater = kind === 'crater'
  const random = randomAt(x, y)
  const { quad, rect, vertex } = mesh
  const n = crater ? 32 : 20
  const rim = Array.from({ length: n }, () => 0.76 + 0.34 * random())
  for (let i = 0; i < n; i++) {
    const p = (k: number, t: number, h: number): Vertex => {
      const a = (2 * Math.PI * k) / n
      const radius = crater ? t : t * rim[k % n]
      return [
        x + Math.cos(a) * r * radius,
        y + Math.sin(a) * r * radius * stretch,
        crater ? craterHeight(t, a) + h : z + h,
      ]
    }
    if (crater) {
      const outer = (k: number) => p(k, 0.88 + 0.73 * (rim[k % n] - 0.76), 1.24)
      const cap = (k: number) => p(k, lip, 0)
      const toe = (k: number) => p(k, floorRadius((2 * Math.PI * k) / n), 0)
      quad(outer(i), outer(i + 1), cap(i + 1), cap(i), i % 3 ? 0x695b48 : 0x786854)
      quad(cap(i), cap(i + 1), toe(i + 1), toe(i), i % 4 ? 0x504638 : 0x5b4f41)
      for (const v of [toe(i), toe(i + 1), p(i, 0, 0)]) vertex(v, i % 3 ? 0x322f28 : 0x38332b)
      if (rim[i] > 0.89) {
        // Raised wedges of broken pavement, tipped toward the blast.
        const a = p(i, 0.64, 1.1),
          b = p(i + 1, 0.69, 0.7)
        const c = p(i + 1, rim[i] * 0.81, 1.1),
          d = p(i, 0.84, 1.15)
        quad(a, b, c, d, [0x8e7b60, 0x7c796b, 0x665448, 0x9c8f78][i % 4])
        quad(a, p(i, 0.61, 0), p(i + 1, 0.63, 0), b, 0x38342c)
      }
    } else {
      quad(p(i, 1, 0.01), p(i + 1, 1, 0.01), p(i + 1, 0.68, 0.02), p(i, 0.68, 0.02), i % 3 ? 0x49453b : 0x514d41)
      quad(p(i, 0.72, 0.04), p(i + 1, 0.72, 0.04), p(i + 1, 0.57, 0.09), p(i, 0.57, 0.09), i > 10 ? 0x696253 : 0x383831)
      for (const v of [p(i, 0.59, 0.1), p(i + 1, 0.59, 0.1), [x, y, z + 0.1] as Vertex])
        vertex(v, i % 3 === 1 ? 0x272928 : 0x2d2e29)
    }
    if (crater ? i % 5 === 0 && rim[i] > 0.83 : i % 3 === 0) {
      const a = p(i, 0.75, 0.15),
        b = p(i, crater ? 1.24 : 1.4, crater ? 1.33 : 0.15),
        c = p(i + 1, crater ? 1.39 : 1.58, crater ? 1.33 : 0.15)
      quad(a, [a[0] + 2, a[1], a[2]], b, [b[0] - 1, b[1], b[2]], 0x292e2b)
      quad(b, [b[0] - 1, b[1], b[2]], c, [c[0] + 0.5, c[1], c[2]], 0x292e2b)
    }
  }
  for (let i = 0; i < r * 1.8; i++) {
    const a = random() * 6.28,
      t = r * (0.48 + random() ** 2 * 1.35)
    const w = 1 + random() * 4
    rect(
      x + t * Math.cos(a),
      y + t * Math.sin(a) * stretch,
      w,
      w * 0.72,
      [0x73604d, 0x878474, 0x363332, 0x9a775e, 0x58605a][i % 5],
      (crater && t < r ? craterHeight(t / r, a) : z) + 0.2 + random() * 0.1,
    )
  }
  if (kind === 'roof') {
    for (let i = -1; i <= 1; i++) {
      const u = x + i * r * 0.29
      rect(u, y - r * 0.58, 2.5, r * (0.15 + random() * 0.54), 0xaf8966, z + 0.6)
      rect(u, y + r * 0.22, 2.5, r * 0.38, 0x6a5942, z + 0.5)
    }
  }
}

// Low, fractured slabs and brick fragments. The chunk tops trace the same
// rounded mound the wheels climb. Loose splinters thin out past the toe.
function rubble({ cell, vertex, quad }: Mesh, x: number, y: number, w: number, h: number) {
  cell(x, y)
  const random = randomAt(x, y)
  const rim = Array.from({ length: 14 }, (_, i): Vertex => {
    const a = (i * Math.PI) / 7,
      r = 0.86 + random() * 0.3
    return [x + w * r * Math.cos(a), y + h * r * Math.sin(a), 1.23]
  })
  for (const [i, a] of rim.entries()) {
    const b = rim[(i + 1) % rim.length]
    const color = i % 3 ? 0x66584b : 0x756758
    vertex(a, color)
    vertex(b, color)
    vertex([x, y, 4.4], color)
  }
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4,
      r = Math.sqrt(i / 20) * (0.82 + random() * 0.46)
    const cx = x + Math.cos(a) * r * w,
      cy = y + Math.sin(a) * r * h
    const z = 1.55 + rubbleHeight(r) + random() * 0.9
    const size = 1.1 + (1 - Math.min(r, 1)) * (3 + random() * 4)
    const angle = random() * Math.PI,
      c = Math.cos(angle) * size,
      s = Math.sin(angle) * size
    const p = (u: number, v: number, k: number): Vertex => [cx + c * u - s * v, cy + s * u + c * v, k]
    const l = p(-1, -0.5, z),
      m = p(0.86, -0.68, z - 0.2),
      n = p(1, 0.46, z + 0.24),
      o = p(-0.61, 0.54, z + 0.38)
    quad(l, m, n, o, [0x9b9483, 0xab7854, 0x777467, 0xb1aa96, 0x8f6952][i % 5])
    if (r < 0.9) {
      const foot = p(1.14, 0.7, 1.2)
      quad(o, n, foot, p(-0.67, 0.84, 1.2), 0x4d473c)
      quad(n, m, p(1, -0.72, 1.2), foot, 0x584e42)
    }
  }
}

// A tessellated oval with a ragged edge. Bound the triangle count even
// when an author stretches the patch over several city blocks.
function roughGround(mesh: Mesh, x: number, y: number, w: number, h: number) {
  mesh.cell(x, y)
  const random = randomAt(x, y)
  const size = Math.max(w, h)
  const rings = Math.min(16, Math.max(3, Math.ceil(size / 12)))
  const sides = Math.min(64, Math.max(16, Math.ceil(size * 0.5)))
  // Stagger adjacent rings so the tire ruts don't converge on a visible hub.
  const sample = (u: number, v: number): Vertex => {
    const r = Math.hypot((u - x) / w, (v - y) / h)
    return [u, v, 0.84 + roughHeight(u, v, r)]
  }
  let inner: Vertex[] = Array(sides).fill(sample(x, y))
  for (let i = 1; i <= rings; i++) {
    const outer = Array.from({ length: sides }, (_, j) => {
      const a = ((j + 0.5 * (i % 2)) * Math.PI * 2) / sides
      const r = i === rings ? 0.91 + 0.14 * random() : (i + 0.42 * (random() - 0.5)) / rings
      return sample(x + w * r * Math.cos(a), y + h * r * Math.sin(a))
    })
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides
      const color = i === rings ? 0x786248 : 0x896c4d
      const triangle = (a: Vertex, b: Vertex, c: Vertex) => {
        for (const v of [a, b, c]) mesh.vertex(v, color, soilMaterial)
      }
      if (i % 2) {
        triangle(inner[next], outer[j], outer[next])
        if (i > 1) triangle(inner[j], outer[j], inner[next])
      } else {
        triangle(inner[j], outer[j], outer[next])
        triangle(inner[j], outer[next], inner[next])
      }
    }
    inner = outer
  }
  const stones = Math.min(220, Math.ceil((w * h) / 95))
  for (let i = 0; i < stones; i++) {
    const a = i * 2.4,
      r = Math.sqrt(random()) * 1.14
    const [u, v, z] = sample(x + w * r * Math.cos(a), y + h * r * Math.sin(a))
    const k = 0.55 + 1.65 * random()
    mesh.quad(
      [u - k, v, z + 0.4],
      [u, v - 0.6 * k, z + 0.9],
      [u + k, v, z + 0.7],
      [u, v + 0.6 * k, z + 0.35],
      i % 3 ? 0x554937 : 0xb39b78,
      soilMaterial,
    )
  }
}

export function neighborhood(mesh: Mesh, { parking, terrain }: Region) {
  const { cell, rect, solid, disk } = mesh
  const [ox, oy] = level.cityOrigin
  // Paved blocks between curbs, with narrow concrete expansion joints.
  for (const [x, w] of [
    [14, 212],
    [350, 196],
    [670, 248],
    [1060, 190],
    [1374, 214],
  ]) {
    for (const [y, h] of [
      [6, 140],
      [250, 240],
      [608, 240],
      [954, 136],
    ]) {
      cell(ox + x, oy + y)
      rect(ox + x, oy + y, w, h, 0x868878, -0.65)
      rect(ox + x + 8, oy + y + 8, w - 16, h - 16, 0x707668, -0.58)
      for (let i = 0; i < w; i += 26) rect(ox + x + i, oy + y, 1, h, 0x62695f, -0.43)
    }
  }
  // The school court behind the western flats.
  cell(3568, 2200)
  rect(3580, 2204, 164, 143, 0x525e50, -0.3)
  rect(3586, 2282, 152, 60, 0x946750, -0.2)
  rect(3589, 2285, 146, 54, 0x597c69, -0.1)
  rect(3661, 2285, 2, 54, 0xddd4b2, 0.05)
  disk(3662, 2312, 12, 0.07, 0xddd4b2)
  disk(3662, 2312, 10, 0.09, 0x9a6752)
  for (const x of [3590, 3710]) {
    rect(x, 2301, 25, 22, 0xd6ceb2, 0.1)
    rect(x + 2, 2303, 21, 18, 0x9a6752, 0.15)
  }
  // Painted pull-in at the actual bus parking positions. The curb is
  // interrupted at the covered hospital entrance.
  cell(4150, 1900)
  rect(4132, 1818, 17, 176, 0x95927c, 0.82)
  for (let i = 0; i < 13; i++) rect(4144, 1820 + i * 14, 6, 10, i % 2 ? 0xb3533a : 0xede2b5, 1)
  for (let i = 0; i < 2; i++) {
    const y = 1825 + i * 89
    rect(4151, y, 33, 2, 0xdeb867, 1)
    rect(4182, y, 2, 81, 0xdeb867, 1)
    rect(4151, y + 80, 33, 2, 0xdeb867, 1)
  }
  for (const bay of parking) {
    const w = bay.width,
      h = bay.height
    mesh.oriented(bay.x + w / 2, bay.y + h / 2, bay.angle, () => {
      const x = -w / 2,
        y = -h / 2
      rect(x - 2, y - 2, w + 4, h + bay.setback + 2, 0x656a61, 0.42)
      for (let i = 0; i <= w; i += 24) rect(x + i, y + 1, 1.3, h - 4, 0xc4bda2, 0.55)
      rect(x, y + 1, w, 1.3, 0xccc5aa, 0.55)
      for (const [i, code] of [...bay.row].entries()) {
        rect(x + i * 24 + 5, y + 3, 14, 3, 0x989482, 0.57)
        if (code === 'w') blast(mesh, x + i * 24 + 12, 2, 21, 1.6, 'wreck')
      }
    })
  }
  // Broken partitions inside the exposed foundations of the Arcade ruins.
  for (const [x, y, w, h] of [
    [3677, 1770, 68, 82],
    [4590, 1770, 290, 96],
    [4590, 2224, 295, 122],
    [3360, 2474, 62, 129],
  ]) {
    cell(x, y)
    rect(x, y, w, h, 0x62594d, 0.1)
    for (let i = 20; i < w - 16; i += 49) {
      rect(x + i, y + 1, 4, h * 0.38, 0xb59d78, 0.33)
      rect(x + i, y + h * 0.68, 5, h * 0.32, 0x3b3e36, 0.33)
    }
    for (let i = 0; i < 6; i++) rect(x + 8 + i * 13, y + h - 22, 9, 5, 0x968774, 0.38)
  }
  for (const [x, y, w, h] of terrain.rough) roughGround(mesh, x, y, w, h)
  for (const [x, y, r] of terrain.shells) {
    cell(x, y)
    blast(mesh, x, y, r, 1.4, 'crater')
  }
  for (const [x, y, w, h] of terrain.rubble) rubble(mesh, x, y, w, h)
  // Evacuation checkpoint: striped concrete blocks, radio and sandbags.
  cell(4160, 2500)
  for (const x of [4143, 4237]) {
    for (let i = 0; i < 9; i++) {
      solid(x, 2504 + i * 13, 18, 11, 49, 0xbca578, 44)
      rect(x + 3, 2505 + i * 13, 10, 7, 0x978055, 50)
    }
  }
}

export function parkedVehicle(mesh: Mesh, b: Structure, index: number) {
  // Fit the standard 17 × 35 model to the physical footprint of each car.
  const sx = b.width / 17, sy = b.height / 35
  const rect: Mesh['rect'] = (x, y, w, h, ...args) => mesh.rect(b.x + x * sx, b.y + y * sy, w * sx, h * sy, ...args)
  const solid: Mesh['solid'] = (x, y, w, h, ...args) => mesh.solid(b.x + x * sx, b.y + y * sy, w * sx, h * sy, ...args)
  const { kind } = b
  const wreck = kind === 'wreck',
    ambulance = kind === 'ambulance'
  const paint = wreck
    ? 0x523d32
    : ambulance
      ? 0xf1edda
      : [0x9e503b, 0x789597, 0xb4b498, 0x436078, 0xb88b4a, 0x446b59][index % 6]
  for (const dy of [5, 24]) solid(0, dy, 17, 6, 4, 0x232723)
  solid(1, 0, 15, 35, 8, paint, 3)
  solid(2, 6, 13, 24, 11, wreck ? 0x201f1c : 0x253741, 8)
  if (!wreck) rect(3, 7, 11, 3, 0x6c9398, 11.2)
  solid(3, 11, 11, ambulance ? 23 : 14, 14, paint, 11)
  if (ambulance) {
    rect(4, 20, 9, 3, 0xc34432, 15)
    rect(7, 17, 3, 9, 0xc34432, 15)
    rect(4, 12, 9, 2, 0x518790, 15)
  } else if (wreck) {
    rect(4, 13, 8, 10, 0x252420, 15)
    rect(2, 2, 11, 2, 0x665849, 10)
  }
  for (const dx of [2, 11]) {
    rect(dx, 0, 4, 2, wreck ? 0x272a22 : 0xe6d8ac, 8.3)
    rect(dx, 33, 4, 2, 0x9c3c32, 8.3)
  }
}

export function roofDetails(mesh: Mesh, b: Structure, z: number, i: number) {
  const { rect, solid, quad } = mesh
  const { kind, x, y, width: w, height: h } = b
  const rand = randomAt(x, y)
  if (kind === 'shop') {
    // Canvas awnings face the footpath, with a lit sign over the door.
    const fabric = [0xb24232, 0x377772, 0x405b87, 0xc48836][i % 4]
    for (let j = 2; j < w - 6; j += 6) {
      const col = j % 12 === 2 ? fabric : 0xf2dfaf
      quad(
        [x + j, y + h - 9, z + 1],
        [x + j + 6, y + h - 9, z + 1],
        [x + j + 6, y + h + 5, z - 3],
        [x + j, y + h + 5, z - 3],
        col,
      )
    }
    rect(x + 10, y + h - 19, w - 20, 8, fabric, z + 0.8)
    for (let j = 15; j < w - 15; j += 6) rect(x + j, y + h - 17, 4, 4, 0xeedebc, z + 1)
  }
  if (kind === 'apartments' || kind === 'workshop') {
    // Balcony canopies, laundry and pots on the inhabited blocks.
    const fabric = [0xb65c46, 0x437573, 0x53698c, 0xa28a47][i % 4]
    for (let dx = 4; dx < w - 10; dx += 6) rect(x + dx, y + h - 10, 6, 11, dx % 12 === 4 ? fabric : 0xe0d1ad, z + 0.7)
    rect(x + 8, y + h / 2, w - 18, 1, 0x484c42, z + 0.4)
    for (let j = 0; j < 4; j++) {
      rect(
        x + 10 + j * 9,
        y + h / 2 + 1,
        7,
        6 + rand() * 6,
        [0xefe1bf, 0x77968d, 0x99564a, 0xe0bf7e][(i + j) % 4],
        z + 0.62,
      )
    }
    for (let j = 0; j < 3; j++) solid(x + w - 13 - j * 10, y + 10, 7, 11, z + 4, 0x465f3b, z)
  }
  if (kind === 'office') {
    // Banks of rooftop skylights with several panes blown out.
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 2; k++) {
        const u = x + 9 + j * 14,
          v = y + 33 + k * 15
        rect(u, v, 13, 14, 0xb3b6a2, z + 0.5)
        rect(u + 1, v + 1, 11, 12, rand() < 0.2 ? 0x333932 : 0x5b8189, z + 0.6)
      }
  }
  if (kind === 'hospital' && w > h) {
    solid(x + w - 28, y + 8, 34, 59, z + 3, 0x659690, z)
    for (let k = 0; k < 6; k++) rect(x + w - 28, y + 8 + k * 11, 34, 2, 0xc8d4be, z + 4)
  }
  if (kind === 'house') {
    solid(x + w - 23, y + h * 0.33, 11, 11, z + 22, 0x92553d, z + 6)
    rect(x + w - 21, y + h * 0.33 + 2, 7, 7, 0x463b35, z + 23)
  }
  if (kind === 'base' && x === 4140) {
    for (let dx = 24; dx < w - 24; dx += 17) {
      quad(
        [x + dx, y + 1, z + 16],
        [x + dx + 8, y + 1, z + 16],
        [x + dx + 15, y + 12, z + 16],
        [x + dx + 7, y + 12, z + 16],
        0xe1ab46,
      )
    }
  }
  const [ox, oy] = level.cityOrigin
  if (kind !== 'hospital' && x >= ox && x <= ox + 1600 && y > oy && y < oy + 1100 && i % 4 === 1) {
    blast(
      mesh,
      x + w * 0.55,
      y + h * 0.52,
      Math.min(34, w * 0.38, h * 0.38),
      z + (kind === 'warehouse' ? 13.4 : 1),
      'roof',
    )
  }
}
