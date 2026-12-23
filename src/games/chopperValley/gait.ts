import { limbOnBend, limbReach } from '../jumping/limbPose.ts'
import type { Point } from './flight.ts'

// Route-local metres. Step 0 starts with weight on the left foot. Each
// subsequent integer is a heel strike, including the steps around the end.
const pi = Math.PI
const limit = (v: number) => Math.min(1, Math.max(0, v))
export function ease(v: number) {
  const t = limit(v)
  return t * t * (3 - 2 * t)
}

// A quick outbound leg and an ordinary walk back. Blend step frequency
// over two beats at either end so the turn still happens at walking pace.
function runClock(time: number, route: number, beat: number, walkSteps: number) {
  const steps = 2 * Math.max(2, Math.round(route / 2))
  const fast = beat * 0.62
  const ramp = 4 / (1 / beat + 1 / fast)
  const duration = 2 * ramp + (steps - 3) * fast
  const outbound = duration + 5 * beat
  const t = time % (outbound + (walkSteps + 6) * beat)
  if (t >= outbound) return { p: (t - outbound) / beat, steps: walkSteps, back: true }
  const accelerate = (s: number) => s / beat + (s * s * (1 / fast - 1 / beat)) / (2 * ramp)
  const p =
    t < ramp
      ? accelerate(t)
      : t < duration - ramp
        ? 2 + (t - ramp) / fast
        : t < duration
          ? steps + 1 - accelerate(duration - t)
          : steps + 1 + (t - duration) / beat
  return { p, steps, back: false }
}

export function patrol(time: number, route: number, index: number, hurry = false) {
  const walkSteps = 2 * Math.max(1, Math.round(route / 1.24))
  const beat = 0.54 + ((index % 5) - 2) * 0.014
  const half = walkSteps + 6
  const { p, steps, back } = hurry
    ? runClock(time, route, beat, walkSteps)
    : { p: (time / beat) % half, steps: walkSteps, back: (time / beat) % (2 * half) >= half }
  const running = hurry && !back
  const stride = route / steps
  // Integrate a linear acceleration over the first and last steps. In
  // between, the pelvis passes over the supporting ankle at midstance.
  const rest = Math.max(0, p - steps)
  const walk = ease(p) * (1 - ease(rest))
  const run = running ? walk : 0
  const progress = p < 1 ? (p * p) / 2 : p < steps ? p - 0.5 : steps - (1 - limit(rest)) ** 2 / 2
  // In a run the body passes the support foot earlier, before takeoff.
  // Settle over the last footprint without overshooting it. Match the
  // incoming speed at the start of braking and arrive at zero velocity.
  const travel =
    running && p >= steps ? steps - 0.285 * (1 - limit(rest)) ** (1 / 0.285) : progress + 0.215 * run
  const along = (travel * stride - route / 2) * (back ? -1 : 1)
  const pivot = ease(rest - 1) * (1 - ease(rest - 4))
  const turn = -pi * ease((rest - 0.92) / 3.92)
  const lead = -pi * ease((rest - 0.36) / 3.92) - turn
  const facing = turn - (back ? pi : 0)
  return {
    along,
    facing,
    turn,
    lead,
    p,
    steps,
    stride,
    travel,
    walk,
    pivot,
    ...bodyMotion(p, walk, run, pivot),
    running,
    run,
  }
}

// Share the pelvis and shoulder rhythm with the free-moving pilot.
export function bodyMotion(p: number, walk: number, run: number, pivot = 0) {
  const cycle = p * pi
  const weight = Math.sin(cycle - 0.28)
  const motion = walk - run + pivot * 0.65
  // Drop into loading response just after contact, then rise as the
  // trailing leg passes under the body. Carry the pelvis over the stance leg.
  const height = 0.979 - motion * 0.014 - run * 0.043 + stepRise(cycle, motion, run, 0)
  const shift = -weight * (walk * 0.038 - run * 0.016 + pivot * 0.07)
  const pelvis = 0.109 * walk * Math.cos(cycle - 0.1)
  return { cycle, height, shift, pelvis }
}

