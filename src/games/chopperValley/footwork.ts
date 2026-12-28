import { bodyMotion, ease, soleFrame, stepRise } from './gait.ts'
import type { Injury } from './injury.ts'
import { nearPaving, pavementHeight } from './roadSurface.ts'
import { walkingHeight, ground, soilUnder, onBank, coverHeight } from './valley.ts'

type Pose = { x: number; y: number; z: number; yaw: number }
const sole = (side: number) => ({
  side,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  lift: 0,
  slope: 0,
  camber: 0,
  start: null as null | Pose,
  landing: null as null | Pose,
  toeOff: 0,
  heel: 0,
  settling: 0,
  startAge: 0,
  startLift: 0,
  recovery: false,
})
type Foot = ReturnType<typeof sole>
type Turn = {
  side: number
  from: number
  angle: number
  burst: number
  approach: number
  effort: number
  time: number
  contact: number
  release: number
  transfer: number
  duration: number
  phase: number
  unwind: boolean
  transferred: boolean
}

type Tread = { y: number; z: number; run: number; up: number; center: number; width: number }
export const footwork = () => ({
  tread: undefined as undefined | ((x: number, y: number) => Tread | undefined),
  bed: undefined as undefined | ((x: number, y: number) => number),
  gradeX: 0,
  gradeY: 0,
  terrain: false,
  feet: [sole(-1), sole(1)],
  injury: undefined as Injury | undefined,
  phase: 0,
  speed: 0,
  blend: 0,
  effort: 0,
  vx: 0,
  vy: 0,
  drive: 0,
  strideLean: 0,
  turnRate: 0,
  cutLoad: 0,
  corner: 0,
  look: 0,
  idle: 0,
  turn: null as Turn | null,
  arms: { swing: 0, follow: 0, run: 0, radio: 0 },
})
type Walker = Pose &
  ReturnType<typeof footwork> & {
    floor?: typeof ground
    parking?: import('./parking.ts').Parking
  }
const surfaceAt = (p: Walker) => p.bed ?? p.floor ?? soilUnder(p)
const arc = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const clamp = (x: number) => Math.min(1, Math.max(0, x))

// Cap foot reach at sprint speed. The rest of a long stride is flight.
export const jogSpeed = 5.4
export const runSpeed = 10.5
export const sprintAmount = (speed: number) => ease((speed - 3.05) / (jogSpeed - 3.05))
// Keep the wider balancing swing while accelerating or braking hard.
const easyJog = (speed: number, drive: number) =>
  ease((speed - 1.65) / 1.4) * (1 - sprintAmount(speed)) * (1 - ease(Math.abs(drive)))
const fullStride = (speed: number) => clamp((speed - jogSpeed) / (runSpeed - jogSpeed))

// The trailing heel is already uphill from the new support boot.
// Keep it close to the grade until the knee swings under the hips.
export function landingHeel(speed: number, grade: number) {
  return (0.06 + 0.14 * sprintAmount(speed)) * (1 - 0.84 * ease(-grade / 0.59))
}

export function landingReach(lead: boolean, speed: number, grade = 0) {
  const reach = lead
    ? Math.min(0.36, 0.086 * speed)
    : -Math.min(0.548, speed * (0.061 + 0.04 * sprintAmount(speed)))
  return reach / Math.hypot(1, 2 * grade)
}

// Open the descending stride into a turn while the hips catch up.
// The heel arrives on the line of travel, already facing the push.
export function landingTurn(p: Walker, spin: number) {
  if (!spin || p.tread || p.speed < 0.01) return 0
  const course = arc(Math.atan2(p.vy, p.vx) - p.yaw)
  if (course * spin <= 0) return 0
  return Math.sign(spin) * Math.min(0.75 * Math.abs(course), 0.059 * Math.abs(spin)) * ease(p.speed / 1.68)
}

// Use the walking surface, excluding steps, roofs and the vertical
// sides of props. Blackwood and flight school have different height surveys.
function survey(p: Walker) {
  const sample = surfaceAt(p)
  const { x, y, z } = p
  p.gradeX = p.gradeY = 0
  p.terrain = Math.abs(sample(x, y) - z) < 0.04
  const face = p.terrain ? sample : p.z > 2.6 && coverHeight(x, y) ? coverHeight : ground
  // Read the roof even though it isn't terrain. Skip vehicles, steps
  // and the open drop at an edge when choosing the sole's orientation.
  if (!p.terrain && (p.floor || p.tread || Math.abs(face(x, y) - z) > 0.04)) return
  // Judge a stony bank over a stride. A single facet under a toe
  // should not cause a scrambling turn as the pilot crosses a rock.
  const shingle = p.terrain && !p.floor && onBank(x, y)
  const radius = shingle ? 0.49 : 0.22
  const axis = (a: number, b: number) => {
    const front = face(x + a, y + b) - z,
      back = z - face(x - a, y - b)
    if ((!p.terrain || p.floor) && Math.abs(front - back) > 0.44) return 0
    return (front + back) / (2 * radius)
  }
  p.gradeX = axis(radius, 0)
  p.gradeY = axis(0, radius)
}

// Stick travel is measured along the hillside. Shorten the stride
// further on steep pitches, where the knee has to lift to each step.
export function hillPace(p: Walker, x: number, y: number, airborne = false) {
  if (!p.terrain) return 1
  // Read one step ahead so the last planted foot on a crest can
  // slow the body before the next one drops down the steeper face.
  const grade = x * p.gradeX + y * p.gradeY
  const sample = surfaceAt(p)
  const next = airborne ? grade : (sample(p.x + x * 0.86, p.y + y * 0.86) - p.z) / 0.86
  const rise = Math.abs(next - grade) < 2.2 ? Math.max(Math.abs(grade), Math.abs(next)) : Math.abs(grade)
  const cross = y * p.gradeX - x * p.gradeY
  let pace = 1 / Math.sqrt(1 + 2.8 * rise ** 2 + 0.55 * rise ** 4 + 0.56 * cross ** 2)
  // A sprint can eat up a second stride while we are braking.
  // Only probe open ground. A room's height field includes roofs.
  if (!airborne && pace > 0.36 && !p.tread) {
    const field = p.parking?.training
    const slope = field ? soilUnder(p) : sample
    if (field ? Math.abs(slope(p.x, p.y) - p.z) < 0.04 : !p.floor && !onBank(p.x, p.y)) {
      const ledge = slope(p.x + 1.83 * x, p.y + 1.83 * y)
      const pitch = Math.abs((ledge - p.z - 0.86 * next) / 0.97)
      pace = Math.min(pace, 1 - 0.61 * ease((pitch - 0.38) / 0.66))
    }
  }
  // Above a walking grade the next hold sets the pace. Side steps
  // need more time on the supporting boot to clear the other ankle.
  const brace = ease((Math.hypot(grade, cross) - 1.03) / 0.69)
  const stretch = (1.94 - 0.57 * ease(Math.abs(cross) / 1.62)) / (jogSpeed * Math.hypot(1, grade))
  return pace - Math.max(0, pace - stretch) * brace
}

function incline(p: Walker, yaw: number) {
  return p.gradeX * Math.cos(yaw) + p.gradeY * Math.sin(yaw)
}

function orient(p: Walker, f: Pose & { slope: number; camber: number }) {
  if (p.tread?.(f.x, f.y)) {
    f.slope = f.camber = 0
    return
  }
  f.slope = Math.atan(incline(p, f.yaw))
  f.camber = Math.atan(incline(p, f.yaw + Math.PI / 2) * Math.cos(f.slope))
}

// A toe can be on the next face while the body is still below
// the crease. Fit the sole between heel and toe on landing, then
// keep the whole plant fixed while the heel peels off.
function ridgeSole(p: Walker, f: Foot, support: number, x: number, y: number, dt: number) {
  if (!p.terrain || p.tread) return
  const sample = surfaceAt(p)
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  const at = (x: number) => sample(f.x + x * c, f.y + x * s)
  // The leading toe can hit rock while the ankle and hips are
  // still over level ground. Start fitting at the tip of the boot.
  let strength = Math.max(
    support,
    ease((Math.hypot(p.gradeX, p.gradeY) - 0.18) / 0.362),
    ease((Math.abs(f.z - p.z) - 0.019) / 0.068),
  )
  if (strength < 1) strength = Math.max(strength, ease((at(0.219) - f.z - 0.012) / 0.084))
  if (!strength || (!p.floor && onBank(p.x, p.y))) return
  // Rounding a sharp ridge, a small sideways correction can suddenly
  // put the next boot well down the other face. Limit its travel along
  // the rock, including the rise under the ankle.
  const dx = f.x - x,
    dy = f.y - y
  let groundZ = sample(f.x, f.y)
  const length = Math.hypot(dx, dy, groundZ - sample(x, y))
  const limit = (9.65 + 2.55 * fullStride(p.speed)) * dt
  if (length > limit) {
    const step = 1 - strength * (1 - limit / length)
    f.x = x + step * dx
    f.y = y + step * dy
    groundZ = sample(f.x, f.y)
  }
  const edge = at(0.177) - at(-0.079)
  const slope = Math.atan(edge / 0.256)
  const horizontal = Math.cos(slope)
  const heel = at(-0.097 * horizontal),
    toe = at(0.219 * horizontal)
  const angle = Math.min(1.19, Math.max(-1.29, Math.atan2(toe - heel, 0.316 * horizontal)))
  const lift = f.start ? ease(f.lift / 0.09) : 0
  const floor = Math.max(groundZ, toe - 0.219 * Math.sin(angle), heel + 0.097 * Math.sin(angle))
  const fit = strength * (1 - 0.57 * lift)
  f.slope += fit * (angle - f.slope)
  const base = floor + Math.min(0.11, Math.max(0, f.z - floor)) * lift
  f.z = f.start ? f.z + strength * (base - f.z) : groundZ
}

