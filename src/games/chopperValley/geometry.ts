import { drawLifeline } from './abseil.ts'
import { pump } from './hose.ts'
import { drawHose } from './hoseModel.ts'
import { distantPaint } from './vehicles.ts'
import { inFrame, localScale } from './visibility.ts'
import { cattleModels, drawCattle } from './cattle.ts'
import { panels, shell } from './forms.ts'
import { accessGear } from './access.ts'
import { aircraftCabin, drawCabin } from './cabin.ts'
import { fleetModels, movement } from './life.ts'
import { township } from './town.ts'
import { yards } from './yards.ts'
import { jetty, spillway, ferry } from './river.ts'
import { debris, atmosphere } from './effects.ts'
import type { View } from './view.ts'
import { activity } from './crew.ts'
import { basis, rotorRadius } from './flight.ts'
import type { Flight, Point } from './flight.ts'
import {
  bank,
  bridge,
  bridgePiles,
  porch,
  porchDoor,
  doorCap,
  creek,
  houses,
  pads,
  randomStream,
  alongLane,
  insideField,
  walkingHeight,
  riverBank,
} from './valley.ts'

import { bakeSurface, surfaceSize } from './surface.ts'
import { contours, extent, terrainHeight } from './relief.ts'
import { barn, bushTree, station, stone, tussock } from './scenery.ts'
const tau = 2 * Math.PI
export class Mesh {
  data: number[] = []
  // Baked and close-up meshes retain full proportions. The live pass sets
  // the pixel scale of the world buffer, independent of CSS and HUD size.
  pixelsPerMetre = Infinity
  transform = (p: Point) => p
  material = 0
  vertex(p: Point, color: number) {
    const [x, y, z] = this.transform(p)
    this.write(x, y, z, color, this.material)
  }
  write(x: number, y: number, z: number, color: number, material: number) {
    this.data.push(x, y, z, color, material)
  }
  // Stamp a baked local mesh using three transformed unit vectors. Avoid
  // re-lofting the cabin or allocating a point for every vertex each tick.
  stamp(mesh: Mesh) {
    const [x, y, z] = this.transform([0, 0, 0])
    const [a, b, c] = this.transform([1, 0, 0]),
      [d, e, f] = this.transform([0, 1, 0]),
      [g, h, j] = this.transform([0, 0, 1])
    const data = mesh.data
    for (let i = 0; i < data.length; i += 5) {
      const l = data[i],
        r = data[i + 1],
        t = data[i + 2]
      this.write(
        x + l * (a - x) + r * (d - x) + t * (g - x),
        y + l * (b - y) + r * (e - y) + t * (h - y),
        z + l * (c - z) + r * (f - z) + t * (j - z),
        data[i + 3],
        data[i + 4],
      )
    }
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: number) {
    for (const p of [a, b, c, c, d, a]) this.vertex(p, color)
  }
  sheet(x: number, y: number, z: number, w: number, d: number, color: number) {
    this.quad([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], color)
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: number) {
    this.sheet(x, y, z + h, w, d, color)
    this.sheet(x, y, z, w, d, color)
    const corners = [
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ]
    corners.forEach(([a, b], i) => {
      const [c, e] = corners[(i + 1) % 4]
      this.quad([a, b, z], [c, e, z], [c, e, z + h], [a, b, z + h], color)
    })
  }
  // Octagonal tube between two local points, used for skids, struts and wheels.
  tube(a: Point, b: Point, r: number, color: number, n = 8) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz),
      flat = Math.hypot(dx, dy)
    const ux = flat ? dy / flat : 1,
      uy = flat ? -dx / flat : 0
    const p = (o: Point, i: number): Point => {
      const c = r * Math.cos((i * tau) / n),
        s = (r * Math.sin((i * tau) / n)) / len
      return [o[0] + ux * c - uy * dz * s, o[1] + uy * c + ux * dz * s, o[2] + (dx * uy - dy * ux) * s]
    }
    for (let i = 0; i < n; i++) {
      this.quad(p(a, i), p(b, i), p(b, i + 1), p(a, i + 1), color)
      for (const o of [a, b]) {
        this.vertex(o, color)
        this.vertex(p(o, i), color)
        this.vertex(p(o, i + 1), color)
      }
    }
  }
  cone(x: number, y: number, z: number, r: number, top: number, h: number, color: number, n = 7, aspect = 1) {
    const p = (i: number, r: number, z: number): Point => [
      x + r * Math.cos((tau * i) / n),
      y + aspect * r * Math.sin((tau * i) / n),
      z,
    ]
    for (let i = 0; i < n; i++) {
      if (top > 0) {
        this.quad(p(i, r, z), p(i + 1, r, z), p(i + 1, top, z + h), p(i, top, z + h), color)
        this.vertex(p(i, top, z + h), color)
        this.vertex(p(i + 1, top, z + h), color)
      } else {
        this.vertex(p(i, r, z), color)
        this.vertex(p(i + 1, r, z), color)
      }
      this.vertex([x, y, z + h], color)
    }
  }
}

