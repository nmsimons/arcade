import { apple } from './apples.ts'
import type { Point } from './flight.ts'
import type { Cell } from './geometry.ts'
import type { AppleTree } from './valley.ts'

// A short trunk forks into a high leader and two lower, spreading arms.
// Keep the fork visible from eye level and the three crowns distinct from above.
export function orchardTree(cell: Cell, tree: AppleTree, random: () => number) {
  const { x, y, h, apple: variety } = tree
  const m = cell(x, y), fruit = cell(x, y, 1)
  const start = m.data.length, pick = fruit.data.length
  m.material = 4
  fruit.material = 0
  const angle = random() * 2 * Math.PI
  const size = h / 3.2
  const fork: Point = [x + 0.15 * Math.cos(angle), y + 0.15 * Math.sin(angle), 0.72 * size]
  const point = (p: Point, a: number, r: number, z: number): Point =>
    [p[0] + r * Math.cos(a) * size, p[1] + r * Math.sin(a) * size, z * size]
  function wood(from: Point, to: Point, r: number, tip: number, n: number) {
    const edge = (p: Point, i: number, radius: number): Point => {
      const a = angle + i * 2 * Math.PI / n
      return [p[0] + radius * Math.cos(a), p[1] + radius * Math.sin(a), p[2]]
    }
    for (let i = 0; i < n; i++)
      m.quad(edge(from, i, r), edge(from, i + 1, r), edge(to, i + 1, tip), edge(to, i, tip), 0x855436)
  }
  wood([x, y, -0.025], [fork[0], fork[1], fork[2] + 0.065], 0.19, 0.127, 5)
  const leaf = (variety === 'green' ? 0x488349 : variety === 'gold' ? 0x5c903c : 0x71963b)
    + (random() > 0.5 ? 0x0d0b02 : 0)
  for (let b = 0; b < 3; b++) {
    const a = angle + b * 2.09 + 0.56 * random()
    const z = (b === 0 ? 2.12 : b === 1 ? 1.85 : 1.58) + 0.35 * (random() - 0.5)
    const peak = b ? z + 0.82 + 0.22 * random() : 3.2
    const radius = (b ? 0.92 : 1.11) + 0.17 * random()
    const center = point([x, y, 0], a, b ? 0.82 : 0.52, z)
    wood(fork, center, 0.142, 0.076, 3)
    const paint = leaf - b * 0x110d00
    const tip = point(center, a, -0.21, peak)
    const heel = point(center, a, -0.28, z - 0.61)
    const n = b ? 5 : 6
    const ring = (i: number, top: boolean) => {
      const dir = a + (i - 1.5) * 2 * Math.PI / n - (top ? 0.43 : 0)
      const r = radius * (top ? 0.76 : 1) * (0.9 + 0.2 * random())
      return point(center, dir, r, z + (top ? (peak - z) * 0.68 : 0) + (random() - 0.5) * 0.34)
    }
    const low: Point[] = [], high: Point[] = []
    for (let i = 0; i < n; i++) {
      low.push(ring(i, false))
      high.push(ring(i, true))
    }
    const skip = Math.floor(random() * 3)
    const picked = b === 2 && random() < 0.68
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      m.quad(low[i], low[j], high[j], high[i], paint)
      for (const p of [tip, high[i], high[j]]) m.vertex(p, paint + 0x272009)
      for (const p of [heel, low[j], low[i]]) m.vertex(p, paint - 0x121606)
      if (i >= 3 || (picked ? i !== skip : i === skip)) continue
      // Hang singles and pairs on the exposed faces. Interpolate on
      // the actual triangle so the top always tucks into the foliage.
      const dir = a + (i - 1) * 2 * Math.PI / n
      const t = random() < (b ? 0.47 : 0.22) ? -0.15 * random() : 0.13 + 0.65 * random()
      const pair = random() < 0.34
      function hang(u: number, v: number) {
        const corner = v < 0 ? heel : high[j]
        const at = (k: number) => low[i][k] * (1 - u - Math.abs(v)) + low[j][k] * u + corner[k] * Math.abs(v)
        const r = 0.097 + random() * 0.022
        const offset = v < 0 ? 0.32 : 0.51
        const u0 = at(0) + r * offset * Math.cos(dir), v0 = at(1) + r * offset * Math.sin(dir)
        const height = at(2) - r * (v < 0 ? 0.62 : 0.08)
        apple(fruit, variety, u0, v0, height, r, random() < 0.35)
        if (v < 0) return
        const stem: Point = [u0, v0, height + 0.67 * r]
        const edge = point(stem, dir + 0.97, 0.189, height / size + 0.15)
        for (const p of [stem, point(stem, dir + 0.26, 0.1, height / size + 0.13), edge,
          stem, edge, point(stem, dir + 1.65, 0.112, height / size + 0.12)]) fruit.vertex(p, paint + 0x2b2103)
      }
      const u = (1 - Math.abs(t)) * (pair ? 0.22 : 0.21 + 0.58 * random())
      hang(u, t)
      if (pair) hang(u + 0.29, t * 0.71)
    }
  }
  if (random() < 0.18) {
    const [u, v] = point([x, y, 0], angle - 1.54, 0.62 + 0.69 * random(), 0)
    apple(fruit, variety, u, v, 0.046, 0.095, false)
  }
  // The mower leaves a little fan of grass close to the trunk.
  for (let i = -1; i <= 1; i++) {
    const root = point([x, y, 0], angle, 0.31, -0.018)
    const tuft = point(root, angle + i, 0.19, i ? 0.17 : 0.28)
    for (const p of [point(root, angle + 1.57, 0.078, -0.017), point(root, angle - 1.57, 0.078, -0.017), tuft])
      fruit.vertex(p, i ? 0x7e973e : 0xa7b344)
  }
  // The near fruit skips the shadow pass. Share the foreground key so a
  // tree obscuring the pilot never leaves apples suspended in mid-air.
  m.part(start, tree)
  fruit.part(pick, tree)
}
