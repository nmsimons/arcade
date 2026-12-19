// Pose queries: the per-render pose cache, mode dispatch and the final arm, shove and ankle passes.
import { inWallFrame } from './wallFrame.ts'
import { rightArmAnimating, rightArmFighting, rightArmSupporting } from './armSupport.ts'
import { ankleSkin, bodyIntrusion, clearLimb, limbClearance } from './athleteClearance.ts'
import { FOREARM, HEAD_RADIUS, SHIN, THIGH, UPPER_ARM, add, armPose, clamp, lerp, mix, mixAngle, reflectAthletePose, rotatePose, smooth, solve, solveNear, solveRear, transferPose } from './athleteRig.ts'
import type { AthletePose, Leg } from './athleteRig.ts'
import { footPoint, soleContact } from './footwork.ts'
import { lineBlocked, pointInside, withTerrainQueries } from './geometry.ts'
import { mirrorPlatform, mirrorPlayerState } from './gravityFrame.ts'
import { bodySize, inSizeFrame } from './sizeFrame.ts'
import { BACK_WRIST, FRONT_WRIST, LEDGE_CLIMB_TIME } from './ledge.ts'
import type { LimpBody } from './repulsorCollapse.ts'
import { ANKLE_FLEX_LIMIT, limbOnBend, limbReach, openAnkle } from './limbPose.ts'
import type { Limb, Point } from './limbPose.ts'
import { climbingAimArm, climbingPose } from './poses/climbingPose.ts'
import { movingPose } from './poses/poseMotion.ts'
import { divePose } from './poses/divePose.ts'
import { fallPose } from './poses/fallPose.ts'
import { ledgePose, prepareReturningStepPose } from './poses/ledgePose.ts'
import { locomotionPose } from './poses/locomotionPose.ts'
import { impactRagdollPose } from './poses/ragdollPose.ts'
import { releaseTurnPose } from './poses/releaseTurnPose.ts'
import { floatPose, waterPose } from './poses/waterPose.ts'
import { FLOAT_FLIP_TIME } from './animationTiming.ts'
import { KICK_FOLD, KICK_HEIGHT, SHOVE_RECOVERY, shoveCharge } from './shove.ts'
import { CLINCH_RELEASE, THROW_ENTRY, THROW_OVER, THROW_RECOVERY } from './clinch.ts'
import { CLINCH_ANKLE, TOSS_ANKLES, TOSS_BODY, TOSS_PIVOT, TOSS_TUCK, clinchFoot, clinchTrunk, tossShift } from './clinchStance.ts'
import { STRETCH_TOLERANCE, unstretched, unstretchedTrunk, withinRigLimits } from './athleteLimits.ts'
import type { Player } from './characterTypes.ts'

const renderPoses = new WeakMap<Player, { pose?: AthletePose; base?: AthletePose }>()

/** A synchronous, read-only render may query the same rig for skin, shadow and
 * emissions. Reuse that solve only within this call; the next frame is fresh. */
export function withAthletePose<T>(p: Player, render: () => T): T {
  if (renderPoses.has(p)) return render()
  renderPoses.set(p, {})
  try { return render() }
  finally { renderPoses.delete(p) }
}

/** Preparation observes the visible body, including a turn's outgoing facing.
 * Established grips and their catch choreography have separate ownership. */
export function dryPreparationFacesForward(p: Player, direction: number): boolean {
  const turn = p.anim.dryTurn
  return !turn || (turn.pose.head[0] - turn.pose.hip[0]) * turn.facing * direction >= -1
}
export function dryLedgeReachPose(p: Player): AthletePose | null {
  if (p.freeFall?.amount || p.wallBrace?.amount || p.sliding?.amount || p.anim.slideEntry || p.vx * p.facing < -5) return null
  if (!dryPreparationFacesForward(p, p.facing)) return null
  const pose = athletePose({ ...p, ledgeReach: null, pushing: null })
  return pose
}

/** A dry lip can prepare the hands only within a short, clear approach from
 * both actual shoulders. Root proximity cannot justify reaching overhead,
 * backward through the body, or through another solid. */
export function dryLedgeReach(p: Player, edgeX: number, edgeY: number, pose: AthletePose | null): number {
  if (!pose) return 0
  const edge: Point = [(edgeX - p.x) * p.facing, edgeY - p.y]
  let amount = 1
  for (const [arm, wrist] of [[pose.frontArm, FRONT_WRIST], [pose.backArm, BACK_WRIST]] as const) {
    const dx = edge[0] + wrist[0] - arm.root[0], dy = edge[1] + wrist[1] - arm.root[1]
    if (dx <= 0 || Math.abs(dy) > UPPER_ARM + FOREARM) return 0
    amount = Math.min(amount, smooth((28 - Math.hypot(dx, dy)) / 9), smooth(dx / 4))
    if (!amount) return 0
    if (p.terrain && lineBlocked([p.x + arm.root[0] * p.facing, p.y + arm.root[1]],
      [p.x + (arm.root[0] + dx) * p.facing, p.y + arm.root[1] + dy], p.terrain)) return 0
  }
  return amount
}

/** Local-space poses share one rig, from planted contact through flight and landing. */
export function athletePose(p: Player): AthletePose {
  // A larger body's pose is solved in its frame and kept in its own units (sizeFrame.ts).
  if (bodySize(p) !== 1) return inSizeFrame(p, () => athletePose(p), true)
  const frame = renderPoses.get(p)
  if (frame?.pose) return frame.pose
  const pose = tossedPose(p, throwingPose(p, withTerrainQueries(() => articulateAnkles(p, shovingPose(p, clinchPose(p, equippedArmPose(p, baseAthletePose(p))))))))
  if (frame) frame.pose = pose
  return pose
}

function baseAthletePose(p: Player): AthletePose {
  const frame = renderPoses.get(p)
  if (frame?.base) return frame.base
  const pose = resolveAthletePose(p)
  if (frame) frame.base = pose
  return pose
}