// Two weight transfers per stride. The trunk and helmet can follow the
// same rise at slightly different times without a separate animation clock.
export function stepRise(cycle: number, walking: number, running: number, delay: number) {
  const beat = 2 * cycle - delay
  return -0.018 * walking * Math.cos(beat - 0.98) - 0.043 * running * Math.cos(beat - 1.88)
}

type Patrol = ReturnType<typeof patrol>

// Each footprint has a fixed position and heading until toe-off. Open the
// inside foot first, bring the outside foot around, then repeat to face back.
function footprint(g: Patrol, step: number, side: number) {
  const end = step - g.steps
  const yaw = end < 2 ? 0 : end === 2 ? -1.34 : end === 3 ? -1.63 : end === 4 ? -2.98 : -pi
  const width = side * (step > 0 && end < 0 ? 0.078 : 0.132)
  return {
    x: (Math.max(0, Math.min(g.steps, step)) - g.travel) * g.stride - Math.sin(yaw) * width,
    y: Math.cos(yaw) * width,
    yaw,
  }
}

function footstep(g: Patrol, side: number) {
  const age = (g.p + (side > 0 ? 1 : 0)) % 2
  const step = Math.round(g.p - age)
  const from = footprint(g, step, side)
  const to = footprint(g, step + 2, side)
  const stride = step >= 0 && step < g.steps
  const drive = g.running && stride
  // Leave the ground before the other foot lands. Let the heel fold up
  // behind the knee before swinging the leg through to the next footprint.
  const swing = drive ? limit((age - 0.72) / 1.28) : limit((age - 1.18) / 0.82)
  const travel = drive ? ease((age - 0.94) / 1.06) : ease(swing)
  const x = from.x + (to.x - from.x) * travel
  const y = from.y + (to.y - from.y) * travel
  const c = Math.cos(g.turn),
    s = Math.sin(g.turn)
  const landing = step > 0 && step <= g.steps
  const moving = from.x !== to.x || from.y !== to.y
  // Rock from heel to sole, peel up onto the toe, then let the toe
  // trail the knee before the boot reaches out for the next heel strike.
  const strike = g.running ? 0.11 : 0.22
  const heel = landing ? strike * (1 - ease(age / 0.2)) : 0
  const push = drive
    ? -1.03 * ease((age - 0.415) / 0.56) * (1 - ease((age - 1.11) / 0.65))
    : stride
      ? -0.62 * ease((age - 0.8) / 0.49) * (1 - ease((age - 1.31) / 0.46))
      : 0
  const reach = step + 2 <= g.steps ? strike * ease((age - 1.74) / 0.26) : 0
  const pitch = heel + push + reach
  const lift = drive
    ? (step + 1 === g.steps ? 0.145 : 0.218) * Math.sin(pi * swing) ** 2 * (1.5 - swing)
    : moving
      ? (stride ? 0.039 : 0.058) * Math.sin(pi * swing) ** 2
      : 0
  return {
    x: c * x + s * y,
    y: c * y - s * x,
    yaw: from.yaw + (to.yaw - from.yaw) * travel - g.turn + 0.085 * side,
    pitch,
    clearance:
      lift +
      (g.running && step + 2 <= g.steps
        ? 0.046 * ease((age - 1.55) / 0.28) * (1 - ease((age - 1.87) / 0.13))
        : 0),
  }
}

export const ankleHeight = 0.104

export function soleFrame(
  foot: { x: number; y: number; yaw: number; pitch: number; slope?: number; camber?: number },
  clearance: number,
) {
  const fx = Math.cos(foot.yaw),
    fy = Math.sin(foot.yaw)
  // Rotate about the actual heel or toe on the slope. A level
  // pivot on a hill makes the boot slide as the heel peels up.
  const slope = foot.slope ?? 0
  const angle = Math.max(-1.36, Math.min(1.2, slope + foot.pitch))
  const pitch = Math.sin(angle),
    level = Math.cos(angle)
  const pivot = foot.pitch > 0 ? -0.097 : 0.219
  const base = pivot * (Math.cos(slope) - level)
  const height = clearance + pivot * (Math.sin(slope) - pitch)
  const roll = Math.max(-0.46, Math.min(0.46, foot.camber ?? 0))
  const across = Math.sin(roll),
    up = Math.cos(roll)
  const ankle: Point = [
    foot.x + fx * (base - ankleHeight * pitch * up) + fy * ankleHeight * across,
    foot.y + fy * (base - ankleHeight * pitch * up) - fx * ankleHeight * across,
    height + ankleHeight * level * up,
  ]
  return { fx, fy, pitch, level, base, height, ankle, across, up }
}

