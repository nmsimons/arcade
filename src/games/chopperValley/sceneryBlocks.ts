import { staticParts, type StaticPart } from './foreground.ts'
import type { landscape } from './geometry.ts'
import { dam } from './lake.ts'
import { springLevel } from './lostTimber.ts'
import { distantTerrain } from './distantTerrain.ts'
import { detailLists, type DetailList, type DetailLists } from './simplify.ts'
import { meshRuns, type Runs } from './runs.ts'
import type { View } from './view.ts'
import { inverseFocal, panMargin } from './visibility.ts'

export type WetCell = { left: number; right: number; top: number; bottom: number; z: number }
type Box = { x: number; y: number; z: number; dx: number; dy: number; dz: number }
type Range = Box & { start: number; end: number; runs: Runs; lists: DetailLists; distant?: DetailList; crops?: DetailList }
type Block = Box & { detail: number; cells: Range[] }
type Light = { x: number; y: number; radius: number; sunX: number; sunY: number }

// Short rows keep the banks together across the valley without splitting
// the near shadow maps as often as full-width rows do.
const cellSize = 32
const stripWidth = 3 * cellSize

export function sceneryBlocks(cells: ReturnType<typeof landscape>) {
  cells.sort((a, b) => {
    // Keep the original blend order for the fine ground marks.
    if (a.detail || b.detail) return a.detail - b.detail || a.x - b.x || a.y - b.y
    // Reverse alternate rows so the next row starts beside the last cell.
    return Math.floor(a.x / stripWidth) - Math.floor(b.x / stripWidth) ||
      a.y - b.y || (a.y & cellSize ? b.x - a.x : a.x - b.x)
  })
  const data = new Float32Array(cells.reduce((n, b) => n + b.m.data.length, 0))
  const blocks: Block[] = []
  const water: WetCell[] = []
  const parts: StaticPart[] = []
  let offset = 0
  for (let i = 0; i < cells.length;) {
    const { detail, x, y } = cells[i]
    const width = detail ? cellSize : stripWidth
    const height = (detail ? 16 : 5) * cellSize
    const column = Math.floor(x / width), row = Math.floor(y / height)
    const ranges: Range[] = []
    let x0 = Infinity, y0 = Infinity, z0 = Infinity
    let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
    // A cliff or building can project well outside its nominal grid cell.
    // Enclose the actual geometry, including its full elevation range.
    while (i < cells.length && cells[i].detail === detail &&
      Math.floor(cells[i].x / width) === column && Math.floor(cells[i].y / height) === row) {
      const { m } = cells[i++]
      let left = Infinity, top = Infinity, lo = Infinity
      let right = -Infinity, bottom = -Infinity, hi = -Infinity
      let wet: WetCell | undefined
      for (let j = 0; j < m.data.length; j += 5) {
        if (m.data[j + 4] === 2 && (m.data[j + 2] === -1 || m.data[j + 2] === dam.pool || m.data[j + 2] === springLevel)) {
          // One cell can contain the pool and the tailwater below it.
          const u = m.data[j], v = m.data[j + 1], z = m.data[j + 2]
          if (!wet || wet.z !== z) {
            wet = { left: u, right: u, top: v, bottom: v, z }
            water.push(wet)
          } else {
            wet.left = Math.min(wet.left, u)
            wet.right = Math.max(wet.right, u)
            wet.top = Math.min(wet.top, v)
            wet.bottom = Math.max(wet.bottom, v)
          }
        }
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
        start, end: offset / 5, runs: meshRuns(data, start, offset / 5), lists: [],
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
  // The small marks already fade out by band. Only the solid scenery needs
  // simpler lists for the distance.
  const cellsInOrder = blocks.flatMap(b => b.detail ? [] : b.cells)
  const { vertices, lists } = detailLists(data, cellsInOrder)
  cellsInOrder.forEach((cell, i) => { cell.lists = lists[i] })
  // Append distant terrain once, in draw order, for both colour and reflection.
  const distant: number[] = []
  const base = (data.length + vertices.length) / 5
  for (const cell of cellsInOrder) {
    const indices = distantTerrain(data, cell.start, cell.end, cell)
    if (!indices) continue
    const first = base + distant.length, end = first + indices.length
    cell.distant = { first, end, runs: meshRuns(data, first, end, indices) }
    distant.push(...indices)
  }
  // Solid cells lead both arrays in the same order. Keep each alternate
  // contiguous so the camera can draw a field without a call per plant.
  const fields: { cell: Range; data: number[]; tail: number }[] = []
  let length = (base + distant.length) * 5
  cellsInOrder.forEach((cell, i) => {
    const far = cells[i].m.distantCrops
    if (!far) return
    const tail = cell.start * 5 + far.through
    const size = far.mesh.data.length + cell.end * 5 - tail
    // Avoid duplicating large neighbouring objects for a handful of crops.
    if (size >= .75 * (cell.end - cell.start) * 5) return
    fields.push({ cell, data: far.mesh.data, tail })
    length += size
  })
  const all = new Float32Array(length)
  all.set(data)
  all.set(vertices, data.length)
  let at = base * 5
  for (const i of distant) for (let j = 0; j < 5; j++) all[at++] = data[i * 5 + j]
  for (const { cell, data: crop, tail } of fields) {
    const first = at / 5
    all.set(crop, at)
    at += crop.length
    all.set(data.subarray(tail, cell.end * 5), at)
    at += cell.end * 5 - tail
    const end = at / 5
    cell.crops = { first, end, runs: meshRuns(all, first, end) }
  }
  return { data: all, blocks, parts, water }
}

// The smallest marks take longer to resolve. Use the local projected
// size, including perspective, so pulling out never drops a whole band.
export const detailStart = (band: number) => 3 + band

// Use the same planes for blocks and cells. Each shadow map has its own
// footprint and can see casters outside the colour pass.
export function visitScenery(
  blocks: Block[], v: View, bankBase: number | undefined, light: Light | undefined,
  visit: (cell: Range, foreground: boolean, detail: number) => void,
) {
  if (!blocks.length) return
  const lens = inverseFocal(v)
  const slant = light ? Math.hypot(light.sunX, light.sunY) : 0
  const c = Math.abs(v.c), s = Math.abs(v.s)
  // Include a narrow border for a fast pan and for the contact samples
  // just inside the frame. The optical centre is 2% above the middle.
  const halfW = v.w * (.5 + panMargin) / v.zoom
  const halfH = v.h * (.52 + panMargin) / v.zoom
  const top = v.h * (.48 + panMargin) / v.zoom

  function visibility(cell: Box, detail: number) {
    if (light && (
      Math.abs(cell.x - light.x - light.sunX * cell.z) > light.radius + cell.dx + Math.abs(light.sunX) * cell.dz + 1 ||
      Math.abs(cell.y - light.y - light.sunY * cell.z) > light.radius + cell.dy + Math.abs(light.sunY) * cell.dz + 1
    )) return
    const dx = cell.x - v.centerX, dy = cell.y - v.centerY, dz = cell.z - v.centerZ
    const extra = light ? 2 + (v.cos + slant) * Math.max(0, cell.z + cell.dz) : 0
    const front = v.s * dx + v.c * dy
    const reach = s * cell.dx + c * cell.dy
    const span = 1 - lens * (front * v.cos + dz * v.sin)
    const halfDepth = reach * v.cos + cell.dz * Math.abs(v.sin)
    // Bound the most magnified point. The colour pass is fully clear
    // below this size, even on the nearest corner of a sloping cell.
    if (detail && (span - lens * halfDepth) * detailStart(detail) >= v.zoom) return
    // Keep cells crossing the sightline available for both the
    // opaque pass and the replay of the near slope.
    const foreground = !light && bankBase !== undefined && front + reach > 0 && front - reach < 1 / lens &&
      cell.z + cell.dz >= bankBase && Math.abs(v.c * dx - v.s * dy) < halfW + c * cell.dx + s * cell.dy
    if (!foreground && Math.abs(v.c * dx - v.s * dy) >
        halfW * (span + lens * halfDepth) + c * cell.dx + s * cell.dy +
        (light ? 2 + slant * Math.max(0, cell.z + cell.dz) : 0)) return
    // At a shallow angle the far side is wider but also farther up the screen.
    const height = front * v.sin - dz * v.cos
    if (!foreground && height + top * span + reach * Math.abs(v.sin - top * lens * v.cos)
        + cell.dz * Math.abs(v.cos + top * lens * v.sin) + extra < 0) return
    if (height - halfH * span - reach * Math.abs(v.sin + halfH * lens * v.cos)
        - cell.dz * Math.abs(v.cos - halfH * lens * v.sin) > extra) return
    return foreground ? 'foreground' : 'visible'
  }

  for (const block of blocks) {
    if (block.detail && light) break
    if (!visibility(block, block.detail)) continue
    for (const cell of block.cells) {
      const layer = visibility(cell, block.detail)
      if (layer) visit(cell, layer === 'foreground', block.detail)
    }
  }
}
