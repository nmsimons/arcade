import { streetAt } from './curves.ts'
import type { Wall } from '../types'
import type { Structure } from './region'
import type { TownDesign } from './town'
import type { Mesh } from './mesh'
import { clear } from '../navigation.ts'

// Local +Y points out of the front door. Move or rotate the street and
// the entrance, parcel, steps, driveway and collision box follow together.
export type Frontage = Structure & { setback: number; angle: number }
export function lot(line: number[], kind: string, along: number, side: number, w: number, h: number): Frontage {
  const { x, y, heading } = streetAt(line, along)
  const width = line[4]
  const offset = Math.sign(side) * (width / 2 + Math.abs(side) + h / 2)
  return {
    kind,
    x: x - offset * Math.sin(heading) - w / 2,
    y: y + offset * Math.cos(heading) - h / 2,
    width: w,
    height: h,
    angle: heading + (side > 0 ? Math.PI : 0),
    setback: Math.abs(side),
  }
}

const loadingBay = (kind: string) => ['barn', 'warehouse', 'mill', 'garage', 'base'].includes(kind)
export function apronWidth(kind: string, span: number, design?: TownDesign) {
  if (design === 'gas') return span * .88
  return Math.min(span * 0.73, loadingBay(kind) ? 48 : kind === 'hospital' ? 38 : 16)
}

export function entrance(mesh: Mesh, kind: string, run: number, span: number, design?: TownDesign) {
  const { rect, solid } = mesh
  const x = 0,
    y = 0
  const loading = loadingBay(kind)
  const home = kind === 'house' || kind === 'apartments'
  const w = apronWidth(kind, span, design)
  // The paved apron breaks the grass verge and cuts through the kerb.
  const end = y + run
  rect(x - span / 2, y - 8, span, run + 5, loading ? 0x807d69 : home ? 0x70804f : 0x918e79, -0.28)
  rect(x - w / 2 - 2, y, w + 4, run + 1, 0x68695e, 0.45)
  rect(x - w / 2, y, w, run + 1, loading ? 0x918f7c : 0xbcaf92, 0.54)
  for (let i = 16; i < run - 8; i += 14) rect(x - w / 2, y + i, w, 1, 0x8a836d, 0.59)
  if (design === 'gas') {
    rect(-w / 2, 0, w, run, 0x837f71, .62)
    const half = Math.min(18, span * .16)
    for (const a of [-span / 4, span / 4]) {
      rect(a - half - 1, 2, 2 * half + 2, 2, 0xe9c066, .7)
      for (const side of [-1, 1]) rect(a + side * half - 1, 3, 2, run - 4, 0xe9c066, .7)
      rect(a - 10, run * .35, 20, 2, 0x625f52, .7)
    }
    return
  }
  if (kind === 'house' && run > 18) {
    for (const sign of [-1, 1]) {
      const a = sign < 0 ? -span / 2 : w / 2 + 5
      const l = (span - w) / 2 - 5
      rect(a, 2, l, run - 4, 0x788653, 0.55)
      if (design === 'farmhouse' || (design === 'ranch' && sign === 1)) {
        // Planted kitchen rows at the farm gate.
        for (let i = 3; i < l - 4; i += 8) {
          rect(a + i, 5, 6, run - 10, 0x77583c, .65)
          for (let j = 6; j < run - 7; j += 6)
            rect(a + i + 1, j, 4, 4, j % 4 ? 0x465e35 : 0x9ea857, .8)
        }
      } else if (design === 'duplex' || design === 'terrace') {
        // A path from the shared curb cut to each front step.
        rect(sign < 0 ? a : a - 5, 1, l + 5, 6, 0xb6aa8b, .68)
        solid(a, run - 8, l, 4, 4, 0x41572e, .6)
      } else if (design === 'modern') {
        rect(a + 2, 3, l - 4, run - 8, 0xb3ad96, .62)
        solid(a + 4, 5, l - 8, run - 12, 3, 0x43694d, .7)
      } else {
        solid(a, run - 8, l, 4, 4, 0x41572e, .6)
        const flowers = design === 'cottage' ? 0xdc8259 : design === 'villa' ? 0xead99f : 0xb89655
        for (let i = 2; i < l - 4; i += 7) rect(a + i, run - 13, 4, 4, flowers, 1)
      }
    }
  } else if (loading) {
    for (const side of [-1, 1]) {
      rect(x + side * (w / 2 - 4), y + 2, 1.7, run - 4, 0xdbc886, 0.63)
      for (let i = 0; i < 3; i++) rect(x + side * (w / 2 + 2) - 2, y + i * 5, 4, 4, i === 1 ? 0x3d423b : 0xe0aa48, 2)
    }
  } else if (span > 49 && run > 18) {
    for (const side of [-1, 1]) {
      const u = side < 0 ? x - span / 2 + 3 : x + w / 2 + 5
      const size = span / 2 - w / 2 - 8
      rect(u, end - 16, size, 5, 0x444b39, 0.32)
      rect(u, end - 16, size - 2, 3.8, home ? 0x4e683e : 0x848577, 0.44)
      for (let i = 0; i < size - 5; i += 8) rect(u + i, end - 15, 3, 2, home ? 0x81944c : 0xb4b192, 0.47)
    }
  }
  // Steps and entrance canopies are shallow enough to drive past.
  if (design === 'duplex' || design === 'terrace') {
    const count = design === 'duplex' ? 2 : 3
    for (let i = 0; i < count; i++) {
      const a = (span / count) * (i + .5) - span / 2
      solid(a - 7, -1, 14, 6, 11, i % 2 ? 0x97563f : 0x4e7068, 10)
      rect(a - 7, 4, 14, 1, 0xe0d2ab, 11.1)
    }
    return
  }
  rect(x - w / 2 - 2, y, w + 4, 5, 0x847b69, 1.1)
  rect(x - w / 2 - 1, y, w + 2, 3, 0xd4c7a5, 1.2)
  solid(x - w / 2 - 2, y - 2, w + 4, 8, 10, loading ? 0x666e68 : home ? 0x974e3d : 0x47716f, 9)
  rect(x - w / 2 - 2, y + 4, w + 4, 2, 0xe0d2ab, 10.1)
}

