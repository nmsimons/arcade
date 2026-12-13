/**
 * Ladders as hardware (docs/jumping-3d-renderer.md, sections 5 and 8): rails and rungs as solids in the front part
 * of the room's depth, in front of the walking line, lit and shadowed as the room's other fittings are. Where a
 * ladder passes a deck, the deck has a slot cut in from its front at the cut, the ladder's width and a climbing
 * robot's with a margin, so the climber is seen going through the deck in the slot while the walking surface behind
 * the slot stays whole. The owner: "Ladders need a lot of work. They feel weak now that everything else is so
 * awesome." Drawing only: climbing and stepping off at a deck are as today.
 */
import type { Ladder } from '../climbables.ts'
import { PIXEL_TOLERANCE } from '../pixelGrid.ts'
import { faceValues } from './palette3d.ts'
import { WALL_Z, project } from './space.ts'
import type { View3D } from './space.ts'
import type { MeshBuilder } from './meshes.ts'
import type { Body } from './strips3d.ts'
import type { Fitting } from './fields3d.ts'
import type { Vec } from '../geometry.ts'

/** The ladder's middle in the room's depth: in front of the walking line, behind the cut. */
export const LADDER_Z = -26
/**
 * Fixed hardware, not today's thin lattice (whose 3 unit depth was under a pixel on screen): stiles 3 wide and 6 deep,
 * 18 apart overall, and rungs 2.5 high every 14 from the top, as today's are spaced. They were 4, 8, 20 and 3 for a
 * while, in a darker steel; the owner, 2026-12-12: "Ladders are much better but are too dark and heavy now."
 */
const HALF_WIDTH = 9, STILE = 3, STILE_DEPTH = 6, RUNG = 2.5, RUNG_DEPTH = 3, RUNG_STEP = 14
/** The ladder's own 16 wide box, today's: a piece it crosses is slotted. */
const CORE = 8
/** A bracket tying a stile to a deck it passes, inside the slot, and a foot where a stile meets the floor. */
const BRACKET = 6, BRACKET_DEPTH = 6, FOOT = 2, FOOT_REACH = 1.5, FOOT_DEPTH = 12
/** Where a robot climbing a ladder stands: its plane just in front of the stiles. */
export const CLIMBER_Z = LADDER_Z - STILE_DEPTH / 2 - 3
/** The slot a ladder passes a deck by: either side of the ladder's middle, and its back, behind the climber and the
 * ladder and in front of a figure on the play plane (12 either side of it). */
export const SLOT_HALF_WIDTH = 14, SLOT_BACK = -17
/** Steel, between today's ladder grey and the darker first pass: the stiles, and the rungs a step lighter. */
const STILE_STEEL = '#788788', RUNG_STEEL = '#869592'
/** How far in front of the wall the ladder's stiles and rungs stand, for their shadows there. */
const PROUD = WALL_Z - LADDER_Z

/**
 * A slot cut into the structure from its front: the box `x0..x1` by `y0..y1`, from the cut back to `back`. It is cut
 * only from a piece the ladder itself passes (its 16 wide box, `core` either side of its middle), never from a ledge
 * beside a free-standing ladder.
 */
export interface Slot { x0: number; x1: number; y0: number; y1: number; back: number; core: number }
/** Every ladder's slot, the length of the ladder. */
export const ladderSlots = (ladders: readonly Ladder[]): Slot[] => ladders.map(ladder => ({
  x0: ladder.x - SLOT_HALF_WIDTH, x1: ladder.x + SLOT_HALF_WIDTH, y0: ladder.top, y1: ladder.bottom, back: SLOT_BACK, core: CORE }))

/** The rungs' rows, as today's: the top rung on the stiles' top, then every 14 down to the bottom. */
export function rungRows(ladder: Pick<Ladder, 'top' | 'bottom'>) {
  const rows = [ladder.top]
  for (let y = ladder.top + RUNG_STEP; y <= ladder.bottom; y += RUNG_STEP) rows.push(y)
  return rows
}

/**
 * Lays a span along one axis (`x` or `y`) of a face at depth `z` onto whole canvas pixels where the camera stands:
 * its size rounded (at least one pixel), its middle kept, as today's ladder is laid out (pixelGrid.ts). Without it
 * the rungs came out a pixel apart in height in turn and changed as the camera moved.
 */
export type Seat = (low: number, high: number, z: number, axis: 'x' | 'y') => readonly [number, number]
export function seatOnPixels(view: View3D): Seat {
  return (low, high, z, axis) => {
    const a = project(view, low, low, z), b = project(view, high, high, z), from = axis === 'x' ? a.x : a.y, to = axis === 'x' ? b.x : b.y
    const scale = (to - from) / (high - low || 1), pixels = Math.max(1, Math.round(to - from))
    const first = Math.round((from + to) / 2 - pixels / 2 + PIXEL_TOLERANCE)
    return [low + (first - from) / scale, low + (first + pixels - from) / scale]
  }
}
const unseated: Seat = (low, high) => [low, high]

