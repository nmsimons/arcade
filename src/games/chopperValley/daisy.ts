import type { Controls, Flight } from './flight.ts'
import { dogAt, attention, delta, limited, distance, trot, pawContacts, type Footfalls } from './dogMotion.ts'
import { local, worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import type { Lot } from './buildings/inventory.ts'
import { neighbours } from './district.ts'
import { sill } from './errands.ts'
import { ease } from './gait.ts'
import { pilotPose, stand } from './footwork.ts'
import { capturePose } from './poseTransfer.ts'
import type { BoardingPose } from './crew.ts'
import { openToDog, reconnect, type Track } from './dogPath.ts'
import { wakeTime } from './daybook.ts'
import { rideAlong, type DogRide } from './dogRide.ts'
import { walkingHeight } from './valley.ts'
import { waterLevel } from './lake.ts'

const spot = ({ x, y, z }: Track): Track => ({ x, y, z })

export function atHearth() {
  const home = neighbours.pilot.lot
  return { ...worldPoint(home, -0.975, 0.145), z: home.z + sill }
}
export function daisy() {
  const { x, y, z } = atHearth()
  return {
    ...dogAt(x, y, z, Math.PI * 0.51),
    nap: 1,
    trail: [] as Track[],
    idle: 0,
    awake: false,
    footfalls: undefined as Footfalls | undefined,
    pet: 0,
    lost: false,
    vx: 0,
    vy: 0,
    sidestep: undefined as Track | undefined,
    retry: 0,
    jump: undefined as { from: Track; to: Track; time: number; duration: number } | undefined,
    ride: undefined as DogRide | undefined,
  }
}
export type Daisy = ReturnType<typeof daisy>

// Use the pilot's footprints as a short, local path. This records which
// side of a fence the pilot used and the actual doors and stair treads.
// Keep only the part of the walk Daisy still has to cover.
function remember(f: Flight, d: Daisy) {
  const p = f.pilot
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || d.pet) return
  if (p.z < waterLevel(p.x) - 0.1) {
    // The pilot can wade well past the point where Daisy has footing.
    d.lost = true
    return
  }
  const steps = d.trail,
    last = steps.at(-1) ?? d
  const gap = distance(p, last)
  if ((!d.lost && gap < 0.19) || (d.lost && f.time < d.retry) || steps.length > 104) return
  const broken = d.lost || gap > 1.1 || Math.abs(p.z - last.z) > 0.48
  if (broken) {
    const room = f.rooms
    const lot = room?.cut?.lot as Lot | undefined
    if (lot && room?.contains(last.x, last.y, last.z)) {
      const route = walkAt(lot)(room.level).route(local(lot, last.x, last.y), local(lot, p.x, p.y), 0.16)
      if (route.length) for (const q of route) steps.push({ ...worldPoint(lot, q.x, q.y), z: p.z })
      d.lost = !route.length
      return
    }
    // At the bottom of a climb wait for the pilot. A shortcut is only
    // valid if there's a continuous walk between the two positions.
    const detour = reconnect(f, last, spot(p))
    if (detour) steps.push(...detour)
    d.lost = !detour
    d.retry = f.time + 0.53
    return
  }
  steps.push(spot(p))
}

function settle(d: Daisy, dt: number) {
  d.speed = Math.max(0, d.speed - 14 * dt)
  d.vx = d.vy = 0
  d.grade *= 1 - Math.min(1, dt * 5)
}

function clearStep(f: Flight, d: Track, goal: Track) {
  const room = f.rooms
  const lot = room?.cut?.lot as Lot | undefined
  if (lot && room?.contains(d.x, d.y, d.z)) {
    const nav = walkAt(lot)(room.level)
    const to = local(lot, goal.x, goal.y)
    return nav.clear(to) && nav.direct(local(lot, d.x, d.y), to)
  }
  return openToDog(f, d, goal)
}

