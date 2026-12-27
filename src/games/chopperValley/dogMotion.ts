import { ease } from './gait.ts'
import type { Track } from './dogPath.ts'

export const delta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export const limited = (value: number, limit: number) => Math.max(-limit, Math.min(value, limit))
export const distance = (a: Track, b: Track) => Math.hypot(a.x - b.x, a.y - b.y)

// Use the pilot's active jump timing. The much longer free-fall
// timing makes a small dog hang in the air beside a running vault.
const gravity = 22
export const landingTime = 0.25

// Time to the apex plus time down from it. The clearance is measured
// above the higher paw contact, whichever way the jump goes.
export function jumpTime(height: number, clearance: number) {
  return Math.sqrt(2 / gravity) * (Math.sqrt(Math.abs(height) + clearance) + Math.sqrt(clearance))
}

// Add to the straight line between supports. This gives exactly
// -g acceleration even when one contact is higher than the other.
export function jumpHeight(duration: number, phase: number) {
  return 0.5 * gravity * duration * duration * phase * (1 - phase)
}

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

export type DogPose = ReturnType<typeof dogAt> & {
  sniff?: number
  footfalls?: Footfalls
  paddle?: number
  gather?: number
  landing?: number
  airPhase?: number
  perch?: number
  atWheel?: number
}

export function attention(dog: DogPose, dt: number, angle: number, interest: number, gaze = interest) {
  const target = Math.max(-0.88, Math.min(0.88, Math.atan2(Math.sin(angle), Math.cos(angle))))
  dog.glance += (target - dog.glance) * Math.min(1, dt * 6)
  dog.gaze += (gaze - dog.gaze) * Math.min(1, dt * 6)
  dog.interest += (interest - dog.interest) * Math.min(1, dt * 4)
  dog.tail = (dog.tail + dt * (4.3 + 4.5 * dog.interest)) % (2 * Math.PI)
}

// The model, each stride and the pilot's hand targets use the same
// scale. Ground distance advances the gait, including at a canter.
const size = 0.8
export const aussieScale = 0.92 * size
export function strideLength(speed: number) {
  return size * (0.918 + 0.76 * ease((speed - 1.4) / 2.8) + 1.62 * ease((speed - 4) / 6.6))
}

// Change leads while all four paws are tucked. Resuming the phase
// from takeoff would often land her on the same two hind feet.
export function leadWithForepaw(d: DogPose, dt: number) {
  const { run, trot } = gait(d)
  const offset = 0.1935 * run + 0.13 * (1 - trot) - 0.019 * run
  const contact = Math.min(0.08, (dt * d.speed) / (2 * strideLength(d.speed)))
  d.stride = Math.floor(d.stride) + 1 - offset - contact
}

// Let the shoulders build a turn, then brake into the new heading.
// Stay on the same side when the pilot crosses directly behind her.
type MovingDog = DogPose & { vx: number; vy: number; spin: number }
export function turnDog(d: MovingDog, angle: number, rate: number, dt: number) {
  if (Math.abs(angle) > 2.82 && angle * d.spin < -1) angle -= Math.sign(angle) * 2 * Math.PI
  const goal = limited(angle * 12, rate)
  d.spin += limited(goal - d.spin, 54 * dt)
  if (Math.abs(d.spin) < 0.009) d.spin = 0
  d.yaw += d.spin * dt
}

// Match the velocity of a moving target and ease into a stationary
// one. The last few centimetres take a short gathering step.
export function arrival(gap: number, speed = 0) {
  const room = Math.max(0, gap)
  return Math.min(Math.sqrt(speed * speed + 32 * room), speed + room * 10)
}

type Clear = (at: Track) => boolean

// Keep linear momentum independent of where her nose points. Only
// round a corner when the inside of the bend is clear. The length of
// the actual step drives the feet, including the last step of a stop.
function stepDog(d: MovingDog, vx: number, vy: number, dt: number, clear: Clear, mark?: Track) {
  const ax = vx - d.vx,
    ay = vy - d.vy
  const slowing = ax * d.vx + ay * d.vy < 0
  const rate = slowing ? 24 : 14
  const k = Math.min(1, (rate * dt) / Math.max(0.001, Math.hypot(ax, ay)))
  let u = d.vx + k * ax,
    v = d.vy + k * ay
  const x = mark ? mark.x - d.x : 0,
    y = mark ? mark.y - d.y : 0
  const len = Math.hypot(x, y)
  const dz = mark ? mark.z - d.z : 0
  if (k < 1 && (!len || Math.abs(u * y - v * x) > 0.04 * len)) {
    const trial = { x: d.x + dt * u, y: d.y + dt * v, z: d.z }
    if ((Math.abs(dz) > 0.08 && len < 0.63) || !clear(trial)) {
      const along = len ? Math.max(0, u * x + v * y) / (len * len) : 0
      u = x * along
      v = y * along
    }
  }
  if (mark && Math.hypot(u, v) * dt > len) {
    u = x / dt
    v = y / dt
  }
  d.vx = u
  d.vy = v
  d.speed = Math.hypot(u, v)
  d.x += u * dt
  d.y += v * dt
  const step = d.speed * dt
  if (len) d.z += dz * (step / len)
  d.grade += ((len ? limited(dz / len, 0.46) : 0) - d.grade) * Math.min(1, dt * 9)
}

export function coast(d: MovingDog, dt: number, clear: Clear) {
  stepDog(d, 0, 0, dt, clear)
}

