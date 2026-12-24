import { paneGlass } from '../finishes.ts'
import type { Mesh } from '../geometry.ts'
import { at } from './axes.ts'
import type { Rect } from './interiors.ts'
import type { Pane } from './inventory.ts'

// Cut both faces of a wall at every sill and lintel. The mill has high
// lights crossing several shorter windows, so split vertically first.
export function wallSpans(
  lo: number, hi: number, bottom: number, top: number, openings: readonly Rect[],
  draw: (left: number, right: number, z: number, height: number) => void,
) {
  const edges = [bottom, top]
  for (const p of openings) {
    if (p.y > bottom && p.y < top) edges.push(p.y)
    const head = p.y + p.d
    if (head > bottom && head < top) edges.push(head)
  }
  edges.sort((a, b) => a - b)
  const ordered = openings.length > 1 ? [...openings].sort((a, b) => a.x - b.x) : openings
  for (let i = 1; i < edges.length; i++) {
    const z = edges[i - 1], height = edges[i] - z
    if (height < .0001) continue
    let start = lo
    for (const p of ordered) {
      if (p.y >= edges[i] || p.y + p.d <= z) continue
      if (p.x > start && start < hi) draw(start, Math.min(p.x, hi), z, height)
      start = Math.max(start, p.x + p.w)
    }
    if (start < hi) draw(start, hi, z, height)
  }
}

// Window centres describe the outside face of the wall, regardless of
// which way the lot faces. Work in that plane before turning the building.
export function wallFace(
  m: Mesh, panes: Pane[], x: number, y: number, turn: number,
  z: number, width: number, height: number, paint: number, offset = 0,
) {
  const c = Math.round(Math.cos(turn)), s = Math.round(Math.sin(turn))
  const cuts: Rect[] = []
  for (const p of panes) {
    const dx = p.x - x, dy = p.y - y
    if (Math.abs(dy * c - dx * s) > .001 || Math.cos(p.turn - turn) < .99) continue
    const u = dx * c + dy * s
    if (Math.abs(u) >= (p.w + width) / 2 || p.z >= z + height || p.z + p.h <= z) continue
    cuts.push({ x: u - p.w / 2, y: p.z, w: p.w, d: p.h })
  }
  at(m, x, y, 0, turn, () => {
    wallSpans(-width / 2, width / 2, z, z + height, cuts, (a, b, lo, h) => {
      m.quad([b, offset, lo], [a, offset, lo], [a, offset, lo + h], [b, offset, lo + h], paint)
    })
  })
}

export function windowedBox(
  m: Mesh, panes: Pane[], x: number, y: number, z: number, w: number, d: number, h: number, paint: number,
) {
  const start = m.data.length
  m.sheet(x, y, z + h, w, d, paint)
  if (m.boxUndersides) m.sheet(x, y, z, w, d, paint)
  wallFace(m, panes, x + w / 2, y, Math.PI, z, w, h, paint)
  wallFace(m, panes, x + w / 2, y + d, 0, z, w, h, paint)
  wallFace(m, panes, x, y + d / 2, Math.PI / 2, z, d, h, paint)
  wallFace(m, panes, x + w, y + d / 2, -Math.PI / 2, z, d, h, paint)
  m.part(start)
}

type WindowStyle = {
  trim: number
  glass: number
  glint?: number
  sill?: number
}

// The street, furnished room and view back out through the glass share
// one layout. Tall windows can span floors, so measure from the real sill.
type Opening = Pick<Pane, 'z' | 'w' | 'h' | 'mullion' | 'transom'>
export function windowBars({ w, h, mullion = w >= 1.25, transom = h > 1.68 }: Opening) {
  return { mullion, transom, split: h * .68 }
}

// A single sheet behind the cladding. The frame overlaps both the cut
// edge and the glass, closing the reveal even when seen along the wall.
export const glassDepth = -.05
export function insetWindow(m: Mesh, pane: Opening, style: WindowStyle) {
  const { z, w, h } = pane
  const bars = windowBars(pane)
  const from = m.data.length, material = m.material
  const left = -w / 2, right = w / 2, split = z + bars.split
  const sheet = (lo: number, hi: number, paint: number) =>
    m.quad([left, glassDepth, lo], [right, glassDepth, lo],
      [right, glassDepth, hi], [left, glassDepth, hi], paint)
  m.material = paneGlass
  if (style.glint) {
    sheet(z, split, style.glass)
    sheet(split, z + h, style.glint)
  } else sheet(z, z + h, style.glass)
  m.material = material
  const { trim, sill = trim } = style
  const back = glassDepth - .01
  for (const x of [left - .04, right - .02]) m.box(x, back, z + .02, .06, .025 - back, h - .04, trim)
  m.box(left - .04, back, z + h - .02, w + .08, .025 - back, .06, trim)
  m.box(left - .065, back, z - .05, w + .13, .075 - back, .07, sill)
  if (bars.mullion) m.box(-.022, back, z + .02, .044, .042, h - .04, trim)
  if (bars.transom) m.box(left + .02, back, split - .022, w - .04, .042, .044, trim)
  m.recess(from)
}