// Watch the next couple of steps, including a sudden reversal by
// the pilot. On a jetty there's only room for a half step to the side.
function dodge(f: Flight, d: Daisy, x: number, y: number, vx: number, vy: number, speed: number) {
  if (speed < 0.35 || Math.abs(x) > 2.45 || Math.abs(y) > 2.45) return
  const dx = vx / speed,
    dy = vy / speed
  const along = dx * x + dy * y,
    side = dx * y - dy * x
  if (along <= 0 || along > 0.99 + speed * 0.33 || Math.abs(side) > 0.65) return
  const sign = side > 0 ? 1 : -1
  for (const reach of [0.905, 0.68])
    for (const off of [sign, -sign]) {
      const step = reach * off - side
      const next = { x: d.x - dy * step, y: d.y + dx * step, z: d.z }
      if (
        !clearStep(f, d, next) ||
        distance(f.pilot, next) < 0.63 ||
        (f.dog && Math.abs(f.dog.z - d.z) < 0.7 && distance(f.dog, next) < 0.78)
      )
        continue
      d.sidestep = next
      return true
    }
}

// The normal avoidance step is wider than half a staircase. Move
// across the current tread, keeping the body parallel to the rail.
function shareStairs(f: Flight, d: Daisy, dt: number) {
  const p = f.pilot,
    rooms = f.rooms,
    lot = rooms?.showing?.lot as Lot | undefined
  if (
    !rooms ||
    !lot ||
    Math.abs(p.vy) < 0.22 ||
    Math.abs(p.vy) < Math.abs(p.vx) ||
    Math.abs(p.z - d.z) > 1.28 ||
    Math.abs(p.x - d.x) > 1
  )
    return false
  const forward = Math.sign(p.vy)
  const ahead = (d.y - p.y) * forward
  if (ahead > 1.85 || ahead < -0.6) return false
  const stair = walkAt(lot)(rooms.level).floor.stair
  if (!stair) return false
  const q = local(lot, d.x, d.y)
  if (Math.abs(q.x - stair.x) > stair.w / 2 || Math.abs(q.y) > stair.d / 2 + 0.81) return false
  const centre = worldPoint(lot, stair.x, q.y).x
  const side = Math.abs(d.x - centre) > 0.17 ? Math.sign(d.x - centre) : p.x > centre ? -1 : 1
  const target = centre + side * (stair.w / 2 - 0.196)
  if (ahead < 0 && Math.abs(d.x - centre) < 0.17) return false
  d.sit = Math.max(0, d.sit - 4.6 * dt)
  const step = limited(target - d.x, dt * 2.8 * (1 - d.sit))
  d.x += step
  d.vx = step / dt
  d.vy = 0
  d.speed = Math.abs(d.vx)
  d.stride += Math.abs(step)
  d.idle = 0
  d.trail.length = 0
  return true
}

function giveWay(f: Flight, d: Daisy, dt: number) {
  if (d.pet || d.trail[0]?.arc) return false
  const p = f.pilot
  if (!d.sidestep && p.mode === 'walking' && shareStairs(f, d, dt)) return true
  if (
    !d.sidestep &&
    p.mode === 'walking' &&
    Math.abs(p.z - d.z) < 0.6 &&
    dodge(f, d, d.x - p.x, d.y - p.y, p.vx, p.vy, p.speed)
  )
    d.trail.length = 0
  const dog = f.dog
  if (!d.sidestep && dog && dog.speed && Math.abs(dog.z - d.z) < 0.7) {
    dodge(f, d, d.x - dog.x, d.y - dog.y, Math.cos(dog.yaw) * dog.speed, Math.sin(dog.yaw) * dog.speed, dog.speed)
  }
  if (!d.sidestep)
    for (const a of f.staff) {
      if (!a.speed || a.trip?.driving || Math.abs(a.z - d.z) > 0.7) continue
      if (dodge(f, d, d.x - a.x, d.y - a.y, a.vx, a.vy, a.speed)) break
    }
  const next = d.sidestep
  if (!next) return false
  d.idle = 0
  trot(d, next, 3.8, dt)
  if (distance(d, next) < 0.03) d.sidestep = undefined
  return true
}