// One growable staging buffer for all moving geometry. The renderer
// consumes each view immediately, before the next frame reuses its storage.
export class LiveMesh extends Mesh {
  buffer = new Float32Array(65536)
  length = 0
  solidLength = 0
  shadowLength = 0
  aircraftStart = 0
  doorStart = 0
  doorEnd = 0
  truckStart = 0
  truckEnd = 0
  pilotStart = 0
  bodyStart = 0
  pilotEnd = 0
  readonly soles = new Float32Array(12)
  // Copy a stationary world-space batch without rebuilding vertices or
  // applying a model transform. The caller owns visibility and order.
  appendWorld(vertices: Float32Array) {
    const end = this.length + vertices.length
    if (end > this.buffer.length) {
      const next = new Float32Array(Math.max(end, this.buffer.length * 2))
      next.set(this.buffer)
      this.buffer = next
    }
    this.buffer.set(vertices, this.length)
    this.length = end
  }
  override write(x: number, y: number, z: number, color: number, material: number) {
    if (this.length + 5 > this.buffer.length) {
      const next = new Float32Array(this.buffer.length * 2)
      next.set(this.buffer)
      this.buffer = next
    }
    const a = this.buffer
    a[this.length++] = x
    a[this.length++] = y
    a[this.length++] = z
    a[this.length++] = color
    a[this.length++] = material
  }
}

