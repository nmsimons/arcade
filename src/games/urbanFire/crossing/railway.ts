type StructureTrack = { x: number; y: number; width: number; angle: number }
import { level } from './region.ts'
import type { Structure } from './region'
import type { Mesh, Vertex } from './mesh'

export function railway(
  { cell, rect, solid, quad, oriented }: Mesh,
  roads = level.roads,
  branches: StructureTrack[] = [],
) {
  // West spur feeds the sheds, east spur runs under the port cranes.
  for (const b of branches) {
    oriented(b.x + b.width / 2, b.y + 18, b.angle, () => {
      const l = b.width / 2
      rect(-l - 6, -16, 2 * l + 12, 32, 0x635e4f, 0.01)
      for (let x = -l; x < l; x += 12) rect(x, -14, 4, 28, 0x393431, 0.18)
      for (const y of [-8, 8]) {
        rect(-l - 4, y - 3, 2 * l + 8, 6, 0x292e2b, 0.94)
        rect(-l - 4, y - 1, 2 * l + 8, 2, 0xd4cead, 1.16)
      }
    })
  }
  const { head, sidings } = level.railway
  const tracks = [...new Set(sidings.map((s) => s.x))]
  for (const x of tracks) {
    cell(x, head, 'tracks')
    // Terminate at the river, continue out of the region to the south.
    const end = level.height + 1100
    rect(x - 18, head, 36, end - head, 0x615d50, 0)
    for (let y = head; y < end; y += 12) rect(x - 14, y, 28, 4, 0x393431, 0.15)
    for (const side of [-1, 1]) {
      const u = x + side * 8
      // A recessed channel and polished running surface continue across
      // the road. The asphalt covers only the ballast and sleepers.
      rect(u - 3, head, 6, end - head, 0x292e2b, 0.92)
      rect(u - 1.5, head, 3, end - head, 0x837364, 1.05)
      rect(u - 1.5, head, 1.6, end - head, 0xd4cead, 1.15)
      solid(u - 2, head, 4, 23, 8, 0x965439, 1)
    }
    solid(x - 14, head + 17, 28, 5, 12, 0xc24e37, 6)
    for (let i = -11; i <= 10; i += 8) rect(x + i, head + 17, 4, 5, 0xf0cc87, 13)
  }
  // Crossing boards, signal cabinets and striped warning chevrons.
  for (const [a, b, c, d, width] of roads) {
    if (b < head || b !== d || !tracks.some((x) => x >= Math.min(a, c) && x <= Math.max(a, c))) continue
    const left = Math.min(...tracks) - 64,
      right = Math.max(...tracks) + 64
    cell(left, b, 'crossing')
    rect(left, b - 2, right - left, 4, 0x374447, 0.8)
    for (const x of tracks) {
      cell(x, b, 'crossing')
      for (const u of [-16, -5, 10]) rect(x + u, b - width / 2 - 5, u === -5 ? 10 : 6, width + 10, 0x635f54, 0.86)
    }
    for (const sign of [-1, 1]) {
      const x = sign < 0 ? Math.min(...tracks) - 30 : Math.max(...tracks) + 30
      const y = b + sign * (width / 2 + 9)
      rect(x - 2, b - width / 2 + 6, 3, width - 12, 0xd9ceb0, 1)
      solid(x - 5, y - 4, 10, 8, 10, 0x313f3b)
      rect(x - 4, y - 3, 3, 6, 0xf29142, 11)
      for (const v of [-1, 1]) {
        const p = (u: number, t: number): Vertex => [x + sign * 23 + u, b + t, 1]
        quad(p(-9, -10 * v), p(-6, -10 * v), p(9, 10 * v), p(6, 10 * v), 0xe8dcb7)
      }
    }
  }
}

export function rollingStock({ rect, solid, disk, quad }: Mesh, b: Structure) {
  const { kind, x, y } = b
  const u = x + 15
  const body = (dx: number, dy: number, w: number, h: number, z: number, col: number, base = 5) =>
    solid(x + dx, y + dy, w, h, z, col, base)
  for (const dy of [6, 83]) {
    body(2, dy, 26, 20, 5, 0x222621, 1)
    for (const i of [2, 14]) rect(x, y + dy + i, 30, 4, 0x171e20, 4)
  }
  body(1, 2, 28, 105, 9, 0x394140)
  body(12, -4, 6, 8, 7, 0x272d2c)
  body(12, 105, 6, 8, 7, 0x272d2c)
  if (kind === 'diesel') {
    // Yellow short hood, split windshield, cab, long engine compartment.
    body(0, 4, 30, 101, 11, 0xc9923d, 9)
    body(4, 7, 22, 94, 21, 0x944333, 11)
    body(1, 15, 28, 23, 26, 0x243b41, 11)
    body(0, 20, 30, 16, 29, 0xf4c454, 26)
    rect(x + 3, y + 22, 24, 2, 0xffdf87, 30)
    for (const side of [-1, 1]) {
      rect(u + side * 12 - 1, y + 44, 2, 55, 0x414742, 13)
      rect(u + side * 6 - 4, y + 16, 8, 3, 0x78aab2, 26.5)
      rect(u + side * 10 - 2, y + 4, 4, 3, 0xffed9c, 22)
      rect(u + side * 11 - 2, y + 101, 4, 3, 0xe85e36, 14)
    }
    for (const dy of [51, 70, 89]) {
      disk(u, y + dy, 8, 22, 0x332e2a)
      disk(u, y + dy, 6, 23, 0x696655)
      for (let i = -4; i < 6; i += 3) rect(u - 4, y + dy + i, 8, 1, 0x283131, 24)
    }
    for (let i = 2; i < 29; i += 6) rect(x + i, y, 3, 5, 0xefb952, 13)
  } else if (kind === 'tanker') {
    for (let i = 0; i < 8; i++) {
      const p = (k: number, v: number): Vertex => [
        u + 14 * Math.cos((k * Math.PI) / 8),
        y + v,
        12 + 14 * Math.sin((k * Math.PI) / 8),
      ]
      quad(p(i, 8), p(i, 101), p(i + 1, 101), p(i + 1, 8), 0xbcb6a1)
    }
    for (const dy of [18, 88]) body(1, dy, 28, 3, 26.5, 0x51524d, 12)
    body(8, 44, 14, 20, 27, 0x65655b, 25)
    disk(u, y + 54, 5, 29, 0xdba544)
    for (let i = 0; i < 6; i++) rect(u - 11 + i * 4, y + 48, 1, 12, 0x444945, 28)
  } else if (kind === 'hopper') {
    body(0, 3, 30, 103, 21, 0x8d5640, 9)
    rect(x + 2, y + 5, 26, 99, 0x2f3230, 22)
    for (let i = 0; i < 35; i++)
      disk(
        x + 6 + ((i * 13) % 19),
        y + 11 + ((i * 23) % 86),
        3 + (i % 4),
        23 + (i % 3) * 0.2,
        [0x414341, 0x524f46, 0x353735][i % 3],
      )
    for (let i = 0; i < 3; i++) rect(x + 1, y + 27 + i * 26, 28, 2, 24, 0xa36b4f)
  } else {
    body(0, 3, 30, 103, 26, 0x516c70, 9)
    for (let i = 8; i < 104; i += 7) rect(x + 1, y + i, 28, 2, 27, 0x385559)
    rect(x + 3, y + 8, 6, 12, 0xe7dfbe, 28)
    rect(x + 4, y + 9, 4, 4, 0x994936, 29)
  }
}
