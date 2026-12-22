import { ease } from './gait.ts'
import type { Track } from './dogPath.ts'

export const delta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export const limited = (value: number, limit: number) => Math.max(-limit, Math.min(value, limit))
export const distance = (a: Track, b: Track) => Math.hypot(a.x - b.x, a.y - b.y)

// Shared, serializable animation state. The two dogs have different
// destinations but the same joint conventions, from nose to tail.
export function dogAt(x: number, y: number, z: number, yaw: number) {
  return {
    x,
    y,
    z,
    yaw,
    speed: 0,
    sit: 1,
    paw: 0,
    nap: 0,
    glance: 0,
    gaze: 0,
    interest: 0,
    tail: 0,
    stride: 0,
    grade: 0,
    leap: 0,
    fold: 0,
    tilt: 0,
  }
}

export type DogPose = ReturnType<typeof dogAt> & { footfalls?: Footfalls; compression?: number; airPhase?: number }

export function attention(dog: DogPose, dt: number, angle: number, interest: number, gaze = interest) {
  const target = Math.max(-0.88, Math.min(0.88, Math.atan2(Math.sin(angle), Math.cos(angle))))
  dog.glance += (target - dog.glance) * Math.min(1, dt * 6)
  dog.gaze += (gaze - dog.gaze) * Math.min(1, dt * 6)
  dog.interest += (interest - dog.interest) * Math.min(1, dt * 4)
  dog.tail = (dog.tail + dt * (4.3 + 4.5 * dog.interest)) % (2 * Math.PI)
}

// World metres per cycle. Use the same travel for the planted part
// of the paw arc as for advancing the gait, including at a canter.
export function strideLength(speed: number) {
  return 0.918 + 0.64 * ease((speed - 1.4) / 2.8) + 0.892 * ease((speed - 4) / 6)
}

// Turn with the shoulders first, let the rear paws catch up and then
// accelerate. Count strides by distance so the paws keep their contacts.
export function trot(d: DogPose & { vx: number; vy: number }, mark: Track, pace: number, dt: number) {
  const dx = mark.x - d.x,
    dy = mark.y - d.y
  const len = Math.hypot(dx, dy)
  const turn = delta(Math.atan2(dy, dx), d.yaw)
  d.sit = Math.max(0, d.sit - 3.2 * dt)
  d.nap = Math.max(0, d.nap - dt * 3.1)
  d.yaw += limited(turn, dt * (8.6 - d.speed * 0.21))
  const aim = pace * ease((2.45 - Math.abs(turn)) / 1.71) * (1 - d.sit)
  d.speed = Math.max(0, d.speed + limited(aim - d.speed, dt * (aim > d.speed ? 13 : 23)))
  const aligned = ease((1.54 - Math.abs(turn)) / 1.13)
  const step = Math.min(d.speed * dt * aligned, len)
  if (!len || !step) {
    d.vx = d.vy = 0
    return
  }
  const t = step / len
  d.x += dx * t
  d.y += dy * t
  const dz = mark.z - d.z
  d.z += dz * t
  d.grade += (limited(dz / len, 0.46) - d.grade) * Math.min(1, dt * 9)
  d.stride += step / strideLength(d.speed)
  d.vx = (dx * t) / dt
  d.vy = (dy * t) / dt
}

// Only the companion needs planted contacts. Save these with the walk
// so loading in the middle of a turn keeps the same paw on the ground.
type Contact = { x: number; y: number; dx: number; dy: number; planted: boolean; lift: number }
export type Footfalls = {
  turn: number
  pivot: number
  spring: number
  paws: Contact[]
}
export const aussieScale = 0.92
export function gait(d: DogPose) {
  const turn = d.footfalls?.pivot ?? 0
  const run = ease((d.speed - 2.9) / 2.65)
  const trot = ease((d.speed - 0.8) / 1.48)
  const travel = ease(d.speed / 0.93) * (1 - d.leap)
  const walk = Math.max(Math.abs(turn), travel)
  const stance = 0.61 - 0.096 * trot - 0.279 * run - 0.109 * Math.abs(turn)
  const length = strideLength(d.speed) / aussieScale
  return { run, trot, turn, travel, walk, stance, length }
}

