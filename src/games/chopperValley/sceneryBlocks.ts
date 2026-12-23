import { staticParts, type StaticPart } from './foreground.ts'
import type { landscape } from './geometry.ts'
import type { View } from './view.ts'
import { inverseFocal } from './visibility.ts'

type Box = { x: number; y: number; z: number; dx: number; dy: number; dz: number }
type Range = Box & { start: number; end: number }
type Block = Box & { detail: number; cells: Range[] }
type Light = { x: number; y: number; radius: number; sunX: number; sunY: number }

// Keep the vertex buffer in draw order. A block spans up to 16 consecutive
// 32 m cells in one column and never straddles a ground-cover detail band.
const blockLength = 512

export function sceneryBlocks(cells: ReturnType<typeof landscape>) {
  cells.sort((a, b) => a.detail - b.detail || a.x - b.x || a.y - b.y)
  const data = new Float32Array(cells.reduce((n, b) => n + b.m.data.length, 0))
  const blocks: Block[] = []
  const parts: StaticPart[] = []
  let offset = 0
  for (let i = 0; i < cells.length;) {
    const { detail, x, y } = cells[i]
    const limit = (Math.floor(y / blockLength) + 1) * blockLength
    const ranges: Range[] = []
    let x0 = Infinity, y0 = Infinity, z0 = Infinity
    let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
    // A cliff or building can project well outside its nominal grid cell.
    // Enclose the actual geometry, including its full elevation range.
    while (i < cells.length && cells[i].detail === detail && cells[i].x === x && cells[i].y < limit) {
      const { m } = cells[i++]
      let left = Infinity, top = Infinity, lo = Infinity
      let right = -Infinity, bottom = -Infinity, hi = -Infinity
      for (let j = 0; j < m.data.length; j += 5) {
        left = Math.min(left, m.data[j])
        right = Math.max(right, m.data[j])
        top = Math.min(top, m.data[j + 1])
        bottom = Math.max(bottom, m.data[j + 1])
        lo = Math.min(lo, m.data[j + 2])
        hi = Math.max(hi, m.data[j + 2])
      }
      x0 = Math.min(x0, left)
      x1 = Math.max(x1, right)
      y0 = Math.min(y0, top)
      y1 = Math.max(y1, bottom)
      z0 = Math.min(z0, lo)
      z1 = Math.max(z1, hi)
      const start = offset / 5
      data.set(m.data, offset)
      offset += m.data.length
      parts.push(...staticParts(m, start))
      ranges.push({
        x: (left + right) / 2, y: (top + bottom) / 2, z: (lo + hi) / 2,
        dx: (right - left) / 2, dy: (bottom - top) / 2, dz: (hi - lo) / 2,
        start, end: offset / 5,
      })
    }
    // Round outward at shared frustum edges. Only individual cells decide
    // which vertices get drawn.
    blocks.push({
      x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2,
      dx: (x1 - x0) / 2 + 1e-6, dy: (y1 - y0) / 2 + 1e-6, dz: (z1 - z0) / 2 + 1e-6,
      detail, cells: ranges,
    })
  }
  return { data, blocks, parts }
}

// Use the same planes for blocks and cells. Each shadow map has its own
// footprint and can see casters outside the colour pass.
export function visitScenery(
  blocks: Block[], v: View, bankBase: number | undefined, light: Light | undefined,
  visit: (cell: Range, foreground: boolean) => void,
) {
  if (!blocks.length) return
  const detail = light ? 0 : Math.min(4, Math.max(0, Math.floor(v.zoom - 6)))
  const lens = inverseFocal(v)
  const c = Math.abs(v.c), s = Math.abs(v.s)
  const halfW = (v.w * 0.5) / v.zoom, halfH = (v.h * 0.52) / v.zoom
  const top = halfH * (0.48 / 0.52)

  function visibility(cell: Box) {
    if (light && (
      Math.abs(cell.x - light.x - light.sunX * cell.z) > light.radius + cell.dx + Math.abs(light.sunX) * cell.dz + 1 ||
      Math.abs(cell.y - light.y - light.sunY * cell.z) > light.radius + cell.dy + Math.abs(light.sunY) * cell.dz + 1
    )) return
    const dx = cell.x - v.centerX, dy = cell.y - v.centerY, dz = cell.z - v.centerZ
    const extra = light ? 2 + (v.cos + 0.025) * (cell.z + cell.dz) : 0
    const front = v.s * dx + v.c * dy
    const reach = s * cell.dx + c * cell.dy
    const span = 1 - lens * (front * v.cos + dz * v.sin)
    const halfDepth = reach * v.cos + cell.dz * Math.abs(v.sin)
    // Near the lens an uphill cell can fold down into the bottom
    // of the frame even if its original bounds lie entirely above.
    const foreground = !light && bankBase !== undefined && front + reach > 0 && front - reach < 1 / lens &&
      cell.z + cell.dz >= bankBase && Math.abs(v.c * dx - v.s * dy) < halfW + c * cell.dx + s * cell.dy
    if (!foreground && Math.abs(v.c * dx - v.s * dy) >
        halfW * (span + lens * halfDepth) + c * cell.dx + s * cell.dy +
        (light ? 2 + 0.025 * (cell.z + cell.dz) : 0)) return
    // At a shallow angle the far side is wider but also farther up the screen.
    const height = front * v.sin - dz * v.cos
    if (!foreground && height + top * span + reach * Math.abs(v.sin - top * lens * v.cos)
        + cell.dz * Math.abs(v.cos + top * lens * v.sin) + extra < 0) return
    if (height - halfH * span - reach * Math.abs(v.sin + halfH * lens * v.cos)
        - cell.dz * Math.abs(v.cos - halfH * lens * v.sin) > extra) return
    return foreground ? 'foreground' : 'visible'
  }

  for (const block of blocks) {
    if (block.detail > detail) break
    if (!visibility(block)) continue
    for (const cell of block.cells) {
      const layer = visibility(cell)
      if (layer) visit(cell, layer === 'foreground')
    }
  }
}
