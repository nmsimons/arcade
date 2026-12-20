import { underBridge, bridgePiles, pierAt, skiff, ferryHull } from './valley.ts'
import { ease } from './gait.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import type { LiveMesh } from './geometry.ts'

type Pilot = Flight['pilot']
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const tau = Math.PI * 2
const kick = (p: Pilot) => Math.sin(Math.PI * ease(p.travel.kick / 0.56))

// A glancing stroke along a piling carries on around its side. Push
// squarely against the wood and the swimmer comes upright to tread.
function glance(p: Pilot, dt: number) {
  for (const post of bridgePiles) {
    const x = post.x - p.x,
      y = post.y - p.y
    const r2 = x * x + y * y
    if (r2 > 2.1 ** 2 || r2 < 0.01) continue
    const r = Math.sqrt(r2),
      u = x / r,
      v = y / r
    const toward = p.vx * u + p.vy * v
    if (toward <= 0) continue
    const margin = Math.max(0, r - 1.5)
    const half = 3.25 * dt
    const brake = toward - (Math.sqrt(13 * margin + half ** 2) - half)
    if (brake <= 0) continue
    const tangent = p.vy * u - p.vx * v
    const glancing = ease((Math.abs(tangent) - 0.028) / 0.204)
    const slide =
      0.69 * brake * Math.tanh(tangent / 0.41) * glancing - ((1 - glancing) * tangent * brake) / toward
    p.vx -= u * brake + v * slide
    p.vy -= v * brake - u * slide
    if (Math.abs(slide) > 0.001) {
      const course = Math.atan2(p.vy, p.vx) - p.yaw
      const turn = Math.atan2(Math.sin(course), Math.cos(course))
      p.yaw += Math.max(
        -6.7 * dt,
        Math.min(6.7 * dt, turn * (1 - Math.exp(-dt * 19)) * ease(Math.abs(slide) / 0.11)),
      )
    }
  }
}

// Angle the chest into the turn before pushing off. Glide through a
// release, then scull upright. Phase measures one left/right pair.
export function paddle(p: Pilot, dx: number, dy: number, stick: number, dt: number) {
  const t = p.travel
  t.kick = Math.max(0, t.kick - dt)
  if (t.buffer && !t.kick) {
    t.kick = 0.56
    t.buffer = 0
  }
  const push = kick(p)
  const angle = Math.atan2(dy, dx) - p.yaw
  const release = t.lock && !t.fromAir ? ease((t.time - 0.048) / 0.155) : 1
  if (stick > 0.03)
    p.yaw +=
      release *
      Math.max(
        -8.7 * dt,
        Math.min(8.7 * dt, Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-16 * dt))),
      )
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const speed =
    stick *
      (1.65 - 0.65 * stick) *
      (1.99 - 0.16 * Math.cos(2 * t.cycle)) *
      (0.55 + 0.45 * (dx * c + dy * s)) +
    1.85 * push
  const gain = 1 - Math.exp(-dt * mix(2.5, stick ? 10 : 6.2, release))
  p.vx += (c * speed - p.vx) * gain
  p.vy += (s * speed - p.vy) * gain
  if (!p.floor && underBridge(p.x, p.y, 2.1)) glance(p, dt)
  p.speed = Math.hypot(p.vx, p.vy)
  if (p.speed < 0.01) p.speed = p.vx = p.vy = 0
  const forward = Math.max(0, p.vx * c + p.vy * s)
  t.stroke += (ease(forward / 1.58) * release - t.stroke) * (1 - Math.exp(-dt * 8))
  t.cycle += dt * (3.1 + 2.45 * t.stroke + 2.6 * push)
}

// The root is at the hips. Leave space for a horizontal stroke when
// gliding along the dock, but allow a swimmer who dropped close to
// the hull to push away or continue parallel to it.
export function swimBlocked(p: Pilot, x: number, y: number) {
  const deck = pierAt(x, y, 0.83)
  const boat = Math.abs(x - ferryHull.x) < ferryHull.w + 1 ? ferryHull : skiff
  const bridge = underBridge(x, y, 1.26)
  if (!bridge && !deck && (Math.abs(x - boat.x) > boat.w + 0.72 || Math.abs(y - boat.y) > boat.d + 0.72))
    return false
  const nearer = (l: number, r: number, b: number, t: number, gap: number) => {
    const d = (u: number, v: number) => Math.max(l - u, 0, u - r) ** 2 + Math.max(b - v, 0, v - t) ** 2
    return d(x, y) < Math.min(gap * gap, d(p.x, p.y))
  }
  if (bridge) {
    for (const post of bridgePiles) {
      const { x: u, y: v, half: r } = post
      if (Math.abs(u - x) > 1.57 || Math.abs(v - y) > 1.57) continue
      if (nearer(u - r, u + r, v - r, v + r, 0.94)) return true
    }
    return false
  }
  return (
    (!!deck &&
      nearer(deck.left, deck.right, Math.min(deck.end, deck.shore), Math.max(deck.end, deck.shore), 0.83)) ||
    nearer(boat.x - boat.w, boat.x + boat.w, boat.y - boat.d, boat.y + boat.d, 0.72)
  )
}

