import { wallSole } from './ropeSupport.ts'
import { tuckHeight } from './ledge.ts'
import { walkingHeight } from './valley.ts'
import type { Line } from './access.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import { landingReach, pilotPose, sprintAmount } from './footwork.ts'
import { ease } from './gait.ts'

type Pilot = Flight['pilot']
// Full stretch down to the harness. L.A.B. changes hands 2.8 times
// per second going up and three times per second lowering.
export const pullSpan = 0.82
const span = pullSpan
export const haulSpeed = 2.8 * span
export const lowerSpeed = 3 * span
export const ropeStep = 0.72
export const ropeLimit = (l: Line) => l.top - 1.84
const mix = (a: number, b: number, u: number) => a + (b - a) * u

// Like L.A.B., advance by one hand span per pull. Both grips overlap
// briefly. The hips lag the catch, then rise as the loaded elbow folds.
// All phases come from travel along the line so lowering reverses the pull.
export function ropeStroke(z: number, rest: number, time: number, restZ: number) {
  const stroke = z / span
  const index = Math.floor(stroke)
  const phase = stroke - index
  const side = index % 2 ? 1 : -1
  const settle = ease(rest)
  const wave = 2 * Math.PI * phase
  const pass = ease((phase - 0.055) / 0.89)
  const lift = Math.sin(Math.PI * pass)
  const high = 1.865 - span * phase
  const reach = high + span * (2 * pass - 1)
  // Finish the free reach when the rope stops. Decide which glove
  // takes the higher hold once, even as the next pull starts.
  const held = restZ / span - Math.floor(restZ / span)
  const restHeight = held < 0.492 ? Math.min(1.388, 1.639 - span * held) : 1.699
  const restGrip = ease(phase / 0.29) * ease((1 - phase) / 0.27)
  const free = mix(reach, restHeight, settle * restGrip)
  const higher = side * Math.max(-1, Math.min(1, (high - free) / 0.73))
  const breathe = settle * Math.sin(time * 3.43)
  const sway = settle * Math.sin(time * 2.35 - 0.57)
  const tuck = (0.5 - 0.5 * Math.cos(wave)) * (1 - settle)
  const hips = mix(0.897 - 0.092 * Math.sin(wave), 0.835 + 0.017 * breathe, settle)
  // Gather the knees before the pull. The boots clamp around the
  // rope for the power stroke and release as the legs straighten.
  const gather = phase < 0.36 ? phase + 1 : phase
  const lock = 0.504 + span * (ease((gather - 0.59) / 0.77) - (gather < 1 ? 0 : 1)) - span * phase
  const toe = mix(Math.max(hips - 1.019, lock), 0.006, settle)
  return {
    hips,
    hipX: -0.046 + 0.048 * tuck + 0.013 * sway,
    lean: -0.193 + 0.241 * tuck + 0.022 * breathe,
    roll: 0.165 * higher + 0.027 * sway,
    shrug: 0.022 + 0.015 * breathe,
    twist: -0.22 * higher - side * 0.088 * lift * (1 - settle) + 0.065 * sway,
    shift: side * 0.043 * lift * (1 - settle) + 0.032 * sway,
    hand(s: number) {
      return s === side
        ? { height: high, lift: 0 }
        : {
            height: free,
            lift: Math.max(lift * (1 - settle), 0.92 * ease((0.22 - Math.abs(free - high)) / 0.18)),
          }
    },
    foot(s: number) {
      return {
        x: 0.067 + 0.038 * s + 0.022 * tuck,
        y: s * 0.105,
        pitch: -0.4 + 0.094 * s,
        clearance: toe + 0.025 * s,
      }
    },
  }
}