export function pawArc(d: DogPose, g: ReturnType<typeof gait>, side: number, front: boolean) {
  const { run, trot, turn, travel, walk, stance, length } = g
  // Four contacts at a walk, diagonal pairs at a trot and a leading
  // forepaw in the gallop. Move back at ground speed through stance.
  const stagger = side > 0 ? 0.5 - 0.387 * run : 0
  const step = (d.stride + stagger + (front ? 0 : 0.24 + 0.26 * trot + 0.038 * run)) % 1
  const rise = ease((step - stance) / (1 - stance))
  const flex = Math.sin(Math.PI * rise) * walk
  const reach = stance * 0.5 - step + rise
  const stride = length * reach * travel
  const up = (0.077 + 0.049 * trot + 0.112 * run) * flex
  const { leap, nap } = d,
    sit = d.sit * (1 - nap)
  const x =
    (front ? 0.231 : -0.227) +
    stride +
    (front ? 0.019 : 0.188) * sit +
    (front ? 0.288 : 0.178) * nap +
    (front ? 0.129 : -0.15) * leap
  const y = side * (0.105 + 0.024 * sit + 0.039 * nap)
  // Short steps around the centre of the body on a standing pivot.
  const pivot = reach * 1.32 * turn
  return { x: x - y * pivot, y: y + pivot * x, up, flex, stride, rise, stance: step < stance }
}

export function pawContacts(d: DogPose, x: number, y: number, yaw: number, dt: number) {
  const feet = (d.footfalls ??= { turn: 0, pivot: 0, spring: 0, paws: [] })
  const angle = delta(d.yaw, yaw)
  const turn = limited(angle / (dt * 5.1), 1) * (1 - d.sit) * (1 - d.leap)
  const stopped = 1 - ease(d.speed / 2.4)
  feet.turn += (turn - feet.turn) * Math.min(1, dt * 13)
  if (Math.abs(feet.turn) < 0.001) feet.turn = 0
  feet.pivot = feet.turn * stopped
  feet.spring = d.leap > 0 ? 0.25 : Math.max(0, feet.spring - dt)
  d.stride += Math.abs(angle) * 0.76 * stopped * (1 - d.sit) * (1 - d.leap)
  const g = gait(d)
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw)
  const stride = Math.hypot(d.x - x, d.y - y)
  if (stride > 0.45 || d.leap > 0 || d.nap || (!g.walk && !feet.paws.some((p) => p.planted || p.lift))) {
    feet.paws.length = 0
    return
  }
  for (let i = 0; i < 4; i++) {
    const arc = pawArc(d, g, i < 2 ? -1 : 1, i % 2 === 0)
    const u = d.x + aussieScale * (c * arc.x - s * arc.y),
      v = d.y + aussieScale * (s * arc.x + c * arc.y)
    const foot = (feet.paws[i] ??= { x: u, y: v, dx: 0, dy: 0, planted: false, lift: 0 })
    // Keep the point of purchase fixed. If a turn or change of gait
    // would drag a loaded paw, shorten that stance and take a small step.
    const plant = arc.stance && g.walk > 0.04
    if (foot.planted) {
      foot.dx = foot.x - u
      foot.dy = foot.y - v
      const error = Math.hypot(foot.dx, foot.dy)
      if ((plant && error > 0.173) || (!g.walk && error > 0.019)) foot.lift = 1
    }
    if (foot.lift > 0) {
      const last = foot.lift
      foot.lift = Math.max(0, last - dt / 0.116)
      const weight = ease(foot.lift) / ease(last)
      foot.dx *= weight
      foot.dy *= weight
      foot.planted = false
    } else if (plant) {
      if (!foot.planted) {
        foot.x = u
        foot.y = v
        foot.dx = foot.dy = 0
      }
      foot.planted = true
    } else {
      const weight = g.walk ? 1 - ease(arc.rise / 0.68) : 0
      foot.dx *= weight
      foot.dy *= weight
      foot.planted = false
    }
  }
}
