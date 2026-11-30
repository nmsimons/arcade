import { climbRoot, findClimbable } from './climbables.ts'
import type { Ladder } from './climbables.ts'
import { NEUTRAL_INPUT, STEP, stepPlayer } from './model.ts'
import type { Platform, Player } from './model.ts'

/**
 * Hatches: a way out through the ceiling at the top of a ladder, and an entrance that climbs up out of the floor.
 * Both are the ordinary ladder climb: the robot climbs a ladder through the hatch (ladders pass through terrain),
 * and the floor entrance ends with the ladder's pull-up onto the deck. The artwork is flat fills only: a steel
 * lid that slides aside over a dark opening.
 */
export const HATCH_WIDTH = 40
/** The entrance climbs from this far below the sill, its head out of sight under the floor. */
const SHAFT_DEPTH = 100
const LID_OPEN_SECONDS = .2
/** Once the robot is out, the lid slides shut as an entrance door closes. */
export const HATCH_CLOSE_SECONDS = .3
/** Leaving through a ceiling hatch climbs on until the feet are this far up the ladder's grip, above its top. */
const CLEAR_DISTANCE = -70
const CLIMB_LIMIT = 4

/** The short ladder under a floor hatch, from its sill down. */
export const shaftLadder = ({ x, y }: { x: number; y: number }): Ladder => ({ x, top: y, bottom: y + SHAFT_DEPTH + 60, platform: -1, side: 1 })
/** The robot on the shaft ladder below the sill, already holding on. */
export function shaftClimber(player: Player, ladder: Ladder): Player | null {
  const actor = structuredClone(player)
  Object.assign(actor, { x: ladder.x, y: ladder.top + SHAFT_DEPTH, vx: 0, vy: 0, grounded: false })
  const climb = findClimbable(actor, { ladders: [ladder], ropes: [] })
  if (!climb) return null
  climb.time = .16; actor.climbing = climb
  ;[actor.x, actor.y] = climbRoot(climb, actor.facing)
  return actor
}
/** One step of the climb out: Up held on the shaft ladder, then its pull-up onto the floor. */
export const climbOutStep = (actor: Player, ladder: Ladder, platforms: readonly Platform[]) =>
  stepPlayer(actor, { ...NEUTRAL_INPUT, climb: true }, STEP, platforms, { ladders: [ladder], ropes: [] })
const standing = (p: Player) => p.grounded && !p.climbing && !p.mantle

/**
 * How long climbing out of a floor hatch at `entrance` takes, found by climbing it. Null where the climb does not
 * end standing at the entrance: the floor there is not a deck the ladder's pull-up reaches.
 */
export function hatchClimbSeconds(player: Player, entrance: { x: number; y: number }, platforms: readonly Platform[]) {
  const ladder = shaftLadder(entrance), actor = shaftClimber(player, ladder)
  if (!actor) return null
  for (let frame = 1; frame <= CLIMB_LIMIT / STEP; frame++) {
    climbOutStep(actor, ladder, platforms)
    if (standing(actor)) return Math.abs(actor.x - entrance.x) < .5 && Math.abs(actor.y - entrance.y) < .5 ? frame * STEP : null
  }
  return null
}

const ease = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t) }
/** How far a floor hatch's lid has slid open during the climb out, then shut behind the robot. */
export const floorHatchOpening = (elapsed: number, climbSeconds: number) =>
  elapsed < climbSeconds ? ease(elapsed / LID_OPEN_SECONDS) : 1 - ease((elapsed - climbSeconds) / HATCH_CLOSE_SECONDS)

/**
 * The ceiling hatch Up would climb through now: the robot is on a hatch ladder at the top of its climb. The index
 * is the ladder's in the level.
 */
export function hatchOverhead(p: Player): number | null {
  const c = p.climbing
  return c?.ladder?.hatch && c.time >= .16 && c.distance <= 18.5 ? c.index : null
}
/** Leaving through a ceiling hatch: from where the climb began, how far it has risen. */
export interface HatchExit { ladder: number; fromY: number; distance: number }
export const hatchExit = (p: Player, ladder: number): HatchExit => ({ ladder, fromY: p.y, distance: p.climbing?.distance ?? 18 })
/** The robot climbs on up the ladder, through the hatch and out of sight. `progress` runs from 0 to 1. */
export function climbThroughHatch(p: Player, exit: HatchExit, progress: number) {
  const c = p.climbing
  if (!c) return
  c.distance = exit.distance + (CLEAR_DISTANCE - exit.distance) * Math.max(0, Math.min(1, progress))
  ;[p.x, p.y] = climbRoot(c, p.facing)
}
export const ceilingHatchOpening = (elapsed: number) => ease(elapsed / LID_OPEN_SECONDS)

/** A dark opening (`holeY`, `holeH` tall), with the lid whose top face is at `lidY` slid `opening` of its width aside. */
function drawLid(ctx: CanvasRenderingContext2D, x: number, opening: number, lidY: number, holeY: number, holeH: number) {
  const left = x - HATCH_WIDTH / 2, slide = HATCH_WIDTH * opening
  if (opening > 0) { ctx.fillStyle = '#101614'; ctx.fillRect(left, holeY, HATCH_WIDTH, holeH) }
  if (opening >= 1) return
  ctx.save(); ctx.beginPath(); ctx.rect(left, lidY - 1, HATCH_WIDTH, 7); ctx.clip()
  ctx.fillStyle = '#5f6b68'; ctx.fillRect(left - slide, lidY, HATCH_WIDTH, 5)
  // The grip slot slides with the lid.
  ctx.fillStyle = '#3c4543'; ctx.fillRect(x - 5 - slide, lidY + 1.5, 10, 2)
  ctx.restore()
}
/** A floor hatch at a sill: the lid lies flush in the floor and slides aside over the shaft. */
export function drawFloorHatch(ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number }, opening = 0) {
  drawLid(ctx, x, opening, y, y, 12)
}
/** A ceiling hatch at a ladder's top: the lid is set in the ceiling and slides aside over the way up. */
export function drawCeilingHatch(ctx: CanvasRenderingContext2D, ladder: Pick<Ladder, 'x' | 'top'>, opening = 0) {
  drawLid(ctx, ladder.x, opening, ladder.top - 5, ladder.top - 12, 12)
}
