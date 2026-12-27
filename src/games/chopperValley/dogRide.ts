import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import { basis } from './flight.ts'
import { flightSeat } from './aircraft.ts'
import { roadFrame } from './roadFrame.ts'
import { handleGrip, hingeGrip } from './doors.ts'
import { suv } from './motorPool.ts'
import { ease } from './gait.ts'
import {
  attention,
  arrival,
  delta,
  distance,
  gait,
  jumpHeight,
  jumpTime,
  strideLength,
  trot,
  turnDog,
} from './dogMotion.ts'
import type { Pepper } from './pepper.ts'
import { atRiverside, mailbox } from './district.ts'
import { atTurnoff, movedIn } from './home.ts'
import { deckHeight, walkingHeight } from './valley.ts'
import { waterLevel } from './lake.ts'
import { footing } from './traversal.ts'
import { cross } from './boarding.ts'
import { openToDog, reconnect, type Track } from './dogPath.ts'

type Ride = 'truck' | 'aircraft'
export type DogRide = {
  kind: Ride
  // During a transfer, side is the pilot's door and seat is Pepper's
  // cushion. Once seated, side identifies her place in the cabin.
  side: number
  seat?: number
  step?: { x: number; y: number }
  up?: Point
  stage: 'approach' | 'boarding' | 'riding' | 'leaving'
  path: Track[]
  clock: number
  door: number
  ground: number
  angle: number
  call?: { side: number; elapsed: number }
  waiting?: boolean
  // Independent of the door. Zero at the SUV window, one
  // between the two people, reversible when an invitation changes.
  bench?: number
  swap?: number
  atWheel?: number
  tuck?: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// Leave a little more room on the wheel side for the driver's elbow.
const windowSeat = 0.396,
  middleSeat = 0.006
const cockpitPerch = flightSeat.x + 0.047
export function passengerSideBusy(f: Flight) {
  return f.riders.some(r => r.truck && r.front && r.mode !== 'walking')
}

export function benchSpace(r?: DogRide) {
  // The passenger can stay on board after Pepper has jumped down.
  if (!r?.bench) return 0
  return ease(r.bench) * (r.stage === 'leaving' ? 1 - ease((r.clock - 0.75) / 0.58) : 1)
}

function frameAt(f: Flight, kind: Ride) {
  const truck = kind === 'truck'
  const body = truck ? f.truck : f
  const yaw = truck ? Math.atan2(f.truck.s, f.truck.c) : f.yaw
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const toWorld = (u: number, v: number) => {
    const x = body.x + u * c - v * s,
      y = body.y + v * c + u * s
    return { x, y, z: walkingHeight(x, y, body.z, f.parking, 0.18) }
  }
  return { toWorld, yaw, body, c, s }
}

// Aim just behind the sweep of the door. The inner end of each jump
// lands on the actual cushion, relative to the sprung cab or airframe.
function threshold(truck: boolean, side: number) {
  return { x: truck ? -0.175 : -0.065, y: (truck ? 2.15 : 2.32) * side }
}

// Match the sprung cab on a bank, including the last paw contact.
function contact(f: Flight, truck: boolean, at: Track) {
  // Store world up in cabin coordinates too. The jump mustn't tilt
  // with the seat when the truck is parked across a bank.
  if (truck) {
    const { local } = roadFrame(f.truck)
    const [x, y, ground] = local([at.x, at.y, at.z])
    const [u, v, w] = local([at.x, at.y, at.z + 1])
    const up: Point = [u - x, v - y, w - ground]
    return { step: { x, y }, ground, up }
  }
  const body = basis(f.yaw, f.pitch, f.roll)
  const a = body(1, 0, 0),
    b = body(0, 1, 0),
    c = body(0, 0, 1)
  const along = (axis: Point) => (at.x - f.x) * axis[0] + (at.y - f.y) * axis[1] + (at.z - f.z - 1.45) * axis[2]
  const up: Point = [a[2], b[2], c[2]]
  return { step: { x: along(a), y: along(b) }, ground: along(c) + 1.45, up }
}

// A bank can leave room for boots but very little space for a jump.
// Try a shorter landing or step along the same sill, never another door.
function foothold(
  f: Flight,
  truck: boolean,
  side: number,
  frame: ReturnType<typeof frameAt>,
  out: boolean,
  delayed = false,
) {
  const { body, toWorld } = frame
  const normal = threshold(truck, side)
  const wide = { x: normal.x, y: normal.y + side * 0.34 }
  const narrow = { x: truck ? 0.14 : 0.41, y: side * (truck ? 2.06 : 2.02) }
  const back = { x: truck ? -0.29 : -0.51, y: side * (truck ? 2.63 : 2.75) }
  const steps = out ? [wide, normal, narrow, back] : [normal, wide, narrow, back]
  for (const step of steps) {
    const at = toWorld(step.x, step.y)
    const ground = footing(f, at.x, at.y, at.z)
    if (ground === undefined || ground <= waterLevel(at.x, at.y) + 0.02 || (delayed && distance(f.pilot, at) < 1.03))
      continue
    at.z = ground
    const local = contact(f, truck, at)
    if (Math.abs(local.ground) > 0.46) continue
    const mid = toWorld(
      (step.x + (truck ? 0.005 : cockpitPerch)) * 0.5,
      (step.y + (truck ? windowSeat : 0.54) * side) * 0.5,
    )
    if (deckHeight(mid.x, mid.y, 0.19, true, f.parking) > Math.max(0, body.z + 0.52)) continue
    return { at, ...local }
  }
}

function approach(f: Flight, d: Track, kind: Ride): DogRide | undefined {
  const truck = kind === 'truck'
  const frame = frameAt(f, kind)
  const { body, c, s, toWorld } = frame
  if (distance(body, d) > 12 || Math.abs(body.z - d.z) > 1.4 || f.rooms?.contains(d.x, d.y, d.z)) return
  const side = truck ? f.truck.side : f.pilot.side
  const along = (d.x - body.x) * c + (d.y - body.y) * s
  const across = (d.y - body.y) * c - (d.x - body.x) * s
  const path: Track[] = []
  const landing = foothold(f, truck, side, frame, false)
  if (!landing) return
  const { step: door, at: target, ground } = landing
  // Use the bonnet or tailgate, whichever is nearer. At the pad
  // always round the nose, well clear of the tail rotor.
  const end = truck ? (along < 0 ? -2.84 : 2.84) : f.aircraft.nose + 0.62
  const width = truck ? 2.61 : 2.84
  const otherSide = across * side < 0
  if (otherSide || (along > 0.95 && across * side < 1.32)) {
    if (otherSide && along * Math.sign(end) < Math.abs(end) - 0.18) path.push(toWorld(end, -side * width))
    path.push(toWorld(end, side * width))
  }
  // Pass outside the pilot's boots and the sweep of the open door.
  const forward = path.length ? end > 0 : along > 0.5
  if (path.length || (forward && across * side < width)) path.push(toWorld(forward ? door.x : -1.14, side * width))
  else if (along < -0.83 && across * side < 2.12) path.push(toWorld(-1.1, side * (width - 0.23)))
  path.push(target)
  const clear: Track[] = []
  let last: Track = d
  for (const q of path) {
    const way = reconnect(f, last, q, false)
    if (!way) return
    clear.push(...way)
    last = q
  }
  return {
    kind,
    side,
    // She follows a pilot who has to slide across to the wheel.
    seat: truck && side > 0 && !f.truck.shotgun ? side : -side,
    stage: 'approach',
    path: clear,
    clock: 0,
    door: 0,
    step: door,
    ground,
    angle: 0,
  }
}

// At this point both boots are still planted and the door is fully
// open. Start stepping up as soon as Pepper's hind paws clear the sill.
const hold = 0.75
function crossesSeats(r: DogRide) {
  return r.seat !== undefined && r.seat !== r.side
}

export function boardingClock(f: Flight, kind: Ride, next: number) {
  const r = f.pepper?.ride
  if (r?.kind === kind && f.ball?.chase?.boarding) return Math.min(next, hold)
  if (r?.kind !== kind || !crossesSeats(r)) return next
  if (r.stage === 'approach' || (r.stage === 'boarding' && r.clock < 0.44)) return Math.min(next, hold)
  return next
}

export function makeRoom(r: DogRide, elapsed: number, pose: BoardingPose) {
  if (r.stage === 'leaving') {
    const pass = ease((elapsed - 1.52) / 0.32) * (1 - ease((elapsed - 2.32) / 0.45))
    // Release the pickup's window rail before Pepper comes through.
    const grip = pose.gripWeight
    if (r.kind === 'truck' && grip) {
      const hold = 1 - ease((elapsed - 1.52) / 0.24)
      pose.gripWeight = (side) => grip(side) * hold
    }
    pose.shift = (pose.shift ?? 0) + r.side * 0.095 * pass
    pose.glance = (pose.glance ?? 0) - r.side * 0.82 * pass
    pose.look = (pose.look ?? 0) - 0.5 * pass
    return
  }
  if (!crossesSeats(r)) return
  const hop = r.stage === 'boarding' ? r.clock : 0
  const yieldStep = ease((elapsed - 0.22) / 0.51) * (1 - ease((hop - 0.33) / 0.49))
  const watch = yieldStep * (1 - ease((hop - 0.09) / 0.44))
  pose.shift = (pose.shift ?? 0) - r.side * 0.16 * yieldStep
  pose.roll = (pose.roll ?? 0) + r.side * 0.14 * yieldStep
  pose.glance = (pose.glance ?? 0) + r.side * 0.83 * watch
  pose.look = (pose.look ?? 0) - 0.52 * watch
}

const crossing = 1.4
const direct = 0.88
const seatContact = 0.63
const vertical: Point = [0, 0, 1]

// Work from the two actual supports. A jump down needs only enough
// lift to clear the sill. The higher cockpit has less headroom.
function planJump(r: DogRide) {
  const truck = r.kind === 'truck',
    out = r.stage === 'leaving'
  const step = r.step ?? threshold(truck, r.side)
  const up = r.up ?? vertical
  const dx = (truck ? 0.005 : cockpitPerch) - step.x
  const dy = (truck ? windowSeat : 0.54) * r.side - step.y
  const dz = (truck ? 0.673 : flightSeat.cushion) - r.ground
  const rise = dx * up[0] + dy * up[1] + dz * up[2]
  const duration = jumpTime(rise, out ? 0.02 : truck ? 0.056 : 0.022)
  const launch = out ? (crossesSeats(r) ? crossing : direct) - seatContact : Math.max(0.14, seatContact - duration)
  return { step, up, dx, dy, dz, rise, duration, launch, land: launch + duration }
}

const touchdown = (r: DogRide) => planJump(r).land

// When called, she listens for the whistle while the pilot turns,
// reaches for the outside handle and then makes room for the jump.
export function dogDoorPose(f: Flight, pose: BoardingPose) {
  const r = f.pepper?.ride
  if (!r?.call || r.stage !== 'leaving') return
  const { side, clock, door } = r
  const road = r.kind === 'truck'
  const p = f.pilot
  const [u, v] = road ? hingeGrip(suv.frontHinge, 0.898, suv.frontHandle, suv.outsidePull, door) : hingeGrip(1.23, 1.022, 0.187, 1.091, door)
  const { c, s } = frameAt(f, r.kind)
  const [x, y, z] = road
    ? roadFrame(f.truck).place([u, side * v, suv.handleHeight])
    : [f.x + c * u - s * side * v, f.y + s * u + c * side * v, f.z + 1.214]
  const a = Math.cos(p.yaw),
    b = Math.sin(p.yaw)
  const reach = ease((clock + 0.7) / 0.24) * (1 - ease((clock + 0.35) / 0.21))
  const clear = touchdown(r)
  const latch = ease((clock - clear - 0.14) / 0.19) * (1 - ease((clock - clear - 0.4) / 0.21))
  const weight = reach + latch
  const watch = ease((clock + 0.68) / 0.38) * (1 - ease((clock - clear - 0.34) / 0.27))
  pose.gripWeight = (hand) => (hand === side ? weight : 0)
  pose.grip = hand => hand === side ? handleGrip(side, p.yaw - Math.atan2(s, c), door, weight, true) : undefined
  pose.hand = () => [(x - p.x) * a + (y - p.y) * b, (y - p.y) * a - (x - p.x) * b, z - p.z]
  pose.duck += (road ? 0.42 : 0.23) * weight
  pose.shift = side * (0.144 * weight - 0.074 * door)
  pose.twist = -side * 0.37 * weight
  pose.glance = side * (0.73 * watch + 0.16 * door)
  pose.look = -watch * ((road ? 0.24 : 0.08) + 0.52 * ease((clock - clear + 0.56) / 0.5))
}

// Build horizontal speed while pushing off and shed it on the landing.
// No braking, steering or scooching between those contacts.
function jumpTravel(elapsed: number, duration: number) {
  const push = 0.065,
    brake = 0.084
  const span = duration + (push + brake) * 0.5
  if (elapsed < 0) return Math.max(0, push + elapsed) ** 2 / (2 * push * span)
  if (elapsed > duration) return 1 - Math.max(0, duration + brake - elapsed) ** 2 / (2 * brake * span)
  return (elapsed + push * 0.5) / span
}

function transfer(r: DogRide, truck: boolean) {
  const { side } = r
  const across = crossesSeats(r)
  const out = r.stage === 'leaving'
  const { step, up, dx, dy, dz, rise, duration, launch, land } = planJump(r)
  const elapsed = r.clock - launch
  const phase = Math.max(0, Math.min(1, elapsed / duration))
  const distance = jumpTravel(elapsed, duration)
  const travel = out ? 1 - distance : distance
  // Separate the horizontal push from the vertical component of the
  // launch. On a bank, up is not parallel to the cab's local z axis.
  const lift = jumpHeight(duration, phase) + rise * ((out ? 1 - phase : phase) - travel)
  const arc = 4 * phase * (1 - phase)
  const t = seatContact + (out ? -elapsed : r.clock - land)
  const slide = across ? ease((t - seatContact - 0.08) / 0.49) : 0
  const shuffle = Math.sin(Math.PI * slide)
  const onSeat = across ? t - 0.52 : t
  const inward = Math.atan2(dy, dx)
  const yaw = out ? side * Math.PI + inward : lerp(r.angle, inward, ease(r.clock / launch))
  const cushion = truck ? windowSeat : 0.54
  const middle = ease(r.bench ?? 0)
  const span = 2 * cushion - (windowSeat - middleSeat) * middle
  const gather = Math.sin(Math.PI * ease(1 + elapsed / launch))
  const absorb = Math.sin(Math.PI * ease((r.clock - land) / (out ? 0.23 : 0.19)))
  return {
    x: step.x + dx * travel + up[0] * lift + 0.08 * shuffle,
    y: step.y + dy * travel + up[1] * lift - side * span * slide,
    z: r.ground + dz * travel + up[2] * lift - (truck ? 0 : 1.45),
    // Turn forward early on the short shuffle to the middle so the nose
    // never has to pass through the passenger's lap.
    yaw: (yaw - side * 0.3 * shuffle) * (1 - ease((onSeat - 0.44 + 0.43 * middle) / 0.39)),
    perch: truck ? ease((t - 0.56) / 0.45) : 0,
    fold: ease((t - 0.38) / 0.36),
    sit: ease((onSeat - (across ? 0.55 : seatContact)) / (across ? 0.33 : 0.25)),
    grade: arc * ((out ? -0.24 : 0.24) + 0.66 * (0.5 - phase)),
    leap: arc,
    airPhase: phase,
    compression: 0.8 * gather + absorb,
    stride: 0.17 + (out ? 1 - slide : slide) * (span / strideLength(0)),
    speed: 1.54 * shuffle * (1 - 0.5 * middle),
  }
}

// Local animation used both to draw Pepper and to keep her world
// position for the instant all four paws are on the ground again.
export function seatPose(ride: DogRide) {
  const { side, kind, stage } = ride
  const truck = kind === 'truck'
  if (stage !== 'riding') return transfer(ride, truck)
  const x = truck ? 0.005 : cockpitPerch
  const y = (truck ? windowSeat : 0.54) * side
  const z = truck ? 0.673 : flightSeat.cushion - 1.45
  // Stand and turn before crossing to the vacant cushion. Let the
  // hindquarters settle only after the last step across the bench.
  const middle = truck && !ride.swap
  const swap = middle ? (ride.bench ?? 0) : (ride.swap ?? 0)
  const slide = ease((swap - 0.12) / 0.76)
  const stand = ease(swap / 0.26) * (1 - ease((swap - 0.73) / 0.27))
  const shuffle = Math.sin(Math.PI * slide)
  const duck = ride.tuck ?? 0
  return {
    x: x + (truck ? 0.024 : 0.08) * shuffle + (truck ? 0.32 : 0.36) * duck,
    y: lerp(y, middle ? middleSeat : -y, slide),
    z: z - 0.32 * duck,
    yaw: -side * (middle ? 0.36 : 1.29) * stand,
    perch: truck ? 1 : 0,
    atWheel: ease(ride.atWheel ?? 0),
    fold: 1,
    sit: 1 - (middle ? 0.56 : 1) * stand,
    stride: 0.17 + slide * (middle ? 1 : (2 * Math.abs(y)) / strideLength(0)),
    speed: (middle ? 0.6 : 1.54) * shuffle,
    grade: 0,
    leap: 0,
  }
}

function place(f: Flight, d: Pepper, r: DogRide) {
  const pose = seatPose(r)
  let point: Point, yaw: number
  if (r.kind === 'truck') {
    point = roadFrame(f.truck).place([pose.x, pose.y, pose.z])
    yaw = Math.atan2(f.truck.s, f.truck.c)
  } else {
    const [x, y, z] = basis(f.yaw, f.pitch, f.roll)(pose.x, pose.y, pose.z)
    point = [f.x + x, f.y + y, f.z + 1.45 + z]
    yaw = f.yaw
  }
  d.x = point[0]
  d.y = point[1]
  d.z = point[2]
  d.yaw = yaw + pose.yaw
}

// Already settled on the passenger side when the day opens on the road.
export function rideInTruck(f: Flight, d: Pepper) {
  d.ride = { kind: 'truck', side: 1, stage: 'riding', path: [], clock: 0, door: 0, ground: 0, angle: 0 }
  Object.assign(d, { nap: 0, awake: true })
  place(f, d, d.ride)
}

export function riding(d: Pepper | undefined, kind: Ride) {
  return d?.ride?.kind === kind && d.ride.stage !== 'approach' ? d.ride : undefined
}

export function boardingDog(f: Flight, kind: Ride) {
  const r = f.pepper?.ride
  return r?.kind === kind && (r.stage === 'approach' || r.stage === 'boarding')
}

// With the pilot already outside, give the glove time to reach the
// latch and open the door before Pepper steps across the cabin.
export function jumpDown(f: Flight, r: DogRide, side: number, together = false) {
  const landing = foothold(f, r.kind === 'truck', side, frameAt(f, r.kind), true, !together)
  if (!landing) return false
  r.step = landing.step
  r.ground = landing.ground
  r.up = landing.up
  r.seat = r.side
  r.side = side
  r.waiting = false
  r.stage = 'leaving'
  r.clock = together ? 0 : r.call ? -0.7 : -0.46
  return true
}

// The pilot can reach the latch in one tick if already lined up.
// Reserve the takeoff point before releasing anything from his hand,
// even if her ordinary following route is waiting for a retry.
export function prepareRide(f: Flight, d: Pepper, kind: Ride) {
  if (d.ride || d.shake || d.swim || f.ball?.chase?.shore) return
  // The pilot can reach the handle while Pepper is still clearing a
  // fence. Reserve from her landing point and let that jump play out.
  d.ride = approach(f, d.jump?.to ?? d, kind)
  if (!d.ride) {
    d.retry = f.time + 0.39
    return
  }
  if (f.ball) f.ball.chase = undefined
  d.pet = 0
  d.trail.length = 0
  d.sidestep = undefined
  d.lost = false
  d.awake = true
}

export function rideAlong(f: Flight, d: Pepper, dt: number) {
  const p = f.pilot
  const truck = p.mode === 'toTruck' || p.mode === 'mounting'
  const copter = (p.mode === 'approaching' || p.mode === 'entering') && f.grounded && !p.rappel
  const opening = truck ? p.mode === 'toTruck' || f.truck.clock < hold : p.mode === 'approaching' || p.clock < hold
  if (!d.ride && (truck || copter) && opening && f.time >= d.retry) prepareRide(f, d, truck ? 'truck' : 'aircraft')
  const r = d.ride
  if (!r) return false
  const road = r.kind === 'truck'
  if (road && r.stage !== 'leaving') {
    // Make space while the fare is walking to the SUV. Wait for
    // them to be all the way out before reclaiming the window.
    const bench = r.bench ?? 0
    if (passengerSideBusy(f)) {
      r.bench = Math.min(1, bench + dt / 0.74)
      // From the middle she'll return to the passenger window, even
      // if she was minding the wheel while the pilot met the fare.
      if (r.bench === 1 && r.stage === 'riding') r.side = 1
    } else if (bench) r.bench = Math.max(0, bench - dt / 0.74)
  }
  if (r.stage === 'approach') {
    const stopped = road
      ? p.mode === 'driving' && Math.abs(f.truck.speed) < 0.25
      : p.mode === 'seated' && f.grounded
    if (!(road ? truck : copter) && !stopped) {
      if (f.ball?.chase?.boarding) f.ball.chase = undefined
      d.ride = undefined
      return false
    }
    const mark = r.path[0]
    const last = r.path.length === 1
    const gap = distance(d, mark)
    const elapsed = road ? f.truck.clock : p.clock
    const entering = road ? p.mode === 'mounting' : p.mode === 'entering'
    const leading = crossesSeats(r)
    const open = stopped || (entering && elapsed >= hold)
    // A direct jump already in progress in an older save can still
    // finish through the same open door.
    if (!leading && open) r.door = 1
    const yaw = road ? Math.atan2(f.truck.s, f.truck.c) : f.yaw
    const inward = yaw - r.side * (road ? 1.44 : 1.16)
    const ball = f.ball
    const chase = ball?.chase
    if (ball && chase?.boarding) {
      // Going round the nose can take several seconds. Only time
      // the actual pickup in case the ball rolls out of reach.
      if (last && gap < 0.026) chase.time += dt
      if (chase.time > 2 || (ball.place === 'ground' && distance(mark, ball) > 0.67 && last))
        ball.chase = undefined
    }
    if (last && gap < 0.026) {
      d.speed = d.vx = d.vy = 0
      d.sit = Math.max(0, d.sit - 4.6 * dt)
      d.nap = Math.max(0, d.nap - 4.6 * dt)
      if (ball?.chase?.boarding) {
        const turn = delta(Math.atan2(ball.y - d.y, ball.x - d.x), d.yaw)
        turnDog(d, turn, 7.4, dt)
        attention(d, dt, turn, 1.28, -0.62)
        if (
          ball.z - d.z < 0.17 &&
          Math.abs(ball.z - d.z) < 0.21 &&
          Math.abs(distance(d, ball) - 0.41) < 0.13 &&
          Math.abs(turn) < 0.18 &&
          Math.abs(ball.vz) < 0.96
        ) {
          ball.chase.scoop += dt
          if (ball.chase.scoop >= 0.18) {
            ball.place = 'mouth'
            ball.vx = ball.vy = ball.vz = 0
            ball.lift = 0.21
            ball.chase = undefined
          }
        }
        return true
      }
      const turn = delta(inward, d.yaw)
      turnDog(d, turn, 6.5, dt)
      // Finish placing the last turning paw before switching from
      // ground contacts to the jump in the moving vehicle frame.
      if (
        !d.sit &&
        !ball?.lift &&
        open &&
        (leading || stopped || elapsed >= 2.16) &&
        Math.abs(turn) < 0.08 &&
        gait(d).walk < 0.085
      ) {
        Object.assign(r, contact(f, road, d))
        r.stage = 'boarding'
        r.angle = delta(d.yaw, yaw)
        d.spin = 0
        r.clock = 0
      }
    } else {
      // Brake before a change of direction at the bonnet or tailgate.
      // Leave enough momentum to round the corner in one movement.
      const pace = last ? arrival(gap) : arrival(gap - 0.18, 2.9)
      trot(d, mark, Math.min(7.4, pace), dt, (at) => openToDog(f, d, at), last ? inward : undefined)
      if (!last && distance(d, mark) < 0.18) r.path.shift()
    }
    attention(d, dt, 0, 0.75)
    return true
  }
  if (r.stage === 'riding') {
    // A rappel is a departure in mid-air. Wait inside until the
    // skids are down and the pilot is really getting out.
    const leaving = road ? p.mode === 'dismounting' : p.mode === 'exiting' && f.grounded && !p.rappel
    // At every stop away from home she keeps her seat while the pilot
    // unloads cargo, meets a fare or walks off to a rescue.
    if (leaving) {
      const vehicle = road ? f.truck : f
      r.waiting = atRiverside(vehicle, road ? 'road' : 'air') || atTurnoff(f.day, vehicle)
    }
    if (road ? p.mode === 'driving' : p.mode === 'seated') r.waiting = false
    // When the bank blocks one door the pilot has to climb across.
    // Duck into the footwell, then take the vacant seat on re-entry.
    const sameSide = (road ? f.truck.side : p.side) === r.side
    // The pilot's seat can be across the bench from the door in use.
    const taken = road ? (f.truck.shotgun ? 1 : -1) : p.side
    const past = road && p.mode === 'mounting' && sameSide && taken !== r.side
    const sharing = past || (sameSide && (road ? leaving : p.mode === 'exiting'))
    const time = past ? cross + 0.57 - f.truck.clock : road ? f.truck.clock : p.clock
    r.tuck = sharing ? ease(time / 0.38) * (1 - ease((time - 0.65) / 0.59)) : 0
    // She may have waited in the parked vehicle. Cross while the
    // pilot is opening her door, before the first boot comes inside.
    if (taken === r.side && (road ? p.mode === 'mounting' || p.mode === 'driving' : p.mode === 'entering' || p.mode === 'seated')) {
      r.swap = (r.swap ?? 0) + dt / 0.82
      if (r.swap >= 1) {
        r.side *= -1
        r.swap = undefined
      }
    }
    if (road && f.truck.shotgun && r.side < 0) {
      const up = p.mode === 'driving' || (p.mode === 'mounting' && f.truck.clock > 2.35)
      r.atWheel = Math.max(0, Math.min(1, (r.atWheel ?? 0) + dt * (up ? 1.6 : -2.5)))
    }
    // The driver passes first. Starting the longer crossing earlier
    // gives both jumps the same landing beat before the door closes.
    const ready = leaving && time >= (sameSide ? 1.52 : 1)
    if (
      r.waiting &&
      !r.call &&
      (ready || p.mode === 'walking') &&
      (road ? Math.abs(f.truck.speed) < 0.1 : f.grounded) &&
      f.time >= d.retry
    ) {
      if (!jumpDown(f, r, road ? f.truck.side : p.side, leaving)) d.retry = f.time + 0.35
    }
  }
  if (r.stage === 'boarding') {
    r.clock += dt
    const leading = crossesSeats(r)
    r.door = leading ? 0 : 1 - ease((r.clock - 0.72) / 0.39)
    if (r.clock >= (leading ? crossing : 1.12)) {
      r.door = 0
      r.side = r.seat ?? r.side
      r.seat = undefined
      r.step = undefined
      r.stage = 'riding'
    }
  } else if (r.stage === 'leaving') {
    r.clock += dt
    const clear = touchdown(r)
    r.door = ease((r.clock + 0.46) / 0.46) * (1 - ease((r.clock - clear) / 0.4))
    if (r.clock >= clear + (r.call ? 0.61 : 0.4)) {
      d.ride = undefined
      d.idle = 0
      d.sit = d.grade = 0
      d.lost = false
    }
  }
  place(f, d, r)
  const look = r.stage === 'riding'
  const listen = look || r.clock < 0 ? r.call : undefined
  const outside = look && p.mode === 'walking'
  const landed = r.stage === 'leaving' && r.clock > touchdown(r) - 0.08
  const watching = (outside || landed) && Math.abs(p.z - d.z) < 2.7 && distance(d, p) < 6
  const glance = listen
    ? listen.side * 0.91
    : watching
      ? delta(Math.atan2(p.y - d.y, p.x - d.x), d.yaw)
      : look
        ? (0.19 + 0.54 * Math.sin(f.time * 0.97)) * r.side
        : 0
  const interest = listen ? 1.37 : watching ? 0.81 : outside ? 0.12 : look ? 0.32 : 0.8
  // Let the pilot look over first. Then give him the head tilt.
  const driving = road && look && p.mode === 'driving' && f.truck.shotgun
  const answer = driving ? ease((f.truck.driverLook - 0.64) / 0.36) : 0
  // Pepper recognizes her turn even on the night Jason drives past it.
  const home = road && look && p.mode === 'driving' && !driving && f.truck.s > .5 && f.day && movedIn(f.day) && !listen
    ? ease((35 - Math.hypot(d.x - mailbox.x, d.y - mailbox.y)) / 22) : 0
  const target = driving ? lerp(glance * 0.25, 0.98, answer) : lerp(glance, .88, home)
  const alert = interest + .65 * answer + home * .77
  attention(d, dt, target * (1 - 0.72 * benchSpace(r)), alert, watching ? 0.24 : interest + home * .77)
  const tilt = listen ? 0.28 * listen.side : 0.12 * Math.sin(f.time * 1.3) + 0.33 * answer + home * .22
  d.tilt += (tilt - d.tilt) * dt * (listen ? 7 : 4)
  return true
}