// Treads are shorter than a boot. Fit the uphill end of the sole and
// let the other end overhang the nosing. On descent that end is the toe.
function treadPosition(step: Tread, yaw: number) {
  const along = Math.sin(yaw) * step.up
  const tip = Math.max(0.097 * -along, 0.219 * along) + 0.045 * Math.abs(Math.cos(yaw))
  return step.y + step.up * Math.min(0, step.run / 2 - tip - 0.027)
}

function target(p: Walker, side: number, time: number, yaw = p.yaw, spread = 0, lead = 0, turn?: Turn) {
  const cross = incline(p, yaw + Math.PI / 2)
  const width = (side * (0.132 - 0.054 * p.effort + spread)) / Math.sqrt(1 + 0.9 * cross * cross)
  let x = p.x + time * p.vx - Math.sin(yaw) * width + Math.cos(yaw) * lead
  let y = p.y + time * p.vy + Math.cos(yaw) * width + Math.sin(yaw) * lead
  if (turn?.burst) {
    // Place the first step in the exit direction before the shoulders
    // complete the turn. Sample the ground at the new heel position.
    const exit = turn.from + turn.angle
    const reach = (0.218 * turn.burst) / Math.hypot(1, 1.6 * p.gradeX, 1.6 * p.gradeY)
    x += reach * Math.cos(exit)
    y += reach * Math.sin(exit)
  }
  const facing = yaw + 0.085 * side
  const step = p.tread?.(x, y)
  if (step) {
    // The steering correction into a narrow flight ends before contact.
    // Projecting it a full stride ahead can land both boots in one spot.
    x -= Math.max(0, time - 0.14) * p.vx
    return { x, y: treadPosition(step, facing), z: step.z, yaw: facing }
  }
  let level = p.bed ? p.bed(x, y) : p.floor ? p.floor(x, y) : walkingHeight(x, y, p.z, p.parking)
  if (!p.floor && level < 0.13 && nearPaving(x, y)) {
    const c = Math.cos(facing),
      s = Math.sin(facing)
    level = Math.max(
      level,
      pavementHeight(x + c * 0.219, y + s * 0.219),
      pavementHeight(x - c * 0.097, y - s * 0.097),
    )
  }
  return {
    x,
    y,
    z:
      (p.tread && Math.abs(level - p.z) < 0.84) ||
      Math.abs(level - p.z - (x - p.x) * p.gradeX - (y - p.y) * p.gradeY) < 0.26 ||
      (p.terrain &&
        !p.floor &&
        onBank(p.x, p.y) &&
        level === surfaceAt(p)(x, y) &&
        Math.abs(level - p.z) < 0.69)
        ? level
        : p.z,
    yaw: facing,
  }
}

export function restReach(side: number, grade: number) {
  return (side > 0 ? 0.084 : -0.041) / (1 + 4 * Math.abs(grade))
}

function restStep(p: Walker, side: number, yaw = p.yaw) {
  if (!('travel' in p) || p.tread) return target(p, side, 0, yaw)
  const pose = target(p, side, 0, yaw, 0.018, restReach(side, incline(p, yaw)))
  pose.yaw += side * 0.062
  return pose
}

export function stand(p: Walker, rested = false) {
  p.turn = null
  p.phase = p.speed = p.blend = p.effort = p.vx = p.vy = 0
  p.drive = p.strideLean = p.cutLoad = p.turnRate = p.corner = p.look = p.idle = 0
  p.arms.swing = p.arms.follow = p.arms.run = p.arms.radio = 0
  survey(p)
  for (const foot of p.feet) {
    Object.assign(foot, sole(foot.side), rested ? restStep(p, foot.side) : target(p, foot.side, 0))
    orient(p, foot)
  }
}

function liftFromHere(foot: Foot) {
  foot.landing = null
  foot.startLift = foot.lift
  foot.start = { x: foot.x, y: foot.y, z: foot.z + foot.lift, yaw: foot.yaw }
  foot.toeOff = foot.pitch
  foot.settling = 0
}

// Read the top plane once on takeoff. A standing climb loads the
// lead boot before the hips clear the edge. Its sole must stay in
// exactly the same place as the first grounded stride takes over.
export function ledgeStep(p: Walker, end: Pose, side: number, speed: number, weight: number) {
  const landing = { ...p, ...end, effort: 1 }
  survey(landing)
  const reach = 0.3 * landingReach(true, speed, incline(landing, end.yaw))
  const boot = { ...target(landing, side, 0, end.yaw, 0, reach), slope: 0, camber: 0, weight }
  orient(landing, boot)
  return boot
}

// Continue on the landing leg. A two-foot reset between the jump and the
// next running step loses the whole backswing and makes the feet snap shut.
export function touchdown(
  p: Walker,
  front: number,
  stride = p.speed,
  edge = false,
  step: ReturnType<typeof ledgeStep> | null = null,
  turn = 0,
) {
  const { vx, vy, speed } = p
  stand(p)
  if (stride < 0.05) {
    if (edge) return
    for (const foot of p.feet) {
      Object.assign(foot, restStep(p, foot.side))
      orient(p, foot)
    }
    return
  }
  Object.assign(p, { vx, vy, speed })
  p.strideLean = fullStride(stride)
  p.blend = ease((stride - 1.45) / 1.62)
  p.effort = ease(stride / 1.24)
  p.phase = front < 0 ? 0 : 1
  p.arms.swing = -front * (0.22 + 0.37 * sprintAmount(stride)) * p.effort
  p.arms.run = p.blend * (0.24 + 0.55 * sprintAmount(stride))
  const grade = incline(p, p.yaw + turn)
  for (const boot of p.feet) {
    const lead = boot.side === front
    // A pull-up has already placed the supporting sole beneath the
    // hips. Start the next stride there, without moving that boot.
    const rest = edge || step || p.tread ? 0 : 1 - p.effort
    const reach = edge ? 0 : landingReach(lead, stride, grade) + rest * restReach(boot.side, grade)
    Object.assign(boot, target(p, boot.side, 0, p.yaw + turn, edge ? 0.054 * p.effort : rest * 0.018, reach))
    boot.yaw += boot.side * 0.062 * rest
    if (lead && step) {
      boot.x += (step.x - boot.x) * step.weight
      boot.y += (step.y - boot.y) * step.weight
      boot.z += (step.z - boot.z) * step.weight
    }
    if (edge || (lead && step)) orient(p, boot)
    if (!lead) {
      boot.pitch = edge ? 0 : -(0.46 + 0.41 * sprintAmount(stride)) * p.effort
      boot.lift = edge ? 0 : landingHeel(stride, grade) * p.effort
      liftFromHere(boot)
      boot.startAge = 1
    }
  }
}

