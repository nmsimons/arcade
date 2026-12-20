import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'

// Pruned trees share a picking height and row spacing. Break the outline
// with an off-centre leader and a lower, outward-reaching fruiting branch.
export function orchardTree(m: Mesh, x: number, y: number, light: boolean) {
  const angle = x * 5.8 + y * 3.7
  const dx = Math.cos(angle),
    dy = Math.sin(angle)
  m.material = 4
  const sway = Math.sin(x * 1.73 - y * 0.77)
  m.tube([x, y, -0.02], [x + 0.15 * dx, y + 0.15 * dy, 1.42], 0.144, 0x735033, 4)
  function crown(offset: number, z: number, size: number, rise: number, n: number, paint: number) {
    const u = x + dx * offset,
      v = y + dy * offset
    const ring = (radius: number, height: number): Point[] =>
      Array.from({ length: n }, (_, i) => {
        const a = angle + (i * Math.PI * 2) / n
        const r = radius * size * (0.97 + 0.075 * Math.cos(3 * a + height))
        return [u + r * Math.cos(a), v + r * Math.sin(a), height + 0.18 * Math.sin(2 * a + offset)]
      })
    const low = ring(1, z),
      top = ring(0.68, z + 0.72 * rise)
    const tip: Point = [u + dx * 0.15, v + dy * 0.15, z + rise]
    const heel: Point = [x + dx * 0.08, y + dy * 0.08, z - 0.58]
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      m.quad(low[i], low[j], top[j], top[i], paint)
      for (const p of [top[i], top[j], tip]) m.vertex(p, paint + 0x1c1c07)
      for (const p of [low[i], low[j], heel]) m.vertex(p, paint - 0x111008)
    }
  }
  crown(0.36, 1.69 + sway * 0.12, 1.17 + sway * 0.09, 1.5 - sway * 0.12, 6, light ? 0x819738 : 0x67833b)
  crown(-0.74, 1.52 - sway * 0.14, 0.88 - sway * 0.12, 1.08, 5, light ? 0x718d38 : 0x5e7d3c)
}

// One continuous roll with two inset ties. The end faces show the cut
// straw instead of exposing the caps of multiple overlapping cylinders.
export function hayRoll(m: Mesh, x: number, y: number) {
  m.material = 0
  const point = (i: number, at: number, r: number): Point => {
    const a = ((i + 0.5) * Math.PI) / 4
    return [x + r * Math.sin(a), y + at, 0.765 + 1.03 * r * Math.cos(a)]
  }
  for (let i = 0; i < 8; i++) {
    const strip = (a: number, b: number, r: number, s: number, paint: number) =>
      m.quad(point(i, a, r), point(i + 1, a, r), point(i + 1, b, s), point(i, b, s), paint)
    strip(-0.31, 0.31, 0.8, 0.8, 0xd29b46)
    for (const sign of [-1, 1]) {
      strip(sign * 0.31, sign * 0.38, 0.8, 0.79, 0x926632)
      strip(sign * 0.38, sign * 0.62, 0.79, 0.8, 0xd29b46)
      strip(sign * 0.62, sign * 0.7, 0.8, 0.68, 0xe8b764)
      strip(sign * 0.7, sign * 0.7, 0.68, 0.32, 0xe5b665)
      for (const v of [
        point(i, sign * 0.7, 0.32),
        point(i + 1, sign * 0.7, 0.32),
        [x, y + sign * 0.7, 0.765] as Point,
      ])
        m.vertex(v, 0xd2a157)
    }
  }
}
