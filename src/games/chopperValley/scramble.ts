import type { Point, Flight } from './flight.ts'
import type { pilotPose } from './footwork.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import { naturalGround, onBank } from './valley.ts'

type Pilot = Flight['pilot']
export type Scramble = {
  hands: [Point, Point]
  grip: [number, number]
  start: Point
  progress: number
  phase: number
  span: number
  effort: number
  pitch: number
  up: number
  clock: number
  free: number
  weight: number
  along: number
  across: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// A steep rock only takes a step. Save the hand-over-hand motion
// for a face that actually continues up the hillside.
const steppingStone = (p: Pilot) => !p.floor && p.z < 0.82 && onBank(p.x, p.y)

function turnTo(p: Pilot, x: number, y: number, dt: number, release = 1) {
  const a = Math.atan2(y, x) - p.yaw
  const angle = Math.atan2(Math.sin(a), Math.cos(a))
  const step = angle * (1 - Math.exp(-dt * 18))
  p.yaw += release * Math.max(-dt * 8.4, Math.min(dt * 8.4, step))
  return release * angle
}

// Above a walking slope, face into the rock. Stick direction still
// sets world travel, including backing down and stepping sideways.
export function faceSlope(p: Pilot, dt: number) {
  if (!p.terrain || p.tread?.(p.x, p.y) || steppingStone(p)) return
  let x = p.gradeX,
    y = p.gradeY
  const steep = Math.hypot(x, y)
  const backing =
    steep > 0.36 &&
    p.speed > 0.35 &&
    !p.turn &&
    x * p.vx + y * p.vy < -0.63 * steep * p.speed &&
    (p.travel.scramble || (p.speed < 4.5 && Math.abs(p.turnRate) > 0.25))
  const transverse = Math.abs(x * p.vy - y * p.vx) / Math.max(0.4, steep * p.speed)
  const shallow = steep < (p.travel.scramble ? 1.02 : 1.17) + 0.167 * ease((transverse - 0.65) / 0.32)
  if (shallow || backing) {
    if (p.speed < 0.02) return
    const ground = p.floor ?? naturalGround
    const a = p.x + (0.88 * p.vx) / p.speed,
      b = p.y + (0.88 * p.vy) / p.speed
    const drop = p.z - ground(a, b)
    if (drop < 0.84) {
      // The hands come free before the last uphill boot. Ease into
      // the turn as the slope runs out so that knee clears the face.
      if (backing) {
        const open = ease((0.84 - drop) / 0.3) * (1 - ease((p.travel.scramble?.weight ?? 0) / 0.61))
        return turnTo(p, p.vx, p.vy, dt, open * (1 - ease(steep / 1.75)))
      }
      return
    }
    if (shallow) {
      // Turn on the crest so the first boot over the lip can plant.
      x = (ground(a + 0.26, b) - ground(a - 0.26, b)) / 0.52
      y = (ground(a, b + 0.26) - ground(a, b - 0.26)) / 0.52
      if (Math.hypot(x, y) < 1.06) return
    }
  }
  p.turn = null
  turnTo(p, x, y, dt)
  const side = p.vy * Math.cos(p.yaw) - p.vx * Math.sin(p.yaw)
  return (0.55 * side) / Math.max(1.2, p.speed)
}

// The boot is loaded for the first half of its cycle. Set the opposite
// hand just ahead of it. The two fixed contacts form the loaded diagonal.
export function scramble(p: Pilot, dt: number) {
  const t = p.travel
  let state = t.scramble
  const grade = Math.hypot(p.gradeX, p.gradeY)
  if (!state && (grade < 0.36 || steppingStone(p))) return
  const u = grade ? p.gradeX / grade : 0,
    v = grade ? p.gradeY / grade : 0
  const floor = p.floor ?? naturalGround
  const face = (floor(p.x + 0.68 * u, p.y + 0.68 * v) - p.z) / 0.68
  const pitch = Math.max(grade, face)
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const along = u * c + v * s,
    across = v * c - u * s
  // As the feet reach the apron, give them the load and let the
  // shoulders come off the rock before turning to run downhill.
  const vertical = p.vx * p.gradeX + p.vy * p.gradeY
  const backing = ease(-vertical / 0.68)
  const below = backing ? (p.z - floor(p.x - 0.345 * u, p.y - 0.345 * v)) / 0.345 : pitch
  const support = mix(pitch, Math.min(pitch, below), backing)
  const weight =
    p.terrain && !p.tread?.(p.x, p.y) && t.mode === 'ground'
      ? ease((support - 0.88) / 0.76) * ease((along + 0.08) / 0.81)
      : 0
  if (!weight) {
    if (!state) return
    state.weight = Math.max(0, state.weight - dt * 5.2)
    if (!state.weight) t.scramble = null
    return
  }
  const speed = Math.hypot(p.vx, p.vy, vertical)
  const clearance = 0.057 * Math.hypot(1, pitch)
  // Find the rock below the palm, not just the tangent plane under
  // the leading boot. Shorten the reach where two facets meet.
  function hold(side: number, lead = 0): Point {
    const tangent = side * 0.326 * along - 0.095 * across
    const baseX = p.x - v * tangent + p.vx * lead,
      baseY = p.y + u * tangent + p.vy * lead
    const h = p.z + 1.06 + Math.max(-0.27, Math.min(0.27, vertical * lead))
    const up = (1.06 - clearance) / pitch
    const here = floor(baseX + u * up, baseY + v * up)
    let step = Math.max(-0.17, Math.min(0.16, (h - clearance - here) / pitch))
    let z = floor(baseX + u * (up + step), baseY + v * (up + step))
    // A narrow crest can put the predicted palm over the far side.
    // Stop at its rim and press down to finish the climb.
    if (step > 0 && z < here) {
      step = -Math.min(0.14, 0.43 * up)
      z = floor(baseX + u * (up + step), baseY + v * (up + step))
      if (z < here) {
        step = 0
        z = here
      }
    }
    return [baseX + u * (up + step), baseY + v * (up + step), z + clearance]
  }
  if (!state) {
    const left = hold(-1),
      right = hold(1)
    state = t.scramble = {
      hands: [left, right],
      grip: [0, 0],
      start: left,
      free: -1,
      progress: 1,
      weight: 0,
      along,
      across,
      phase: p.phase,
      span: 1,
      pitch,
      effort: 0,
      up: 0,
      clock: 0,
    }
  }
  state.weight += Math.max(-dt * 5.2, Math.min(dt * 5.2, weight - state.weight))
  const change = 1 - Math.exp(-dt / 0.084)
  state.along += (along - state.along) * change
  state.across += (across - state.across) * change
  state.pitch += (pitch - state.pitch) * change
  state.up += (vertical / Math.max(speed, 0.65) - state.up) * change
  state.effort += (ease(speed / 1.19) - state.effort) * change
  state.clock += dt
  for (let i = 0; i < 2; i++) {
    const amount = ease((0.92 + across * (i * 2 - 1)) / 0.72) * ease((face + 0.074) / 0.97)
    state.grip[i] += Math.max(-dt * 5, Math.min(dt * 5, amount - state.grip[i]))
  }
  const increment = (p.phase - state.phase + 2) % 2
  state.phase = p.phase
  const phase = (p.phase + 0.14) % 2
  if (state.progress === 1) {
    if (speed < 0.06) return
    const expected = phase < 1 ? 0 : 1
    const { hands } = state
    const gap = (i: number) => distance(hold(i ? 1 : -1, 0.07), hands[i])
    let hand = expected
    // Skip a step at very low speed, but don't leave a hand behind
    // if the direction changes halfway through the other arm's reach.
    if (expected === state.free || phase % 1 > 0.5 || gap(expected) < 0.09) {
      const left = gap(0),
        right = gap(1)
      if (Math.max(left, right) < 0.737) return
      hand = left > right ? 0 : 1
    }
    state.free = hand
    state.progress = 0
    state.span = hand === expected ? Math.max(0.46, 0.885 - (phase % 1)) : 0.684
    state.start = state.hands[state.free]
  }
  // Clear the fingers before reaching, then stay planted until the
  // other hand has accepted the load. Finish a reach on a stop.
  const side = state.free ? 1 : -1
  const flow = Math.max(3.14 * dt, Math.min(dt * 6.1, increment / state.span))
  state.progress = Math.min(1, state.progress + flow)
  const reach = ease(state.progress)
  const lift = 0.112 * Math.sin(Math.PI * reach)
  const next = hold(side, 0.158 + 0.22 * (1 - state.progress))
  const start = state.start
  const x = mix(start[0], next[0], reach) - u * lift - v * side * 0.34 * lift
  const y = mix(start[1], next[1], reach) - v * lift + u * side * 0.34 * lift
  const z = Math.max(floor(x, y) + clearance, mix(start[2], next[2], reach) + lift * 0.54)
  state.hands[state.free] = [x, y, z]
}

export function scramblingPose(p: Pilot, pose: ReturnType<typeof pilotPose>, state: Scramble): BoardingPose {
  const { weight: w, along, across, effort, up } = state
  const { gait, action } = pose
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const phase = p.phase * Math.PI
  const side = -Math.cos(phase - 1.23) * effort
  const push = -Math.cos(phase * 2 - 0.66) * effort
  const reach = Math.cos(phase + 0.33) * effort
  const settle = (1 - effort) * Math.sin(2.55 * state.clock)
  const climb = 1 - ease((state.pitch - 1.3) / 1.16)
  gait.shift = mix(gait.shift, -0.065 * across + 0.056 * side + 0.013 * settle, w)
  gait.height = mix(gait.height, 0.747 + 0.055 * push + 0.047 * (1 - effort) + 0.009 * settle, w)
  gait.pelvis = mix(gait.pelvis, 0.207 * reach * up, w)
  gait.lead *= 1 - w
  const lean = 0.58 + 0.302 * climb - 0.065 * push + 0.052 * effort + 0.043 * settle
  action.lean = mix(action.lean, along * lean - 0.145 * gait.run - 0.051 * gait.walk - 0.022, w)
  action.bank = mix(action.bank, 0.085 * across - 0.052 * side, w)
  action.hipRoll = mix(action.hipRoll, -0.122 * side, w)
  action.swing *= 1 - w
  action.radio *= 1 - w
  action.brake *= 1 - w
  action.chest *= 1 - w
  return {
    ...pose,
    hipX: mix(pose.hipX, -0.079 + 0.025 * push, w),
    twist: -w * (0.225 * reach * up + 0.11 * side),
    roll: w * (0.112 * reach * up - 0.14 * side),
    kneeOut: mix(pose.kneeOut, 1.91 - 0.4 * climb, w),
    look: w * (0.2 * up - 0.03 + 0.03 * push + 0.052 * settle),
    elbowDown: 0.42 * w,
    elbowOut: 0.31 * w,
    hand(side) {
      const [x, y, z] = state.hands[side > 0 ? 1 : 0]
      return [(x - p.x) * c + (y - p.y) * s, (y - p.y) * c - (x - p.x) * s, z - p.z]
    },
    gripWeight(side) {
      return ease(Math.min(w, state.grip[side > 0 ? 1 : 0]))
    },
  }
}
