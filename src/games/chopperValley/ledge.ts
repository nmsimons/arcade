import { gripOffset } from './shimmy.ts'
import { suspension } from './suspension.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import { ease } from './gait.ts'

type Pilot = Flight['pilot']
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const hangBack = 0.47
export const hangDepth = 1.86
export const lowerTime = 0.7
export function palmRise(p: Pilot, side: number) {
  return p.travel.grip.palms?.[side > 0 ? 1 : 0] ?? 0
}
// As in L.A.B., climb in lip space. Pull vertically before moving across,
// then stand over the planted boot. Play the same contacts backwards on descent.
function progress(p: Pilot) {
  const t = p.travel
  return t.mode === 'lower'
    ? Math.min(1, Math.max(0, (t.span - t.time) / lowerTime))
    : t.mode === 'mantle'
      ? Math.min(1, t.time / t.span)
      : 0
}

export function climbEdge(p: Pilot) {
  const t = p.travel,
    u = progress(p)
  const face = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x)
  const turn = face - t.facing
  const pivot = t.span - lowerTime
  const rotation = t.mode === 'lower' && pivot > 0 ? ease(t.time / pivot) : ease((1 - u) / 0.36)
  p.yaw = t.facing + Math.atan2(Math.sin(turn), Math.cos(turn)) * rotation
  const across = ease((u - 0.39) / 0.604)
  const rise = ease(u / 0.712)
  const down = t.mode === 'lower'
  p.x = mix(down ? t.grip.x - hangBack * Math.cos(face) : t.start.x, t.end.x, across)
  p.y = mix(down ? t.grip.y - hangBack * Math.sin(face) : t.start.y, t.end.y, across)
  p.z = mix(down ? Math.max(t.lowerFloor, t.grip.z - hangDepth) : t.start.z, t.end.z, rise)
}

// Hold the support boot in world space as the pilot turns to back
// over the edge. Pick up the unweighted boot first, then change feet.
export function pivotPose(p: Pilot): BoardingPose {
  const t = p.travel
  const from = t.transfer!
  const u = t.time / (t.span - lowerTime)
  const turn = p.yaw - t.facing
  const remaining = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x) - p.yaw
  const finish = Math.atan2(Math.sin(remaining), Math.cos(remaining))
  const c = Math.cos(turn),
    s = Math.sin(turn)
  const first = from.limbs[0].foot.clearance > from.limbs[1].foot.clearance ? -1 : 1
  const weight = Math.sin(Math.PI * u)
  return {
    hips: mix(from.hips, 0.955, ease(u)) - 0.075 * weight,
    duck: from.duck * (1 - ease(u)) + 0.2 * weight,
    shift: -first * 0.045 * Math.sin(2 * Math.PI * u),
    twist: Math.sign(turn) * weight * 0.28,
    reach: 0,
    foot(side) {
      const a = from.limbs[side > 0 ? 1 : 0].foot
      const progress = ease((u - (side === first ? 0 : 0.544)) / 0.456)
      const lift = Math.sin(Math.PI * progress)
      return {
        x: mix(c * a.x + s * a.y, -side * 0.13 * Math.sin(finish), progress),
        y: mix(c * a.y - s * a.x, side * 0.13 * Math.cos(finish), progress) + side * 0.112 * lift,
        clearance: a.clearance * (1 - progress) + 0.114 * lift,
        pitch: a.pitch * (1 - progress),
        yaw: mix(a.yaw - turn, finish + side * 0.09, progress),
      }
    },
  }
}

// Keep the ankle below the hip through a deep tuck. On the other
// side of that point the knee solver has two almost identical bends
// and can swing through the wrong one in a single frame.
export function tuckHeight(clearance: number, hips: number) {
  const limit = hips - 0.39
  const blend = Math.max(0, 0.08 - Math.abs(limit - clearance))
  return Math.min(limit, clearance) - (blend * blend) / 0.32
}