// Read a bend a few strides ahead. Preserve exact stair treads, doors
// and takeoffs, and never cut across a fence or a parked vehicle.
function nextFootprint(f: Flight, d: Daisy) {
  const trail = d.trail
  if (trail.length < 2 || d.speed < 0.7 || f.rooms?.cut || d.lost) return trail[0]
  const reach = Math.min(1.15, 0.18 + d.speed * 0.156)
  let i = 0,
    length = distance(d, trail[0])
  while (length < reach && i + 1 < trail.length) {
    const next = trail[i + 1]
    if (next.arc || Math.abs(next.z - d.z) > 0.13 || distance(trail[i], next) > 0.55) break
    length += distance(trail[i], next)
    i++
  }
  if (i && openToDog(f, d, trail[i])) trail.splice(0, i)
  return trail[0]
}

function follow(f: Flight, d: Daisy, dt: number) {
  const p = f.pilot
  const gap = distance(d, p)
  const trail = d.trail
  const facing = Math.atan2(p.y - d.y, p.x - d.x)
  if (!d.awake) {
    d.nap = 1 - ease((f.time - 0.38) / 1.12)
    d.tilt = 0.245 * ease((f.time - 1.57) / 0.45) * ease((3.56 - f.time) / 0.68)
    if (f.time < wakeTime || (p.mode === 'walking' && p.speed < 0.3 && !d.pet)) {
      attention(d, dt, delta(facing, d.yaw), ease((f.time - 0.78) / 1.18))
      return
    }
    d.awake = true
  }
  const incoming = (p.x - d.x) * p.vx + (p.y - d.y) * p.vy < -0.02
  if (!d.pet && gap < 3.1 && incoming && !trail[0]?.arc && Math.abs(p.z - d.z) < 0.55 && clearStep(f, d, p)) {
    trail.length = 0
    attention(d, dt, delta(facing, d.yaw), 0.96)
    if (!giveWay(f, d, dt)) {
      settle(d, dt)
      d.sit = Math.max(0, d.sit - 2.9 * dt)
    }
    return
  }
  if (giveWay(f, d, dt)) return
  // Clear a reversal promptly. If the pilot retraces the last few
  // steps, there is no reason to run to the end of the old path.
  while (trail.length && distance(d, trail[0]) < 0.068) trail.shift()
  if (gap < 1.15 && Math.abs(p.z - d.z) < 0.38 && (!trail.length || clearStep(f, d, p))) {
    trail.length = 0
    d.lost = false
  }
  remember(f, d)
  if (trail[0]?.arc) {
    const to = trail[0]
    d.jump = { from: spot(d), to, time: 0, duration: Math.sqrt((8 * to.arc!) / 9.81) }
    return
  }
  const close = gap < 3.8 && Math.abs(p.z - d.z) < 1.35
  const owner = close || d.pet > 0
  const other = f.dog
  const hello =
    other && d.idle < 3 && !d.pet && !other.paw && Math.abs(other.z - d.z) < 1 && distance(other, d) < 2.42
  const look = hello ? Math.atan2(other.y - d.y, other.x - d.x) : facing
  attention(
    d,
    dt,
    hello || owner ? delta(look, d.yaw) : 0.17 * Math.sin(f.time * 2.4),
    d.pet || hello ? 1.4 : owner ? 0.92 : 0.16,
    hello ? -0.22 : undefined,
  )
  const near = 1.22 + (f.carry ? 0.62 : 0)
  const room = f.rooms?.showing?.lot
  const match = !!room && f.rooms?.contains(d.x, d.y, d.z)
  const side = d.pet && d.sidestep
  const goal = d.pet ? (side ? 0 : 0.93) : near
  let length = 0
  for (let i = 0; i < trail.length; i++) length += distance(i ? trail[i - 1] : d, trail[i])
  if (!d.lost && p.mode === 'walking') length += distance(trail.at(-1) ?? d, p)
  const walk = length > goal + (d.speed ? 0.02 : 0.32)
  const move = d.pet ? side || p : walk && nextFootprint(f, d)
  const reach = side ? distance(d, side) : gap
  if (move && (d.pet ? reach > goal + 0.026 : walk)) {
    d.idle = 0
    const pace = d.pet
      ? 2.7
      : Math.min(12.4, 1.52 + Math.max(0, length - near) * 2.96 + (d.lost ? 0 : p.speed * 0.64))
    const brake = Math.sqrt(Math.max(0, (d.pet ? reach : length) - goal) * 26)
    trot(d, move, Math.min(brake, pace), dt)
  } else {
    settle(d, dt)
    d.idle += dt
    if (owner && (gap > 0.43 || d.pet)) {
      const turn = delta(facing + (hello && d.idle < 1.78 ? 0.48 * delta(look, facing) : 0), d.yaw)
      if (Math.abs(turn) > 0.83) d.sit = Math.max(0, d.sit - dt * 3.4)
      d.yaw += limited(turn, dt * (d.pet ? 7.7 : 4.9))
    }
    const rest = (d.idle > 0.87 || d.pet) && !p.tread?.(d.x, d.y)
    d.sit = Math.max(0, Math.min(1, d.sit + dt * (rest ? 2.23 : -2.6)))
    const home = match && room === neighbours.pilot.lot
    const nap = home && d.idle > 19 && !d.pet
    d.nap = Math.max(0, Math.min(1, d.nap + (nap ? 0.65 : -2) * dt))
  }
  const curious =
    d.sit *
    (d.pet ? 0.24 + 0.116 * Math.sin(d.pet * 6) : 0.28 * ease(Math.sin(f.time * 1.23) - 0.14)) *
    (1 - d.nap)
  d.tilt += (curious - d.tilt) * Math.min(1, dt * 6)
}

