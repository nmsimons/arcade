import type { Flight } from './flight.ts'
import type { Pepper } from './pepper.ts'
import { ballRadius, type Ball } from './ball.ts'
import { attention, delta, distance, limited } from './dogMotion.ts'
import { openToDog, reconnect, type Track } from './dogPath.ts'
import { pierAt, skiff, streamBed, underBridge, walkingHeight } from './valley.ts'
import { moorings, waterLevel } from './lake.ts'
import { bridge } from './roadSurvey.ts'
import { ease } from './gait.ts'
import { activeCall } from './daybook.ts'

const boats = [skiff, ...moorings]

// Follow the bottom while wading. Float with the shoulders just above
// the water as soon as her paws can no longer reach the bed.
function waterFooting(x: number, y: number) {
  return Math.max(waterLevel(x, y) - 0.278, streamBed(x, y))
}

function blockedChannel(x: number, y: number) {
  return underBridge(x, y, 0.25) || pierAt(x, y, 0.34) ||
    boats.some(boat => Math.abs(boat.x - x) < boat.w + 0.24 && Math.abs(boat.y - y) < boat.d + 0.24)
}

export const whistleRange = 100

// A whistle can end in midstream or beyond the opposite bank. Walk
// to the water's edge, paddle one clear channel and walk on from there.
export function swimPath(f: Flight, d: Pepper, goal: Track) {
  const gap = distance(d, goal)
  if (gap > whistleRange || gap < .01) return
  const count = Math.ceil(gap / .22)
  let start: Track | undefined, end: Track | undefined, previous: Track = d
  for (let i = 0; i <= count; i++) {
    const x = d.x + (goal.x - d.x) * i / count, y = d.y + (goal.y - d.y) * i / count
    const z = waterFooting(x, y)
    const wet = z < waterLevel(x, y) + .12
    if (wet && !start) start = previous
    if (start) {
      if (Math.abs(z - previous.z) > .28 || blockedChannel(x, y)) return
      if (!wet || i === count) {
        end = { x, y, z }
        break
      }
    }
    previous = { x, y, z }
  }
  if (!start || !end || blockedChannel(start.x, start.y)) return
  const approach = start === d ? [] : fetchPath(f, d, start)
  if (!approach || (distance(end, goal) > .1 && !fetchPath(f, end, goal))) return
  return [...approach, end]
}

// Work backwards from the floating ball to a bank she can reach,
// then use the same channel home.
function fromShore(f: Flight, d: Pepper, b: Ball, target: Track) {
  const heading = Math.atan2(d.y - target.y, d.x - target.x)
  const pier = pierAt(d.x, d.y)
  const reach = pier ? 26 + Math.abs(pier.end - pier.shore) : 26
  // If the pilot is close to the water, turn back to dry footing
  // before reaching his boots, even on a broad shallow beach.
  const bank = pier ? 0.8 : Math.min(0.965, Math.max(0.15, f.pilot.z - waterLevel(f.pilot.x, f.pilot.y) - 0.15))
  for (const offset of [0, 0.23, -0.23, 0.48, -0.48, 0.89, -0.89, 1.34, -1.34]) {
    const c = Math.cos(heading + offset),
      s = Math.sin(heading + offset)
    const at = (r: number) => {
      const x = target.x + r * c,
        y = target.y + r * s
      return { x, y, z: waterFooting(x, y) }
    }
    const mouth = at(0.407)
    let prev = mouth.z
    for (let r = 0.42; r < reach; r += 0.26) {
      const shore = at(r)
      const { x, y, z } = shore
      if (Math.abs(z - prev) > 0.28 || blockedChannel(x, y)) break
      if (z > waterLevel(x, y) + bank) {
        if (Math.abs(walkingHeight(x, y, z, f.parking) - z) > 0.22) break
        if (distance(f.pilot, shore) < 0.94 || passesPilot(f, shore, mouth)) break
        const path = fetchPath(f, d, shore)
        if (!path) break
        b.chase!.shore = shore
        return [...roundPilot(f, d, shore, path), mouth]
      }
      prev = z
    }
  }
}

