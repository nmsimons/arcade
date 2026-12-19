// Hold Down during a long fall to lead with the hands and roll on landing.
import { HEAD_RADIUS, MIN_KNEE_OPENING, TAU, mixAngle, reflectAthletePose, rotatePose, smooth, solve, transferPose } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import type { Player } from '../characterTypes.ts'
import type { Point } from '../limbPose.ts'
import { TUNING } from '../movementTuning.ts'
import { clearLoosePose, landingPreparation } from './fallPose.ts'
import { locomotionPose } from './locomotionPose.ts'
import { waterPose } from './waterPose.ts'

// Rotate the spine into alignment before transferring the limbs. A straight
// blend from an upright stance to a head-first dive collapses the torso.
function turnInto(from: AthletePose, to: AthletePose, t: number) {
  const angle = (p: AthletePose) => Math.atan2(p.shoulder[1] - p.hip[1], p.shoulder[0] - p.hip[0])
  const turn = mixAngle(angle(from), angle(to), 1) - angle(from)
  const a = rotatePose(from, turn * t, 1, from.hip), b = rotatePose(to, -turn * (1 - t), 1, to.hip)
  const pose = transferPose(a, b, [0, 0], t, [0, 0], 0, true)
  // The roll finishes beyond a full turn; unwind only the remaining chin tuck.
  pose.headTilt = mixAngle(a.headTilt ?? 0, b.headTilt ?? 0, t)
  return pose
}

// The chin comes in toward the knees. Roll over the shoulders and back,
// bringing the boots under the hips before pushing up into the live gait.
function tucked(angle: number) {
  const hip: Point = [0, 0], waist: Point = [-2, -6.2], shoulder: Point = [2, -15.5], head: Point = [9.6, -17.4]
  const arm = (back: boolean) => solve(shoulder, [back ? 14 : 16, -4], 10, 9, -1)
  const leg = (back: boolean): Leg => ({ ...solve(hip, [back ? 2 : 6, 12], 15, 14.5, -1, MIN_KNEE_OPENING),
    footAngle: .45, toeAngle: 0, footFacing: 1, planted: false })
  const pose = rotatePose({ hip, waist, shoulder, head, frontArm: arm(false), backArm: arm(true),
    frontLeg: leg(false), backLeg: leg(true), headTilt: 1.35 }, angle, 1, [5, -4])
  const low = Math.max(pose.head[1] + HEAD_RADIUS + 1, pose.shoulder[1] + 5, pose.hip[1] + 5, pose.waist[1] + 4,
    ...[pose.frontArm, pose.backArm, pose.frontLeg, pose.backLeg].flatMap(limb => [limb.joint[1] + 3, limb.end[1] + 4]))
  return rotatePose(pose, 0, 1, [0, 0], [-5, -low])
}

const CONTACT_ANGLE = Math.PI + 1.48
export function divePose(p: Player, ordinary: () => AthletePose, deferClearance: boolean) {
  const { amount, pitch, roll } = p.dive!
  let pose: AthletePose
  if (roll) {
    const turn = Math.min(1, roll.time / TUNING.rollGetUp)
    const rise = smooth((roll.time - .012) / TUNING.rollGetUp)
    const gait = () => locomotionPose({ ...p, freeFall: null, landing: 0 })
    if (rise === 1) return gait()
    pose = tucked(CONTACT_ANGLE + (TAU + .45 - CONTACT_ANGLE) * (1 - (1 - turn) ** 1.16))
    if (roll.facing !== p.facing) pose = reflectAthletePose(pose)
    pose = rotatePose(pose, p.groundAngle, p.facing)
    if (rise) pose = turnInto(pose, gait(), rise)
  } else {
    // Borrow the swimmer's extended glide without starting a stroke or
    // moving the waterline. Retain that pitch until the live swim takes over.
    pose = waterPose({ ...p, pushing: null, anim: { ...p.anim, swim: null },
      waterMotion: { amount: 1, dive: pitch, phase: 0, effort: 0 } })
    const tuck = p.waterMotion ? 0 : landingPreparation(p, .22)
    if (tuck) pose = turnInto(pose, tucked(CONTACT_ANGLE), tuck)
    if (amount < 1) pose = turnInto(ordinary(), pose, smooth(amount))
    else if (!tuck) return pose
  }
  return deferClearance ? pose : clearLoosePose(p, pose)
}
