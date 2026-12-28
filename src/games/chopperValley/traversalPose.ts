import { abseilPose, seatBoots } from './abseil.ts'
import { ascentPose } from './ascent.ts'
import { swingPose } from './swing.ts'
import { vaultPose } from './vaultPose.ts'
import { drivePose } from './wallStep.ts'
import { jumpMotion } from './jumpPose.ts'
import { scramblingPose } from './scramble.ts'
import { swimPose } from './swim.ts'
import { ropePose } from './ropeClimb.ts'
import { edgePose, lowerTime, pivotPose } from './ledge.ts'
import { releasePose } from './ledgeRelease.ts'
import { transferPose } from './poseTransfer.ts'
import { roofApproach } from './lineEntry.ts'
import { ladderPose } from './ladder.ts'
import type { BoardingPose } from './crew.ts'
import type { ContactPlane } from './valley.ts'
import type { Flight, Point } from './flight.ts'
import { pilotPose, sprintAmount } from './footwork.ts'
import { ease } from './gait.ts'

export function outdoorPose(p: Flight['pilot']): BoardingPose {
  const pose = movingPose(p)
  if (p.travel.mode === 'ground') {
    // Pick the arms up again to sprint, jump or brace for a turn.
    pose.looseArms = p.effort * (0.43 + 0.57 * p.blend) * (1 - 0.65 * sprintAmount(p.speed)) *
      (1 - ease(Math.abs(p.drive))) * (1 - p.travel.landing) * (1 - p.travel.crouch)
  }
  if (p.travel.descent && !p.travel.descent.lip) seatBoots(p, p.travel.descent, pose)
  const space = p.travel.passage
  if (!space) {
    // Keep the hands inside both rails during a braking turn.
    const stair = p.tread?.(p.x, p.y)
    if (stair) {
      const x = Math.cos(p.yaw),
        y = -Math.sin(p.yaw)
      const room = stair.width / 2 - 0.153,
        dx = p.x - stair.center
      pose.wall = { x, y, gap: room - dx }
      pose.post = { x: -x, y: -y, gap: room + dx }
    }
    return pose
  }
  const { release, transfer, time } = p.travel
  // The first frames of a jump still carry the running lean. Brace
  // against a tall face before the helmet or chest enters its trim,
  // even while the feet are transferring from the last running step.
  const plane = space.wall
  if (plane?.top !== undefined && !release && (p.travel.mode === 'air' || p.travel.mode === 'wall')) {
    const brace = ease((.55 - plane.gap) / .33) * ease((plane.top - 1.3) / .36) * Math.max(0, plane.x)
    if (pose.action) pose.action.lean -= brace * Math.max(0, pose.action.lean)
    if (brace) pose.hipX = Math.min(pose.hipX ?? 0, -.14 * brace)
  }
  // Preserve contact with a rim or ladder through the release.
  if (
    space.wall?.top !== undefined &&
    transfer && time < transfer.start + transfer.duration &&
    (release || (p.travel.mode === 'air' && transfer.support === 'free'))
  ) return pose
  if (space.wall && !p.travel.stop?.press) pose.wall = space.wall
  pose.post = space.post ?? space.opposite
  if (space.wall?.top !== undefined && pose.action) {
    // Straighten up as the helmet approaches a wall during a drop.
    const w = space.wall
    const near = ease((0.47 - w.gap) / 0.19) * ease((space.wall.top - 1.3) / 0.36)
    const drop = p.travel.mode === 'air' ? 1 : p.travel.landing
    pose.action.lean -= 0.15 * near * Math.max(0, w.x) * drop
  }
  // Turn the shoulder away before folding the arm around a post.
  if (space.post && pose.action && p.travel.mode === 'ground') {
    const { x, y, gap } = space.post
    const lean = ease((0.58 - gap) / 0.31)
    pose.action.lean -= lean * Math.max(0, x) * (0.045 + 0.26 * p.effort)
    pose.action.bank -= lean * y * (0.07 + 0.19 * p.effort)
  }
  // Fold the toes away before drawing the leg so the knee follows.
  const step = pose.foot
  if (step && space.wall) {
    const fold = (f: ReturnType<typeof step>, w: ContactPlane) => {
      const c = Math.cos(f.yaw),
        s = Math.sin(f.yaw)
      const front = c * w.x + s * w.y
      const toe = Math.max(0.235 * front, -0.12 * front) + 0.081 * Math.abs(c * w.y - s * w.x)
      // Open a tucked knee before it reaches the face on the way down.
      if (w.top !== undefined && p.travel.vz <= 0 && f.clearance > 0) {
        const close = ease((0.53 - w.gap) / 0.22) * Math.max(0, w.x)
        f = { ...f, clearance: f.clearance * (1 - close) }
      }
      const over =
        f.x * w.x + f.y * w.y + toe - w.gap - (p.travel.mode === 'air' && p.travel.freeFall ? 0.062 : 0.084)
      if (over <= 0) return f
      return { ...f, x: f.x - over * w.x, y: f.y - over * w.y }
    }
    const { wall, opposite } = space
    if (p.travel.mode === 'air' && p.travel.freeFall) {
      // Fold the leading knee to the outside and square the torso before
      // a narrow landing, even when the closer face is behind the pilot.
      const face = opposite && opposite.x > wall.x ? opposite : wall
      if (face.top !== undefined) {
        const close = ease((0.52 - face.gap) / 0.2) * Math.max(0, face.x)
        pose.kneeOut = (pose.kneeOut ?? 0) + 0.92 * close * ease((face.top - 0.32) / 0.33)
        if (pose.action) pose.action.lean -= 0.14 * close * ease((face.top - 0.9) / 0.35)
      }
    }
    pose.foot = (side) => {
      const foot = fold(step(side), wall)
      return opposite ? fold(foot, opposite) : foot
    }
  }
  return pose
}

