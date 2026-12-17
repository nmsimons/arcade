// Wall braces.
import { handGeometry, pushPalmFrame } from '../androidHand.ts'
import { athletePose } from '../athletePose.ts'
import { FOREARM, UPPER_ARM, add, lerp, mix, mixAngle, reachingBend, smooth, solve, solveLeg, solveNear } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import { FOOT_CONTACT, footPoint } from '../footwork.ts'
import { limbOnBend, limbReach } from '../limbPose.ts'
import type { Limb, Point } from '../limbPose.ts'
import { TUNING } from '../movementTuning.ts'
import { gaitPose } from '../gait.ts'
import type { Player } from '../characterTypes.ts'
import { wallBraceSharesSlide } from './slidingPose.ts'

export function wallBraceArm(p: Player, shoulder: Point, limb: Limb, weight: number, y: number, wallX?: number): Limb {
  const brace = p.wallBrace!, slope = brace.normal ? -brace.normal[1] / brace.normal[0] * p.facing : 0
  // The palm meets the brace's face, or the actual face found at its height (see slidingPose).
  const wall = wallX ?? ((brace.wallX - p.x) * p.facing + slope * (p.y + y - (brace.wallY ?? p.y)))
  const contact = smooth(weight), normal: Point = [-1 / Math.hypot(1, slope), slope / Math.hypot(1, slope)]
  const root = add(shoulder, [0, .7]), frame = pushPalmFrame([wall, y], normal), wrist = frame.wrist
  // A cleared airborne elbow can cross the angular branch cut while the
  // torso leans in. Carry its bend around the wrist through depth, rather
  // than reversing the forearm's interpolated rotation halfway to the wall.
  // Prefer the air side with room in depth when the shoulder nears the wrist.
  const target = solveNear({ root, end: wrist, joint: add(root, [normal[0] * 6, 8 + normal[1] * 6]),
    jointDepth: 6, endDepth: 0 }, wrist, UPPER_ARM, FOREARM)
  const end = mix(add(root, [limb.end[0] - limb.root[0], limb.end[1] - limb.root[1]]), target.end, contact)
  const endDepth = (limb.endDepth ?? 0) * (1 - contact) + Math.sin(Math.PI * contact) * 3
  const reach = limbReach(root, end, UPPER_ARM, FOREARM, endDepth)
  const solved = limbOnBend(reach, reachingBend(limb, target, contact, reach.axis, 3))
  const palm = handGeometry(limb)
  return { ...solved, hand: add(solved.end, mix([palm.palm[0] - limb.end[0], palm.palm[1] - limb.end[1]],
    [frame.palm[0] - wrist[0], frame.palm[1] - wrist[1]], contact)),
    handAngle: mixAngle(palm.angle, frame.angle, contact), handOpen: lerp(limb.handOpen ?? 0, 1, contact) }
}

