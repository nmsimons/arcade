import { underBridge, bridgePiles, pierAt, skiff } from './valley.ts'
import { moorings, upstream } from './lake.ts'
import { ease, soleFrame } from './gait.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import type { LiveMesh } from './geometry.ts'

type Pilot = Flight['pilot']
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const tau = Math.PI * 2
const pulse = (u: number, start: number, peak: number, end: number) =>
  ease((u - start) / (peak - start)) * ease((end - u) / (end - peak))
const kick = (p: Pilot) => pulse(0.56 - p.travel.kick, 0.035, 0.252, 0.56)
const breath = (u: number) => pulse(u, 0.124, 0.36, 0.656)

// Enough separation for a turn on a slope to keep its footing. A
// swimmer stands up in shallower water than a wader pushes off in.
export const swimDepth = 1.04
export const standDepth = 0.78

export type Ripple = {
  x: number
  y: number
  angle: number
  age: number
  strength: number
  kind: 'hands' | 'feet' | 'step'
}
const foamTime = 0.78

// A footfall displaces a small patch of water, even when the boot
// is completely under. Never emit again from a planted foot.
export function wetSteps(p: Pilot, dt: number, shallows?: (x: number, y: number) => number | undefined) {
  const t = p.travel
  for (const r of t.ripples) r.age += dt
  while (t.ripples.length && t.ripples[0].age >= foamTime) t.ripples.shift()
  let wet = 0
  if (t.mode === 'ground' && (p.bed || shallows)) {
    for (const boot of p.feet) {
      if (boot.start) continue
      const height = shallows ? shallows(boot.x, boot.y) : t.waterZ
      if (height === undefined || boot.z >= height - .016) continue
      const bit = boot.side < 0 ? 1 : 2
      wet |= bit
      if (t.wetBoots & bit || p.speed < 0.1) continue
      const lift = ease((height - boot.z) / 1.21) * 0.64
      t.ripples.push({
        x: mix(boot.x, p.x, lift),
        y: mix(boot.y, p.y, lift),
        angle: boot.yaw,
        age: 0,
        strength: 0.39 + 0.4 * ease(p.speed / 4),
        kind: 'step',
      })
    }
  }
  t.wetBoots = wet
}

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

// The catch, pull, kick and glide share one clock with the pose and
// the wake. Steering still works between strokes, even at a dead stop.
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
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  const rudder = stick > 0.03 ? Math.max(-7.9, Math.min(7.9, turn * 11)) * release : 0
  t.spin += (rudder - t.spin) * (1 - Math.exp(-dt * 23))
  p.yaw += t.spin * dt
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const u = (t.cycle % tau) / tau
  // A brief insweep and a stronger snap of the boots, then coast.
  const pull = pulse(u, 0.16, 0.305, 0.477)
  const snap = pulse(u, 0.515, 0.64, 0.804)
  const effort = stick * (1.73 - 0.73 * stick)
  const speed =
    (effort * (1.824 + 0.74 * pull + 1.17 * snap) + 1.91 * push) * (0.55 + 0.45 * (dx * c + dy * s))
  const gain = 1 - Math.exp(-dt * mix(2.5, stick || push ? 9.4 : 5.9, release))
  p.vx += (c * speed - p.vx) * gain
  p.vy += (s * speed - p.vy) * gain
  if (!p.floor && underBridge(p.x, p.y, 2.1)) glance(p, dt)
  p.speed = Math.hypot(p.vx, p.vy)
  if (p.speed < 0.01) p.speed = p.vx = p.vy = 0
  const forward = Math.max(0, p.vx * c + p.vy * s)
  const prone = ease(forward / 0.91) * release
  t.stroke += (prone - t.stroke) * (1 - Math.exp(-dt * (prone > t.stroke ? 8.9 : 5.7)))
  t.cycle += dt * (2.82 + 1.21 * t.stroke + 0.94 * effort + 1.62 * push)
  // Leave the displaced water at the catch, even through a U-turn.
  // At most two or three pairs are still spreading at any one time.
  const next = (t.cycle % tau) / tau
  const feet = u < 0.611 && next >= 0.611
  if (t.stroke > 0.2 && (feet || (u < 0.223 && next >= 0.223))) {
    const at = feet ? -0.583 : 0.833
    t.ripples.push({
      x: p.x + c * at,
      y: p.y + s * at,
      angle: p.yaw,
      age: 0,
      strength: t.stroke * (0.63 + 0.37 * effort + 0.34 * push),
      kind: feet ? 'feet' : 'hands',
    })
  }
}