// Prefer a boot already carrying weight. If that foot is trailing, finish
// the incoming step first. At 180° the available plant chooses the turn.
function beginTurn(p: Walker, angle: number, pace: number, landing: number) {
  // A push from low speed takes weight earlier. Leave room to
  // accelerate out of the pivot while keeping the supporting toe fixed.
  const burst = ease((pace - 2.2) / 2.9) * ease((3.8 - p.speed) / 2.3)
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const score = (foot: Foot) => {
    const ahead = (foot.x - p.x) * c + (foot.y - p.y) * s
    const trailing = ease((-ahead - 0.045) / 0.21) * p.blend
    const turning = angle * 0.5
    const lateral = (foot.y - p.y) * c - (foot.x - p.x) * s
    const clearance =
      (lateral * Math.cos(turning) + (0.099 * p.speed - ahead) * Math.sin(turning)) * foot.side
    const blocked = foot.start ? 0 : ease((0.07 - clearance) / 0.255)
    // A low heel may have just left the ground. Its partner is already
    // coming forward and can brake without reversing the swing.
    const departing = foot.start
      ? ease((1.11 - ((p.phase + (foot.side > 0 ? 1 : 0)) % 2)) / 0.57) * ease((p.speed - jogSpeed) / 2)
      : 0
    const contact = foot.start ? -foot.lift * 0.6 - 0.49 * departing : 0.22 - 0.96 * trailing
    const open = 0.06 + 0.086 * (1 - ease(p.speed / 1.5))
    return ahead + contact - Math.sign(angle) * foot.side * open - blocked * 1.15
  }
  const [left, right] = p.feet
  const stairs = p.tread?.(p.x, p.y)
  // Continue the turn begun in the air. Push off the outside foot so
  // the inside leg has a clear first step. At speed the existing plant
  // has to brake first, and on stairs it may be the only support.
  const unwind = landing > 0.65 && !stairs && p.speed < 2.75 + 1.4 * ease((Math.abs(angle) - 1.62) / 1.18)
  const support = unwind
    ? angle > 0
      ? left
      : right
    : (stairs && p.feet.find((foot) => !foot.start)) || (score(left) >= score(right) ? left : right)
  const free = support === left ? right : left
  const ahead = (support.x - p.x) * c + (support.y - p.y) * s
  // In a walking about-face the inside boot can already be in front.
  // Open it first so the other leg has a lane through the pivot.
  if (!stairs && !support.start && support.side * angle > 1.92 && ahead > 0.128 && p.speed < 2.65)
    liftFromHere(support)
  const hard = ease((p.speed - 4.8) / 2.15)
  const height = support.lift + (unwind ? Math.max(0, support.z - p.z) : 0)
  const ordinary = 0.079 + 0.049 * clamp(height / 0.18)
  const stamp = 0.043 + 0.057 * ease(height / 0.275) + 0.015 * ease(-ahead / 0.23)
  const contact = support.start ? ordinary + hard * (stamp - ordinary) : 0
  const forward = (free.x - p.x) * c + (free.y - p.y) * s
  const release = free.start
    ? 0
    : Math.min(contact * (1 - 0.46 * burst), Math.max(0, forward + 0.35) / p.speed)
  // A pushed-off foot will be behind the hips by the time braking ends.
  // Open toward it in that case, so the legs don't scissor across the pivot.
  // Use the shorter braking distance of a full-stick reversal.
  const stop = 32 + 116 * ease(fullStride(pace))
  const behind = !support.start && ahead < (p.speed * p.speed) / stop - 0.05
  if (!unwind && Math.abs(angle) > 2.88 && support.side * angle > 0 !== behind)
    angle -= Math.sign(angle) * Math.PI * 2
  // A turn from rest can open immediately. A running cut still has
  // to wait for the forward boot to come down and carry the load.
  const ready = 1 - ease(p.speed / 2.2)
  const hold = contact
    ? contact + 0.115 - 0.038 * burst
    : Math.max(0.14, Math.min(0.2, (ahead + 0.49) / p.speed))
  const transfer = Math.max(hold - 0.049 * ready, release + 0.16 - 0.034 * ready, stairs ? 0.232 : 0)
  // A boot already behind a fast runner cannot support a full pivot.
  // Pass the load on before the trailing heel pulls the hips down.
  const cut = ease((p.speed - 2.7) / 1.8) * ease((2.33 - Math.abs(angle)) / 1.04)
  const over = contact ? 0 : ease((0.158 - ahead) / 0.213) * cut
  const normal = unwind
    ? Math.min(transfer, contact ? 0.148 + 0.067 * ease((p.speed - 2.64) / 1.15) : 0.132)
    : transfer + (0.103 - transfer) * over
  const dash = contact ? contact + 0.083 : Math.max(0.091, (ahead + 0.645) / p.speed)
  const strike = normal - hard * Math.max(0, normal - dash)
  for (const foot of p.feet) if (foot.start) liftFromHere(foot)
  const duration = Math.max(
    0.24 + (0.127 - 0.046 * hard) * ease((Math.abs(angle) - 1.36) / 1.78) - 0.08 * ready,
    (1.42 + 0.31 * ease((Math.abs(angle) - 1.45) / 1.45)) * strike,
  )
  return {
    side: support.side,
    from: p.yaw,
    angle,
    burst,
    approach: hard,
    effort: Math.max(hard, ease((pace - jogSpeed) / 2.8)),
    time: 0,
    contact,
    release,
    transfer: strike,
    duration: unwind ? Math.max(Math.abs(angle) / 10.6, 0.183) : duration,
    unwind,
    phase: p.phase,
    transferred: false,
  }
}

// Fit the next step to the distance left in the loaded leg. A quick
// change of mind can send the hips away from a fixed boot much sooner
// than the original turn predicted.
function timeTransfer(p: Walker, t: Turn, dt: number) {
  const support = p.feet[t.side > 0 ? 1 : 0]
  if (support.start || t.time >= t.transfer) return
  const dx = p.x - support.x,
    dy = p.y - support.y
  const away = dx * p.vx + dy * p.vy
  if (away <= 0.01) return
  const distance = Math.hypot(dx, dy)
  const limit = Math.max(0.38, 0.58 - Math.abs(p.z - support.z) * 0.64)
  const spare = Math.max(0, limit - distance)
  const speed = Math.max(0.5, away / Math.max(0.02, distance))
  // Solve distance = v*t + a*t²/2 for the push out of the turn.
  // Allow one simulation tick for contact, without skipping the swing.
  const until = (2 * spare) / (speed + Math.sqrt(speed * speed + 34 * spare))
  const latest = t.time + Math.max(0, until - dt * 0.94)
  t.transfer = Math.min(t.transfer, Math.max(t.release + 0.037, latest, t.transfer - 1.5 * dt))
}

// A countersteer can reverse the desired turn in a single tick.
// Let the shoulders decelerate, even as the legs respond immediately.
function face(p: Walker, step: number, pace: number, dt: number) {
  const weight = Math.max(
    p.turn?.approach ?? 0,
    ease((Math.max(p.speed, pace) - jogSpeed) / 1.44),
    ease(p.cutLoad / 0.3),
    ease(p.strideLean / 0.24),
  )
  const last = p.turnRate * dt
  const limit = dt * dt * 337
  p.yaw += step + weight * (Math.min(last + limit, Math.max(last - limit, step)) - step)
}

// The head anticipates the stick. On a cut the body starts opening while
// braking, passes over the support foot and finishes on the new stride.
export function steer(p: Walker, heading: number | undefined, dt: number, pace = 0, landing = 0, pass = 0) {
  const aim = heading === undefined ? 0 : arc(heading - p.yaw)
  // Redirect the current step until the weight has passed. After
  // touchdown a new cut can push directly from the new support.
  if (
    p.turn?.transferred &&
    heading !== undefined &&
    Math.abs(arc(heading - p.turn.from - p.turn.angle)) > 1.1
  )
    p.turn = null
  // A wall can turn the hips toward it while the landing continues
  // along it. If the velocity already follows the stick, simply unwind
  // those hips into the stride. Braking on a planted foot would pin it
  // on the wrong side of a runner who is still at speed.
  // Run through a bank. Set the braking foot early for a sharp cut.
  const threshold = p.speed > jogSpeed ? 1.73 : 1.16
  if (!p.turn && p.speed > 0.03 && Math.abs(aim) > threshold) {
    const course = arc(Math.atan2(p.vy, p.vx) - p.yaw - aim)
    if (p.speed < 1.82 || Math.abs(course) > 0.94) p.turn = beginTurn(p, aim, pace, landing)
  }
  const t = p.turn
  if (t) {
    t.time += dt
    if (!t.transferred && !p.tread) timeTransfer(p, t, dt)
    if (heading !== undefined) {
      const offset = arc(heading - t.from - t.angle)
      const change = Math.abs(offset) > 1.1 ? p.yaw + aim - t.from - t.angle : offset
      t.angle += change * (1 - Math.exp(-dt / 0.068))
    }
    const fraction = clamp(t.time / t.duration)
    const travel = t.unwind ? fraction * (1.21 - 0.21 * fraction) : 0.7 * ease(fraction) + 0.3 * fraction
    const delta = t.from + t.angle * travel - p.yaw
    face(p, Math.max(-12 * dt, Math.min(12 * dt, delta)), pace, dt)
    // Don't turn back toward the old momentum as the speed catches up.
    if (
      travel === 1 &&
      (p.speed < 0.03 || Math.abs(arc(Math.atan2(p.vy, p.vx) - p.yaw)) < 0.04 || t.time > t.duration + 0.2)
    )
      p.turn = null
    return t.from + t.angle - p.yaw
  }
  if (p.speed > 0.03) {
    // During a turning jump the hips already face the new course
    // while the old momentum is still bleeding off. Keep that bearing
    // through the first landing step instead of turning back into it.
    const drift = arc(Math.atan2(p.vy, p.vx) - p.yaw)
    const hold = Math.max(pass, ease(landing * 1.62))
    const turn = drift * (1 - hold) + aim * hold
    // At a walking pace ease the body into a lateral step. A deliberate
    // change of heading and a running cut still respond at full speed.
    const sidestep = ease((1.75 - p.speed) / 1.18) * ease((1.1 - Math.abs(aim)) / 0.57)
    const rate = 12 - 7.8 * sidestep
    const step = Math.min(Math.abs(turn) * (1 - sidestep * Math.exp(-dt / 0.063)), dt * rate)
    face(p, Math.sign(turn) * step, pace, dt)
  }
  return heading === undefined ? 0 : arc(heading - p.yaw)
}

