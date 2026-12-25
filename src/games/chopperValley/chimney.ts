import { maxFall } from './fall.ts'
import type { Flight, Point } from './flight.ts'

export const chimney = {
  name: 'Chimney', x: 1296, y: 24.5, z: 33, yaw: 0,
  inside: { x: 1354.5, y: 8, z: 33 }, floor: 13,
}

// Viewed from the last pitch. The first edge is the flat rappel lip.
// The cap, wall, holds and pilot clearance use this same fracture.
export const chimneyRim = [
  [1.57, 0], [-1.57, 0], [-2.13, .32], [-2.5, 1.2], [-2.5, 2.8], [-2.12, 4.41],
  [-1.32, 5], [1.1, 5], [2.14, 4.55], [2.5, 3.33], [2.5, 1.18], [2.04, .26],
]

type XY = { x: number; y: number }
let perimeter = 0
export const chimneyEdges = chimneyRim.map(([x, y], i) => {
  const [a, b] = chimneyRim[(i + 1) % chimneyRim.length]
  const length = Math.hypot(a - x, b - y)
  const start = perimeter
  perimeter += length
  return { x: x + chimney.x, y: y + chimney.y, dx: (a - x) / length, dy: (b - y) / length, length, start }
})

export function aboveChimney(f: Flight) {
  const { x, y } = f.hoverAnchor ?? f
  return !f.region && !f.grounded && f.z >= chimney.z &&
    Math.hypot(x - chimney.x, y - chimney.y - 2.5) < 6.5
}

export function overChimney(x: number, y: number) {
  if (Math.abs(x - chimney.x) > 2.5 || y < chimney.y || y > chimney.y + 5) return false
  return chimneyEdges.every(e => (x - e.x) * e.dy >= (y - e.y) * e.dx)
}

// Distance along the lip increases to the climber's left. Sample both
// palms to turn continuously through the corners of the fracture.
function along(distance: number) {
  const at = (distance % perimeter + perimeter) % perimeter
  const e = chimneyEdges.find(edge => at < edge.start + edge.length) ?? chimneyEdges[0]
  return { x: e.x + (at - e.start) * e.dx, y: e.y + (at - e.start) * e.dy }
}

export function rimPoint(distance: number) {
  const a = along(distance - .34), b = along(distance + .34)
  const yaw = Math.atan2(b.x - a.x, a.y - b.y)
  return { ...along(distance), yaw, distance }
}

export function nearestRim(p: XY, reach: number) {
  if (Math.abs(p.x - chimney.x) > 2.5 + reach || Math.abs(p.y - chimney.y - 2.5) > 2.5 + reach) return
  let gap = reach, distance
  for (const e of chimneyEdges) {
    const x = p.x - e.x, y = p.y - e.y
    const u = Math.max(0, Math.min(e.length, x * e.dx + y * e.dy))
    const d = Math.hypot(x - u * e.dx, y - u * e.dy)
    if (d <= gap) {
      gap = d
      distance = e.start + u
    }
  }
  return distance === undefined ? undefined : rimPoint(distance)
}

export function rappelEdge(p: XY & { z: number }) {
  if (Math.abs(p.z - chimney.z) <= .23 && !overChimney(p.x, p.y)) return nearestRim(p, .92)
}

// The hoist needs room for both boots, even when the skid is directly
// over the lip. Keep the landing on the side the pilot aimed for.
export function hoistFooting(x: number, y: number, margin: number) {
  const point = { x, y }
  const rim = nearestRim(point, margin)
  if (!rim) return point
  if (overChimney(x, y)) {
    const target = { x, y, vx: 0, vy: 0 }
    chimneyClearance(target, chimney.floor, margin)
    return target
  }
  const yaw = Math.atan2(y - rim.y, x - rim.x)
  return { x: rim.x + margin * Math.cos(yaw), y: rim.y + margin * Math.sin(yaw) }
}

// The near fault continues to the survey floor. The other sides
// open into the chamber at the roof of the gallery.
export const chimneyShoulder = 18
export function onSeam(point: XY) {
  return point.y === chimney.y && Math.abs(point.x - chimney.x) <= 1.54
}