function equippedArmPose(p: Player, pose: AthletePose, presentation = false): AthletePose {
  const tool = p.heldTool ?? (p.armAim?.aiming ? p.armAim : undefined)
  if (tool && !rightArmSupporting(p) && !rightArmFighting(p) && (tool.aiming || !rightArmAnimating(p))) {
    const flip = p.inverted ? -1 : 1
    const display = presentation ? p.heldTool?.presentation : undefined
    const angle = display?.forearm ?? (tool.aiming ? tool.angle : p.facing < 0 ? Math.PI : 0)
    const direction: Point = [Math.cos(angle) * p.facing, Math.sin(angle) * flip]
    // The sleeve wraps the forearm. Solve the bones first, with no separate grip
    // or floating weapon target; its muzzle follows the elbow-to-wrist axis.
    const upper = display ? Math.atan2(Math.sin(display.upper) * flip, Math.cos(display.upper) * p.facing)
      : tool.aiming ? Math.atan2(direction[1], direction[0]) + .65 : Math.PI / 2 - .22
    const root = add(pose.shoulder, [0, .7])
    const joint = add(root, [Math.cos(upper) * UPPER_ARM, Math.sin(upper) * UPPER_ARM])
    const end = add(joint, [direction[0] * FOREARM, direction[1] * FOREARM])
    const name = p.facing < 0 ? 'backArm' : 'frontArm'
    let arm: Limb = { root, joint, end,
      hand: add(end, [direction[0] * 1.2, direction[1] * 1.2]), handAngle: Math.atan2(direction[1], direction[0]) }
    if (presentation && p.climbing && !display?.firing) arm = climbingAimArm(p, pose[name], arm)
    pose = { ...pose, [name]: arm }
  }
  return pose
}

/** Poses a drawn frame shows instead of solving, set by render interpolation (renderBlend.ts) while it draws. */
const shownPoses = new Map<Player, AthletePose>()
/** Show `pose` as this actor's presented pose until cleared with null. Presentation only: physics never asks. */
export function setPresentedAthletePose(p: Player, pose: AthletePose | null) {
  if (pose) shownPoses.set(p, pose); else shownPoses.delete(p)
}
/** Show `pose` as this actor's presented pose while `render` runs, then whatever was shown before. */
export function withPresentedPose<T>(p: Player, pose: AthletePose, render: () => T): T {
  const before = shownPoses.get(p)
  shownPoses.set(p, pose)
  try { return render() } finally { setPresentedAthletePose(p, before ?? null) }
}

/** Ease only presentation; the arm and its sleeve always share the same bones.
 * Contacts, obstruction queries and fresh shots use the selected direction. */
export function presentedAthletePose(p: Player): AthletePose {
  if (shownPoses.size) { const shown = shownPoses.get(p); if (shown) return shown }
  if (bodySize(p) !== 1) return inSizeFrame(p, () => presentedAthletePose(p), true)
  // Whatever the poses above asked for, what is drawn is no longer than the body (athleteLimits.ts).
  const pose = unstretched(tossedPose(p, throwingPose(p, turningHead(p, withinRigLimits(p, withTerrainQueries(() => reachingForRope(p, articulateAnkles(p, shovingPose(p, clinchPose(p, equippedArmPose(p, baseAthletePose(p), true)))))))))))
  const moving = movingPose(p, pose)
  const drawn = (moving.frontLeg !== pose.frontLeg && moving.frontLeg.planted || moving.backLeg !== pose.backLeg && moving.backLeg.planted)
    ? articulateAnkles(p, moving) : moving
  return p.grounded && p.pushing?.palms && p.pushing.amount && !p.waterMotion
    ? compactPushPose(drawn, smooth(p.pushing.amount)) : drawn
}

/** Take the extra length out of a loaded push through the elbows. Keep the supported
 * hips and both wrists fixed, stopping the shoulders just before either arm locks. */
function compactPushPose(pose: AthletePose, amount: number): AthletePose {
  const target = unstretchedTrunk(pose, .75)
  if (target === pose) return pose
  const dx = target.shoulder[0] - pose.shoulder[0], dy = target.shoulder[1] - pose.shoulder[1]
  const travel = dx * dx + dy * dy
  const reach = UPPER_ARM + FOREARM - .06
  for (const arm of [pose.frontArm, pose.backArm]) {
    const x = arm.root[0] - arm.end[0], y = arm.root[1] - arm.end[1]
    const limit = reach ** 2 - (arm.endDepth ?? 0) ** 2
    if ((x + amount * dx) ** 2 + (y + amount * dy) ** 2 <= limit) continue
    // Intersect shoulder travel with the sphere of reachable roots around this wrist.
    const spare = limit - x * x - y * y
    if (spare <= 0) return pose
    const dot = x * dx + y * dy
    amount = (Math.sqrt(dot * dot + travel * spare) - dot) / travel
  }
  const shift: Point = [dx * amount, dy * amount]
  const refit = (arm: Limb) => solveNear({ ...arm, root: add(arm.root, shift) }, arm.end, UPPER_ARM, FOREARM)
  return { ...pose, waist: mix(pose.waist, target.waist, amount), shoulder: add(pose.shoulder, shift),
    head: add(pose.head, shift), frontArm: refit(pose.frontArm), backArm: refit(pose.backArm) }
}

/** A turn's head, swinging round through the camera, seen from the facing the body is drawn with. */
function turningHead(p: Player, pose: AthletePose): AthletePose {
  const yaw = p.anim.dryTurn?.head?.yaw
  if (yaw === undefined) return pose
  const view = (p.facing > 0 ? yaw : Math.PI - yaw) / (Math.PI / 2)
  return view > .001 ? { ...pose, faceView: Math.min(2, view) } : pose
}

/** Flying at a hanging rope, the hands reach out for the point of it the catch will take, so the catch
 * closes the hands on the rope rather than lunging them there. Presentation only: the catch itself still
 * probes from just ahead of the head. */
