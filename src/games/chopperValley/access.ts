import { cargo, loadingPad } from './dispatchBay.ts'
import { along,sweep,type Cord } from './cord.ts'
import { practiceLadder, practiceRope } from './gym.ts'
import { mainStreet, ridge, riverside, type Shop } from './district.ts'
import type { Lot } from './buildings/inventory.ts'
import { towerLadder } from './lookout.ts'
import { yardTowers } from './yardTowers.ts'
import { cabLadder, deckLadder } from './schoolBuildings.ts'
import { rung } from './ladder.ts'
import type { Cell, Mesh } from './geometry.ts'

// The pilot faces (dx,dy) when gripping a line. Position is the actual
// centre of the rope or the existing ladder rungs, top is the roof lip.
function fireLadder(b:Shop) {
  const x=b.x+(b.use==='hotel'?5.52:4.52), y=b.y-b.d/2-.67
  return {x,y,dx:0,dy:1,top:ridge(b,x,y+.94),ladder:true,lot:b.lot}
}
export type Line = {
  x: number; y: number; dx: number; dy: number
  top: number; base?: number; ladder: boolean; lot?: Lot
  bunk?: boolean; bracket?: number
}
export const lines:Line[] = [
  { x: -12.16, y: 6, dx: -1, dy: 0, top: 3.6, ladder: false, lot: riverside.hangar.lot },
  { x: -15, y: -62.96, dx: 0, dy: -1, top: 6, ladder: false, lot: riverside.sawmill.lot },
  fireLadder(mainStreet.hardware),
  fireLadder(mainStreet.hotel),
  { x: -9.1, y: -68.53, dx: -1, dy: 0, top: 6, ladder: true, lot: riverside.sawmill.lot },
  towerLadder,
  ...yardTowers.map(tower => tower.line),
]
export const gymLines: Line[] = [practiceLadder, practiceRope]
export const schoolLines: Line[] = [...gymLines, deckLadder, cabLadder]

const railOffset = 0.383, railWidth = 0.09, rungWidth = 0.85, railDepth = 0.05
const handrail = 0.63, cap = 0.24

// Reserve the rung span up to the lip, then just the two handrails.
// These stop a stride but supply no floor. Gripping and stepping over
// the lip follow the ladder animation, independently of walking.
export function ladderSolids({ x, y, dx, dy, top, ladder }: Line) {
  if (!ladder) return []
  function part(offset: number, halfWidth: number, h: number) {
    return {
      x: x - dy * offset, y: y + dx * offset,
      w: dx ? railDepth : halfWidth, d: dy ? railDepth : halfWidth, h,
    }
  }
  return [
    part(0, rungWidth / 2, top),
    ...[-1, 1].map(side => part(side * railOffset, railWidth / 2, top + handrail + cap)),
  ]
}

// Keep the foot of each ladder clear of the delivery stacks.
export const timberY = -64.6
export const deliveries = [[336.5,100.1]]

export { cargo }

export function accessGear(cell: Cell) {
  const [top, low] = cargo
  const bay = cell(top.x, top.y)
  const left = top.x - top.w - .52, width = 2 * (top.w + .52)
  const rear = top.y - top.d - .54, depth = low.y + low.d + .54 - rear
  bay.material = 9
  bay.sheet(loadingPad.left, loadingPad.top, .003, loadingPad.right - loadingPad.left,
    loadingPad.bottom - loadingPad.top, 0x868579)
  // Three painted sides leave the handling aisle open.
  bay.sheet(left, rear, .006, .09, depth, 0xe2b450)
  for (const y of [rear, rear + depth - .09]) bay.sheet(left + .09, y, .006, width, .09, 0xe2b450)
  for (const { x, y, w, d, h } of cargo) {
    const m = cell(x, y)
    m.material = 0
    const rows = Math.round(h)
    for (let i = 0; i < rows; i++) {
      const z = (h * i) / rows,
        height = h / rows
      m.box(x - w, y - d, z, 2 * w, 2 * d, height, 0x304855)
      m.box(x - w + 0.018, y - d - 0.01, z + 0.08, 2 * w - 0.036, 2 * d + 0.02, height - 0.2, 0x407879)
      m.box(x - w - 0.01, y - d + 0.018, z + 0.08, 2 * w + 0.02, 2 * d - 0.036, height - 0.2, 0x407879)
      for (const s of [-1, 1]) {
        m.box(x + s * w * 0.71 - 0.049, y - d - 0.02, z + 0.02, 0.098, 2 * d + 0.04, height, 0xf69d32)
        m.box(x + s * w - 0.03, y - 0.18, z + height * 0.6, 0.06, 0.36, 0.1, 0x142c39)
      }
      m.box(x - 0.25, y - d - 0.025, z + 0.32, 0.5, 2 * d + 0.05, 0.21, 0xffefd2)
    }
  }
  lineFrames(cell, lines)
}

