import type { Flight, Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import type { BoardingPose } from './crew.ts'
import { ease, soleFrame } from './gait.ts'
import { hangBack, hangDepth } from './ledge.ts'
import { naturalGround } from './valley.ts'
import { cord, integrate, sweep, type Cord } from './cord.ts'
import { ropeStroke, haulSpeed } from './ropeClimb.ts'

type Pilot = Flight['pilot']
type Knot = { d: number; z: number; length: number }
type Sample = (x: number, y: number) => number | undefined
type Route = {
  x: number
  y: number
  yaw: number
  c: number
  s: number
  profile: Knot[]
  pins: Point[]
  length: number
  lip: boolean
}

export type Descent = Route & {
  speed: number
  travel: number
  offset: number
  load: number
  brake: number
  lean: number
  velocity: number
  pull: number
  guide: number
  grade: number
  rope: Cord
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clipTime = 0.383
const tailLength = 1.04

export function canLower(p: Pilot) {
  const t = p.travel
  return (
    !!t.hold &&
    !t.hold.fromWater &&
    !t.hold.openSpan &&
    !!t.hold.wall &&
    t.hold.floor >= 0 &&
    t.grip.z - t.hold.floor > 2.71
  )
}

function rig(r: Route): Descent {
  const [x, y, top] = r.pins[0]
  return {
    ...r,
    grade: r.lip ? 5 : (r.profile[0].z - r.profile[1].z) / 0.44,
    speed: 0,
    travel: 0,
    offset: 0,
    load: 0,
    brake: 0,
    lean: 0,
    velocity: 0,
    pull: 0,
    guide: 1,
    rope: cord({ x, y, top }, top, tailLength),
  }
}

export function fromRim(p: Pilot, sample: Sample) {
  if (!canLower(p)) return
  const { grip: g, end, hold } = p.travel
  const yaw = Math.atan2(end.y - g.y, end.x - g.x)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const inset = hold!.wall!.inset
  const x = g.x + c * inset,
    y = g.y + s * inset
  const floor = sample(x - 0.79 * c, y - 0.79 * s)
  if (floor === undefined || floor < 0 || floor > g.z - 2.71 || Math.abs(floor - hold!.floor) > 0.34) return
  for (const side of [-0.26, 0.26]) {
    const test = sample(x - 0.87 * c - s * side, y - 0.87 * s + c * side)
    if (test === undefined || Math.abs(test - floor) > 0.32) return
  }
  const start = g.z - hangDepth
  return rig({
    x,
    y,
    c,
    s,
    yaw,
    length: start - floor,
    lip: true,
    profile: [
      { d: 0, z: start, length: 0 },
      { d: 0, z: floor, length: start - floor },
    ],
    pins: [
      [g.x + c * 0.24, g.y + s * 0.24, g.z + 0.115],
      [g.x - c * 0.066, g.y - s * 0.066, g.z + 0.068],
    ],
  })
}

// Trace the fall line once when clipping in. The pilot and the taut
// rope share the sampled section. Only high points redirect tension.
export function fromSlope(p: Pilot, sample: Sample) {
  if (!p.terrain || p.tread?.(p.x, p.y) || p.z < 2.6) return
  const floor = p.floor ?? naturalGround
  const x = p.x,
    y = p.y
  const gx = (floor(x + 0.21, y) - floor(x - 0.21, y)) / 0.42
  const gy = (floor(x, y + 0.21) - floor(x, y - 0.21)) / 0.42
  const grade = Math.hypot(gx, gy)
  if (grade < 1.08) return
  const yaw = Math.atan2(gy, gx)
  const c = gx / grade,
    s = gy / grade
  const profile: Knot[] = [{ d: 0, z: p.z, length: 0 }]
  let length = 0
  for (let i = 1; i <= 58; i++) {
    const d = i * 0.44
    const xx = x - c * d,
      yy = y - s * d
    const z = sample(xx, yy)
    if (z === undefined || z < 0.01 || Math.abs(z - floor(xx, yy)) > 0.145) break
    const drop = profile[i - 1].z - z
    if (drop < 0.08) break
    const next = length + Math.hypot(0.44, drop)
    if (next > 24.5) break
    length = next
    profile.push({ d, z, length })
    if (drop < 0.279) break
  }
  if (length < 2.87 || p.z - profile[profile.length - 1].z < 2.29) return
  const ax = x + 0.91 * c,
    ay = y + 0.91 * s
  const z = sample(ax, ay)
  if (z === undefined || z < p.z - 0.1 || Math.abs(z - floor(ax, ay)) > 0.15) return
  return rig({ x, y, c, s, yaw, length, lip: false, profile, pins: [[ax, ay, z + 0.117]] })
}

function section(r: Route, travel: number) {
  const profile = r.profile
  let i = 1
  while (i < profile.length - 1 && profile[i].length < travel) i++
  const hi = profile[i],
    lo = profile[i - 1]
  const k = (travel - lo.length) / (hi.length - lo.length)
  const sine = (lo.z - hi.z) / (hi.length - lo.length)
  return { d: mix(lo.d, hi.d, k), z: mix(lo.z, hi.z, k), sine }
}

export function descend(p: Pilot, r: Descent, up: number, dt: number) {
  const t = p.travel
  r.load = ease(t.time / clipTime)
  const open = ease((t.time - clipTime * (r.lip ? 0.46 : 0.72)) / 0.25)
  const facing = r.yaw - t.facing
  p.yaw = t.facing + Math.atan2(Math.sin(facing), Math.cos(facing)) * r.load
  const haul = up > 0.062
  r.pull = clamp(r.pull + (haul ? 3.83 : -5.36) * dt, 0, 1)
  const downhill = up < -0.035
  const remaining = downhill ? r.length - r.travel : r.travel
  const limit = Math.sqrt(0.57 + 17.3 * Math.max(0, remaining))
  const target = -up * Math.min(downhill ? 5.47 : haulSpeed, limit) * open * (haul ? ease(r.pull) : 1)
  // The braking hand arrests the rope. With an open brake only
  // gravity along the rock accelerates the pilot on the way down.
  const tangent = section(r, r.travel).sine
  const acceleration = (target - r.speed) * r.speed < 0 ? 23.9 : downhill ? 18 * tangent : 11.5
  const impulse = clamp(target - r.speed, -acceleration * dt, acceleration * dt)
  r.speed += impulse
  r.travel = clamp(r.travel + r.speed * dt, 0, r.length)
  r.brake += (clamp(r.speed / 4.9, 0, 1) - r.brake) * (1 - Math.exp(-dt / 0.11))
  r.velocity += impulse * 0.93 - (r.lean * 72 + r.velocity * 8.6) * dt
  r.lean += r.velocity * dt
  if (!t.climbRest) t.restZ = r.length - r.travel
  t.climbRest = clamp(t.climbRest + dt * (Math.abs(r.speed) < 0.049 ? 4.41 : -6.23), 0, 1)
  const { d, z, sine } = section(r, r.travel)
  const clear = ease((r.length - r.travel) / 0.97)
  const hop = 0.5 - 0.5 * Math.cos((Math.PI * 2 * r.travel) / 2.41)
  r.grade +=
    (Math.min(5, sine / Math.sqrt(Math.max(0.003, 1 - sine * sine))) - r.grade) * (1 - Math.exp(-dt / 0.081))
  const standOff = r.lip ? 0.804 : 0.324 * clear * ease(r.travel / 0.574)
  const arc = (0.315 * hop * r.brake + 0.069 * r.lean) * clear
  r.offset = mix(r.lip ? hangBack : 0, standOff + arc, r.load)
  p.x = mix(t.start.x, r.x - r.c * (d + r.offset), r.load)
  p.y = mix(t.start.y, r.y - r.s * (d + r.offset), r.load)
  p.z = r.lip ? z : Math.max(z, (p.floor ?? naturalGround)(p.x, p.y))
  t.vz = -r.speed * sine
  if (r.travel >= r.length && (downhill || r.speed > 0.04)) return 'ground'
  if (r.travel <= 0 && haul && r.load === 1) return r.lip ? 'rim' : 'top'
}

export function abseilPose(p: Pilot, r: Descent): BoardingPose {
  const t = p.travel
  const cycle = r.travel / 2.41
  const clear = ease((r.length - r.travel) / 0.82)
  const weight = r.load * clear
  const breath = Math.sin(t.time * 3.11)
  const coast = r.brake
  const rock = clamp(r.lean, -0.49, 0.49)
  const haul = ease(r.pull) * ease(r.travel / 0.41)
  const pull = ropeStroke(r.length - r.travel, t.climbRest, t.time, t.restZ)
  const hips = mix(0.954 - 0.154 * weight + 0.043 * rock + 0.014 * breath, pull.hips, haul)
  const side = r.guide
  return {
    reach: 0,
    hips,
    hipX: mix(-0.063 + 0.04 * rock, pull.hipX, haul),
    duck: mix(-0.418 * weight - 0.169 * coast - 0.17 * rock + 0.034 * breath, pull.lean, haul),
    twist: mix(-0.162 * side - 0.063 * Math.sin(t.time * 2.06), pull.twist, haul),
    roll: mix(-0.054 * side + 0.042 * breath, pull.roll, haul),
    shrug: mix(0.035 - 0.036 * rock, pull.shrug, haul),
    shift: mix(-0.033 * side + 0.023 * breath, pull.shift, haul),
    look: mix(-0.272 * weight - 0.19 * coast + 0.074 * breath, 0.295, haul),
    kneeOut: r.lip ? 0.36 : 0.883,
    elbowDown: haul,
    hand(sign) {
      const h = pull.hand(sign)
      const guide = sign === side
      const lift = haul * (1 - haul) * 4
      return [
        mix(guide ? 0.276 : 0.087 + 0.114 * coast, 0.256 - 0.047 * h.lift, haul) + 0.093 * lift,
        mix(guide ? 0.106 * side : 0.286 * sign, sign * (0.039 + 0.094 * h.lift), haul),
        mix(guide ? 1.553 - 0.048 * rock : 0.831 + 0.094 * coast, h.height, haul),
      ]
    },
    foot(sign) {
      // Push both soles off the face, tuck in flight and meet it
      // one boot at a time before the next push.
      const lead = sign * side
      const phase = (cycle + 0.043 * lead) * 2 * Math.PI
      const wave = 0.5 - 0.5 * Math.cos(phase)
      const away = wave * coast
      const bend = haul * ease((pull.foot(sign).clearance + 0.12) / 0.58)
      // The derivative at contact is the speed of descent. From
      // there the free foot can fold up while the pilot swings out.
      const plant = ((Math.sin(phase) + 0.22 * Math.sin(phase * 2)) * 2.41) / (2 * Math.PI * 1.44)
      const rise = clamp(0.427 + 0.059 * lead + plant + 0.16 * bend, 0.182, r.lip ? 0.784 : 0.573)
      const slope = r.lip ? 1.2 : Math.atan(r.grade)
      const brace = r.lip
        ? 0.717
        : Math.min(0.697, 0.324 * ease(r.travel / 0.574) + (rise + 0.018) / Math.max(0.54, r.grade))
      const heel = brace - 0.212 * away - 0.086 * bend
      return {
        x: mix(0.026 * lead, heel, clear),
        y: sign * (0.169 + 0.064 * away + 0.019 * breath),
        clearance: clear * (rise + 0.036 * away),
        pitch: -0.62 * away,
        slope: slope * (r.lip ? clear : 1),
        yaw: sign * (0.037 + 0.146 * away),
      }
    },
  }
}

// Only the free metre below the brake needs particles. The loaded
// run uses a short list of contacts on the section above the pilot.
function world(p: Pilot, local: Point): Point {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  return [p.x + c * local[0] - s * local[1], p.y + s * local[0] + c * local[1], p.z + local[2]]
}

function contacts(p: Pilot, r: Descent, pose: BoardingPose) {
  const pull = ease(r.pull) * ease(r.travel / 0.41)
  const hand = pose.hand!(r.guide),
    brake = pose.hand!(-r.guide)
  const ring = world(p, [0.158, -0.03, (pose.hips ?? 0.87) + 0.098])
  const guide = world(p, [mix(hand[0], 0.252, pull), mix(hand[1], 0, pull), mix(hand[2], 1.85, pull)])
  const free = world(p, [mix(brake[0], 0.144, pull), mix(brake[1], -0.21, pull), mix(brake[2], 0.82, pull)])
  // Reach into the fall line before loading it. During the turn on
  // a slope the pilot is still bringing his hands up from his sides.
  const reach = pose.gripWeight?.(r.guide) ?? 1
  if (reach < 1) {
    const rest = world(p, [-0.013, 0.284 * r.guide, 0.82])
    for (let i = 0; i < 3; i++) guide[i] = mix(rest[i], guide[i], reach)
  }
  const path = r.pins.slice()
  if (!r.lip) {
    const end = (r.x - guide[0]) * r.c + (r.y - guide[1]) * r.s
    // A taut line can contact only the upper envelope of the rock.
    let k = 0,
      start = -0.91,
      height = r.pins[0][2]
    while (k < r.profile.length && r.profile[k].d < end) {
      let slope = (guide[2] - height) / (end - start),
        high = -1
      for (let i = k; i < r.profile.length && r.profile[i].d < end - 0.015; i++) {
        const { d, z } = r.profile[i],
          rate = (z + 0.119 - height) / (d - start)
        if (rate > slope) {
          high = i
          slope = rate
        }
      }
      if (high < 0) break
      const node = r.profile[high]
      start = node.d
      height = node.z + 0.119
      path.push([r.x - r.c * start, r.y - r.s * start, height])
      k = high + 1
    }
  }
  path.push(guide, ring, free)
  return path
}

export type Lifeline = {
  path: Point[]
  rope: Cord
  release: number
}

function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function traceLine(p: Pilot, pose: BoardingPose, dt: number) {
  const t = p.travel,
    r = t.descent
  let line = t.lifeline
  if (r) {
    if (!r.lip && t.time < 0.19) return
    const path = contacts(p, r, pose)
    if (!line || line.rope !== r.rope) {
      line = t.lifeline = { path, rope: r.rope, release: 0 }
      const anchor = path[path.length - 1]
      for (let i = 0; i <= r.rope.n; i++) {
        const last = r.rope.old[i],
          b = r.rope.p[i]
        last[0] = b[0] = anchor[0]
        last[1] = b[1] = anchor[1]
        last[2] = b[2] = anchor[2] - r.rope.at[i]
      }
    }
    line.path = path
  }
  if (!line) return
  const { path, rope } = line
  if (!r) {
    // After unclipping, let the loose end trail the take-up reel.
    line.release += dt
    let left = dt * Math.min(22, 3.5 + 64 * line.release)
    while (path.length > 1) {
      const i = path.length - 1
      const len = distance(path[i], path[i - 1])
      if (len > left) {
        for (let k = 0; k < 3; k++) path[i][k] = mix(path[i][k], path[i - 1][k], left / len)
        left = 0
        break
      }
      left -= len
      path.pop()
    }
    if (path.length === 1) {
      rope.length -= left
      if (rope.length <= 0.08) {
        t.lifeline = null
        return
      }
      for (let i = 1; i <= rope.n; i++) rope.at[i] = (rope.length * i) / rope.n
    }
  }
  const anchor = path[path.length - 1]
  for (let k = 0; k < 3; k++) rope.p[0][k] = anchor[k]
  const ground = r?.lip ? r.profile[1].z : r ? (p.floor ?? naturalGround)(p.x, p.y) : p.z - 2
  integrate(rope, undefined, dt, (b) => {
    if (b[2] < ground + 0.055) b[2] = ground + 0.055
    if (!r) return
    const along = (b[0] - p.x) * r.c + (b[1] - p.y) * r.s
    const side = (b[1] - p.y) * r.c - (b[0] - p.x) * r.s
    if (Math.abs(side) < 0.257 && Math.abs(along) < 0.238 && b[2] > p.z + 0.1) {
      b[0] += r.s * (side + 0.265)
      b[1] -= r.c * (side + 0.265)
    }
  })
}

export function drawLifeline(m: Mesh, line: Lifeline) {
  const place = m.transform,
    material = m.material
  m.transform = (p) => p
  m.material = 0
  const { path, rope } = line
  const [x, y, z] = path[0]
  const gold = 0xffb32a
  m.cone(x, y, z - 0.14, 0.069, 0.072, 0.16, 0x425763, 6)
  m.cone(x, y, z - 0.048, 0.097, 0.092, 0.071, 0xf26326, 6)
  for (let i = 1; i < path.length; i++) {
    if (distance(path[i - 1], path[i]) > 0.002) m.tube(path[i - 1], path[i], 0.033, gold, 5)
  }
  sweep(m, rope, 0.033, gold)
  m.transform = place
  m.material = material
}

// The boot can cross a different terrain triangle than the hips,
// particularly during the turn into a descent. Resolve both ends of
// the sole along the local rock normal after blending the poses.
export function seatBoots(p: Pilot, r: Descent, pose: BoardingPose) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const ground = p.floor ?? naturalGround
  const along = r.c * c + r.s * s
  const side = r.s * c - r.c * s
  const sample = pose.foot!
  pose.foot = (sign) => {
    const f = sample(sign)
    const sole = soleFrame(f, f.clearance)
    const x = p.x + c * f.x - s * f.y,
      y = p.y + s * f.x + c * f.y
    const u = c * sole.fx - s * sole.fy,
      v = s * sole.fx + c * sole.fy
    const test = (d: number) => {
      const a = sole.base + d * sole.level
      return ground(x + u * a, y + v * a) + 0.014 - (p.z + sole.height + d * sole.pitch)
    }
    const error = Math.max(test(-0.098), test(0.219))
    if (error <= 0) return f
    const lift = error / (1 + r.grade * r.grade)
    const shift = lift * r.grade
    return { ...f, x: f.x - along * shift, y: f.y - side * shift, clearance: f.clearance + lift }
  }
}
