import { openWalk } from './commute.ts'
import { jumpTime } from './dogMotion.ts'
import type { Flight } from './flight.ts'
import { deckHeight, fences, nearbyTrees, walkingHeight } from './valley.ts'
import { waterLevel } from './lake.ts'

export type Track = { x: number; y: number; z: number; arc?: number; passing?: number }

function occupied(f: Flight, x: number, y: number, z: number) {
  const truck = f.truck
  const dx = x - truck.x,
    dy = y - truck.y
  if (
    Math.abs(z - truck.z) < 1.92 &&
    Math.abs(dx * truck.c + dy * truck.s) < 2.37 &&
    Math.abs(dy * truck.c - dx * truck.s) < 1.11
  )
    return true
  const load = f.cargo ?? f.stagedCargo
  if (load && Math.abs(z - load.z) < 1.67 && Math.abs(x - load.x) < 1.45 && Math.abs(y - load.y) < 1.05)
    return true
  if (f.z - z < 1.04 && Math.abs(x - f.x) < 8 && Math.abs(y - f.y) < 8) {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw)
    const u = c * (x - f.x) + s * (y - f.y),
      v = (y - f.y) * c - (x - f.x) * s
    if (
      u < f.aircraft.nose + 0.24 &&
      u > f.aircraft.tail - 0.27 &&
      Math.abs(v) < (u < f.aircraft.aft - 0.25 ? 0.68 : 1.22)
    )
      return true
  }
  return false
}

export function openToDog(f: Flight, a: Track, b: Track) {
  if (!openWalk(a, b, f.parking)) return false
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.28)
  // A rolling vehicle may already have edged into the dog's space.
  // She can take a step clear, never a shortcut through the vehicle.
  let retreat = occupied(f, a.x, a.y, a.z)
  for (let i = 1; i <= n; i++) {
    const t = i / n
    if (!occupied(f, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) retreat = false
    else if (!retreat || i >= n || i > 3) return false
  }
  return true
}

// The walk collision box covers the posts as well as the two rails.
// A tucked paw needs to clear the top rail between posts, not the
// full post height at every point along the span.
function railHeight(x: number, y: number, z: number, height: number) {
  if (Math.abs(z + height - 1.1) > 0.025) return height
  for (const [a, b, n, dx, dy] of fences) {
    const along = dx ? (x - a) / dx : (y - b) / dy
    if (along < 0 || along > n || Math.abs(dx ? y - b : x - a) > 0.16) continue
    const post = Math.abs(along - Math.round(along)) * Math.abs(dx || dy) < 0.45
    return (post ? 1.12 : 0.92) - z
  }
  return height
}

// A low rail is a real jump, with a takeoff run and a clear landing
// on the other side. Reject trees, vehicles, drops and deep water.
function fence(f: Flight, a: Track, b: Track, run: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len = Math.hypot(dx, dy)
  if (len < 1.85 || Math.abs(a.z - b.z) > 0.65) return
  const sample = (u: number) => ({ x: a.x + (dx * u) / len, y: a.y + (dy * u) / len })
  let first = Infinity,
    last = -Infinity,
    high = 0
  for (let u = 0.07; u < len; u += 0.14) {
    const { x, y } = sample(u)
    const z = a.z + ((b.z - a.z) * u) / len
    if (
      occupied(f, x, y, z) ||
      z < waterLevel(x, y) + 0.02 ||
      nearbyTrees(x, y).some((t) => (x - t.x) ** 2 + (y - t.y) ** 2 < 0.58 ** 2)
    )
      return
    const h = deckHeight(x, y, 0.27, true, f.parking)
    if (!h) continue
    const base = walkingHeight(x, y, z, f.parking, 0.18)
    if (h > base + 1.2 || Math.abs(base - z) > 0.6) return
    if (h > base + 0.28) {
      first = Math.min(first, u)
      last = u
      high = Math.max(high, h - base)
    }
  }
  if (!high || last - first > 1 || first < 0.48 || len - last < 0.48) return
  const middle = (first + last) * 0.5
  const at = (u: number) => {
    const { x, y } = sample(u)
    return { x, y, z: walkingHeight(x, y, a.z, f.parking, 0.17) }
  }
  const top = at(middle)
  const height = railHeight(top.x, top.y, top.z, high)
  // Carry the run through the jump if the far side has clear ground.
  // The short option is still needed near a bend or a second fence.
  const duration = jumpTime(0, height)
  // A running pilot will be clear by touchdown. Someone waiting for
  // the ball will still be there. Reserve a metre and a braking run
  // after landing (speed = 2 * span / duration).
  const returning =
    f.ball?.place === 'mouth' && Math.hypot(f.pilot.x - b.x, f.pilot.y - b.y) < 0.5 && f.pilot.speed < 0.6
  // Solve span + speed²/(2a) = available run. Off a short run-up
  // she cannot acquire a gallop in the first frame off the ground.
  const halfSpan = (distance: number, acceleration: number) => {
    const k = 2 / (acceleration * duration * duration)
    return Math.max(1.08, (Math.sqrt(1 + 4 * k * Math.max(0, distance)) - 1) / (2 * k))
  }
  const fetching = returning || f.ball?.chase
  const takeoff = fetching ? halfSpan(middle - 0.15, 14) : middle
  const room = fetching ? halfSpan(len - middle - (returning ? 0.98 : 0.12), 19) : len - middle + 1.15
  const short = Math.min(run ? 1.18 : 1.58, middle, len - middle, room)
  const reach = Math.min(2.42, middle, takeoff, room, run * duration * 0.5)
  for (const span of reach > short ? [reach, short] : [short]) {
    if (span < 1.08) continue
    const off = at(middle - span),
      on = at(middle + span)
    if (Math.abs(on.z - off.z) > 0.42 || !openToDog(f, a, off) || !openToDog(f, on, b)) continue
    const arc = height + (span < 1.55 ? 0.065 : 0)
    const steps = [off, { ...on, arc }]
    if (middle + span + 0.05 < len) steps.push(b)
    return steps
  }
}

// Reconnecting after a leap or going around an obstructed door is
// uncommon. Probe a few passing lines here, never a map-wide search.
export function reconnect(f: Flight, a: Track, b: Track, leap = true, run = 0): Track[] | undefined {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len = Math.hypot(dx, dy)
  if (len > (run ? 30 : 16) || Math.abs(b.z - a.z) > 4) return
  if (openToDog(f, a, b)) return [b]
  if (len < 0.15 || occupied(f, b.x, b.y, b.z)) return
  const jump = leap && fence(f, a, b, run)
  if (jump) return jump
  for (const reach of [1.1, 2.35, 3.75, 5.5, 7.7])
    for (const side of [reach, -reach]) {
      const at = (t: number) => {
        const x = a.x + dx * t - (dy * side) / len,
          y = a.y + dy * t + (dx * side) / len
        return { x, y, z: walkingHeight(x, y, a.z, f.parking, 0.18) }
      }
      const mid = at(0.5)
      if (openToDog(f, a, mid) && openToDog(f, mid, b)) return [mid, b]
      const start = at(0.08),
        end = at(0.92)
      if (openToDog(f, a, start) && openToDog(f, start, end) && openToDog(f, end, b)) return [start, end, b]
    }
}
