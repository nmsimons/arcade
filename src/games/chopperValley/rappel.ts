import { overCargo } from './tether.ts'
import { ropeArc, swingArc } from './ropeArc.ts'
import { suitContact } from './ropeGuard.ts'
import { basis } from './flight.ts'
import { crossingTime, type FootInput } from './pilot.ts'
import { cord, feed, regrip, integrate, intercept, jacket, sweep, type Cord } from './cord.ts'
import { nearbyTrees } from './valley.ts'
import { aboveChimney, chimney, chimneyClearance, chimneyHold, hoistFooting, rappelEdge, shaftContact, shaftLine } from './chimney.ts'
import { crossChimney } from './mineDoor.ts'
import { pilotRadius, walkingFloor } from './pilotClearance.ts'
import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import type { LiveMesh } from './geometry.ts'
import { ease } from './gait.ts'
import { capturePose, transferPose } from './poseTransfer.ts'
import { outdoorPose } from './traversalPose.ts'
import { stand } from './footwork.ts'
import { climbChimney, footing, surface, traversal } from './traversal.ts'

type Pilot = Flight['pilot']
export type Rappel = {
  // Length already recovered by the motor since the last full payout.
  reeled?: number
  // Ground pickup only. The snap travels back to the brake on release.
  fastening?: number
  // On the skid the patient transfer ends in the glove. A solo pilot
  // still has the snap at the waist and hands it up from that point.
  docked?: 'glove' | Point
  tether?: Cord
  tail?: Cord
  velocity?: Point
  catch?: { x: number; y: number; yaw: number; angle: number }
  guides?: ReturnType<typeof leads>
  gather?: { x: number; y: number }
  x: number
  y: number
  yaw: number
  floor: number
  top: number
  side: number
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const pilotStation = { along: -.63, across: 1.86 }
const reach = pilotStation.across
// When unloaded the tail hangs in front of the boots. Draw it
// into the harness when the pilot takes the weight.
const slack = 0.165
const payOut = (altitude: number) => slack * (1 - ease((altitude - 0.09) / 0.75))
export const takeWeight = (time: number) => ease((time - 1.48) / 0.99)
export const skidOffset = reach - 1.552

// One drum for the pilot and the rescue collar on every helicopter.
export const lineLength = 50
export const lineEnd = (r: Rappel) => r.top <= r.floor + lineLength ? r.floor : r.top - lineLength
export function fairlead(side: number, out = 1): Point {
  return [pilotStation.along - .115, side * (.98 + (.63 - slack) * out), .81]
}

const boot = .44
// Hold the landing patch still as the aircraft sways in a gust.
function aim(f: Flight, side = f.pilot.side): Rappel {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const anchor = f.hoverAnchor ?? f
  const skid = { x: anchor.x + pilotStation.along * c - side * reach * s,
    y: anchor.y + pilotStation.along * s + side * reach * c }
  const { x, y } = f.hoverAnchor && aboveChimney(f) ? hoistFooting(skid.x, skid.y, Math.SQRT2 * boot + .02) : skid
  return { x, y, side, yaw: f.yaw - (side * Math.PI) / 2, top: f.z, floor: walkingFloor(f, x, y, f.z) }
}

export function chimneyTarget(f: Flight) {
  if (!f.autoHover || !f.hoverAnchor || !aboveChimney(f)) return
  const line = f.mine.hoist ?? f.pilot.rappel ?? aim(f)
  const site = shaftLine(line) ? 'gallery' :
    rappelEdge({ x: line.x, y: line.y, z: line.floor }) ? 'rim' : 'ground'
  return { site, gap: Math.ceil(lineEnd(line) - line.floor) }
}

// The line may end in midair. Only check the landing patch when it
// actually reaches the surface.
export function rig(f: Flight): Rappel | undefined {
  if (f.grounded || f.bouncing || f.crash || f.wet) return
  const side = f.pilot.side
  const line = landingLine(f, side)
  // A person or load can be directly under one skid. Preview and
  // deploy from the other door only if it too has a checked landing.
  if (!line && f.autoHover && (f.cargo || f.day?.jobs.some(j => j.rescue && !j.paid))) {
    const other = landingLine(f, -side)
    if (other && lineEnd(other) === other.floor) return other
  }
  return line
}

function landingLine(f: Flight, side: number) {
  const line = aim(f, side)
  const { x, y, floor } = line
  if (floor >= f.z) return
  if (lineEnd(line) > floor) return line
  const load = f.cargo ?? f.stagedCargo
  if (load && overCargo(load, x, y, 0.46)) return
  // Check the planted boots at the height of the landing, since a
  // step away from the rim can put them underneath the hovering skid.
  const rim = f.hoverAnchor && !f.region && rappelEdge({ x, y, z: floor })
  const patch = surface(f, x, y, undefined, rim || shaftLine(line) ? floor : f.z)
  if (patch === undefined || patch < 0 || patch >= f.z) return
  line.floor = patch
  for (const tree of (f.region?.nearbyTrees ?? nearbyTrees)(x, y)) {
    if (tree.z + tree.h > patch && Math.hypot(tree.x - x, tree.y - y) < 1.6) return
  }
  const obstacle = f.region?.obstruction
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  // The fractured lip is walkable up to the regular step limit. On
  // ordinary ground look for a flatter patch to lower onto.
  for (const d of [-boot, 0, boot])
    for (const b of [-boot, 0, boot]) {
      const a = x + c * d - s * b,
        h = y + s * d + c * b
      const z = footing(f, a, h, patch)
      if (z === undefined || (!rim && Math.abs(z - patch) > 0.13) || (obstacle && obstacle(a, h, 0.2) > patch + 0.28))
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
  t.parachute = t.airGap > 5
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
    // Guide the boots and brake hand clear before they pass the lip.
    // Reverse the same arc on the way back up to the skid.
    if (!f.region && shaftLine(r) && p.z < chimney.z + 1.6) {
      const margin = (pilotRadius + .14) * ease((chimney.z + 1.6 - p.z) / 1.6)
      chimneyClearance(p, p.z - 1.6, margin)
    }
  }
  if (f.hoverAnchor) {
    // Keep the checked landing patch and pickup point fixed. Transfer
    // lateral motion to the harness only once the boots leave the ground.
    const suspended = ease((p.z - r.floor) / Math.min(1.4, r.top - r.floor))
    drift(
      mix(r.x, f.x + pilotStation.along * c - r.side * reach * s, suspended),
      mix(r.y, f.y + pilotStation.along * s + r.side * reach * c, suspended),
    )
    return
  }
  r.x = f.x + pilotStation.along * c - r.side * reach * s
  r.y = f.y + pilotStation.along * s + r.side * reach * c
  p.yaw = r.yaw = f.yaw - (r.side * Math.PI) / 2
  drift(r.x, r.y)
  p.z += f.z - r.top
  r.top = f.z
  r.floor = walkingFloor(f, p.x, p.y, r.top)
  if (p.z <= r.floor) releaseLine(f)
}

// While the pilot is on the survey floor the hoist stays in canyon
// coordinates. Project just the pickup point into the gallery.
export function pickupLine(f: Flight) {
  if (!f.mine.inside) return f.pilot.rappel
  const line = f.autoHover && shaftLine(f.mine.hoist)
  if (!line || lineEnd(line) !== chimney.floor) return
  return { ...line, x: line.x + chimney.inside.x - chimney.x, y: line.y + chimney.inside.y - chimney.y }
}

export function atLine(f: Flight) {
  const p = f.pilot, r = pickupLine(f)
  if (!r || p.mode !== 'walking' || p.travel.mode !== 'ground' ||
      lineEnd(r) !== r.floor || Math.abs(p.z - r.floor) >= .24) return
  // The pilot can still line up on the checked patch, or reach for a
  // windblown strand directly. The rope always lives in valley space.
  const gap = Math.hypot(p.x - r.x, p.y - r.y)
  if (gap < 1.15) return r
  if (r.tail && gap < 2.25) {
    const x = p.x + (f.mine.inside ? chimney.x - chimney.inside.x : 0)
    const y = p.y + (f.mine.inside ? chimney.y - chimney.inside.y : 0)
    if (intercept(r.tail, x, y, p.z + 1.43, .89)) return r
  }
}

export function attach(p: Pilot, r: Rappel) {
  const t = p.travel
  // Reaching back for the rope can reverse a release partway through.
  // Start from the actual hands, including any remaining grip.
  t.fromAir = p.z === r.top
  if (!t.fromAir && !r.catch) r.fastening ??= 0
  t.transfer = t.fromAir ? null : capturePose(outdoorPose(p), 0.246)
  p.x = r.x
  p.y = r.y
  p.yaw = r.yaw
  stand(p, true)
  t.ride = ropeArc()
  t.hauling = 0
  t.swing = t.swingSpeed = 0
  t.mode = 'rappel'
  t.vz = t.time = t.buffer = t.rise = t.crouch = 0
  t.landing = t.impact = 0
  t.releaseClimb = null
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

const closing = (r: Rappel) => ease(((r.fastening ?? 0) - .21) / .64)

export function beltEye(pose: BoardingPose): Point {
  return [(pose.hipX ?? 0) + .305, (pose.shift ?? 0) * .65, (pose.hips ?? .967) + .145]
}

// Changes in line speed load the harness first. The boots lag behind
// and swing through on braking without changing the length paid out.
export function harnessSwing(t: Pilot['travel'], impulse: number, dt: number) {
  t.swingSpeed -= impulse * 1.55 + (68 * t.swing + 7.5 * t.swingSpeed) * dt
  t.swing += t.swingSpeed * dt
}

// The winch accelerates into a pull and brakes before either end.
// A second person slows the drum and softens starts and stops.
export function winchSpeed(speed: number, axis: number, remaining: number, dt: number, tandem = false) {
  const maximum = tandem ? axis < 0 ? 2.9 : 3.6 : 4.8
  const limit = Math.sqrt((tandem ? .16 : .45) + (tandem ? 12 : 15) * Math.max(0, remaining))
  const change = axis * Math.min(maximum, limit) - speed
  const rate = speed * change < 0 ? (tandem ? 10 : 23) : (tandem ? 5.5 : 10)
  return speed + Math.min(rate * dt, Math.max(-rate * dt, change))
}

export function rappel(f: Flight, m: FootInput, dt: number, use = false) {
  const climb = m.climb ?? 0
  const p = f.pilot,
    t = p.travel,
    r = p.rappel!
  if (use && !f.region && chimneyHold(p)) {
    const source = capturePose(hanging(p), .28)
    if (climbChimney(f, m, true)) {
      t.transfer = source
      t.ride = null
      r.catch = undefined
      return
    }
  }
  const a = (t.ride ??= ropeArc())
  t.time += dt
  // Up locks the brake to the line and starts the drum. The pilot
  // stays seated in the harness, free to swing or reverse at any point.
  const pulling = climb > .02 || (climb >= -.02 && t.hauling > 0)
  t.hauling = Math.max(0, Math.min(1, t.hauling + (pulling ? 4 : -5) * dt))
  // A glove still on the rope after touching down can finish clipping
  // sooner. A jump catch already has momentum and needs no pause.
  if (r.fastening !== undefined && r.fastening < 1) {
    const grip = t.transfer?.limbs[p.side > 0 ? 0 : 1].weight ?? 0
    r.fastening = Math.min(1, r.fastening + dt / (grip > .25 ? .32 : .56))
  }
  const waiting = (r.fastening ?? 1) < 1
  p.z -= a.rise
  const before = p.z
  const end = lineEnd(r)
  const remaining = climb < 0 ? p.z - end : r.top - p.z
  const speed = winchSpeed(t.vz, waiting || remaining <= 0 ? 0 : climb, remaining, dt)
  harnessSwing(t, speed - t.vz, dt)
  t.vz = speed
  p.z = Math.max(end, Math.min(r.top, before + speed * dt))
  // A midair reversal lifts the loose end at the same rate as the
  // harness. Feed it back out on descent until it reaches the ground.
  const wound = (r.reeled ?? 0) + p.z - before
  if (t.hauling || r.reeled) r.reeled = Math.max(0, Math.min(p.z - end, wound))
  if (p.z === end && end > r.floor && t.vz < 0) t.vz = 0
  const paid = r.top - p.z
  const nearCabin = 1 - ease((paid - 0.13) / 0.91)
  const dock = climb > 0 ? nearCabin : 0
  const room = waiting ? 0 : ease((paid - 0.34) / 0.75)
  swingArc(a, paid + 0.63, (m.across ?? 0) * room, room * (use ? 1 : (m.push ?? 0)), false, 0, dt, dock)
  p.z += a.rise
  // The landing tolerance softens contact. It must not detach the pilot
  // beyond the length available to clip back in from that same spot.
  if (end === r.floor && p.z <= r.floor + 0.036 && (climb < 0 || t.vz < 0)) {
    p.z = r.floor
    // Land under the guide hand. Let the knees take the impact
    // while the hand pays out the last of the rope.
    t.transfer = capturePose(hanging(p), 0.236)
    t.transfer.support = 'line'
    stand(p, true)
    t.mode = 'ground'
    r.catch = undefined
    t.ride = null
    t.releaseClimb = 'down'
    t.landing = 1
    t.impact = 0.09
    t.time = t.vz = 0
    if (!f.region && shaftLine(r)) crossChimney(f, true)
  } else if (paid === 0 && (climb > 0 || t.vz > 0)) {
    p.z = r.top
    if (r.fastening && r.tail) r.docked = [...r.tail.p[r.tail.n]]
    t.ride = null
    p.mode = 'entering'
    p.clock = 0
    t.vz = 0
  }
}

// The safety line runs from the fairlead through the upper glove to
// the harness and back through the braking hand. Use those same points
// as IK goals, including the small release of the brake on descent.
export function hold(brake: number, side: number, door: number): Point {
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
  const clip = r.fastening ?? 0
  const close = closing(r)
  const check = Math.sin(Math.PI * ease(clip))
  const freeLine = payOut(clearance) * (1 - close) + catchReach(p)
  const weight = load(p)
  const brake = ease(-t.vz / 4.8)
  const hoist = ease(t.hauling) * ease(drop / .71)
  const settle = Math.min(.19, t.swing) * weight
  const breath = Math.sin(t.time * 3.34) * weight
  const sway = Math.sin(t.time * 2.17) * weight
  const guide = -p.side
  const set = ease((clearance - .083) / .43)
  const tilt = weight * (.245 + .176 * brake - .119 * hoist) + .066 * breath + .198 * settle
  const pose: BoardingPose = {
    hips: .967 - .132 * weight + .021 * breath + .094 * settle - .047 * (a?.load ?? 0),
    hipX: -.041 * weight + .041 * settle - .183 * pitch,
    duck: -tilt + .28 * pitch + .16 * check,
    reach: 0,
    twist: guide * (.15 * weight + .049 * sway),
    shift: .033 * sway + .128 * bank,
    roll: guide * .062 * weight + .045 * sway + .29 * bank,
    shrug: .031 * weight - .021 * settle,
    look: weight * (.43 * hoist - .36 * brake - .12) + .051 * sway - .43 * check,
    elbowDown: .24 * hoist,
    elbowOut: .98,
    kneeOut: weight * (.22 + .18 * hoist),
    gripWeight: () => 1,
    hand(side) {
      const [x, y, z] = hold(brake, side, p.side)
      if (side === p.side && clip) {
        const eye = beltEye(pose)
        // Sweep the brake glove from the outside hip to the buckle,
        // leaving the other hand above it on the live strand.
        const sweep = 1 - ease((clip - .29) / .56)
        return [mix(x, eye[0] - .032, close) - .168 * sweep,
          mix(y, .084 * side, close) + side * .16 * sweep, mix(z, eye[2] + .042, close)]
      }
      return [x + freeLine, y, z]
    },
    foot(side) {
      const out = side * guide
      const kick = .267 + out * .104 + brake * .134 + .394 * settle + .057 * sway - .306 * hoist
      const tuck = .11 + out * .075 + brake * .058 + .134 * settle + .028 * breath
      return {
        x: mix(side > 0 ? .084 : -.041, kick, set) - .35 * pitch - .16 * (a?.outward ?? 0) / 6,
        y: mix(.15 * side, side * (.178 + weight * .056) + .032 * sway, set) + .36 * bank,
        pitch: set * (-.399 - out * .138 - .168 * settle),
        yaw: side * .12,
        clearance: Math.max(-clearance, weight * tuck - (side > 0 ? .091 : .008) * (1 - set)),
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
      const dx = pilotStation.along + p.side * b[1] - x,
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

const ferrule = .238
function leads(p: Pilot, clock: number, crossing: boolean) {
  const r = p.rappel!
  const out = crossing ? ease((clock - 0.35) / 0.62) : 1
  if (!out) return
  const s = r.side
  const head = fairlead(s, out)
  const [x, y] = head
  const fall = Math.max(0, clock - 0.63)
  const length = r.top - lineEnd(r) + 2.16 - (r.reeled ?? 0)
  const duration = crossingTime - .63
  const acceleration = Math.max(9, (length - 2.19 * duration) / (duration * duration))
  const tip = head[2] - (crossing ? Math.min(length, 2.19 * fall + acceleration * fall * fall) : length)
  const path: Point[] = [head]
  if (tip >= 0.809) return { path, tip, free: 0 }
  const pose = crossing || p.travel.mode !== 'rappel' ? undefined : hanging(p)
  const t = p.travel
  const release =
    t.mode === 'ground' && t.transfer?.support === 'line' ? 1 - ease(t.time / t.transfer.duration) : 0
  const w = crossing ? takeWeight(clock) : pose ? 1 : release
  if (w) {
    const z = p.z - r.top - 1.45
    // A free hand moves past the taut line. Route the rope down the
    // centre of both fists and let the brake hand feed it on descent.
    const close = crossing ? 0 : closing(r)
    const freeLine = crossing ? 0 : payOut(p.z - r.floor - (t.ride?.rise ?? 0)) * (1 - close) + catchReach(p)
    const guide =
      r.catch && t.time < 0.11
        ? [hold(0, -s, s)[0] + freeLine, -0.118 * s, 1.63]
        : (pose?.hand!(-s) ?? hold(0, -s, s))
    const spin = (r.catch?.angle ?? 0) * (1 - ease(t.time / 0.214))
    const turn = p.yaw - r.yaw + spin
    const cos = Math.cos(turn),
      sin = Math.sin(turn)
    const tail = hold(ease(-p.travel.vz / 4.8), s, s)
    // The last two guides normally lead through the brake and out of
    // the lower glove. As the hook comes home they become the upper
    // and lower edges of its ferrule, directly above the belt eye.
    const eye = close ? beltEye(pose ?? outdoorPose(p)) : undefined
    const lower = (a: number, b: number, h: number, offset: number): Point => eye
      ? [mix(a, eye[0], close), mix(b, eye[1], close), mix(h, eye[2] + offset, close)] : [a, b, h]
    for (const [a, b, h] of [
      [guide[0] + (pose ? 0 : freeLine) + .048, guide[1] + .058 * s, guide[2]],
      lower(.323 + freeLine, 0, 1.16, .31),
      lower(tail[0] + .05 + freeLine, tail[1] - .062 * s, tail[2], ferrule),
    ]) {
      const forward = a * cos - b * sin,
        side = a * sin + b * cos
      const grip: Point = [mix(x, pilotStation.along + s * side, w), mix(y, s * (reach - forward), w), z + h]
      path.push(grip)
    }
  }
  return { path, tip, free: path[path.length - 1][2] - tip }
}

// The fairlead and the run through the brake are constrained by the
// aircraft and gloves. Only the line hanging below them can go slack.
// Solve in world space, once per physics tick, including while the
// camera is looking elsewhere. A tucked-away line owns no particles.
export function stepHoist(f: Flight, dt: number, wind: number, p = f.pilot) {
  const r = p.rappel!
  const crossing = p.mode === 'exiting' || p.mode === 'entering'
  const clock = p.mode === 'entering' ? crossingTime - p.clock : p.clock
  const t = p.travel
  if (!crossing && t.mode !== 'rappel' && r.fastening !== undefined) {
    if (t.mode === 'ground' && t.transfer?.support === 'line' && t.time < t.transfer.duration) {
      // Reverse the clip while the glove opens. The snap remains on
      // the same particles all the way back down to the pilot's boots.
      r.fastening = Math.max(0, r.fastening - dt / t.transfer.duration)
    } else {
      // A jump or a wall transfer leaves the line at its actual height.
      if (r.fastening && r.tail) r.reeled = Math.max(0, r.tail.p[r.tail.n][2] - lineEnd(r) - .1)
      delete r.fastening
    }
  }
  // A moving fairlead never sleeps. Retire the loose particles outside
  // reach and leave a straight run to the pickup point.
  if (!crossing && p.travel.mode !== 'rappel' && r.reeled)
    r.reeled = Math.max(0, r.reeled - 4.8 * dt)
  const through = shaftLine(r)
  const live = through || f.mine.hoist || f.carry?.winch || f.day && f.aircraft.rearSeats || aboveChimney(f) || Math.abs(wind) > .1
  const distance = (p.x - r.x) ** 2 + (p.y - r.y) ** 2
  if (
    !live && !crossing &&
    p.travel.mode !== 'rappel' &&
    distance > 1.37 ** 2 &&
    (!r.tail || r.tail.age > 5.1 || distance > 28 ** 2)
  ) {
    r.tail = undefined
    r.guides = undefined
    return
  }
  const previous = r.guides?.path
  const wasHeld = previous && previous.length > 1
  const rig = (r.guides = leads(p, clock, crossing))
  if (!rig || rig.free < 0.035) {
    r.tail = undefined
    return
  }
  const { path } = rig
  const held = path.length > 1
  const last = path[path.length - 1]
  const body = basis(f.yaw, f.pitch, f.roll)
  // Gather from the moving strand over the same reach as the hands.
  // Regripping immediately at the belt would teleport a windblown tip.
  const grasp = !crossing && t.mode === 'rappel' && !t.fromAir && t.transfer
    ? ease(t.time / t.transfer.duration) : 1
  if (grasp === 1) r.gather = undefined
  else if (!wasHeld && r.tail) r.gather = intercept(r.tail, p.x, p.y, p.z + 1.43)
  if (held && !crossing) {
    // Only the winch banks with the aircraft. Transform the pilot's
    // upright grip points back into the tilted aircraft frame.
    const axes = [body(1, 0, 0), body(0, 1, 0), body(0, 0, 1)]
    const upright = basis(f.yaw, 0, 0)
    const offset = upright(pilotStation.along, reach * r.side, 0)
    for (let i = 1; i < path.length; i++) {
      const point = path[i]
      const [a, b, z] = upright(...point)
      let x = a + p.x - f.x - offset[0], y = b + p.y - f.y - offset[1]
      if (r.gather) {
        x = mix(r.gather.x - f.x, x, grasp)
        y = mix(r.gather.y - f.y, y, grasp)
      }
      for (let j = 0; j < 3; j++) point[j] = x * axes[j][0] + y * axes[j][1] + z * axes[j][2]
    }
  }
  // The loaded run is taut. If the segment from fairlead to glove
  // would pass through stone, take its bearing over the actual lip.
  if (through && held) {
    const a = body(...path[0]), b = body(...path[1])
    const top = chimney.z - f.z - 1.45
    if (a[2] > top && b[2] < top) {
      const t = (top - a[2]) / (b[2] - a[2])
      const x = f.x + mix(a[0], b[0], t), y = f.y + mix(a[1], b[1], t)
      const bend: Point = [x, y, chimney.z]
      shaftContact(bend)
      const offset = Math.hypot(x - bend[0], y - bend[1])
      if (offset > .0001) {
        const z = top + Math.min(.05, offset)
        const project = (axis: Point) => (bend[0] - f.x) * axis[0] + (bend[1] - f.y) * axis[1] + z * axis[2]
        path.splice(1, 0, [project(body(1, 0, 0)), project(body(0, 1, 0)), project(body(0, 0, 1))])
      }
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
  if (!live && !r.tail && !held && !crossing && !touch) return
  const tail = (r.tail ??= cord({ x: anchor[0], y: anchor[1], top: anchor[2] }, anchor[2], lineLength + 2.16))
  // A fresh cord already starts under the fairlead. A just-released
  // snap also has age zero, but must retain its bend and momentum.
  tail.held = 0
  const end = rig.tip + f.z + 1.45
  // Reel the loose metre up through the moving glove. Once the snap
  // closes, the last link is loaded just like the tandem end fitting.
  const take = held && !crossing ? ease(((r.fastening ?? 0) - .24) / .68) : 0
  const loose = Math.max(.035, anchor[2] - end - (held ? (t.ride?.rise ?? 0) : 0))
  const length = mix(loose, ferrule, take)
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
    held && !crossing && (t.mode === 'rappel' || r.fastening !== undefined)
      ? suitContact(p, t.mode === 'rappel' ? hanging(p) : outdoorPose(p), anchor[2] - p.z, ease((take - .62) / .36))
      : touch
        ? suitContact(p, outdoorPose(p))
        : null
  const bypass = p.travel.dropping
  const shoulder = touch && bypass ? 0.113 : 0
  const ux = shoulder * Math.cos(p.yaw),
    uy = shoulder * Math.sin(p.yaw)
  const contact = (b: Point, a: Point, link: number, depth: number) => {
    if (touch) {
      jacket(b, a, p, bypass ? 0.698 : 0.428, bypass ? 2.265 : 2.101, ux, uy)
      if (f.carry) jacket(b, a, p, .422, 1.97, .48 * Math.cos(p.yaw), .48 * Math.sin(p.yaw))
    }
    if (guard) guard(b, a, depth, link)
    if (through) shaftContact(b)
    if (b[2] < floor + 0.067) b[2] = floor + 0.067
  }
  // Air reaching the hanging tail pulses much more slowly than the
  // blades themselves. A little wind and downwash keeps a deployed
  // line alive during the hover. Walk away and it can come to rest.
  const wash =
    held || crossing || live
      ? Math.min(1, length / 3) *
        (0.53 * Math.sin(f.time * 2.36) + 0.264 * Math.sin(f.time * 4.59) + 0.19 * wind)
      : 0
  const locked = take === 1
    ? { x: anchor[0], y: anchor[1], z: anchor[2] - length, length } : undefined
  const asleep = integrate(tail, locked, dt, contact, wash)
  if (locked) tail.age = .001
  if (asleep && !live && !held && !crossing && !touch) r.tail = undefined
}

// The orange ferrule and steel snap mark the same free end in both
// surveys. Follow the tangent of the last link, even in a swinging tail.
function endFitting(m: LiveMesh, tip: Point, rope?: Cord) {
  const prev = rope?.n && rope.p[rope.n - 1]
  const x = prev ? prev[0] - tip[0] : 0, y = prev ? prev[1] - tip[1] : 0
  const z = prev ? prev[2] - tip[2] : 1
  const length = Math.hypot(x, y, z)
  if (length < .0001) return
  const across = Math.hypot(y, z) || 1
  const point = (d: number, side = 0): Point =>
    [tip[0] + d * x / length, tip[1] + d * y / length + side * z / across, tip[2] + d * z / length - side * y / across]
  m.tube(point(.085), point(ferrule), .055, 0xfa6d1e, 8)
  m.tube(point(.128), point(.17), .058, 0xffea8a, 8)
  for (const side of [-1, 1]) {
    const bend = point(.034, side * .047)
    m.tube(point(.103), bend, .018, 0x879698, 5)
    m.tube(bend, tip, .018, 0xd8e0d9, 5)
  }
}

// The hoist physics and loose tail stay in valley coordinates. Continue
// the same strand below the skylight, including the run through the gloves.
export function drawShaftLine(m: LiveMesh, f: Flight) {
  const line = f.mine.hoist ?? f.pilot.rappel
  const r = f.carry?.winch?.site.shaft ? line : shaftLine(line)
  if (!r) return
  const bottom = lineEnd(r) + .08
  if (!r.tail && bottom >= chimney.z) return
  const transform = m.transform, material = m.material
  m.material = 27
  m.transform = ([x, y, z]) => [x + chimney.inside.x - chimney.x, y + chimney.inside.y - chimney.y, z]
  const gold = 0xffbc37
  let end: Point = [r.x, r.y, bottom]
  const path = r.guides?.path
  if (r.tail) {
    if (path) {
      const body = basis(f.yaw, f.pitch, f.roll)
      const world = (v: Point): Point => {
        const [x, y, z] = body(...v)
        return [f.x + x, f.y + y, f.z + 1.45 + z]
      }
      for (let i = 1; i < path.length; i++)
        m.tube(world(path[i - 1]), world(path[i]), .024, gold, 6)
    }
    sweep(m, r.tail, .024, gold)
    end = r.tail.p[r.tail.n]
  } else m.tube([r.x, r.y, chimney.z], end, .024, gold, 6)
  endFitting(m, end, r.tail)
  m.transform = transform
  m.material = material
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
  endFitting(m, end, r.tail)
  m.transform = place
}
