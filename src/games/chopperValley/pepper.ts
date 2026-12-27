import { dogBedCentre, homeLot } from './home.ts'
import { camera, gap as weddingGap } from './wedding.ts'
import type { Controls, Flight } from './flight.ts'
import {
  dogAt,
  attention,
  aussieScale,
  delta,
  limited,
  distance,
  trot,
  turnDog,
  coast,
  arrival,
  jumpTime,
  jumpHeight,
  leadWithForepaw,
  pawContacts,
  type Footfalls,
} from './dogMotion.ts'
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
import { chaseBall, fetchPath, passesPilot, swimPath, visitShore, waterContact, whistleRange } from './fetch.ts'
import { ballRadius } from './ball.ts'
import { occupiedStep, passPeople, playAlong, skirtPeople, type Hello } from './pepperCompany.ts'

const footprintRadius = 0.068
const spot = ({ x, y, z }: Track): Track => ({ x, y, z })

export function atHearth(home = neighbours.pilot.lot) {
  if (home === neighbours.turnoff.lot) return { ...dogBedCentre, z: home.z + sill }
  return { ...worldPoint(home, -0.975, 0.145), z: home.z + sill }
}
export function pepper(home = neighbours.pilot.lot) {
  const { x, y, z } = atHearth(home)
  return {
    ...dogAt(x, y, z, home === neighbours.turnoff.lot ? home.turn : Math.PI * 0.51),
    nap: 1,
    trail: [] as Track[],
    idle: 0,
    quiet: 0,
    outing: 0,
    sniff: 0,
    interestSpot: undefined as Track | undefined,
    calledAt: undefined as number | undefined,
    woof: undefined as number | undefined,
    awake: false,
    footfalls: undefined as Footfalls | undefined,
    pet: 0,
    paddle: 0,
    swim: undefined as { goal: Track; check: number } | undefined,
    soaked: false,
    shake: 0,
    lost: false,
    visitUntil: undefined as number | undefined,
    tryShore: undefined as number | undefined,
    vx: 0,
    vy: 0,
    spin: 0,
    sidestep: undefined as Track | undefined,
    hello: undefined as Hello | undefined,
    lastHello: undefined as number | undefined,
    retry: 0,
    checkPass: undefined as number | undefined,
    jump: undefined as { from: Track; to: Track; time: number; duration: number } | undefined,
    ride: undefined as DogRide | undefined,
  }
}
export type Pepper = ReturnType<typeof pepper>