// Keep the world-space sole and its heading fixed from heel strike until
// toe-off. Only the airborne boot tracks a new target as the player steers.
function swing(
  p: Walker,
  foot: Foot,
  to: Pose,
  t: number,
  run: number,
  strength: number,
  sprint = 0,
  strideTime = 0,
) {
  const from = foot.start!
  // Commit to one tread before the boot passes the supporting knee.
  // Re-predicting a snapped destination through heel strike can jump
  // a full riser in one frame even at constant speed.
  const stairs = foot.landing || p.tread?.(from.x, from.y) || p.tread?.(to.x, to.y)
  const pivoting = p.turn && !p.turn.transferred ? p.turn : null
  if (foot.landing || (stairs && t >= (pivoting ? 0.12 : 0.24))) {
    foot.landing ??= to
    to = foot.landing
  }
  const rise = p.speed > 0.01 ? (p.gradeX * p.vx + p.gradeY * p.vy) / p.speed : 0
  const hill = ease(Math.abs(rise) / 0.75)
  const fast = pivoting ? 0 : fullStride(p.speed)
  // Bring the trailing boot through sooner as the stride lengthens.
  const delay = (run * 0.15 - 0.056 * sprint) * (1 - hill) * (1 - fast) ** 3
  // A graded gravel shoulder only changes the sole height. Re-timing
  // the swing as its target crosses the asphalt snaps the knee forward.
  const stepOver = stairs
    ? Math.max(-0.19, Math.min(pivoting ? 0.12 : 0.148, (to.z - from.z) * 1.55))
    : 0
  const across = stepOver ? clamp((t - Math.max(0, stepOver)) / (1 - Math.abs(stepOver))) : t
  // A longer flight gives the boot time to fold behind the knee,
  // then pull back under the body before contact. Save the full
  // extension of the leg for the push instead of the next strike.
  const arcHeight = Math.sin(Math.PI * t)
  const ends = 1 - arcHeight
  const recovery = 0.008 * sprint + fast * (0.04 + 0.07 * (1 - fast) + 0.08 * ends)
  const recoil = recovery * Math.sin(2 * Math.PI * t) * arcHeight
  // The free foot is already airborne on touchdown. Start its return
  // during compression and taper the extra reach away by heel strike.
  const landingSwing = foot.startAge === 1 && foot.startLift && !p.turn && !stairs && !foot.recovery
  const through = landingSwing ? 0.46 * run * (1 - hill) : 0
  const progress =
    recoil +
    ease((across - delay) / (1 - delay)) +
    through * t * (1 - t) ** 2 +
    (p.turn ? 0.9 * ease(foot.startLift / 0.25) * t * (1 - t) ** 2 : 0) -
    0.027 * sprint * Math.sin(Math.PI * ease((t - 0.52) / 0.48))
  foot.x = from.x + (to.x - from.x) * progress
  foot.y = from.y + (to.y - from.y) * progress
  foot.z = from.z + (to.z - from.z) * progress
  // Once the toe is clear, carry the swing around a bend with the
  // runner. The original footprint is now on the previous heading.
  if (strideTime && !stairs && t < 1) {
    const weight = (1 - progress) * ease(t / 0.247) * ease(p.strideLean / 0.54)
    foot.x += (to.x - strideTime * p.vx - from.x) * weight
    foot.y += (to.y - strideTime * p.vy - from.y) * weight
  }
  // Steer from the current boot heading. Choosing the shortest arc from
  // toe-off every tick can flip a swinging boot on a full reversal.
  const turn = arc(to.yaw - foot.yaw)
  const steer = stairs ? 0.04 + 0.96 * t * t : 0.11 + 0.89 * progress
  if (t > 0) foot.yaw += t >= 1 ? turn : Math.max(-0.34, Math.min(0.34, turn * steer))
  // Lift from the toe, fold behind the hip, then carry the knee high
  // while the other boot leaves the ground. Level the boot for contact.
  const knee = 0.09 * ease((t - 0.53) / 0.26) * ease((1 - t) / 0.175)
  // Steepen the pickup and the downswing at speed. The ankle can
  // clear the extended leg at each end without a higher mid-stride.
  const pickup = 0.066 + fast * 0.36 * ends ** 2
  foot.lift =
    (0.055 + (0.163 * run + fast * 0.068) * (1.5 - t) + sprint * 0.083) * arcHeight ** 2 +
    sprint * (pickup * arcHeight + knee)
  if (pivoting?.side === foot.side) foot.lift *= 1 - 0.86 * pivoting.approach
  if (run < 1 && !p.floor && !foot.startLift && p.z < 0.25 && nearPaving(to.x, to.y)) {
    foot.lift += (1 - run) * Math.abs(to.z - from.z) * arcHeight ** 2
  }
  // A landing can start this step with the heel already folded high.
  // Carry that lift through toe-off, then absorb it into the new arc.
  if (foot.startLift && !stairs) {
    foot.lift -= Math.min(foot.lift * 0.67, foot.startLift * (1 - progress) * ease(t / 0.32))
    // Keep the returning knee below the gloves as the hips sink.
    foot.lift *= 1 - through * (0.6 + 0.85 * sprint) * (1 - ease((t - 0.36) / 0.4))
  }
  // A walk reaches with the heel. At speed the whole sole takes the
  // runner's weight, with the toe just clear on the way in.
  foot.heel = (0.22 - 0.11 * run - 0.055 * sprint - 0.028 * fast) * strength
  const plantTime = 0.23 + 0.09 * sprint
  foot.pitch = foot.toeOff * (1 - ease((t - 0.23) / 0.52)) + foot.heel * ease(1 - (1 - t) / plantTime)
  foot.pitch -=
    (0.4 * sprint + 0.6 * fast) *
    Math.max(0, 1.12 + foot.toeOff) *
    ease((t + 0.028 * fast) / (0.16 - 0.042 * fast)) *
    (1 - ease((t - 0.22) / 0.39))
  orient(p, foot)
  if (stairs) {
    // Rise before advancing over the next nosing. Keep the heel up
    // longer in the other direction, then lower it onto the flat.
    const delta = to.z - from.z
    const height = delta > 0 ? ease(t / 0.91) : ease((t - 0.09) / 0.91)
    foot.z = from.z + delta * height
    // A pivot can start halfway through an ordinary step. Carry that lift
    // into the turn instead of bouncing the heel up for a second time.
    const lift = delta < 0 ? 0.088 + 0.092 * ease(t / 0.66) : 0.163 - 0.049 * ease(delta / 0.6)
    foot.lift = (pivoting ? 0.151 - 0.142 * ease(foot.startLift / 0.098) : lift) * arcHeight ** 2
    foot.pitch *= delta < 0 ? 0.12 : 0.4
    foot.slope = foot.camber = 0
  } else if (p.terrain && (p.gradeX || p.gradeY)) {
    // A swinging foot crosses the crease between terrain triangles.
    // Interpolating endpoint heights cuts right through convex ridges.
    const z = (surfaceAt(p))(foot.x, foot.y)
    if (Math.abs(z - p.z - (foot.x - p.x) * p.gradeX - (foot.y - p.y) * p.gradeY) < 0.9)
      foot.z = z + foot.startLift * (1 - progress)
  }
  if (landingSwing && p.terrain) {
    // Keep the heel's initial lift separate from terrain height, so
    // a level landing doesn't trigger the ridge correction.
    const lift = foot.startLift * (1 - progress)
    foot.z -= lift
    foot.lift += lift
  }
  if (hill && !stairs) {
    // Clear the uphill knee early. Downhill, bring the heel through
    // under the hip before reaching for the next lower foothold.
    const travel = Math.sin(Math.PI * t) ** 2
    foot.lift += hill * travel * (rise > 0 ? 0.105 : -0.08 * run)
    if (rise < 0 && foot.startLift) foot.lift *= 1 - 0.67 * ease(-rise / 0.62)
    if (rise > 0) foot.lift += hill * Math.max(0, p.z - foot.z - 0.19) * ease(t / 0.16)
    foot.pitch *= 1 - 0.46 * hill * travel
    foot.slope *= 1 - travel * 0.55
  }
  // Count the height of the rock toward the heel lift. Adding the
  // whole sprint arc to it can drive the ankle up into the thigh.
  if (!p.floor && p.terrain && !stairs && onBank(p.x, p.y)) {
    const gap = foot.z - p.z
    const step = Math.max(0, foot.lift + gap - 0.38)
    if (step > 0) foot.lift -= Math.min(foot.lift * 0.8, step * 0.86)
  }
  if (t >= 1) {
    foot.landing = null
    foot.start = null
    foot.recovery = false
    foot.lift = 0
    foot.settling = 0
  }
  return !!stairs
}

// Share the final weight transfer between a pilot and a boarding passenger.
export function stepToMark(
  p: Walker,
  target: Pick<Pose, 'x' | 'y' | 'yaw'>,
  dt: number,
  surface: (x: number, y: number) => number | undefined,
) {
  const dx = target.x - p.x,
    dy = target.y - p.y
  const distance = Math.hypot(dx, dy)
  // Transfer weight over a planted sole. If it trails too far, let
  // the heel catch up before the hips move closer to the mark.
  const previous = p.speed,
    yaw = p.yaw
  const behind = (foot: { x: number; y: number }) =>
    ((p.x - foot.x) * dx + (p.y - foot.y) * dy) / Math.max(0.001, distance)
  const lag = Math.max(behind(p.feet[0]), behind(p.feet[1]))
  const pace = 0.12 + 0.88 * ease((0.327 - lag) / 0.141)
  const move = Math.min(1, (dt * pace) / Math.max(0.001, distance))
  const x = p.x + dx * move,
    y = p.y + dy * move
  const floor = surface(x, y)
  if (floor === undefined) return false
  p.x = x
  p.y = y
  p.z = floor
  p.speed = p.vx = p.vy = 0
  const turn = Math.atan2(Math.sin(target.yaw - p.yaw), Math.cos(target.yaw - p.yaw))
  if (p.turn) steer(p, target.yaw, dt)
  else p.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 8.5 * ease(1 - previous / 0.66))
  balance(p, previous, yaw, 0.36 * turn, dt)
  const planted = stride(p, dt, Infinity, 0, undefined, undefined, target)
  return move === 1 && !!planted && !p.turn && Math.abs(turn) < 0.04
}

