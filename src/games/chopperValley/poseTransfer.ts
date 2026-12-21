import type { BoardingPose } from './crew.ts'
import type { Point } from './flight.ts'
import { ease } from './gait.ts'

// Sample once before a change of support. Keeping the callbacks themselves
// would leave the previous pose reading the next move's time and contacts.
export function capturePose(pose: BoardingPose, duration: number, start = 0) {
  return {
    duration,
    start,
    support: 'free' as 'free' | 'step' | 'landing' | 'line',
    roll: pose.roll ?? 0,
    shrug: pose.shrug ?? 0,
    palm: pose.palm ?? 0,
    glance: pose.glance ?? 0,
    hipX: pose.hipX ?? 0,
    hips: pose.hips ?? pose.gait?.height ?? 0.96,
    duck: pose.duck,
    gait: pose.gait,
    action: pose.action,
    recovery: pose.recovery ?? 0,
    elbowDown: pose.elbowDown ?? 0,
    elbowOut: pose.elbowOut ?? 0,
    kneeOut: pose.kneeOut ?? 0,
    twist: pose.twist ?? 0,
    look: pose.look ?? 0,
    shift: pose.shift ?? pose.gait?.shift ?? 0,
    limbs: [-1, 1].map((s) => ({
      foot: pose.foot!(s),
      hand: pose.hand?.(s),
      weight: pose.hand ? (pose.gripWeight?.(s) ?? 1) : 0,
    })),
  }
}

// Keep the footprints exactly on their marks through the first reach
// (or last release). Only the body needs to blend into the standing pose.
export function atDoor(
  from: ReturnType<typeof capturePose>,
  pose: BoardingPose,
  time: number,
  ground: number,
) {
  const joined = transferPose({ ...from, hips: from.hips + ground }, pose, time)
  joined.foot = pose.foot
  joined.gripWeight = pose.gripWeight
  return joined
}

type Foot = ReturnType<NonNullable<BoardingPose['foot']>>

export function mixFoot(a: Foot, b: Foot, u: number): Foot {
  const mix = (x: number, y: number) => x + (y - x) * u
  return {
    ...b,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    clearance: mix(a.clearance, b.clearance),
    pitch: mix(a.pitch, b.pitch),
    lift: mix(a.lift ?? 0, b.lift ?? 0),
    slope: mix(a.slope ?? 0, b.slope ?? 0),
    camber: mix(a.camber ?? 0, b.camber ?? 0),
    yaw: a.yaw + u * Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)),
  }
}

// Mix only the loaded portions of the two reaches. A zero-weight
// target must not pull a planted hand off its mark.
export function mixHand(
  a: Point | undefined,
  to: BoardingPose,
  side: number,
  u: number,
  weight: number,
): Point {
  const b = to.hand?.(side)
  if (!a) return b ?? [0, 0, 0]
  const portion = b ? (u * (to.gripWeight?.(side) ?? 1)) / Math.max(0.0001, weight) : 0
  if (!b || !portion) return [...a]
  return a.map((v, i) => v + (b[i] - v) * portion) as Point
}

export function transferPose(
  from: ReturnType<typeof capturePose>,
  to: BoardingPose,
  time: number,
): BoardingPose {
  const u = ease((time - from.start) / from.duration)
  const mix = (a: number, b: number) => a + (b - a) * u
  const limb = (side: number) => from.limbs[side > 0 ? 1 : 0]
  const weight = (side: number) => (to.hand ? (to.gripWeight?.(side) ?? 1) : 0)
  const gait = to.gait ?? from.gait
  const action = to.action ?? from.action
  // Preserve the arm drive and the orientation of the pelvis through
  // contact. Otherwise both arms fall to rest before the palms load.
  const motion = action && { ...action }
  if (motion) {
    for (const name of Object.keys(motion) as (keyof typeof motion)[]) {
      motion[name] = mix(from.action?.[name] ?? 0, to.action?.[name] ?? 0)
    }
  }
  return {
    ...to,
    action: motion,
    gait: gait && {
      ...gait,
      walk: mix(from.gait?.walk ?? 0, to.gait?.walk ?? 0),
      run: mix(from.gait?.run ?? 0, to.gait?.run ?? 0),
      pelvis: mix(from.gait?.pelvis ?? 0, to.gait?.pelvis ?? 0),
      lead: mix(from.gait?.lead ?? 0, to.gait?.lead ?? 0),
    },
    recovery: mix(from.recovery, to.recovery ?? 0),
    elbowDown: mix(from.elbowDown, to.elbowDown ?? 0),
    elbowOut: mix(from.elbowOut, to.elbowOut ?? 0),
    kneeOut: mix(from.kneeOut, to.kneeOut ?? 0),
    twist: mix(from.twist, to.twist ?? 0),
    look: mix(from.look, to.look ?? 0),
    roll: mix(from.roll, to.roll ?? 0),
    shrug: mix(from.shrug, to.shrug ?? 0),
    palm: mix(from.palm, to.palm ?? 0),
    glance: mix(from.glance, to.glance ?? 0),
    hipX: mix(from.hipX, to.hipX ?? 0),
    hips: mix(from.hips, to.hips ?? to.gait?.height ?? 0.96),
    duck: mix(from.duck, to.duck),
    shift: mix(from.shift, to.shift ?? to.gait?.shift ?? 0),
    foot(side) {
      return mixFoot(limb(side).foot, to.foot!(side), u)
    },
    gripWeight(side) {
      return mix(limb(side).weight, weight(side))
    },
    hand(side) {
      const a = limb(side)
      return mixHand(a.hand, to, side, u, mix(a.weight, weight(side)))
    },
  }
}
