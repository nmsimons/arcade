/**
 * Ladders as hardware (docs/jumping-3d-renderer.md, sections 5 and 8): rails and rungs as solids fixed to the back
 * wall, lit and shadowed as the room's other fittings are. Where a ladder passes a deck, the deck has a passage cut
 * through it at the back, from behind the walking line to the wall, so the deck's front and its walking surface stay
 * whole and the ladder goes up behind them. A robot climbing stands at the ladder, in front of it, so it goes up
 * through the passage behind the deck's front and comes out of the deck's top at the back. The owner, 2026-12-13:
 * "What if we moved ladders to the back wall? ... The player would always be in front and the passage through
 * terrain would be behind the front edge of terrain and the player path," and "the player should be occluded by
 * terrain when climbing a ladder." A ladder throws no shadow of its own on the wall: it belongs to the wall, and any
 * shadow wide enough to see said it stood well clear ("Ladder shadows imply more distance between the ladder and the
 * wall than there is. Maybe no shadows?"). Drawing only: climbing and stepping off at a deck are as today.
 */
import type { Ladder } from '../climbables.ts'
import { PIXEL_TOLERANCE } from '../pixelGrid.ts'
import { faceValues } from './palette3d.ts'
import { WALL_Z, project } from './space.ts'
import type { View3D } from './space.ts'
import type { MeshBuilder } from './meshes.ts'

/**
 * The ladder's middle in the room's depth: on the back wall, standing off it far enough to pass in front of a small or
 * medium pipe and its flanges there (18 off the wall), as Locks' culverts cross its ladders. Against the wall itself
 * the pipes were drawn over the ladders.
 */
export const LADDER_Z = WALL_Z - 24
/**
 * Fixed hardware, not today's thin lattice (whose 3 unit depth was under a pixel on screen): stiles 3 wide and 6 deep,
 * 18 apart overall, and rungs 2.5 high every 14 from the top, as today's are spaced. They were 4, 8, 20 and 3 for a
 * while, in a darker steel; the owner, 2026-12-12: "Ladders are much better but are too dark and heavy now."
 */
const HALF_WIDTH = 9, STILE = 3, STILE_DEPTH = 6, RUNG = 2.5, RUNG_DEPTH = 3, RUNG_STEP = 14
/** The ladder's own 16 wide box, today's: a piece it crosses has a passage cut through it. */
const CORE = 8
/** A foot where a stile meets the floor. */
const FOOT = 2, FOOT_REACH = 1.5, FOOT_DEPTH = 9
/** Where a robot climbing a ladder stands: its plane just in front of the stiles. */
export const CLIMBER_Z = LADDER_Z - STILE_DEPTH / 2 - 3
/**
 * The passage a ladder passes a deck by: the ladder's width and a climbing robot's with a margin, either side of the
 * ladder's middle, and its front, behind a figure, a crate or a ball standing on the play plane over it.
 */
export const PASSAGE_HALF_WIDTH = 14, PASSAGE_FRONT = 44
/** Steel, between today's ladder grey and the darker first pass: the stiles, and the rungs a step lighter. */
const STILE_STEEL = '#788788', RUNG_STEEL = '#869592'

/**
 * A passage cut through the structure at its back: the box `x0..x1` by `y0..y1`, from `front` to the back wall. It is
 * cut only from a piece the ladder itself passes (its 16 wide box, `core` either side of its middle), never from a
 * ledge beside a free-standing ladder.
 */
export interface Passage { x0: number; x1: number; y0: number; y1: number; front: number; core: number }
/** Every ladder's passage, the length of the ladder. */
export const ladderPassages = (ladders: readonly Ladder[]): Passage[] => ladders.map(ladder => ({
  x0: ladder.x - PASSAGE_HALF_WIDTH, x1: ladder.x + PASSAGE_HALF_WIDTH, y0: ladder.top, y1: ladder.bottom, front: PASSAGE_FRONT, core: CORE }))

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

/** What a ladder is fixed to besides the wall: whether it stands on a floor. */
export interface LadderFixings { foot: boolean }

const facesOf = (body: string) => { const v = faceValues(body); return { front: v.body, top: v.top, end: v.end, under: v.under } }
/** One ladder: its stiles, rungs and feet, the stiles' outer edges and every part laid on whole pixels by `seat`. */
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
  // Feet: a plate under each stile on the floor, a little wider and deeper than it.
  if (fixings.foot) {
    const [y0] = seat(bottom - FOOT, bottom, LADDER_Z - FOOT_DEPTH / 2, 'y')
    for (const x of [left, right - width]) mesh.box(x - FOOT_REACH, y0, LADDER_Z - FOOT_DEPTH / 2, x + width + FOOT_REACH, bottom, LADDER_Z + FOOT_DEPTH / 2, stile, id, floor)
  }
}