export function edgePose(p: Pilot, lip: number, lateral: number, height: number): BoardingPose {
  const t = p.travel,
    u = progress(p),
    lead = t.front
  const load = (t.shift?.load ?? 0) * (1 - ease(u / 0.245))
  const depth = Math.hypot(t.end.x - t.grip.x, t.end.y - t.grip.y)
  const fold = ease((u - 0.19) / 0.355) * (1 - ease((u - 0.665) / 0.335))
  const drive = ease((u - 0.315) / 0.262) * (1 - ease((u - 0.632) / 0.311))
  const press = ease((u - 0.1) / 0.44) * (1 - ease((u - 0.56) / 0.4))
  // A short drop ends on the pavement. Release the hands as the
  // ankles come back under the hips, before handing off to walking.
  const loaded = t.mode === 'lower' && t.lowerFloor >= t.grip.z - hangDepth ? ease(u / 0.27) : 1
  const facing = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x) - p.yaw
  function palm(side: number): [number, number, number] {
    const hand = t.shift && gripOffset(t.shift, side)
    const offset = side * 0.237 + (hand?.offset ?? 0)
    return [
      lip - offset * Math.sin(facing) - 0.053 * (hand?.lift ?? 0),
      lateral + offset * Math.cos(facing),
      height + palmRise(p, side) + 0.036 + 0.03 * (hand?.lift ?? 0),
    ]
  }
  const hang = t.hold && u < 0.365 ? suspension(p, lip, height, load, palm) : undefined
  const weight = hang ? loaded * (1 - ease((u - 0.018) / 0.347)) : 0
  const hips = mix(0.955 - 0.358 * fold + 0.052 * load, hang?.hips ?? 0, weight)
  return {
    hips,
    hipX: mix(0.045 * drive, hang?.hipX ?? 0, weight),
    roll: mix(-lead * 0.125 * drive, hang?.roll ?? 0, weight),
    shrug: (hang?.shrug ?? 0) * weight,
    palm: loaded,
    duck: mix(
      0.32 * loaded + 0.16 * load + 1.08 * press + 0.108 * drive - 0.32 * ease((u - 0.78) / 0.22),
      hang?.duck ?? 0,
      weight,
    ),
    shift: mix(lead * (-0.051 * press + 0.141 * drive), hang?.shift ?? 0, weight),
    kneeOut: mix(0.736 * loaded * (1 - ease((u - 0.487) / 0.276)) - 0.089 * fold, hang?.kneeOut ?? 0, weight),
    twist: mix(lead * (-0.31 * press + 0.53 * drive), hang?.twist ?? 0, weight),
    look: mix(0.19 * loaded * (1 - u) - 0.137 * drive, hang?.look ?? 0, weight),
    glance: (hang?.glance ?? 0) * weight,
    reach: 0,
    gripWeight(side) {
      return loaded * (1 - ease((u - (side === lead ? 0.469 : 0.527)) / 0.23))
    },
    hand: palm,
    foot(side) {
      const front = side === lead
      const lift = front ? ease((u - 0.221) / 0.323) : ease((u - 0.49) / 0.297)
      const swing = front ? ease((u - 0.543) / 0.176) : ease((u - 0.71) / 0.254)
      // Heel folds back before the toe comes forward over the edge.
      const back = front
        ? -0.264 - 0.099 * Math.sin(Math.PI * lift)
        : -0.29 - 0.259 * drive - 0.123 * Math.sin(Math.PI * lift)
      const x = mix(back, depth, swing)
      // On a pitched canopy the boot lands farther up the slope than
      // the grip. Bring it onto that plane before the heel settles.
      const rise = t.end.z - t.grip.z
      const pitch = palmRise(p, side) / 0.237
      const sole = mix(front ? 0.19 : 0.04, height + 0.097, lift) + (rise - 0.097 + pitch * 0.13) * swing
      const suspended = hang?.foot(side)
      const blend = (v: number, other?: number) => mix(v, other ?? v, weight)
      return {
        x: blend(loaded * (lip + x), suspended?.x),
        y: blend(side * (0.13 + (front ? 0.159 : 0.018) * fold * (1 - swing)), suspended?.y),
        clearance: tuckHeight(blend(loaded * sole, suspended?.clearance), hips),
        slope: Math.atan2(rise, Math.max(0.23, depth)) * swing,
        camber: Math.atan(side * pitch) * swing,
        pitch: blend(
          -loaded * (front ? 0.295 + 0.085 * lift : 0.398 + 0.325 * drive) * (1 - swing),
          suspended?.pitch,
        ),
        yaw: blend(side * (0.09 + (front ? 0.514 : 0.037) * fold * (1 - swing)), suspended?.yaw),
      }
    },
  }
}
