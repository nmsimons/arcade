import { underPortal } from './blackwood.ts'
import { east, mouth } from './canyon.ts'
import { chassis } from './driving.ts'
import { ease } from './gait.ts'
import { upstream, waterLevel } from './lake.ts'
import type { pickup } from './pickup.ts'
import { boundary, bridge, creekDepth, pierAt, streamBed, streetGround, terrainHeight, west } from './valley.ts'

type Truck = ReturnType<typeof pickup>
const { front, rear, halfTrack } = chassis.pickup
const hub = .43

// Look only at the land ahead. A building, fence or another vehicle still
// needs the ordinary impact response. The road passes over the channel.
function survey(x: number, y: number) {
  if (underPortal(x, y)) return 0
  if (Math.abs(x - bridge.x) <= bridge.width / 2 && Math.abs(y - bridge.y) <= bridge.length / 2 + 4)
    return streetGround(x, y)
  // The canyon's rockfalls rise above the coarse terrain triangles.
  // Brake for the same faces the tyres will actually meet.
  if (x >= mouth) return streetGround(x, y)
  const deck = pierAt(x, y)
  if (deck) return deck.height
  const z = terrainHeight(x, y)
  return upstream(x) || Math.abs(y + 26) > 35 ? z : z - creekDepth(x, y)
}

// Follow the bank below the surface on the same bed used for wading.
// Measure depth at each contact, so one wheel dipping in first matters.
export function axles(x: number, y: number, c: number, s: number, ahead = false) {
  let depth = -Infinity
  function at(along: number, across: number) {
    const u = x + along * c - across * s
    const v = y + along * s + across * c
    const water = waterLevel(u, v)
    let z = ahead ? survey(u, v) : streetGround(u, v, .32)
    // Average over the gravel under a tyre, as on the dry half of the bank.
    if (z <= water) z = Math.min(water, streamBed(u, v, false))
    depth = Math.max(depth, water - z)
    return z
  }
  const a = at(front, -halfTrack), b = at(front, halfTrack)
  const c0 = at(-rear, -halfTrack), e = at(-rear, halfTrack)
  const slope = ((a + b - c0 - e) * .5) / (front + rear)
  const grade = ((b + e - a - c0) * .25) / halfTrack
  const z = (c0 + e) * .5 + slope * rear
  const warp = Math.max(-.075, Math.min(.075, (a - b - c0 + e) * .25))
  // The sloping strip of gravel runs two metres down to the river.
  // Let the suspension follow that strip until the first hub is wet.
  const bank = depth > -.999
  const blocked = depth > hub || Math.abs(slope) > (bank ? .56 : .32) || Math.abs(grade) > (bank ? .4 : .25)
  return { slope, grade, z, warp, bank, depth: Math.max(0, depth), blocked }
}

// Find the first impassable grade on the current arc. Only refine the
// final interval. Normal driving never sweeps objects a second time.
function clearance(d: Truck, direction: number, reach: number) {
  function blocked(distance: number) {
    const t = direction * distance
    const angle = t * d.curvature
    // Don't anticipate a hazard around a blind bend. At road speed the
    // rack unwinds and the rear tyres slide outside that theoretical arc.
    if (Math.abs(angle) > .7) return false
    const cos = Math.cos(angle), sin = Math.sin(angle)
    const c = d.c * cos - d.s * sin, s = d.s * cos + d.c * sin
    const x = d.x + .5 * t * (d.c + c) + rear * (c - d.c)
    const y = d.y + .5 * t * (d.s + s) + rear * (s - d.s)
    return x < west + 3 || x > east - 3 || Math.abs(y) > boundary - 3 ||
      axles(x, y, c, s, true).blocked
  }
  let lo = 0
  while (lo < reach) {
    let hi = Math.min(reach, lo + Math.min(2, .55 + lo * .38))
    if (blocked(hi)) {
      while (hi - lo > .008) {
        const t = .5 * (lo + hi)
        if (blocked(t)) hi = t
        else lo = t
      }
      return lo
    }
    lo = hi
  }
  return Infinity
}

export type Bog = { direction: number; remaining: number }

// Bleed off kinetic energy over the run-up. The extra term lets the
// last half metre ease to a stop instead of finishing at full deceleration.
export function traction(d: Truck, throttle: number, dt: number) {
  if (d.bog && d.bog.direction * throttle <= .05) d.bog = null
  const direction = d.bog?.direction ?? Math.sign(d.speed || throttle)
  if (!direction) return
  const speed = Math.abs(d.speed)
  if (!d.bog) {
    const drag = 8.6, tail = 2.45
    const reach = 1.14 + speed * (speed + 2 * tail) / (2 * drag)
    const room = clearance(d, direction, reach)
    if (room === Infinity) return
    if (room > .085 || speed > .29 || throttle * direction <= .05) {
      const limit = Math.sqrt(tail ** 2 + 2 * drag * Math.max(0, room - .055)) - tail
      return { direction, limit: Math.max(speed - 13 * dt, limit), stuck: false, slip: ease(1 - room / 1.05) }
    }
    d.bog = { direction, remaining: d.depth ? .16 : .39 + Math.max(0, d.slope * direction) * .8 }
  }

  // A short damped slide into the rut. This is actual backwards travel,
  // swept against scenery, with no gear change or reverse-camera swing.
  const back = -direction * d.speed
  const remaining = Math.max(0, d.bog.remaining - back * dt)
  d.bog.remaining = remaining < .003 ? 0 : remaining
  const slide = d.bog.remaining ? back + (18 * remaining - 8 * back) * dt : 0
  return { direction, limit: -slide, stuck: true, slip: 1 }
}
