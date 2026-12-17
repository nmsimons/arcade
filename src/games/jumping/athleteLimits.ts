// Hard limits on the presented rig (#106). Animation, contacts and clearance
// choose a pose; this is the last step before it is drawn, and it projects any
// pose that left the rig's envelope back inside it. See "Boundaries to preserve"
// in docs/jumping-physics.md.
import { FOREARM, SHIN, solve, THIGH, UPPER_ARM } from './athleteRig.ts'
import type { AthletePose } from './athleteRig.ts'
import type { Limb } from './limbPose.ts'

/** No hinge closes tighter than this. A shin or forearm folded further would pass
 * through its upper bone; it matches the leg solver's deepest supported crouch. */
export const MIN_JOINT_OPENING = Math.PI / 12
/** Bone lengths hold to this; the solvers keep them exact. */
export const BONE_TOLERANCE = .05
/** The head rides its neck: never turned further than this from the torso's
 * line (waist to shoulder), forward or back. Turn poses mirror the whole body,
 * so the limit is the same both ways. */
export const MAX_NECK_ANGLE = 80 * Math.PI / 180
/** Shoulder to head centre. */
export const NECK_LENGTH: readonly [number, number] = [5.5, 9]
/** About half a standing torso's drawn length (10 units). Shorter than this, the torso is foreshortened. */
export const FORESHORTENED_TORSO = 5

type Vec3 = [number, number, number]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const length = (a: Vec3) => Math.hypot(...a)
const points = (limb: Limb): [Vec3, Vec3, Vec3] => [[limb.root[0], limb.root[1], 0],
  [limb.joint[0], limb.joint[1], limb.jointDepth ?? 0], [limb.end[0], limb.end[1], limb.endDepth ?? 0]]

/** The opening at a limb's hinge, in radians, measured in depth as well. */
export function jointOpening(limb: Limb): number {
  const [root, joint, end] = points(limb), upper = sub(root, joint), lower = sub(end, joint)
  const lengths = length(upper) * length(lower)
  return lengths > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, dot(upper, lower) / lengths))) : Math.PI
}
export function boneLengths(limb: Limb): [number, number] {
  const [root, joint, end] = points(limb)
  return [length(sub(joint, root)), length(sub(end, joint))]
}

/** The head's turn from the torso's line, in radians; positive tips it toward local forward. */
export function neckAngle(pose: AthletePose): number {
  const torso = Math.atan2(pose.shoulder[1] - pose.waist[1], pose.shoulder[0] - pose.waist[0])
  const neck = Math.atan2(pose.head[1] - pose.shoulder[1], pose.head[0] - pose.shoulder[0])
  return Math.atan2(Math.sin(neck - torso), Math.cos(neck - torso))
}
/**
 * How far the head may turn from the torso's drawn line. A torso foreshortened toward the camera or a wall,
 * as when a climber seen from behind leans over a ladder's top, no longer shows which way the chest faces:
 * its drawn line shrinks and can flip end for end. The limit opens smoothly from MAX_NECK_ANGLE to any angle
 * as the torso shortens, so the head is never swung across by a line that has lost its meaning.
 */
export function neckTurnLimit(pose: AthletePose): number {
  const t = Math.max(0, Math.min(1, Math.hypot(pose.shoulder[0] - pose.waist[0], pose.shoulder[1] - pose.waist[1]) / FORESHORTENED_TORSO))
  return MAX_NECK_ANGLE + (Math.PI - MAX_NECK_ANGLE) * (1 - t * t * (3 - 2 * t))
}
const neckLength = (pose: AthletePose) => Math.hypot(pose.head[0] - pose.shoulder[0], pose.head[1] - pose.shoulder[1])

