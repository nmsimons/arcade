import { rightArmAnimating } from '../armSupport.ts'
import { FOREARM, SHIN, THIGH, UPPER_ARM, mix, reflectAthletePose } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import { ANKLE_FLEX_LIMIT, limbOnBend, limbReach } from '../limbPose.ts'
import type { Limb, Point } from '../limbPose.ts'
import type { Player } from '../characterTypes.ts'
import { MIN_JOINT_OPENING, SOCKET_REACH, reopen, seatHead } from '../athleteLimits.ts'

interface Motion {
  pose: AthletePose
  animation: Player['anim']
  facing: number
  inverted: boolean
  wall: Player['wall']
  x: number
  y: number
  dt: number
}

// Rig units per second. A full arm swing can cross the body in about
// a tenth of a second. The heavier trunk follows a little more slowly.
const LIMB_SPEED = 370
const TRUNK_SPEED = 330
const motion = new WeakMap<Player, Motion>()
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Keep the outgoing pose in its own facing. Only the animation clock advances
 * this sample, never a drawing, shadow or interpolation query. */
export function rememberPose(p: Player, pose: AthletePose, dt: number) {
  motion.set(p, { pose, animation: p.anim, facing: p.facing, inverted: !!p.inverted, wall: p.wall, x: p.x, y: p.y, dt })
}
export function extendPoseStep(p: Player, dt: number) {
  const m = motion.get(p)
  if (m) m.dt += dt
}
export function forgetPose(p: Player) { motion.delete(p) }

// Project a bone swinging through depth, retaining its length even when the
// two silhouettes pass through one another.
function bone(root: Point, target: Point, length: number): [Point, number] {
  const span = distance(root, target)
  return span > length ? [mix(root, target, length / span), 0] : [target, Math.sqrt(length ** 2 - span ** 2)]
}

function follow<T extends Limb>(a: T, b: T, root: Point, upper: number, lower: number, travel: number, fixed: boolean): T {
  const step = Math.max(distance(a.end, b.end), distance(a.joint, b.joint))
  if (step <= travel && root === b.root) return b
  const t = Math.min(1, travel / (step || 1))
  const preferred = mix(a.joint, b.joint, t)
  // A moving hip may need a different bend plane to keep a loaded ankle.
  if (fixed && root !== b.root) {
    const reach = limbReach(root, b.end, upper, lower, 0, MIN_JOINT_OPENING)
    return { ...b, ...limbOnBend(reach, [preferred[0] - root[0] - reach.center[0],
      preferred[1] - root[1] - reach.center[1], (a.jointDepth ?? 0) - reach.center[2]]) }
  }
  const [joint, depth] = bone(root, fixed ? bone(b.end, preferred, lower)[0] : preferred, upper)
  const [end, fold] = bone(joint, fixed ? b.end : mix(a.end, b.end, t), lower)
  // At full extension the projected bend may fail to reach the anchor.
  // Retain the contact solver's bend in that case.
  if (fixed && end !== b.end && distance(end, b.end) > 1e-6) return b
  const jointDepth = (b.jointDepth ?? 0) < 0 ? -depth : depth
  let endDepth = jointDepth + ((b.endDepth ?? 0) < (b.jointDepth ?? 0) ? -fold : fold)
  const min = upper ** 2 + lower ** 2 - 2 * upper * lower * Math.cos(MIN_JOINT_OPENING)
  if (distance(root, end) ** 2 + endDepth ** 2 < min) endDepth = jointDepth + Math.sign(jointDepth || 1) * fold
  const hand: Point | undefined = b.hand && [b.hand[0] + end[0] - b.end[0], b.hand[1] + end[1] - b.end[1]]
  const limb = { ...b, joint, root, end, jointDepth, endDepth, hand }
  return distance(root, end) ** 2 + endDepth ** 2 < min ? reopen(limb) as T : limb
}