// The original Civic Quarter and special compounds have fixed footprints.
// Find the nearest unobstructed edge facing a street, including side doors
// offset around the parked vehicles of an existing block.
export function access(b: Structure, lines: number[][], obstacles: Wall[]) {
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2
  if (b.setback !== undefined) {
    const angle = b.angle ?? 0
    return {
      x: cx - (Math.sin(angle) * b.height) / 2,
      y: cy + (Math.cos(angle) * b.height) / 2,
      span: b.width,
      run: b.setback,
      angle,
    }
  }
  const options = []
  for (const [x, y, u, v, w] of lines) {
    if (x !== u && y !== v) continue
    const horizontal = y === v
    const side = Math.sign(horizontal ? y - cy : x - cx)
    const span = horizontal ? b.width : b.height
    const run = Math.abs(horizontal ? y - cy : x - cx) - w / 2 - (horizontal ? b.height : b.width) / 2
    if (run < 5 || run > 200) continue
    for (const offset of [0, -0.27, 0.27]) {
      const a = horizontal ? cx + span * offset : cy + span * offset
      const start = horizontal ? x : y,
        end = horizontal ? u : v
      if (a < Math.min(start, end) || a > Math.max(start, end)) continue
      const dx = horizontal ? 0 : side,
        dy = horizontal ? side : 0
      const door = { x: horizontal ? a : cx + (dx * b.width) / 2, y: horizontal ? cy + (dy * b.height) / 2 : a }
      if (
        !clear(
          door,
          { x: door.x + dx * run, y: door.y + dy * run },
          obstacles.filter((o) => o !== b),
          6,
        )
      )
        continue
      options.push({ ...door, run, span: Math.min(offset ? 32 : 54, span), angle: Math.atan2(-dx, dy) })
    }
  }
  return options.sort((a, b) => a.run - b.run)[0]
}
