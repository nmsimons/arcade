import { ladderSolids } from './access.ts'
import { chimney, mineFloor, mineLadder, overChimney } from './mine.ts'
import type { Flight } from './flight.ts'
import type { SolidVisitor } from './region.ts'
import { walkingHeight, nearbySolids, passage, type ContactPlane } from './valley.ts'

// Use the same support for a footstep, a falling pilot and a ledge probe.
// Aircraft still use the region's unmodified terrain and roof survey.
export function walkingFloor(f: Flight, x: number, y: number, fromZ = Infinity, stride = 0) {
  if (f.mine.inside) return mineFloor(x, y)
  if (!f.region) return overChimney(x, y) ? chimney.floor : walkingHeight(x, y, fromZ, f.parking, stride)
  const deck = f.region.walkingDeck?.(x, y)
  const floor = f.ground(x, y, fromZ)
  return deck ? Math.max(deck, floor) : floor
}

const mineRails = ladderSolids(mineLadder)

// Use the closest point on each box for both sliding and posing. In
// particular, a corner should deflect a glancing stride along the wall.
function faces(
  f: Flight,
  z: number,
  reach: number,
  contact: (nx: number, ny: number, distance: number, height: number) => void,
) {
  const p = f.pilot
  const box: SolidVisitor = (x, y, w, d, top, c = 1, s = 0) => {
    if (z >= top) return
    const a = p.x - x,
      b = p.y - y
    const u = a * c + b * s,
      v = b * c - a * s
    if (Math.abs(u) >= w + reach || Math.abs(v) >= d + reach) return
    const dx = u - Math.max(-w, Math.min(w, u))
    const dy = v - Math.max(-d, Math.min(d, v))
    const distance = Math.hypot(dx, dy)
    // Directly above the footprint the deck supports the pilot.
    if (distance > 1e-8 && distance < reach)
      contact((dx * c - dy * s) / distance, (dy * c + dx * s) / distance, distance, top - z)
  }
  if (f.mine.inside) {
    for (const b of mineRails) box(b.x, b.y, b.w, b.d, b.h)
    // The service pipes stand proud of the rock at shoulder height.
    // Keep a walker alongside the collars, clear of the lower shelf.
    if (p.y >= 24) {
      box(1366, 24, 1, .42, 10.62)
      box(1376.5, 24, 5.5, .42, 10.62)
    }
    else if (z > 12) box(1369, 8, 11, .42, 14.62)
    return
  }
  if (f.region) f.region.nearbySolids?.(p.x, p.y, box, z)
  else nearbySolids(p.x, p.y, box, f.parking, z)
  if (!p.rappel && z >= f.z - 1.5 && Math.abs(p.x - f.x) < 4 && Math.abs(p.y - f.y) < 4) {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw)
    const center = (f.aircraft.nose + f.aircraft.aft) / 2
    box(f.x + c * center, f.y + s * center, f.aircraft.nose - center, 1.04, f.z + 2.3, c, s)
  }
}

// The flight-case aisle fits two shoulder radii.
export const pilotRadius = 0.39
const diameter = 2 * pilotRadius - 1e-8

// The pilot walks up to a seated or standing patient empty-handed.
// Once lifted, allow for the boots and pack sweeping round on a turn.
export const carryRadius = .905
export function holdingPatient(f: Flight) {
  return !!f.carry && f.carry.move?.kind !== 'lift' && f.carry.move?.kind !== 'out'
}

// A short step off a roof must not drop the pilot into a seam too
// narrow to stand in. A jump can still carry them over to the next roof.
export function narrowDrop(f: Flight, x: number, y: number, floor: number) {
  const p = f.pilot
  let blocked = false
  faces(f, floor + 0.27, diameter, (nx, ny) => {
    if ((x - p.x) * nx + (y - p.y) * ny < 0) blocked = true
  })
  return blocked
}

export function clearSolids(f: Flight, z: number, startX = f.pilot.x, startY = f.pilot.y) {
  if (f.rooms?.cut) return
  const p = f.pilot
  const reach = holdingPatient(f) ? carryRadius : (f.rooms?.entranceClearance ?? pilotRadius)
  faces(f, z, reach, (nx, ny, distance, height) => {
    // A short jump can also end over a narrow seam. Catch the lower
    // roof under the boot before its side pushes us into the other wall.
    if (z < p.z && z + height <= p.z) {
      const x = p.x - nx * (distance + 1e-6),
        y = p.y - ny * (distance + 1e-6)
      if (Math.abs(walkingFloor(f, x, y, p.z) - (z + height)) < 0.001 &&
          walkingFloor(f, x + nx * diameter, y + ny * diameter, p.z) >= z + height) {
        p.x = x
        p.y = y
        return
      }
    }
    // Build clearance progressively below the lip during a drop.
    const depth = Math.min(reach, height) - distance
    // A step already moving out of an overlap needs no extra speed.
    if (depth <= 0 || (p.x - startX) * nx + (p.y - startY) * ny > 1e-8) return
    p.x += nx * depth
    p.y += ny * depth
    const into = Math.min(0, p.vx * nx + p.vy * ny)
    p.vx -= nx * into
    p.vy -= ny * into
  })
}

export function pilotPassage(f: Flight): ReturnType<typeof passage> {
  const p = f.pilot
  const space = f.region ? undefined : passage(p.x, p.y, p.z, p.yaw, f.training)
  let wall = space?.wall,
    opposite: ContactPlane | undefined
  faces(f, p.z, 0.86, (nx, ny, distance, height) => {
    const angle = Math.atan2(-ny, -nx) - p.yaw
    // Leave a glove width for trim and start folding the wrist before
    // the fingertips dip below the rim.
    const plane = { x: Math.cos(angle), y: Math.sin(angle), gap: distance - 0.116, top: height + 0.2 }
    if (!wall) {
      wall = plane
      return
    }
    const apart = plane.x * wall.x + plane.y * wall.y < 0.9
    if (plane.gap < wall.gap - 0.001) {
      if (apart) opposite = wall
      wall = plane
    } else if (apart && (!opposite || plane.gap < opposite.gap)) opposite = plane
  })
  return wall ? { wall, opposite, post: space?.post } : space
}
