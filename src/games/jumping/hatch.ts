import { climbRoot, findClimbable } from './climbables.ts'
import type { Ladder } from './climbables.ts'
import { NEUTRAL_INPUT, STEP, stepPlayer } from './model.ts'
import type { Platform, Player } from './model.ts'

/**
 * Hatches: a way out through the ceiling at the top of a ladder, and an entrance that climbs up out of the floor.
 * Both are the ordinary ladder climb: the robot climbs a ladder through the hatch (ladders pass through terrain),
 * and the floor entrance ends with the ladder's pull-up onto the deck. The same hinged lid stays open on both
 * sides of the transition.
 */
export const HATCH_WIDTH = 40
/** Four more rungs in the cutaway above a ceiling hatch, in step with the ladder below it. */
export const HATCH_RISE = 4 * 14
export const SHAFT_COLOR = '#354348'
export const visibleLadder = (ladder: Ladder): Ladder =>
  ladder.hatch ? { ...ladder, top: ladder.top - HATCH_RISE } : ladder
/** The entrance climbs from this far below the sill, its head out of sight under the floor. */
const SHAFT_DEPTH = 100
/** The part of the entrance ladder visible below the deck. */
export const FLOOR_SHAFT_DEPTH = 40
// Reach the pull, swing the lid up, then climb through the opening at the usual ladder cadence.
const REACH_SECONDS = .08
const SWING_SECONDS = .32
const CLIMB_START = REACH_SECONDS + SWING_SECONDS
const CLIMB_SECONDS = 1.2
const CLEAR_DISTANCE = -70 - HATCH_RISE
export const HATCH_EXIT_SECONDS = CLIMB_START + CLIMB_SECONDS
const CLIMB_LIMIT = 4

/** The short ladder under a floor hatch, from its sill down. */
export const shaftLadder = ({ x, y }: { x: number; y: number }): Ladder => ({ x, top: y, bottom: y + SHAFT_DEPTH + 60, platform: -1, side: 1 })
export function floorHatchLadder(entrance: { x: number; y: number }): Ladder {
  return { ...shaftLadder(entrance), bottom: entrance.y + FLOOR_SHAFT_DEPTH }
}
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
/** Continue the ladder stroke through the ceiling, on the same clock as the lid. */
export function climbThroughHatch(p: Player, exit: HatchExit, elapsed: number) {
  const c = p.climbing
  if (!c) return
  const progress = Math.max(0, Math.min(1, (elapsed - CLIMB_START) / CLIMB_SECONDS))
  // Finish the reaching stroke at the pull and brace on the top rung as the lid swings up.
  const reach = exit.distance + (15 - exit.distance) * ease(elapsed / REACH_SECONDS)
  const grip = reach - 1.5 * ease((elapsed - REACH_SECONDS) / .09)
  c.distance = grip + (CLEAR_DISTANCE - grip) * progress
  ;[p.x, p.y] = climbRoot(c, p.facing)
}
/** The lid stays upright through the level transition and the climb onto the deck above. */
export const ceilingHatchOpening = (elapsed: number) => ease((elapsed - REACH_SECONDS) / SWING_SECONDS)

export function drawFloorHatch(ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number }) {
  drawHingedLid(ctx, x, y, 1)
}

/** The walking surface crosses in front of the open shaft. */
export function drawHatchSill(ctx: CanvasRenderingContext2D, { x, top }: Ladder) {
  ctx.fillStyle = '#68777a'; ctx.fillRect(x - HATCH_WIDTH / 2 - 5, top, HATCH_WIDTH + 10, 4)
  ctx.fillStyle = '#93a3a1'; ctx.fillRect(x - HATCH_WIDTH / 2 - 5, top, HATCH_WIDTH + 10, 1)
}

/** Let the last rungs and the approaching climber emerge from the shade below the deck. */
export function drawShaftShade(ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number }) {
  ctx.save()
  ctx.fillStyle = SHAFT_COLOR
  for (let i = 0; i < 10; i++) {
    ctx.globalAlpha = ((10 - i) / 10) ** 2
    ctx.fillRect(x - HATCH_WIDTH / 2, y + FLOOR_SHAFT_DEPTH - 2 * (i + 1), HATCH_WIDTH, 2)
  }
  ctx.restore()
}

export function drawCeilingHatch(ctx: CanvasRenderingContext2D, { x, top }: Pick<Ladder, 'x' | 'top'>, opening = 0) {
  ctx.fillStyle = '#68777a'
  ctx.fillRect(x - HATCH_WIDTH / 2 - 5, top - 12, 5, 17)
  ctx.fillRect(x + HATCH_WIDTH / 2, top - 12, 5, 17)
  drawHingedLid(ctx, x, top, opening)
}

/** A steel lid hinged at the right jamb. Its pull is bolted to the underside and follows the same arc. */
function drawHingedLid(ctx: CanvasRenderingContext2D, x: number, top: number, opening: number) {
  const half = HATCH_WIDTH / 2
  ctx.save()
  ctx.translate(x + half, top)
  ctx.save()
  ctx.rotate(opening * Math.PI / 2)
  ctx.fillStyle = '#869592'; ctx.fillRect(-HATCH_WIDTH, -10, HATCH_WIDTH, 10)
  ctx.fillStyle = '#495657'; ctx.fillRect(-HATCH_WIDTH, -3, HATCH_WIDTH, 3)
  ctx.fillStyle = '#edbf58'
  ctx.fillRect(-half - 7, -2, 3, 5)
  ctx.fillRect(-half + 4, -2, 3, 5)
  ctx.fillRect(-half - 7, 2, 14, 3)
  ctx.restore()
  ctx.fillStyle = '#394648'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 2 * Math.PI); ctx.fill()
  ctx.fillStyle = '#a0afab'; ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, 2 * Math.PI); ctx.fill()
  ctx.restore()
}
