import type { Cell } from './geometry.ts'

// Two sawdust heaps stand north of the log rows, even on a quiet day.
// The fire watch, the drawing and the pilot's footing use the same tops.
export const heaps = [{ x: -9, y: -103 }, { x: -45, y: -96 }]
const radius = 3.35, crown = .67, height = 1.65, aspect = .83

export function sawdustHeight(x: number, y: number) {
  const p = heaps[x > -27 ? 0 : 1]
  const r = Math.hypot(x - p.x, (y - p.y) / aspect)
  return height * Math.min(1, Math.max(0, (radius - r) / (radius - crown)))
}

export function sawdust(cell: Cell) {
  for (const { x, y } of heaps) {
    const m = cell(x, y)
    m.material = 8
    m.cone(x, y, -.02, radius + .05, 2.4, .6, 0xae7040, 12, aspect)
    m.cone(x, y, .58, 2.4, crown, height - .58, 0xe9a556, 12, aspect)
    // Shavings have spilled off the bottom of each heap.
    for (let i = 0; i < 21; i++) {
      const angle = i * 2.4, r = radius + .58 * Math.sin(i * 1.39) ** 2
      m.sheet(x + Math.cos(angle) * r - .11, y + Math.sin(angle) * r * aspect, .021, .22, .11, i % 2 ? 0xe4a151 : 0xbd7941)
    }
  }
}