// Bring one foot home at a time on stopping, including a stop against
// a wall. The planted foot must not move when the camera swings around.
function settle(p: Walker, dt: number, mark?: Pick<Pose, 'x' | 'y' | 'yaw'>) {
  const face = mark?.yaw
  // A sprint can stop between contacts. Take the weight on the lower
  // sole before bringing the other boot home.
  if (!p.tread && !mark && p.feet[0].start && p.feet[1].start) {
    const [left, right] = p.feet
    const support = left.lift < right.lift ? left : right
    if (!support.settling && support.lift < 0.035 && support.z === p.z) {
      support.start = null
      support.recovery = false
      support.landing = null
      support.lift = 0
    }
  }
  const active = p.feet.find((f) => f.start)
  let stepping = active
  const turn = face === undefined ? 0 : arc(face - p.yaw)
  // On the last step to a handle, aim for where the hips will arrive.
  // Retargeting to the moving pelvis every tick takes an extra shuffle.
  let aim = p
  if (mark) {
    const dx = mark.x - p.x,
      dy = mark.y - p.y
    const reach = 0.18 * (1 - ease(Math.abs(turn) / 0.7))
    const u = Math.min(1, reach / Math.max(0.001, Math.hypot(dx, dy)))
    aim = { ...p, x: p.x + u * dx, y: p.y + u * dy }
  }
  if (!stepping && face !== undefined) {
    const score = (foot: Foot) => {
      const home = restStep(aim, foot.side)
      return (
        Math.hypot(home.x - foot.x, home.y - foot.y) +
        0.06 * Math.abs(arc(home.yaw - foot.yaw)) +
        0.023 * foot.side * turn
      )
    }
    const [left, right] = p.feet
    const a = score(left),
      b = score(right)
    if (Math.max(a, b) > 0.04) stepping = a > b ? left : right
  }
  for (const foot of p.feet) {
    // Aim for the heading at touchdown.
    // The boot that has farther to turn opens a lane for the other.
    const predict = 1.22 * Math.max(0, 1 - foot.settling - dt * 7.4)
    const to = restStep(aim, foot.side, p.yaw + Math.sign(turn) * Math.min(predict, Math.abs(turn)))
    const gap = Math.hypot(foot.x - to.x, foot.y - to.y)
    if (!stepping && (gap > 0.025 || Math.abs(arc(foot.yaw - to.yaw)) > 0.12)) stepping = foot
    if (foot !== stepping && !foot.start) {
      foot.pitch *= Math.exp(-dt * 24)
      continue
    }
    if (!foot.settling) liftFromHere(foot)
    // Measure from toe-off so a longer step keeps its time to settle
    // all the way through contact. Leave stairs and marked approaches
    // on their own timing.
    const from = foot.start!
    const stairs = p.tread?.(p.x, p.y)
    const relaxed = !mark && !stairs && !p.tread?.(to.x, to.y) && !p.tread?.(from.x, from.y)
    const travel = relaxed ? clamp(Math.hypot(from.x - to.x, from.y - to.y) / 0.56) : 0
    const duration = relaxed ? 0.145 + 0.135 * travel : 1 / (stairs ? 4.72 : 7.4)
    foot.settling = Math.min(1, foot.settling + dt / duration)
    const landing = foot.settling
    swing(p, foot, to, landing, 0, 0)
    // Let a short adjustment skim the ground. A foot already coming
    // down from the last stride needs very little extra lift.
    if (relaxed) foot.lift *= (0.2 + 0.56 * travel) * (1 - 0.8 * ease(foot.startLift / 0.055))
    if (face !== undefined) {
      const support = p.feet[foot.side > 0 ? 0 : 1]
      if (!support.start)
        clearAnkle(p, foot, support, landing, 0.196 + 0.118 * Math.abs(Math.sin(foot.yaw - support.yaw)))
    }
  }
  if (!stepping) p.phase = 0
  return !stepping
}

// Open the stepping knee around the planted ankle. Follow the body's
// changing heading so a short stick correction cannot cross the boots.
function clearAnkle(p: Walker, free: Foot, support: Foot, progress: number, width: number, weight = 1) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const a = soleFrame(free, free.z + free.lift).ankle
  const b = soleFrame(support, support.z + support.lift).ankle
  const gap = (a[0] - b[0]) * c + (a[1] - b[1]) * s
  const lateral = ((a[1] - b[1]) * c - (a[0] - b[0]) * s) * free.side
  const stairs =
    free.landing ||
    p.tread?.(p.x, p.y) ||
    p.tread?.(free.x, free.y) ||
    (free.start && p.tread?.(free.start.x, free.start.y))
  const arc =
    ease(progress / 0.58) *
    ease((0.87 - Math.abs(gap)) / 0.61) *
    (stairs ? ease((0.85 - progress) / 0.385) : 1)
  const widen =
    Math.min(
      0.295 +
        0.173 * ease(Math.max(p.strideLean, p.cutLoad) / 0.27) +
        0.16 * (p.turn?.burst ?? 0) * ease(progress / 0.8),
      Math.max(0, width - lateral),
    ) *
    arc *
    weight *
    free.side
  free.x -= s * widen
  free.y += c * widen
  if (widen && p.terrain && !stairs) {
    const z = (surfaceAt(p))(free.x, free.y)
    if (
      Math.abs(z - free.z) < 0.36 ||
      Math.abs(z - p.z - (free.x - p.x) * p.gradeX - (free.y - p.y) * p.gradeY) < 0.16
    )
      free.z = z + free.startLift * (1 - ease(progress))
  }
}

// Turn the free boot along a close wall before it plants. The sole
// has a longer toe than heel, and sweeps its width around the pivot.
type Wall = Pick<Pose, 'x' | 'y' | 'yaw'>
function clearWall(foot: Foot, wall?: Wall) {
  if (!wall) return
  const nx = Math.cos(wall.yaw),
    ny = Math.sin(wall.yaw)
  const front = Math.cos(foot.yaw - wall.yaw)
  const toe = Math.max(0.236 * front, -0.12 * front) + 0.083 * Math.abs(Math.sin(foot.yaw - wall.yaw))
  const over = (foot.x - wall.x) * nx + (foot.y - wall.y) * ny + toe + 0.018
  if (over > 0) {
    foot.x -= nx * over
    foot.y -= ny * over
  }
}
function turnStep(p: Walker, t: Turn, wall?: Wall, near?: Wall) {
  // Keep the transfer in reach even when turning across a steep face.
  const stepScale = 1 / Math.hypot(1, 1.6 * p.gradeX, 1.6 * p.gradeY)
  const support = p.feet[t.side > 0 ? 1 : 0]
  const free = p.feet[t.side > 0 ? 0 : 1]
  if (support.start) {
    const yaw = t.from + (0.16 + 0.24 * ease(t.contact / 0.115)) * t.angle
    const to = target(
      p,
      support.side,
      Math.max(0, t.contact - t.time),
      yaw,
      (0.085 - 0.045 * t.burst) * stepScale,
      (0.17 - 0.105 * t.burst) * stepScale,
      t,
    )
    const landing = t.contact - t.time < 1e-7 ? 1 : t.time / t.contact
    swing(p, support, to, landing, 0, 0)
    if (!free.start || t.burst) clearAnkle(p, support, free, landing, 0.196)
    clearWall(support, wall)
    if (near) clearWall(support, near)
  } else {
    support.pitch *= 0.72
  }
  // Complete any trailing toe-off, then step out across the new line
  // of travel. Roll the support heel up only as the load passes.
  if (t.time <= t.release) return
  if (!free.start) liftFromHere(free)
  const progress = t.transfer - t.time < 1e-7 ? 1 : (t.time - t.release) / (t.transfer - t.release)
  const inside = free.side * t.angle > 0
  // If the player accelerates back out, land in the running lane.
  const pointing = t.from + t.angle * (inside ? 0.86 : 0.61)
  const running = t.approach * ease((p.speed - 5.3) / 2.6)
  const yaw = pointing + running * arc(p.yaw - pointing)
  const stair = p.tread?.(p.x, p.y)
  const remaining = Math.max(0, t.transfer - t.time)
  const time = stair ? Math.min(remaining, p.speed / 32) : remaining
  const to = target(
    p,
    free.side,
    time,
    yaw,
    0.078 * stepScale,
    (0.13 + 0.044 * Math.min(5.7, p.speed) - 0.11 * running - 0.087 * ease((0.158 - t.transfer) / 0.055)) *
      stepScale,
  )
  to.yaw = t.from + (stair || p.tread?.(to.x, to.y) ? 0.89 : 0.24 + 0.5 * progress) * t.angle
  if (t.approach && !p.tread) {
    const weight = t.approach * ease((p.speed - 2.7) / 2.95)
    to.yaw += weight * arc(p.yaw - to.yaw)
  }
  if (p.tread) {
    // With the hips across the flight, plant on the adjacent step.
    // Both heels on the same narrow tread would cross during the turn.
    const across = Math.cos(t.from + t.angle * 0.5) * free.side
    const base = stair && Math.abs(across) > 0.65 && p.tread(support.x, support.y)
    const next = base && p.tread(to.x, base.y + Math.sign(across) * base.run)
    const stop = next || p.tread(to.x, to.y)
    if (stop) {
      to.y = treadPosition(stop, to.yaw)
      to.z = stop.z
    }
  }
  swing(p, free, to, progress, 0.32, 0.55)
  if (!p.tread && progress < 1)
    free.lift +=
      0.11 * ease(p.cutLoad / 0.42) * (1 - ease(free.startLift / 0.24)) * Math.sin(Math.PI * progress) ** 2
  clearAnkle(p, free, support, progress, 0.214)
  clearWall(free, wall)
  if (near) clearWall(free, near)
  if (progress > 0.62) support.pitch = -(0.45 + 0.42 * fullStride(p.speed)) * ease((progress - 0.62) / 0.38)
  if (progress === 1) {
    t.transferred = true
    liftFromHere(support)
    support.recovery = true
    support.startAge = 1
  }
}