export function movingPose(p: Player, pose: AthletePose): AthletePose {
  const m = motion.get(p)
  if (!m || m.animation !== p.anim || p.wall !== m.wall || !!p.inverted !== m.inverted || Math.hypot(p.x - m.x, p.y - m.y) > 80) return pose
  // A swimming robot already has a continuous stroke shared by the body and hand.
  if (p.armAim && p.waterMotion && !p.grounded) return pose
  const from = p.facing === m.facing ? m.pose : reflectAthletePose(m.pose)
  // A rolling landing unfolds into the next stride before an ordinary get-up.
  // Let the rig track that faster arc while still limiting each joint's travel.
  const dt = m.dt * (p.dive?.roll ? 1.55 : 1)
  const span = Math.max(distance(from.hip, pose.hip), distance(from.waist, pose.waist), distance(from.shoulder, pose.shoulder), distance(from.head, pose.head))
  const loaded = !!p.pushing && p.pushing.amount >= 1 && !!p.pushing.palms
  // The slide transfer already fits the whole lower body to the slope.
  // Elsewhere the trunk can ease as far as the planted feet and palms allow.
  const sliding = !!(p.sliding?.active || p.anim.slideEntry)
  let t = sliding ? 1 : Math.min(1, TRUNK_SPEED * dt / span)
  if (t < 1) {
    const hip = mix(from.hip, pose.hip, t), shoulder = mix(from.shoulder, pose.shoulder, t)
    const outOfReach = (leg: Leg) => leg.planted && distance(hip, leg.root) > SOCKET_REACH && distance(hip, leg.end) > THIGH + SHIN - .02
    if (outOfReach(pose.frontLeg) || outOfReach(pose.backLeg)
      || loaded && (distance(shoulder, pose.frontArm.root) > SOCKET_REACH || distance(shoulder, pose.backArm.root) > SOCKET_REACH)) t = 1
  }
  const trunk = t === 1 ? pose : seatHead({ ...pose, hip: mix(from.hip, pose.hip, t), waist: mix(from.waist, pose.waist, t),
    shoulder: mix(from.shoulder, pose.shoulder, t), head: mix(from.head, pose.head, t) })
  const travel = LIMB_SPEED * dt
  const arm = (key: 'frontArm' | 'backArm') => {
    const a = from[key], b = pose[key]
    const equipped = p.heldTool && key === (p.facing < 0 ? 'backArm' : 'frontArm')
    if (loaded || t === 1 && equipped && (!rightArmAnimating(p) || p.heldTool?.presentation?.firing)) return b
    return follow(a, b, t === 1 ? b.root : mix(a.root, b.root, t), UPPER_ARM, FOREARM, travel, false)
  }
  const leg = (key: 'frontLeg' | 'backLeg') => {
    const a = from[key], b = pose[key]
    if (sliding || b.slideContact && t === 1) return b
    // A short step already has a timed swing to its next anchor. Delaying
    // that swing forces the shoe to jump when the motor plants it.
    const stepping = p.grounded && p.anim.footwork?.feet[key === 'frontLeg' ? 0 : 1].settle?.forward
    const stride = p.grounded ? Math.max(travel, Math.abs(p.vx) * m.dt) : travel
    const fixed = b.planted || !!stepping
    const root = t === 1 ? b.root : fixed ? (distance(trunk.hip, b.root) <= SOCKET_REACH ? b.root : trunk.hip) : mix(a.root, b.root, t)
    const leg = follow(a, b, root, THIGH, SHIN, stride, fixed)
    if (leg === b || b.planted || b.slideContact || (leg.rear ?? 0) > .5) return leg
    const shin = Math.atan2(leg.end[1] - leg.joint[1], leg.end[0] - leg.joint[0]) - Math.PI / 2
    const delta = Math.atan2(Math.sin(leg.footAngle - shin), Math.cos(leg.footAngle - shin))
    if (delta * leg.footFacing < -ANKLE_FLEX_LIMIT) leg.footAngle = shin - Math.sign(leg.footFacing) * ANKLE_FLEX_LIMIT
    return leg
  }
  const frontArm = arm('frontArm'), backArm = arm('backArm'), frontLeg = leg('frontLeg'), backLeg = leg('backLeg')
  if (trunk === pose && frontArm === pose.frontArm && backArm === pose.backArm && frontLeg === pose.frontLeg && backLeg === pose.backLeg) return pose
  return { ...trunk, frontArm, backArm, frontLeg, backLeg }
}
