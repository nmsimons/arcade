import type { Flight } from './flight.ts'
import type { FootInput } from './pilot.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import { tuckHeight } from './ledge.ts'
import {
  ridgeDepth,
  stepFeet,
  matchGrip,
  nearestGrip,
  nextGrip,
  type Face,
  type Stance,
  type Axis,
} from './holds.ts'

type Pilot = Flight['pilot']
type Reach = {
  to: Stance
  match: boolean
  direction: number
  phase: number
  duration: number
  speed: number
  step?: { first: number; change: number; overlap: number }
  flight: number
}
export type Climb = {
  face: Face
  at: Stance
  x: number
  y: number
  bottom: number
  yaw: number
  load: number
  move?: Reach
  jump?: Axis
  start?: Axis
  grips: number
  aim?: Axis
  rest?: number
  flightVelocity?: { x: number; y: number; z: number }
}
const mix = (a: number, b: number, w: number) => a + (b - a) * w
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const arc = (t: number) => 4 * t * (1 - t)

export function climbOn(
  face: Face,
  p: Pilot,
  x: number,
  y: number,
  bottom: number,
  yaw: number,
): Climb | undefined {
  const u = (p.y - y) * Math.cos(yaw) - (p.x - x) * Math.sin(yaw)
  const at = nearestGrip(face, u, p.z - bottom)
  if (!at) return
  const load = 0.185 + 0.175 * Math.hypot(at.u - u, at.z + bottom - p.z)
  return { face, at, x, y, bottom, yaw, load, grips: 0 }
}

function direction(p: Pilot, climb: Climb, m: FootInput) {
  const t = p.travel,
    c = Math.cos(climb.yaw),
    s = Math.sin(climb.yaw)
  const up = m.climb ?? m.x * c + m.y * s
  const across = m.across ?? m.y * c - m.x * s
  const force = Math.hypot(across, up)
  // Continue the approach while the camera comes round. Steering or
  // centring the stick immediately gives wall-relative control back.
  if (t.ascending) {
    const start = (climb.start ??= { up, across })
    if (
      force < 0.12 ||
      across * start.across + up * start.up < 0.895 * force * Math.hypot(start.across, start.up)
    )
      t.ascending = false
    else return { across: 0, up: Math.min(1, force) }
  }
  return { up, across }
}

// Shift over the planted toe before stepping through. On a long reach
// the nearer leg can only carry the first part of the pull.
function transfer(from: Stance, to: Stance) {
  if (from.leftBoot === to.leftBoot || from.rightBoot === to.rightBoot)
    return { first: 0, change: 0, overlap: 0 }
  const span = (step: Stance, side: number, t: number) => {
    const toe = side < 0 ? step.leftBoot : step.rightBoot
    const x = 0.286 + mix(from.depth, to.depth, t) - toe.depth
    const y = Math.max(0.0, side * (toe.u - mix(from.u, to.u, t)) - 0.127)
    const z = 0.723 + mix(from.z, to.z, t) - toe.z
    return x * x + y * y + z * z
  }
  let change = 0.5,
    first = 1,
    low = Infinity
  for (const t of [0.5, 0.436, 0.564]) {
    const late = Math.min(1, t + 0.095),
      early = t - 0.095
    const left = Math.max(span(to, -1, early), span(from, 1, late))
    const right = Math.max(span(to, 1, early), span(from, -1, late))
    const score = Math.min(left, right) + 0.7 * Math.abs(t - 0.5)
    if (score < low) {
      low = score
      change = t
      first = left < right ? -1 : 1
    }
  }
  // For a long pull the trailing leg peels off sooner. Keep the
  // hips within leg reach instead of tugging them down mid-step.
  const overlap = 0.092 + 0.279 * ease((low - 0.945) / 0.41)
  return { first, change, overlap }
}

function reach(from: Stance, to: Stance, leap: boolean) {
  const du = to.u - from.u,
    dz = to.z - from.z
  const match = matchGrip(from, to)
  const direction = match || leap ? Math.sign(du) || 1 : from.left === to.left ? 1 : -1
  const flight = leap ? 0.514 - 0.05 * dz : 0
  const step = leap ? undefined : transfer(from, to)
  const duration = flight
    ? flight + 0.235
    : match
      ? 0.257 + 0.302 * Math.abs(du)
      : Math.max(step?.first ? 0.324 : 0.218, 0.112 + Math.hypot(du, dz) * (dz < 0 ? 0.293 : 0.248))
  return { to, phase: 0, step, speed: 1, match, direction, flight, duration }
}