/** Every way a pose leaves the rig's envelope; empty for a valid pose. */
export function rigViolations(pose: AthletePose): string[] {
  const problems: string[] = []
  if (!finitePose(pose)) return ['non-finite']
  for (const [name, limb, upper, lower] of [['frontArm', pose.frontArm, UPPER_ARM, FOREARM], ['backArm', pose.backArm, UPPER_ARM, FOREARM],
    ['frontLeg', pose.frontLeg, THIGH, SHIN], ['backLeg', pose.backLeg, THIGH, SHIN]] as const) {
    const [a, b] = boneLengths(limb)
    if (Math.abs(a - upper) > BONE_TOLERANCE || Math.abs(b - lower) > BONE_TOLERANCE) problems.push(`${name} bone length`)
    if (jointOpening(limb) < MIN_JOINT_OPENING - 1e-6) problems.push(`${name} folded`)
  }
  if (Math.abs(neckAngle(pose)) > neckTurnLimit(pose) + 1e-6) problems.push('neck turned')
  const neck = neckLength(pose)
  if (neck < NECK_LENGTH[0] - 1e-6 || neck > NECK_LENGTH[1] + 1e-6) problems.push('neck length')
  return problems
}

/** Reopen a folded hinge about its own bend plane. The root and joint stay put,
 * so the upper bone keeps its place; the hand or foot swings out just far enough. */
export function reopen(limb: Limb): Limb {
  const opening = jointOpening(limb)
  if (opening >= MIN_JOINT_OPENING) return limb
  const [root, joint, end] = points(limb), upper = sub(root, joint), lower = sub(end, joint)
  const lowerLength = length(lower), axis = upper.map(n => n / (length(upper) || 1)) as Vec3
  // The lower bone's direction away from the upper bone, in their shared plane.
  let away = sub(lower, axis.map(n => n * dot(lower, axis)) as Vec3)
  if (length(away) < 1e-6) away = [-axis[1], axis[0], 0] // Fully folded: open within the picture plane.
  const across = away.map(n => n / length(away)) as Vec3
  const next = axis.map((n, i) => joint[i] + lowerLength * (Math.cos(MIN_JOINT_OPENING) * n + Math.sin(MIN_JOINT_OPENING) * across[i])) as Vec3
  const shift: [number, number] = [next[0] - end[0], next[1] - end[1]]
  return { ...limb, end: [next[0], next[1]], ...(limb.endDepth !== undefined || next[2] ? { endDepth: next[2] } : {}),
    ...(limb.hand ? { hand: [limb.hand[0] + shift[0], limb.hand[1] + shift[1]] as [number, number] } : {}) }
}

/** Swing the head about the shoulder back inside the neck's range, at a neck length within its own. */
export function seatHead(pose: AthletePose): AthletePose {
  const angle = neckAngle(pose), neck = neckLength(pose), limit = neckTurnLimit(pose)
  const turned = Math.abs(angle) > limit, length = Math.max(NECK_LENGTH[0], Math.min(NECK_LENGTH[1], neck))
  if (!turned && length === neck) return pose
  const torso = Math.atan2(pose.shoulder[1] - pose.waist[1], pose.shoulder[0] - pose.waist[0])
  const direction = turned ? torso + Math.sign(angle) * limit : Math.atan2(pose.head[1] - pose.shoulder[1], pose.head[0] - pose.shoulder[0])
  return { ...pose, head: [pose.shoulder[0] + Math.cos(direction) * length, pose.shoulder[1] + Math.sin(direction) * length] }
}

function finitePose(pose: AthletePose): boolean {
  const check = (value: unknown): boolean => typeof value === 'number' ? Number.isFinite(value)
    : Array.isArray(value) ? value.every(check) : value && typeof value === 'object' ? Object.values(value).every(check) : true
  return check(pose)
}

/** A standing trunk, hip to waist and waist to shoulder. A pose may bend it or shorten it (a crouch, a turn toward the
 * camera), and the established poses draw it a little long as the body reaches (a working push, a climb seen from
 * behind, a hang): by `TRUNK_SLACK` at most, a sixth of its length, measured over every pose the suite draws. Nothing
 * draws it longer. */
export const TRUNK_LENGTHS: readonly [number, number] = [6.5, 10.1]
export const TRUNK_SLACK = 2.8
/** The slack a bone is allowed before it counts as stretched, and a trunk that is held to its own length. */
export const STRETCH_TOLERANCE = .4
/** An arm's root stays this near the shoulder (a back seen square on has them this far apart), and a leg's this near
 * the hip. */