function turnLoad(t: Turn | null) {
  return t ? Math.sin(Math.PI * clamp(t.time / t.duration)) : 0
}

export function stride(
  p: Walker,
  dt: number,
  room = Infinity,
  brace = 0,
  wall?: Wall,
  near?: Wall,
  mark?: Pick<Pose, 'x' | 'y' | 'yaw'>,
) {
  survey(p)
  const rise = p.speed > 0.01 ? (p.gradeX * p.vx + p.gradeY * p.vy) / p.speed : 0
  const hill = ease(Math.abs(rise) / 0.75)
  const v = p.speed * Math.hypot(1, rise)
  // Keep an athletic stance as velocity crosses zero on a reversal.
  const demand = p.turn ? p.turn.effort * ease((p.turn.duration - p.turn.time) / 0.148) : 0
  p.cutLoad += (demand - p.cutLoad) * (1 - Math.exp(-dt / (demand > p.cutLoad ? 0.063 : 0.081)))
  const cut = ease((p.cutLoad - 0.036) / 0.92) * (1 - hill)
  const limp = p.injury?.kind === 'leg' ? p.injury.side : 0
  p.blend = limp ? 0 : Math.max(ease((v - 1.45) / 1.62), 0.63 * cut)
  p.effort = Math.max(ease(v / 1.24), ease(cut / 0.73))
  const run = p.blend
  const recovering = p.feet[0].recovery || p.feet[1].recovery
  const sprint = sprintAmount(v) * (1 - hill * 0.85)
  const fast = fullStride(v)
  // Give the easy jog a longer push and time to float between steps.
  // Keep the quick steps for steep ground and changes of direction.
  const jog = run * easyJog(v, p.drive) * (1 - hill) * (1 - cut)
  let cadence =
    0.24 * fast +
    0.32 * hill +
    1.3 +
    0.88 * ease(v / 1.55) +
    1.37 * run - 0.7 * jog +
    0.13 * sprint +
    (recovering ? 1.25 * (1 - run) : 0)
  // Lengthen the stride above a jog, reaching 3.528 steps/s at full sprint.
  // Apply this before the minimum rates for footing on stairs and slopes.
  cadence *= 1 - 0.1 * fast
  // Offset the right strike in a two-step cycle. Delay it for a sore
  // right leg, advance it for a sore left. Keep the full stride short
  // enough for the supporting boot to stay planted until the transfer.
  const delay = 0.22 * limp
  if (limp) cadence = Math.max(cadence, v / 0.61)
  const sideStep = Math.abs(p.vy * Math.cos(p.yaw) - p.vx * Math.sin(p.yaw))
  if (brace)
    cadence += brace * Math.max(0, 2.1 + 1.92 * ease(sideStep / 1.4) + 0.72 * ease(v / 1.9) - cadence)
  const tread = p.tread?.(p.x, p.y)
  if (tread) {
    // At pace take two steps at once. At a walk use every tread.
    const steps = 1 + ease((Math.abs(p.vy) - 0.76) / 0.66)
    cadence = Math.max(cadence, Math.abs(p.vy) / (tread.run * steps))
  }
  // A braking or twisted-off step may release both boots early. Finish
  // the incoming step promptly while retaining the normal stride length.
  let catchStep = 0
  if (!brace && !tread && p.feet[0].start && p.feet[1].start) {
    const early = ease((0.5 - Math.min(p.feet[0].startAge, p.feet[1].startAge)) / 0.22)
    catchStep =
      Math.max(ease((-p.drive - 0.3) / 0.47), p.cutLoad, early * ease((3.1 - v) / 0.88)) *
      ease((5.9 - v) / 2.51)
  }
  const advance = dt * (cadence + catchStep * (7.95 - cadence))
  const t = p.turn
  const planting = t && !t.transferred
  if (!t && v >= 0.02) {
    const settling = p.feet.find((f) => f.settling)
    if (settling) {
      // Finish a settling step on restart. Otherwise its old cycle
      // can leave both feet airborne for the whole first stride.
      p.phase = (settling.side < 0 ? 2 : 1 + delay) - (tread ? 0.51 : 0.21)
    } else if (p.phase === 0 && p.feet.every((b) => !b.start)) {
      // Start halfway through support on the good leg. From standing
      // the feet are together, so the first swing covers half a stride.
      if (limp) {
        p.phase = (limp < 0 ? 2 : 1 + delay) - 0.6
        const sore = p.feet[limp < 0 ? 0 : 1]
        liftFromHere(sore)
        sore.startAge = 1.4
      } else p.phase = 0.2
    }
  }
  const previousPhase = p.phase
  if (planting) {
    const strike = t.side < 0 ? 1 + delay : 0
    const distance = (strike - t.phase + 2) % 2
    p.phase =
      t.time >= t.transfer
        ? strike
        : (t.phase + (distance > 1.45 ? distance - 2 : distance) * (t.time / t.transfer) + 2) % 2
  } else if (v >= 0.02) p.phase = (p.phase + advance) % 2

  // Keep the arms in counterstep, but let them finish a swing when the
  // feet stop or rephase. Filter the two components to avoid a wrap at 2π.
  const arms = p.arms
  const pivot = turnLoad(t)
  // Let the forearm open on the backswing and follow the elbow forward.
  const carry = p.effort * (1 - 0.46 * Math.abs(p.corner)) * (1 - 0.55 * pivot) * (1 - 0.45 * jog)
  const phase = p.phase * Math.PI + 0.16 + 0.4 * jog + 1.06 * p.strideLean
  const response = 1 - Math.exp(-dt / (0.052 + 0.038 * fast * Math.abs(p.drive)))
  arms.swing += (carry * Math.cos(phase) - arms.swing) * response
  arms.follow += (carry * Math.sin(phase) - arms.follow) * response
  arms.run += (run - 0.22 * jog - arms.run) * (1 - Math.exp(-dt / 0.09))
  const check = (p.idle + 4.6) % 11
  // Even if movement interrupts the headset check, release the hand
  // through the same eased arc before it rejoins the stride.
  const radio = near ? 0 : clamp(Math.min(check - 6, 8 - check) / 0.54)
  arms.radio = Math.max(radio, arms.radio - dt / 0.31)
  if (planting) return turnStep(p, t, wall, near)
  if (v < 0.02) return settle(p, dt, mark)
  for (const foot of p.feet) {
    const offset = foot.side > 0 ? 1 - delay : 0
    const age = (p.phase + offset) % 2
    // A heel strike is the instant that boot's cycle wraps. Even a
    // near-exact step must finish before the next stance starts.
    const strike = foot.start && age < (previousPhase + offset) % 2
    if (foot.settling) {
      liftFromHere(foot)
      foot.startAge = Math.min(1.8, age)
    }
    // The pelvis passes over the forefoot sooner as speed builds.
    // Release on the toe before the rear knee straightens and locks.
    const push = tread
      ? 1 - foot.side * delay
      : 1.15 -
        foot.side * delay -
        (0.43 * run + 0.205 * sprint + (0.27 - 0.115 * fast) * fast + hill * (0.16 - 0.08 * run)) *
          (1 - brace) -
        0.15 * brace
    // Store the lift phase so changing speed cannot re-plant a boot midair.
    // On a tight turn shorten the stance before the hip can outpace
    // the trailing boot, even if the next ordinary toe-off is still ahead.
    const trailing = (p.x - foot.x) * p.vx + (p.y - foot.y) * p.vy > 0
    const crossed =
      trailing && !foot.start && !tread && p.speed > 0.8
        ? ease(0.39 - (Math.cos(foot.yaw) * p.vx + Math.sin(foot.yaw) * p.vy) / p.speed)
        : 0
    const bank = ease(p.strideLean / 0.42) * ease(Math.abs(p.corner) / 0.36)
    const hold = 0.058 * ease((-p.drive - 0.42) / 0.48) * ease((3 - v) / 2)
    const reach = 0.45 + 0.045 * fast + hold - (0.177 * crossed + 0.076 * bank) * ease(age / 0.32)
    const stretched = trailing && (Math.hypot(foot.x - p.x, foot.y - p.y) > reach || p.z - foot.z > 0.205)
    const other = p.feet[foot.side > 0 ? 0 : 1]
    if (!foot.start && (age >= push || (stretched && !tread))) {
      foot.startLift = 0
      foot.start = { x: foot.x, y: foot.y, z: foot.z, yaw: foot.yaw }
      foot.toeOff = Math.min(foot.pitch, -0.78 * ease(fast / 0.83) * sprint)
      foot.startAge = Math.min(age, push)
      if (p.z - foot.z > 0.205) foot.toeOff = Math.min(-0.44, foot.pitch)
    }
    if (foot.start) {
      const remaining = strike ? 0 : 2 - age
      const distance = Math.hypot(p.x - foot.start.x, p.y - foot.start.y)
      const release = tread
        ? 0
        : clamp((distance - 0.43 - 0.04 * fast) / (0.7 + 0.41 * sprint + 1.07 * fast)) * 0.49
      const arcTime = clamp(1 - remaining / (2 - foot.startAge))
      // Let the trailing heel catch up promptly when the new stride
      // is already moving away from the plant.
      const urgent = ease((distance - 0.45) / 0.32)
      const wrongWay = ease((1 - Math.cos(p.yaw - foot.start.yaw)) / 0.85) * ease((distance - 0.28) / 0.33)
      const sweep =
        (foot.recovery ? 0.19 * urgent : 0.24 * wrongWay * (1 - ease(p.strideLean / 0.52))) *
        ease(arcTime / 0.16) *
        (1 - arcTime) ** 2
      const releaseWeight = ease(p.strideLean / 0.62) * ease((arcTime - 0.09) / 0.26)
      const fraction = Math.max(
        foot.recovery ? release * ease(arcTime / 0.32) : release * (1 - releaseWeight),
        arcTime + sweep,
      )
      // At speed the hip can travel 17 cm in one tick. Place the boot
      // where the cycle crossed zero, even between two simulation ticks.
      const contact = strike && !tread ? -sprint * age : remaining
      const landing = target(
        p,
        foot.side,
        (contact +
          0.46 -
          0.3 * foot.side * delay -
          0.09 * ease((foot.startAge - 1.5) / 0.18) -
          0.176 * run -
          0.085 * sprint +
          hill * (rise > 0 ? 0.12 : -0.16)) /
          cadence,
        t && p.tread ? t.from + t.angle : p.yaw,
        Math.abs(p.corner) * 0.055 + brace * (0.067 + (0.5 * sideStep) / cadence),
      )
      const previousX = foot.x,
        previousY = foot.y,
        previousSlope = foot.slope
      // Heel strike clears the target. Keep its surface through this tick so
      // steering or braking cannot project it back onto the smooth incline.
      const carry = !foot.startLift && !foot.recovery && foot.startAge < 0.71
      const onSteps =
        swing(p, foot, landing, fraction, run, p.effort, sprint, carry ? 2 / cadence : 0) || tread
      // When braking, the old full-stride destination can disappear
      // halfway through the swing. Finish from the actual boot position.
      const brake =
        t || brace || onSteps || !fraction
          ? 0
          : ease((-p.drive - 0.028) / 0.415) *
            ease(1 - Math.hypot(p.gradeX, p.gradeY) / 0.36) *
            (1 - ease(fast / 0.57))
      if (brake) {
        const end = target(
          p,
          foot.side,
          Math.min(remaining / cadence, v / (room < 0.86 ? 84 : 68)),
          p.yaw,
          0.026,
          0.083,
        )
        const progress = Math.max(
          1 - Math.exp(-dt / 0.096),
          Math.min(1, (1.6 * advance) / (remaining + advance)),
        )
        foot.x += brake * (previousX + (end.x - previousX) * progress - foot.x)
        foot.y += brake * (previousY + (end.y - previousY) * progress - foot.y)
      }
      // A cut during that braking step can put the new footprint
      // across the planted leg. Keep the swing within sprint speed.
      if (!onSteps) {
        // A slow reversal can leave the old target beyond the knee
        // when the stick opens up. Shorten the reach before touchdown.
        const weight = ease(Math.max(p.cutLoad, p.drive * ease((4.8 - v) / 2)) / 0.115)
        if (weight) {
          const c = Math.cos(p.yaw),
            s = Math.sin(p.yaw)
          const reach = 0.358 + 0.15 * p.strideLean + 0.18 * ease(foot.lift / 0.26)
          const out = Math.max(0, (foot.x - p.x) * c + (foot.y - p.y) * s - reach) * weight
          foot.x -= c * out
          foot.y -= s * out
        }
        const dx = foot.x - previousX,
          dy = foot.y - previousY
        const step = Math.hypot(dx, dy)
        // Ease the heel to rest over the last part of a walk. A
        // change of course here belongs to the following stride.
        const commit =
          t || foot.recovery || foot.startAge > 1.44 ? 0 : (1 - run) * ease((fraction - 0.61) / 0.39)
        const limit = (11.9 + 9.7 * fast - (9.92 - 2.32 * p.effort) * commit) * dt
        if (step > limit) {
          foot.x = previousX + dx * (limit / step)
          foot.y = previousY + dy * (limit / step)
        }
        if (p.terrain && (brake || step > limit) && (p.gradeX || p.gradeY)) {
          const floor = (surfaceAt(p))(foot.x, foot.y)
          if (Math.abs(floor - p.z) < 0.42) foot.z = floor + foot.startLift * (1 - ease(fraction))
        }
      }
      if (brace) {
        // On rock lift the toe out from the face instead of tucking
        // the heel all the way under the hip as in a running stride.
        const out = brace * 0.1 * Math.sin(Math.PI * fraction) ** 2
        foot.x -= Math.cos(p.yaw) * out
        foot.y -= Math.sin(p.yaw) * out
        foot.lift *= 1 - 0.54 * brace
        foot.pitch *= 1 - 0.47 * brace
      }
      // Shorten only the incoming step. Loaded soles remain world-locked.
      if (room < 0.85) {
        const c = Math.cos(p.yaw),
          s = Math.sin(p.yaw)
        const along = (foot.x - p.x) * c + (foot.y - p.y) * s
        const overlap = Math.max(0, along + 0.245 - room)
        foot.x -= overlap * c
        foot.y -= overlap * s
      }
      if ((!other.start || foot.startAge > 1.5) && v < 5.1 && !onSteps) {
        // The recovering boot after a landing has only half a cycle
        // before it must be clear of the loaded foot.
        const pass = foot.startAge === 1 && foot.startLift ? 1.74 * fraction : fraction
        // The support ankle may still be across the body after the
        // shoulders finish turning. Keep its space until touchdown.
        const width =
          0.194 - 0.046 * p.effort * (1 - Math.max(brace, ease(Math.abs(p.corner) * 9), ease(sideStep * 4)))
        clearAnkle(p, foot, other, pass, width, 1 - ease((p.speed - 3.3) / 1.8))
      }
      // Halfway around a crest the outside step can land on the
      // steeper triangle below. Shorten it before it takes weight.
      if (p.terrain && p.z - foot.z > 0.238 && fraction > 0.36 && !onSteps) {
        const trim = ease((fraction - 0.36) / 0.36) * (1 - 0.238 / (p.z - foot.z))
        foot.x += trim * (p.x - foot.x)
        foot.y += trim * (p.y - foot.y)
        foot.z = (surfaceAt(p))(foot.x, foot.y)
      }
      if (foot.recovery) {
        const c = Math.cos(p.yaw),
          s = Math.sin(p.yaw)
        const width = foot.side * ((foot.y - p.y) * c - (foot.x - p.x) * s)
        const out =
          Math.max(0, 0.09 - width) * ease(arcTime / 0.45) * (1 - ease((fraction - 0.7) / 0.3)) * foot.side
        foot.x -= s * out
        foot.y += c * out
      }
      clearWall(foot, wall)
      if (near) clearWall(foot, near)
      ridgeSole(p, foot, brace, previousX, previousY, dt)
      // A boot over a crest can see both faces in consecutive ticks.
      // Turn it through the intervening angles while it is airborne.
      if (p.terrain && foot.start && !onSteps && foot.lift > 0.043) {
        const limit = dt * 11.3
        foot.slope = previousSlope + Math.max(-limit, Math.min(limit, foot.slope - previousSlope))
      }
    } else {
      // Settle the heel, take the weight over a flat sole, then rise
      // on the ball of the foot. soleFrame keeps that toe planted.
      const load = 1 - ease(age / (0.2 - 0.09 * fast))
      const roll = 0.38 - 0.103 * sprint - 0.108 * fast
      const lift = ease((age - push + roll) / (roll + 0.11 - 0.038 * sprint + 0.032 * fast))
      foot.pitch = foot.heel * load - (0.62 + 0.41 * run) * lift * p.effort
    }
  }
}

