import { haulSpeed, lowerSpeed, ropePose, ropeStroke } from './ropeClimb.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import type { FootInput } from './pilot.ts'
import { lines,trainingLines, type Line } from './access.ts'
import { along as atLength, cord, integrate, jacket, sweep, intercept, type Cord } from './cord.ts'
import { swings, swingLandings, swingPosts } from './gym.ts'
import { suitContact } from './ropeGuard.ts'
import { ease } from './gait.ts'

type Pilot = Flight['pilot']
type Rope = (typeof swings)[number]
type Pendulum = {
  line: Rope
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  length: number
}
export type Swing = Pendulum & {
  pump: number
  trail: number
  original: number
  rate: number
  work: number
  rest: number
  hold: number
  press: boolean
  kick: number
  side: number
  rx: number
  ry: number
}
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
const reach = 1.803
const forward = 0.342
export const hangingLines = lines.filter((line) => !line.ladder)
export const courseLines = [...swings, ...trainingLines.filter((line) => !line.ladder)]
const lowerGrip = 0.104
const upperGrip = 0.067

// The pendulum is solved at the middle of the grip. The free tail
// starts at the braking hand, with the rope held between the gloves.
function handOffset(q: Swing, side: number, pull?: ReturnType<typeof ropeStroke>) {
  const initial = side === q.side ? -upperGrip : lowerGrip
  if (!pull || !q.work) return initial
  const h = pull.hand(side === q.side ? -1 : 1).height
  const steep = ease((Math.hypot(q.x - q.line.x, q.y - q.line.y) / q.length - 0.055) / 0.439)
  const height = h + (1.69 - h) * 0.73 * steep
  return initial + q.work * (reach - height - initial)
}
function brakeHand(q: Swing) {
  const pull = q.work ? ropeStroke(q.original - q.length, q.rest, 0, q.hold) : undefined
  const brake = Math.min(
    q.line.top - q.line.tail - q.length,
    Math.max(handOffset(q, -1, pull), handOffset(q, 1, pull)),
  )
  const s = brake / q.length
  return {
    x: q.x + (q.x - q.line.x) * s,
    y: q.y + (q.y - q.line.y) * s,
    z: q.z + (q.z - q.line.top) * s,
    length: q.length + brake,
  }
}

export function inReach(f: Flight, dx: number, dy: number, use: boolean, dt: number): Swing | undefined {
  const p = f.pilot,
    t = p.travel
  if (t.coyote && !use && t.vz <= 0) return
  if (!f.training || Math.abs(p.x - swings[0].x) > 4 || p.y < 24 || p.y > 39) return
  for (const line of swings) {
    if (t.released === line || line.top - p.z < 2.86 || Math.abs(p.y - line.y) > 4.8) continue
    const z = p.z + reach
    const body = t.cords.find((r) => r.line === line)
    const contact = body ? intercept(body, p.x, p.y, z) : { x: line.x, y: line.y, length: line.top - z }
    if (!contact) continue
    const { x, y, length } = contact
    const u = x - p.x,
      v = y - p.y
    const facing = u * dx + v * dy
    const ahead = facing >= -0.16 && Math.abs(v * dx - u * dy) < 0.62
    if (!use && t.mode !== 'air' && !ahead) continue
    if (t.mode === 'air' && ahead && facing < 1.94) {
      t.crossLine = clamp(v * Math.cos(p.yaw) - u * Math.sin(p.yaw), -0.415, 0.415)
      t.reaching = Math.min(1, t.reaching + dt * (t.reaching > 0 ? 10.88 : 5.58))
    }
    if (u * u + v * v > (use ? 0.78 : 0.635) ** 2) continue
    if (length > line.top - reach + 0.02) continue
    return {
      line,
      x,
      y,
      z,
      length,
      vx: p.vx,
      vy: p.vy,
      vz: t.vz,
      original: length,
      rate: 0,
      work: 0,
      rest: 0,
      hold: 0,
      press: false,
      kick: 0,
      pump: 0,
      trail: 0,
      side: t.front,
      rx: x - p.x,
      ry: y - p.y,
    }
  }
}