function reachingForRope(p: Player, pose: AthletePose): AthletePose {
  if (p.grounded || p.climbing || p.hang || p.mantle || p.inverted || p.waterMotion || p.grabCooldown > 0 || p.heldTool || !p.ropes?.length) return pose
  const probe: Point = [p.x + p.facing * 10, p.y - 56]
  let nearest: Point | null = null, gap = Infinity
  for (const rope of p.ropes) for (let j = 0; j < rope.nodes.length - 1; j++) {
    const a = rope.nodes[j], b = rope.nodes[j + 1], dx = b.x - a.x, dy = b.y - a.y
    const t = clamp(((probe[0] - a.x) * dx + (probe[1] - a.y) * dy) / (dx * dx + dy * dy || 1))
    const q: Point = [a.x + dx * t, a.y + dy * t], d = Math.hypot(q[0] - probe[0], q[1] - probe[1])
    if (d < gap) { gap = d; nearest = q }
  }
  if (!nearest) return pose
  const target: Point = [(nearest[0] - p.x) * p.facing, nearest[1] - p.y]
  // Only a rope ahead, from a little beyond the catch's reach until the hands close on it.
  const weight = smooth((55 - gap) / 30) * smooth((target[0] - 2) / 8)
  if (weight < .01 || (p.terrain && lineBlocked([p.x + pose.shoulder[0] * p.facing, p.y + pose.shoulder[1]], nearest, p.terrain))) return pose
  const reach = (arm: Limb, goal: Point): Limb => {
    const d: Point = [goal[0] - arm.root[0], goal[1] - arm.root[1]], length = Math.hypot(d[0], d[1]), most = UPPER_ARM + FOREARM - .3
    const end: Point = length > most ? [arm.root[0] + d[0] / length * most, arm.root[1] + d[1] / length * most] : goal
    const solved = solveRear(arm.root, end, UPPER_ARM, FOREARM, 1, 1, 3)
    // Each bone turns from the flight pose toward the reach, keeping its length.
    const bone = (from: number[], to: number[], size: number) => {
      const v = from.map((x, k) => x + (to[k] - x) * weight), length = Math.hypot(...v) || 1
      return v.map(x => x / length * size)
    }
    const upper = bone([arm.joint[0] - arm.root[0], arm.joint[1] - arm.root[1], arm.jointDepth ?? 0],
      [solved.joint[0] - arm.root[0], solved.joint[1] - arm.root[1], solved.jointDepth ?? 0], UPPER_ARM)
    const lower = bone([arm.end[0] - arm.joint[0], arm.end[1] - arm.joint[1], (arm.endDepth ?? 0) - (arm.jointDepth ?? 0)],
      [solved.end[0] - solved.joint[0], solved.end[1] - solved.joint[1], (solved.endDepth ?? 0) - (solved.jointDepth ?? 0)], FOREARM)
    const joint: Point = [arm.root[0] + upper[0], arm.root[1] + upper[1]], tip: Point = [joint[0] + lower[0], joint[1] + lower[1]]
    return { ...arm, joint, end: tip, jointDepth: upper[2], endDepth: upper[2] + lower[2], hand: arm.hand ? mix(arm.hand, tip, weight) : undefined }
  }
  return { ...pose, frontArm: reach(pose.frontArm, target), backArm: reach(pose.backArm, [target[0], target[1] + 5]) }
}

/** Final clearance and pose blends can change the shin after its first solve.
 * Keep support shoes fixed; free shoes follow that final shin instead of
 * folding back onto the calf. The established wall toe brace owns its pose. */
export function articulateAnkles(p: Player, source: AthletePose): AthletePose {
  if (p.hang?.braced || p.mantle?.braced && p.mantle.time < LEDGE_CLIMB_TIME * .24) return source
  let local: Player | undefined
  const clearancePlayer = () => local ??= p.inverted ? { ...p, y: -p.y, inverted: false, terrain: p.terrain?.map(mirrorPlatform) } : p
  let result = source
  for (const [i, name] of (['frontLeg', 'backLeg'] as const).entries()) {
    const leg = source[name]
    if ((leg.rear ?? 0) > .5) continue
    const facing = Math.sign(leg.footFacing) || 1
    const shin = Math.atan2(leg.end[1] - leg.joint[1], leg.end[0] - leg.joint[0]) - Math.PI / 2
    const delta = Math.atan2(Math.sin(leg.footAngle - shin), Math.cos(leg.footAngle - shin)) * facing
    if (Math.abs(leg.footFacing) === 1 && delta >= -(ANKLE_FLEX_LIMIT - .2)) continue
    let candidate: Leg | undefined
    const wallContact = (p.wallBrace?.feet[i] ?? 0) > 0
    const grounded = p.grounded && !p.waterMotion?.landing
    const supported = grounded || leg.planted || wallContact || leg.slideContact
    if (supported) {
      // Foot-facing passes continuously through zero during a turn. Use that
      // profile in the knee constraint as well, rather than flipping its side.
      const bend = openAnkle(leg, leg.footAngle, leg.footFacing)
      if (bend === leg) continue
      const bent = bend && { ...leg, ...bend }
      if (bent && limbClearance(clearancePlayer(), bent, { fullLeg: true }).clear(bent)) candidate = bent
    }
    if (!candidate && !leg.planted && !wallContact && !leg.slideContact) {
      if (delta >= -ANKLE_FLEX_LIMIT) continue
      candidate = { ...leg, footAngle: leg.footAngle + (Math.max(-ANKLE_FLEX_LIMIT, Math.min(Math.PI / 2, delta)) - delta) * facing }
      const edge = p.mantle ?? p.hang
      const clearShoe = (angle: number) => ankleSkin.every(({ point, toe }) => {
        const sole = footPoint(point, angle * leg.footFacing, leg.toeAngle * leg.footFacing, toe)
        const at: Point = [leg.end[0] + sole[0] * leg.footFacing * (1 - (leg.rear ?? 0)), leg.end[1] + sole[1]]
        // A known lip is still a support when inspecting a pose without a
        // terrain collection. Keep its corner and the actual terrain clear.
        return !(edge && at[0] > (edge.edgeX - p.x) * p.facing + .01
          && at[1] > (edge.edgeY - p.y) * (p.inverted ? -1 : 1) + .01) && !bodyIntrusion(clearancePlayer(), at, 0)
      })
      if (!clearShoe(candidate.footAngle)) {
        let low = 0, high = 1
        for (let pass = 0; pass < 10; pass++) {
          const t = (low + high) / 2
          if (clearShoe(mixAngle(leg.footAngle, candidate.footAngle, t))) low = t
          else high = t
        }
        candidate.footAngle = mixAngle(leg.footAngle, candidate.footAngle, low)
      }
      const bend = openAnkle(candidate, candidate.footAngle, facing)
      const bent = bend && { ...candidate, ...bend }
      if (grounded && bent && limbClearance(clearancePlayer(), bent, { fullLeg: true }).clear(bent)) candidate = bent
    }
    if (candidate) result = { ...result, [name]: candidate }
  }
  return result
}

