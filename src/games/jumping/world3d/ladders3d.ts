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
import { project } from './space.ts'
import type { View3D } from './space.ts'
import type { MeshBuilder } from './meshes.ts'

/** The ladder's middle in the room's depth: in front of the walking line, behind the cut. */
export const LADDER_Z = -26
/** Today's ladder: 16 wide, its rails 2.5, its rungs 2 high every 14 from the top. */
const HALF_WIDTH = 8, RAIL = 2.5, RUNG = 2, RUNG_STEP = 14
/** Each rail's depth, and each rung's, a round bar's. */
const RAIL_DEPTH = 3, RUNG_DEPTH = 2
/** Where a robot climbing a ladder stands: its plane just in front of the rails. */
export const CLIMBER_Z = LADDER_Z - RAIL_DEPTH / 2 - 4
/** The slot a ladder passes a deck by: either side of the ladder's middle, and its back, behind the climber and the
 * ladder and in front of a figure on the play plane (12 either side of it). */
export const SLOT_HALF_WIDTH = 14, SLOT_BACK = -17
/** Today's ladder grey. */
const LADDER_GREY = '#87958b'

/**
 * A slot cut into the structure from its front: the box `x0..x1` by `y0..y1`, from the cut back to `back`. It is cut
 * only from a piece the ladder itself passes (its 16 wide box, `core` either side of its middle), never from a ledge
 * beside a free-standing ladder.
 */
export interface Slot { x0: number; x1: number; y0: number; y1: number; back: number; core: number }
/** Every ladder's slot, the length of the ladder. */
export const ladderSlots = (ladders: readonly Ladder[]): Slot[] => ladders.map(ladder => ({
  x0: ladder.x - SLOT_HALF_WIDTH, x1: ladder.x + SLOT_HALF_WIDTH, y0: ladder.top, y1: ladder.bottom, back: SLOT_BACK, core: HALF_WIDTH }))

/** The rungs' rows, as today's: the top rung on the rails' top, then every 14 down to the bottom. */
export function rungRows(ladder: Pick<Ladder, 'top' | 'bottom'>) {
  const rows = [ladder.top]
  for (let y = ladder.top + RUNG_STEP; y <= ladder.bottom; y += RUNG_STEP) rows.push(y)
  return rows
}

/**
 * Lays a span along one axis (`x` or `y`) of a face at depth `z` onto whole canvas pixels where the camera stands:
 * its size rounded (at least one pixel), its middle kept, as today's ladder is laid out (pixelGrid.ts). Without it
 * the 2 unit rungs came out 3 and 2 pixels tall in turn and changed as the camera moved.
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

/** One ladder's rails and rungs, the rails' outer edges and each rung laid on whole pixels by `seat`. */
export function ladderSolid(mesh: MeshBuilder, ladder: Ladder, id: number, floor = 0, seat: Seat = unseated) {
  const v = faceValues(LADDER_GREY), faces = { front: v.body, top: v.top, end: v.end, under: v.under }
  const rail0 = LADDER_Z - RAIL_DEPTH / 2, rail1 = LADDER_Z + RAIL_DEPTH / 2, rung0 = LADDER_Z - RUNG_DEPTH / 2, rung1 = LADDER_Z + RUNG_DEPTH / 2
  // As today's: the outer edges seated once, and both rails and every rung inside them.
  const [left, right] = seat(ladder.x - HALF_WIDTH, ladder.x + HALF_WIDTH, rail0, 'x')
  const rail = seat(left, left + RAIL, rail0, 'x')[1] - seat(left, left + RAIL, rail0, 'x')[0]
  const [top] = seat(ladder.top, ladder.top + RUNG, rung0, 'y'), bottom = ladder.bottom
  mesh.box(left, top, rail0, left + rail, bottom, rail1, faces, id, floor)
  mesh.box(right - rail, top, rail0, right, bottom, rail1, faces, id, floor)
  for (const row of rungRows(ladder)) {
    const [y0, y1] = seat(row, row + RUNG, rung0, 'y')
    mesh.box(left + rail, y0, rung0, right - rail, y1, rung1, faces, id, floor)
  }
}