// Detail 0 is always visible. Detail 1 is for close work.
export type Cell = (x: number, y: number, detail?: number) => Mesh
export function landscape(marks = bakeSurface()) {
  const cells = new Map<string, { x: number; y: number; m: Mesh; detail: number; span?: boolean }>()
  function cell(x: number, y: number, detail = 0) {
    // Divide subpixel ground cover into four deterministic distance bands.
    // Group by band at upload so each pass can stop at the first hidden one.
    if (detail) detail = 1 + ((Math.floor(x * 17) ^ Math.floor(y * 13)) & 3)
    const a = Math.round(x / 32) * 32,
      b = Math.round(y / 32) * 32,
      key = a + ',' + b + ',' + detail
    if (!cells.has(key)) cells.set(key, { x: a, y: b, m: new Mesh(), detail })
    return cells.get(key)!.m
  }
  const bed = riverBank()
  const random = randomStream(bed.seed)
  // The creek has its own fine banks. Lay the folded ridges over the
  // two grass strips only where the ground rises above them.
  const grid = contours.map((y) => Float32Array.from(contours, (x) => terrainHeight(x, y)))
  // Bake slope, shelter and side light into the existing paint bytes.
  // Concave shelves catch snow and convex ribs stay wind-scoured. The
  // broader sample picks up gullies without a per-frame horizon search.
  const slopes = grid.map((row, j) =>
    row.map((z, i) => {
      const a = Math.max(0, i - 1),
        b = Math.min(row.length - 1, i + 1)
      const u = Math.max(0, j - 1),
        v = Math.min(grid.length - 1, j + 1)
      const dx = (row[b] - row[a]) / (contours[b] - contours[a])
      const dy = (grid[v][i] - grid[u][i]) / (contours[v] - contours[u])
      const slope = Math.sqrt(1 + dx * dx + dy * dy)
      const basin = (row[a] + row[b] + grid[u][i] + grid[v][i]) * 0.25 - z
      const ravine =
        (row[Math.max(0, i - 3)] +
          row[Math.min(i + 3, row.length - 1)] +
          grid[Math.max(0, j - 3)][i] +
          grid[Math.min(j + 3, grid.length - 1)][i]) *
          0.25 -
        z
      const shade = (dx * 0.44 + dy * 0.3) / slope
      const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255)
      return (byte(1 - 1 / slope) << 16) | (byte(0.5 + 0.059 * basin + 0.016 * ravine) << 8) | byte(0.5 + shade)
    }),
  )
  for (let j = 1; j < contours.length; j++) {
    const y = contours[j - 1],
      v = contours[j]
    for (let i = 1; i < contours.length; i++) {
      const x = contours[i - 1],
        u = contours[i]
      const a = grid[j - 1][i - 1],
        b = grid[j - 1][i],
        c = grid[j][i],
        d = grid[j][i - 1]
      const height = Math.max(a, b, c, d)
      if (y >= -64 && y < 32 && x >= -extent && x < extent && !height) continue
      const m = cell((x + u) / 2, (y + v) / 2)
      m.material = height ? 11 : 1
      m.vertex([x, y, a], slopes[j - 1][i - 1])
      m.vertex([u, y, b], slopes[j - 1][i])
      m.vertex([u, v, c], slopes[j][i])
      m.vertex([u, v, c], slopes[j][i])
      m.vertex([x, v, d], slopes[j][i - 1])
      m.vertex([x, y, a], slopes[j - 1][i - 1])
    }
  }
  for (let x = -extent; x < extent; x++) {
    // Beyond the flight boundary, meet the distant mesh at its datum.
    // Leaving the creek a metre below it exposes a slit across the gorge.
    const shore = (x: number, s: number, r: number, z: number): Point => [
      x,
      creek(x) + s * (bank(x) + r),
      z * Math.min(1, (extent - Math.abs(x)) / 16),
    ]
    const water = cell(x, creek(x))
    water.material = 2
    // Interpolated red encodes the cross-stream position, bank to bank.
    for (const [dx, s] of [
      [0, -1],
      [1, -1],
      [1, 1],
      [1, 1],
      [0, 1],
      [0, -1],
    ])
      water.vertex(shore(x + dx, s, 0, -1), s === 1 ? 0xff0000 : 0)
    for (const s of [-1, 1]) {
      const m = cell(x, creek(x) + s * bank(x))
      m.material = 20
      m.quad(shore(x, s, 0, -1), shore(x + 1, s, 0, -1), shore(x + 1, s, 2, 0), shore(x, s, 2, 0), 0xb09a77)
      const grass = cell(x, s === 1 ? 0 : -50)
      grass.material = 1
      grass.quad(
        shore(x, s, 2, 0),
        shore(x + 1, s, 2, 0),
        [x + 1, s === 1 ? 32 : -64, 0],
        [x, s === 1 ? 32 : -64, 0],
        0x90905d,
      )
    }
  }
  for (const b of bed.rocks) {
    const m = cell(b.x, b.y, b.r > 0.94 ? 0 : 1)
    m.material = 0
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      m.quad(b.base[i], b.base[j], b.rim[j], b.rim[i], b.color)
      m.vertex(b.rim[i], b.color)
      m.vertex(b.rim[j], b.color)
      m.vertex(b.crown, b.color)
    }
  }
  for (const { x, y, r, seed } of bed.tufts) tussock(cell(x, y, 1), x, y, r, randomStream(seed))
  // Talus follows the toe of the bluff. Keep the upper surface close to
  // the collision mesh so a low approach never cuts through a boulder.
  const rubble = randomStream(278)
  for (const [cx, cy, r] of [
    [-178, -128, 93],
    [-705, -27, 78],
  ]) {
    for (let i = 0; i < 2050; i++) {
      const a = cx + r * (2 * rubble() - 1),
        b = cy + r * (2 * rubble() - 1)
      const z = terrainHeight(a, b)
      if (z < 0.12 || z > 18 || alongLane(a, b) || Math.abs(b - creek(a)) < bank(a) + 5) continue
      const gradient = Math.hypot(
        terrainHeight(a + 2, b) - terrainHeight(a - 2, b),
        terrainHeight(a, b + 2) - terrainHeight(a, b - 2),
      )
      if (gradient < 1.1 || gradient > 5.6) continue
      const radius = 0.36 + rubble() ** 2 * 1.34
      const stoneMesh = cell(a, b, radius < 0.67 ? 1 : 0)
      stone(
        stoneMesh,
        a,
        b,
        z - radius * 0.78,
        radius,
        radius * 0.99,
        [0x96938a, 0x86837d, 0x787774][i % 3],
        rubble,
      )
    }
  }
  spillway(cell)
  ferry(cell)
  jetty(cell(1, -17))
  accessGear(cell)
  station(cell)
  yards(cell)
  township(cell)
  for (const [index, { x, y, model, place, paint }] of fleetMeshes().parked.entries()) {
    const m = cell(x, y)
    m.transform = place
    const start = m.data.length
    m.stamp(model.body)
    // Only tag the static copy. After an impact the same local model
    // is stamped with its new pose in the live mesh, in both passes.
    if (paint !== undefined)
      for (let i = start + 4; i < m.data.length; i += 5) m.data[i] += (index + 1) * 1024
    m.transform = (p) => p
  }
  const { x: bx, y: by, length: l, height: h } = bridge
  const span = new Mesh()
  cells.set('bridge', { x: bx, y: by, m: span, detail: 0, span: true })
  span.box(bx - 3, by - l / 2, h - 0.45, 6, l, 0.4, 0x563d29)
  const boards = randomStream(196)
  const timber = [0xb28e68, 0xb9946c, 0xa88661, 0xb08c66]
  // The subdeck closes the seams. Only the top of each board is exposed.
  for (let i = 0; i < l * 2; i++)
    span.sheet(bx - 3, by - l / 2 + i * 0.5, h, 6, 0.5, timber[Math.floor(boards() * timber.length)])
  const deck = cell(bx, by)
  deck.material = 0
  for (const side of [-1, 1]) {
    const x = bx + side * 2.89
    deck.box(x - 0.093, by - l / 2, h, 0.186, l, 0.115, 0x86654b)
    deck.box(x - 0.094, by - l / 2, h + 0.515, 0.188, l, 0.156, 0xc19869)
    deck.box(x - 0.114, by - l / 2, h - 0.175, 0.228, l, 0.173, 0x725139)
    for (let j = 1; j < 10; j++) {
      const y = by - l / 2 + (j * l) / 10
      deck.box(x - 0.087, y - 0.103, h, 0.174, 0.206, 0.534, 0x78563b)
    }
    for (const end of [-1, 1]) {
      const y = by + (end * l) / 2
      deck.box(x - 0.142, y - 0.16, h, 0.284, 0.32, 0.974, 0x795537)
      deck.box(x - 0.148, y - 0.164, h + 0.847, 0.296, 0.328, 0.135, 0xffebba)
      deck.box(x - 0.139, y + end * 0.175 - 0.013, h + 0.21, 0.278, 0.026, 0.597, 0xffb524)
      const p = (dx: number, z: number): Point => [x + dx * side, y + end * 0.195, h + z]
      for (const z of [0.22, 0.489])
        deck.quad(p(-0.139, z), p(0.139, z + 0.174), p(0.139, z + 0.297), p(-0.139, z + 0.123), 0x333638)
    }
  }
  for (const s of [-1, 1]) {
    const y = by + (s * l) / 2
    // Carry the same gravel, tyre tracks and grass across the grade.
    // The 6 m ramp uses the middle 6 m of the 6.9 m road (red 17 to 238).
    // A low timber cheek closes the gap beneath the raised shoulder.
    deck.material = 1
    deck.quad([bx - 3, y, h], [bx + 3, y, h], [bx + 3, y + 4 * s, 0.006], [bx - 3, y + 4 * s, 0.006], 0)
    deck.material = 19
    for (const [dx, end] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [1, 1],
      [-1, 1],
      [-1, 0],
    ])
      deck.vertex([bx + 3 * dx, y + 4 * end * s, end ? 0.024 : h + 0.017], dx === 1 ? 0xeeffff : 0x11ffff)
    deck.material = 0
    for (const side of [-1, 1]) {
      const x = bx + side * 2.94
      deck.quad([x, y, h], [x, y + 4 * s, 0.004], [x, y + 4 * s, -0.08], [x, y, -0.08], 0x775638)
    }
  }
  for (const { x, y, half } of bridgePiles)
    deck.box(x - half, y - half, -1.1, 2 * half, 2 * half, 1.5, 0x674934)
  for (const { x, y, w, d, h, use } of houses) {
    const m = cell(x, y)
    m.material = 8
    const mill = use === 'sawmill'
    if (mill) {
      m.box(x - w / 2, y - d / 2, 0, w, d, h - 0.2, 0xb49978)
      m.box(x - w / 2 - 0.18, y - d / 2 - 0.18, h - 0.22, w + 0.36, d + 0.36, 0.22, 0x777c72)
    } else barn(m, x, y, w, d, h, use)
    // Centre each window in a bay, clear of the veranda posts. The
    // shorter sky pane and sill carry the shape without a dark border.
    const bays = w >= 15 ? 6 : 3
    for (let i = 0; i < bays; i++) {
      const span = Math.min(2.1, w / bays - 0.59)
      const u = x + w * ((i + 0.5) / bays - 0.5) - span / 2
      const v = y + d / 2
      const face = v + porch.glass
      m.quad([u, face, 1], [u + span, face, 1], [u + span, face, 1.9], [u, face, 1.9], 0x31515a)
      m.quad([u, face, 1.9], [u + span, face, 1.9], [u + span, face, 2.34], [u, face, 2.34], 0x54737a)
      m.box(u - 0.08, v, 0.89, span + 0.16, 0.19, 0.12, 0xe5d4af)
    }
    for (const s of [-1, 1]) {
      m.box(x + w / 2, y + s * (d / 2 - 0.15), 0, 0.08, 0.15, h - (mill ? 0.18 : 1.08), 0x745342)
      m.box(x + s * (w / 2 - 0.15), y + d / 2, 0, 0.15, 0.08, h - (mill ? 0.18 : 1.08), 0x775941)
    }
    for (const side of [-1, 1]) {
      const back = y + side * (d / 2 + 0.02)
      m.box(x - w / 2, back - 0.064, 0.08, w, 0.128, 0.41, 0x706852)
      m.box(x - w / 2, back - 0.12, mill ? h - 0.48 : h - 1.39, w, 0.24, 0.17, 0x655242)
      for (let a = -w / 2 + 0.13; a < w / 2; a += 2.1) {
        if (side < 0 && mill) m.box(x + a, back - 0.09, 0.14, 0.1, 0.18, h - 0.51, 0x9d8264)
        if (side < 0 && a < w / 2 - 1.58) {
          m.box(x + a + 0.32, back - 0.069, 1.14, 1.3, 0.12, 1.09, 0x2c4649)
          m.box(x + a + 0.92, back - 0.093, 1.14, 0.079, 0.13, 1.09, 0xdbca9f)
          m.box(x + a + 0.2, back - 0.11, 1.04, 1.54, 0.19, 0.12, 0xefddb9)
        }
      }
      if (mill) {
        for (let a = -7; a < 8; a += 3) {
          m.box(x + a, back - 0.13, 3.36, 2.1, 0.2, 1.42, 0x35515a)
          m.box(x + a + 1, back - 0.17, 3.36, 0.13, 0.29, 1.42, 0xb7baae)
        }
        for (let i = 0; i < 11; i++) m.sheet(x - 8 + i * 1.55, back - side * 0.82, h + 0.025, 0.82, 0.48, 0xf2b136)
      }
    }
    if (porchDoor(use)) {
      m.box(x + w / 2, y - 0.61, 0.02, 0.1, 1.22, 2.21, 0x8a5033)
      m.box(x + w / 2 + 0.1, y - 0.44, 1.11, 0.06, 0.88, 0.91, 0x395866)
      m.box(x + w / 2 + 0.1, y + 0.36, 0.9, 0.099, 0.11, 0.16, 0xf1ba53)
      m.box(
        x + w / 2,
        y - doorCap.width / 2,
        doorCap.height - 0.16,
        doorCap.depth,
        doorCap.width,
        0.16,
        0xf1ddac,
      )
      m.box(x + w / 2, y - 0.82, 0.01, 0.74, 1.64, 0.15, 0x908b77)
      continue
    }
    m.box(x + w / 2, y - 1.6, 2.89, 0.31, 3.2, 0.13, 0x785b42)
    m.box(x + w / 2, y - 1.5, 0, 0.05, 3, 2.8, 0x526c69)
    for (const a of [-1.31, 0.09]) m.box(x + w / 2, y + a, 1.58, 0.079, 1.22, 0.49, 0x324b56)
    m.box(x + w / 2, y - 1.49, 0.05, 0.093, 2.98, 0.16, 0x8b9487)
  }
  for (const { x, y, z } of pads) landingPad(cell(x, y), x, y, z)
  for (let i = 0; i < 6300; i++) {
    const x = random() * 450 - 225,
      y = random() * 450 - 225
    if (
      Math.abs(y - creek(x)) < bank(x) + 2 ||
      alongLane(x, y) ||
      terrainHeight(x, y) > 0 ||
      insideField(x, y) ||
      marks[2 * ((Math.floor(y) + surfaceSize / 2) * surfaceSize + Math.floor(x) + surfaceSize / 2) + 1] > 80 ||
      pads.some((p) => Math.hypot(x - p.x, y - p.y) < 8)
    )
      continue
    const m = cell(x, y, 1),
      r = 0.18 + random() * 0.35,
      start = m.data.length
    m.material = 0
    if (random() < 0.44) {
      for (let j = 0; j < 4; j++) tussock(m, x + (random() - 0.5) * 1.5, y + (random() - 0.5) * 1.4, r, random)
    } else if (random() < 0.35) {
      stone(m, x, y, -0.05, r, r * 0.75, 0x91826b, random)
    }
    // Consume the same seeded cluster whether or not the yard covers it.
    if (x > -8 && x < 18 && y > 13 && y < 40) m.data.length = start
  }
  return [...cells.values()].filter(({ m }) => m.data.length)
}