function movingPose(p: Flight['pilot']): BoardingPose {
  const { transfer, time, mode, span } = p.travel
  const pivot = mode === 'lower' && time < span - lowerTime
  const pose = pivot ? pivotPose(p) : motionPose(p)
  if (!transfer || time >= transfer.start + transfer.duration) return pose
  const blend = transferPose(transfer, pose, time)
  if (p.travel.release) return releasePose(p, p.travel.release, pose, blend)
  // A pivot already retains both world anchors. On landing, the new
  // supporting sole must be down even while the upper body follows.
  if (pivot || transfer.support !== 'free') blend.foot = pose.foot
  // Follow the actual lip during the catch. Blending the outgoing
  // local hand coordinates would drag both gloves down with the body.
  if (mode === 'hang' && p.travel.hold?.fromWater) {
    // Set the forward glove on the plank first. The other finishes
    // its underwater pull before coming up beside it.
    const t = p.travel
    const u = time / transfer.duration
    const face = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x) - p.yaw
    const c = Math.cos(face),
      s = Math.sin(face)
    blend.hand = (side) => {
      const a = transfer.limbs[side > 0 ? 1 : 0].hand!
      const b = pose.hand!(side)
      const lead = side === t.front
      const load = lead ? ease(u / 0.78) : ease((u - 0.115) / 0.855)
      const reach = 4 * load * (1 - load)
      // Carry the trailing wrist around the shoulder, even when
      // turning sharply to reach a different gap between the posts.
      const sweep = Math.max(0, 0.71 - a[0]) * ease(u / 0.475) * (1 - load)
      const x = a[0] + (b[0] - a[0]) * load + sweep
      const lateral = 0.237 * side + (b[1] - 0.237 * side) * ease((u - 0.4) / 0.52)
      const y = a[1] + (lateral - a[1]) * load + (lead ? 0.11 : 0.29) * side * reach
      const z = a[2] + (b[2] - a[2]) * load + 0.023 * reach
      const inside = Math.max(0, (x - b[0]) * c + (y - b[1]) * s + 0.158 * ease((b[2] - z) / 0.212))
      return [x - inside * c, y - inside * s, z]
    }
  } else if (mode === 'hang' && p.travel.hold?.fromClimb) {
    // The high hand meets the rim first. The trailing glove releases
    // its lower hold and sweeps out as the weight transfers across.
    const u = time / transfer.duration
    blend.hand = (side) => {
      const a = transfer.limbs[side > 0 ? 1 : 0].hand!
      const b = pose.hand!(side)
      const progress = ease(a[2] > 1.62 ? u / 0.66 : (u - 0.109) / 0.891)
      const lift = Math.sin(Math.PI * progress)
      return [
        a[0] + (b[0] - a[0]) * progress - 0.072 * lift,
        a[1] + (b[1] - a[1]) * progress + side * 0.039 * lift,
        a[2] + (b[2] - a[2]) * progress,
      ]
    }
  } else if (mode === 'hang' || p.travel.edge) blend.hand = pose.hand
  if (transfer.support === 'landing' || transfer.support === 'line') {
    if (transfer.support === 'landing') blend.kneeOut = pose.kneeOut
    blend.hips = pose.hips ?? pose.gait?.height
    blend.hipX = pose.hipX
    blend.duck = pose.duck
  }
  return blend
}