// Step out beside the cantilever. The same path leads back to the line
// from the roof. Leave room for a running last stride on a fast ascent.
function progress(p: Pilot, l: Line) {
  const t = p.travel
  if (t.mode === 'mantle') return Math.min(1, t.time / t.span)
  return t.start.z >= l.top - 0.22 ? Math.max(0, 1 - (t.time - t.span) / ropeStep) : 0
}
export function ropeEdge(p: Pilot, l: Line) {
  const t = p.travel,
    up = t.mode === 'mantle',
    u = progress(p, l)
  const end = t.end
  const run = up ? ease(t.carry / 3) : 0
  const across = mix(ease((u - 0.21) / 0.79), u * u, run)
  const offset = (t.swing * (l.top + 0.19 - ropeLimit(l) - 1.58)) / (l.top + 0.03)
  p.x = mix(l.x - l.dx * 0.335 - l.dy * offset, end.x, across)
  p.y = mix(l.y - l.dy * 0.335 + l.dx * offset, end.y, across)
  p.z = mix(ropeLimit(l), end.z, ease(u / 0.83)) + 0.088 * Math.sin(Math.PI * u)
}

export function ropePose(p: Pilot, l: Line): BoardingPose {
  const t = p.travel,
    u = progress(p, l)
  const over = t.mode === 'mantle'
  const roof = t.end
  const z = u ? ropeLimit(l) : p.z
  const along = (p.x - l.x) * l.dx + (p.y - l.y) * l.dy
  const lateral = (p.y - l.y) * l.dx - (p.x - l.x) * l.dy
  const landing = (roof.x - l.x) * l.dx + (roof.y - l.y) * l.dy
  const drive = over ? ease(t.carry / 3) : 0
  const run = drive * ease((u - 0.58) / 0.42)
  const step = run ? pilotPose(p) : undefined
  const sprint = sprintAmount(t.carry)
  if (step) {
    step.action.swing = -t.front * (0.22 + 0.37 * sprint) * run
    step.action.follow = 0
    step.action.run = (0.24 + 0.55 * sprint) * run
    step.gait.run = step.gait.walk = run
    step.gait.pelvis = -t.front * 0.1 * run
    step.gait.shift = 0
  }
  const fold = ease((u - 0.12) / 0.41) * (1 - ease((u - 0.58) / 0.42))
  const moving = 1 - ease(u / 0.45)
  const on = ease(z / 0.34)
  const ride = t.ride
  const base = z - (ride?.rise ?? 0)
  const pull = ropeStroke(base, t.climbRest, t.time, t.restZ)
  const pitch = Math.sin(ride?.pitch ?? 0) * moving
  const bank = Math.sin(ride?.bank ?? 0) * moving
  const load = (ride?.load ?? 0) * moving
  const away = ride?.away ?? 0
  const depth = Math.hypot(1, t.lineSlope, t.swing / (l.top + 0.03))
  const angle = Math.hypot(bank, pitch)
  const braceSwing = ease((angle - 0.05) / 0.48)
  const returning = ease(-(ride?.outward ?? 0) / 1.98) * (1 - ease((away - 0.16) / 1.24)) * moving
  const extending = ease((ride?.outward ?? 0) / 1.98) * (1 - ease((away - 0.21) / 0.68)) * moving
  const contact = t.support
  const ready = Math.max(ease(contact?.weight ?? 0), returning, extending, ease(load))
  const brace =
    (1 - ease((away - 0.064) / 0.55)) *
    ready *
    ease((ropeLimit(l) - base) / 0.534) *
    ease((p.z - 0.024) / 0.31)
  const far = ease(((contact?.gap ?? 0) - 0.46) / 0.38)
  const hips = mix(0.96, mix(pull.hips, 0.895, 1 - moving), on) - 0.314 * fold - 0.078 * run - 0.065 * load
  return {
    gait: step?.gait,
    action: step?.action,
    hips,
    hipX: mix(pull.hipX * moving * on, 0.013 + 0.072 * far, brace) - 0.235 * pitch + 0.036 * load,
    roll: pull.roll * moving + 0.32 * bank,
    shrug: pull.shrug * moving,
    shift: pull.shift * moving + 0.133 * bank,
    twist: pull.twist * moving - 0.14 * t.front * fold,
    kneeOut: 0.45 * moving + fold + 0.26 * brace,
    elbowDown: moving,
    elbowOut: moving * ease((t.time - 0.135) / 0.11),
    duck: (pull.lean - (0.16 + 0.19 * far) * brace) * moving + 1.12 * fold + 0.32 * pitch + 0.088 * load,
    look: 0.29 * moving - 0.16 * fold,
    reach: 0,
    gripWeight(side) {
      // A pause at the bottom is still a grip. Release after landing.
      return 1 - ease((u - (side === t.front ? 0.46 : 0.53)) / 0.23)
    },
    hand(side) {
      const hand = pull.hand(side)
      const stroke = mix(hand.height, 1.59 + (hand.height - 1.58) * 0.364, braceSwing)
      const height = l.top + 0.19 - (l.top + 0.19 - base - stroke) / depth
      const offset = (t.swing * (l.top + 0.19 - height)) / (l.top + 0.03)
      const pass = ease((u - (side < 0 ? 0.04 : 0.19)) / 0.24)
      // Brush past the bracket and the glove can start behind the
      // shoulder. Reach forward around it while the body turns.
      const dx = -0.054 - 0.037 * hand.lift
      const dy = side * (0.061 + 0.109 * hand.lift)
      const dz = dx * t.lineSlope + (dy * t.swing) / (l.top + 0.03)
      const scale = Math.sqrt((dx * dx + dy * dy) / (dx * dx + dy * dy + dz * dz))
      const grip = mix(t.lineSlope * (l.top + 0.19 - height) + dx * scale, 0.52, pass) - along
      const turn = t.start.z < l.top - 0.22 ? ease((t.time - 0.068) / 0.132) : 1
      return [
        mix(Math.max(0.39, grip), grip, turn),
        mix(offset - lateral + dy * scale, side * 0.225, pass),
        mix(height + dz * scale, l.top + 0.047, pass) - p.z,
      ]
    },
    foot(side) {
      const front = side === t.front
      const boot = pull.foot(side)
      const swing = ease((u - (front ? 0.47 : 0.58)) / (front ? 0.4 : 0.42))
      const lift = ease((u - (front ? 0.125 : 0.195)) / (front ? 0.42 : 0.51))
      const stride = landingReach(front, t.carry) * drive
      const target = front ? mix(landing, along, drive) + stride : landing + stride
      const out = (extending * 0.46 + returning * 0.58) * (front ? 1 : 0.81)
      const toe = mix(boot.x - 0.335 - away + out - 0.24 * pitch, target, swing)
      const ridge = Math.max(0, l.top - roof.z)
      const y = side * mix(0.137, Math.abs(boot.y) + 0.085 * fold + 0.066 * swing - 0.045 * run, on)
      const settle = ease((u - 0.81) / 0.19)
      // Sample across the landing, even if the trailing boot still
      // hangs beyond the eave and the yard is directly underneath it.
      const support = settle
        ? walkingHeight(
            l.x + l.dx * landing - l.dy * (lateral + y),
            l.y + l.dy * landing + l.dx * (lateral + y),
            roof.z,
          )
        : 0
      const clear =
        mix(p.z + Math.max(-p.z, boot.clearance), roof.z + ridge + 0.16, lift) -
        p.z +
        (support - roof.z - ridge) * settle
      const plant = contact && wallSole(contact, side, p.z, Math.min(1.04, contact.gap - along), lateral)
      const weight = plant ? brace : 0
      const free = tuckHeight(on * (clear - 0.16 * swing + (front ? 0 : (0.06 + 0.14 * sprint) * run)), hips)
      return {
        x: mix(on * (toe - along), plant?.x ?? 0, weight),
        y: mix(
          y + 0.264 * bank + side * 0.098 * moving,
          side * Math.max(0.188, side * (plant?.y ?? 0)),
          weight,
        ),
        clearance: mix(free + 0.53 * out + 0.116 * pitch, plant?.clearance ?? 0, weight),
        pitch: mix(
          boot.pitch * (1 - swing) * on - (front ? 0 : (0.46 + 0.41 * sprint) * run),
          plant?.pitch ?? 0,
          weight,
        ),
        yaw: mix(side * 0.085 * swing, plant?.yaw ?? 0, weight),
        slope: (plant?.slope ?? 0) * weight,
      }
    },
  }
}