// Take the weight, fly on a ballistic arc, then absorb the catch.
// Flight starts and ends at the actual neighbouring stances.
function bound(move: Reach) {
  const elapsed = move.phase * move.duration
  const push = ease(elapsed / 0.094)
  const air = clamp((elapsed - 0.094) / move.flight)
  const catchTime = clamp((elapsed - 0.094 - move.flight) / 0.141)
  return { push, air, catchTime }
}

export function moveOnFace(p: Pilot, r: Climb, m: FootInput, dt: number) {
  const t = p.travel,
    c = Math.cos(r.yaw),
    s = Math.sin(r.yaw)
  const input = direction(p, r, m)
  if (t.mode === 'air') t.buffer = 0
  if (t.buffer) {
    t.buffer = 0
    if (Math.hypot(input.across, input.up) < 0.19) return 'leave'
    r.jump = input
  }
  const weight = ease(t.time / r.load)
  const from = r.at
  if (weight === 1 && !r.move) {
    const { across, up } = r.jump ?? input
    const vertical = Math.abs(up) > 0.75 * Math.abs(across)
    if (vertical && up > 0.16 && Math.max(from.left.z, from.right.z) >= r.face.height - 0.61) return 'rim'
    if (vertical && up < -0.14 && from.z <= 0.279) return 'ground'
    const to = nextGrip(r.face, from, across, up, !!r.jump)
    if (to) {
      const goal = r.jump ? to : stepFeet(r.face, from, to, nextGrip(r.face, to, across, up))
      r.move = reach(from, goal, !!r.jump)
    } else if (r.jump) return 'leave'
    r.jump = undefined
  }
  const move = r.move
  // When a normal reach runs out, coil over the feet and sight the
  // next usable ledge. The grips stay fixed through the preparation.
  const aim = (r.aim ??= { across: 0, up: 0 })
  r.rest = clamp((r.rest ?? 0) + dt * (move ? -6 : 2.6))
  const looking = !move && weight === 1 && nextGrip(r.face, from, input.across, input.up, true)
  const gain = Math.min(1, dt * (move ? 24 : 8))
  aim.up += ((looking ? input.up : 0) - aim.up) * gain
  aim.across += ((looking ? input.across : 0) - aim.across) * gain
  let u = from.u,
    z = from.z,
    depth = from.depth
  if (move) {
    const to = move.to
    const drive = Math.min(1, Math.hypot(input.across, input.up))
    if (!move.flight) {
      const du = to.u - from.u,
        dz = to.z - from.z
      const reverse = du * input.across + dz * input.up < -0.51 * Math.hypot(du, dz)
      const rate = r.jump ? 1.24 : reverse ? -1 : drive < 0.12 ? 1 : 0.52 + 0.48 * drive
      move.speed += Math.max(-dt * 21, Math.min(dt * 21, rate - move.speed))
    }
    move.phase = clamp(move.phase + (dt * move.speed) / move.duration)
    let load = mix(move.phase, ease(move.phase), move.match ? 0.86 : 0.37)
    let rise = 0,
      back = (move.match ? 0.065 : 0.033) * arc(load)
    if (move.flight) {
      const { push, air, catchTime } = bound(move)
      load = air
      t.mode = air > 0 && air < 1 ? 'air' : 'climb'
      rise = 9 * move.flight ** 2 * air * (1 - air) - 0.048 * arc(push) - 0.046 * arc(catchTime)
      back = 0.201 * arc(air)
    }
    u = mix(from.u, to.u, load)
    z = mix(from.z, to.z, load) + rise
    depth = mix(from.depth, to.depth, load) + back
    if (move.phase === 0) r.move = undefined
    if (move.phase === 1) {
      r.at = to
      r.grips++
      r.move = undefined
    }
  }
  const back = 0.351 + depth
  t.grip.x = r.x - s * u
  t.grip.y = r.y + c * u
  t.end.x = t.grip.x + 0.44 * c
  t.end.y = t.grip.y + 0.44 * s
  const angle = r.yaw - t.facing
  p.yaw = t.facing + Math.atan2(Math.sin(angle), Math.cos(angle)) * weight
  const oldX = p.x,
    oldY = p.y,
    oldZ = p.z
  p.x = mix(t.start.x, t.grip.x - c * back, weight)
  p.y = mix(t.start.y, t.grip.y - s * back, weight)
  p.z = mix(t.start.z, r.bottom + z, weight)
  if (t.mode === 'air') {
    const velocity = (r.flightVelocity ??= { x: 0, y: 0, z: 0 })
    velocity.x = (p.x - oldX) / dt
    velocity.y = (p.y - oldY) / dt
    velocity.z = (p.z - oldZ) / dt
  } else r.flightVelocity = undefined
}