function motionPose(p: Flight['pilot']): BoardingPose {
  const t = p.travel
  if (t.mode === 'ground') {
    const pose = pilotPose(p)
    // A relaxed pilot carries a little more weight over the rear foot.
    // Unwind that small opposition before the arms drive the next stride.
    const rest = ease(1 - pose.gait.walk) * (1 - t.crouch) * (1 - t.landing)
    pose.gait.height += rest * 0.019
    pose.gait.pelvis -= rest * 0.118
    pose.gait.shift -= rest * 0.023
    pose.action.hipRoll -= rest * 0.046
    pose.action.swing -= rest * 0.156
    pose.action.lean += rest * 0.046
    pose.action.head += rest * 0.006
    // Fast compression, longer recovery. The spring comes to rest with
    // zero velocity so a short landing does not pop the helmet back up.
    const age = 1 - t.landing
    const sink = t.impact * 6.75 * age * t.landing * t.landing * (1 - 0.31 * p.blend)
    pose.gait.height -= sink + 0.315 * t.crouch
    // Let the arms balance a two-foot landing and the neck absorb the
    // last part of the compression. Running keeps its counter-swing.
    pose.action.brake += 1.92 * sink * (1 - p.effort)
    pose.action.head += 0.19 * sink
    // Let the gloves clear the knees while the arms counter the
    // forward weight of a low landing or a change of heading.
    const gather = (1 - p.blend) * sink
    pose.action.spread += 1.29 * sink + 1.03 * gather
    pose.action.fold += 2.1 * gather
    // Let the arms float away from the jacket as the water rises.
    // Keep the counter-swing of the planted stride underneath it.
    if (p.bed) {
      const waist = ease((t.waterZ - p.z - 0.12) / 0.87)
      pose.action.spread += 0.37 * waist
      pose.action.fold += 0.76 * waist
      pose.action.swing *= 1 - 0.46 * waist
      const step = pose.foot
      pose.foot = (side) => {
        const sole = step(side)
        const boot = p.feet[side > 0 ? 1 : 0]
        sole.clearance += 0.098 * waist * ease(boot.lift / 0.093)
        return sole
      }
    }
    pose.duck = 0.65 * t.crouch + 1.92 * sink + 0.16 * t.landing
    const hipX =
      pose.hipX * (1 - t.landing) - 0.088 * t.crouch - (0.61 - 0.41 * p.blend) * sink - 0.031 * t.landing
    if (t.stop) {
      const stop = t.stop
      const c = Math.cos(stop.yaw),
        s = Math.sin(stop.yaw)
      const dx = stop.x - p.x,
        dy = stop.y - p.y
      const yaw = p.yaw - stop.yaw
      // Release the glove with the shoulder as the hips turn away.
      const turn = ease(Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))) / 1.64)
      const weight = stop.press ? ease(stop.time / 0.138) * ease((0.394 - stop.time) / 0.175) * (1 - turn) : 0
      const wall = { x: Math.cos(yaw), y: -Math.sin(yaw), gap: dx * c + dy * s - 0.093 }
      const brush = ease((0.627 - wall.gap) / 0.21) * Math.abs(wall.y) * ease(stop.time / 0.084)
      pose.action.bank -= 0.251 * wall.y * brush
      pose.action.lean -= 0.157 * wall.x * brush
      pose.action.spread *= 1 - 0.85 * brush
      pose.gait.shift -= wall.y * 0.032 * brush
      pose.action.lean += 0.122 * weight
      pose.action.swing *= 1 - 0.51 * weight
      pose.gait.height -= 0.044 * weight
      pose.duck += 0.114 * weight
      return {
        ...pose,
        hipX: hipX - 0.036 * wall.x * brush,
        twist: -0.158 * stop.side * weight,
        elbowDown: 0.61,
        wall,
        gripWeight(side) {
          return side === stop.side ? weight : 0
        },
        hand() {
          const cross = dy * c - dx * s
          return [wall.gap - 0.09 * turn, cross + (stop.side * 0.252 - cross) * ease(turn * 4), stop.z - p.z]
        },
      }
    }
    return t.scramble ? scramblingPose(p, pose, t.scramble) : { ...pose, hipX }
  }
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const grip: Point = [
    (t.grip.x - p.x) * c + (t.grip.y - p.y) * s,
    (t.grip.y - p.y) * c - (t.grip.x - p.x) * s,
    t.grip.z - p.z,
  ]
  const foot = (x: number, y: number, clearance: number, pitch = 0) => ({ x, y, clearance, pitch, yaw: 0 })
  if (t.line && t.mode !== 'mantle' && t.start.z >= t.line.top - 0.22 && t.time < t.span)
    return roofApproach(p, t.line)
  if (t.descent) return abseilPose(p, t.descent)
  if (t.ascent) return ascentPose(p, t.ascent)
  if (t.pendulum) return swingPose(p, t.pendulum)
  if (t.line?.ladder) {
    const incoming = t.fromAir && t.time < 0.15 ? jumpMotion(p, t.incomingTime, t.incomingVz) : undefined
    return ladderPose(p, t.line, incoming)
  }
  if (t.line) return ropePose(p, t.line)
  if (t.mode === 'swim') return swimPose(p)
  if (t.mode === 'hang' || t.mode === 'lower' || t.edge) return edgePose(p, grip[0], grip[1], grip[2])
  if (t.driveStep) return drivePose(p, grip)
  if (t.mode === 'wall') {
    const press = ease((-t.vz + 1) / 3.25)
    const land = ease(-t.vz / 4) * ease((1.13 - t.airGap) / 1.02)
    const face = t.wallDistance
    return {
      hips: 0.91 - 0.056 * press,
      duck: 0.14 + 0.17 * press,
      reach: 0,
      shift: t.front * 0.035,
      twist: -t.front * 0.12,
      kneeOut: 1.13,
      look: 0.18 - 0.36 * press,
      hand(side) {
        return [face - 0.025 - 0.045 * land, side * 0.23, 1.46 - side * t.front * 0.17 + 0.07 * press - 0.15 * land]
      },
      foot(side) {
        const high = side === t.front
        return foot(
          face - (high ? 0.258 + 0.076 * land : 0.375),
          side * (high ? 0.204 : 0.136),
          (high ? 0.34 - 0.11 * press : 0.045) * (1 - land),
          (high ? -0.41 : -0.24) * (1 - land),
        )
      },
    }
  }
  if (t.mode === 'vault') return vaultPose(p, grip, c, s)
  return jumpMotion(p, t.time, t.vz)
}
