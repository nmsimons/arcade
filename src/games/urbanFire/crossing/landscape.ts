import { servicePad, repairTruck } from './garages.ts'
import { excavate } from './craters.ts'
import { hardstands } from './ground.ts'
import { townBuilding } from './architecture.ts'
import { entrance } from './frontage.ts'
import { neighborhood, parkedVehicle, roofDetails } from './streetscape.ts'
import { railway, rollingStock } from './railway.ts'
import { coast, level, spans } from './region.ts'
import type { Region, Structure } from './region'
import { createMesh, type Vertex } from './mesh.ts'
import { streets } from './streets.ts'

const palette = [0xa49477, 0x798580, 0x8d816a, 0x879078, 0xab997e]
const roofs: Record<string, number> = {
  barn: 0xb46346,
  hospital: 0xb8c4ad,
  base: 0x7d8962,
  warehouse: 0x799097,
  radar: 0x7a9089,
  mill: 0xbb8353,
  garage: 0xa49b72,
}
const containers = [0x9a5441, 0x487781, 0xbf8e4b, 0x536b68, 0x986352]

export function buildingPainter(mesh: ReturnType<typeof createMesh>) {
  const { vertex, quad, disk, solid, rect } = mesh
  // Vertical walls still cast 3D shadows. Wall trim projects to zero area.
  function tree(b: Structure) {
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2,
      r = b.width * 0.79
    const height = b.width * 2.5
    solid(x - 3, y - 3, 6, 6, 18, 0x634e38, -3)
    for (let tier = 0; tier < 3; tier++) {
      const base = height * (0.14 + tier * 0.22),
        radius = r * (1 - tier * 0.19)
      const tip: Vertex = [x - 2, y, base + height * 0.44]
      const rim = (a: number): Vertex => [x + radius * Math.cos(a), y + radius * Math.sin(a), base]
      for (let i = 0; i < 7; i++) {
        const a = ((i + tier * 0.48) * Math.PI * 2) / 7
        const shade = [0x365941, 0x446b4a, 0x547952][tier]
        for (const v of [rim(a), rim(a + (Math.PI * 2) / 7), tip]) vertex(v, shade)
      }
    }
  }
  function building(b: Structure, index: number) {
    const { x, y, width: w, height: h, kind } = b
    if (b.design) return townBuilding(mesh, b, b.design, index)
    if (kind === 'bayWall') {
      solid(x, y, w, h, 24, 0x677667, -2, 0x41534b)
      rect(x, y, w, 3, 0xa7b4a1, 24.2)
      rect(x, y + h - 5, w, 5, 0x57bb94, 24.2)
      for (let j = 8; j < h - 5; j += 9) rect(x + 1, y + j, w - 2, 1.5, 0x4e6255, 24.3)
      return
    }
    if (kind === 'crane') {
      rect(x + 20, y + 28, w, h, 0x404438, 2)
      rect(x, y, w, h, 0x313d39, 4)
      rect(x + 5, y + 4, w - 10, h - 10, 0x9d6d32, 7)
      const u = x + w / 2,
        v = y + h / 2
      solid(u - 30, v - 30, 60, 60, 34, 0x956234, 5)
      disk(u, v, 37, 14, 0x645037)
      disk(u, v, 32, 17, 0xe1a847)
      // Trussed jib over the berth. The central drum is solid cover.
      rect(u - 62, v - 16, 96, 45, 0x343930, 33)
      solid(u - 62, v - 16, 96, 40, 42, 0xd7943e, 32)
      rect(u - 52, v - 11, 24, 31, 0x4b5753, 43)
      for (let i = 0; i < 6; i++) rect(u - 50 + i * 4, v - 9, 2, 27, 0x93987f, 44)
      for (let i = 0; i < 8; i++) {
        const a = u + 18 + i * 29
        quad([a, v - 14, 53], [a + 5, v - 14, 53], [a + 29, v + 12, 53], [a + 24, v + 12, 53], 0xe2a450)
        quad([a, v + 12, 53], [a + 5, v + 12, 53], [a + 29, v - 14, 53], [a + 24, v - 14, 53], 0xaf702a)
      }
      for (const off of [-16, 10]) solid(u + 12, v + off, 242, 5, 56, 0xf0b650, 48)
      rect(u + 223, v - 18, 22, 35, 0x623f2d, 57)
      rect(u + 224, v - 19, 18, 31, 0xde9644, 61)
      solid(u - 8, v - 18, 31, 35, 60, 0xf4c05b, 42)
      rect(u + 14, v - 15, 6, 29, 0x2c4244, 63)
      return
    }
    if (kind === 'pine') {
      tree(b)
      return
    }
    const box = kind === 'container',
      low = kind === 'ruin'
    const civic = kind === 'hospital'
    const z = box
      ? 22
      : low
        ? 12
        : kind === 'office'
          ? 88 + (index % 3) * 13
          : civic
            ? 58
            : kind === 'apartments'
              ? 64 + (index % 4) * 8
              : kind === 'house'
                ? 29
                : 37 + (index % 4) * 4
    rect(x - 5, y - 5, w + 10, h + 10, 0x59604b, 0.12)
    rect(x - 2, y - 2, w + 4, h + 5, 0x273531, 1)
    const paint = box ? containers[index % 5] : (roofs[kind] ?? palette[index % 5])
    const wall = box
      ? paint
      : civic
        ? 0xe2ddc4
        : kind === 'base'
          ? 0xb1ac88
          : [0xbaaa88, 0xc5b390, 0x9aada5, 0xc6906d, 0xbeb69c][index % 5]
    solid(x, y, w, h, z, paint, -3, wall)
    if (low) {
      for (let i = 0; i < 6; i++) rect(x + ((i * 17) % w), y + ((i * 29) % h), 5 + (i % 4), 4, 0x6b6855, z + 1)
      return
    }
    rect(x, y, w, 2, 0xc6c7a9, z + 0.1)
    rect(x, y, 2, h, 0xb1b49c, z + 0.1)
    rect(x + w - 3, y, 3, h, 0x515c51, z + 0.1)
    rect(x, y + h - 3, w, 3, 0x586057, z + 0.1)
    if (box) {
      for (let i = 7; i < w - 4; i += 6) {
        rect(x + i, y + 4, 1, h - 8, 0x535d54, z + 0.2)
      }
      return
    }
    roofDetails(mesh, b, z, index)
    if (kind === 'hospital' && h >= w) {
      rect(x + w / 2 - 6, y + h / 2 - 21, 12, 42, 0xb74938, z + 1)
      rect(x + w / 2 - 21, y + h / 2 - 6, 42, 12, 0xb74938, z + 1)
    } else if (['warehouse', 'base', 'barn', 'house', 'mill'].includes(kind)) {
      for (const side of [x + 4, x + w - 4]) {
        for (const v of [
          [side, y + 4, z],
          [side, y + h / 2, z + 12],
          [side, y + h - 5, z],
        ] as Vertex[])
          vertex(v, wall)
      }
      quad(
        [x + 4, y + 4, z],
        [x + w - 4, y + 4, z],
        [x + w - 4, y + h / 2, z + 12],
        [x + 4, y + h / 2, z + 12],
        paint + 0x12120d,
      )
      quad(
        [x + 4, y + h / 2, z + 12],
        [x + w - 4, y + h / 2, z + 12],
        [x + w - 4, y + h - 5, z],
        [x + 4, y + h - 5, z],
        paint - 0x151512,
      )
      for (let i = 10; i < w - 6; i += 11) {
        quad(
          [x + i, y + 4, z + 0.6],
          [x + i + 1, y + 4, z + 0.6],
          [x + i + 1, y + h / 2, z + 12.6],
          [x + i, y + h / 2, z + 12.6],
          paint,
        )
        quad(
          [x + i, y + h / 2, z + 12.6],
          [x + i + 1, y + h / 2, z + 12.6],
          [x + i + 1, y + h - 5, z + 0.6],
          [x + i, y + h - 5, z + 0.6],
          paint - 0x21211c,
        )
      }
      rect(x + 2, y + h / 2 - 2, w - 4, 4, paint + 0x202020, z + 13)
      for (let i = 20; i < w - 26; i += 39) {
        rect(x + i + 2, y + h * 0.66 + 3, 21, 11, 0x34403c, z + 10)
        solid(x + i, y + h * 0.66, 21, 11, z + 11, 0xabb3a2, z)
        rect(x + i + 2, y + h * 0.66 + 2, 17, 6, kind === 'base' ? 0x525f4b : 0x718f97, z + 11.5)
      }
      for (const side of [x + 10, x + w - 22]) {
        rect(side + 4, y + 12, 13, 16, 0x4c5548, z + 11)
        solid(side, y + 8, 13, 16, z + 13, 0xb6b7a0, z)
        for (let i = 0; i < 4; i++) rect(side + 2, y + 10 + i * 3, 9, 1.5, 0x536054, z + 14)
      }
      if (kind === 'base') {
        for (let i = 0; i < 3; i++) rect(x + w / 2 - 12 + i * 9, y + 12, 5, h * 0.2, 0xd2d1aa, z + 12)
      }
    } else {
      rect(x + 9, y + 10, 22, 19, 0x4e5952, z + 0.2)
      solid(x + 8, y + 9, 19, 16, z + 6, 0xadb19b, z)
      rect(x + 11, y + 12, 13, 10, 0x525f55, z + 6.2)
      if (w > 60 && h > 48) {
        for (let a = x + 32; a < x + w - 16; a += 24) rect(a, y + 5, 1, h - 10, 0x666a5c, z + 0.1)
        disk(x + w - 17, y + h - 14, 9, z + 3, 0x465047)
        disk(x + w - 20, y + h - 19, 8, z + 6, 0xc1c1ad)
        disk(x + w - 20, y + h - 19, 5, z + 7, 0x6f786a)
      }
      if (kind === 'radar') {
        disk(x + w / 2, y + h / 2, 38, z + 6, 0x37454a)
        disk(x + w / 2, y + h / 2, 35, z + 13, 0xdbd9bb)
        disk(x + w / 2, y + h / 2, 31, z + 14, 0x879494)
        disk(x + w / 2, y + h / 2, 7, z + 28, 0xefbb6c)
      }
    }
  }
  return building
}