/** Locked up with another body (clinch.ts): the trunk leans in over hips set back and low, the hands hold the other
 * where the simulation put them, and the feet stay where they were set down while the body moves over them, then step.
 * The stance lets go over a moment once the hold is over. */
function clinchPose(p: Player, pose: AthletePose): AthletePose {
  const clinch = p.clinch
  if (!clinch || p.climbing || p.hang || p.mantle || p.inverted || p.facing !== clinch.side) return pose
  const held = clinch.released === undefined
  // Into the stance quickly, easing as it settles: a body that ran in goes from its stride into the lean, without
  // standing up between the two.
  const weight = (1 - (1 - clamp(clinch.time / .14)) ** 2) * (held ? 1 : 1 - smooth(clinch.released! / CLINCH_RELEASE))
  if (weight <= 0 && !held) return pose
  const stance = clinchTrunk(clinch.lean, clinch.drive)
  // The trunk and feet settle into the stance; the hands are on the other body from the moment they land.
  const trunk = { hip: mix(pose.hip, stance.hip, weight), waist: mix(pose.waist, stance.waist, weight),
    shoulder: mix(pose.shoulder, stance.shoulder, weight), head: mix(pose.head, stance.head, weight) }
  const arm = (source: Limb, index: number): Limb => {
    const palm = clinch.palms[index], nx = palm.nx * p.facing
    // Hands that have let go come away from where they held, beside the body, to what it is doing now.
    if (!held) {
      const away = smooth(clinch.released! / (CLINCH_RELEASE * .7))
      if (away >= 1 || clinch.free) return source
      const was: Point = [(palm.x - clinch.x) * p.facing + nx * 2.8, palm.y - (clinch.y ?? p.y) + palm.ny * 2.8]
      return { ...source, ...solve(source.root, mix(was, source.end, away), UPPER_ARM, FOREARM, 1), hand: undefined }
    }
    const point: Point = [(palm.x - p.x) * p.facing + nx * 2.8, palm.y - p.y + palm.ny * 2.8]
    // Hands that were not already there come onto it over a moment, from where they hung.
    const grip = clinch.grip ? smooth(clinch.time / clinch.grip) : 1
    const limb = solve(add(trunk.shoulder, [index ? -1.2 : 0, .7]), grip < 1 ? mix(source.end, point, grip) : point, UPPER_ARM, FOREARM, 1)
    return { ...limb, hand: add(limb.end, [-nx * 1.2, -palm.ny * 1.2]), handAngle: Math.atan2(-nx, palm.ny) }
  }
  const leg = (source: Leg, index: number): Leg => {
    // The feet were placed where the body stood when the hold last counted them: they stay there as it moves on.
    const foot = clinchFoot(clinch.feet.feet[index]), since = held ? (p.x - clinch.x) * p.facing : 0
    const ankle = mix(source.end, [foot.x - since, CLINCH_ANKLE - foot.lift], weight)
    return { ...source, ...solve(add(trunk.hip, [0, 1]), ankle, THIGH, SHIN, -1), footAngle: source.footAngle * (1 - weight) }
  }
  return { ...pose, ...trunk, frontArm: arm(pose.frontArm, 0), backArm: arm(pose.backArm, 1), frontLeg: leg(pose.frontLeg, 0), backLeg: leg(pose.backLeg, 1) }
}

/** Throwing the body it held over its shoulder (clinch.ts): it draws the other in, turns its back to it and sinks under
 * it, then bows forward and straightens its legs, pulling it over and down in front. Its hands stay on the other body
 * where the simulation has them until it has let go, and then it comes back up. */
function throwingPose(p: Player, pose: AthletePose): AthletePose {
  const throwing = p.throwing
  if (!throwing || p.inverted || p.climbing || p.hang || p.mantle) return pose
  const weight = smooth(throwing.time / .07) * (throwing.released === undefined ? 1 : 1 - smooth((throwing.released - .1) / (THROW_RECOVERY - .1)))
  if (weight <= 0) return pose
  const along = (length: number, angle: number, from: Point): Point => [from[0] + Math.sin(angle) * length, from[1] - Math.cos(angle) * length]
  const turned = p.facing === throwing.direction
  const sunk = smooth((throwing.time - THROW_ENTRY / 2) / (THROW_ENTRY / 2)), over = smooth((throwing.time - THROW_ENTRY) / THROW_OVER)
  // Facing it still, they stand up into the pull; turned, they sit under it and then bow, the legs driving up.
  const lean = turned ? .32 * sunk + 1.02 * over : -.1
  const hip: Point = turned ? [-3 * sunk + 7 * over, -29.6 + 7.5 * sunk - 4 * over] : [1.5, -28.8]
  const shoulder = along(16.6, lean, hip), waist = along(6.5, lean * .6, hip), head = along(7.3, lean * .85 + .1, shoulder)
  const arm = (index: number): Limb => {
    const palm = throwing.palms[index], root = add(shoulder, [index ? -1.2 : 0, .7])
    const limb = solve(root, [(palm.x - p.x) * p.facing, palm.y - p.y], UPPER_ARM, FOREARM, 1)
    return { ...limb, hand: add(limb.end, [0, 1.2]), handAngle: 0 }
  }
  const leg = (source: Leg, x: number): Leg => ({ ...source, ...solve(add(hip, [0, 1]), turned ? [x, CLINCH_ANKLE] : source.end, THIGH, SHIN, -1), footAngle: 0, toeAngle: 0 })
  const target = { ...pose, hip, waist, shoulder, head, headTilt: lean * .6, frontArm: arm(0), backArm: arm(1), frontLeg: leg(pose.frontLeg, 8), backLeg: leg(pose.backLeg, -7) }
  return transferPose(pose, target, [0, 0], weight, [0, 0], 0, true)
}