export function rimTargets(point: ReturnType<typeof rimPoint>) {
  const { x, y, yaw } = point
  return { grip: { x, y, z: chimney.z },
    end: { x: x + .5 * Math.cos(yaw), y: y + .5 * Math.sin(yaw), z: chimney.z } }
}

export function chimneyFoot(p: XY & { z: number }) {
  const { x, y } = chimney.inside
  return Math.abs(p.x - x) < 1.62 && p.y >= y && p.y <= y + 1.27 && p.z >= chimney.floor && p.z <= chimney.floor + 1.45
}

export function chimneyHold(p: Flight['pilot']) {
  const t = p.travel
  if (t.mode === 'abseil' || t.mode === 'rappel') {
    if (!onChimney(p) || t.time < .38 || p.z > chimney.z - 2 || p.z < chimney.floor + .34) return
  } else if (t.mode !== 'air' || t.lock > 0 || !overChimney(p.x, p.y) ||
      p.z > chimney.z - 2 || p.z < chimney.floor + .34 ||
      (t.apex ?? t.launchZ) > p.z + maxFall) return
  const rim = nearestRim(t.descent ? t.grip : p, t.descent ? .01 : .82)
  if (rim && (p.z >= chimneyShoulder || onSeam(rim))) return rim
}

export function shaftLine(line: Flight['pilot']['rappel'] | undefined) {
  return line && line.floor === chimney.floor && overChimney(line.x, line.y) ? line : undefined
}

export function onChimney(p: Flight['pilot']) {
  const t = p.travel
  if (t.mode === 'hoist') return p.z < chimney.z && overChimney(p.x, p.y)
  if (t.mode === 'rappel') return p.z < chimney.z && !!shaftLine(p.rappel)
  return (t.mode === 'lower' || t.mode === 'hang' || t.mode === 'abseil' || t.mode === 'mantle' || t.mode === 'climb') &&
    t.grip.z === chimney.z && !!nearestRim(t.grip, .001)
}

// A free fall and a controlled descent share the same shaft and camera.
// An attached rope or climbing grip is independent of the free-fall test.
export function inChimney(p: Flight['pilot']) {
  return onChimney(p) || (p.travel.mode === 'air' && p.z < chimney.z && overChimney(p.x, p.y))
}

// Keep moving rope samples inside the same convex walls as the
// climber. A strand bearing on the rim can still slide along it.
export function shaftContact(p: Point) {
  // Give a long free link room to turn just above the lip. Relax the
  // contact gradually once both ends of the link are in free air.
  const above = Math.max(0, p[2] - chimney.z)
  if (above > 2) return
  const radius = .092 - .067 * above - 1.45 * Math.max(0, above - .86) ** 2
  if (p[2] < chimneyShoulder) {
    // The north wall continues past the shoulder to the gallery floor.
    p[1] = Math.max(p[1], chimney.y + .065)
    return
  }
  for (const e of chimneyEdges) {
    const depth = (p[0] - e.x) * e.dy - (p[1] - e.y) * e.dx
    if (depth < radius) {
      p[0] += (radius - depth) * e.dy
      p[1] -= (radius - depth) * e.dx
    }
  }
}

// Once below the lip, slide along the fractured walls. Bring the boots
// clear gradually so walking off a corner doesn't snap to the centre.
export function chimneyClearance(p: XY & { vx: number; vy: number }, z: number, radius: number, brace = false) {
  const margin = Math.min(radius, chimney.z - z)
  let gap = Infinity
  for (const e of chimneyEdges) {
    const nx = e.dy, ny = -e.dx
    const distance = (p.x - e.x) * nx + (p.y - e.y) * ny
    gap = Math.min(gap, distance)
    const room = distance - margin
    if (room >= 0 && !brace) continue
    if (room < 0) {
      p.x -= room * nx
      p.y -= room * ny
    }
    // A suspended pilot can bend their knees before contact. Bleed
    // off speed normal to the wall while preserving the slide along it.
    const approach = room > 0 ? Math.sqrt(1 + 24 * room) - 1 : 0
    const into = Math.min(0, p.vx * nx + p.vy * ny + approach)
    p.vx -= into * nx
    p.vy -= into * ny
  }
  return gap
}