export function landscape(region: Region) {
  const mesh = createMesh()
  const { cell, vertex, quad, disk, solid, rect } = mesh
  const building = buildingPainter(mesh)
  // Material 1 is meadow, 2 is flowing water, 3 is rippled farmland.
  const { north, south } = level.river
  cell(-640, 0)
  // Carry the scene past the playable perimeter. The wider lens can see
  // beyond the east side of the ferry basin even from the landing.
  const margin = 2500
  rect(-margin, -margin, coast + margin, north + margin, 0x788853, -3, 1)
  rect(-margin, south, coast + margin, level.height - south + margin, 0x788853, -3, 1)
  for (const [x, y, w, h] of level.orchards) {
    rect(x - 10, y - 10, w + 20, h + 20, 0x5c6638, -2)
    rect(x, y, w, h, 0xbea260, -1.5, 3)
  }
  for (const [x, y, w, h, color] of hardstands) rect(x, y, w, h, color, -1)
  for (const y of [north - 16, south]) rect(0, y, coast, 16, 0x998e6a, -0.5)
  rect(-margin, north, coast + margin, south - north, 0x265e68, -16, 2)
  for (const y of [north, south]) {
    quad([0, y, -16], [coast, y, -16], [coast, y, 1], [0, y, 1], 0x858376)
  }
  quad([coast, 0, -16], [coast, level.height, -16], [coast, level.height, 1], [coast, 0, 1], 0x6d736c)
  for (const y of [north - 7, south - 1]) {
    rect(0, y, coast, 9, 0x596054, 1.05)
    for (let x = 0; x < coast; x += 63) rect(x, y, 59, 5, 0xaca485, 1.08)
  }
  rect(coast, -margin, level.width - coast + margin, level.height + 2 * margin, 0x286978, -16, 2)
  // Low perimeter walls follow the actual limits of jeep travel.
  for (const y of [-6, level.height]) solid(0, y, coast, 6, 12, 0x979984, -3)
  solid(-6, 0, 6, north, 12, 0x979984, -3)
  solid(-6, south, 6, level.height - south, 12, 0x979984, -3)
  // Old alignments survive underneath the collapsed frontage and roadblock.
  for (const [x, y, u, v, w] of level.scars) {
    mesh.oriented((x + u) / 2, (y + v) / 2, Math.atan2(v - y, u - x), () => {
      const run = Math.hypot(u - x, v - y)
      rect(-run / 2, -w / 2 - 6, run, w + 12, 0x958974, 0.02)
      rect(-run / 2, -w / 2, run, w, 0x525453, 0.1)
      for (let k = -run / 2 + 78; k < run / 2 - 70; k += 38) rect(k, -1, 14, 2, 0x967e59, 0.16)
    })
  }
  for (const [x, y, rx, ry] of level.ponds) {
    cell(x, y)
    for (let i = 0; i < 48; i++) {
      const p = (j: number, dr: number, z: number): Vertex => {
        const a = (j * Math.PI) / 24,
          r = dr * (0.93 + 0.1 * Math.cos(5 * a))
        return [x + (rx + r) * Math.cos(a), y + (ry + r) * Math.sin(a), z]
      }
      for (const point of [[x, y, 0.14] as Vertex, p(i, 0, 0.14), p(i + 1, 0, 0.14)]) vertex(point, 0x32747a, 2)
      quad(p(i, 0, 0.14), p(i + 1, 0, 0.14), p(i + 1, 6, 0.11), p(i, 6, 0.11), 0xb3a46c)
      quad(p(i, 6, 0.11), p(i + 1, 6, 0.11), p(i + 1, 15, 0), p(i, 15, 0), 0x6e7b40)
      if (i % 7 < 3) {
        const [a, b] = p(i, 7, 0.5)
        for (let k = 0; k < 4; k++) solid(a + Math.sin(k * 7 + i) * 5, b + k * 2, 2, 2, 4 + k, 0x6b813b)
      }
    }
  }
  streets(mesh, region.lines, region.dirtLines)
  railway(mesh, region.streetLines, region.branches)
  neighborhood(mesh, region)
  for (const [x, y, cols, rows] of level.containerYards) {
    cell(x, y)
    rect(x - 10, y - 11, 94 * cols - 2, 54 * rows - 3, 0x777969, -0.76)
    for (let row = 0; row < rows; row++) {
      rect(x - 5, y + row * 54 - 4, 94 * cols - 12, 1.5, 0xbeb18b, -0.63)
    }
  }
  // Supply apron, marked bays and a helipad at the motor pool.
  cell(4200, 1150)
  for (const apron of region.aprons)
    mesh.oriented(apron.x + apron.width / 2, apron.y + apron.height / 2, apron.angle ?? 0, () =>
      rect(-apron.width / 2, -apron.height / 2, apron.width, apron.height, 0x646859, 0.41),
    )
  for (const bay of region.garages)
    if (bay.truck === undefined) mesh.oriented(bay.x, bay.y, bay.angle, () => servicePad(mesh, 0, false))
  cell(4200, 1150)
  // Extend the two occupied rows with empty bays, retaining a clear
  // loading lane between them and an open entrance from the highway.
  for (const [x, y, count] of [
    [4335, 1085, 8],
    [4359, 1185, 7],
  ]) {
    rect(x, y, count * 24, 44, 0x585d51, 0.42)
    for (let i = 0; i <= count; i++) rect(x + i * 24, y, 1, 44, 0xbcb695, 0.55)
    for (let i = 0; i < count; i++) rect(x + i * 24 + 5, y + 3, 14, 3, 0x989482, 0.57)
  }
  const [hx, hy, r] = level.helipad
  disk(hx, hy, r, 0.01, 0x505949)
  disk(hx, hy, r - 7, 0.03, 0xc4ba8f)
  disk(hx, hy, r - 11, 0.04, 0x525b4d)
  for (const x of [hx - 19, hx + 11]) rect(x, hy - 26, 8, 52, 0xc4ba8f, 0.05)
  rect(hx - 16, hy - 4, 32, 8, 0xc4ba8f, 0.05)
  // Lattice radio mast on the barracks roof and airfield windsock.
  const mx = 4021,
    my = 1020
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = 54 + i * 18,
        span = 13 - i * 2
      const beam = (from: number, to: number) => {
        quad(
          [mx + from, my, z],
          [mx + from + 2, my, z],
          [mx + to + 2, my, z + 18],
          [mx + to, my, z + 18],
          i % 2 ? 0xd4cdb7 : 0xb55c40,
        )
      }
      beam(sign * span, sign * (span - 2))
      beam(sign * span, -sign * (span - 2))
    }
  }
  solid(mx - 1, my - 1, 3, 3, 144, 0xe3d9c4, 53)
  solid(mx - 3, my - 2, 6, 5, 146, 0xff7542, 142)
  solid(3842, 890, 3, 3, 47, 0xdad9c6, -1)
  for (let i = 0; i < 5; i++) {
    const x = 3844 + i * 6,
      z = 47 - i * 1.4
    quad(
      [x, 890, z],
      [x + 6, 890, z - 1.4],
      [x + 6, 890, z - 10 + i],
      [x, 890, z - 10 + i],
      i % 2 ? 0xeee4c9 : 0xd75b35,
    )
  }
  // A recessed lock chamber and pairs of mitre gates alongside the jeep deck.
  const lock = level.river.locks
  cell(lock, north)
  for (const side of [-1, 1]) {
    const x = lock + side * 111
    solid(x - 12, north, 24, south - north, 2, 0x827e70, -16)
    rect(x - 12, north, 20, south - north, 0x938b71, 5)
    for (let y = north + 10; y < south; y += 42) rect(x - 10, y, 16, 10, 0x535d52, 6)
    for (const y of [north + 42, south - 62]) {
      quad([lock, y, 3], [x, y + 25, 3], [x, y + 40, 3], [lock, y + 15, 3], 0x3e4f43)
      quad([lock, y, 4], [x, y + 25, 4], [x, y + 29, 4], [lock, y + 4, 4], 0xbe9b58)
    }
  }
  for (const [x, w] of spans) {
    cell(x, north)
    solid(x - w / 2, north, w, south - north, 4, 0x6b7471, -4)
    rect(x - w / 2, north - 5, w, south - north + 10, 0x495457, 4.2)
    for (let y = north + 5; y < south; y += 66) rect(x - w / 2, y, w, 2, 0x303c3e, 4.4)
    for (const side of [-1, 1]) {
      const u = x + (side * w) / 2
      solid(u - 5, north, 10, south - north, 6, 0xaaa78e, -6)
      for (const t of [north + 68, south - 90]) solid(u - 8, t, 16, 22, 6, 0x888779, -16)
      if (w > 75) {
        const steel = x === level.river.central ? 0x9f5336 : 0x547784
        solid(u - 3, north, 6, south - north, 33, steel, 29)
        for (let i = 0; i <= 8; i++) {
          const y = north + i * 50
          solid(u - 3, y - 3, 6, 6, 33, steel, 4)
          if (i < 8)
            for (const edge of [u - 2, u + 2]) {
              quad([edge, y, 5], [edge, y + 6, 5], [edge, y + 50, 30], [edge, y + 44, 30], steel)
              quad([edge, y, 30], [edge, y + 6, 30], [edge, y + 50, 5], [edge, y + 44, 5], steel)
            }
        }
      }
      for (let y = north; y < south; y += 42) solid(u - 6, y, 12, 16, 11, 0xd2ae62)
    }
    for (let y = north; y < south - 10; y += 26) rect(x - 1, y, 2, 12, 0xe1c183, 4.6)
  }
  for (const d of region.doors) mesh.oriented(d.x, d.y, d.angle, () => entrance(mesh, d.kind, d.run, d.span, d.design))
  region.blocks.forEach((b, i) => {
    if (b.angle)
      mesh.oriented(b.x + b.width / 2, b.y + b.height / 2, b.angle, () =>
        building({ ...b, x: -b.width / 2, y: -b.height / 2 }, i),
      )
    else {
      cell(b.x, b.y)
      building(b, i)
    }
  })
  // Bollards and paint along the port seawall.
  cell(coast, 3600, 'quay')
  rect(coast - 13, 3540, 18, 2480, 0x54594e, 1.1)
  for (let y = 3540; y < 6020; y += 58) {
    rect(coast - 12, y, 14, 54, 0xb8b395, 1.3)
    disk(coast - 5, y + 11, 5, 1.5, 0x253436)
  }
  // A moored roll-on ferry and landing ramp beyond the quay.
  cell(coast, 5600)
  solid(8580, 5564, 570, 76, 3, 0x9d9b86, -3)
  for (const y of [5565, 5632]) {
    rect(8580, y, 570, 7, 0x3c423c, 3.1)
    for (let x = 8580; x < 9150; x += 19)
      quad([x, y, 3.2], [x + 9, y, 3.2], [x + 15, y + 7, 3.2], [x + 6, y + 7, 3.2], 0xe7b953)
  }
  for (let x = 8580; x < 9120; x += 57) {
    for (const y of [5575, 5626]) rect(x, y, 36, 2, 0xd4d2b1, 3.3)
  }
  // Keep the ship separate from the fixed ramp for departure.
  cell(9210, 5600, 'ferry')
  solid(9120, 5360, 180, 480, 5, 0x324952, -16)
  for (const y of [5360, 5840]) {
    const side = y === 5360 ? -1 : 1
    for (const [dx, depth, z, color] of [
      [0, 38, 6, 0x283f46],
      [8, 31, 7, 0xc5c3a9],
      [14, 23, 8, 0x5e7374],
    ]) {
      quad(
        [9120 + dx, y, z],
        [9300 - dx, y, z],
        [9270 - dx / 2, y + side * depth, z],
        [9150 + dx / 2, y + side * depth, z],
        color,
      )
    }
  }
  rect(9120, 5360, 180, 480, 0x283f46, 6)
  rect(9127, 5366, 166, 466, 0xc5c3a9, 7)
  rect(9134, 5374, 152, 450, 0x5e7374, 8)
  solid(9142, 5390, 136, 70, 38, 0xe6dcba)
  for (let i = 0; i < 6; i++) rect(9150 + i * 21, 5404, 16, 13, 0x36545b, 39)
  for (const side of [9150, 9254]) {
    solid(side, 5480, 20, 45, 47, 0xb45d3e)
    rect(side + 2, 5483, 16, 39, 0x253436, 48)
    for (let i = 0; i < 3; i++) disk(side + 10, 5492 + i * 11, 5, 49, 0x515754)
    for (let y = 5680; y < 5800; y += 32) rect(side, y, 19, 24, 0xb1b8a2, 10)
    for (let y = 5410; y < 5810; y += 55) disk(side === 9150 ? 9131 : 9290, y, 4, 10, 0xe49e4c)
  }
  for (let x = 9140; x < 9278; x += 21) {
    rect(x, 5569, 14, 2, 0xd4d4bd, 9)
    rect(x, 5630, 14, 2, 0xd4d4bd, 9)
  }
  rect(9209, 5440, 3, 38, 0x59605b, 42)
  disk(9210, 5430, 11, 48, 0xb5b7a6)
  disk(9210, 5430, 6, 50, 0x636c66)
  for (const x of [9180, 9220]) rect(x, 5680, 20, 107, 0x405755, 10)
  for (let y = 5692; y < 5784; y += 24) rect(9181, y, 58, 5, 0x8c988d, 11)
  return excavate(mesh.finish(), region.terrain.shells)
}

// Each movable model has one resident batch in its original, north-facing
// orientation. Both rendering passes move that batch with the physics body.
export function vehicleMeshes(region: Pick<Region, 'vehicles'>) {
  return region.vehicles.map((b, index) => {
    const mesh = createMesh()
    mesh.cell(0, 0)
    const local = { ...b, x: -b.width / 2, y: -b.height / 2 }
    if (b.kind === 'mobile') repairTruck(mesh)
    else if (['car', 'wreck', 'ambulance'].includes(b.kind)) parkedVehicle(mesh, local, index)
    else rollingStock(mesh, local)
    return mesh.finish()[0]
  })
}
