import { ease } from './gait.ts'
import { cableStops, dockedSpan, fairleadTip } from './ropeGuard.ts'

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export function ropeArc() {
  return {
    away: 0,
    lateral: 0,
    outward: 0,
    across: 0,
    rise: 0,
    pitch: 0,
    bank: 0,
    speed: 0,
    sideways: 0,
    lift: 0,
    held: false,
    drum: 0,
    tuck: 0,
    lean: 0,
    shift: 0,
    buffer: 0,
    charge: 0,
    kick: 0,
    impact: 0,
    press: 0,
    load: 0,
  }
}
export type RopeArc = ReturnType<typeof ropeArc>

const acrossSpan = (length: number, lateral: number) => Math.sqrt(Math.max(.01, length ** 2 - lateral ** 2))

// Project onto the cross section of the aircraft. As the cable lays
// onto the step and then the runner, the remaining pendulum gets
// shorter. Keep the same speed through the change of pivot.
function loadedRun(a: RopeArc, length: number) {
  const span = acrossSpan(length, a.lateral)
  let free = span, pivot = 0, drop = 0
  for (const edge of cableStops) {
    const x = fairleadTip.out - edge.out, z = fairleadTip.z - edge.z
    const run = Math.hypot(x - pivot, z - drop)
    if (run >= free || (-a.away - pivot) * run <= (x - pivot) * free) break
    free -= run
    pivot = x
    drop = z
  }
  const x = a.away + pivot, y = a.lateral * free / span
  const h = Math.sqrt(Math.max(.01, free ** 2 - x ** 2))
  return { x, y, h, drop, span, lift: (a.speed * x + a.sideways * y) / h }
}

// Let the harness take the load over the last part of the arc. A
// faster approach needs a longer run to slow down and reverse.
function cushion(position: number, speed: number, limit: number) {
  const toward = Math.max(0, speed)
  const zone = Math.min(.43, .7 * limit) + .12 * toward + toward ** 2 / 14
  return ease(1 - (limit - position) / Math.max(.01, zone)) * (12 + toward * 4)
}

// Reel the arc in with its support. Preserve the direction of the swing
// and ease the last metre to rest as the pilot docks or touches down.
function contract(now: number, before: number) {
  if (now >= before) return 1
  return (now / before) ** 2 * Math.hypot(before, 1.5) / Math.hypot(now, 1.5)
}

// Blend the two ends of the run. A direct minimum would suddenly
// start drawing the pilot in halfway between the aircraft and ground.
function swingRoom(length: number, clearance: number) {
  const top = Math.max(0, length - .85), bottom = Math.max(0, clearance * 1.3)
  return top * bottom / (Math.hypot(top, bottom) || 1)
}

// The helicopter line can swing through a complete circle. Store the
// horizontal offset and velocity in the pilot's frame. Both axes share
// one tension, one budget of line and one tangent on release.
export function pilotArc(
  a: RopeArc, length: number, clearance: number, away: number, lateral: number, push: number, dt: number,
  reeled = 0,
) {
  const room = ease((Math.min(length - dockedSpan, clearance) - .24) / .96)
  const radius = Math.max(0, Math.min(.88 * length, length - .85, clearance * 1.3))
  const startX = a.away, startY = a.lateral, rise = a.rise
  if (reeled) {
    const shrink = contract(swingRoom(length, clearance), swingRoom(length + reeled, clearance - reeled))
    a.lateral *= shrink
    a.sideways *= shrink
    const inboard = a.away < 0 ? contract(
      insideReach(acrossSpan(length, a.lateral)), insideReach(acrossSpan(length + reeled, startY)),
    ) : 1
    a.away *= Math.min(shrink, inboard)
    a.speed *= Math.min(shrink, inboard)
  }
  const dist = Math.hypot(a.away, a.lateral) || .001
  a.impact *= Math.exp(-dt / .13)
  // Compress first, then push over the leg extension. Keep the direction
  // of the original tap even after the stick springs back to centre.
  if (push > .16 && !a.held && room > .2 && !a.charge) {
    a.charge = .22
    a.kick = Math.hypot(away, lateral) > .15 ? Math.atan2(lateral, away) : 0
  }
  a.held = push > .16
  if (a.charge > 0) {
    const before = a.charge
    a.charge = Math.max(0, before - dt)
    const impulse = ease(before / .16) - ease(a.charge / .16)
    const c = Math.cos(a.kick), s = Math.sin(a.kick)
    const path = radius - Math.max(0, c * a.away + s * a.lateral)
    const power = room * Math.min(3.9, Math.sqrt(2.6 * length)) * impulse * ease(path)
    const under = insideReach(acrossSpan(length, a.lateral))
    a.speed += power * c * (c < 0 ? ease(under + a.away) : 1)
    a.sideways += power * s
  }
  a.press = Math.sin(Math.PI * a.charge / .22)
  a.load += (a.press + a.impact - a.load) * (1 - Math.exp(-dt / .065))

  const { x, y, h, lift, span } = loadedRun(a, length)
  // A sustained lean shifts the balance point. Reverse in time with
  // the returning arc to build speed, or let it die away hands off.
  const set = 1 - Math.exp(-dt / .85)
  a.lean += (away - a.lean) * set
  a.shift += (lateral - a.shift) * set
  // Most of the force comes from shifting weight. Holding the stick
  // gives a small bias instead of powering the pilot across the sky.
  const aligned = Math.max(0, away * a.lean + lateral * a.shift)
  const drive = room * (Math.min(1.1, 18 / length) + 5.2 * (1 - aligned))
  const speed2 = a.speed ** 2 + a.sideways ** 2 + lift ** 2
  const pull = (9.81 * h + speed2 + drive * (away * x + lateral * y)) / (x * x + y * y + h * h)
  const drag = .32 + .009 * speed2 + 4 * (1 - room)
  const radial = (a.away * a.speed + a.lateral * a.sideways) / dist
  const easeOff = cushion(dist, radial, radius) / dist
  const skid = cushion(-a.away, -a.speed, insideReach(span))
  a.speed += dt * (drive * away - pull * x - drag * a.speed - easeOff * a.away + skid)
  a.sideways += dt * (drive * lateral - pull * y - drag * a.sideways - easeOff * a.lateral)
  const limit = Math.min(8, Math.sqrt(9.81 * length))
  const scale = Math.min(1, limit / (Math.hypot(a.speed, a.sideways) || 1))
  a.speed *= scale
  a.sideways *= scale
  a.away += dt * a.speed
  a.lateral += dt * a.sideways

  // Ease home to the checked footing and skid. At the edge of travel
  // keep the tangential motion, so a turn can flow into a circular arc.
  const reach = Math.hypot(a.away, a.lateral)
  if (reach > radius) {
    const u = a.away / reach, v = a.lateral / reach
    const radial = Math.max(0, u * a.speed + v * a.sideways)
    a.away = radius * u
    a.lateral = radius * v
    a.speed -= u * radial
    a.sideways -= v * radial
  }
  // On a short line there is only room to move along the runner.
  // Open up the inward arc as the helmet clears the underside.
  const below = acrossSpan(length, a.lateral)
  const inward = insideReach(below)
  if (a.away < -inward) {
    a.away = -inward
    a.speed = Math.max(0, a.speed)
  }
  resolveArc(a, length)
  if (reeled) {
    a.outward = (a.away - startX) / dt
    a.across = (a.lateral - startY) / dt
    a.lift = (a.rise - rise) / dt
  }
}