// Both boot meshes share these sole extremes. Rotate the whole foot about
// the contact point, then solve up from the ankle to keep that point fixed.
export function plant(
  gait: Patrol | undefined,
  side: number,
  sway: number,
  hipTurn: number,
  step?: ReturnType<typeof footstep> & { slope?: number; camber?: number; lift?: number },
  hipRoll?: number,
  hipX = 0,
  legScale = 1,
) {
  const foot =
    step ??
    (gait
      ? footstep(gait, side)
      : { x: side * 0.083, y: side * 0.148, yaw: 0.16 * side, pitch: 0, clearance: 0 })
  const sole = soleFrame(foot, foot.clearance)
  const { ankle } = sole
  const hip: Point = [
    hipX - side * 0.099 * Math.sin(hipTurn),
    sway + side * 0.099 * Math.cos(hipTurn),
    side * (hipRoll === undefined ? -sway * 0.14 : 0.099 * hipRoll),
  ]
  const span = (hip[0] - ankle[0]) ** 2 + (hip[1] - ankle[1]) ** 2
  const reach = ankle[2] - hip[2] + Math.sqrt(Math.max(0, (0.886 * legScale) ** 2 - span))
  // Keep a gap for the folded shin as a high heel passes under the
  // seat. Once the knee opens sideways the pelvis is free to settle.
  const fold = ankle[2] - hip[2] + 0.212 - 1.96 * span
  return { side, foot, ...sole, hip, reach, fold, lift: step?.lift ?? 0, slope: step?.slope ?? 0 }
}

export function bentKnee(hip: Point, ankle: Point, side: number, fy: number, out = 0, legScale = 1): Point {
  // Use decimetres for L.A.B.'s solver so its fixed 0.02 reach margin
  // leaves 2 mm of slack in a nearly straight supporting leg.
  // A folded heel can come level with the hip on a downhill
  // landing. Rotate the knee hint with the thigh before the fixed
  // forward bend would line up with the ankle and flip the knee.
  const fold = ease((ankle[2] - hip[2] + 0.45) / 0.36)
  const leg = limbOnBend(
    limbReach(
      [0, 0],
      [(ankle[0] - hip[0]) * 10, (ankle[2] - hip[2]) * 10],
      4.5 * legScale,
      4.4 * legScale,
      (ankle[1] - hip[1]) * 10,
    ),
    [1, fold * 2.6 * (ankle[0] - hip[0]), (0.075 + out) * side + 0.65 * fy],
  )
  return [hip[0] + leg.joint[0] / 10, hip[1] + leg.jointDepth! / 10, hip[2] + leg.joint[1] / 10]
}

// The hang solves down from the hands. Use the same axes that carry
// the suit and shoulder sockets when drawing the finished pose.
export function spineFrame(twist: number, bend: number, tilt: number) {
  const cos = Math.cos(twist),
    sin = Math.sin(twist)
  const lean = Math.sin(bend),
    upright = Math.cos(bend)
  const roll = Math.sin(tilt),
    flatRoll = Math.cos(tilt)
  const spine = [lean * flatRoll, -roll, upright * flatRoll]
  const lateralAxis = [-upright * sin + lean * roll * cos, flatRoll * cos, lean * sin + upright * roll * cos]
  const forward = [upright * cos + lean * roll * sin, flatRoll * sin, -lean * cos + upright * roll * sin]
  return { spine, lateralAxis, forward }
}
