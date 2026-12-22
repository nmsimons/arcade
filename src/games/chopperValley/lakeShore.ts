import type { Cell } from './geometry.ts'
import { dinghy, painter } from './boats.ts'
import { dam, lakeDocks, lakePad, lakePads, moorings } from './lake.ts'
import { stone, tussock } from './scenery.ts'
import { alongPath, randomStream, terrainHeight } from './valley.ts'

export function lakeShore(cell: Cell) {
  for (const d of lakeDocks) {
    const { left, right, shore, end, height } = d
    const y = Math.min(shore, end), length = Math.abs(shore - end)
    const m = cell(left, (shore + end) / 2)
    m.material = 8
    const count = Math.round(length / 0.34)
    const interval = length / count
    // Continuous slab below the planks closes the seams at flight scale.
    const start = m.data.length
    m.box(left, y, height - 0.23, right - left, length, 0.18, 0x846143)
    for (let i = 0; i < count; i++) {
      const color = [0xbd8c5d, 0xc4996a, 0xb98959, 0xb7865e, 0xc49363][i % 5]
      m.box(left, y + interval * i, height - 0.057, right - left, interval - 0.008, 0.057, color)
    }
    m.part(start, d)
    for (const x of d.sides) {
      const beam = m.data.length
      m.box(x - 0.082, y, height - 0.44, 0.164, length, 0.22, 0x745139)
      m.part(beam, d)
      for (const post of d.rows) {
        const pile = m.data.length
        m.cone(x, post, dam.pool - 0.3, d.radius, d.radius, d.cap - dam.pool + 0.28, 0x704a33, 7)
        m.cone(x, post, d.cap - 0.12, d.radius + 0.009, d.radius + 0.009, 0.12, 0xf3d799, 7)
        m.part(pile)
      }
    }
  }
  for (const { id, x, y, dock } of moorings) {
    const m = cell(x, y)
    const start = m.data.length
    m.material = 8
    const sign = Math.sign(dock.end - dock.shore)
    const place = m.transform
    m.transform = ([a, b, h]) => [x - sign * b, y + sign * a, dam.pool + h]
    const boat = m.transform
    dinghy(m, id)
    m.transform = place
    for (const side of [-1, 1]) {
      const a = y + side * 1.5
      const b = dock.rows.reduce((u, v) => Math.abs(a - u) < Math.abs(a - v) ? u : v)
      painter(m, boat, sign, side === sign, [dock.sides[1], b, dock.cap - .17])
    }
    m.part(start)
  }
  // Exposed shingle occurs in pockets. Leave clear beaches and keep
  // larger shapes in the solid pass when individual grass fans vanish.
  const rand = randomStream(473)
  const stones = [0x8a8275, 0x999285, 0xb2a896]
  // Broken riprap along the exposed corners of the landing point.
  // Leave the water directly in front clear to wade in or swim ashore.
  for (const [u, v, dx, dy, n] of [[-10.6, 2, 0.27, 0.86, 9], [-7.5, 10, 0.92, 0.1, 5],
    [9.7, 9.6, 0.64, -0.73, 6], [15.8, 0.2, 0.6, -0.52, 5]]) {
    for (let i = 0; i < n; i++) {
      const x = lakePad.x + u + i * dx + rand() - 0.5
      const y = lakePad.y + v + i * dy + rand() - 0.5
      const r = 0.36 + rand() * 0.88
      const z = Math.max(terrainHeight(x, y), dam.pool)
      stone(cell(x, y), x, y, z - r * 0.58, r, 0.74 * r, stones[i % 3], rand)
    }
  }
  for (let i = 0; i < 10900; i++) {
    const x = -1420 + rand() * 628, y = -296 + rand() * 584
    const z = terrainHeight(x, y)
    if (alongPath(x,y) || z < dam.pool - 0.48 || z > dam.pool + 2.2) continue
    if (lakePads.some(p => Math.hypot(x - p.x, y - p.y) < 9)) continue
    if (lakeDocks.some((d) => x > d.left - 3 && x < d.right + 4 && Math.abs(y - d.shore) < 25)) continue
    const r = 0.24 + rand() ** 2 * 0.96
    const patch = Math.cos(0.079 * x + 0.117 * y) + 0.64 * Math.sin(0.26 * x - 0.074 * y)
    if (patch > 0.38) {
      const m = cell(x, y, r > 0.72 ? 0 : 1)
      stone(m, x, y, z - r * 0.58, r, 0.82 * r, stones[i % 3], rand)
    } else if (patch < -0.6 && z > dam.pool) {
      const m = cell(x, y, 1)
      const place = m.transform
      m.transform = ([a, b, h]) => [x + a, y + b, z - 0.028 + h]
      tussock(m, 0, 0, r * 0.56, rand)
      if (patch < -1.06) for (let j = 0; j < 4; j++) {
        const a = (rand() - 0.5) * 2.2, b = (rand() - 0.5) * 2.2
        const base = terrainHeight(x + a, y + b)
        m.transform = ([u, v, h]) => [x + u, y + v, base - 0.03 + h]
        tussock(m, a, b, 0.19 + 0.43 * rand(), rand)
      }
      m.transform = place
    }
  }
}