// The root is at the hips. Leave space for a horizontal stroke when
// gliding along the dock, but allow a swimmer who dropped close to
// the hull to push away or continue parallel to it.
export function swimBlocked(p: Pilot, x: number, y: number) {
  const deck = pierAt(x, y, 0.83)
  const boat = upstream(x) ? moorings.find((b) => Math.abs(x - b.x) < b.w + 1)
    : skiff
  const bridge = underBridge(x, y, 1.26)
  if (!bridge && !deck && (!boat || Math.abs(x - boat.x) > boat.w + 0.72 || Math.abs(y - boat.y) > boat.d + 0.72))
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
    (!!boat && nearer(boat.x - boat.w, boat.x + boat.w, boat.y - boat.d, boat.y + boat.d, 0.72))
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

// Recover the feet before reaching land, relative to the local surface.
export function waterline(p: Pilot, z: number, ahead: number, dt: number) {
  const t = p.travel
  const level = t.waterZ
  // The heels sink to find the rising bed before the torso stands.
  // Never let a deep drop ahead pull a wader off the ground.
  const depth = level - z
  const shoal = Math.min(depth, Math.max(depth - 0.18, level - ahead))
  const float = ease((shoal - standDepth) / 0.29)
  t.immersion += Math.min(dt * 3.9, Math.max(-dt * 4.35, float - t.immersion))
  const lift = breath((t.cycle % tau) / tau)
  const bob = mix(0.031 * Math.sin(t.cycle), 0.028 * lift, t.stroke) + 0.025 * kick(p)
  const previous = p.z
  const buoyant = level - 1.26 + 0.342 * t.stroke + bob
  const initial = t.fromAir ? level : t.start.z
  p.z = mix(initial, buoyant, ease(t.time / (t.lock ? 0.195 : 0.251)))
  if (t.fromAir && t.time < 0.37) {
    // Carry the last falling velocity below the surface. Water takes
    // the weight over a short stroke, with a little recoil on the way up.
    const u = Math.min(1, t.time * 3.9)
    const sink = Math.min(1, -t.incomingVz / 10)
    p.z +=
      (t.start.z - level + t.incomingVz * t.time) * (1 - u) ** 2 -
      0.147 * sink * Math.sin((Math.PI * t.time) / 0.37) ** 2
  }
  // A shallow stone may catch the feet halfway through a plunge.
  // Surface at the wading rate before returning to the ground stride.
  p.z = Math.min(previous + dt * 7.65, Math.max(z, p.z))
}

export function swimPose(p: Pilot): BoardingPose {
  const t = p.travel
  const drive = t.stroke * ease(t.immersion)
  const u = (t.cycle % tau) / tau
  const lift = breath(u)
  const spread = pulse(u, 0.03, 0.264, 0.473)
  const draw = pulse(u, 0.102, 0.341, 0.651)
  const scoop = pulse(u, 0.206, 0.354, 0.568)
  const heels = pulse(u, 0.302, 0.516, 0.71)
  const whip = pulse(u, 0.405, 0.598, 0.776)
  const push = kick(p)
  const turn = Math.tanh(t.spin / 6)
  const scull = Math.cos(t.cycle)
  const duck = mix(0.16, 1.77 - 0.525 * lift, drive)
  return {
    hips: mix(0.91, 0.79 - 0.03 * lift, drive),
    duck,
    look: 0.45 * duck + mix(0.04, -0.33 + 0.45 * lift, drive),
    glance: 0.235 * turn,
    roll: -0.097 * turn * drive,
    twist: 0.111 * turn * drive,
    reach: 0,
    recovery: drive,
    kneeOut: drive * (0.1 + 0.85 * heels),
    hand(side) {
      // Sweep out together, gather under the chin and spear forward
      // just before the kick. The gloves skim the surface on the glide.
      return [
        mix(0.25 + 0.1 * scull, 1.109 - 0.558 * draw, drive),
        side * mix(0.516 + 0.147 * Math.sin(t.cycle), 0.088 + 0.629 * spread, drive),
        mix(1.236 + 0.035 * scull, 0.934 - 0.161 * scoop, drive),
      ]
    },
    foot(side) {
      // The boots turn out with the heels close to the seat. Extend
      // the legs before sweeping the ankles together behind the hips.
      const tread = side * Math.sin(t.cycle - 0.61)
      const pitch = mix(-0.59, -1.36 + 0.774 * heels, drive)
      const yaw = side * mix(0.18, 0.073 + 0.83 * whip, drive)
      const { ankle } = soleFrame({ x: 0, y: 0, pitch, yaw }, 0)
      return {
        x: mix(-0.1 + 0.16 * tread, -0.851 + 0.55 * heels + 0.038 * whip, drive) - ankle[0],
        y: side * mix(0.211, 0.104 + (0.349 + 0.045 * push) * whip, drive) - ankle[1],
        pitch,
        yaw,
        clearance: mix(0.238 + 0.08 * tread, 0.592 + 0.203 * heels + 0.093 * whip, drive) - ankle[2],
      }
    },
  }
}

// A short broken crest stays at the point of entry as the swimmer
// pushes through. Faster entries throw the tips higher and further.
function splash(m: LiveMesh, p: Pilot) {
  const t = p.travel
  if (t.time >= 0.59 || t.start.z < t.waterZ - 0.5) return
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
        m.write(x + d * c - lateral * s, y + d * s + lateral * c, t.waterZ + 0.026 + height, color, 12)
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

// Each sweep leaves a pair of small, broken ripples. They spread in
// the water's frame and dwindle independently of the next stroke.
export function wake(m: LiveMesh, p: Pilot, level?: (x: number, y: number) => number) {
  const t = p.travel
  if (t.mode === 'swim') splash(m, p)
  drawRipples(m, t.ripples, level ?? t.waterZ)
}

export function drawRipples(m: LiveMesh, ripples: Ripple[], surface: number | ((x: number, y: number) => number)) {
  for (const r of ripples) {
    const step = r.kind === 'step', feet = r.kind === 'feet'
    const u = r.age / (step ? 0.55 : foamTime)
    if (u >= 1) continue
    const travel = 1 - (1 - u) ** 2
    const crest = r.strength * pulse(u, 0, 0.14, 1)
    const c = Math.cos(r.angle),
      s = Math.sin(r.angle)
    for (const side of [-1, 1]) {
      const x = step ? 0 : -(feet ? 0.52 : 0.18) * travel
      const y = step ? 0.105 + 0.31 * travel : (feet ? 0.419 : 0.636) + travel * (feet ? 0.18 : 0.4)
      const mark = (a: number, b: number, color = 0xc6eae1) => {
        const x = r.x + c * a - s * side * b, y = r.y + s * a + c * side * b
        const z = typeof surface === 'number' ? surface : surface(x, y)
        m.write(x, y, z + .027, color, color === 0xc6eae1 ? 12 : 0)
      }
      const radius = step ? y : 0.105 + 0.39 * travel
      // One curved crest, broken away at the ends. Leave a little
      // cooler water in its lee once the brightest foam has gone.
      const angle = step ? Math.PI / 2 : feet ? 2.32 : 1.31
      for (let i = 0; i < 3; i++) {
        const a = angle + (i - 1) * 0.78 + 0.095 * side
        const dx = Math.cos(a), dy = Math.sin(a)
        const length = radius * (i === 1 ? 0.43 : 0.27)
        const thickness = crest * (i === 1 ? 0.042 : 0.023)
        const h = x + radius * (dx - Math.cos(angle)), k = y + radius * (dy - Math.sin(angle))
        mark(h - dy * length - dx * 0.055, k + dx * length - dy * 0.055)
        mark(h + dx * thickness, k + dy * thickness)
        mark(h - dx * thickness, k - dy * thickness)
        mark(h - dx * thickness, k - dy * thickness)
        mark(h + dx * thickness, k + dy * thickness)
        mark(h + dy * length - dx * 0.055, k - dx * length - dy * 0.055)
        const dot = crest * (0.054 - i * 0.009)
        mark(h - dx * 0.13 - dot, k - dy * 0.13, 0x6baead)
        mark(h - dx * 0.13 + dot, k - dy * 0.13 + dot, 0x6baead)
        mark(h - dx * 0.13, k - dy * 0.13 - dot, 0x6baead)
      }
    }
  }
}