/** Keep the ordinary pushing silhouette, with the legs reaching diagonally to the wall. */
export function wallBracePose(p: Player, free: AthletePose): AthletePose {
  // Feet that touch the ground for a step while the brace still holds, as squeezed between two props, keep the
  // brace drawn rather than flicking out of it and back. A landing lets it go once the contact ends: the feet stand
  // where they land at once, and the body and palms come off the wall as the brace fades, as they do in the air.
  // Dropping the whole brace on the step it lapsed threw the arms twenty units, and back again on a jump from there.
  // A slide landing on its way out of the brace has its own handoff (slideEntry) and lets the brace go at once.
  const standing = p.grounded && !p.wallBrace?.active
  if (standing && (p.sliding || p.anim.slideEntry || !(p.wallBrace?.amount ?? Math.max(...p.wallBrace!.hands)))) return free
  const brace = p.wallBrace!, slope = brace.normal ? -brace.normal[1] / brace.normal[0] * p.facing : 0
  const wallAt = (y: number) => (brace.wallX - p.x) * p.facing + slope * (p.y + y - (brace.wallY ?? p.y))
  const wall = Math.min(wallAt(-43), wallAt(-TUNING.height)), wallAngle = -Math.PI / 2 - Math.atan(slope)
  const amount = smooth(brace.amount ?? Math.max(...brace.hands, ...brace.feet))
  // Use the same body and arm rig as a settled ground push, including its distance
  // from the wall. The physical capsule stays at the collision boundary.
  const pushDistance = 25.5
  const pushing = athletePose({ ...p, x: p.x + p.facing * (wall - pushDistance),
    grounded: true, vx: 0, vy: 0, wallBrace: null, sliding: null, anim: { ...p.anim, footwork: null, gait: gaitPose(0) },
    crouch: 0, crouching: false, reach: 0, landing: 0, groundAngle: 0,
    pushing: { wallX: p.x + p.facing * wall, direction: p.facing, amount: 1, effort: 1 } })
  const offset: Point = [wall - pushDistance, 0]
  const lean = .2
  const towardWall = (point: Point): Point => {
    const x = point[0] - pushing.hip[0], y = point[1] - pushing.hip[1]
    return add(pushing.hip, [x * Math.cos(lean) - y * Math.sin(lean) + offset[0], x * Math.sin(lean) + y * Math.cos(lean)])
  }
  const hip = mix(free.hip, add(pushing.hip, offset), amount), waist = mix(free.waist, towardWall(pushing.waist), amount)
  const shoulder = mix(free.shoulder, towardWall(pushing.shoulder), amount), head = mix(free.head, towardWall(pushing.head), amount)
  const leg = (limb: Leg, weight: number, y: number): Leg => {
    const contact = smooth(weight)
    const target = mix(limb.end, [wallAt(y) - 2.8, y], contact)
    const root = add(hip, [0, 1])
    // A foot standing on the ground keeps the shoe footwork set down; only the knee meets the leaning hip.
    if (standing && contact === 0) { const knee = solve(root, limb.end, 15, 14.5, -1); return { ...limb, root: knee.root, joint: knee.joint, end: knee.end } }
    const desired = lerp(limb.footAngle, wallAngle, contact)
    let result = solveLeg(root, target, desired, false)
    // Use the normal forward knee bend throughout the reach. Let the ankle flex
    // within its usual limits, then place the contacting part of the foot at the wall.
    for (let i = 0; i < 12; i++) {
      const reach = Math.max(...FOOT_CONTACT.map(point => {
        const [x, y] = footPoint(point, result.footAngle, result.toeAngle); return x - slope * y
      }))
      const limit = wallAt(result.end[1]) - reach
      target[0] = Math.min(limit, lerp(limb.end[0], limit, contact))
      result = solveLeg(root, target, desired, false)
    }
    return result
  }
  // Across a narrow gap, feet resting on a separate slipping face, as a ball wedged against the wall, stay on what
  // carries the body (slidingPose) instead of climbing the wall.
  // Feet that have stood on the ground since the brace lapsed, as jumping again from where it set them down, keep
  // off the wall it left while the landing lasts, rather than reaching back up to it for the rest of the fade.
  // A loose prop can interrupt the brace for a single contact tick. Ease the feet down
  // with the remaining brace instead of snapping to the floor and back to the wall.
  const interrupted = standing && p.landing === 1 && p.pushing && p.contacts?.push?.collider.prop
  const stood = brace.active ? 1 : interrupted ? amount : standing ? 0 : 1 - (p.landing ?? 0)
  const footing = stood * (p.sliding && !wallBraceSharesSlide(p) ? 1 - smooth(p.sliding.amount) : 1)
  return { hip, waist, shoulder, head,
    frontArm: wallBraceArm(p, shoulder, free.frontArm, brace.hands[0], -43), backArm: wallBraceArm(p, shoulder, free.backArm, brace.hands[1], -46),
    frontLeg: leg(free.frontLeg, brace.feet[0] * footing, -13), backLeg: leg(free.backLeg, brace.feet[1] * footing, -17) }
}