/** Thrown over a shoulder (clinch.ts, clinchStance.ts): carried as a straight body turning forward about its middle,
 * trunk leading and legs trailing, arms flung past its head; it lies as it landed, then sits up and gets its feet
 * under it. The pose it had blends in as the throw takes it and back out as it stands. */
function tossedPose(p: Player, pose: AthletePose): AthletePose {
  const toss = p.tossed
  if (!toss || p.inverted || p.climbing || p.hang || p.mantle) return pose
  const weight = smooth(toss.time / .1) * (1 - smooth(((toss.up ?? 0) - .7) / .3))
  // Its arms stay out in front of it, where the thrower has one, until it is down; then the far one falls back past
  // its head and the near one to its side, so its face stays in view, and they come forward again as it sits up.
  const flung = toss.landed ? smooth(((toss.released ?? 0) - .1) / .22) * (1 - smooth((toss.up ?? 0) / .35)) : 0
  const { hip, waist, shoulder, head } = TOSS_BODY
  const leg = (source: Leg, x: number): Leg => ({ ...source,
    ...solve(add(hip, [0, 1]), [x + 3 * toss.tuck, TOSS_ANKLES[1] * (1 - .8 * flung) - TOSS_TUCK * toss.tuck], THIGH, SHIN, -1), footAngle: .35 * (1 - toss.tuck) * (1 - (toss.up ?? 0)), toeAngle: 0, planted: false })
  const carried: AthletePose = { ...pose, hip, waist, shoulder, head, headTilt: 0,
    frontArm: armPose(shoulder, lerp(1.35, .12, flung), .3), backArm: armPose(add(shoulder, [-1.2, .7]), lerp(1.1, 2.9, flung), .25),
    frontLeg: leg(pose.frontLeg, TOSS_ANKLES[0]), backLeg: leg(pose.backLeg, TOSS_ANKLES[0] - 5) }
  const body = weight >= 1 ? carried : transferPose(pose, carried, [0, 0], weight, [0, 0], 0, true)
  const whole = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))
  const shift: Point = [0, tossShift(toss)]
  const upper = rotatePose(body, whole(toss.trunk), 1, TOSS_PIVOT, shift), lower = rotatePose(body, whole(toss.legs), 1, TOSS_PIVOT, shift)
  return { ...upper, frontLeg: lower.frontLeg, backLeg: lower.backLeg }
}

/**
 * A flying kick (shove.ts). The fists come up into a tight guard and stay there: one by the chin, one drawn back at
 * the ribs. The knee snaps up in front and the leg drives straight out from the hip, sole first, with the hips in
 * behind it and the trunk laid back along its line; the other leg folds up under the body. The head stays up, on the
 * target. The leg takes aim at what it is about to meet before it is in reach (`shove.aim`), so the foot is already
 * at the height it lands at. Coming down on a body, the heel of the folded leg stamps down onto it instead. The foot
 * stays on what it hit while the body comes away, and the leg snaps back through the knee to land.
 */
function kickingPose(p: Player, pose: AthletePose): AthletePose {
  const shove = p.shove!, flip = p.inverted ? -1 : 1, gather = shove.windup * .5
  const fold = shove.over === undefined ? 0 : clamp((shove.time - shove.over) / KICK_FOLD)
  // Back in quickly, easing into the landing.
  const coil = smooth(shove.time / gather), tuck = 1 - (1 - clamp(fold / .7)) ** 2
  // Out fast, easing into the full reach.
  const drive = 1 - (1 - clamp((shove.time - gather) / (shove.windup - gather))) ** 3, out = drive * (1 - tuck)
  const weight = smooth(shove.time / shove.windup) * (1 - smooth((fold - .4) / .6))
  if (weight <= 0) return pose
  const along = (length: number, angle: number, from: Point): Point => [from[0] + Math.sin(angle) * length, from[1] - Math.cos(angle) * length]
  const own = (point: { x: number; y: number }): Point => [(point.x - p.x) * p.facing, (point.y - p.y) * flip]
  const lean = .1 * coil * (1 - out) - .36 * out
  const height = pose.hip[1] + coil * (1 - out)
  const level: Point = [pose.hip[0] + 28.5, -KICK_HEIGHT - 6]
  // Stamping down, the kicking leg stays out where it was; the heel under the body does the work.
  const stamping = shove.struck ? !!shove.stomp : !!shove.aim?.stomp
  const stamp = stamping ? shove.struck ? 1 - tuck : smooth(shove.aim!.near) : 0
  const landing = stamping ? undefined : shove.contact?.[0], sighted = !stamping && !shove.struck ? shove.aim : undefined
  const reach: Point = landing ? add(own(landing), [-2.2, 0]) : sighted ? [level[0], lerp(level[1], own(sighted)[1], smooth(sighted.near))] : level
  // The hips sit a straight leg behind the foot, as far as they can give: up close the knee stays bent.
  const straight = Math.sqrt(Math.max(0, (THIGH + SHIN - 1) ** 2 - (reach[1] - height - 1) ** 2))
  const hip: Point = [pose.hip[0] + Math.max(-6, Math.min(3, reach[0] - straight - pose.hip[0])) * out, height]
  const shoulder = along(16.6, lean, hip), waist = along(6.5, lean * .55, hip), head = along(7.3, lean * .25 + .06, shoulder)
  const root = add(hip, [0, 1])
  const kicking = solve(root, mix(add(root, [9, 9.5]), reach, out), THIGH, SHIN, -1)
  const shin = (limb: Limb) => Math.atan2(limb.end[1] - limb.joint[1], limb.end[0] - limb.joint[0]) - Math.PI / 2
  // The other knee stays forward and its heel comes up tight under the body; or goes down onto what is under it.
  const tucked = mix(mix(pose.backLeg.end, add(root, [-2, 15]), coil), add(root, [-8, 9]), out)
  const below = stamping ? add(own(shove.struck && shove.contact ? shove.contact[0] : shove.aim!), [0, -2.6]) : tucked
  // No further than the leg goes: a head still well below is reached for, not stretched to.
  const span = Math.hypot(below[0] - root[0], below[1] - root[1]), heel = span > THIGH + SHIN - .3 ? mix(root, below, (THIGH + SHIN - .3) / span) : below
  const under = solve(root, mix(tucked, heel, stamp), THIGH, SHIN, -1)
  const target: AthletePose = { ...pose, hip, waist, shoulder, head, headTilt: lean * .25,
    frontLeg: { ...pose.frontLeg, ...kicking, footAngle: shin(kicking) * (.5 + .45 * out), toeAngle: 0, planted: false },
    backLeg: { ...pose.backLeg, ...under, footAngle: (shin(under) + .5) * (1 - stamp), toeAngle: 0, planted: false },
    frontArm: { ...armPose(shoulder, .5 + .08 * out, 1.95), handOpen: 0 },
    backArm: { ...armPose(add(shoulder, [-1.2, .7]), -.45 - .2 * out, 1.75), handOpen: 0 } }
  return transferPose(pose, target, [0, 0], weight, [0, 0], 0, true)
}