/** What a ladder is fixed to: the decks it passes (each section's top and bottom), and whether it stands on a floor. */
export interface LadderFixings { decks: readonly (readonly [number, number])[]; foot: boolean }

const facesOf = (body: string) => { const v = faceValues(body); return { front: v.body, top: v.top, end: v.end, under: v.under } }
/** One ladder: its stiles, rungs, brackets and feet, the stiles' outer edges and every part laid on whole pixels by `seat`. */
export function ladderSolid(mesh: MeshBuilder, ladder: Ladder, fixings: LadderFixings, id: number, floor = 0, seat: Seat = unseated) {
  const stile = facesOf(STILE_STEEL), rung = facesOf(RUNG_STEEL)
  const front = LADDER_Z - STILE_DEPTH / 2, back = LADDER_Z + STILE_DEPTH / 2, rung0 = LADDER_Z - RUNG_DEPTH / 2, rung1 = LADDER_Z + RUNG_DEPTH / 2
  // As today's: the outer edges seated once, and both stiles and every rung inside them.
  const [left, right] = seat(ladder.x - HALF_WIDTH, ladder.x + HALF_WIDTH, front, 'x')
  const [s0, s1] = seat(left, left + STILE, front, 'x'), width = s1 - s0
  const [top] = seat(ladder.top, ladder.top + RUNG, rung0, 'y'), bottom = ladder.bottom
  mesh.box(left, top, front, left + width, bottom, back, stile, id, floor)
  mesh.box(right - width, top, front, right, bottom, back, stile, id, floor)
  for (const row of rungRows(ladder)) {
    const [y0, y1] = seat(row, row + RUNG, rung0, 'y')
    mesh.box(left + width, y0, rung0, right - width, y1, rung1, rung, id, floor)
  }
  // Brackets: a plate from each stile's outer face to the slot's wall, at the middle of each deck it passes.
  const b0 = LADDER_Z - BRACKET_DEPTH / 2, b1 = LADDER_Z + BRACKET_DEPTH / 2
  for (const [deckTop, deckBottom] of fixings.decks) {
    const middle = (deckTop + deckBottom) / 2, half = Math.min(BRACKET, deckBottom - deckTop - 2) / 2
    if (half <= 0) continue
    const [y0, y1] = seat(middle - half, middle + half, b0, 'y')
    mesh.box(ladder.x - SLOT_HALF_WIDTH, y0, b0, left, y1, b1, stile, id, floor)
    mesh.box(right, y0, b0, ladder.x + SLOT_HALF_WIDTH, y1, b1, stile, id, floor)
  }
  // Feet: a plate under each stile on the floor, a little wider and deeper than it.
  if (fixings.foot) {
    const [y0] = seat(bottom - FOOT, bottom, LADDER_Z - FOOT_DEPTH / 2, 'y')
    for (const x of [left, right - width]) mesh.box(x - FOOT_REACH, y0, LADDER_Z - FOOT_DEPTH / 2, x + width + FOOT_REACH, bottom, LADDER_Z + FOOT_DEPTH / 2, stile, id, floor)
  }
}

/** The stiles as loose bodies, for their strips on the floor and decks under and beside them (strips3d.ts). */
export function ladderBodies(ladders: readonly Ladder[]): Body[] {
  return ladders.flatMap(ladder => [-1, 1].map(side => {
    const x0 = side < 0 ? ladder.x - HALF_WIDTH : ladder.x + HALF_WIDTH - STILE, x1 = x0 + STILE
    return { points: [[x0, ladder.top], [x1, ladder.top], [x1, ladder.bottom], [x0, ladder.bottom]] as Vec[], opacity: 1, near: LADDER_Z - STILE_DEPTH / 2, groundOnly: true }
  }))
}
/** The stiles and rungs as outlines standing `PROUD` in front of the wall, for their shadows on it (fields3d.ts). */
export function ladderOutlines(ladders: readonly Ladder[]): Fitting[] {
  const rect = (x0: number, y0: number, x1: number, y1: number): Fitting => [[x0, y0, PROUD], [x1, y0, PROUD], [x1, y1, PROUD], [x0, y1, PROUD]]
  return ladders.flatMap(ladder => {
    const left = ladder.x - HALF_WIDTH, right = ladder.x + HALF_WIDTH
    return [rect(left, ladder.top, left + STILE, ladder.bottom), rect(right - STILE, ladder.top, right, ladder.bottom),
      ...rungRows(ladder).map(row => rect(left + STILE, row, right - STILE, row + RUNG))]
  })
}