// Integrate gravity and the stick impulse in world space, then project
// the grip back onto the sphere and remove velocity along the line.
// Pulling through the bottom earns speed. Neutral lets gravity take over.
export function swing(
  p: Pilot,
  q: Swing,
  m: FootInput,
  dt: number,
  floor: (x: number, y: number) => number | undefined,
  use = false,
) {
  const t = p.travel
  const { line } = q
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  // Resolve screen-horizontal input independently of the pull. A
  // diagonal can wind in the line and accelerate the same arc.
  const side = m.across ?? 0
  const climb = m.climb ?? 0
  const twoAxes = m.across !== undefined || m.climb !== undefined
  const norm = Math.hypot(m.x, m.y) * Math.hypot(side, climb)
  const dx = !twoAxes ? m.x : norm ? (side * (m.x * side - m.y * climb)) / norm : -s * side
  const dy = !twoAxes ? m.y : norm ? (side * (m.y * side + m.x * climb)) / norm : c * side
  const up = t.time <= 0.124 ? 0 : climb
  const rate = up * (up >= 0 ? haulSpeed : lowerSpeed)
  const last = q.length
  const speed = q.rate + clamp(rate - q.rate, -17 * dt, 17 * dt)
  const end = line.top - reach
  q.length = speed ? clamp(last - speed * dt, 1.16, end) : last
  q.rate = (last - q.length) / dt
  const l = q.length
  if (Math.abs(q.rate) > 0.015) {
    q.work = Math.min(1, q.work + dt * 5.7)
    q.hold = q.original - l
    q.rest = Math.max(0, q.rest - dt * 6)
  } else q.rest = Math.min(1, q.rest + dt * 3.6)
  const press = use || (m.push ?? 0) > 0.16
  if (press && !q.press && !q.kick) q.kick = 0.234
  q.press = press
  if (q.kick) {
    q.kick = Math.max(0, q.kick - dt)
    if (q.kick < 0.149) {
      const thrust =
        (Math.min(6.1, Math.sqrt(9 * l)) * dt * Math.sin((Math.PI * q.kick) / 0.149) * Math.PI) / (2 * 0.149)
      const sign = q.vx * c + q.vy * s < -0.71 ? -1 : 1
      q.vx += c * sign * thrust
      q.vy += s * sign * thrust
    }
  }
  const input = Math.min(1, Math.hypot(dx, dy))
  const energy = Math.hypot(q.vx, q.vy, q.vz)
  const work = clamp((q.vx * dx + q.vy * dy) / 3, -1, 1)
  const thrust =
    (6.98 - 5.5 * ease((energy - 5.3) / 2.6)) * Math.max(0.24, 1 - Math.abs(q.z - line.top + l) / l)
  const drag = Math.exp(-dt * (0.109 + Math.max(0, energy - 7.5) * 0.64))
  q.vx = (q.vx + dx * thrust * dt) * drag
  q.vy = (q.vy + dy * thrust * dt) * drag
  q.vz = (q.vz - 18 * dt) * drag
  if (l < 3) {
    const cap = Math.sqrt(10.6 * l)
    const k = Math.min(1, cap / (Math.hypot(q.vx, q.vy, q.vz) || 1))
    q.vx *= k
    q.vy *= k
    q.vz *= k
  }
  let x = q.x - line.x + q.vx * dt,
    y = q.y - line.y + q.vy * dt
  const z = Math.min(q.z - line.top + q.vz * dt, -Math.min(0.87, l * 0.56))
  const scale = Math.min(1, l / Math.hypot(x, y, z))
  x *= scale
  y *= scale
  const clear = (x: number, y: number) => {
    // Test the post against both the pilot and the taut upper
    // strand. Either can reach it before the hand crosses the post.
    const d = x * x + y * y
    for (const post of swingPosts) {
      const a = post.x - line.x,
        b = post.y - line.y
      if ((x - c * forward - a) ** 2 + (y - s * forward - b) ** 2 < 0.528 ** 2) return false
      const k = d ? clamp((x * a + y * b) / d, 0, 1) : 0
      if ((k * x - a) ** 2 + (k * y - b) ** 2 < 0.46 ** 2) return false
    }
    const h = floor(line.x + x - c * forward, line.y + y - s * forward)
    const z = line.top - Math.sqrt(Math.max(0.01, l * l - x * x - y * y)) - reach
    for (const box of swingLandings) {
      if (z + 0.002 >= box.h) continue
      if (
        Math.abs(line.x + x - c * forward - box.x) < box.w + 0.337 &&
        Math.abs(line.y + y - s * forward - box.y) < box.d + 0.337
      )
        return false
    }
    return h !== undefined && h < z + 0.118
  }
  if (!clear(x, y)) {
    const oldX = q.x - line.x,
      oldY = q.y - line.y
    if (!clear(x, oldY)) {
      x = oldX
      q.vx *= -0.23
    }
    if (!clear(x, y)) {
      y = oldY
      q.vy *= -0.23
    }
  }
  q.x = line.x + x
  q.y = line.y + y
  const height = Math.max(z * scale, -Math.sqrt(Math.max(0.01, l * l - x * x - y * y)))
  q.z = line.top + height
  const radial = scale < 1 ? Math.max(0, (q.vx * x + q.vy * y + q.vz * height + q.rate * l) / (l * l)) : 0
  q.vx -= x * radial
  q.vy -= y * radial
  q.vz -= height * radial
  // First the shoulders, then the pelvis and finally the boots arrive
  // under the load. The kick follows the direction of travel.
  const u = ease(t.time / 0.15)
  const cross = q.vx * c + q.vy * s
  q.pump += (Math.max(0, work) * input - q.pump) * (1 - Math.exp(-dt / 0.15))
  q.trail += (clamp(cross / 6, -1, 1) - q.trail) * (1 - Math.exp(-dt / 0.166))
  p.x = q.x - c * forward + (c * forward - q.rx) * (1 - u)
  p.y = q.y - s * forward + (s * forward - q.ry) * (1 - u)
  p.z = t.start.z + (q.z - reach - t.start.z) * u
  p.vx = q.vx
  p.vy = q.vy
  t.vz = q.vz
  p.speed = Math.hypot(p.vx, p.vy)
}