export function landingPad(m: Mesh, x: number, y: number, z: number) {
  m.material = 9
  if (z !== 6 && z !== 16) m.cone(x, y, z - 0.05, 8, 7.8, 0.08, 0x9c9478, 40)
  m.cone(x, y, z + 0.032, 6.7, 6.7, 0.01, 0x485453, 48)
  m.cone(x, y, z + 0.05, 5.45, 5.45, 0.01, 0xffcd65, 48)
  m.cone(x, y, z + 0.065, 5.12, 5.12, 0.01, 0x495556, 48)
  for (const s of [-1, 1]) {
    m.sheet(x + s * 1.35 - 0.36, y - 2.18, z + 0.083, 0.72, 4.36, 0xfff7da)
    for (const t of [-1, 1]) m.sheet(x + s * 4.65 - 0.34, y + t * 4.65 - 0.34, z + 0.06, 0.68, 0.68, 0xffbf49)
  }
  m.sheet(x - 1.35, y - 0.37, z + 0.083, 2.7, 0.74, 0xfff7da)
}

const orange = 0xf9610d,
  cream = 0xfff0c9,
  black = 0x293239
function fuselage() {
  const m = new Mesh()
  m.material = 5
  // The boom meets the cabin at the aft bulkhead.
  const sections = [
    [-6.7, 0.12, 0.16, 0.6],
    [-4, 0.3, 0.285, 0.44],
    [-2.67, 0.438, 0.396, 0.324],
    [-2.12, 0.86, 0.81, 0.069],
  ]
  function boomSection(i: number, j: number): Point {
    const [x, w, h, z] = sections[i],
      a = (j * tau) / 12
    const shape = (x: number) => Math.sign(x) * Math.abs(x) ** 0.7
    return [x, w * shape(Math.cos(a)), z + h * shape(Math.sin(a))]
  }
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < 12; j++) {
      const paint = i < 2 ? (j === 0 || j === 5 ? cream : orange) : j >= 1 && j <= 4 ? orange : cream
      m.quad(boomSection(i, j), boomSection(i + 1, j), boomSection(i + 1, j + 1), boomSection(i, j + 1), paint)
    }
  // Close the aft end of the boom between the two swept fins.
  for (let j = 2; j < 12; j++)
    for (const k of [0, j, j - 1]) m.vertex(boomSection(0, k), orange)
  // Taper the fins toward their tips. The cream band wraps around
  // both bevelled edges and shares its seams with the orange panels.
  panels(
    m,
    [
      [-6.59, -5.75, 0.105, 0.48, 0.038],
      [-6.738, -6.186, 0.087, 1.67, 0.032],
      [-6.758, -6.245, 0.084, 1.83, 0.031],
      [-6.79, -6.34, 0.08, 2.09, 0.03],
    ],
    [orange, cream, orange],
  )
  panels(
    m,
    [
      [-6.69, -6.4, 0.065, -0.31, 0.025],
      [-6.58, -6.06, 0.095, 0.5, 0.035],
    ],
    [orange],
  )
  for (const s of [-1, 1]) {
    const out = s * 0.99
    m.box(-5.74, s * 1.13 - 0.045, 0.36, 0.52, 0.09, 0.32, orange)
    // Bent skid runners and raked struts.
    m.tube([-1.83, out, -1.39], [1.85, out, -1.39], 0.061, black)
    m.tube([1.85, out, -1.39], [2.23, out, -1.2], 0.061, black)
    for (const a of [-1.08, 1.08]) m.tube([a * 0.86, s * 0.46, -0.65], [a, out, -1.39], 0.056, black)
    m.tube([-1.48, s * 0.39, 0.96], [-1.97, s * 0.39, 0.92], 0.155, 0x79766f)
    m.tube([-1.97, s * 0.39, 0.92], [-1.99, s * 0.39, 0.92], 0.115, black)
  }
  m.box(-5.75, -1.13, 0.46, 0.57, 2.26, 0.09, orange)
  // A rolled cowling narrows around the transmission and the air intake.
  panels(
    m,
    [
      [-1.846, 0.526, 0.577, 0.753, 0.102],
      [-1.76, 0.51, 0.579, 1.087, 0.112],
      [-1.633, 0.367, 0.497, 1.232, 0.129],
      [-1.588, 0.302, 0.38, 1.26, 0.073],
    ],
    [orange],
  )
  m.quad([0.517, -0.335, 1.09], [0.517, 0.335, 1.09], [0.391, 0.297, 1.22], [0.391, -0.297, 1.22], black)
  m.cone(0, 0, 1.24, 0.24, 0.24, 0.08, black)
  m.cone(0, 0, 1.32, 0.095, 0.095, 0.33, 0x9aa0a0)
  m.cone(0, 0, 1.59, 0.32, 0.32, 0.13, black)
  m.cone(0, 0, 1.72, 0.18, 0.13, 0.06, 0x9a9b92)
  m.tube([-6.41, -0.14, 0.62], [-6.41, 0.32, 0.62], 0.117, black)
  return aircraftCabin(Mesh, m, (j) => boomSection(3, j))
}
function rotorBlade(blur: number) {
  const m = new Mesh()
  // The blade flares out of the grip and sweeps back at the tip. As it
  // spins up, straighten the span and transfer its width into the sweep.
  const tip = rotorRadius - 0.36
  const slow = 1 - blur
  const flex = Math.max(0, 1 - blur * 1.5)
  m.material = 6 + 0.56 * slow
  shell(
    m,
    [
      [0.64, 0.085, 0],
      [1.02, 0.18, 0],
      [3.4, 0.17, 0],
      [tip - 0.14, 0.155, 0],
      [tip, 0.155, 0],
      [rotorRadius, 0.12, -0.105],
    ].map(([x, width, sweep]): Point[] => {
      const w = 0.04 + (width - 0.04) * slow
      const y = sweep * slow
      const z = -0.23 * flex * ((x - 0.64) / (rotorRadius - 0.64)) ** 2
      const h = 0.017 - 0.005 * x / rotorRadius
      return [
        [x, y - w, z - 0.004], [x, y + w * 0.4, z - h], [x, y + w, z - h * 0.52],
        [x, y + w, z + h * 0.52], [x, y + w * 0.4, z + h], [x, y - w, z + 0.004],
      ]
    }),
    (band) => band === 4 ? cream : band === 3 ? orange : black,
  )
  if (!blur) return m
  // Keep a narrow blade at the actual rotor radius. Fade the motion
  // blur away from both edges, with a longer sweep behind the blade.
  const sweep = [
    [0.105, 0], [0.034, 0.14], [0, 0.44], [-0.044, 0.29], [-0.105, 0.16],
    [-0.2, 0.125], [-0.31, 0.11], [-0.45, 0.09], [-0.63, 0.06], [-0.81, 0.03], [-1, 0],
  ]
  function strip(inner: number, outer: number, color: number) {
    function edge(r: number, i: number, offset: number) {
      const [angle, opacity] = sweep[i]
      const paint = color === black && angle <= -0.2 ? 0xbcc6cb : color
      // Material 7 carries interpolated opacity in its fractional part.
      m.write(r * Math.cos(angle), r * Math.sin(angle) + offset, 0, paint, 7 + opacity * blur)
    }
    for (let i = 1; i < sweep.length; i++) {
      const offset = sweep[i][0] >= 0 ? 0.04 : -0.04
      edge(inner, i - 1, offset)
      edge(outer, i - 1, offset)
      edge(outer, i, offset)
      edge(inner, i - 1, offset)
      edge(outer, i, offset)
      edge(inner, i, offset)
    }
  }
  strip(0.4, tip, black)
  strip(tip, rotorRadius, cream)
  return m
}
// Reuse the same four blades at steady idle and flight speed. Only bake
// intermediate meshes during spin-up and coast-down.
const bladeFrames: Mesh[] = []
let cabin: ReturnType<typeof fuselage> | undefined
// Crew and vehicle models both depend on Mesh. Bake the fleet once at
// scene construction, after all model modules have finished loading.
let livestock: ReturnType<typeof cattleModels> | undefined
let mobile: ReturnType<typeof fleetModels> | undefined
function fleetMeshes() {
  return (mobile ??= fleetModels(Mesh))
}