export function waterContact(f: Flight, d: Pepper) {
  const b = f.ball
  if ((!b?.chase?.shore && !d.swim) || d.trail.length > 1 || d.ride || d.jump) {
    d.paddle = 0
    return false
  }
  const level = waterLevel(d.x, d.y)
  d.z = waterFooting(d.x, d.y)
  const u = 0.19 * Math.cos(d.yaw),
    v = 0.19 * Math.sin(d.yaw)
  d.grade = limited((waterFooting(d.x + u, d.y + v) - waterFooting(d.x - u, d.y - v)) / 0.38, 0.55)
  d.paddle = ease((level - d.z) / 0.27)
  if (d.paddle > 0.42) d.soaked = true
  if (b && d.paddle && (!b.ripples.length || b.ripples.at(-1)!.age > 0.213)) {
    b.ripples.push({ x: d.x, y: d.y, angle: d.yaw, age: 0, strength: d.paddle * 0.71, kind: 'step' })
  }
  return true
}

export function fetchPath(f: Flight, a: Track, b: Track) {
  // Come ashore at the foot of a jetty. Running to the nearest
  // point on the decking would put her through the timber piles.
  const start = pierAt(a.x, a.y),
    finish = pierAt(b.x, b.y)
  const dock = start ?? finish
  if (dock && start !== finish) {
    const lip = { x: (dock.left + dock.right) / 2, y: dock.shore, z: dock.height }
    const out = reconnect(f, a, lip, false, 7.1)
    const home = out && reconnect(f, lip, b, false, 7.1)
    if (out && home) return [...out, ...home]
  }
  const direct = reconnect(f, a, b, true, 7.1)
  if (direct || underBridge(a.x, a.y) === underBridge(b.x, b.y)) return direct
  // Enter and leave the bridge by the approach. The nearest point
  // sideways on the deck has a railing and a drop into the river.
  const side = (a.y + b.y) / 2 > bridge.y ? 1 : -1
  const end = { x: bridge.x, y: bridge.y + (side * bridge.length) / 2, z: bridge.height }
  const first = reconnect(f, a, end),
    last = first && reconnect(f, end, b)
  if (first && last) return [...first, ...last]
}

// Her muzzle reaches the ball a little under half a metre ahead of
// her feet. Try the two shoulders as well when it rolls up to a wall.
function intercept(f: Flight, d: Pepper, b: Ball): Track[] | undefined {
  const target = b.place === 'ground' ? b : b.chase!.target
  const { x, y } = target
  if (target.z <= waterLevel(x, y) + 0.06) return fromShore(f, d, b, target)
  const heading = Math.atan2(y - d.y, x - d.x)
  for (const around of [0, 0.73, -0.73, 1.45, -1.45, Math.PI]) {
    const u = x - 0.413 * Math.cos(heading + around),
      v = y - 0.413 * Math.sin(heading + around)
    const z = walkingHeight(u, v, d.z, f.parking, 0.16)
    if (z <= waterLevel(u, v) + 0.02 || Math.abs(z - d.z) > 1.5 || Math.abs(target.z - z - ballRadius) > 0.119)
      continue
    const aim = { x: u, y: v, z }
    if (distance(aim, f.pilot) < 0.608) continue
    const route = fetchPath(f, d, aim)
    if (!route) continue
    return roundPilot(f, d, aim, route)
  }
}

// A throw often starts with Pepper just behind the pilot. Keep the
// first two strides clear of their legs without a full road search.
export function passesPilot(f: Flight, d: Track, q: Track) {
  const p = f.pilot,
    x = q.x - d.x,
    y = q.y - d.y
  if (Math.abs(d.z - p.z) > 0.6) return false
  const near = Math.min(0.75, distance(p, d) - 0.01, distance(p, q) - 0.01)
  const t = Math.max(0, Math.min(1, ((p.x - d.x) * x + (p.y - d.y) * y) / Math.max(0.001, x * x + y * y)))
  return Math.hypot(p.x - d.x - x * t, p.y - d.y - y * t) < near
}
// Replan to the original aim. The last step may be a landing with
// a jump attached to it, which only belongs to the previous route.
function roundPilot(f: Flight, d: Pepper, target: Track, route: Track[]): Track[] {
  const p = f.pilot
  const gap = distance(d, p),
    len = distance(d, target)
  if (gap > 2.7 || len < 0.2 || Math.abs(p.z - d.z) > 0.6) return route
  const first = route[0],
    reach = distance(d, first)
  if (!passesPilot(f, d, first) || reach < 0.15) return route
  const c = (first.x - d.x) / reach,
    s = (first.y - d.y) / reach
  const side = (p.x - d.x) * s - (p.y - d.y) * c
  const sign = side < 0 ? -1 : 1
  for (const r of [sign, -sign])
    for (const back of [0, 0.45, -0.42]) {
      const turn = { x: p.x - 1.18 * s * r - c * back, y: p.y + 1.18 * c * r - s * back, z: p.z }
      if (!openToDog(f, d, turn) || passesPilot(f, d, turn)) continue
      const path = reconnect(f, turn, target, true, 6.4)
      if (path && !passesPilot(f, turn, path[0])) return [turn, ...path]
    }
  return route
}