// Roof fixtures go into their building's exterior. Standalone frames
// on the training course and lookout deck stay with the landscape.
export function lineFrames(cell: Cell, lines: Line[], lot?: Lot) {
  for (const line of lines) {
    if (line.lot !== lot) continue
    const { x, y, top, dx, dy, ladder } = line
    const m = cell(x, y)
    m.material = 0
    if (ladder) {
      ladderFrame(m,line)
      continue
    }
    const a = x + dx * 0.91 - dy * 0.58,
      b = y + dy * 0.91 + dx * 0.58
    m.box(a - 0.12, b - 0.12, top - 0.18, 0.24, 0.24, 0.81, 0x2e4852)
    m.tube([a, b, top + 0.22], [x, y, top + 0.22], 0.086, 0x324656, 6)
    m.tube([a, b, top + 0.04], [x, y, top + 0.22], 0.052, 0x344650, 5)
    m.box(x - 0.12, y - 0.12, top + 0.12, 0.24, 0.24, 0.2, 0xf7782d)
  }
}

export function ladderFrame(m: Mesh, { x, y, dx, dy, top, base=0, bracket=.37 }: Line, paint = 0x394b50) {
  // Draw in the same local frame used by the gloves and toes. Leave
  // the gap between the two handrails clear above the last rung.
  const place = m.transform
  m.transform = ([a, b, h]) => [x + dx * a - dy * b, y + dy * a + dx * b, h]
  const inside = railOffset - railWidth / 2
  for (let j = base; j < top; j += rung)
    m.box(-railWidth / 2, -inside, j, railWidth, 2 * inside, 0.071, 0x516575)
  for (const side of [-1, 1]) {
    const edge = railOffset * side - railWidth / 2
    m.box(-railDepth, edge, base, railWidth, railWidth, top-base + handrail, paint)
    m.box(-railDepth, edge, top + handrail, railWidth, railWidth, cap, 0xffb531)
    for (const h of [base + rung, top - 0.32]) m.box(0.04, edge, h, bracket, railWidth, 0.084, 0x394b50)
  }
  m.transform = place
}

// A hanging line moves with the harness. Keep the fixed anchor and the
// grip point on one segment, with the unloaded tail below the pilot.
export function rope(m: Mesh, line: Line, offset: number, body?: Cord) {
  const { x, y, dx, dy, top } = line
  const a = x - dy * offset,
    b = y + dx * offset
  const gold = 0xffbd3a
  if (body) {
    sweep(m, body, 0.036, gold)
    for (let z = 0.23; z < top + 0.1; z += 0.52) {
      const d = body.height - z
      m.tube(along(body, d), along(body, d - 0.068), 0.053, 0x503326, 6)
    }
    const [u, v, h] = body.p[body.n]
    m.box(u - 0.066, v - 0.066, h - 0.065, 0.132, 0.132, 0.19, 0xf75f26)
    return
  }
  m.tube([x, y, top + 0.19], [a, b, 0.16], 0.036, gold, 6)
  for (let z = 0.23; z < top + 0.1; z += 0.52) {
    const t = (top + 0.19 - z) / (top + 0.03)
    m.tube(
      [x - dy * offset * t, y + dx * offset * t, z],
      [x - dy * offset * t, y + dx * offset * t, z + 0.068],
      0.053,
      0x503326,
      6,
    )
  }
  m.box(a - 0.066, b - 0.066, 0.095, 0.132, 0.132, 0.19, 0xf75f26)
}