// Lead the catch by the length of the outstretched arm. Aim for
// clear planks between piles, leaving space for both hands and a knee.
export function dockReach(p: Pilot, dx: number, dy: number) {
  const reach = 1.29
  const deck = pierAt(p.x, p.y, reach)
  if (!deck) return
  const { left, right, end, shore, height: z, rows, sides } = deck
  const inward = Math.sign(shore - end)
  if ((p.y - shore) * inward > 0) return
  function between(h: number, drift: number, posts: number[], last?: number) {
    const goal = h + drift * 0.13
    let best,
      distance = 0.82
    for (let i = 1; i < posts.length; i++) {
      const at = Math.max(posts[i - 1] + 0.7, Math.min(posts[i] - 0.7, goal))
      const error = Math.abs(at - goal)
      if (error < distance && Math.abs(at - h) < 0.82) {
        best = at
        distance = error
      }
    }
    // A short last bay can still take both palms beyond the final post.
    const top = posts[posts.length - 1]
    if (last !== undefined && last - top > 1.32) {
      const at = Math.max(top + 0.7, Math.min(last - 0.45, goal))
      if (Math.abs(at - goal) < distance && Math.abs(at - h) < 0.82) return at
    }
    return best
  }
  const side = p.x < left ? 1 : p.x > right ? -1 : 0
  const x = side === 1 ? left : right
  if (
    side &&
    side * dx > 0.46 &&
    (x - p.x) * side < reach &&
    side * Math.cos(p.yaw) > 0.21 &&
    (p.y - end) * inward >= 0
  ) {
    const y = between(p.y, p.vy, rows, Math.max(shore, end))
    if (y !== undefined) return { x, y, z, a: side, b: 0 }
  }
  if ((end - p.y) * inward > 0 && dy * inward > 0.46 && Math.sin(p.yaw) * inward > 0.21) {
    const x = between(p.x, p.vx, sides)
    if (x !== undefined) return { x, y: end, z, a: 0, b: inward }
  }
}

// Both valleys have the same water elevation. In the deep river the
// surveyed floor is well below it. Recover the feet before reaching land.
export function waterline(p: Pilot, z: number, ahead: number, dt: number) {
  const t = p.travel
  // Lead the change of buoyancy by part of a stroke. A slow swimmer
  // has less lookahead, so finish the rise even after input stops.
  const depth = z > -0.999 ? 0 : ahead < -0.3 ? ease((-ahead - 0.74) / 0.26) : 1
  t.immersion += Math.min(dt * 3.9, Math.max(-dt * 4.35, depth - t.immersion))
  const bob = 0.031 * mix(Math.sin(t.cycle), Math.sin(2 * t.cycle), t.stroke) + 0.078 * kick(p)
  const previous = p.z
  p.z = mix(Math.max(z, -1), -2.245 + 0.31 * t.stroke + bob, ease(t.immersion))
  if (t.lock && !t.fromAir) p.z = mix(t.start.z, p.z, ease(t.time / 0.195))
  if (t.fromAir && t.time < 0.37) {
    // Carry the last falling velocity below the surface. Water takes
    // the weight over a short stroke, with a little recoil on the way up.
    const u = Math.min(1, t.time * 3.9)
    const sink = Math.min(1, -t.incomingVz / 10)
    p.z +=
      (t.start.z + 1 + t.incomingVz * t.time) * (1 - u) ** 2 -
      0.147 * sink * Math.sin((Math.PI * t.time) / 0.37) ** 2
  }
  // A shallow stone may catch the feet halfway through a plunge.
  // Surface at the wading rate before returning to the ground stride.
  p.z = Math.min(previous + dt * 7.65, p.z)
}

export function swimPose(p: Pilot): BoardingPose {
  const t = p.travel
  const drive = t.stroke * ease(t.immersion)
  const roll = Math.sin(t.cycle)
  return {
    hips: 0.91 - 0.165 * drive,
    shift: 0.044 * roll * drive,
    duck: 0.16 + 1.45 * drive,
    look: 0.08 + 0.67 * drive,
    twist: -0.33 * roll * drive,
    reach: 0,
    recovery: drive,
    hand(side) {
      // Reach, sweep below the chest, recover outside the shoulder.
      // Treading hands scull just below the surface.
      const reach = side * Math.cos(t.cycle),
        pull = side * roll
      return [
        mix(0.24 + 0.14 * reach, 0.49 + 0.58 * reach, drive),
        side * mix(0.56 + 0.14 * pull, 0.285 + 0.235 * Math.max(0, -pull), drive),
        mix(1.18 + 0.07 * reach, 0.93 - 0.31 * pull, drive),
      ]
    },
    foot(side) {
      const beat = side * Math.sin(3 * t.cycle - 0.6)
      return {
        x: mix(-0.12 + 0.19 * side * roll, -1.026 + 0.055 * beat, drive),
        y: side * (0.17 - 0.068 * drive),
        pitch: mix(-0.46, -1.29, drive),
        yaw: side * 0.075,
        clearance: mix(0.066 + 0.094 * side * roll, 0.382 + 0.139 * beat, drive),
      }
    },
  }
}