// Use the pilot's footprints as a short, local path. This records which
// side of a fence the pilot used and the actual doors and stair treads.
// Keep only the part of the walk Pepper still has to cover.
function remember(f: Flight, d: Pepper, dt: number) {
  const p = f.pilot
  if (p.mode !== 'walking' || d.pet || d.swim) return
  const steps = d.trail,
    last: Track = steps.at(-1) ?? d
  // A running vault commits to a landing. Check Pepper's own route
  // once at takeoff so she can gather for the rail without waiting
  // motionless at the pilot's last footprint.
  if (p.travel.mode === 'vault' && !p.travel.stepUp && !d.lost && p.travel.time <= dt) {
    const start = !d.jump && distance(last, d) < 5 && clearStep(f, d, last) ? d : last
    const route = reconnect(f, start, spot(p.travel.end), true, p.speed)
    if (route?.some((step) => step.arc)) {
      if (start === d) steps.length = 0
      steps.push(...route)
    }
  }
  if (p.travel.mode !== 'ground') return
  if (p.z < waterLevel(p.x, p.y) - 0.1) {
    // The pilot can wade well past the point where Pepper has footing.
    d.lost = true
    return
  }
  const gap = distance(p, last)
  if (last.arc && gap < 1.4) {
    // A running landing can be ahead of the pilot's first footprint.
    // Don't queue a backwards step between landing and the run-out.
    const from = steps.at(-2) ?? d.jump?.from ?? d
    if ((p.x - last.x) * (last.x - from.x) + (p.y - last.y) * (last.y - from.y) < 0) return
  }
  if ((!d.lost && gap < 0.19) || (d.lost && f.time < d.retry) || steps.length > 104) return
  const broken = d.lost || gap > 1.1 || Math.abs(p.z - last.z) > 0.48
  if (broken) {
    const room = f.rooms
    const lot = room?.cut?.lot as Lot | undefined
    if (lot && room) {
      const nav = walkAt(lot, f.day)(room.level)
      const from = local(lot, last.x, last.y)
      // Backing out and turning around can leave Pepper off to one
      // side of the porch. The outdoor route sees a solid building.
      const onPorch = !room.level && Math.abs(last.z - lot.z) < .32 && room.contains(p.x, p.y, p.z) &&
        nav.floor.doors.some(door => door.outside && Math.abs(from.x - door.x) < door.width / 2 + 1.3 &&
          Math.abs(from.y - door.y) < 1.9)
      if (room.contains(last.x, last.y, last.z) || onPorch) {
        const route = nav.route(from, local(lot, p.x, p.y), 0.16)
        for (const q of route) steps.push({ ...worldPoint(lot, q.x, q.y), z: p.z })
        d.lost = !route.length
        return
      }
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

function settle(f: Flight, d: Pepper, dt: number) {
  coast(d, dt, (next) => !!d.paddle || clearStep(f, d, next))
}

function clearStep(f: Flight, d: Track, goal: Track) {
  const room = f.rooms
  const lot = room?.cut?.lot as Lot | undefined
  if (lot && room?.contains(d.x, d.y, d.z)) {
    const nav = walkAt(lot, f.day)(room.level)
    const to = local(lot, goal.x, goal.y)
    return nav.clear(to) && nav.direct(local(lot, d.x, d.y), to)
  }
  return openToDog(f, d, goal)
}

// When the pilot stops just inside, follow a little closer so Pepper
// can bring her hind legs through before settling by the door.
function followGap(f: Flight, d: Pepper, gap: number) {
  const p = f.pilot, lot = f.rooms?.cut?.lot as Lot | undefined
  if (!lot || f.rooms?.level || p.speed > .6 || f.carry) return gap
  const pilot = local(lot, p.x, p.y), dog = local(lot, d.x, d.y)
  for (const door of walkAt(lot, f.day)(0).floor.doors) {
    if (!door.outside || door.width >= 1.5 || Math.abs(door.x - pilot.x) > door.width / 2 + .5) continue
    const depth = (door.y - pilot.y) * Math.sign(door.y)
    if (depth > 1 && Math.abs(door.x - dog.x) < door.width / 2 + .3 && Math.abs(door.y - dog.y) < 1.4)
      return Math.min(gap, Math.max(.82, depth - .85))
  }
  return gap
}

// Watch the next couple of steps, including a sudden reversal by
// the pilot. On a jetty there's only room for a half step to the side.
function dodge(f: Flight, d: Pepper, x: number, y: number, vx: number, vy: number, speed: number) {
  if (speed < 0.35 || Math.abs(x) > 5.6 || Math.abs(y) > 5.6) return
  const dx = vx / speed,
    dy = vy / speed
  const along = dx * x + dy * y,
    side = dx * y - dy * x
  // At a sprint both bodies are closing the gap. Allow for her
  // braking distance so she can carve a bend instead of a right angle.
  const toward = Math.max(0, -d.vx * dx - d.vy * dy)
  const sprint = ease((toward - 4) / 5)
  const stopping = Math.min(0.24, toward / 46)
  const pass = side + stopping * (dx * d.vy - dy * d.vx)
  if (
    along <= 0 ||
    along > 1.05 + speed * 0.39 + toward * 0.47 ||
    Math.min(Math.abs(pass), Math.abs(side)) > 0.65 + 0.22 * sprint
  )
    return
  const sign = pass > 0 ? 1 : -1
  const lead = Math.min(0.55 * along, toward * stopping)
  // A pilot coming out of a turn can still be straightening up.
  // Give them at least a shoulder's width when there's space.
  const room = Math.max(0.905 + 0.49 * sprint, Math.abs(side) + 0.42)
  for (const reach of [room, 0.68])
    for (const off of [sign, -sign]) {
      const step = reach * off - side
      const next = { x: d.x - dy * step - dx * lead, y: d.y + dx * step - dy * lead, z: d.z }
      if (
        !clearStep(f, d, next) || occupiedStep(f, next) ||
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
function shareStairs(f: Flight, d: Pepper, dt: number) {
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
  const stair = walkAt(lot, f.day)(rooms.level).floor.stair
  if (!stair) return false
  const q = local(lot, d.x, d.y)
  if (Math.abs(q.x - stair.x) > stair.w / 2 || Math.abs(q.y) > stair.d / 2 + 0.81) return false
  const centre = worldPoint(lot, stair.x, q.y).x
  const side = Math.abs(d.x - centre) > 0.17 ? Math.sign(d.x - centre) : p.x > centre ? -1 : 1
  const target = centre + side * (stair.w / 2 - 0.196)
  if (ahead < 0 && Math.abs(d.x - centre) < 0.17) return false
  d.sit = Math.max(0, d.sit - 4.6 * dt)
  const gap = target - d.x
  const pace = Math.sign(gap) * Math.min(2.8, arrival(Math.abs(gap))) * (1 - d.sit)
  const step = limited((d.vx + limited(pace - d.vx, dt * 19)) * dt, Math.abs(gap))
  d.x += step
  d.vx = Math.abs(step) < 0.0001 ? 0 : step / dt
  d.vy = 0
  d.speed = Math.abs(d.vx)
  turnDog(d, 0, 4.9, dt)
  d.idle = 0
  d.trail.length = 0
  return true
}

function giveWay(f: Flight, d: Pepper, dt: number) {
  if (d.pet || d.trail[0]?.arc) return false
  if (d.sidestep && occupiedStep(f, d.sidestep)) d.sidestep = undefined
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
  const face = Math.atan2(p.y + p.vy * 0.34 - next.y, p.x + p.vx * 0.34 - next.x)
  trot(d, next, Math.min(7.8, arrival(distance(d, next))), dt, (at) => clearStep(f, d, at), face)
  if (distance(d, next) < 0.03) d.sidestep = undefined
  return true
}

// Read a bend a few strides ahead. Preserve exact stair treads, doors
// and takeoffs, and never cut across a fence or a parked vehicle.
function nextFootprint(f: Flight, d: Pepper) {
  const trail = d.trail
  if (trail.length < 2 || trail[0].passing || d.speed < 0.7 || f.rooms?.cut || d.lost) return trail[0]
  const reach = Math.min(1.15, 0.18 + d.speed * 0.156)
  let i = 0,
    length = distance(d, trail[0])
  while (length < reach && i + 1 < trail.length) {
    const next = trail[i + 1]
    if (next.arc || (Math.abs(next.z - d.z) > 0.13 && !f.ball?.chase && f.ball?.place !== 'mouth')) break
    length += distance(trail[i], next)
    i++
  }
  if (i && !((f.ball?.chase || d.visitUntil) && passesPilot(f, d, trail[i])) && openToDog(f, d, trail[i])) trail.splice(0, i)
  return trail[0]
}

function airTime(arc: number, dt: number) {
  return Math.ceil(jumpTime(0, arc) / dt) * dt
}

export function canCallPepper(f: Flight) {
  const d = f.pepper, p = f.pilot
  return !!d && !d.ride && !d.jump && !d.pet && !d.shake && !f.mine.inside &&
    !f.ball?.chase && !f.ball?.play && (p.travel.mode === 'ground' || p.travel.mode === 'swim') &&
    distance(d, p) <= whistleRange
}

// The whistle gets the longer routes Pepper already knows from fetch,
// including the ramp off a pier. Prefer a dry route if there is one.
export function callDog(f: Flight) {
  const d = f.pepper, p = f.pilot
  if (!d || f.time - (d.calledAt ?? -Infinity) < 1) return
  if (!canCallPepper(f)) {
    if (!d.ride && !p.feedback && distance(d, p) > whistleRange) {
      p.feedback = 'Pepper is too far away to hear you'
      p.messageUntil = f.time + 3
    }
    return
  }
  d.calledAt = f.time
  d.awake = true
  d.quiet = d.idle = 0
  d.interestSpot = undefined
  if (f.rooms?.cut) return
  const goal = spot(p)
  const wet = d.paddle || p.travel.mode === 'swim' || p.z <= waterLevel(p.x, p.y)
  let route = wet ? undefined : fetchPath(f, d, goal)
  // A long swim can leave the pilot more than a throw away. Try a
  // second leg a little inland on either side of the straight line.
  const gap = distance(d, p)
  if (!wet && !route && gap > 16 && gap < 58) {
    for (const offset of [0, 4, -4, 9, -9]) {
      const x = (d.x + p.x) / 2 - offset * (p.y - d.y) / gap
      const y = (d.y + p.y) / 2 + offset * (p.x - d.x) / gap
      const mid = { x, y, z: walkingHeight(x, y, d.z, f.parking, .18) }
      const first = fetchPath(f, d, mid)
      const last = first && fetchPath(f, mid, goal)
      if (first && last) {
        route = [...first, ...last]
        break
      }
    }
  }
  if (route) d.swim = undefined
  else {
    route = swimPath(f, d, goal)
    if (route) d.swim = { goal, check: f.time + .45 }
  }
  if (route) {
    d.sidestep = undefined
    d.trail = route
    d.lost = false
    d.woof = f.time + .51
  } else if (gap > 2 && !p.feedback) {
    p.feedback = wet ? 'Pepper can’t get through · Try a clearer stretch of bank' :
      'Pepper can’t get through · Try moving closer'
    p.messageUntil = f.time + 3
  }
}

// Take a short excursion only while both have stopped on clear ground.
// Movement, a job, a greeting or a throw immediately returns control to follow.
function potter(f: Flight, d: Pepper, dt: number) {
  const p = f.pilot, b = f.ball
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || p.speed > .08 || d.lost ||
      f.rooms?.cut || d.pet || d.paddle || d.soaked || f.carry || f.conversation || f.day?.invitation ||
      b?.play || b?.chase || b?.place === 'hand' || b?.place === 'flying' || d.trail[0]?.arc ||
      distance(p, d) > 3.8 || Math.abs(p.z - d.z) > .45 || (f.rpm > .12 && distance(f, d) < 8)) {
    d.quiet = 0
    d.interestSpot = undefined
    return false
  }
  if (!d.quiet && (d.idle < 1 || d.speed > .12)) return false
  const before = d.quiet
  d.quiet += dt
  const wait = [24, 32, 27][d.outing % 3]
  const age = d.quiet - wait
  if (age < 0) return false
  const kind = d.outing % 3
  if (age >= [5, 4, 16][kind]) {
    d.quiet = d.idle = 0
    d.outing++
    d.interestSpot = undefined
    return false
  }
  const start = before < wait
  if (start && kind === 1 && b?.place === 'ground' && distance(b, d) < 9 && distance(p, b) > 2 &&
      !f.day?.jobs.some(j => j.rescue && !j.paid && !j.offer) && openToDog(f, d, { ...b, z: b.z - ballRadius })) {
    b.chase = { time: 0, target: spot(b), rethink: 0, scoop: 0, home: [spot(d), spot(p)] }
    d.trail.length = 0
    d.quiet = 0
    d.outing++
    return true
  }
  if (start && !kind && b?.place !== 'mouth') {
    const away = Math.atan2(d.y - p.y, d.x - p.x)
    for (const angle of [1.4, -1.4, .6, -.6]) {
      const x = d.x + 1.58 * Math.cos(away + angle), y = d.y + 1.58 * Math.sin(away + angle)
      const mark = { x, y, z: walkingHeight(x, y, d.z, f.parking, .18) }
      if (Math.abs(mark.z - d.z) < .25 && distance(p, mark) < 3.5 && openToDog(f, d, mark) &&
          openToDog(f, mark, p) && !f.staff.some(a => distance(a, mark) < 1)) {
        d.interestSpot = mark
        d.trail.length = 0
        break
      }
    }
  }
  const mark = d.interestSpot
  const sniff = !kind && b?.place !== 'mouth'
  if (sniff) d.sniff = Math.min(1, d.sniff + dt * 6)
  if (mark && distance(d, mark) > .09 && age < 3)
    trot(d, mark, Math.min(1.1, arrival(distance(d, mark))), dt, at => clearStep(f, d, at))
  else settle(f, d, dt)
  const rest = kind === 2 && b?.place !== 'mouth'
  if (!sniff) {
    const friend = kind === 1 && f.staff.find(a => f.memories?.[a.profile.id]?.met &&
      !a.trip?.inside && !a.trip?.driving && distance(d, a) < 7)
    const watch = friend || (kind === 1 && distance(d, f.truck) < 10 ? f.truck : p)
    turnDog(d, delta(Math.atan2(watch.y - d.y, watch.x - d.x), d.yaw), 3, dt)
    if (start && kind === 1) d.woof = f.time
  }
  d.sit = Math.max(0, Math.min(1, d.sit + (sniff ? -3 : 2) * dt))
  d.nap = Math.max(0, Math.min(1, d.nap + (rest ? .8 : -2) * dt))
  attention(d, dt, .45 * Math.sin(age * (sniff ? 6 : 2)), rest ? .12 : 1.2, sniff ? -1 : .4)
  return true
}

function follow(f: Flight, d: Pepper, dt: number) {
  const p = f.pilot
  const gap = distance(d, p)
  const trail = d.trail
  const facing = Math.atan2(p.y - d.y, p.x - d.x)
  if (d.shake) {
    // Finish the last wet step and brace on the bank. Keep the return
    // route intact, even when it starts with a jump back over a fence.
    settle(f, d, dt)
    d.idle = 0
    turnDog(d, 0, 4, dt)
    attention(d, dt, 0, 0.58, -0.32)
    d.shake = d.shake + dt < 1.14 ? d.shake + dt : 0
    return
  }
  if (f.ball?.play?.kind === 'take' && f.ball.place === 'mouth') {
    d.trail.length = 0
    d.sidestep = undefined
    settle(f, d, dt)
    const turn = delta(facing, d.yaw)
    turnDog(d, turn, 6.4, dt)
    attention(d, dt, turn, 1.4)
    d.sit = Math.min(1, d.sit + dt * 3.5)
    return
  }
  if (!d.awake) {
    d.nap = 1 - ease((f.time - 0.38) / 1.12)
    d.tilt = 0.245 * ease((f.time - 1.57) / 0.45) * ease((3.56 - f.time) / 0.68)
    if (f.time < wakeTime || (p.mode === 'walking' && p.speed < 0.3 && !d.pet)) {
      attention(d, dt, delta(facing, d.yaw), ease((f.time - 0.78) / 1.18))
      return
    }
    d.awake = true
  }
  if (d.swim && trail.length === 1) {
    // Keep up with a swimmer and follow them back out, even after a
    // turn in midstream. Hold beside them until they start moving.
    if (f.time >= d.swim.check && distance(p, d.swim.goal) > .45) {
      const path = swimPath(f, d, p)
      if (path) {
        trail.splice(0, 1, ...path)
        d.swim.goal = spot(p)
      }
      d.swim.check = f.time + .45
    }
    const mark = trail[0]
    const left = distance(d, mark)
    if (left < .09 && !d.paddle) {
      d.swim = undefined
      trail.length = 0
      const home = fetchPath(f, d, spot(p))
      if (home) trail.push(...home)
      if (d.soaked) {
        d.shake = dt
        d.soaked = false
      }
    } else {
      const stop = mark.z <= waterLevel(mark.x, mark.y) ? 1.1 : 0
      const pace = Math.min(2.88 - .78 * d.paddle, arrival(Math.max(0, left - stop)))
      if (pace) trot(d, mark, pace, dt, () => false)
      else settle(f, d, dt)
      attention(d, dt, delta(facing, d.yaw), 1)
    }
    return
  }
  const leading = !d.swim && visitShore(f, d)
  const chasing = !!d.swim || leading || chaseBall(f, d, dt)
  const ball = f.ball
  const mouth = ball?.place === 'mouth'
  if (!chasing && !mouth && playAlong(f, d, dt, clearStep)) {
    d.quiet = 0
    d.interestSpot = undefined
    return
  }
  d.hello = undefined
  const incoming = (p.x - d.x) * p.vx + (p.y - d.y) * p.vy < -0.02
  if (
    !chasing &&
    !d.pet &&
    gap < 3.1 &&
    incoming &&
    !trail[0]?.arc &&
    Math.abs(p.z - d.z) < 0.55 &&
    clearStep(f, d, p)
  ) {
    trail.length = 0
    attention(d, dt, delta(facing, d.yaw), 0.96)
    if (!giveWay(f, d, dt)) {
      settle(f, d, dt)
      turnDog(d, delta(facing, d.yaw), 5.1, dt)
      d.sit = Math.max(0, d.sit - 2.9 * dt)
    }
    return
  }
  if (!chasing && giveWay(f, d, dt)) return
  if (!chasing && potter(f, d, dt)) return
  // With the ball right beside a rail there's no run-up for the
  // turn. Raise the muzzle and line up both shoulders before leaping.
  if (mouth && trail[1]?.arc && d.speed < 1 && distance(d, trail[0]) < 0.56) {
    const landing = trail[1]
    const turn = delta(Math.atan2(landing.y - d.y, landing.x - d.x), d.yaw)
    if (Math.abs(turn) > Math.PI / 3 || ball.lift > 0.05) {
      settle(f, d, dt)
      turnDog(d, turn, 6.6, dt)
      attention(d, dt, turn, 1.4)
      return
    }
  }
  // Clear a reversal promptly. If the pilot retraces the last few
  // steps, there is no reason to run to the end of the old path.
  while (trail.length && !trail[0].arc) {
    // A takeoff mark can lie between two ticks of a running stride.
    // Leave on the last footfall instead of braking for half a step.
    const reach = trail[1]?.arc ? Math.max(footprintRadius, (d.speed + 14 * dt) * dt) : footprintRadius
    const next = trail[1]
    const gap = distance(d, trail[0])
    if (gap > reach) {
      // On an oblique run-up the last paw can be alongside the mark.
      // Start across the rail instead of doubling back to its centre.
      if (!next?.arc || gap > 0.34) break
      const u = next.x - trail[0].x,
        v = next.y - trail[0].y
      if ((trail[0].x - d.x) * u + (trail[0].y - d.y) * v > reach * Math.hypot(u, v)) break
    }
    trail.shift()
  }
  if (!chasing && gap < 1.15 && Math.abs(p.z - d.z) < 0.38 && (!trail.length || clearStep(f, d, p))) {
    trail.length = 0
    d.lost = false
  }
  if (!chasing) remember(f, d, dt)
  if (trail[0]?.arc) {
    const to = trail[0]
    d.jump = { from: spot(d), to, time: 0, duration: airTime(to.arc!, dt) }
    return
  }
  const close = gap < 3.8 && Math.abs(p.z - d.z) < 1.35
  const owner = close || d.pet > 0
  const other = f.dog
  const hello =
    !mouth &&
    other &&
    d.idle < 3 &&
    !d.pet &&
    !other.paw &&
    Math.abs(other.z - d.z) < 1 &&
    distance(other, d) < 2.42
  // Once Jason joins the group, follow Val's camera with everyone
  // else. Only turn after catching up. Never move a distant dog here.
  const ceremony = f.day?.shift?.ceremony
  const posing = ceremony?.photo && !ceremony.mingling && !f.day?.shift?.alarm && !d.pet &&
    close && Math.hypot(p.x - weddingGap.x, p.y - weddingGap.y) < 1.12
  const look = posing ? Math.atan2(camera.y - d.y, camera.x - d.x) :
    hello ? Math.atan2(other.y - d.y, other.x - d.x) : facing
  if (!chasing)
    attention(
      d,
      dt,
      hello || owner ? delta(look, d.yaw) : 0.17 * Math.sin(f.time * 2.4),
      d.pet || hello || mouth ? 1.4 : owner ? 0.92 : 0.16,
      hello ? -0.22 : undefined,
    )
  const near = (mouth ? 0.965 : 1.22) + (f.carry ? 0.62 : 0)
  const room = f.rooms?.showing?.lot
  const match = !!room && f.rooms?.contains(d.x, d.y, d.z)
  const side = d.pet && d.sidestep
  const following = close && !chasing && !d.pet ? followGap(f, d, near) : near
  const goal = d.pet ? (side ? 0 : 0.93) : following
  let length = 0,
    approach = Infinity,
    launch = 0,
    bend = Infinity
  for (let i = 0; i < trail.length; i++) {
    const arc = trail[i].arc
    const a = i ? trail[i - 1] : d,
      b = trail[i],
      c = trail[i + 1]
    const step = distance(a, b)
    if (arc && approach === Infinity) {
      launch = step / airTime(arc, dt)
      approach = arrival(length - footprintRadius, launch)
    }
    length += step
    // A fetch uses long, straight runs. Brake before a tight bend
    // around a post or the end of a fence, on both legs of the trip.
    if ((chasing || mouth) && c && !arc && !c.arc && length < 7) {
      const cosine =
        ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / Math.max(0.001, step * distance(b, c))
      const corner = 1.92 + 5.2 * ease((cosine - 0.48) / 0.52)
      bend = Math.min(bend, arrival(length - 0.65, corner))
    }
  }
  if (chasing) {
    const b = f.ball!
    const face = leading || d.swim ? facing : Math.atan2(b.y - d.y, b.x - d.x)
    const mark = d.swim ? trail[0] : nextFootprint(f, d)
    if (mark) {
      let pace = Math.min(leading ? 5.7 : 10.7, approach, bend, Math.max(launch, arrival(length)))
      const last = trail.length === 1
      if (d.swim || b.chase?.shore) {
        if (last) pace = Math.min(pace, 2.88 - 0.78 * d.paddle)
        else if (trail.length === 2) pace = Math.min(pace, arrival(distance(d, mark), 3.44))
      }
      if (!d.swim && last && b.place === 'flying') {
        // Match the rolling ball's pace as it reaches the end of its
        // bounce. Running straight to its future stop would overtake it.
        const x = b.x - d.x,
          y = b.y - d.y
        const speed = (x * b.vx + y * b.vy) / Math.max(0.1, Math.hypot(x, y))
        pace = Math.min(pace, arrival(distance(d, b) - 0.433, Math.max(0, speed)))
        if (distance(d, b) < 0.33 && speed < 0.32) pace = arrival(length)
      }
      trot(
        d,
        mark,
        pace,
        dt,
        (at) => !!d.paddle || clearStep(f, d, at),
        !d.swim && last && !mouth && !b.chase?.returning ? face : undefined,
      )
    } else {
      settle(f, d, dt)
      turnDog(d, delta(face, d.yaw), 6.7, dt)
      if (leading) {
        d.sit = Math.min(1, d.sit + 2.7 * dt)
        attention(d, dt, delta(face, d.yaw), 1.32)
      }
    }
    return
  }
  if (!d.lost && p.mode === 'walking' && p.travel.mode === 'ground') length += distance(trail.at(-1) ?? d, p)
  if (p.travel.mode === 'vault' && Number.isFinite(approach)) length = Math.max(gap, near + 0.15)
  const walk = length > goal + (d.speed > 0.12 ? 0.012 : 0.24)
  if (walk && !d.pet) passPeople(f, d, clearStep)
  const move = d.pet ? side || p : walk && nextFootprint(f, d)
  const reach = side ? distance(d, side) : gap
  if (move && (d.pet ? reach > goal + 0.026 : walk)) {
    d.idle = 0
    const remaining = (d.pet ? reach : length) - goal
    const speed = d.lost ? 0 : p.speed
    const pace = d.pet ? 2.7 : Math.min(12.4, speed * 0.78 + remaining * (3.35 + 4 * ease(1 - speed)))
    let brake = Math.min(approach, Math.max(launch, arrival(remaining)))
    if ('passing' in move && move.passing) brake = Math.min(brake, 3.3, arrival(distance(d, move), 1.25))
    if (!d.pet && trail.length === 1 && (p.travel.mode !== 'ground' || d.lost))
      brake = Math.min(brake, arrival(distance(d, move)))
    trot(
      d,
      move,
      Math.min(brake, bend, Math.max(pace, launch)),
      dt,
      (next) => clearStep(f, d, next),
      d.pet ? facing : undefined,
    )
  } else {
    settle(f, d, dt)
    d.idle += dt
    if (owner && (gap > 0.43 || d.pet)) {
      const turn = delta(posing ? look : facing + (hello && d.idle < 1.78 ? 0.48 * delta(look, facing) : 0), d.yaw)
      if (Math.abs(turn) > 0.83) d.sit = Math.max(0, d.sit - dt * 3.4)
      turnDog(d, turn, d.pet ? 6.5 : 4.9, dt)
    } else turnDog(d, 0, 4.9, dt)
    const rest = (d.idle > (mouth ? 0.21 : 0.87) || d.pet) && !p.tread?.(d.x, d.y)
    d.sit = Math.max(0, Math.min(1, d.sit + dt * (rest ? 2.23 : -2.6)))
    const home = match && room === homeLot(f.day)
    const nap = home && d.idle > 19 && !d.pet && !mouth
    d.nap = Math.max(0, Math.min(1, d.nap + (nap ? 0.65 : -2) * dt))
  }
  const curious =
    d.sit *
    (d.pet ? 0.24 + 0.116 * Math.sin(d.pet * 6) : 0.28 * ease(Math.sin(f.time * 1.23) - 0.14)) *
    (1 - d.nap)
  d.tilt += (curious - d.tilt) * Math.min(1, dt * 6)
}

export function updatePepper(f: Flight, dt: number) {
  const d = f.pepper
  if (!d || f.crash || f.mine.inside) return
  d.sniff = Math.max(0, d.sniff - dt * 3)
  if (d.quiet && (f.pilot.speed > .08 || f.pilot.mode !== 'walking' || f.ball?.chase || d.ride)) {
    d.quiet = 0
    d.interestSpot = undefined
  }
  const x = d.x,
    y = d.y,
    yaw = d.yaw
  if (d.jump) {
    if (!f.ball?.chase) remember(f, d, dt)
  } else if (!rideAlong(f, d, dt)) {
    follow(f, d, dt)
    skirtPeople(f, d, dt, clearStep)
  } else d.hello = undefined
  const bound = d.jump
  if (bound) {
    const { from, to, duration } = bound
    bound.time += dt
    const t = bound.time + 1e-8 >= duration ? 1 : bound.time / duration
    const h = 4 * t * (1 - t)
    d.x = from.x + (to.x - from.x) * t
    d.y = from.y + (to.y - from.y) * t
    d.z = from.z + (to.z - from.z) * t + jumpHeight(duration, t)
    d.vx = (to.x - from.x) / duration
    d.vy = (to.y - from.y) / duration
    d.speed = Math.hypot(d.vx, d.vy)
    if (bound.time >= duration / 2 && bound.time - dt < duration / 2) leadWithForepaw(d, dt)
    turnDog(d, delta(Math.atan2(d.vy, d.vx), d.yaw), 6.5, dt)
    d.leap = h
    d.grade = 0.53 * Math.sin(2 * Math.PI * t)
    d.sit = 0
    if (t >= 1) {
      d.jump = undefined
      d.trail.shift()
    }
  } else if (!waterContact(f, d)) {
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
  if ((d.ride && d.ride.stage !== 'approach') || d.hello?.phase === 'bound') d.footfalls = undefined
  else pawContacts(d, x, y, yaw, dt)
}

export function canPetPepper(f: Flight) {
  const p = f.pilot,
    d = f.pepper
  if (
    !d ||
    f.ball?.chase ||
    f.ball?.play ||
    f.ball?.place === 'mouth' ||
    f.ball?.place === 'hand' ||
    f.time < wakeTime ||
    d.hello?.phase === 'bound' ||
    d.pet ||
    d.swim ||
    d.shake ||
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
      walkAt(lot, f.day)(f.rooms.level).direct(local(lot, p.x, p.y), local(lot, d.x, d.y))
    )
  return openToDog(f, p, d)
}

// Come in beside the pilot's knee. From behind the pilot's shoulders
// this keeps both faces in view. Keep room for her tail when she sits.
function greetingSpot(f: Flight, d: Pepper) {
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
export function greetPepper(f: Flight, input: Controls, use: boolean, dt: number) {
  const d = f.pepper
  if (!d) return false
  const p = f.pilot
  const move = input.walk
  if (!d.pet) {
    if (!use || !canPetPepper(f)) return false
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
  const d = f.pepper
  if (!d?.pet) return
  const t = d.pet,
    down = ease((t - 0.18) / 0.71) * ease((2.77 - t) / 0.67)
  const reach = distance(d, f.pilot) - 0.253 * aussieScale,
    floor = d.z - f.pilot.z,
    pat = Math.sin(t * 10)
  pose.hips = 0.956 - 0.442 * down
  pose.hipX = 0.065 * down
  pose.duck = 0.79 * down + 0.35 * Math.sin(down * Math.PI)
  pose.look = -0.65 * down
  pose.kneeOut = 0.15 * down
  pose.twist = 0.091 * down * pat
  pose.gripWeight = () => down
  pose.hand = (side) =>
    side > 0
      ? [
          reach + 0.069 * aussieScale * pat,
          0.047 * aussieScale,
          floor + aussieScale * (0.892 + 0.016 * pat) + 0.76 * (1 - down),
        ]
      : [reach - 0.099 * aussieScale, -0.145 * aussieScale, floor + 0.611 * aussieScale + 0.48 * (1 - down)]
  const lot = f.rooms?.cut?.lot as Lot | undefined
  const p = f.pilot
  const back =
    lot &&
    !walkAt(lot, f.day)(f.rooms!.level).clear(local(lot, p.x - 0.61 * Math.cos(p.yaw), p.y - 0.61 * Math.sin(p.yaw)))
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