export function swingPose(p: Pilot, q: Swing): BoardingPose {
  const t = p.travel
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const along = (q.x - q.line.x) * c + (q.y - q.line.y) * s
  const lateral = (q.y - q.line.y) * c - (q.x - q.line.x) * s
  const angle = clamp(along / q.length, -0.82, 0.82)
  const rope = t.cords.find((r) => r.line === q.line)
  const phase = Math.sin(t.time * 4.06)
  const stroke = q.work ? ropeStroke(q.original - q.length, q.rest, t.time, q.hold) : undefined
  const haul = ease(q.work)
  const lock = haul * (1 - ease(q.rest))
  const pull = q.pump,
    kick = q.trail
  const load = Math.exp(-t.time * 5.3) * Math.sin(t.time * 14.5)
  // Let the belt carry past the shoulders at the ends of the
  // arc. A drive lifts the leading knee. The other boot trails it.
  const across = clamp(lateral / q.length, -0.79, 0.79)
  const hipX = 0.224 * angle - 0.048 * kick + 0.017 * pull - 0.012
  const shift = across * 0.162
  const hips = 0.867 + 0.094 * pull - 0.051 * load + 0.013 * phase + 0.105 * (angle * angle + across * across)
  return {
    hips: hips + lock * ((stroke?.hips ?? 0.85) - 0.866) - 0.037 * Math.sin((q.kick / 0.234) * Math.PI),
    hipX: hipX - 0.025 * haul,
    duck: -0.5 * angle + 0.12 * kick - 0.148,
    look: 0.197 + 0.21 * angle - 0.128 * kick,
    twist: -0.156 * q.side - 0.097 * kick,
    roll: 0.047 * q.side + 0.26 * across,
    shift,
    shrug: 0.074 + 0.011 * load,
    reach: 0,
    kneeOut: 0.31 + 0.25 * haul,
    elbowOut: 0.92 + 0.08 * haul,
    elbowDown: haul,
    hand(side) {
      const delta = handOffset(q, side, stroke)
      const [hx, hy, hz] = rope ? atLength(rope, q.length + delta) : [q.x, q.y, q.z - delta]
      const x = hx - p.x,
        y = hy - p.y
      const lift = stroke?.hand(side === q.side ? -1 : 1).lift ?? 0
      return [
        x * c + y * s - haul * 0.047,
        y * c - x * s + (0.026 + (0.039 + lift * 0.1) * haul) * side,
        hz - p.z,
      ]
    },
    foot(side) {
      const front = side === q.side
      const loose = clamp(
        0.54 * angle + 0.259 * kick + (front ? 0.137 : -0.137) - 0.129 + 0.093 * phase,
        -0.675,
        0.811,
      )
      const boot = stroke?.foot(side === q.side ? -1 : 1)
      const toe = loose + lock * (0.187 + (boot?.x ?? 0) - loose)
      const wide = side * (0.159 + 0.045 * pull + 0.063 * haul) + across * (0.39 - 0.27 * lock)
      return {
        x: hipX + toe - 0.032,
        y: shift + wide,
        clearance: Math.max(
          0.02 - p.z,
          hips -
            0.932 +
            0.56 * (toe * toe + wide * wide) +
            (front ? 0.235 : 0.114) * pull +
            0.048 * (1 + phase * side) +
            lock * (boot?.clearance ?? 0),
        ),
        pitch: -0.858 + 0.38 * toe + 0.24 * pull,
        yaw: side * 0.115,
      }
    },
  }
}