export function updateDaisy(f: Flight, dt: number) {
  const d = f.daisy
  if (!d || f.crash) return
  const x = d.x,
    y = d.y,
    yaw = d.yaw
  const bound = d.jump
  if (bound) {
    remember(f, d)
    const { from, to, duration } = bound
    const t = Math.min(1, (bound.time += dt) / duration)
    const h = 4 * t * (1 - t)
    d.x = from.x + (to.x - from.x) * t
    d.y = from.y + (to.y - from.y) * t
    d.z = from.z + (to.z - from.z) * t + h * to.arc!
    d.vx = (to.x - from.x) / duration
    d.vy = (to.y - from.y) / duration
    d.speed = Math.hypot(d.vx, d.vy)
    d.yaw += limited(delta(Math.atan2(d.vy, d.vx), d.yaw), 7 * dt)
    d.leap = h
    d.grade = 0.53 * Math.sin(2 * Math.PI * t)
    d.sit = 0
    if (t >= 1) {
      d.jump = undefined
      d.trail.shift()
    }
  } else {
    if (!rideAlong(f, d, dt)) follow(f, d, dt)
    // A detour around a parked vehicle can cross a change of grade.
    // Follow the actual bank between waypoints, keeping indoor steps.
    if (
      d.speed &&
      !d.jump &&
      (!d.ride || d.ride.stage === 'approach') &&
      !f.rooms?.contains(d.x, d.y, d.z, f.rooms.level)
    ) {
      const z = walkingHeight(d.x, d.y, d.z, f.parking, 0.18)
      if (Math.abs(z - d.z) < 0.5) d.z = z
    }
  }
  if (d.ride && d.ride.stage !== 'approach') d.footfalls = undefined
  else pawContacts(d, x, y, yaw, dt)
}

export function canPetDaisy(f: Flight) {
  const p = f.pilot,
    d = f.daisy
  if (
    !d ||
    f.time < wakeTime ||
    d.pet ||
    d.jump ||
    d.ride ||
    f.conversation ||
    f.carry ||
    f.hose.place === 'hands' ||
    f.hose.transfer ||
    f.kit.place === 'hands' ||
    f.kit.transfer ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    p.speed > 1.7 ||
    Math.abs(p.z - d.z) > 0.36 ||
    distance(p, d) > 2.05
  )
    return false
  const lot = f.rooms?.cut?.lot as Lot | undefined
  if (lot && f.rooms)
    return (
      f.rooms.contains(d.x, d.y, d.z) &&
      walkAt(lot)(f.rooms.level).direct(local(lot, p.x, p.y), local(lot, d.x, d.y))
    )
  return openToDog(f, p, d)
}