// A push from the legs leads the trunk. The helmet looks into a turn
// before the shoulders follow, and the knees take the weight on braking.
export function balance(p: Walker, previous: number, yaw: number, aim: number, dt: number) {
  // A corner can enter the path between the two axis probes. If contact
  // kills the stride, finish each airborne boot from where it is now.
  // Its discarded running target can be several metres behind us.
  if (previous > jogSpeed && previous - p.speed > 2 && !p.turn) {
    for (const foot of p.feet)
      if (foot.start) {
        liftFromHere(foot)
        foot.startAge = Math.min(1.8, (p.phase + (foot.side > 0 ? 1 : 0)) % 2)
      }
  }
  const force = (p.speed - previous) / dt
  const turn = arc(p.yaw - yaw) / dt
  p.turnRate = turn
  const effort = 1 - fullStride(p.speed) * (1 - ease(Math.abs(force) / 9))
  const target = effort * Math.max(-1, Math.min(1, force / (force < 0 ? 12 : 8)))
  const push = turnLoad(p.turn)
  const bank =
    Math.atan((turn * p.speed) / 12) + Math.sign(turn) * push * (0.53 - 0.14 * Math.min(jogSpeed, p.speed))
  p.drive += (target - p.drive) * (1 - Math.exp(-dt / (target < 0 ? 0.062 : 0.086)))
  // Let the chest carry on over the braking foot when the stick is
  // released. The legs can lose several metres per second in one step.
  p.strideLean += (fullStride(p.speed) - p.strideLean) * (1 - Math.exp(-dt / 0.069))
  p.corner +=
    (Math.max(-0.86, Math.min(0.86, bank)) - p.corner) * (1 - Math.exp(-dt / (p.turn ? 0.085 : 0.145)))
  const gaze = p.turn ? aim * 0.85 : aim + turn * 0.092
  p.look += (Math.max(-0.91, Math.min(0.91, gaze)) - p.look) * (1 - Math.exp(-dt / 0.078))
  p.idle = p.speed < 0.02 ? p.idle + dt : 0
}