// The familiar place is where she actually came out of the water. A
// missed throw, the boarding toss and a swim without the ball don't count.
function rememberShore(f: Flight, { x, y, z }: Track) {
  const day = f.day
  if (!day?.shift) return
  const last = day.shift.beach ?? day.morning.season?.keepsakes?.beach
  const fetches = last && distance(last, { x, y, z }) < 16 ? Math.min(3, last.fetches + 1) : 1
  day.shift.beach = { x, y, z, fetches }
}

// Once on a later visit, run ahead with the ball and wait for a throw.
// Use the ordinary fetch path and give up the instant the pilot needs
// her back. No detour to the water on a rescue or an empty-handed walk.
export function visitShore(f: Flight, d: Pepper) {
  const day = f.day, p = f.pilot
  const bank = day?.morning.season?.keepsakes?.beach
  if (!day || bank?.fetches !== 3 || d.visitUntil === 0) return false
  const range = distance(p, bank)
  const available = f.ball?.place === 'mouth' && !f.ball.play && !f.ball.chase &&
    !f.carry && !d.ride && !d.pet && !p.rappel && p.mode === 'walking' && p.travel.mode === 'ground' &&
    !f.rooms?.cut && range < 14 && !activeCall(day)
  if (d.visitUntil !== undefined) {
    if (available && f.time < d.visitUntil && range > 1.1) return true
    d.visitUntil = 0
    d.trail.length = 0
    return false
  }
  if (!available || f.time < (d.tryShore ?? 0) || range < 3 || range > 10 || distance(d, p) > 3 ||
      (bank.x - p.x)*Math.cos(p.yaw) + (bank.y - p.y)*Math.sin(p.yaw) < range * .55) return false
  d.tryShore = f.time + .75
  const path = fetchPath(f, d, bank)
  if (!path?.length || path.some(mark => mark.arc)) return false
  const clear = roundPilot(f, d, bank, path)
  if (clear.some(mark => mark.arc) || passesPilot(f, d, clear[0])) return false
  d.visitUntil = f.time + 6
  d.lost = false
  d.trail.splice(0, d.trail.length, ...clear)
  return true
}

// A low porch or a bend round a building can hide the return path
// from the pickup point. Remember the outward turns as a fallback.
function bringBack(f: Flight, d: Pepper, chase: NonNullable<Ball['chase']>) {
  const p = f.pilot
  const pilot = { x: p.x, y: p.y, z: p.z }
  d.trail.length = 0
  const direct = fetchPath(f, d, pilot)
  if (direct) {
    d.trail.push(...direct)
    return
  }
  // A ball can roll under the bottom rail. If she has her nose
  // against it, take a few steps back to make room for the jump.
  const gap = distance(d, pilot)
  if (gap > 1.3 && gap < 24) {
    for (const run of [1.94, 0.92]) {
      const back = { x: d.x + (run * (d.x - p.x)) / gap, y: d.y + (run * (d.y - p.y)) / gap, z: d.z }
      back.z = walkingHeight(back.x, back.y, d.z, f.parking, 0.18)
      const jump = openToDog(f, d, back) && reconnect(f, back, pilot, true, 7.1)
      if (jump && jump.some((q) => q.arc)) {
        d.trail.push(back, ...jump)
        return
      }
    }
  }
  for (const step of chase.home ?? []) {
    const from = d.trail.at(-1) ?? d
    if (distance(from, step) < 0.1) continue
    const leg = fetchPath(f, from, step)
    if (!leg) continue
    d.trail.push(...leg)
    const end = fetchPath(f, step, pilot)
    if (end) {
      d.trail.push(...end)
      break
    }
  }
}