// A short broken crest stays at the point of entry as the swimmer
// pushes through. Faster entries throw the tips higher and further.
function splash(m: LiveMesh, p: Pilot) {
  const t = p.travel
  if (t.time >= 0.59) return
  const speed = Math.min(1, t.carry / 5.4)
  const force = t.fromAir ? Math.min(1, 0.14 + Math.max(0, -t.incomingVz) * 0.082) : 0.48 * speed
  if (force < 0.16) return
  const u = t.time / (0.324 + 0.266 * force)
  if (u >= 1) return
  const travel = 1 - (1 - u) ** 2
  // Water is pushed forward by the last part of the stride. Two
  // uneven fans peel back beside the hips and break into droplets.
  const thrust = speed * 0.85 * travel
  const x = t.start.x + thrust * Math.cos(t.facing)
  const y = t.start.y + thrust * Math.sin(t.facing)
  const lift = force * 4 * travel * (1 - travel)
  const span = Math.sin(Math.PI * Math.sqrt(u))
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = t.facing + side * (0.53 + i * 0.751) + 0.12
      const c = Math.cos(a),
        s = Math.sin(a)
      const size = 0.74 + 0.21 * Math.sin(2.7 * i + side)
      const r = 0.12 + (0.49 + 0.67 * force) * travel * size
      const w = (0.094 + 0.172 * force) * span * size
      const h = lift * size
      const point = (d: number, lateral: number, height: number, color = 0xcdeee6) =>
        m.write(x + d * c - lateral * s, y + d * s + lateral * c, -0.974 + height, color, 12)
      const edge = r + 0.164 * h
      point(r - 0.27 * w, -w, 0)
      point(edge, 0.17 * w, 0.311 * h * h)
      point(r, w, 0)
      point(r - 0.27 * w, -w, 0)
      point(edge - 0.058 * h, -0.37 * w, 0.223 * h * h)
      point(edge, 0.17 * w, 0.311 * h * h)
      point(r - 0.29 * w, -w, 0, 0x8accc8)
      point(r - 0.64 * w, 0.11 * w, 0, 0x8accc8)
      point(r, w, 0, 0x8accc8)
      if (h > 0.045) {
        const tip = r + 0.33 * h
        const height = 0.52 * h
        point(tip, -0.056 * h, height)
        point(tip - 0.09 * h, 0.064 * h, height - 0.06 * h)
        point(tip + 0.06 * h, 0.028 * h, height + 0.122 * h)
      }
    }
}

// Flat tapered strokes on the surface. Emit directly in world space,
// outside the pilot highlight and the aircraft transform.
export function wake(m: LiveMesh, p: Pilot) {
  const t = p.travel
  const exit = t.hold?.fromWater ? t.hold.time : 0
  if (t.mode === 'swim') splash(m, p)
  const wet = ease((t.immersion - 0.28) / 0.72) * (1 - ease(exit / 0.65))
  if (!wet) return
  const origin = t.mode === 'swim' ? p : t.start
  const angle = t.mode === 'swim' ? p.yaw : t.facing
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const mark = (x: number, y: number) =>
    m.write(origin.x + c * x - s * y, origin.y + s * x + c * y, -0.973, 0xc6eae1, 12)
  const drive = t.stroke * (1 - ease(exit / 0.66))
  for (const side of [-1, 1]) {
    const a = t.cycle + (side < 0 ? Math.PI : 0)
    const catchTime = ((a + 0.19) % tau) / tau
    const w = wet * (0.024 + 0.027 * drive + 0.023 * kick(p))
    // Two broken bow waves run down the flanks and taper behind.
    for (let i = 0; i < 2; i++) {
      const x = 0.33 + 0.49 * drive - i * (0.39 + 0.38 * drive)
      const y = side * (0.29 + i * 0.235 + 0.045 * Math.sin(a))
      const length = 0.31 + 0.45 * drive
      const mid = x - 0.39 * length
      const tip = y + side * 0.153
      mark(x, y)
      mark(mid, tip + side * w)
      mark(mid, tip - side * w)
      mark(mid, tip - side * w)
      mark(mid, tip + side * w)
      mark(x - length, y + side * 0.23)
    }
    if (catchTime < 0.43 && drive > 0.08) {
      const u = catchTime / 0.43
      const x = 1.06 - 0.79 * u,
        y = side * (0.27 + 0.25 * u)
      for (let j = 0; j < 3; j++) {
        const r = w * Math.sin(u * Math.PI) * drive
        const h = x + 0.11 * j,
          k = y + side * (0.12 * j + 0.08 * u)
        mark(h - r, k)
        mark(h + r, k - 0.05)
        mark(h + 0.03, k + r)
      }
    }
  }
}