/** How far the feet pitch down at the top of an upward shove, and the pad of the toes they stand on. */
const TIPTOE_PITCH = 1
const TOE_PAD: Point = [5.725, 2.375]

/** Gather both palms, drive them forward, then return to the current moving pose. A held gather coils further back
 * the longer it charges; an upward shove finishes rising, and a low one from a crouch stays down. */
function shovingPose(p: Player, pose: AthletePose): AthletePose {
  // The stroke that took a hold is over for the simulation, but the body follows it through into the stance.
  const held = p.clinch && p.clinch.released === undefined ? p.clinch : undefined
  const carried = !p.shove && held?.stroke && held.stroke.time + held.time < held.stroke.windup + SHOVE_RECOVERY
    ? { ...held.stroke, time: held.stroke.time + held.time } : undefined
  const shove = p.shove ?? carried
  if (!shove || p.climbing || p.hang || p.mantle || p.facing !== shove.direction) return pose
  if (shove.kind === 'kick') return kickingPose(p, pose)
  // The drive gathers speed all the way into the contact and stops on it: easing in to land softly put the palms on
  // the body well before the hit, where they slid up it.
  const stroke = clamp(shove.time / shove.windup), drive = clamp((stroke - .4) / .6) ** 2
  const settle = 1 - smooth((shove.time - shove.windup - .04) / (SHOVE_RECOVERY - .04))
  const coil = shoveCharge(shove), up = shove.kind === 'up'
  // Already leaning on the body it holds, the trunk has less further to go.
  const room = carried ? 1 : held ? .4 : p.clinch ? lerp(.4, 1, smooth(p.clinch.released! / CLINCH_RELEASE)) : 1
  const weight = smooth(shove.time / .035) * settle, gather = Math.sin(stroke * Math.PI) * (1 + 1.2 * coil)
  const clearance = p.inverted ? { ...p, y: -p.y, inverted: false, terrain: p.terrain?.map(mirrorPlatform) } : p
  const palms = shove.contact?.map(palm => ({ x: (palm.x - p.x) * p.facing,
    y: (palm.y - p.y) * (p.inverted ? -1 : 1), nx: palm.nx * p.facing, ny: palm.ny * (p.inverted ? -1 : 1) }))
  // A level or low stroke sinks to where its palms land and stays there. An upward one gets under the load only
  // while it gathers and stands up through the push: crouched under raised arms, it lifted nothing.
  const reachDown = Math.min(9, Math.max(0, (palms?.[0].y ?? -43) + 38)) * room
  const dip = up ? -5 * drive * drive : reachDown * drive
  // The arms alone reach about 24 units ahead: the trunk leans in after anything further, so the palms arrive.
  const stretch = Math.min(9, Math.max(0, (palms?.[0].x ?? 0) - 24)) * drive
  const body = (fraction: number) => {
    const lean = (-4 * gather + (10 + 4 * coil) * drive + stretch) * fraction * room
    // The lean is the trunk tipping over the hips, at its own length: the shoulders come down as they go forward.
    return unstretchedTrunk({ hip: add(pose.hip, [(-1.5 * gather + 2.5 * drive + stretch * .35) * fraction, 3 * gather + dip]),
      waist: add(pose.waist, [lean * .55, 2 * gather + dip]), shoulder: add(pose.shoulder, [lean, gather + dip - drive]),
      head: add(pose.head, [lean, gather + dip - drive]) }, STRETCH_TOLERANCE)
  }
  const clear = (candidate: ReturnType<typeof body>) => !bodyIntrusion(clearance, candidate.head, HEAD_RADIUS)
    && !bodyIntrusion(clearance, candidate.shoulder, 2.5) && !bodyIntrusion(clearance, candidate.waist, 2.8)
  let fraction = 1
  if (!clear(body(1))) {
    let low = 0, high = 1
    for (let i = 0; i < 7; i++) { const mid = (low + high) / 2; if (clear(body(mid))) low = mid; else high = mid }
    fraction = low
  }
  // An upward shove from the ground rises onto the toes: the heels come up and the feet angle down, the toes staying
  // where they stood. The body rises as far as that carries it, so the feet never leave the floor.
  const tiptoe = up && p.grounded ? drive * drive : 0
  const onToes = (source: Leg, amount = tiptoe) => {
    const facing = source.footFacing || 1, angle = source.footAngle * facing, bend = source.toeAngle * facing
    const pitch = angle + TIPTOE_PITCH * amount, curl = bend * (1 - amount)
    const flat = soleContact(angle, bend), toes = soleContact(pitch, curl)
    const stood = footPoint(TOE_PAD, angle, bend), raised = footPoint(TOE_PAD, pitch, curl)
    return { end: [source.end[0] + (stood[0] - raised[0]) * facing, source.end[1] + flat[1] - toes[1]] as Point, footAngle: pitch * facing, toeAngle: curl * facing }
  }
  const feet = tiptoe ? [onToes(pose.frontLeg), onToes(pose.backLeg)] : null
  const heelsUp = (from: Leg, source: Leg, hip: Point, amount: number): Leg => {
    const foot = onToes(source, amount)
    // The ankle comes forward over the toes: the knee stays ahead of it, not snapped back behind the leg's line.
    return { ...from, ...solve(add(hip, [0, 1]), foot.end, THIGH, SHIN, -1), footAngle: foot.footAngle, toeAngle: foot.toeAngle }
  }
  let trunk = body(fraction)
  if (feet) {
    const reach = THIGH + SHIN - .3
    const sink = Math.max(0, ...feet.map(foot => {
      const dx = foot.end[0] - trunk.hip[0]
      return Math.abs(dx) < reach ? foot.end[1] - trunk.hip[1] - 1 - Math.sqrt(reach * reach - dx * dx) : 0
    }))
    const lower = (point: Point): Point => [point[0], point[1] + sink]
    trunk = { hip: lower(trunk.hip), waist: lower(trunk.waist), shoulder: lower(trunk.shoulder), head: lower(trunk.head) }
  }
  const arm = (index: number) => {
    const root = add(trunk.shoulder, [index ? -1.2 : 0, .7]), palm = palms?.[index]
    const gathered: Point = add(root, [5 - 3 * coil, 5 + index + 2 * coil])
    const reach: Point = palm ? [palm.x + palm.nx * 2.8, palm.y + palm.ny * 2.8] : add(root, [18.8, 1 + index * 2])
    const extended: Point = up ? add(reach, [palm ? 0 : -3, -7 * drive]) : reach
    const wrist = mix(gathered, extended, drive), limb = solve(root, wrist, UPPER_ARM, FOREARM, 1)
    return { ...limb, hand: add(limb.end, palm ? [-palm.nx * 1.2, -palm.ny * 1.2] : [1.2, 0]),
      handAngle: palm ? Math.atan2(-palm.nx, palm.ny) : 0 }
  }
  const leg = (source: Leg) => feet ? heelsUp(source, source, trunk.hip, tiptoe)
    : { ...source, ...solveNear({ ...source, root: add(trunk.hip, [0, 1]) }, source.end, 15, 14.5) }
  const target = { ...pose, ...trunk, frontArm: arm(0), backArm: arm(1), frontLeg: leg(pose.frontLeg), backLeg: leg(pose.backLeg) }
  const result = transferPose(pose, target, [0, 0], weight, [0, 0], 0, true)
  // Settling back, the heels come down by the same roll: the toes stay on the floor, not blended through it.
  if (tiptoe) {
    result.frontLeg = heelsUp(result.frontLeg, pose.frontLeg, result.hip, tiptoe * weight)
    result.backLeg = heelsUp(result.backLeg, pose.backLeg, result.hip, tiptoe * weight)
  }
  // Palms on a body rest on its trunk, inside its collision hull: that hull is no wall to keep the hands out of.
  const touched = shove.onBody && palms ? [clearance.x + palms[0].x * p.facing, clearance.y + palms[0].y] as const : null
  const reach = touched ? { ...clearance, terrain: clearance.terrain?.filter(solid => !pointInside(solid, touched[0], touched[1])) } : clearance
  result.frontArm = clearLimb(reach, result.frontArm, UPPER_ARM, FOREARM, 1, true)
  result.backArm = clearLimb(reach, result.backArm, UPPER_ARM, FOREARM, 1, true)
  return result
}