// A ball up on a roof or wedged under a vehicle still gets a look.
// Check the nearest clear ground once. Never warp her up to it.
function investigate(f: Flight, d: Pepper, b: Ball) {
  const a = Math.atan2(d.y - b.y, d.x - b.x)
  for (const offset of [0, 0.71, -0.71]) {
    for (let r = 1; r < Math.min(distance(d, b) - 0.24, 6); r += 0.65) {
      const x = b.x + r * Math.cos(a + offset),
        y = b.y + r * Math.sin(a + offset)
      const to = { x, y, z: walkingHeight(x, y, d.z, f.parking, 0.18) }
      if (Math.abs(to.z - d.z) > 0.65 || !openToDog(f, d, to)) continue
      return roundPilot(f, d, to, [to])
    }
  }
}

// Re-use the follower's waypoints, paw contacts and fence jumps. A
// decision lasts several strides. Never steer halfway through a leap.
export function chaseBall(f: Flight, d: Pepper, dt: number) {
  const b = f.ball,
    chase = b?.chase
  if (!b || !chase) return false
  const p = f.pilot
  chase.time += dt
  if (chase.shore && (b.place === 'mouth' || chase.returning)) {
    if (distance(d, chase.shore) > 0.093 && !d.ride) {
      attention(d, dt, 0, 1, 0.62)
      return true
    }
    if (b.place === 'mouth' && !chase.boarding) rememberShore(f, chase.shore)
    b.chase = undefined
    bringBack(f, d, chase)
    if (d.soaked && !d.ride) {
      d.soaked = false
      d.shake = dt
      return true
    }
    return false
  }
  if (d.ride || (!chase.shore && p.mode !== 'walking')) {
    b.chase = undefined
    d.trail.length = 0
    d.lost = false
    return false
  }
  const gap = distance(d, b)
  if (b.place === 'ground') {
    // A trip via the end of a long jetty can easily take longer than
    // a short chase. Time stalled attempts, not successful swimming.
    if (chase.nearest === undefined || gap < chase.nearest - 0.16) {
      chase.nearest = gap
      chase.lastGain = chase.time
    }
    if (!chase.shore && distance(b, chase.target) > 0.33) {
      chase.target = { x: b.x, y: b.y, z: b.z }
      chase.rethink = 0
      d.trail.length = 0
    }
    if (chase.time > 90 || (!d.trail.length && chase.time - (chase.lastGain ?? 0) > 6.5)) {
      if (chase.shore && d.trail.length <= 1) {
        chase.returning = true
        chase.scoop = 0
        d.trail = [chase.shore]
        return true
      }
      b.chase = undefined
      bringBack(f, d, chase)
      return false
    }
  }
  const facing = Math.atan2(b.y - d.y, b.x - d.x)
  const turn = delta(facing, d.yaw)
  const high = b.z - d.z
  const low = high > (chase.shore ? -0.25 : -0.116) && high < (chase.shore ? 0.42 : 0.194)
  const close = low && gap > 0.327 && gap < 0.494
  const reachable = close && Math.abs(turn) < 0.25
  attention(d, dt, turn, 1.48, Math.max(-1, Math.min(1, (high - 0.5) / Math.max(gap, 0.4))))
  d.idle = 0
  d.tilt *= 1 - dt * 7
  if (b.place === 'ground' && close) d.trail.length = 0
  if (reachable && d.speed < 2.98 && Math.hypot(b.vx, b.vy) < 2.1 && Math.hypot(b.vx - d.vx, b.vy - d.vy) < 1.33) {
    chase.scoop += dt
    if (chase.scoop >= 0.18) {
      b.place = 'mouth'
      b.vx = b.vy = b.vz = 0
      b.lift = 0.21
      d.trail.length = 0
      if (chase.shore) {
        chase.scoop = 0
        d.trail.push(chase.shore)
        return true
      }
      b.chase = undefined
      bringBack(f, d, chase)
      return false
    }
    return true
  } else chase.scoop = Math.max(0, chase.scoop - dt)
  chase.rethink -= dt
  if (chase.rethink <= 0 && !d.trail.length && !close) {
    let route = intercept(f, d, b)
    if (!route && b.place === 'ground' && !chase.shore && !chase.checked) {
      chase.checked = true
      route = investigate(f, d, b)
    }
    if (route) {
      d.trail.push(...route)
      // A second route may go around a building after the first
      // approach comes up short. Remember those corners as well.
      if (chase.home && chase.home.length < 24) {
        for (const q of [d, ...route.slice(0, -1)]) {
          if (!chase.home.length || distance(chase.home[0], q) > 0.55)
            chase.home.unshift({ x: q.x, y: q.y, z: q.z })
        }
      }
    }
    chase.rethink = route ? 0.46 : chase.checked ? 0.91 : 0.23
  }
  return true
}