export const SOCKET_REACH = 4.3

type Point = [number, number]
const span = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1])
/** `to`, brought in along its line from `from` to at most `reach` away. */
const within = (from: readonly [number, number], to: readonly [number, number], reach: number): Point => {
  const distance = span(from, to)
  return distance <= reach ? [to[0], to[1]] : [from[0] + (to[0] - from[0]) * reach / distance, from[1] + (to[1] - from[1]) * reach / distance]
}

/** A trunk no longer than the body's own: the shoulder comes back toward the hip along the trunk's line, the waist
 * stays between them, and the head rides the shoulder. The hip, where the legs carry the body, stays put. */
export function unstretchedTrunk<T extends Pick<AthletePose, 'hip' | 'waist' | 'shoulder' | 'head'>>(trunk: T, slack = TRUNK_SLACK): T {
  const [lower, upper] = [TRUNK_LENGTHS[0] + slack, TRUNK_LENGTHS[1] + slack]
  // The slack is the whole trunk's, not each half's over again.
  const whole = lower + upper - slack
  if (span(trunk.hip, trunk.shoulder) <= whole && span(trunk.hip, trunk.waist) <= lower && span(trunk.waist, trunk.shoulder) <= upper) return trunk
  const shoulder = within(trunk.hip, trunk.shoulder, whole)
  let waist: Point = [trunk.waist[0], trunk.waist[1]]
  for (let i = 0; i < 4; i++) waist = within(shoulder, within(trunk.hip, waist, lower), upper)
  // Hip, waist and shoulder in one straight line at full length: the waist sits on it.
  if (span(trunk.hip, waist) > lower + 1e-6) waist = within(trunk.hip, shoulder, lower)
  const shift: Point = [shoulder[0] - trunk.shoulder[0], shoulder[1] - trunk.shoulder[1]]
  return { ...trunk, waist, shoulder, head: [trunk.head[0] + shift[0], trunk.head[1] + shift[1]] }
}

/** Keep a reach adjustment attached to the shoulder or hip. */
export function withinSocket(socket: readonly [number, number], root: Point) {
  return within(socket, root, SOCKET_REACH)
}

/** A limb on its socket with bones of their own length: its root within reach of `socket`, and a hand or foot the
 * bones cannot reach left short of where it was asked to be. Limbs turned in depth keep their solved shape. */
function unstretchedLimb<T extends Limb>(limb: T, socket: readonly [number, number], upper: number, lower: number): T {
  const root = withinSocket(socket, limb.root), moved = root[0] !== limb.root[0] || root[1] !== limb.root[1]
  const [a, b] = boneLengths(limb)
  if (!moved && a <= upper + STRETCH_TOLERANCE && b <= lower + STRETCH_TOLERANCE) return limb
  const hand = (end: readonly [number, number]) => limb.hand ? { hand: [limb.hand[0] + end[0] - limb.end[0], limb.hand[1] + end[1] - limb.end[1]] as Point } : {}
  if (limb.jointDepth || limb.endDepth) {
    // Carried whole to its socket, then each bone drawn in to its length.
    const scale = Math.min(1, upper / (a || 1)), next = Math.min(1, lower / (b || 1))
    const joint: Point = [root[0] + (limb.joint[0] - limb.root[0]) * scale, root[1] + (limb.joint[1] - limb.root[1]) * scale]
    const end: Point = [joint[0] + (limb.end[0] - limb.joint[0]) * next, joint[1] + (limb.end[1] - limb.joint[1]) * next]
    return { ...limb, root, joint, end, jointDepth: (limb.jointDepth ?? 0) * scale,
      endDepth: (limb.jointDepth ?? 0) * scale + ((limb.endDepth ?? 0) - (limb.jointDepth ?? 0)) * next, ...hand(end) }
  }
  // Solved again from the socket to the same hand or foot, bending the way it bent.
  const side = (limb.end[0] - limb.root[0]) * (limb.joint[1] - limb.root[1]) - (limb.end[1] - limb.root[1]) * (limb.joint[0] - limb.root[0])
  const solved = solve(root, limb.end, upper, lower, side < 0 ? -1 : 1)
  return { ...limb, root, joint: solved.joint, end: solved.end, ...hand(solved.end) }
}