let solves = 0
/** Rig solves since the module loaded; tests count them instead of timing work. */
export const athletePoseSolves = () => solves

export function resolveAthletePose(p: Player, deferLooseClearance = false): AthletePose {
  if (bodySize(p) !== 1) return inSizeFrame(p, () => resolveAthletePose(p, deferLooseClearance), true)
  solves++
  if (p.wall) return inWallFrame(p, () => resolveAthletePose(p, deferLooseClearance))
  if (p.inverted) {
    mirrorPlayerState(p); p.inverted = false
    try { return resolveAthletePose(p, deferLooseClearance) }
    finally { mirrorPlayerState(p); p.inverted = true }
  }
  if (p.anim.ragdoll) return impactRagdollPose(p)
  if (p.releaseTurn) return releaseTurnPose(p)
  if (p.mantle?.step) return prepareReturningStepPose(p)
  if (p.hang || p.mantle) return ledgePose(p)
  if (p.climbing) return climbingPose(p)
  if (p.dive && (p.dive.roll || !p.grounded && (p.freeFall || p.waterMotion))) {
    const base = { ...p, dive: undefined }
    return divePose(p, () => resolveAthletePose(base, deferLooseClearance), deferLooseClearance)
  }
  if (p.waterMotion && !p.jumpLift && !p.waterJump) return waterPose(p)
  const float = p.anim.float
  if (float?.blend && !p.anim.ragdoll && !p.releaseTurn && !p.hang && !p.mantle && !p.climbing && !p.waterMotion) {
    // Floating blends with whatever the body was doing as it leaves or reaches a surface.
    const flip = float.flip
    const live = floatPose(p), from = flip?.base ? carryPose(flip.pose, flip.base, live) : flip?.pose
    const floating = flip ? transferPose(from!, live, [0, 0], smooth(Math.min(1, flip.time / FLOAT_FLIP_TIME)), [0, 0], 0, true) : live
    if (float.blend >= 1) return floating
    const other = resolveAthletePose({ ...p, anim: { ...p.anim, float: null } }, deferLooseClearance)
    return transferPose(other, floating, [0, 0], smooth(float.blend), [0, 0], 0, true)
  }
  if (p.anim.dryTurn) return capturedPose(p.anim.dryTurn, p.facing)
  if (p.anim.slideEntry) return capturedPose(p.anim.slideEntry, p.facing)
  if (p.anim.recovery) return p.anim.recovery.pose
  if ((p.freeFall?.amount ?? 0) > 0) return fallPose(p, deferLooseClearance)
  return locomotionPose(p)
}

