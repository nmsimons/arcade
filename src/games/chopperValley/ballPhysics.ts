import type { Flight } from './flight.ts'
import { ballContact, ballRadius } from './ballContact.ts'
import { cottagePorch, waterLevel } from './lake.ts'
import type { Ripple } from './swim.ts'
import { coverHeight, deckHeight, walkingHeight } from './valley.ts'

export type LooseBall = { x: number; y: number; z: number; spin: number }
export type BallBody = LooseBall & {
  place: 'hand' | 'mouth' | 'flying' | 'ground'
  vx: number
  vy: number
  vz: number
  bounces: number
  supported?: boolean
}

// A ball on the ground costs nothing to simulate. A ball on a truck
// still needs to follow the bed or fall when the truck pulls away.
export function leaveBall({ x, y, z, spin, supported }: BallBody): LooseBall | BallBody {
  if (!supported) return { x, y, z, spin }
  return { x, y, z, spin, supported, place: 'ground', vx: 0, vy: 0, vz: 0, bounces: 0 }
}

function canopy(f: Flight, x: number, y: number) {
  return cottagePorch(x, y, Infinity) ?? coverHeight(x, y, false, f.parking)
}

export function ballFloor(f: Flight, x: number, y: number, z: number) {
  const awning = canopy(f, x, y)
  // Feet step up onto a veranda from below the lip. A ball passes
  // underneath until it contacts the underside or clears the eave.
  const below = awning && z < awning + ballRadius
  let top = walkingHeight(x, y, below ? z - 0.74 : z, f.parking, 0, ballRadius)
  if (below && z + ballRadius > awning - 0.11) top = Math.max(top, awning)
  return Math.max(top, waterLevel(x, y))
}

// Reflect only the component into the struck surface. A glancing
// throw carries on past a trunk or along a door. Resolve in the
// moving surface's frame, then return to valley coordinates.
function rebound(b: BallBody, nx: number, ny: number, nz: number, dt: number, vx = 0, vy = 0, soft = false) {
  const dx = b.vx - vx,
    dy = b.vy - vy
  const approach = dx * nx + dy * ny + b.vz * nz
  if (approach >= 0) return
  const hard = approach < -0.74
  const kick = hard ? (soft ? 0.24 : 0.68) : 0
  const keep = hard
    ? soft
      ? 0.52
      : 0.86
    : Math.max(0, 1 - (1.64 * dt) / Math.max(0.001, Math.hypot(dx, dy, b.vz)))
  const impulse = approach * (keep + kick)
  b.vx = vx + dx * keep - impulse * nx
  b.vy = vy + dy * keep - impulse * ny
  b.vz = b.vz * keep - impulse * nz
  if (hard) b.bounces++
  else if (nz > 0.84 && Math.hypot(b.vx, b.vy, b.vz) < 0.031) {
    b.vx = b.vy = b.vz = 0
    b.place = 'ground'
    b.supported = true
  }
}

export function advanceBall(f: Flight, b: BallBody, dt: number, ripples?: Ripple[]) {
  if (dt <= 0) return
  if (b.place === 'ground' && b.supported) {
    const support = ballContact(f, b.x, b.y, b.z - 0.005, true)
    if (support && support.z > 0.5 && support.depth < 0.012 && Math.hypot(support.vx, support.vy) < 0.04) return
    b.place = 'flying'
  }
  b.supported = undefined
  if (b.place !== 'flying') return
  // Never advance more than a radius, including on a steep descent.
  const count = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / (ballRadius * 0.86))),
    h = dt / count
  for (let i = 0; i < count && b.place === 'flying'; i++) {
    const x = b.x + h * b.vx,
      y = b.y + h * b.vy
    let z = b.z + h * (b.vz - 4.905 * h)
    b.vz -= h * 9.81
    if (b.vz > 0 && z > 1.92) {
      const roof = canopy(f, b.x, b.y)
      if (roof && b.z + ballRadius <= roof - 0.11 && z + ballRadius > roof - 0.11) {
        rebound(b, 0, 0, -1, h)
        z = roof - 0.112 - ballRadius
      }
    }
    const high = Math.max(b.z, z) - ballRadius + 0.083
    // Check the two axes separately so a glancing hit runs along a wall.
    let ground = ballFloor(f, x, y, z)
    if (ground > high) {
      if (ballFloor(f, x, b.y, z) > high) rebound(b, -Math.sign(b.vx), 0, 0, h)
      else b.x = x
      if (ballFloor(f, b.x, y, z) > high) rebound(b, 0, -Math.sign(b.vy), 0, h)
      else b.y = y
      ground = ballFloor(f, b.x, b.y, z)
    } else {
      b.x = x
      b.y = y
    }
    const hit = ballContact(f, b.x, b.y, z, b.bounces > 0, (count - i - 1) * h)
    if (hit) {
      const depth = hit.depth + 0.0001
      const xx = b.x + hit.x * depth,
        yy = b.y + hit.y * depth,
        zz = z + hit.z * depth
      const top = ballFloor(f, xx, yy, zz)
      // A rebound into the pilot beside a wall must not push the
      // ball through the wall and place it on the roof.
      if (top <= high) {
        b.x = xx
        b.y = yy
        z = zz
        ground = top
      }
      rebound(b, hit.x, hit.y, hit.z, h, hit.vx, hit.vy, hit.soft)
    }
    if (z - ballRadius <= ground && b.vz < 0) {
      z = ground + ballRadius
      const wet = ground <= waterLevel(b.x, b.y)
      if (wet) {
        z = ground + 0.023
        if (b.vz < -0.85)
          ripples?.push({ x: b.x, y: b.y, angle: Math.atan2(b.vy, b.vx), age: 0, kind: 'step', strength: 0.82 })
      }
      // A tin veranda is pitched toward the eave. Bounce off its
      // normal and let gravity roll a slow ball off the lower edge.
      let slope = 0
      if (!wet && ground && canopy(f, b.x, b.y) === ground) {
        const next = canopy(f, b.x, b.y + 0.08)
        const fall = next ? ground - next : canopy(f, b.x, b.y - 0.08) - ground
        if (Math.abs(fall) < 0.06) slope = fall / 0.08
      }
      const normal = (b.vz + slope * b.vy) / (1 + slope * slope)
      if (!wet && normal < -0.95) {
        b.vz = 0.67 * b.vz - 1.14 * normal
        b.vx *= 0.67
        b.vy = 0.67 * b.vy - 1.14 * normal * slope
        b.bounces++
      } else {
        b.vy -= normal * slope
        const speed = Math.hypot(b.vx, b.vy)
        const hard = ground > 0.45 && deckHeight(b.x, b.y, ballRadius, true, f.parking) === ground
        const drag = Math.max(0, 1 - (h * (wet ? 10 : slope ? 0.66 : hard ? 1.08 : 4.2)) / Math.max(0.001, speed))
        b.vx *= drag
        b.vy *= drag
        b.vz = -slope * b.vy
        if (!drag && !slope) b.place = 'ground'
      }
    }
    b.z = z
    b.spin = (b.spin + (Math.hypot(b.vx, b.vy) * h) / ballRadius) % (2 * Math.PI)
  }
}