export function swingLine(m: Mesh, line: Rope, rope?: Cord) {
  const gold = 0xffb22b
  const end: Point = rope ? rope.p[rope.n] : [line.x, line.y, line.tail]
  if (rope) sweep(m, rope, 0.044, gold)
  else m.tube([line.x, line.y, line.top], end, 0.044, gold, 5)
  const [x, y, z] = end
  m.cone(x, y, z - 0.079, 0.072, 0.089, 0.182, 0xd94e27, 6)
  m.cone(x, y, z + 0.104, 0.07, 0.052, 0.077, 0xffebbf, 6)
}

// Contacts are local to the two swing bays. Resolve the pilot's jacket
// as a capsule and the takeoff and landing faces as finite boxes.
function touch(p: Pilot, held?: Swing) {
  const pose = held && swingPose(p, held)
  const guard = pose && suitContact(p, pose, Math.min(pose.hand!(-1)[2], pose.hand!(1)[2]))
  return (b: Point, a: Point, length: number, tail: number) => {
    if (guard) guard(b, a, tail, length)
    else jacket(b, a, p, 0.282, 1.776)
    for (const post of swingPosts) {
      if (Math.abs(post.x - b[0]) > 0.98 || Math.abs(post.y - b[1]) > 0.98) continue
      jacket(b, a, { x: post.x, y: post.y, z: -0.31 }, 0.228, 10.6)
    }
    if (b[2] < 0.109) b[2] = 0.109
    if (b[2] > 3.44) return
    for (const box of swingLandings) {
      const x = b[0] - box.x,
        y = b[1] - box.y
      const dx = box.w + 0.044 - Math.abs(x),
        dy = box.d + 0.044 - Math.abs(y),
        dz = box.h + 0.044 - b[2]
      if (dx <= 0 || dy <= 0 || dz <= 0) continue
      // Prefer the nearest face. At a corner the neighbor may
      // not have enough free line to reach all three faces.
      const left = x < 0 ? -1 : 1
      const back = y < 0 ? -1 : 1
      const sx = box.w + 0.044 - left * (a[0] - box.x) > length ? Infinity : dx
      const sy = box.d + 0.044 - back * (a[1] - box.y) > length ? Infinity : dy
      const sz = box.h + 0.044 - a[2] > length ? Infinity : dz
      if (sz <= sx && sz <= sy) b[2] = box.h + 0.044
      else if (sx < sy) b[0] += left * dx
      else b[1] += back * dy
    }
  }
}