/** `pose` moved on as `live` has moved since `base`: each joint and angle by the change from one to the other. */
function carryPose(pose: AthletePose, base: AthletePose, live: AthletePose): AthletePose {
  const point = (a: Point, b: Point, c: Point): Point => [a[0] + c[0] - b[0], a[1] + c[1] - b[1]]
  const limb = <T extends Limb>(a: T, b: T, c: T): T => ({ ...a, root: point(a.root, b.root, c.root), joint: point(a.joint, b.joint, c.joint),
    end: point(a.end, b.end, c.end), ...(a.hand && b.hand && c.hand ? { hand: point(a.hand, b.hand, c.hand) } : {}),
    ...(a.handAngle !== undefined ? { handAngle: a.handAngle + (c.handAngle ?? 0) - (b.handAngle ?? 0) } : {}) })
  const leg = (a: Leg, b: Leg, c: Leg): Leg => ({ ...limb(a, b, c), footAngle: a.footAngle + c.footAngle - b.footAngle })
  return { ...pose, hip: point(pose.hip, base.hip, live.hip), waist: point(pose.waist, base.waist, live.waist),
    shoulder: point(pose.shoulder, base.shoulder, live.shoulder), head: point(pose.head, base.head, live.head),
    frontArm: limb(pose.frontArm, base.frontArm, live.frontArm), backArm: limb(pose.backArm, base.backArm, live.backArm),
    frontLeg: leg(pose.frontLeg, base.frontLeg, live.frontLeg), backLeg: leg(pose.backLeg, base.backLeg, live.backLeg),
    headTilt: (pose.headTilt ?? 0) + (live.headTilt ?? 0) - (base.headTilt ?? 0) }
}
/** A captured turn or slide-entry pose, reflected when the body faces the other way. */
function capturedPose(frame: { pose: AthletePose; facing: number }, facing: number): AthletePose {
  return frame.facing === facing ? frame.pose : reflectAthletePose(frame.pose)
}
/** With the motors off, the hips give way first. Fold through depth so the
 * boots can skid apart inside the pushable body without shortening a bone. */
export function collapsedPose(actor: Player, amount: number, body?: LimpBody): AthletePose {
  if (amount <= 0) return presentedAthletePose(actor)
  const fall = body?.fall ?? 1, air = 1 - fall
  const lean = body?.spine.angle ?? -.73, chest = lean + .32 * fall
  const tilt = chest + Math.min(1.39, (body?.neck.angle ?? 1.63) - .32 * fall)
  const swing = body?.arm.angle ?? 0, flex = body?.knee.angle ?? 0
  const hip: Point = [1.6 * fall, -3.6 - 22.4 * air]
  const along = (from: Point, angle: number, length: number) => add(from, [length * Math.sin(angle), -length * Math.cos(angle)])
  const waist = along(hip, lean - .24 * fall, 6.5), shoulder = along(waist, chest, 10.1), head = along(shoulder, tilt, 7.3)
  const leg = (near: boolean): Leg => {
    const angle = near ? -.37 * fall + .23 * air : .12 * fall + .6 * air
    const ankle: Point = [near ? 10 + 2 * flex : -7 - 3 * flex, -soleContact(angle, 0)[1] - (near ? 4 : 9) * air]
    const reach = limbReach(hip, ankle, THIGH, SHIN, near ? -4 : 3)
    return { ...limbOnBend(reach, near ? [.45, -1, -.15 + flex] : [.4, -.8, 1 + flex]),
      footAngle: angle, footFacing: 1, toeAngle: 0, planted: !air }
  }
  const arm = (near: boolean): Limb => {
    const x = near ? 5 + 10 * swing : -3 - 7 * swing
    const wrist: Point = [x, Math.min(-4.3, shoulder[1] + 18 - (near ? 2 : 6) * air - 5 * Math.abs(swing))]
    return { ...limbOnBend(limbReach(shoulder, wrist, UPPER_ARM, FOREARM, near ? -2 : 3), near ? [-1, .6, -.7] : [-1, .3, .5]),
      handOpen: .4 }
  }
  const loose: AthletePose = { hip, waist, shoulder, head, headTilt: tilt + .5,
    frontLeg: leg(true), backLeg: leg(false), frontArm: arm(true), backArm: arm(false) }
  return amount >= 1 ? loose : transferPose(presentedAthletePose(actor), loose, [0, 0], amount)
}

/** A quiet head-and-shoulder recovery, with both feet held on the charging sill. */
export function awakeningPose(p: Player, progress: number): AthletePose {
  if (bodySize(p) !== 1) return inSizeFrame(p, () => awakeningPose(p, progress), true)
  const target = athletePose(p)
  if (progress >= 1) return target
  const from = structuredClone(target)
  from.waist = [target.waist[0] + 2, target.waist[1] + 2]
  from.shoulder = [target.shoulder[0] + 6, target.shoulder[1] + 6]
  from.head = [target.head[0] + 12, target.head[1] + 12]
  from.headTilt = .95
  from.frontArm = armPose(from.shoulder, .1, .1)
  from.backArm = armPose(from.shoulder, -.12, .1)
  return transferPose(from, target, [0, 0], Math.max(0, progress))
}