export function trot(d: MovingDog, mark: Track, pace: number, dt: number, clear: Clear, face?: number) {
  const x = mark.x - d.x,
    y = mark.y - d.y
  const len = Math.hypot(x, y)
  // Turn toward the door or the pilot during the last two pawfalls.
  // The feet can finish a short step sideways as the shoulders turn.
  const direction = Math.atan2(y, x)
  const finish = face === undefined ? 0 : ease((0.56 - len) / 0.46)
  const turn = delta(direction + finish * delta(face ?? direction, direction), d.yaw)
  d.sit = Math.max(0, d.sit - 3.2 * dt)
  d.nap = Math.max(0, d.nap - dt * 3.1)
  turnDog(d, turn, 6.6 - d.speed * 0.19, dt)
  const alignment = Math.max(finish, ease((2.24 - Math.abs(turn)) / 1.61))
  const scale = len ? (pace * alignment * (1 - d.sit)) / len : 0
  stepDog(d, x * scale, y * scale, dt, clear, mark)
}

// Only the companion needs planted contacts. Save these with the walk
// so loading in the middle of a turn keeps the same paw on the ground.
type Contact = { x: number; y: number; dx: number; dy: number; planted: boolean; lift: number }
export type Footfalls = {
  turn: number
  pivot: number
  spring: number
  pace?: number
  paws: Contact[]
}
export function gait(d: DogPose) {
  const turn = d.footfalls?.pivot ?? 0
  const pace = d.footfalls?.pace ?? d.speed
  const run = ease((pace - 2.95) / 3.25)
  const trot = ease((pace - 0.66) / 1.86)
  const travel = ease(pace / 1.36) * (1 - d.leap) * (1 - (d.paddle ?? 0))
  const walk = travel + (1 - travel) * Math.abs(turn)
  const length = strideLength(d.speed) / aussieScale
  // Extra ground covered at a gallop belongs in the flight phase.
  // Keep the planted portion within reach of a real foreleg.
  const stance = Math.min(0.61 - 0.096 * trot - 0.279 * run - 0.109 * Math.abs(turn), 0.74 / length)
  return { run, trot, turn, travel, walk, stance, length }
}

export function pawArc(d: DogPose, g: ReturnType<typeof gait>, side: number, front: boolean) {
  const { run, trot, turn, travel, walk, stance, length } = g
  // Four contacts at a walk, diagonal pairs at a trot and a leading
  // forepaw in the gallop. Move back at ground speed through stance.
  const stagger = (side > 0 ? 0.5 : 0) - side * 0.1935 * run
  const pair = 0.13 * (1 - trot) - 0.019 * run
  const step = (d.stride + stagger + (front ? pair : 0.5 - pair)) % 1
  const rise = ease((step - stance) / (1 - stance))
  const flex = Math.sin(Math.PI * rise) * walk
  const reach = stance * 0.5 - step + rise
  const stride = length * reach * travel
  const up = (0.077 + 0.049 * trot + 0.112 * run) * flex
  const { leap, nap } = d,
    sit = d.sit * (1 - nap)
  // Tuck the paws onto the pickup’s shallow seat cushion.
  const perch = d.perch ?? 0
  const x =
    (front ? 0.231 : -0.227) +
    stride * (1 - 0.87 * perch) +
    (front ? -0.096 : 0) * perch +
    (front ? 0.019 : 0.188) * sit +
    (front ? 0.288 : 0.178) * nap +
    (front ? 0.129 : -0.15) * leap
  // Through the gathered part of a gallop the hind feet pass outside
  // the forefeet. Set the track here so a planted pad never slides.
  const track = (front ? -.027 : .066 * ease(.5 + 1.6 * stride)) * run * travel
  const y = side * (0.105 + track + 0.024 * sit + 0.039 * nap - 0.028 * perch)
  // Short steps around the centre of the body on a standing pivot.
  const pivot = reach * 1.32 * turn
  return { x: x - y * pivot, y: y + pivot * x, up, flex, stride, rise, track, stance: step < stance }
}

export function pawContacts(d: DogPose, x: number, y: number, yaw: number, dt: number) {
  const feet = (d.footfalls ??= { turn: 0, pivot: 0, spring: 0, paws: [] })
  const angle = delta(d.yaw, yaw)
  const turn = limited(angle / (dt * 5.1), 1) * (1 - d.sit) * (1 - d.leap)
  // A short memory for the pose, never for location. One hard brake
  // shouldn't change the leg sequence or raise the head in a frame.
  const pace = feet.pace ?? d.speed
  feet.pace = pace + limited((d.speed - pace) * Math.min(1, dt * 13), dt * 12)
  if (feet.pace < 0.024 && !d.speed) feet.pace = 0
  const stopped = 1 - ease(feet.pace / 2.4)
  feet.turn += (turn - feet.turn) * Math.min(1, dt * 13)
  if (Math.abs(feet.turn) < 0.001) feet.turn = 0
  feet.pivot = feet.turn * stopped
  feet.spring = d.leap > 0 ? landingTime : Math.max(0, feet.spring - dt)
  d.stride += Math.abs(angle) * 0.76 * stopped * (1 - d.sit) * (1 - d.leap)
  const g = gait(d)
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw)
  const stride = Math.hypot(d.x - x, d.y - y)
  if (stride < 0.45 && !d.leap && !d.nap) d.stride += stride / strideLength(d.speed)
  if (
    stride > 0.45 ||
    d.leap > 0 ||
    d.nap ||
    d.paddle ||
    (!g.walk && !feet.paws.some((p) => p.planted || p.lift))
  ) {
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
      // Recover a stretched paw before the gait fades right out.
      // Gather the forefeet first and let the haunches settle last.
      const gather = !d.speed && g.walk < (i % 2 ? 0.32 : 0.55)
      if ((plant && error > 0.173 * size) || (gather && error > 0.019 * size)) foot.lift = 1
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