function insideReach(span: number) {
  const below = Math.max(0, span - 2.58)
  return .12 + .91 * below ** 2 / (below + .38)
}

export function resolveArc(a: RopeArc, length: number) {
  const { x, h, drop, span, lift } = loadedRun(a, length)
  a.rise = Math.max(0, length - drop - h)
  a.bank = Math.atan2(a.lateral, span)
  a.pitch = Math.atan2(x, h)
  a.outward = a.speed
  a.across = a.sideways
  a.lift = lift
}

// Fixed wall ropes use two angles from vertical. Speeds are tangential
// metres per second, so a jump can inherit the actual swing. Keep the
// arc length independent of the climb as the hand pulls the rope in.
export function wallArc(
  a: RopeArc,
  length: number,
  across: number,
  push: number,
  braced: number,
  dt: number,
  settle = 0,
) {
  const l = Math.max(0.41, length)
  const old = a.rise
  if (push > 0.16 && !a.held) a.buffer = 0.31
  a.held = push > 0.16
  a.buffer = Math.max(0, a.buffer - dt)
  a.impact *= Math.exp(-dt / 0.126)
  if (a.buffer && !a.charge && a.away < 0.107 && Math.abs(a.speed) < 0.72) {
    a.charge = 0.114
    a.buffer = 0
  }
  if (a.charge > 0) {
    a.charge = Math.max(0, a.charge - dt)
    if (!a.charge) {
      const power = Math.min(6.6, Math.sqrt(9.8 * l))
      a.speed += power * (1 - 0.28 * Math.abs(across))
      a.sideways += power * 0.46 * across
    }
  }
  a.press = a.charge ? Math.sin((Math.PI * a.charge) / 0.114) : 0
  const damping = (0.29 + 7.45 * braced * (1 - ease(Math.abs(across) / 0.55))) * dt
  a.sideways += (across * (8.7 + 1.8 * braced) - 18 * Math.sin(a.bank)) * dt - damping * a.sideways
  a.speed += (-18 * Math.sin(a.pitch) - 0.28 * a.speed) * dt
  const limit = Math.min(7.5, Math.sqrt(16 * l))
  const gain = Math.min(1, limit / (Math.hypot(a.sideways, a.speed) || 1))
  a.sideways *= gain
  a.speed *= gain
  a.bank += (a.sideways * dt) / l
  a.pitch += (a.speed * dt) / l
  if (Math.abs(a.bank) > 0.854) {
    a.bank = Math.sign(a.bank) * 0.854
    a.sideways *= -0.14
  }
  if (a.pitch < 0) {
    // First yield at the knees, then recover on both feet.
    a.impact = clamp(-a.speed / 5.8, 0, 1)
    a.pitch = a.speed = 0
  } else if (Math.abs(a.pitch) > 0.996) {
    a.pitch = Math.sign(a.pitch) * 0.996
    a.speed *= -0.15
  }
  if (settle) {
    const drag = Math.exp(-settle * dt * 31)
    a.pitch *= drag
    a.bank *= drag
    a.speed *= drag
    a.sideways *= drag
  }
  const cos = Math.cos(a.pitch),
    sin = Math.sin(a.pitch)
  const c = Math.cos(a.bank),
    s = Math.sin(a.bank)
  a.lateral = l * s
  a.away = l * sin * c
  a.rise = l * (1 - cos * c)
  a.across = a.sideways * c
  a.outward = a.speed * cos * c - a.sideways * sin * s
  a.lift = (a.rise - old) / dt
  a.load += (a.press + a.impact - a.load) * (1 - Math.exp(-dt / 0.049))
}
