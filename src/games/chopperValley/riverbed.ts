import type { Point } from './flight.ts'
import { extent, creek, bank } from './relief.ts'
import { mouth } from './canyon.ts'

type Boulder = {
  x: number
  y: number
  r: number
  color: number
  crown: Point
  rim: Point[]
  base: Point[]
}
type Grass = { x: number; y: number; r: number; seed: number }

// Project onto the same triangles the boots are drawn against.
export function triangle(x: number, y: number, a: Point, b: Point, c: Point) {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    p = c[0] - a[0],
    q = c[1] - a[1]
  const det = u * q - v * p
  if (Math.abs(det) < 1e-9) return -Infinity
  const s = ((x - a[0]) * q - (y - a[1]) * p) / det
  const t = ((y - a[1]) * u - (x - a[0]) * v) / det
  return s >= -1e-6 && t >= -1e-6 && s + t <= 1.000001
    ? a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2])
    : -Infinity
}

function top(b: Boulder, x: number, y: number) {
  const { base, rim, crown } = b
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6
    const z = Math.max(
      triangle(x, y, crown, rim[i], rim[j]),
      triangle(x, y, base[i], base[j], rim[j]),
      triangle(x, y, base[i], rim[j], rim[i]),
    )
    if (z > -Infinity) return z
  }
  return -Infinity
}

const rockColors = [0xa89d84, 0xbeb49c, 0x99988d, 0x81837b]
const floor = (x: number, y: number) => Math.min(0, -1 + 0.5 * (Math.abs(y - creek(x)) - bank(x)))

// The stones, the grass and the meadow beyond them share the same
// planting sequence. Save the small grass tufts for the mesh bake.
export function riverbed(damX: number, bridgeX: number, random: (() => number) & { seed: () => number }) {
  const rocks: Boulder[] = []
  const tufts: Grass[] = []
  const bins: Boulder[][] = []
  for (let x = -extent; x < extent; x++)
    for (const side of [-1, 1]) {
      if (
        x <= damX + 12 ||
        Math.abs(x - 628) <= 3 ||
        Math.abs(x - bridgeX) <= 3.8 ||
        (side > 0 && x >= -1 && x <= 5)
      )
        continue
      const bar = Math.sin(x * 0.22 + side * 2.7) + Math.sin(x * 0.059 - side * 0.7)
      for (let n = 0; n < (bar > 1.1 ? 3 : bar > -0.38 ? 1 : 0); n++) {
        const r = 0.23 + random() ** 2 * 1.25
        const u = x + random(),
          v = creek(u) + side * (bank(u) + random() * 4 - 2.2)
        const color = rockColors[Math.floor(random() * 4)]
        const tilt = random() * 0.14 - 0.07,
          angle = random() * Math.PI * 2
        // A broad, slanted crown over a buried foot. The bottom rim
        // follows the bank so a rock never floats on its downhill side.
        const shoreZ = Math.max(-1.085, floor(u, v))
        const depth = Math.max(0.15, Math.min(0.43, r * 0.53 - 0.067)) * r
        const z = shoreZ + depth
        const b: Boulder = { x: u, y: v, r, color, crown: [u, v, z], rim: [], base: [] }
        for (let i = 0; i < 6; i++) {
          const a = angle + (i * Math.PI) / 3,
            dx = r * 1.133 * Math.cos(a),
            dy = r * 0.986 * Math.sin(a)
          const k = 0.37 + 0.165 * random()
          const outer = Math.max(-1.085, floor(u + dx, v + dy))
          b.base.push([u + dx, v + dy, outer - 0.027])
          b.rim.push([u + k * dx, v + k * dy, z - 0.19 * depth + tilt * 0.52 * dy + 0.34 * (outer - shoreZ)])
        }
        if (u >= mouth - 2) continue
        rocks.push(b)
        for (let j = Math.floor(u - 1.14 * r); j <= Math.floor(u + 1.14 * r); j++)
          (bins[extent + j + 2] ??= []).push(b)
      }
      if (random() < 0.76) {
        const u = x + random(),
          v = creek(u) + side * (bank(u) + random() * 1.7 + 2.1)
        const r = 0.24 + random() * 0.48
        if (u < mouth) tufts.push({ x: u, y: v, r, seed: random.seed() })
        // Preserve the original stream after the tuft's colour and nine blades.
        for (let i = 0; i < 10; i++) random()
      }
    }
  function height(x: number, y: number, z: number) {
    const row = bins[extent + Math.floor(x) + 2]
    if (row)
      for (const b of row)
        if (Math.abs(y - b.y) < b.r && Math.abs(x - b.x) < b.r * 1.14) z = Math.max(z, top(b, x, y))
    return z
  }
  return { rocks, tufts, height, seed: random.seed() }
}