let stretches = 0
/** Poses that had a stretched trunk or limb drawn back in since the module loaded; tests read it. */
export const rigStretchCorrections = () => stretches
/**
 * The last word on a drawn pose: nothing in it is longer than the body it belongs to. A pose that asks a hand to be
 * further off than the arm, shoulders and trunk can put it gets a hand that falls short, never a longer body. Every
 * pose is built to stay inside this; this is what makes it impossible to see otherwise.
 */
export function unstretched(pose: AthletePose): AthletePose {
  const trunk = unstretchedTrunk(pose)
  const limbs = [unstretchedLimb(pose.frontArm, trunk.shoulder, UPPER_ARM, FOREARM), unstretchedLimb(pose.backArm, trunk.shoulder, UPPER_ARM, FOREARM),
    unstretchedLimb(pose.frontLeg, trunk.hip, THIGH, SHIN), unstretchedLimb(pose.backLeg, trunk.hip, THIGH, SHIN)] as const
  if (trunk === pose && limbs[0] === pose.frontArm && limbs[1] === pose.backArm && limbs[2] === pose.frontLeg && limbs[3] === pose.backLeg) return pose
  stretches++
  return { ...trunk, frontArm: limbs[0], backArm: limbs[1], frontLeg: limbs[2], backLeg: limbs[3] }
}
/** How far past its limits the longest part of a pose is drawn: 0 for a body inside them. `slack` is the trunk's
 * allowance: `STRETCH_TOLERANCE` asks for a trunk at its own length. */
export function rigStretch(pose: AthletePose, slack = TRUNK_SLACK): number {
  const limbs = [[pose.frontArm, pose.shoulder, UPPER_ARM, FOREARM], [pose.backArm, pose.shoulder, UPPER_ARM, FOREARM],
    [pose.frontLeg, pose.hip, THIGH, SHIN], [pose.backLeg, pose.hip, THIGH, SHIN]] as const
  return Math.max(0, span(pose.hip, pose.waist) - TRUNK_LENGTHS[0] - slack, span(pose.waist, pose.shoulder) - TRUNK_LENGTHS[1] - slack,
    span(pose.hip, pose.shoulder) - TRUNK_LENGTHS[0] - TRUNK_LENGTHS[1] - slack, span(pose.shoulder, pose.head) - NECK_LENGTH[1],
    ...limbs.flatMap(([limb, socket, upper, lower]) => { const [a, b] = boneLengths(limb)
      return [a - upper - STRETCH_TOLERANCE, b - lower - STRETCH_TOLERANCE, span(socket, limb.root) - SOCKET_REACH] }))
}

let corrections = 0
/** Poses the limits had to correct since the module loaded; diagnostics and tests read it. */
export const rigLimitCorrections = () => corrections

const lastValid = new WeakMap<object, AthletePose>()
/**
 * The pose as drawn: inside the rig's envelope. A folded knee or elbow reopens
 * to the minimum, and a head turned or stretched off its neck swings back onto
 * it; a pose with a non-finite value is replaced by the actor's last valid pose,
 * so a numerical failure can never reach the screen.
 */
export function withinRigLimits(actor: object, pose: AthletePose): AthletePose {
  if (!finitePose(pose)) {
    corrections++
    return lastValid.get(actor) ?? pose
  }
  const limbs = [pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg].map(reopen)
  const seated = seatHead(pose)
  const changed = seated !== pose || limbs.some((limb, i) => limb !== [pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg][i])
  const valid = changed ? { ...seated, frontArm: limbs[0], backArm: limbs[1], frontLeg: { ...pose.frontLeg, ...limbs[2] }, backLeg: { ...pose.backLeg, ...limbs[3] } } : pose
  if (changed) corrections++
  lastValid.set(actor, valid)
  return valid
}