// A pivot keeps the inside palm fixed. For a long traverse the trailing
// hand comes in to share its partner's jug before the leader reaches out.
export function facePose(p: Pilot, r: Climb): BoardingPose {
  const from = r.at,
    m = r.move,
    to = m?.to ?? from
  const phase = m?.phase ?? 0
  const lead = m?.direction ?? 0,
    matching = !!m?.match
  const jump = m?.flight ? bound(m) : undefined
  const air = jump?.air ?? 0
  const bob = jump ? arc(air) : Math.sin(phase * Math.PI)
  const load = jump ? arc(jump.push) + arc(jump.catchTime) : 0
  const nudge = jump?.push ?? 0
  const c = Math.cos(r.yaw),
    s = Math.sin(r.yaw)
  const u = (p.y - r.y) * c - (p.x - r.x) * s
  const z = p.z - r.bottom
  const back = (r.x - p.x) * c + (r.y - p.y) * s
  const breathe = Math.sin(p.travel.time * 2.9)
  const support = mix(from.right.z - from.left.z, to.right.z - to.left.z, ease(phase))
  const lift = mix(from.rightBoot.z - from.leftBoot.z, to.rightBoot.z - to.leftBoot.z, ease(phase))
  const travel = lead * bob
  const gaze = r.aim?.across ?? 0,
    high = r.aim?.up ?? 0
  const ready = Math.hypot(gaze, high)
  const rest = ease(r.rest ?? 0)
  const sway = rest * Math.sin(p.travel.time * 2.11)
  const hips =
    0.854 -
    0.082 * ready +
    0.013 * sway +
    0.014 * breathe -
    0.089 * load +
    0.031 * Math.sin(phase * Math.PI * 2)
  return {
    reach: 0,
    hips,
    hipX: -0.067 - 0.039 * ready + 0.016 * sway - 0.066 * load + (matching ? 0.012 : -0.018) * bob,
    shift: 0.069 * gaze + 0.029 * sway + 0.09 * support - 0.063 * lift + 0.045 * travel,
    twist: 0.135 * gaze + 0.068 * sway - 0.246 * support - 0.17 * travel,
    duck: 0.162 + 0.078 * ready + 0.023 * rest * breathe + 0.17 * load + (matching ? -0.004 : 0.067) * bob,
    roll: 0.088 * gaze + 0.054 * sway + 0.217 * support + 0.109 * travel,
    shrug: 0.042 + 0.047 * ready + 0.014 * sway + 0.033 * bob + 0.03 * load,
    kneeOut: 1.45 - 0.167 * bob,
    look: 0.341 + 0.222 * high + 0.056 * sway + 0.047 * breathe + 0.126 * bob,
    glance: 0.564 * gaze + 0.117 * rest * breathe + 0.5 * travel + 0.171 * support,
    elbowDown: 1,
    elbowOut: 0.246 + (matching ? 0.838 * bob : 0),
    hand(side) {
      const left = side < 0,
        leading = side === lead
      const a = left ? from.left : from.right,
        b = left ? to.left : to.right
      if (jump) {
        // Follow the body in free flight and extend out to the catch.
        // Interpolating the world anchors here drags the wrists down
        // through the chest at the apex of a descending leap.
        const lift = arc(air)
        const lateral = clamp(Math.abs(to.u - from.u) / 1.61)
        const leave = ease(air / 0.359),
          reach = ease((air - (leading ? 0.44 : 0.566)) / (leading ? 0.55 : 0.511) + jump.catchTime * 0.32)
        const meet = ease((air - 0.81) / 0.19)
        const sideReach = side * (0.29 + 0.235 * lateral * lift) + 0.128 * lead
        const high = leading
          ? 1.724 + 0.116 * ease(air / 0.31) - 0.197 * lateral
          : 1.316 + 0.103 * ease(air / 0.55)
        const pass = (a: number, b: number, c: number, world: number) =>
          mix(mix(mix(a, b, leave), c, reach), world, meet)
        return [
          pass(0.337 + from.depth - a.depth, 0.167, 0.337 + to.depth - b.depth, back - b.depth - 0.014),
          pass(a.u - from.u, sideReach, b.u - to.u, b.u - u),
          pass(a.z - from.z + 0.052, high, b.z - to.z + 0.052, b.z - z + 0.052),
        ]
      }
      const progress =
        a === b
          ? 0
          : matching
            ? leading
              ? ease((phase - 0.414) / 0.409)
              : ease((phase - 0.004) / 0.357)
            : ease((phase - 0.017) / 0.821)
      const curl = Math.sin(progress * Math.PI)
      const tuck = matching && !leading ? 0.128 * progress * (1 - ease((phase - 0.884) / 0.116)) : 0
      return [
        back - mix(a.depth, b.depth, progress) - 0.014 - 0.073 * curl,
        mix(a.u, b.u, progress) - u + side * (tuck + 0.057 * curl),
        mix(a.z, b.z, progress) - z + 0.052 + (matching ? -0.067 : 0.039) * curl,
      ]
    },
    foot(side) {
      const a = side < 0 ? from.leftBoot : from.rightBoot,
        b = side < 0 ? to.leftBoot : to.rightBoot
      const first = m?.step?.first,
        cut = m?.step?.change ?? 0.5
      const overlap = m?.step?.overlap ?? 0
      const progress = jump
        ? ease((air - 0.225) / 0.737)
        : !first
          ? ease((phase - 0.062) / 0.874)
          : first === side
            ? ease(phase / (cut + overlap))
            : ease((phase - cut + overlap) / (1 + overlap - cut))
      const step = Math.min(1, Math.hypot(a.u - b.u, a.z - b.z) / 0.347)
      const curl = jump ? arc(air) : step * Math.sin(Math.PI * progress)
      let x =
        back -
        mix(a.depth + (a.width ? 0.223 : 0.248), b.depth + (b.width ? 0.223 : 0.248), progress) -
        0.121 * curl
      let y = mix(a.u, b.u, progress) - u + side * (0.052 * curl - 0.027)
      if (side * y < 0.118) y = side * (0.085 + 0.033 * Math.max(0, 1 + (side * y - 0.118) / 0.066) ** 2)
      let height = mix(a.z, b.z, progress) - z - 0.009 + 0.087 * curl
      if (jump) {
        const take = ease(air / 0.342),
          land = ease((air - 0.642) / 0.358)
        const fly = (a: number, b: number, c: number) => mix(mix(a, b, take), c, land)
        const plant = ease((air - 0.896) / 0.104)
        x = mix(
          fly(
            from.depth - a.depth + (a.width ? 0.128 : 0.103),
            side === lead ? 0.064 : -0.146,
            to.depth - b.depth + (b.width ? 0.128 : 0.103),
          ),
          x,
          plant,
        )
        x -= 0.074 * arc(air)
        y = mix(
          fly(a.u - from.u - side * 0.027, side * 0.241 - lead * 0.142, b.u - to.u - side * 0.027),
          y,
          plant,
        )
        height = mix(
          fly(a.z - from.z - 0.009, side === lead ? 0.291 : 0.036, b.z - to.z - 0.009),
          height,
          plant,
        )
      }
      const clearance = tuckHeight(Math.max(r.bottom - p.z, height), hips + 0.065)
      const rock = ridgeDepth(r.face.holds, r.face.surface, u + y + side * 0.04, z + clearance)
      x = Math.min(x, back - rock - 0.216)
      return {
        x,
        y,
        clearance,
        pitch: -0.327 - 0.274 * curl - 0.17 * nudge * (1 - air),
        yaw: side * (0.169 + 0.19 * curl),
      }
    },
  }
}