// Keep the heel and toe readable even when a roof casts a solid shadow.
// These small patches join the existing translucent geometry. Sample the
// surface at their edges so they cannot hang out over an open drop.
const footRing = Array.from({ length: 10 }, (_, i) => [Math.cos((i * tau) / 10), Math.sin((i * tau) / 10)])
function contactShadows(m: LiveMesh, f: Flight, v: View) {
  const p = f.pilot,
    feet = m.soles
  if (!m.pilotEnd || p.mode !== 'walking' || m.pixelsPerMetre < 9 || p.travel.mode === 'swim') return
  const floor = (x: number, y: number) =>
    f.rooms?.surface(x, y) ?? f.region?.ground(x, y) ?? walkingHeight(x, y, p.z, f.parking)
  for (let at = 0; at < feet.length; at += 6) {
    const hx = feet[at],
      hy = feet[at + 1],
      tx = feet[at + 3],
      ty = feet[at + 4]
    const heel = feet[at + 2] - floor(hx, hy),
      toe = feet[at + 5] - floor(tx, ty)
    const h = Math.min(heel, toe)
    if (h < -0.095 || h > 0.24) continue
    const lift = Math.min(1, Math.max(-1, (heel - toe) / 0.183))
    const dx = tx - hx,
      dy = ty - hy,
      len = Math.hypot(dx, dy) || 1
    const c = dx / len,
      s = dy / len
    const x = hx + dx * (0.5 + 0.38 * lift),
      y = hy + dy * (0.5 + 0.38 * lift),
      z = floor(x, y)
    const extent = 0.159 + 0.5 * len * (1 - Math.abs(lift))
    const alpha = 0.152 * (1 - Math.max(0, (h - 0.024) / 0.216))
    // Material 7 already carries per-triangle alpha in its fractional
    // part. These triangles never enter the sun's depth pass.
    // Clear the painted road markings without lifting the footprint
    // in screen space. Follow the viewing ray toward the eye.
    const bias = Math.abs(z) < 0.01 ? 0.085 : 0.019
    const near = (bias * v.cos) / Math.max(0.24, v.sin)
    const write = (x: number, y: number, z: number) =>
      m.write(x + near * v.s, y + near * v.c, z + bias, 0, 7 + alpha)
    let px = 0,
      py = 0,
      pz: number | undefined
    for (let i = 0; i <= footRing.length; i++) {
      const [a, b] = footRing[i % footRing.length]
      const u = x + c * a * extent - s * b * 0.162,
        w = y + s * a * extent + c * b * 0.162
      const level = floor(u, w)
      if (Math.abs(level - z) > Math.max(0.14, Math.abs(p.gradeX * (u - x) + p.gradeY * (w - y)) + 0.06)) {
        pz = undefined
        continue
      }
      if (pz !== undefined) {
        write(x, y, z)
        write(px, py, pz)
        write(u, w, level)
      }
      px = u
      py = w
      pz = level
    }
  }
}

