import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'

export const varieties = ['red', 'gold', 'green'] as const
type Variety = (typeof varieties)[number]
const colors = {
  red: [0xe42f1d, 0xff5832],
  gold: [0xffac13, 0xffd039],
  green: [0xb6d829, 0xd7ed55],
}

// Broad shoulders, a shallow top and a narrow foot. Bake this once for
// the whole harvest, from the trees to the grocer's counter.
const shoulders: Point[] = [], underside: Point[] = []
const ring = (a: number, r: number, z: number): Point => [r * Math.cos(a), r * Math.sin(a), z]
for (let i = 0; i < 5; i++) {
  const a = 2 * i * Math.PI / 5
  const left = ring(a, 0.87, -0.39), right = ring(a + 2 * Math.PI / 5, 0.87, -0.39)
  const u = ring(a - Math.PI / 5, 1, 0.43), v = ring(a + Math.PI / 5, 1, 0.43)
  underside.push([0, 0, -0.89], right, left)
  shoulders.push(left, right, v, u, left, v, u, v, [0, 0, 0.82])
}

const whole = [...shoulders, ...underside]

export function apple(m: Mesh, variety: Variety, x: number, y: number, z: number, r: number, blush: boolean, packed = false) {
  const paint = colors[variety][blush ? 1 : 0]
  for (const [a, b, c] of packed ? shoulders : whole) m.vertex([x + r * a, y + r * b, z + r * c], paint)
}

// Only the exposed layer needs modelling. Each bin holds a single sort,
// while the shop and kitchen tables have all three side by side.
export function appleLayer(m: Mesh, x: number, y: number, base: number, w: number, d: number, variety?: Variety) {
  const columns = Math.round((w - 0.12) / 0.21), rows = Math.round((d - 0.12) / 0.21)
  const dx = (w - 0.12) / columns, dy = (d - 0.12) / rows
  for (let i = 0; i < columns; i++) {
    const sort = variety ?? varieties[Math.floor(i * varieties.length / columns)]
    for (let j = 0; j < rows; j++) {
      const u = x + (i - (columns - 1) / 2) * dx, v = y + (j - (rows - 1) / 2) * dy
      const r = Math.min(dx, dy) * (0.49 + 0.025 * Math.sin(i + j * 4.8))
      apple(m, sort, u, v, base + r * 0.38, r, (i + j * 2) % 3 === 0, true)
    }
  }
}

export function appleBin(m: Mesh, x: number, y: number, w: number, d: number, h: number, variety: Variety) {
  const left = x - w / 2, back = y - d / 2
  const picking = w > 1
  const base = h - (picking ? 0.21 : 0.124)
  const oak = 0xbb8450
  m.box(left + 0.026, back + 0.026, 0.073, w - 0.052, d - 0.052, base - 0.073, 0x955937)
  for (const end of [-1, 1]) {
    const u = x + end * (w / 2 - 0.03), v = y + end * (d / 2 - 0.03)
    m.box(u - 0.04 - end * 0.047, back, 0, 0.08, d, 0.086, 0x74503a)
    m.box(left, v - 0.03, base - 0.048, w, 0.06, 0.11, oak)
    m.box(u - 0.03, back + 0.06, base - 0.048, 0.06, d - 0.12, 0.11, oak)
    for (const z of [0.104, base * 0.54]) m.box(left, v - 0.03, z, w, 0.06, 0.096, oak)
  }
  appleLayer(m, x, y, base, w, d, variety)
  // Freshly picked field bins are heaped. At the shed the fruit has
  // been sorted into a single level for display.
  if (picking) {
    const side = Math.sin(x * 17) < 0 ? 1 : -1
    for (const [u, v] of [[-0.32, 0], [-0.11, 0], [-0.11, 0.21], [0.11, 0], [0.11, -0.21]])
      apple(m, variety, x + side * u, y + v, h - 0.084, 0.099, v !== 0)
  }
}
