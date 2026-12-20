import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import { hangBack, hangDepth, tuckHeight, palmRise } from './ledge.ts'
import { wallBelow } from './suspension.ts'

type Pilot = Flight['pilot']
export type WallStep = {
  start: number
  span: number
  height: number
  velocity: number
  speed: number
  inset: number
  cap: number
  yaw: number
  x: number
  y: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const wallLimit = 4.35
export const wallSpeed = 3.85

// A glancing approach or a late, falling jump has less momentum to
// redirect upwards. Both hands need a reachable lip above a solid wall.
export function plantWall(f: Flight, speed: number) {
  const p = f.pilot,
    t = p.travel
  const g = t.grip
  const gain = g.z - hangDepth - p.z
  if (gain < 0.09 || gain > 0.85 + 0.115 * speed + 0.114 * t.vz || g.z - t.launchZ > wallLimit) return
  const wall = wallBelow(f)
  if (!wall) return
  const span = 0.268 + 0.176 * gain
  t.driveStep = {
    start: t.time,
    span,
    height: p.z,
    velocity: t.vz,
    speed,
    ...wall,
    x: p.x,
    y: p.y,
    yaw: p.yaw,
  }
  p.vx = p.vy = p.speed = t.carry = 0
  if (t.transfer) t.transfer.duration = 0.124 + 0.023 * ease(t.vz / 4)
}

// Absorb the approach, push off a planted boot, reach full extension
// as the hands close. The vertical speed at contact survives the bend.
export function driveUp(p: Pilot, dt: number) {
  const t = p.travel,
    step = t.driveStep!
  const time = Math.min(step.span, t.time - step.start)
  const align = ease(time / 0.125)
  p.yaw = step.yaw + Math.atan2(Math.sin(t.wallFacing - step.yaw), Math.cos(t.wallFacing - step.yaw)) * align
  const gain = t.grip.z - hangDepth - step.height
  const u = time / step.span
  // Finish suspended underneath the hands. Leaving the root at the
  // collision margin would drive a shoulder through its own grip.
  const face = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x)
  p.x = mix(step.x, t.grip.x - hangBack * Math.cos(face), ease(u))
  p.y = mix(step.y, t.grip.y - hangBack * Math.sin(face), ease(u))
  const velocity = Math.min(step.velocity, (2.7 * gain) / step.span)
  const residual = velocity > 0 ? (1 - u) ** 2 : 1 - ease(time / 0.131)
  const next = step.height + gain * ease(u) + time * velocity * residual
  t.wallGrace = 0.085
  t.vz = (next - p.z) / dt
  t.rise += next - p.z - t.rise * dt * 2.75
  p.z = next
  return time >= step.span - 1e-6
}

export function drivePose(p: Pilot, grip: Point): BoardingPose {
  const t = p.travel,
    step = t.driveStep!
  const time = t.time - step.start
  const u = Math.min(1, time / step.span)
  const gain = t.grip.z - hangDepth - step.height
  const high = gain > 0.79
  const wall = grip[0] + step.inset
  const reach = ease((u - 0.28) / 0.62)
  const load = Math.sin(Math.PI * ease(time / 0.203))
  const lead = t.front
  const shift = high ? 1 - 2 * ease((u - 0.29) / 0.28) : 1
  const hips = 0.916 - 0.084 * load + reach * Math.max(palmRise(p, -1), palmRise(p, 1))
  return {
    hips,
    hipX: grip[0] - 0.45 - 0.039 * load,
    duck: 0.29 + 0.19 * load - 0.094 * reach,
    reach: 0,
    palm: reach,
    shrug: 0.053 * reach,
    shift: lead * shift * 0.059 * (1 - reach),
    roll: lead * shift * 0.112 * (1 - reach),
    twist: -lead * shift * 0.34 * (1 - reach),
    kneeOut: 0.83,
    look: 0.42 - 0.108 * reach,
    hand(side) {
      const up = side !== lead
      const grasp = ease((u - (up ? 0.29 : 0.49)) / (up ? 0.53 : 0.47))
      return [
        mix(grip[0] - 0.118, grip[0], grasp) - 0.093 * Math.sin(Math.PI * grasp),
        grip[1] + side * (0.237 + 0.066 * Math.sin(Math.PI * grasp)),
        mix(
          (up ? 1.68 : 1.22) - (up ? 0.366 : 0.256) * (1 - ease((time - 0.058) / 0.169)),
          grip[2] + 0.036 + palmRise(p, side),
          grasp,
        ),
      ]
    },
    foot(side) {
      const first = side === lead
      const toe = step.height + 0.446 + 0.066 * Math.max(0, step.velocity) - p.z
      const recover = Math.max(ease((u - (high ? 0.301 : 0.41)) / 0.465), ease((0.27 - toe) / 0.534))
      const drive = ease((u - 0.114) / 0.482)
      const lift = Math.sin(Math.PI * drive)
      // Bend the free knee before bringing the boot in. At full
      // extension the next foot is already braced for the pull-up.
      const ledge = step.cap > 0
      const second = ledge ? step.cap - p.z : grip[2] - 1.69
      const chase = ledge ? ease((u - 0.45) / 0.36) : high ? ease((u - 0.18) / 0.574) : drive
      const push = first
        ? mix(toe, 0.061, recover)
        : mix(0.022, second, drive) + (ledge ? 0.096 * Math.sin(Math.PI * chase) : 0.072 * lift)
      const wallX = ledge ? grip[0] - 0.139 : wall - 0.225
      return {
        x: first
          ? mix(wall - 0.225, grip[0] - 0.682, recover)
          : mix(grip[0] - 0.626, wallX, chase) - 0.074 * lift,
        y: side * (0.18 + 0.056 * (first ? recover : lift)),
        clearance: tuckHeight(push, hips),
        pitch: first ? mix(-0.44, -0.941, recover) : mix(-0.784, ledge ? -0.12 : -0.43, drive),
        yaw: side * 0.146,
      }
    },
  }
}