export function moveRopes(f: Flight, dt: number) {
  const p = f.pilot,
    t = p.travel
  if (f.region) return
  // The same small list feeds the static render cache. Do no work
  // beyond this bounds check for lines nobody has touched.
  for (const line of f.training ? courseLines : hangingLines) {
    if (line !== t.line && line !== t.pendulum?.line) {
      if (
        Math.abs(line.x - p.x) > 0.282 ||
        p.z >= line.top ||
        (line.x - p.x) ** 2 + (line.y - p.y) ** 2 >= 0.282 ** 2
      )
        continue
    }
    if (!t.cords.some((r) => r.line === line))
      t.cords.push(
        'tail' in line
          ? cord(line, line.top, line.top - line.tail)
          : cord(line, line.top + 0.19, line.top + 0.03, 0.297),
      )
  }
  for (let i = t.cords.length - 1; i >= 0; i--) {
    const body = t.cords[i]
    const distance = (body.line.x - p.x) ** 2 + (body.line.y - p.y) ** 2
    if (distance > 26 ** 2) {
      t.cords.splice(i, 1)
      continue
    }
    // A line resting on the suit can sleep without snapping upright.
    // Movement or a new grip wakes it from the same shape.
    const rest = body.against
    if (rest) {
      if (
        body.line !== t.line &&
        body.line !== t.pendulum?.line &&
        rest[0] === p.x &&
        rest[1] === p.y &&
        rest[2] === p.z
      )
        continue
      body.against = null
      body.rest = body.still = 0
    }
    let settled
    if ('ladder' in body.line) {
      const l = body.line as Line
      const pose = l === t.line ? ropePose(p, l) : undefined
      const tan = t.swing / body.length
      const slope = Math.hypot(1, tan, t.lineSlope)
      // Transfer weight at the bottom glove. Extending the taut
      // section to the shins cuts straight through the pilot on a kick.
      const low = pose ? Math.min(pose.hand!(-1)[2], pose.hand!(1)[2]) : 0
      const z = Math.min(
        low,
        1.09 + ease((Math.sqrt(Math.max(0, 1 - 1 / (slope * slope))) - 0.055) / 0.45) * 0.372,
      )
      const length = clamp((body.height - p.z - z + 0.027) * slope, 0.17, body.length)
      const drop = length / slope
      const count = Math.max(1, Math.round((body.n * length) / body.length))
      const load =
        l === t.line
          ? {
              x: l.x + (l.dx * t.lineSlope - l.dy * tan) * drop,
              y: l.y + (l.dy * t.lineSlope + l.dx * tan) * drop,
              z: body.height - drop,
              length,
            }
          : undefined
      // A brushed line takes a moment to come under tension. Gather
      // it through the incoming gloves before locking with the boots.
      const catching = load && body.age > 0 && t.time < 0.228
      if (catching) {
        const u = ease(t.time / 0.228)
        for (let j = 1; j <= count; j++) {
          const b = body.p[j],
            a = body.old[j],
            s = j / count
          for (let k = 0; k < 3; k++) {
            const goal = body.p[0][k] + s * ((k === 0 ? load.x : k === 1 ? load.y : load.z) - body.p[0][k])
            const shift = u * (goal - b[k])
            b[k] += shift
            a[k] += shift
          }
        }
      }
      const guard = pose ? suitContact(p, pose, low) : null
      settled = integrate(body, catching ? undefined : load, dt, (b, a, length, tail) => {
        if (guard && load && (!catching || tail > load.length + 0.18))
          guard(b, a, catching ? tail - load.length : tail, length)
        else if (!load) jacket(b, a, p, 0.282, 1.776, l.dx * 0.042, l.dy * 0.042)
        const side = (b[0] - l.x) * l.dx + (b[1] - l.y) * l.dy
        if (side > 0.255) {
          b[0] -= l.dx * (side - 0.255)
          b[1] -= l.dy * (side - 0.255)
        }
      })
    } else {
      const held = t.pendulum?.line === body.line ? t.pendulum : undefined
      settled = integrate(body, held ? brakeHand(held) : undefined, dt, touch(p, held))
    }
    if (settled && distance > 0.282 ** 2) t.cords.splice(i, 1)
    else if (settled || body.still > 0.32) {
      body.against = [p.x, p.y, p.z]
      for (let j = 1; j <= body.n; j++) for (let k = 0; k < 3; k++) body.old[j][k] = body.p[j][k]
    }
  }
}
