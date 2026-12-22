import { overCargo } from './tether.ts'
import { ropeArc, swingArc } from './ropeArc.ts'
import { suitContact } from './ropeGuard.ts'
import { basis } from './flight.ts'
import { crossingTime, type FootInput } from './pilot.ts'
import { cord, feed, regrip, integrate, intercept, jacket, sweep, type Cord } from './cord.ts'
import { nearbyTrees } from './valley.ts'
import { walkingFloor } from './pilotClearance.ts'
import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import type { LiveMesh } from './geometry.ts'
import { ease } from './gait.ts'
import { haulSpeed, ropeStroke } from './ropeClimb.ts'
import { capturePose, transferPose } from './poseTransfer.ts'
import { outdoorPose } from './traversalPose.ts'
import { stand } from './footwork.ts'
import { footing, surface, traversal } from './traversal.ts'

type Pilot = Flight['pilot']
export type Rappel = {
  tether?: Cord
  tail?: Cord
  velocity?: Point
  catch?: { x: number; y: number; yaw: number; angle: number }
  guides?: ReturnType<typeof leads>
  x: number
  y: number
  yaw: number
  floor: number
  top: number
  side: number
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const reach = 1.86
// When unloaded the tail hangs in front of the boots. Draw it
// into the harness when the pilot takes the weight.
const slack = 0.165
const payOut = (altitude: number) => slack * (1 - ease((altitude - 0.09) / 0.75))
export const takeWeight = (time: number) => ease((time - 1.48) / 0.99)
export const skidOffset = reach - 1.552

export const lineLength = 25
export const lineEnd = (r: Rappel) => Math.max(r.floor, r.top - lineLength)

// The line may end in midair. Only check the landing patch when it
// actually reaches the surface.
export function rig(f: Flight): Rappel | undefined {
  if (f.grounded || f.bouncing || f.crash || f.wet) return
  const side = f.pilot.side,
    c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  const x = f.x - 0.63 * c - side * reach * s,
    y = f.y - 0.63 * s + side * reach * c
  const floor = walkingFloor(f, x, y, f.z)
  const line = { x, y, side, yaw: f.yaw - (side * Math.PI) / 2, top: f.z, floor }
  if (floor >= f.z) return
  if (f.z - floor > lineLength) return line
  const load = f.cargo ?? f.stagedCargo
  if (load && overCargo(load, x, y, 0.46)) return
  const patch = surface(f, x, y, undefined, f.z)
  if (patch === undefined || patch < 0 || patch >= f.z) return
  line.floor = patch
  for (const tree of (f.region?.nearbyTrees ?? nearbyTrees)(x, y)) {
    if (tree.z + tree.h > patch && Math.hypot(tree.x - x, tree.y - y) < 1.6) return
  }
  const obstacle = f.region?.obstruction
  for (const d of [-0.44, 0, 0.44])
    for (const b of [-0.44, 0, 0.44]) {
      const a = x + c * d - s * b,
        h = y + s * d + c * b
      const z = footing(f, a, h, patch)
      if (z === undefined || Math.abs(z - patch) > 0.13 || (obstacle && obstacle(a, h, 0.2) > patch + 0.28))
        return
    }
  return line
}

// Cut away with the aircraft's momentum. A short drop uses the normal
// landing animation. With room overhead the reserve opens automatically.
export function releaseLine(f: Flight, leap = false) {
  const p = f.pilot
  const r = p.rappel
  if (!r) return
  // A line still reaching the ground can be picked up for the return.
  if (p.travel.mode !== 'rappel') {
    if (!f.autoHover) p.rappel = null
    return
  }
  const a = p.travel.ride
  const vz = p.travel.vz + f.vz + (a?.lift ?? 0)
  const source = capturePose(hanging(p), 0.21)
  r.catch = undefined
  if (!f.autoHover) p.rappel = null
  p.mode = 'walking'
  p.focus = 1
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const outward = (a?.outward ?? 0) + (leap ? 2.5 : 0)
  const side = a?.across ?? 0
  p.vx = f.vx - c * outward - s * side
  p.vy = f.vy - s * outward + c * side
  const t = (p.travel = traversal())
  t.mode = 'air'
  t.transfer = source
  t.lock = 0.19
  t.released = r
  t.held = leap
  t.vz = leap ? Math.max(3.1, Math.min(7.2, 4.8 + vz * 0.83)) : vz
  t.launchSpeed = t.strideSpeed = p.speed = Math.hypot(p.vx, p.vy)
  t.launchZ = p.z
  t.start = { x: p.x, y: p.y, z: p.z }
  t.airGap = Math.max(0, p.z - r.floor)
  t.parachute = t.airGap > 5 && !leap
  t.freeFall = !leap
}

// Preserve the length already paid out while the unpiloted aircraft
// continues through the world. Never carry a grounded walker with it.
export function followLine(f: Flight) {
  const p = f.pilot,
    r = p.rappel
  if (!r) return
  if (p.travel.mode !== 'rappel' || f.crash || f.grounded || f.wet || f.bouncing) {
    releaseLine(f)
    return
  }
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  const ride = p.travel.ride
  const drift = (x: number, y: number) => {
    const u = Math.cos(r.yaw),
      v = Math.sin(r.yaw)
    p.x = x - u * (ride?.away ?? 0) - v * (ride?.lateral ?? 0)
    p.y = y - v * (ride?.away ?? 0) + u * (ride?.lateral ?? 0)
    if (r.catch) {
      const gain = ease(p.travel.time / 0.367)
      p.x += (r.catch.x - r.x) * (1 - gain)
      p.y += (r.catch.y - r.y) * (1 - gain)
      const spin = r.yaw - r.catch.yaw
      p.yaw = r.catch.yaw + Math.atan2(Math.sin(spin), Math.cos(spin)) * gain
      if (gain === 1) r.catch = undefined
    }
  }
  if (f.hoverAnchor) {
    // Keep the checked landing patch and pickup point fixed. Transfer
    // lateral motion to the harness only once the boots leave the ground.
    const suspended = ease((p.z - r.floor) / Math.min(1.4, r.top - r.floor))
    drift(
      mix(r.x, f.x - 0.63 * c - r.side * reach * s, suspended),
      mix(r.y, f.y - 0.63 * s + r.side * reach * c, suspended),
    )
    return
  }
  r.x = f.x - 0.63 * c - r.side * reach * s
  r.y = f.y - 0.63 * s + r.side * reach * c
  p.yaw = r.yaw = f.yaw - (r.side * Math.PI) / 2
  drift(r.x, r.y)
  p.z += f.z - r.top
  r.top = f.z
  r.floor = walkingFloor(f, p.x, p.y, r.top)
  if (p.z <= r.floor) releaseLine(f)
}

export function atLine(p: Pilot) {
  const r = p.rappel
  return r &&
    p.mode === 'walking' &&
    p.travel.mode === 'ground' &&
    lineEnd(r) === r.floor &&
    Math.abs(p.z - r.floor) < 0.24 &&
    Math.hypot(p.x - r.x, p.y - r.y) < 1.15
    ? r
    : undefined
}

export function attach(p: Pilot, r: Rappel) {
  const t = p.travel
  // Reaching back for the rope can reverse a release partway through.
  // Start from the actual hands, including any remaining grip.
  t.fromAir = p.z === r.top
  t.transfer = t.fromAir ? null : capturePose(outdoorPose(p), 0.246)
  p.x = r.x
  p.y = r.y
  p.yaw = r.yaw
  stand(p, true)
  t.ride = ropeArc()
  t.hauling = 0
  t.climbRest = 0
  t.restZ = p.z - r.floor
  t.swing = t.swingSpeed = 0
  t.mode = 'rappel'
  t.vz = t.time = t.buffer = t.rise = t.crouch = 0
  t.landing = t.impact = 0
  t.releaseLine = false
}

// Catch the strand at its current position after a drop or a landing.
// The free tip swings in the downwash and may be far from the anchor.
export function catchHoist(p: Pilot, m: FootInput) {
  const r = p.rappel,
    t = p.travel
  if (
    !r ||
    m.drop ||
    t.mode !== 'air' ||
    t.parachute ||
    t.lock ||
    t.released === r ||
    p.z < lineEnd(r) - 0.12 ||
    p.z >= r.top - 0.8
  )
    return false
  const reach = 0.89
  const contact = r.tail
    ? intercept(r.tail, p.x, p.y, p.z + 1.57, reach)
    : Math.hypot(r.x - p.x, r.y - p.y) <= reach
      ? r
      : null
  if (!contact) return false
  const x = p.x,
    y = p.y,
    yaw = p.yaw
  const u = Math.cos(r.yaw),
    v = Math.sin(r.yaw)
  const drift = p.vy * u - p.vx * v,
    kick = -p.vx * u - p.vy * v
  const rising = Math.max(0, Math.min(5.52, t.vz))
  const delta = Math.atan2(contact.y - y, contact.x - x) - yaw
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
  const set = ease((p.z - r.floor - 0.12) / 0.231)
  r.catch = { x, y, yaw, angle: angle * mix(1, ease((Math.abs(angle) - 0.81) / 1.16), set) }
  attach(p, r)
  t.fromAir = true
  t.vz = rising
  t.held = !!m.jump
  const ride = t.ride!
  ride.sideways = drift
  ride.speed = kick
  p.x = x
  p.y = y
  p.yaw = yaw
  return true
}

export function rappel(f: Flight, m: FootInput, dt: number, use = false) {
  const climb = m.climb ?? 0
  const p = f.pilot,
    t = p.travel,
    r = p.rappel!
  const a = (t.ride ??= ropeArc())
  t.time += dt
  // Clip in, take the first high hold, then pull. At neutral finish
  // bringing the lower hand up. Keep the brake grip for a descent.
  const pulling = climb > 0.02 || (climb >= -0.02 && t.hauling > 0)
  t.hauling = Math.max(0, Math.min(1, t.hauling + (pulling ? 4 : -5) * dt))
  if (!t.climbRest) t.restZ = p.z - r.floor - a.rise
  t.climbRest = Math.max(
    0,
    Math.min(1, t.climbRest + (Math.abs(climb) < 0.02 && Math.abs(t.vz) < 0.05 ? 3.6 : -5.8) * dt),
  )
  const waiting = (!t.fromAir && t.time < 0.28) || (pulling && !t.vz && t.hauling < 0.75)
  p.z -= a.rise
  // Let go to brake, push through neutral to reverse. Start slowing
  // before the skid and the ground, even at full stick deflection.
  const end = lineEnd(r)
  const remaining = climb < 0 ? p.z - end : r.top - p.z
  const target =
    waiting || (remaining <= 0 && climb < 0)
      ? 0
      : climb * Math.min(climb < 0 ? 4.8 : haulSpeed, Math.sqrt(0.45 + 15 * Math.max(0, remaining)))
  const limit = (t.vz * (target - t.vz) < 0 ? 23 : 10) * dt
  // A change in line speed loads the harness first. The boots lag
  // behind and swing through on braking. Leave the line length and
  // the camera's altitude independent of that follow-through.
  const impulse = Math.max(-limit, Math.min(limit, target - t.vz))
  t.vz += impulse
  t.swingSpeed -= impulse * 1.55 + (68 * t.swing + 7.5 * t.swingSpeed) * dt
  t.swing += t.swingSpeed * dt
  p.z = Math.max(end, Math.min(r.top, p.z + t.vz * dt))
  if (p.z === end && end > r.floor && t.vz < 0) t.vz = 0
  const paid = r.top - p.z
  const nearCabin = 1 - ease((paid - 0.13) / 0.91)
  const dock = climb > 0 ? nearCabin : 0
  const room = ease((paid - 0.34) / 0.75)
  swingArc(a, paid + 0.63, (m.across ?? 0) * room, room * (use ? 1 : (m.push ?? 0)), false, 0, dt, dock)
  p.z += a.rise
  if (p.z <= r.floor + 0.036 && (climb < 0 || t.vz < 0)) {
    p.z = r.floor
    // Land under the guide hand. Let the knees take the impact
    // while the hand pays out the last of the rope.
    t.transfer = capturePose(hanging(p), 0.236)
    t.transfer.support = 'line'
    stand(p, true)
    t.mode = 'ground'
    r.catch = undefined
    t.ride = null
    t.releaseLine = true
    t.landing = 1
    t.impact = 0.09
    t.time = t.vz = 0
  } else if (paid === 0 && (climb > 0 || t.vz > 0)) {
    p.z = r.top
    t.ride = null
    p.mode = 'entering'
    p.clock = 0
    t.vz = 0
  }
}

// The safety line runs from the fairlead through the upper glove to
// the harness and back through the braking hand. Use those same points
// as IK goals, including the small release of the brake on descent.
function hold(brake: number, side: number, door: number): Point {
  return side !== door
    ? [0.292, -0.118 * door, 1.63]
    : [0.261 + 0.057 * brake, 0.109 * door, 0.978 + 0.095 * brake]
}
function catchReach(p: Pilot) {
  if (!p.rappel?.catch) return 0
  const turn = ease((Math.abs(p.rappel.catch.angle) - 0.46) / 1.2)
  return (
    0.156 * (1 - ease((p.travel.time - 0.146) / 0.219)) +
    0.141 * turn * (1 - ease((p.travel.time - 0.126) / 0.091))
  )
}
function load(p: Pilot) {
  const t = p.travel
  return t.mode === 'rappel'
    ? (t.fromAir ? 1 : ease(t.time / 0.38)) * ease((p.z - p.rappel!.floor) / 0.52)
    : 0
}
export function hanging(p: Pilot): BoardingPose {
  const t = p.travel
  const r = p.rappel!
  const a = t.ride
  const drop = r.top - p.z + (a?.rise ?? 0)
  const clearance = p.z - r.floor - (a?.rise ?? 0)
  const pitch = Math.sin(a?.pitch ?? 0),
    bank = Math.sin(a?.bank ?? 0)
  const freeLine = payOut(clearance) + catchReach(p)
  const weight = load(p)
  const brake = ease(-t.vz / 4.8)
  const climb = ease(t.hauling) * ease(drop / 0.544)
  const pull = ropeStroke(clearance, t.climbRest, t.time, t.restZ)
  const loaded = ease(clearance / 0.27) * climb
  const suspended = weight * (1 - loaded)
  const settle = Math.min(0.19, t.swing) * suspended
  const breath = Math.sin(t.time * 3.34) * suspended
  const sway = Math.sin(t.time * 2.17) * suspended
  const guide = -p.side
  const free = climb * (1 - climb) * 4
  const set = ease((clearance - 0.083) / 0.43)
  const hang = 0.967 - 0.132 * weight + 0.021 * breath + 0.094 * settle - 0.047 * (a?.load ?? 0)
  const tilt = weight * (0.245 + 0.176 * brake) + 0.066 * breath + 0.198 * settle
  const pose: BoardingPose = {
    hips: mix(hang, pull.hips, loaded),
    hipX: mix(-0.041 * weight + 0.041 * settle, pull.hipX, loaded) - 0.183 * pitch,
    duck: mix(-tilt, pull.lean, loaded) + 0.28 * pitch,
    reach: 0,
    twist: mix(guide * (0.15 * weight + 0.049 * sway), pull.twist, loaded),
    shift: pull.shift * loaded + 0.033 * sway + 0.128 * bank,
    roll: pull.roll * loaded + guide * 0.062 * suspended + 0.045 * sway + 0.29 * bank,
    shrug: pull.shrug * loaded + 0.031 * suspended - 0.021 * settle,
    look: mix(weight * (-0.36 * brake - 0.12) + 0.051 * sway, 0.31, climb),
    elbowDown: climb,
    elbowOut: 0.98,
    kneeOut: mix(0.22 * weight, 0.41, loaded),
    gripWeight: () => 1,
    hand(side) {
      const [x, y, z] = hold(brake, side, p.side)
      const h = pull.hand(side)
      // Sweep the brake hand clear of the chest when it trades
      // the trailing line for a high grip and on the way back down.
      const bow = side === guide ? 0 : free
      return [
        mix(x, 0.282 - 0.025 * h.lift, climb) + 0.095 * bow + freeLine,
        mix(y, side * (0.067 + 0.113 * h.lift), climb) + 0.072 * side * bow,
        mix(z, h.height, climb),
      ]
    },
    foot(side) {
      const b = pull.foot(side)
      const out = side * guide
      const kick = 0.267 + out * 0.104 + brake * 0.134 + 0.394 * settle + 0.057 * sway
      const tuck = 0.11 + out * 0.075 + brake * 0.058 + 0.134 * settle + 0.028 * breath
      return {
        x:
          mix(side > 0 ? 0.084 : -0.041, mix(kick, b.x, climb), set) -
          0.35 * pitch -
          (0.16 * (a?.outward ?? 0)) / 6,
        y:
          mix(
            0.15 * side,
            mix(side * (0.178 + weight * 0.056) + 0.032 * sway, b.y + side * 0.093, loaded),
            set,
          ) +
          0.36 * bank,
        pitch: set * mix(-0.399 - out * 0.138 - 0.168 * settle, b.pitch, climb),
        yaw: side * 0.12,
        clearance: Math.max(
          -clearance,
          weight * mix(tuck, b.clearance, climb) - (side > 0 ? 0.091 : 0.008) * (1 - set),
        ),
      }
    },
  }
  if (t.transfer && t.time < t.transfer.duration) return transferPose(t.transfer, pose, t.time)
  return pose
}

// Transfer from the tread to the line while still facing the aircraft.
// Reverse this exact motion to come back through the same door.
export function ontoLine(
  p: Pilot,
  seat: BoardingPose,
  time: number,
  x: number,
  y: number,
  yaw: number,
): BoardingPose {
  const u = takeWeight(time)
  const hang = hanging(p)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const take = (side: number) =>
    ease((time - (side !== p.side ? 1.28 : 1.55)) / (side !== p.side ? 0.59 : 0.61))
  // The outer hand has already left the doorway. The free end of
  // the brake line follows it, never the unused cabin handle.
  const grip = (side: number) => (side === p.side ? take(side) : 1)
  return {
    hips: mix(seat.hips!, hang.hips!, u),
    shift: u * hang.shift!,
    roll: u * hang.roll!,
    hipX: u * hang.hipX!,
    shrug: u * hang.shrug!,
    duck: mix(seat.duck, hang.duck, u),
    reach: 0,
    look: u * hang.look!,
    twist: u * hang.twist!,
    kneeOut: mix(seat.kneeOut ?? 0, hang.kneeOut!, u),
    gripWeight: grip,
    hand(side) {
      const a = seat.hand!(side)
      const b = hold(0, side, p.side)
      const dx = -0.63 + p.side * b[1] - x,
        dy = p.side * (reach - b[0]) - y
      const grab = side === p.side ? 1 : take(side)
      return [mix(a[0], c * dx + s * dy, grab), mix(a[1], c * dy - s * dx, grab), mix(a[2], b[2], grab)]
    },
    foot(side) {
      const a = seat.foot!(side),
        b = hang.foot!(side)
      // The trailing sole bears weight at the cabin tread until the line
      // is taut. The other leg clears it first and folds under the pilot.
      const trail = side === p.side
      const free = ease((time - (trail ? 1.62 : 1.26)) / 0.76)
      const plant = trail ? ease((time - 1.48) / 0.14) * (1 - free) : 0
      return {
        x: mix(mix(a.x, b.x, free), Math.abs(y) - 1.166, plant),
        y: mix(mix(a.y, b.y, free), p.side * (0.347 - x), plant),
        pitch: mix(a.pitch, b.pitch, free),
        clearance: mix(mix(a.clearance, b.clearance, free), 0.462, plant),
        yaw: mix(a.yaw, b.yaw, free),
      }
    },
  }
}

function leads(p: Pilot, clock: number, crossing: boolean) {
  const r = p.rappel!
  const out = crossing ? ease((clock - 0.35) / 0.62) : 1
  if (!out) return
  const s = r.side
  const x = -0.63 - 0.115
  const y = s * (0.98 + (0.63 - slack) * out)
  const head: Point = [x, y, 0.81]
  const fall = Math.max(0, clock - 0.63)
  const length = r.top - lineEnd(r) + 2.16
  const tip = 0.81 - (crossing ? Math.min(length, 2.19 * fall + 9 * fall * fall) : length)
  const path: Point[] = [head]
  if (tip >= 0.809) return { path, tip, free: 0 }
  const pose = crossing || p.travel.mode !== 'rappel' ? undefined : hanging(p)
  const t = p.travel
  const release =
    t.mode === 'ground' && t.transfer?.support === 'line' ? 1 - ease(t.time / t.transfer.duration) : 0
  const w = crossing ? takeWeight(clock) : pose ? 1 : release
  if (w) {
    const z = p.z - r.top - 1.45
    const haul = pose?.elbowDown ?? 0
    // A free hand moves past the taut line. Route the rope down the
    // centre of both fists and let the brake hand feed it on descent.
    const freeLine = crossing ? 0 : payOut(p.z - r.floor - (t.ride?.rise ?? 0)) + catchReach(p)
    const guide =
      r.catch && t.time < 0.11
        ? [hold(0, -s, s)[0] + freeLine, -0.118 * s, 1.63]
        : (pose?.hand!(-s) ?? hold(0, -s, s))
    const spin = (r.catch?.angle ?? 0) * (1 - ease(t.time / 0.214))
    const turn = p.yaw - r.yaw + spin
    const cos = Math.cos(turn),
      sin = Math.sin(turn)
    const tail = hold(ease(-p.travel.vz / 4.8), s, s)
    for (const [a, b, h] of [
      [
        mix(guide[0] + (pose ? 0 : freeLine) + 0.048, 0.334 + freeLine, haul),
        mix(guide[1] + 0.058 * s, 0, haul),
        mix(guide[2], 1.89, haul),
      ],
      [mix(0.323, 0.334, haul) + freeLine, 0, 1.16],
      [
        mix(tail[0] + 0.05, 0.334, haul) + freeLine,
        mix(tail[1] - 0.062 * s, 0, haul),
        mix(tail[2], 0.966, haul),
      ],
    ]) {
      const forward = a * cos - b * sin,
        side = a * sin + b * cos
      const grip: Point = [mix(x, -0.63 + s * side, w), mix(y, s * (reach - forward), w), z + h]
      path.push(grip)
    }
  }
  return { path, tip, free: path[path.length - 1][2] - tip }
}

// The fairlead and the run through the brake are constrained by the
// aircraft and gloves. Only the line hanging below them can go slack.
// Solve in world space, once per physics tick, including while the
// camera is looking elsewhere. A tucked-away line owns no particles.
export function stepHoist(f: Flight, dt: number, wind: number) {
  const p = f.pilot,
    r = p.rappel!
  const crossing = p.mode === 'exiting' || p.mode === 'entering'
  const clock = p.mode === 'entering' ? crossingTime - p.clock : p.clock
  // A moving fairlead never sleeps. Retire the loose particles outside
  // reach and leave a straight run to the pickup point.
  const distance = (p.x - r.x) ** 2 + (p.y - r.y) ** 2
  if (
    !crossing &&
    p.travel.mode !== 'rappel' &&
    distance > 1.37 ** 2 &&
    (!r.tail || r.tail.age > 5.1 || distance > 28 ** 2)
  ) {
    r.tail = undefined
    r.guides = undefined
    return
  }
  const previous = r.guides?.path
  const rig = (r.guides = leads(p, clock, crossing))
  if (!rig || rig.free < 0.035) {
    r.tail = undefined
    return
  }
  const { path } = rig
  const held = path.length > 1
  const last = path[path.length - 1]
  const body = basis(f.yaw, f.pitch, f.roll)
  if (held && !crossing) {
    // Only the winch banks with the aircraft. Transform the pilot's
    // upright grip points back into the tilted aircraft frame.
    const axes = [body(1, 0, 0), body(0, 1, 0), body(0, 0, 1)]
    const upright = basis(f.yaw, 0, 0)
    const offset = upright(-0.63, reach * r.side, 0)
    for (let i = 1; i < path.length; i++) {
      const point = path[i]
      const [a, b, z] = upright(...point)
      const x = a + p.x - f.x - offset[0],
        y = b + p.y - f.y - offset[1]
      for (let j = 0; j < 3; j++) point[j] = x * axes[j][0] + y * axes[j][1] + z * axes[j][2]
    }
  }
  const local = body(...last)
  const anchor: Point = [f.x + local[0], f.y + local[1], f.z + 1.45 + local[2]]
  const dx = anchor[0] - p.x,
    dy = anchor[1] - p.y
  const near = dx * dx + dy * dy
  const touch =
    !held &&
    p.mode === 'walking' &&
    (near < 1.22 ** 2 ||
      (r.tail && r.tail.p.some((b) => (p.x - b[0]) ** 2 + (p.y - b[1]) ** 2 < 1.12 ** 2 && b[2] < p.z + 2.7)))
  if (!r.tail && !held && !crossing && !touch) return
  const tail = (r.tail ??= cord({ x: anchor[0], y: anchor[1], top: anchor[2] }, anchor[2], lineLength + 2.16))
  if (!tail.age) {
    // Start a newly paid-out line in the moving fairlead frame.
    for (let i = 0; i <= tail.n; i++) {
      const a = tail.p[i],
        b = tail.old[i]
      b[0] = a[0] = anchor[0]
      b[1] = a[1] = anchor[1]
    }
  }
  const end = rig.tip + f.z + 1.45
  const length = Math.max(0.035, anchor[2] - end - (held ? (p.travel.ride?.rise ?? 0) : 0))
  const wasHeld = previous && previous.length > 1
  if (!crossing && tail.age && previous && held !== wasHeld) {
    const prefix = wasHeld
      ? previous.slice(0, -1).map((point): Point => {
          const [x, y, z] = body(...point)
          return [f.x + x, f.y + y, f.z + 1.45 + z]
        })
      : []
    regrip(tail, anchor, length, prefix, r.velocity ?? [0, 0, 0])
  } else {
    if (held && wasHeld) {
      const shift = (r.velocity ??= [0, 0, 0])
      for (let k = 0; k < 3; k++) shift[k] = anchor[k] - tail.p[0][k]
    }
    feed(tail, anchor, length)
  }
  if (held) tail.age = 0.001
  const floor = Math.min(r.floor, anchor[2] - 0.06)
  const guard =
    held && !crossing && p.travel.mode === 'rappel'
      ? suitContact(p, hanging(p), anchor[2] - p.z)
      : touch
        ? suitContact(p, outdoorPose(p))
        : null
  const bypass = p.travel.dropping
  const shoulder = touch && bypass ? 0.113 : 0
  const ux = shoulder * Math.cos(p.yaw),
    uy = shoulder * Math.sin(p.yaw)
  const contact = (b: Point, a: Point, link: number, depth: number) => {
    if (touch) jacket(b, a, p, bypass ? 0.698 : 0.428, bypass ? 2.265 : 2.101, ux, uy)
    if (guard) guard(b, a, depth, link)
    if (b[2] < floor + 0.067) b[2] = floor + 0.067
  }
  // Air reaching the hanging tail pulses much more slowly than the
  // blades themselves. A little wind and downwash keeps a deployed
  // line alive during the hover. Walk away and it can come to rest.
  const wash =
    held || crossing
      ? Math.min(1, length / 3) *
        (0.53 * Math.sin(f.time * 2.36) + 0.264 * Math.sin(f.time * 4.59) + 0.19 * wind)
      : 0
  const asleep = integrate(tail, undefined, dt, contact, wash)
  if (asleep && !held && !crossing && !touch) r.tail = undefined
}

export function drawRappel(m: LiveMesh, p: Pilot, clock: number, crossing: boolean) {
  const rig = p.rappel!.guides ?? leads(p, clock, crossing)
  if (!rig) return
  const r = p.rappel!
  const { path, tip, free } = rig
  const head = path[0]
  const [x, y] = head
  const gold = 0xffbc37
  m.tube([x, r.side * 0.88, 0.78], head, 0.057, 0x3f5661, 6)
  m.box(x - 0.072, y - 0.071, 0.736, 0.144, 0.142, 0.148, 0xf67a26)
  if (free < 0.035) return
  for (let i = 1; i < path.length; i++) m.tube(path[i - 1], path[i], 0.024, gold, 6)
  const place = m.transform
  const previous = path[path.length - 1]
  let end: Point
  if (r.tail) {
    m.transform = (v) => v
    sweep(m, r.tail, 0.024, gold)
    end = r.tail.p[r.tail.n]
  } else if (!crossing && p.travel.mode !== 'rappel') {
    const start = place(previous)
    m.transform = (v) => v
    end = [r.x, r.y, lineEnd(r) + 0.08]
    m.tube(start, end, 0.024, gold, 6)
  } else {
    end = [previous[0], previous[1], tip]
    m.tube(previous, end, 0.024, gold, 6)
  }
  m.box(end[0] - 0.052, end[1] - 0.052, end[2] - 0.06, 0.104, 0.104, 0.15, 0xf67a26)
  m.transform = place
}
