import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'

// Close the two ends and join successive cross sections. Bands share vertices
// geometrically so changes of coat, fabric or paint need no overlapping skins.
export function shell(
  m: Mesh,
  rings: Point[][],
  paint: (band: number, face: number) => number,
  openTop = false,
) {
  const n = rings[0].length
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1],
      b = rings[i]
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      m.quad(a[j], a[k], b[k], b[j], paint(i - 1, j))
    }
  }
  for (const i of [0, rings.length - 1]) {
    if (openTop && i) continue
    const row = rings[i],
      color = paint(Math.max(0, i - 1), 0)
    for (let j = 2; j < n; j++) {
      m.vertex(row[0], color)
      m.vertex(row[j - 1], color)
      m.vertex(row[j], color)
    }
  }
}

// Centre and two radii. Sections run up the body or along its spine.
export type Section = [number, number, number, number, number]
export function form(
  m: Mesh,
  rows: Section[],
  colors: number[] | ((band: number, face: number) => number),
  n = 6,
  along = false,
) {
  const rings = rows.map(([x, y, z, w, h]) =>
    Array.from({ length: n }, (_, j): Point => {
      const angle = (2 * Math.PI * j) / n
      const a = w * Math.cos(angle),
        b = h * Math.sin(angle)
      return along ? [x, y + a, z + b] : [x + a, y + b, z]
    }),
  )
  shell(m, rings, typeof colors === 'function' ? colors : (i) => colors[i] ?? colors[0])
}

// A chamfered plan at each height. The end faces can rake independently.
export type Deck = [rear: number, nose: number, widthRadius: number, z: number, corner: number]
export function panels(m: Mesh, sections: Deck[], colors: number[], post?: number, openTop = false) {
  const rings = sections.map(([a, b, w, z, d]): Point[] => [
    [a + d, -w, z],
    [b - d, -w, z],
    [b, -w + d, z],
    [b, w - d, z],
    [b - d, w, z],
    [a + d, w, z],
    [a, w - d, z],
    [a, -w + d, z],
  ])
  shell(m, rings, (i, j) => (j % 2 && post !== undefined ? post : (colors[i] ?? colors[0])), openTop)
}