export function pilotPose(p: Walker) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const walk = p.effort,
    run = p.blend * walk
  const gait = { ...bodyMotion(p.phase, walk, run), walk, run, lead: p.look, facing: 0, pivot: 0 }
  const { cycle } = gait
  const stride = fullStride(p.speed)
  const beat = cycle + 0.31 * stride
  // L.A.B.'s hips load first. Let the ribs follow, then absorb part of the
  // rise in the neck. These are offsets relative to the moving pelvis.
  const walking = walk - run
  const grade = Math.atan(incline(p, p.yaw))
  const across = Math.atan(incline(p, p.yaw + Math.PI / 2))
  const hill = Math.abs(grade)
  const level = 1 - ease(hill / 0.75)
  const sprint = sprintAmount(p.speed) * level
  const rebound = (delay: number) =>
    sprint * (0.002 - (0.018 - 0.006 * stride) * Math.cos(2 * beat - 1.09 - delay))
  gait.height += rebound(0) + stepRise(beat, walking, run, 0) - stepRise(cycle, walking, run, 0)
  const rise = stepRise(beat, walking, run, 0) + rebound(0)
  const chest = stepRise(beat, walking, run, 0.16 + 0.12 * run) * 0.9 + rebound(0.2) * 0.86 - rise
  const head = stepRise(beat, walking, run, 0.27 + 0.17 * run) * 0.71 + rebound(0.35) * 0.69 - rise
  const hipRoll = -(0.061 * walk - 0.016 * run) * Math.sin(cycle + 0.08)
  const hipPitch = (0.015 * walk + 0.012 * run) * Math.sin(2 * cycle + 0.4) - 0.08 * run
  const pitch = (0.021 * walk + 0.015 * run) * Math.sin(2 * cycle - 0.55)
  gait.pelvis += (0.018 * walk + 0.012 * run) * Math.cos(cycle)
  const rest = 1 - walk
  const radio = ease(p.arms.radio)
  const brake = Math.max(0, -p.drive)
  // Load the planted leg before pushing into the cut. Keep the shift
  // relative to the actual ankle, even after a short step against a wall.
  const turn = p.turn
  const load = turn
    ? ease((turn.time - turn.contact + 0.035) / 0.115) * ease((turn.transfer + 0.06 - turn.time) / 0.13)
    : 0
  if (turn && load) {
    const support = p.feet[turn.side > 0 ? 1 : 0]
    const lateral = (support.y - p.y) * c - (support.x - p.x) * s
    gait.shift += Math.max(-0.05, Math.min(0.05, lateral * 0.32)) * load
    gait.height -= 0.042 * load
  }
  gait.shift += 0.049 * rest * Math.sin(1.31 * p.idle) + 0.029 * p.corner
  gait.height -= 0.092 * brake + 0.038 * Math.max(0, p.drive) + 0.041 * Math.abs(p.corner) + 0.017 * rest
  gait.lead += radio * 0.34
  gait.height -= hill * (0.083 + 0.083 * walk) + 0.087 * Math.abs(across)
  // At a flat-out stride the shoulders stay over the leading thigh.
  // Blend out the extra starting push as the runner gets up to speed.
  const cut = ease((p.cutLoad - 0.036) / 0.92) * level
  gait.height -= cut * (0.096 - 0.072 * brake)
  const dash = p.strideLean * level
  // Move the pelvis over the push-off foot from a walk into a run.
  // Open the waist with it, leaving the chest slightly ahead of the hips.
  const forward = ease((p.speed - 1.55) / 2.4) * level * (1 - cut)
  // Leave the leading knee room to flex as the longer stride lands.
  gait.height -= 0.025 * stride ** 2 * level
  const cornerLean = cut * (0.117 - 0.048 * Math.max(0, p.drive))
  const push = p.drive * 0.21 - 0.14 * dash * Math.max(0, p.drive)
  const action = {
    raise: -0.142 * dash,
    fold: 0.19 * dash,
    spread: 0.178 * ease(Math.abs(p.corner) / 0.259) + 0.174 * ease(p.drive),
    lean: push + cornerLean + 0.09 * load + 0.052 * sprint + 0.22 * dash - 0.05 * forward + grade * (0.11 + 0.27 * walk),
    bank: p.corner * (0.41 + 0.13 * cut) + 0.115 * across,
    brake: Math.max(brake, -grade * 0.77 * walk),
    ...p.arms,
    // Open up the backswing without whipping the hands past the waist.
    swing: p.arms.swing + 0.195 * dash * p.arms.swing ** 3,
    radio,
    chest,
    head,
    hipRoll: hipRoll + 0.13 * across,
    hipPitch,
    pitch,
  }
  const limp = p.injury?.kind === 'leg' ? p.injury.side : 0
  if (limp) {
    // Sink briefly on the injured side, then settle over the sound
    // leg. At rest keep the sore knee bent with just the toe down.
    const dip = walk * ease(-limp * Math.sin(cycle - limp * 0.28))
    gait.height -= 0.105 * dip + 0.032 * rest
    gait.shift -= limp * (0.04 + 0.045 * rest)
    action.lean += 0.07 * walk + 0.12 * dip
    action.bank -= limp * (0.13 * dip + 0.08 * rest)
    action.swing *= 0.48
    action.spread += 0.11 * walk
  }
  // The knees must clear one another as the hips turn across two
  // planted boots, including the first step after a turning jump.
  const [left, right] = p.feet
  const inward = Math.max(0, Math.sin(left.yaw - p.yaw) - Math.sin(right.yaw - p.yaw))
  const room = (right.y - left.y) * c - (right.x - left.x) * s
  const folded = ease((0.145 - room) / 0.184)
  return {
    injury: p.injury,
    gait,
    duck: 0,
    reach: 0,
    action,
    // Carry the hips, jacket and helmet ahead of the footfall together.
    hipX: 0.15 * dash + 0.05 * forward,
    kneeOut: p.tread ? 0.29 * inward : 0.346 * inward + 0.355 * folded,
    foot(side: number) {
      const f = p.feet[side > 0 ? 1 : 0]
      // On a steep face the toe takes the weight. A flat sole here
      // would fold the instep into the shin. Move the toe pivot down
      // the original sole, then lift the heel around that fixed point.
      const edge = p.terrain ? ease((f.slope - 0.075) / 0.57) : 0
      const shift = 0.164 * edge
      const back = shift * Math.cos(f.slope)
      const dx = f.x - p.x - back * Math.cos(f.yaw),
        dy = f.y - p.y - back * Math.sin(f.yaw)
      const pitch = -f.slope - 0.181 + 0.35 * Math.min(0, f.pitch)
      return {
        x: c * dx + s * dy,
        y: c * dy - s * dx,
        yaw: f.yaw - p.yaw,
        pitch: f.pitch + edge * (pitch - f.pitch) - (side === limp ? 0.42 * rest * (1 - edge) : 0),
        slope: f.slope,
        camber: f.camber,
        lift: f.lift,
        clearance: f.z - p.z + f.lift - shift * Math.sin(f.slope),
      }
    },
  }
}