export function helicopter(f: Flight, wind = 0, v?: View, stream = new LiveMesh(), pixelRatio = 1) {
  const m = stream
  m.length = 0
  m.doorStart = m.doorEnd = 0
  m.truckStart = m.truckEnd = 0
  m.pixelsPerMetre = v ? v.zoom * pixelRatio : Infinity
  if (f.pilot.travel.lifeline) drawLifeline(m, f.pilot.travel.lifeline)
  if (!f.region) {
    activity(m, f, wind, v)
    if (v) movement(m, f, v, fleetMeshes())
  } else if (v) {
    if (f.region.parked && m.pixelsPerMetre < 2) {
      const density = m.pixelsPerMetre
      for (const { x, y, z, paint } of f.region.parked) {
        if (!inFrame(v, x, y, z, 7)) continue
        m.transform = ([a, b, c]) => [x + a, y + b, z + c]
        m.pixelsPerMetre = density * localScale(v, x, y, z)
        distantPaint(m, paint)
      }
      m.pixelsPerMetre = density
    }
    drawCattle(m, f, v, (livestock ??= cattleModels(Mesh)))
    f.rooms?.draw(m, f, v)
  }
  debris(m, f)
  if (v && f.hose.place === 'pump' && !f.hose.transfer && inFrame(v, pump.x, pump.y, 1, 2))
    drawHose(m, f)
  m.pilotStart = m.bodyStart = m.pilotEnd = 0
  m.aircraftStart = m.length
  const body = basis(f.yaw, f.pitch, f.roll)
  const place = ([a, b, c]: Point): Point => [f.x + a, f.y + b, f.z + 1.45 + c]
  const local = (p: Point) => place(body(...p))
  m.transform = local
  m.material = 5
  drawCabin(m, (cabin ??= fuselage()), f, v?.zoom ?? Infinity)
  m.box(-6.72, -0.07, 2.09, 0.18, 0.14, 0.082, f.engine.stage !== 'off' && Math.sin(f.time * 6) > 0.5 ? 0xfffbf0 : 0x951909)
  // A depth map freezes spinning blades into solid bars across the
  // cabin. Only the fixed mast and hub cast a shadow at flight RPM.
  m.shadowLength = m.length
  const hub = local([0, 0, 1.65])
  const disc = basis(f.yaw, f.discPitch, f.discRoll)
  const speed = Math.min(1, Math.max(0, (f.rpm - 0.1) / 0.78))
  const frame = Math.round(32 * speed * (2 - speed))
  const blur = frame / 32
  const blades = (bladeFrames[frame] ??= rotorBlade(blur))
  for (let i = 0; i < 4; i++) {
    const angle = f.phase + (i * Math.PI) / 2,
      c = Math.cos(angle),
      s = Math.sin(angle)
    m.transform = ([x, y, z]) => {
      const [a, b, d] = disc(x * c - y * s, x * s + y * c, z)
      return [hub[0] + a, hub[1] + b, hub[2] + d]
    }
    m.material = 5
    m.box(0.16, -0.105, -0.054, 0.57, 0.21, 0.108, 0x676b6c)
    if (f.crash) {
      m.box(0.72, -0.11, 0, 0.58 + i * 0.21, 0.22, 0.056, black)
      continue
    }
    m.cone(0.57, 0, 0.054, 0.078, 0.078, 0.036, 0xb6b7ae, 6)
    m.stamp(blades)
    const u = Math.cos(angle + f.phase * 2.1),
      v = Math.sin(angle + f.phase * 2.1)
    m.transform = ([x, y, z]) => local([-6.41 + x * u - y * v, 0.24 + z + y * 0.28, 0.62 + x * v + y * u])
    m.material = 6 + 0.56 * (1 - blur)
    // Give the blade an edge in the rear view. Butt the tip up against
    // the dark section so the two colours never compete for depth.
    m.box(0.075, -0.08, -0.014, 0.615, 0.16, 0.028, black)
    m.box(0.69, -0.08, -0.014, 0.17, 0.16, 0.028, cream)
  }
  m.solidLength = m.length
  if (f.crash || f.rpm < 0.08) m.shadowLength = m.length
  if (v) {
    contactShadows(m, f, v)
    atmosphere(m, f, v, wind)
  }
  return m.buffer.subarray(0, m.length)
}

// A few shared silhouettes serve the whole forest. Positions, heights and
// contact tests come from the same tree list.
export function treeMesh(kind: number, distant: boolean) {
  const m = new Mesh()
  bushTree(m, kind, distant)
  return m
}
