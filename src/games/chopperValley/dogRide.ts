import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import { basis } from './flight.ts'
import { roadFrame } from './roadFrame.ts'
import { hingeGrip } from './doors.ts'
import { cross } from './boarding.ts'
import { ease } from './gait.ts'
import { attention, delta, distance, strideLength, trot } from './dogMotion.ts'
import type { Daisy } from './daisy.ts'
import { atRiverside } from './district.ts'
import { deckHeight, walkingHeight } from './valley.ts'
import { waterLevel } from './lake.ts'
import { footing } from './traversal.ts'
import { reconnect, type Track } from './dogPath.ts'

type Ride = 'truck' | 'aircraft'
export type DogRide = {
  kind: Ride
  // During a transfer, side is the pilot's door and seat is Daisy's
  // cushion. Once seated, side identifies her place in the cabin.
  side: number
  seat?: number
  step?: { x: number; y: number }
  stage: 'approach' | 'boarding' | 'riding' | 'leaving'
  path: Track[]
  clock: number
  door: number
  ground: number
  angle: number
  call?: { side: number; elapsed: number }
  waiting?: boolean
  swap?: number
  tuck?: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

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
function contact(f: Flight, truck: boolean, at: Track, step: { x: number; y: number }) {
  if (!truck) return { step, ground: at.z - f.z }
  const [x, y, ground] = roadFrame(f.truck).local([at.x, at.y, at.z])
  return { step: { x, y }, ground }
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
    if (ground === undefined || ground <= waterLevel(at.x) + 0.02 || (delayed && distance(f.pilot, at) < 1.03))
      continue
    at.z = ground
    const local = contact(f, truck, at, step)
    if (Math.abs(local.ground) > 0.46) continue
    const mid = toWorld((step.x + (truck ? 0.005 : 0.652)) * 0.5, (step.y + (truck ? 0.396 : 0.54) * side) * 0.5)
    if (deckHeight(mid.x, mid.y, 0.19, true, f.parking) > Math.max(0, body.z + 0.52)) continue
    return { at, ...local }
  }
}

