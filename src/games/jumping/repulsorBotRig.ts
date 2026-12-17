import type { RobotState } from './challenge.ts'
import { bodySize } from './sizeFrame.ts'
import { AWAKENING_SECONDS, awakeningProgress, entranceVisibility } from './goal.ts'
import type { Player } from './model.ts'
import type { AndroidBuild, AthletePose } from './athleteRig.ts'
import { awakeningPose, collapsedPose, presentedAthletePose } from './athletePose.ts'
import { wallFrameAngle } from './wallFrame.ts'

/** Rbot is this many times the player's size: its body, reach and rig, stepped and posed in a scaled frame (sizeFrame.ts). */
export const REPULSOR_BOT_SIZE = 1.35

/**
 * Rbot's build (AndroidBuild), every part set for itself over the player's solved rig. Each sizes its part across its
 * own bone or axis, so the joints, reach, planted feet and palms stay where the rig puts them (and where the physics
 * body is) in any pose or frame: standing, swimming, floating or on a wall.
 */
export const REPULSOR_BOT_BUILD: AndroidBuild = {
  /** A dark frame a little heavier than the player's. */
  boneWidth: 1.15,
  /** A compact helmet, a little broader than tall: small against the body. */
  headScale: .72, headWidth: 1.12,
  /** A slim upper body in profile, hardly deeper than the player's: the mass sits low, in the legs. */
  chestScale: 1.05, waistScale: 1, collarRise: .7, waistInset: 0,
  /** Slim shoulders, gauntlets that house the repulsors, and big hands to fire them from (1.25 of the player's 125% hand). */
  upperArmScale: 1.05, forearmScale: 1.5, handScale: 1.25,
  /** Lower legs that widen from a slim knee down into the boots. */
  thighScale: 1.265, shinScale: 1.15, calfScale: 2.415,
  /** Boots that are the shins carried on into the feet: the heel continues the back of the shin, the instep rises
   * into its front, and a low, rounded toe reaches a little past it. */
  footScale: 1, footHeight: 1, boot: true,
}
/** The helmet sits this far down its neck, between the shoulders. */
const HEAD_DROP = 2.35

/** The height Rbot sights and aims from, above its feet, at the player's size. */
const CHEST = 42
export const repulsorBotChestY = (robot: Pick<RobotState, 'y' | 'actor'>) => robot.y - CHEST * (robot.actor ? bodySize(robot.actor) : 1)
const smooth = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t) }

/** Where a point in Rbot's own pose units lands in the world: its size, facing and flip, turned into its wall frame. */
export function repulsorBotPoint(actor: Player, [x, y]: readonly [number, number]): [number, number] {
  const size = bodySize(actor), [dx, dy] = repulsorBotTurn(actor, [x * actor.facing * size, y * (actor.inverted ? -1 : 1) * size])
  return [actor.x + dx, actor.y + dy]
}
/** A world-axis vector of Rbot's standing frame, turned into its wall frame. */
export function repulsorBotTurn(actor: Pick<Player, 'wall'>, [x, y]: readonly [number, number]): [number, number] {
  const angle = wallFrameAngle(actor.wall), c = Math.cos(angle), s = Math.sin(angle)
  return [x * c - y * s, x * s + y * c]
}

/** Half the depth of Rbot's drawn trunk and limbs where a palm rests on them, in its own units. */
const BODY_HALF = 4
/** How far the helmet stands past its middle along the neck, in its own units. */
const HELMET_REACH = 5

/**
 * Where a hand at world height `y`, coming the way of `direction`, meets Rbot as it is drawn: the near side of its
 * trunk, helmet or legs in the pose it is shown in, or nothing where no part of it is at that height. Its hull is a
 * standing column whatever it is doing: slumped, leaning back off a shove or down on the floor, the hull's face is air.
 */
export function repulsorBotFace(robot: RobotState, direction: number, y: number): number | undefined {
  const { actor, pose } = repulsorBotPresentation(robot), half = BODY_HALF * bodySize(actor)
  const neck = Math.hypot(pose.head[0] - pose.shoulder[0], pose.head[1] - pose.shoulder[1]) || 1
  const crown: [number, number] = [pose.head[0] + (pose.head[0] - pose.shoulder[0]) / neck * HELMET_REACH, pose.head[1] + (pose.head[1] - pose.shoulder[1]) / neck * HELMET_REACH]
  const bones: (readonly [number, number])[][] = [[pose.hip, pose.waist], [pose.waist, pose.shoulder], [pose.shoulder, crown],
    ...[pose.frontLeg, pose.backLeg].flatMap(leg => [[pose.hip, leg.root], [leg.root, leg.joint], [leg.joint, leg.end]])]
  let face: number | undefined
  for (const [from, to] of bones) {
    const [ax, ay] = repulsorBotPoint(actor, from), [bx, by] = repulsorBotPoint(actor, to)
    if ((y - ay) * (y - by) > 0) continue
    const x = Math.abs(by - ay) < 1e-6 ? (direction > 0 ? Math.min(ax, bx) : Math.max(ax, bx)) : ax + (bx - ax) * (y - ay) / (by - ay)
    const near = x - direction * half
    if (face === undefined || (near - face) * direction < 0) face = near
  }
  return face
}

/** Artwork and shadow geometry must use the same entrance or waking actor. */
export function repulsorBotPresentation(robot: Pick<RobotState, 'actor' | 'entrance' | 'awakening' | 'collapse' | 'limp'>) {
  const actor = robot.entrance?.player ?? robot.actor!
  const base = robot.awakening && robot.awakening.elapsed < AWAKENING_SECONDS ? awakeningPose(actor, awakeningProgress(robot.awakening.elapsed))
    : robot.collapse ? collapsedPose(actor, smooth(robot.collapse), robot.limp) : undefined
  return { actor, opacity: robot.entrance ? entranceVisibility(robot.entrance.elapsed) : 1, pose: repulsorBotPose(actor, base) }
}

/** The solved pose with Rbot's build. Only the helmet moves, down its neck; every other joint is the rig's own. */
export function repulsorBotPose(actor: Player, pose: AthletePose = presentedAthletePose(actor)): AthletePose {
  const dx = pose.head[0] - pose.shoulder[0], dy = pose.head[1] - pose.shoulder[1], length = Math.hypot(dx, dy) || 1
  return { ...pose, ...REPULSOR_BOT_BUILD, head: [pose.head[0] - dx / length * HEAD_DROP, pose.head[1] - dy / length * HEAD_DROP] }
}
