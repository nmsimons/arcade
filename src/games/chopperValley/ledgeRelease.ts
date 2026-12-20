import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import { mixFoot, mixHand } from './poseTransfer.ts'

type Pilot = Flight['pilot']

// The wall normal outlives the grip. The pilot can turn to spot the
// landing, then face the same lip again while the feet are still in flight.
export function pushOff(p: Pilot, face: number, across: number, drop: boolean): Release {
  const { hold, front, shift } = p.travel
  const plant = hold?.wall && !hold.posts ? front : 0
  const drift = shift?.speed ?? 0
  const speed = drop ? 0.52 * drift : 0.57 * drift + across * (2.16 - 0.372 * Math.abs(drift))
  const turn = Math.abs(speed) > 0.09 ? Math.sign(speed) : front
  return { x: Math.cos(face), y: Math.sin(face), plant, speed, turn, reach: 0 }
}

export type Release = { x: number; y: number; plant: number; speed: number; turn: number; reach: number }

export function reachBack(p: Pilot, edge: Release, side: number): Point {
  const { grip } = p.travel
  const x = Math.cos(p.yaw),
    y = Math.sin(p.yaw)
  const c = x * edge.x + y * edge.y,
    s = x * edge.y - y * edge.x
  const distance = Math.max(0.424, (grip.x - p.x) * edge.x + (grip.y - p.y) * edge.y)
  return [
    distance * c - side * 0.237 * s,
    side * 0.237 * c + distance * s,
    Math.min(1.922, grip.z - p.z + 0.036 + 0.16 * ease((distance - 0.566) / 0.26)),
  ]
}

export function releasePose(p: Pilot, edge: Release, pose: BoardingPose, blend: BoardingPose) {
  const { time, facing, start, transfer, kickTurn: kick } = p.travel
  if (!transfer) return blend
  const limb = (side: number) => transfer.limbs[side > 0 ? 1 : 0]
  const c = Math.cos(facing),
    s = Math.sin(facing)
  const across = (p.y - start.y) * c - (p.x - start.x) * s
  const forward = (p.x - start.x) * c + (p.y - start.y) * s
  const turn = p.yaw - facing
  const cos = Math.cos(turn),
    sin = Math.sin(turn)
  // Push with fixed palms. For a drop, curl the fingers back over the
  // edge before letting the wrists fall. A quick reversal can already
  // be bringing the hands forward again at the end of that arc.
  const leave = kick ? 0.04 : 0.052
  const free = ease((time - leave) / (transfer.duration - leave))
  const curl = kick ? ease((time - leave) / 0.097) : ease(time / leave)
  const open = kick ? ease((time - leave) / 0.139) : ease(time / 0.147)
  const peel = kick ? 0 : ease(time / 0.081) * (1 - ease((time - 0.088) / 0.076))
  blend.palm = transfer.palm * (1 - curl) + (pose.palm ?? 0) * free
  blend.gripWeight = (side) => limb(side).weight * (1 - free) + (pose.gripWeight?.(side) ?? 0) * free
  blend.hand = (side) => {
    const a = limb(side).hand!
    const x = a[0] - forward,
      y = a[1] - across
    const fx = x * cos + y * sin,
      fy = y * cos - x * sin,
      z = a[2] + start.z - p.z
    const out: Point = [
      fx + ((kick ? 0.458 : 0.294) - fx) * open - 0.108 * peel,
      fy + (side * 0.346 - fy) * open,
      kick ? z + (1.498 - z) * open : z + (1.468 - z) * ease((time - 0.025) / 0.204) + 0.018 * peel,
    ]
    return mixHand(out, pose, side, free, blend.gripWeight!(side))
  }
  if (kick) {
    // The first centimetres of lift go into the elbows. Drive off
    // the planted toe against a wall, let both boots trail under an eave.
    const lift = Math.max(0, p.z - start.z)
    const pull = lift * Math.exp(-time / 0.071) * (1 - ease((time - 0.085) / 0.129))
    blend.hips = blend.hips! - 0.76 * pull
    blend.hipX = blend.hipX! + 0.19 * pull
    blend.foot = (side) => {
      const plant = side === edge.plant
      const delay = plant ? 0.032 : 0
      const u = ease((time - delay) / (transfer.duration - delay))
      const foot = mixFoot(limb(side).foot, pose.foot!(side), u)
      const press = plant ? 1 - ease((time - 0.023) / 0.114) : 0
      foot.x -= forward * press
      foot.y -= across * press
      foot.clearance -= (plant ? 1.41 : 0.81) * pull
      return foot
    }
  } else if (time > 0) {
    // On a low case the ground arrives before the arms come down.
    const { vz, airGap } = p.travel
    const remaining = (Math.sqrt(vz * vz + 48 * airGap) + vz) / 24
    if (time + remaining < transfer.duration) {
      const finish = ease(time / (time + remaining))
      blend.foot = (side) => mixFoot(limb(side).foot, pose.foot!(side), finish)
    }
  }
  return blend
}