function approach(f: Flight, d: Daisy, kind: Ride): DogRide | undefined {
  const truck = kind === 'truck'
  const frame = frameAt(f, kind)
  const { body, c, s, toWorld } = frame
  if (distance(body, d) > 12 || Math.abs(body.z - d.z) > 1.4 || f.rooms?.contains(d.x, d.y, d.z)) return
  const side = truck ? f.truck.side : f.pilot.side
  const seat = truck ? 1 : -side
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
    seat,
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
// open. Start stepping up as soon as Daisy's hind paws clear the sill.
const hold = 0.75
function crossesSeats(r: DogRide) {
  return r.seat !== undefined && r.seat !== r.side
}

export function boardingClock(f: Flight, kind: Ride, next: number) {
  const r = f.daisy?.ride
  if (r?.kind !== kind || !crossesSeats(r)) return next
  if (r.stage === 'approach' || (r.stage === 'boarding' && r.clock < 0.44)) return Math.min(next, hold)
  return next
}

export function makeRoom(r: DogRide, elapsed: number, pose: BoardingPose) {
  if (r.stage === 'leaving') {
    const pass = ease((elapsed - 1.52) / 0.32) * (1 - ease((elapsed - 2.32) / 0.45))
    // Release the pickup's window rail before Daisy comes through.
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
const touchdown = (r: DogRide) => (crossesSeats(r) ? crossing : direct) - 0.07

// When called, she listens for the whistle while the pilot turns,
// reaches for the outside handle and then makes room for the jump.
export function dogDoorPose(f: Flight, pose: BoardingPose) {
  const r = f.daisy?.ride
  if (!r?.call || r.stage !== 'leaving') return
  const { side, clock, door } = r
  const road = r.kind === 'truck'
  const p = f.pilot
  const [u, v] = road ? hingeGrip(0.784, 0.898, -0.26, 0.97, door) : hingeGrip(1.23, 1.022, 0.187, 1.091, door)
  const { c, s } = frameAt(f, r.kind)
  const [x, y, z] = road
    ? roadFrame(f.truck).place([u, side * v, 0.899])
    : [f.x + c * u - s * side * v, f.y + s * u + c * side * v, f.z + 1.214]
  const a = Math.cos(p.yaw),
    b = Math.sin(p.yaw)
  const reach = ease((clock + 0.7) / 0.24) * (1 - ease((clock + 0.35) / 0.21))
  const clear = touchdown(r)
  const latch = ease((clock - clear - 0.14) / 0.19) * (1 - ease((clock - clear - 0.4) / 0.21))
  const weight = reach + latch
  const watch = ease((clock + 0.68) / 0.38) * (1 - ease((clock - clear - 0.34) / 0.27))
  pose.gripWeight = (hand) => (hand === side ? weight : 0)
  pose.hand = () => [(x - p.x) * a + (y - p.y) * b, (y - p.y) * a - (x - p.x) * b, z - p.z]
  pose.duck += (road ? 0.42 : 0.23) * weight
  pose.shift = side * (0.144 * weight - 0.074 * door)
  pose.twist = -side * 0.37 * weight
  pose.glance = side * (0.73 * watch + 0.16 * door)
  pose.look = -watch * ((road ? 0.24 : 0.08) + 0.52 * ease((clock - clear + 0.56) / 0.5))
}

// Reverse the arc on the way out, but always lead with the head
// and drive the paw cycle forward in the direction of travel.
function transfer(r: DogRide, truck: boolean) {
  const { side } = r
  const step = r.step ?? threshold(truck, side)
  const across = crossesSeats(r)
  const out = r.stage === 'leaving'
  const t = out ? (across ? crossing : direct) - r.clock : r.clock
  const hop = Math.max(0, Math.min(1, (t - 0.07) / (out && truck ? 0.46 : 0.56)))
  const travel = ease(hop)
  const arc = 4 * hop * (1 - hop)
  const slide = across ? ease((t - 0.58) / 0.59) : 0
  const shuffle = Math.sin(Math.PI * slide)
  const tuck = ease(t / 0.07) * (1 - ease((t - 0.07) / 0.1))
  const onSeat = across ? t - 0.52 : t
  const inward = -side * (truck ? 1.44 : 1.16)
  const yaw = out ? side * Math.PI + inward : lerp(r.angle, inward, ease(t / 0.4))
  const cushion = truck ? 0.396 : 0.54
  const z = lerp(r.ground, truck ? 0.673 : 1.035, hop) + arc * (truck ? 0.305 : 0.39)
  return {
    x: lerp(step.x, truck ? 0.005 : 0.652, travel) + (truck ? 0.123 : 0.04) * arc + 0.08 * shuffle,
    y: lerp(step.y, side * cushion, travel) - side * 2 * cushion * slide,
    z: z - (truck ? 0 : 1.45) - 0.045 * tuck,
    yaw: (yaw - side * 0.3 * shuffle) * (1 - ease((onSeat - 0.44) / 0.39)),
    fold: ease((t - 0.38) / 0.36),
    sit: ease((onSeat - 0.55) / 0.33),
    grade: (out ? -0.32 : 0.32) * arc - 0.145 * Math.sin(Math.PI * ease((t - 0.51) / 0.23)),
    leap: arc,
    airPhase: out ? 1 - hop : hop,
    compression: Math.sin(Math.PI * ease(out ? (0.07 - t) / 0.22 : (t - 0.63) / 0.19)),
    stride: 0.17 + (out ? 1 - slide : slide) * ((2 * cushion) / strideLength(0)),
    speed: 1.54 * shuffle,
  }
}

// Local animation used both to draw Daisy and to keep her world
// position for the instant all four paws are on the ground again.
export function seatPose(ride: DogRide) {
  const { side, kind, stage } = ride
  const truck = kind === 'truck'
  if (stage !== 'riding') return transfer(ride, truck)
  const x = truck ? 0.005 : 0.652
  const y = (truck ? 0.396 : 0.54) * side
  const z = truck ? 0.673 : 1.035 - 1.45
  // Stand and turn before crossing to the vacant cushion. Let the
  // hindquarters settle only after the last step across the bench.
  const swap = ride.swap ?? 0
  const slide = ease((swap - 0.12) / 0.76)
  const stand = ease(swap / 0.26) * (1 - ease((swap - 0.73) / 0.27))
  const shuffle = Math.sin(Math.PI * slide)
  const duck = ride.tuck ?? 0
  return {
    x: x + 0.08 * shuffle + (truck ? 0.32 : 0.36) * duck,
    y: y * (1 - 2 * slide),
    z: z - 0.32 * duck,
    yaw: -side * 1.29 * stand,
    fold: 1,
    sit: 1 - stand,
    stride: 0.17 + slide * ((2 * Math.abs(y)) / strideLength(0)),
    speed: 1.54 * shuffle,
    grade: 0,
    leap: 0,
  }
}

function place(f: Flight, d: Daisy, r: DogRide) {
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

export function riding(d: Daisy | undefined, kind: Ride) {
  return d?.ride?.kind === kind && d.ride.stage !== 'approach' ? d.ride : undefined
}

export function boardingDog(f: Flight, kind: Ride) {
  const r = f.daisy?.ride
  return r?.kind === kind && (r.stage === 'approach' || r.stage === 'boarding')
}

// With the pilot already outside, give the glove time to reach the
// latch and open the door before Daisy steps across the cabin.
export function jumpDown(f: Flight, r: DogRide, side: number, together = false) {
  const landing = foothold(f, r.kind === 'truck', side, frameAt(f, r.kind), true, !together)
  if (!landing) return false
  r.step = landing.step
  r.ground = landing.ground
  r.seat = r.side
  r.side = side
  r.waiting = false
  r.stage = 'leaving'
  r.clock = together ? 0 : r.call ? -0.7 : -0.46
  return true
}

export function rideAlong(f: Flight, d: Daisy, dt: number) {
  const p = f.pilot
  const truck = p.mode === 'toTruck' || p.mode === 'mounting'
  const copter = (p.mode === 'approaching' || p.mode === 'entering') && f.grounded && !p.rappel
  const opening = truck ? p.mode === 'toTruck' || f.truck.clock < hold : p.mode === 'approaching' || p.clock < hold
  if (!d.ride && (truck || copter) && opening && f.time >= d.retry) {
    if (truck && f.rider?.truck) return false
    d.ride = approach(f, d, truck ? 'truck' : 'aircraft')
    if (d.ride) {
      d.pet = 0
      d.trail.length = 0
      d.sidestep = undefined
      d.lost = false
      d.awake = true
    } else d.retry = f.time + 0.39
  }
  const r = d.ride
  if (!r) return false
  const road = r.kind === 'truck'
  if (r.stage === 'approach') {
    const stopped = road
      ? p.mode === 'driving' && Math.abs(f.truck.speed) < 0.25
      : p.mode === 'seated' && f.grounded
    if ((!(road ? truck : copter) && !stopped) || (road && f.rider?.truck)) {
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
    // When entering from the right the driver crosses to the wheel
    // first. Keep that same door open until Daisy follows behind.
    if (!leading && open) r.door = 1
    if (last && gap < 0.026) {
      d.speed = d.vx = d.vy = 0
      d.sit = Math.max(0, d.sit - 4.6 * dt)
      d.nap = Math.max(0, d.nap - 4.6 * dt)
      const yaw = frameAt(f, r.kind).yaw
      const turn = delta(yaw - r.side * (road ? 1.44 : 1.16), d.yaw)
      d.yaw += Math.max(-dt * 7, Math.min(dt * 7, turn))
      if (!d.sit && open && (leading || stopped || elapsed >= 2.16) && Math.abs(turn) < 0.35) {
        r.stage = 'boarding'
        r.angle = delta(d.yaw, yaw)
        r.clock = 0
      }
    } else {
      trot(d, mark, last ? Math.min(7.4, Math.sqrt(40 * gap)) : 7.9, dt)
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
    if (leaving) r.waiting = road ? atRiverside(f.truck, 'road') : atRiverside(f, 'air')
    if (road ? p.mode === 'driving' : p.mode === 'seated') r.waiting = false
    // When the bank blocks one door the pilot has to climb across.
    // Duck into the footwell, then take the vacant seat on re-entry.
    const sameSide = (road ? f.truck.side : p.side) === r.side
    const sharing = sameSide && (road ? leaving || p.mode === 'mounting' : p.mode === 'exiting')
    const time = road ? (p.mode === 'mounting' ? cross + 0.57 - f.truck.clock : f.truck.clock) : p.clock
    r.tuck = sharing ? ease(time / 0.38) * (1 - ease((time - 0.65) / 0.59)) : 0
    if (!road && sameSide && (p.mode === 'entering' || p.mode === 'seated')) {
      r.swap = (r.swap ?? 0) + dt / 0.82
      if (r.swap >= 1) {
        r.side *= -1
        r.swap = undefined
      }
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
  attention(d, dt, glance, interest, watching ? 0.24 : interest)
  const tilt = listen ? 0.28 * listen.side : 0.12 * Math.sin(f.time * 1.3)
  d.tilt += (tilt - d.tilt) * dt * (listen ? 7 : 4)
  return true
}