// Come in beside the pilot's knee. From behind the pilot's shoulders
// this keeps both faces in view. Keep room for her tail when she sits.
function greetingSpot(f: Flight, d: Daisy) {
  const p = f.pilot
  const yaw = Math.atan2(d.y - p.y, d.x - p.x)
  const side = delta(yaw, p.yaw) > 0 ? 1 : -1
  for (const offset of [side, -side, 0]) {
    const theta = yaw + offset * 0.97
    const at = (r: number) => ({ x: p.x + r * Math.cos(theta), y: p.y + r * Math.sin(theta), z: d.z })
    const next = at(0.93)
    if (!clearStep(f, d, next) || !clearStep(f, p, at(1.39))) continue
    if (f.dog && Math.abs(f.dog.z - d.z) < 0.7 && distance(f.dog, next) < 0.78) continue
    if (f.staff.some((a) => Math.abs(a.z - d.z) < 1 && distance(a, next) < 0.67)) continue
    return next
  }
}

// An ordinary greeting uses the same on-foot action as talking. Any
// movement can interrupt it, without holding up a jump or a boarding.
export function greetDaisy(f: Flight, input: Controls, use: boolean, dt: number) {
  const d = f.daisy
  if (!d) return false
  const p = f.pilot
  const move = input.walk
  if (!d.pet) {
    if (!use || !canPetDaisy(f)) return false
    d.pet = 0.001
    d.trail.length = 0
    d.sidestep = greetingSpot(f, d)
    stand(p, true)
  }
  if (
    move?.jump ||
    move?.drop ||
    input.vehicle ||
    (input.interact && !use) ||
    f.conversation ||
    Math.hypot(move?.x ?? 0, move?.y ?? 0) > 0.035 ||
    distance(d, p) > 2.6
  ) {
    if (d.pet > 0.2) {
      const pose = pilotPose(p)
      petPose(f, pose)
      p.travel.transfer = capturePose(pose, 0.244, p.travel.time)
    }
    d.pet = 0
    d.sidestep = undefined
    return false
  }
  const turn = delta(Math.atan2(d.y - p.y, d.x - p.x), p.yaw)
  p.yaw += limited(turn, dt * 6.7)
  const gap = distance(p, d)
  if (!d.sidestep && gap < 0.93) {
    const yaw = Math.atan2(d.y - p.y, d.x - p.x)
    const back = Math.min(0.93 - gap, dt * 1.75)
    const spot = { x: d.x + Math.cos(yaw) * back, y: d.y + Math.sin(yaw) * back, z: d.z }
    if (clearStep(f, d, spot)) Object.assign(d, spot)
  }
  if (d.pet < 0.28 || (Math.abs(turn) < 0.24 && gap < 1.04 && (!d.sidestep || distance(d, d.sidestep) < 0.21)))
    d.pet += dt
  if (d.pet > 2.77) {
    d.pet = 0
    d.sidestep = undefined
  }
  return true
}

export function petPose(f: Flight, pose: BoardingPose) {
  const d = f.daisy
  if (!d?.pet) return
  const t = d.pet,
    down = ease((t - 0.18) / 0.71) * ease((2.77 - t) / 0.67)
  const reach = distance(d, f.pilot) - 0.233,
    pat = Math.sin(t * 10)
  pose.hips = 0.956 - 0.442 * down
  pose.hipX = 0.065 * down
  pose.duck = 0.68 * down + 0.35 * Math.sin(down * Math.PI)
  pose.look = -0.56 * down
  pose.kneeOut = 0.15 * down
  pose.twist = 0.091 * down * pat
  pose.gripWeight = () => down
  pose.hand = (side) =>
    side > 0
      ? [reach + 0.064 * pat, 0.043, 0.821 + 0.015 * pat + (d.z - f.pilot.z) + 0.6 * (1 - down)]
      : [reach - 0.091, -0.133, 0.562 + 0.37 * (1 - down)]
  const lot = f.rooms?.cut?.lot as Lot | undefined
  const p = f.pilot
  const back =
    lot &&
    !walkAt(lot)(f.rooms!.level).clear(local(lot, p.x - 0.61 * Math.cos(p.yaw), p.y - 0.61 * Math.sin(p.yaw)))
      ? 0.406
      : 0.61
  const feet = pose.foot!
  pose.foot = (side) => {
    const foot = feet(side)
    return {
      x: foot.x + (side > 0 ? -back : 0.364) * down,
      y: foot.y + 0.036 * side * down,
      yaw: side * 0.08,
      pitch: side > 0 ? -1.21 * down : 0,
      clearance: 0.121 * Math.sin(Math.PI * down),
    }
  }
}
