import type { Platform } from './model.ts'
import { bezierKey, terrainCurveOutline, terrainNodes } from './terrainCurves.ts'

export type Vec = readonly [number, number]
const EPS = 1e-7
/** Entries closer together than this, each along its own axis, happen at one corner. */
const TIE = 1e-6
const cross = (a: Vec, b: Vec, c: Vec) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
export const polygonArea = (points: readonly Vec[]) => points.reduce((area, a, i) => {
  const b = points[(i + 1) % points.length]; return area + a[0] * b[1] - a[1] * b[0]
}, 0) / 2
export function polygonPoints(b: Platform): Vec[] {
  return platformOutline(b).map(p => [p[0], p[1]])
}
function outlinePoints(b: Platform): Vec[] {
  const points = (b.bezier ? terrainCurveOutline(b) : terrainNodes(b))
    .filter((p, i, all) => Math.hypot(p[0] - all[(i + 1) % all.length][0], p[1] - all[(i + 1) % all.length][1]) > EPS)
  return polygonArea(points) < 0 ? points.reverse() : points
}
interface BoundaryEdge extends Bounds { a: Vec; dx: number; dy: number; squared: number; nx: number; ny: number }
interface Bounds { left: number; right: number; top: number; bottom: number }
interface CollisionHull { points: readonly Vec[]; bounds: Bounds; axes?: Vec[] }
interface CollisionPiece extends CollisionHull { axes: Vec[]; projections: number[][]; cut?: boolean[] }
interface BoundaryGeometry {
  x: number; y: number; w: number; h: number
  polygon: number[]; profile: number[]; bezier: string; points: Vec[]; edges?: BoundaryEdge[]; nearest?: number
  parts?: Vec[][]; collision?: CollisionPiece[]
  nearby?: Map<number, Map<number, number[]>>; nearbyCount?: number; rows?: Map<number, number[]>
}
const boundaries = new WeakMap<Platform, BoundaryGeometry>()
let queryGeometry: WeakMap<Platform, BoundaryGeometry> | undefined
let queryBoxes: WeakMap<readonly Platform[], Float64Array> | undefined
let queryRegion: (Bounds & { source: readonly Platform[]; solids: Platform[] }) | undefined
/** A synchronous, read-only solve can validate each outline once, even when
 * hundreds of limb samples revisit it. Edits between solves are still checked. */
export function withTerrainQueries<T>(query: () => T): T {
  if (queryGeometry) return query()
  queryGeometry = new WeakMap(); queryBoxes = new WeakMap()
  try { return query() }
  finally { queryGeometry = undefined; queryBoxes = undefined; queryRegion = undefined }
}

/** A pose samples hundreds of points near one another. Reuse the platforms
 * in a padded region only while the entire sample lies within it. Filtering in
 * terrain order preserves which contact wins when several solids overlap. */
export function nearbyTerrain(terrain: readonly Platform[], x: number, y: number, radius: number) {
  if (!queryBoxes || terrain.length < 8) return terrain
  if (queryRegion?.source === terrain && x > queryRegion.left + radius && x < queryRegion.right - radius
    && y > queryRegion.top + radius && y < queryRegion.bottom - radius) return queryRegion.solids
  const pad = 120 + radius, left = x - pad, right = x + pad, top = y - pad, bottom = y + pad
  const solids = terrain.filter(b => b.x <= right && b.x + b.w >= left && b.y <= bottom && b.y + b.h >= top)
  queryRegion = { source: terrain, left, right, top, bottom, solids }
  return solids
}

/** Inside withTerrainQueries, each solid's box as flat x, x + w, y, y + h, in
 * list order. A level's solids come in many object shapes, so scanning flat
 * numbers is much faster than reading every platform. Undefined outside a
 * scope, where the list or its solids may change between queries. */
export function terrainBoxes(terrain: readonly Platform[]): Float64Array | undefined {
  if (!queryBoxes) return undefined
  let boxes = queryBoxes.get(terrain)
  if (!boxes) {
    boxes = new Float64Array(terrain.length * 4)
    for (let i = 0; i < terrain.length; i++) {
      const b = terrain[i]
      boxes[4 * i] = b.x; boxes[4 * i + 1] = b.x + b.w; boxes[4 * i + 2] = b.y; boxes[4 * i + 3] = b.y + b.h
    }
    queryBoxes.set(terrain, boxes)
  }
  return boxes
}
const sameOutline = (outline: Platform['polygon'], saved: number[]) => (outline?.length ?? 0) * 2 === saved.length
  && (!outline || outline.every((p, i) => p[0] === saved[i * 2] && p[1] === saved[i * 2 + 1]))
/** Rope contacts revisit the same cave outline thousands of times per tick.
 * Retain world geometry, including edits made in place, without exposing the
 * cached arrays through the public polygonPoints authoring helper. */
function boundaryGeometry(b: Platform): BoundaryGeometry {
  const prepared = queryGeometry?.get(b)
  if (prepared) return prepared
  const saved = boundaries.get(b)
  if (saved && b.x === saved.x && b.y === saved.y && b.w === saved.w && b.h === saved.h
    && sameOutline(b.polygon, saved.polygon) && sameOutline(b.profile, saved.profile) && bezierKey(b) === saved.bezier) {
    queryGeometry?.set(b, saved)
    return saved
  }
  const geometry = { x: b.x, y: b.y, w: b.w, h: b.h, polygon: b.polygon?.flatMap(p => [...p]) ?? [],
    profile: b.profile?.flatMap(p => [...p]) ?? [], bezier: bezierKey(b), points: outlinePoints(b) }
  boundaries.set(b, geometry)
  queryGeometry?.set(b, geometry)
  return geometry
}
/** Read-only contact queries share the already validated world outline. The
 * authoring helper above still returns independent, editable points. */
export function platformOutline(b: Platform): readonly Vec[] {
  return boundaryGeometry(b).points
}
function boundaryEdges(geometry: BoundaryGeometry) {
  return geometry.edges ??= geometry.points.map((a, i) => {
    const c = geometry.points[(i + 1) % geometry.points.length], dx = c[0] - a[0], dy = c[1] - a[1], length = Math.hypot(dx, dy)
    return { a, dx, dy, squared: length * length, nx: dy / length, ny: -dx / length,
      left: Math.min(a[0], c[0]), right: Math.max(a[0], c[0]), top: Math.min(a[1], c[1]), bottom: Math.max(a[1], c[1]) }
  })
}
// Keep spatial queries local even on small, many-sided props. In a
// 64-unit cell a ball might need to visit its entire rim on every contact.
function queryCell(shape: BoundaryGeometry) {
  const extent = Math.max(shape.w, shape.h)
  return extent <= 64 ? 4 : extent <= 128 ? 8 : 64
}
const MAX_QUERY_CELLS = 128
/** Any point in this cell is at most its center's nearest-edge distance plus
 * the half diagonal from that same edge. Only edges whose bounds can beat
 * that upper bound can be nearest; their original indices retain corner ties. */
function nearbyEdges(geometry: BoundaryGeometry, x: number, y: number) {
  const cell = queryCell(geometry)
  const column = Math.floor(x / cell), row = Math.floor(y / cell)
  const columns = geometry.nearby ??= new Map()
  let rows = columns.get(column)
  if (!rows) { rows = new Map(); columns.set(column, rows) }
  let indices = rows.get(row)
  if (indices) return indices
  if (geometry.nearbyCount === MAX_QUERY_CELLS) {
    geometry.nearby = undefined; geometry.nearbyCount = 0
    return nearbyEdges(geometry, x, y)
  }
  const edges = boundaryEdges(geometry), left = column * cell, top = row * cell
  const cx = left + cell / 2, cy = top + cell / 2
  let distance = Infinity
  for (const { a, dx, dy, squared } of edges) {
    const t = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cy - a[1]) * dy) / squared))
    distance = Math.min(distance, Math.hypot(a[0] + dx * t - cx, a[1] + dy * t - cy))
  }
  const limit = (distance + Math.SQRT2 * cell / 2 + EPS) ** 2
  indices = []
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i], dx = Math.max(edge.left - left - cell, 0, left - edge.right)
    const dy = Math.max(edge.top - top - cell, 0, top - edge.bottom)
    if (dx * dx + dy * dy <= limit) indices.push(i)
  }
  rows.set(row, indices)
  geometry.nearbyCount = (geometry.nearbyCount ?? 0) + 1
  return indices
}
function rowEdges(geometry: BoundaryGeometry, y: number) {
  const cell = queryCell(geometry)
  const row = Math.floor(y / cell), rows = geometry.rows ??= new Map()
  let indices = rows.get(row)
  if (indices) return indices
  if (rows.size === MAX_QUERY_CELLS) rows.clear()
  const edges = boundaryEdges(geometry), top = row * cell
  indices = []
  // Match pointInside's original last-to-first traversal, including horizontal
  // edges and the on-segment epsilon on either side of a cell boundary.
  for (let i = 0, j = edges.length - 1; i < edges.length; j = i++) {
    if (edges[j].top <= top + cell + EPS && edges[j].bottom >= top - EPS) indices.push(i)
  }
  rows.set(row, indices)
  return indices
}
function onSegment(p: Vec, a: Vec, b: Vec) {
  return p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS
    && p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS && Math.abs(cross(a, b, p)) < EPS
}
export function validPolygon(points: readonly Vec[], maxPoints = 64) {
  if (points.length < 3 || points.length > maxPoints || Math.abs(polygonArea(points)) < 1) return false
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < .01) return false
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || i === 0 && j === points.length - 1) continue
      const c = points[j], d = points[(j + 1) % points.length]
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
        || onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d)) return false
    }
  }
  return true
}
export function pointInside(b: Platform, x: number, y: number) {
  if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) return false
  const geometry = boundaryGeometry(b), points = geometry.points, edges = boundaryEdges(geometry)
  const indices = edges.length > 8 ? rowEdges(geometry, y) : undefined
  let inside = false
  for (let k = 0; k < (indices?.length ?? points.length); k++) {
    const i = indices ? indices[k] : k, j = (i + points.length - 1) % points.length
    const edge = edges[j]
    if (y < edge.top - EPS || y > edge.bottom + EPS) continue
    const a = points[i], c = points[j]
    // The prepared edge already supplies onSegment's bounds. Keep its exact
    // cross-product arithmetic and epsilon, without allocating a sample point.
    if (x >= edge.left - EPS && x <= edge.right + EPS
      && Math.abs((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) < EPS) return true
    if ((a[1] > y) !== (c[1] > y) && x < (c[0] - a[0]) * (y - a[1]) / (c[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}
/** Which edges of a convex piece are cuts through the solid, not part of its surface. */
const cutEdges = new WeakMap<readonly Vec[], boolean[]>()
/** Convex pieces keep collision faithful to concave outlines and undercuts. */
function parts(b: Platform): Vec[][] {
  const geometry = boundaryGeometry(b)
  if (geometry.parts) return geometry.parts
  const points = geometry.points, result: Vec[][] = []
  if (points.every((p, i) => cross(points[(i + points.length - 1) % points.length], p, points[(i + 1) % points.length]) >= -EPS)) result.push(points)
  else {
    const remaining = [...points]
    // inner[i]: the edge from remaining[i] to the next point is a cut made by an earlier ear.
    const inner = points.map(() => false), tag = (piece: Vec[], flags: boolean[]) => { cutEdges.set(piece, flags); result.push(piece) }
    while (remaining.length > 3) {
      const ear = remaining.findIndex((p, i) => {
        const a = remaining[(i + remaining.length - 1) % remaining.length], c = remaining[(i + 1) % remaining.length]
        return cross(a, p, c) > EPS && !remaining.some(q => q !== a && q !== p && q !== c
          && cross(a, p, q) >= -EPS && cross(p, c, q) >= -EPS && cross(c, a, q) >= -EPS)
      })
      if (ear < 0) break
      const before = (ear + remaining.length - 1) % remaining.length
      tag([remaining[before], remaining[ear], remaining[(ear + 1) % remaining.length]], [inner[before], inner[ear], true])
      inner[before] = true
      remaining.splice(ear, 1); inner.splice(ear, 1)
    }
    if (remaining.length === 3) tag(remaining, inner)
  }
  geometry.parts = result; return result
}
const cornerCache = new WeakMap<Platform, Map<string, Platform[]>>()
/** Keep solids above or outside a ledge while its authored climb clears the supporting corner. */
export function outsideCorner(b: Platform, x: number, y: number, side: number, slope = 0, outwardSlope = 0): Platform[] {
  let saved = cornerCache.get(b)
  if (!saved) { saved = new Map(); cornerCache.set(b, saved) }
  const key = `${x},${y},${side},${slope},${outwardSlope}`, cached = saved.get(key)
  if (cached) return cached
  const clipped: Platform[] = []
  for (const points of parts(b)) for (const distance of [(p: Vec) => y + (p[0] - x) * side * slope - p[1],
    (p: Vec) => (x - p[0]) * side - (p[1] - y) * outwardSlope]) {
    const polygon: Vec[] = []
    for (let i = 0; i < points.length; i++) {
      const a = points[i], c = points[(i + 1) % points.length], da = distance(a), dc = distance(c)
      if (da >= 0) polygon.push(a)
      if ((da > 0 && dc < 0) || (da < 0 && dc > 0)) {
        const t = da / (da - dc)
        polygon.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t])
      }
    }
    if (polygon.length < 3 || Math.abs(polygonArea(polygon)) < EPS) continue
    const left = Math.min(...polygon.map(p => p[0])), top = Math.min(...polygon.map(p => p[1]))
    clipped.push({ x: left, y: top, w: Math.max(...polygon.map(p => p[0])) - left, h: Math.max(...polygon.map(p => p[1])) - top,
      polygon: polygon.map(p => [p[0] - left, p[1] - top]) })
  }
  saved.set(key, clipped)
  return clipped
}
function axes(points: readonly Vec[]) {
  return points.map((a, i): Vec => {
    const b = points[(i + 1) % points.length], length = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[1] - a[1]) / length, (a[0] - b[0]) / length]
  })
}
function bounds(points: readonly Vec[]): Bounds {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (const [x, y] of points) {
    left = Math.min(left, x); right = Math.max(right, x)
    top = Math.min(top, y); bottom = Math.max(bottom, y)
  }
  return { left, right, top, bottom }
}
/** A concave platform's overall bounds can cover large empty pits. Retain each
 * convex piece's bounds and separating axes, and test only reachable pieces. */
function collisionParts(b: Platform) {
  const geometry = boundaryGeometry(b)
  return geometry.collision ??= parts(b).map(points => {
    const normals = axes(points)
    return { points, bounds: bounds(points), axes: normals, projections: normals.map(axis => interval(points, axis)), cut: cutEdges.get(points) }
  })
}
function separated(a: Bounds, b: Bounds, dx = 0, dy = 0) {
  return a.right + Math.max(0, dx) < b.left - EPS || a.left + Math.min(0, dx) > b.right + EPS
    || a.bottom + Math.max(0, dy) < b.top - EPS || a.top + Math.min(0, dy) > b.bottom + EPS
}
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1]
const interval = (points: readonly Vec[], axis: Vec) => {
  let min = Infinity, max = -Infinity
  for (const point of points) {
    const value = dot(point, axis)
    min = Math.min(min, value); max = Math.max(max, value)
  }
  return [min, max]
}
/** Feet meet slopes at the sole; the broad upper hull protects torso and head. */
export function bodyPolygon(x: number, y: number, height: number, orientation = 1, angle = 0, outline?: readonly Vec[]): Vec[] {
  if (outline) return outline.map(([px, py]) => [x + px, y + py])
  if (!angle) {
    const hull: Vec[] = [[x - 12, y - height * orientation], [x + 12, y - height * orientation], [x + 12, y - 18 * orientation], [x, y], [x - 12, y - 18 * orientation]]
    return orientation < 0 ? hull.reverse() : hull
  }
  const points: Vec[] = [[-12, -height], [12, -height], [12, -18], [0, 0], [-12, -18]]
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const hull = points.map(([px, py]) => [x + px * cos - py * orientation * sin, y + px * sin + py * orientation * cos] as Vec)
  return orientation < 0 ? hull.reverse() : hull
}
function penetration(a: CollisionHull, b: CollisionPiece) {
  if (separated(a.bounds, b.bounds)) return null
  const normals = a.axes ??= axes(a.points)
  let depth = Infinity, normal: Vec = [0, -1]
  for (let i = 0; i < normals.length + b.axes.length; i++) {
    const axis = i < normals.length ? normals[i] : b.axes[i - normals.length]
    const [amin, amax] = interval(a.points, axis), [bmin, bmax] = i < normals.length ? interval(b.points, axis) : b.projections[i - normals.length]
    if (amax <= bmin + EPS || amin >= bmax - EPS) return null
    const low = amax - bmin, high = bmax - amin
    // A cut separates nothing from the solid behind it: it never supplies the way out.
    if (i >= normals.length && b.cut?.[i - normals.length]) continue
    if (Math.min(low, high) < depth) { depth = Math.min(low, high); normal = low < high ? [-axis[0], -axis[1]] : axis }
  }
  return { depth, normal }
}
const outlineExtents = new WeakMap<readonly Vec[], readonly [number, number, number, number]>()
export function bodyIntersects(x: number, y: number, b: Platform, height = 62, orientation = 1, angle = 0, outline?: readonly Vec[]) {
  if (outline) {
    // Shapes strictly apart cannot intersect; anything closer takes the full test, so results are unchanged.
    let extents = outlineExtents.get(outline)
    if (!extents) {
      extents = [Math.min(...outline.map(p => p[0])), Math.min(...outline.map(p => p[1])), Math.max(...outline.map(p => p[0])), Math.max(...outline.map(p => p[1]))]
      outlineExtents.set(outline, extents)
    }
    if (x + extents[2] < b.x || x + extents[0] > b.x + b.w || y + extents[3] < b.y || y + extents[1] > b.y + b.h) return false
    return polygonIntersects(bodyPolygon(x, y, height, orientation, angle, outline), b)
  }
  if (orientation < 0 || angle) return polygonIntersects(bodyPolygon(x, y, height, orientation, angle), b)
  if (x + 12 <= b.x || x - 12 >= b.x + b.w || y <= b.y || y - height >= b.y + b.h) return false
  const points = bodyPolygon(x, y, height), hull = { points, bounds: bounds(points) }
  return collisionParts(b).some(piece => penetration(hull, piece) !== null)
}
const entered: number[] = [], speeds: number[] = []
type SweepHit = { time: number; normal: Vec; rank: number; square: number }
/** Pieces of one solid reach a shared corner together: the same order of answers applies between them. */
const sooner = (hit: SweepHit, first: SweepHit | null, travel: number) => !first || hit.time < first.time - TIE / travel
  || hit.time <= first.time + TIE / travel && (hit.rank > first.rank || hit.rank === first.rank && hit.square > first.square + EPS)
function sweep(a: CollisionHull, b: CollisionPiece, delta: Vec): SweepHit | null {
  if (separated(a.bounds, b.bounds, delta[0], delta[1])) return null
  const normals = a.axes ??= a.points.length > 1 ? axes(a.points) : []
  let enter = -Infinity, exit = Infinity, normal: Vec = [0, -1], enterSpeed = 1, latest = -1
  const count = normals.length + b.axes.length
  for (let i = 0; i < count; i++) {
    const axis = i < normals.length ? normals[i] : b.axes[i - normals.length]
    const [amin, amax] = interval(a.points, axis), [bmin, bmax] = i < normals.length ? interval(b.points, axis) : b.projections[i - normals.length], speed = dot(delta, axis)
    entered[i] = NaN
    if (Math.abs(speed) < EPS) { if (amax <= bmin + EPS || amin >= bmax - EPS) return null; continue }
    const t0 = (bmin - amax) / speed, t1 = (bmax - amin) / speed, first = Math.min(t0, t1)
    entered[i] = first; speeds[i] = speed
    if (first > enter) { enter = first; normal = speed > 0 ? [-axis[0], -axis[1]] : axis; enterSpeed = Math.abs(speed); latest = i }
    exit = Math.min(exit, Math.max(t0, t1))
    if (enter > exit + EPS) return null
  }
  // A corner that only brushes past another, in and out at once, has met nothing: feet that
  // run off the end of a face pass through its corner point without being stopped by it.
  if (exit - enter < 1e-3 && (exit - enter) * Math.hypot(delta[0], delta[1]) <= TIE) return null
  // Where two corners meet, several axes are entered at once and roundoff would pick among
  // them. A real face of the terrain answers before an edge of the body, a cut through the
  // solid answers last, and of two alike the one met more squarely. A real face entered last
  // already is the answer, which is nearly every sweep.
  let rank = latest < 0 ? 2 : latest < normals.length ? 1 : b.cut?.[latest - normals.length] ? 0 : 2
  if (rank < 2) for (let i = 0; i < count; i++) {
    const first = entered[i], square = Math.abs(speeds[i])
    if (i === latest || !(first === first) || (enter - first) * square > TIE) continue
    const other = i < normals.length ? 1 : b.cut?.[i - normals.length] ? 0 : 2
    if (other < rank || other === rank && square <= -dot(delta, normal) + EPS) continue
    const axis = i < normals.length ? normals[i] : b.axes[i - normals.length], sign = speeds[i] > 0 ? -1 : 1
    rank = other
    // A face met flat-on pushes the way the body's own edge already does: keep that answer as it is.
    if (Math.abs(axis[0] * sign - normal[0]) > 1e-12 || Math.abs(axis[1] * sign - normal[1]) > 1e-12) normal = sign < 0 ? [-axis[0], -axis[1]] : axis
  }
  // An overlap within EPS is touching, as penetration() counts it, however slowly the body moves into it.
  // Deeper overlaps are resolved before sweeping.
  if (enter * enterSpeed < -EPS || enter > 1 || exit <= EPS || dot(delta, normal) >= -EPS) return null
  return { time: Math.max(0, enter), normal, rank, square: -dot(delta, normal) }
}
export interface TerrainContact { normal: Vec; platform: Platform }
/** Sweep a particle correction too: resolving a body must not teleport its
 * supporting rope through a thin wall or onto the opposite face. */
export function movePoint(from: Vec, to: Vec, terrain: readonly Platform[], clearance: number) {
  let x = from[0], y = from[1], dx = to[0] - x, dy = to[1] - y
  const nearby = terrain.filter(b => Math.max(x, to[0]) + clearance >= b.x && Math.min(x, to[0]) - clearance <= b.x + b.w
    && Math.max(y, to[1]) + clearance >= b.y && Math.min(y, to[1]) - clearance <= b.y + b.h)
  for (let pass = 0; pass < 4 && Math.hypot(dx, dy) > EPS; pass++) {
    let first: SweepHit | null = null
    const hull = { points: [[x, y]] as Vec[], bounds: { left: x, right: x, top: y, bottom: y } }, travel = Math.hypot(dx, dy)
    for (const b of nearby) for (const piece of collisionParts(b)) {
      const hit = sweep(hull, piece, [dx, dy])
      if (hit && sooner(hit, first, travel)) first = hit
    }
    if (!first) { x += dx; y += dy; break }
    x += dx * first.time + first.normal[0] * clearance
    y += dy * first.time + first.normal[1] * clearance
    dx *= 1 - first.time; dy *= 1 - first.time
    const into = dx * first.normal[0] + dy * first.normal[1]
    dx -= first.normal[0] * into; dy -= first.normal[1] * into
  }
  return { x, y }
}
/** Sweep the complete body before committing a position, including during catches and climbing. */
export function moveBody(from: Vec, to: Vec, terrain: readonly Platform[], height = 62, orientation = 1, angle = 0, outline?: readonly Vec[] | ((solid: Platform) => readonly Vec[] | undefined)) {
  let x = from[0], y = from[1], dx = to[0] - x, dy = to[1] - y
  const contacts: TerrainContact[] = []
  const extent = typeof outline === 'function' ? height + 13 : outline ? Math.max(...outline.map(p => Math.hypot(...p))) : angle ? height + 13 : 13
  const nearby = terrain.filter(b => Math.max(x, to[0]) + extent >= b.x && Math.min(x, to[0]) - extent <= b.x + b.w
    && Math.max(y, to[1]) + (outline || angle ? extent : orientation < 0 ? height : 0) >= b.y && Math.min(y, to[1]) - (outline || angle ? extent : orientation > 0 ? height : 0) <= b.y + b.h)
  const hullsAt = (x: number, y: number) => {
    if (typeof outline !== 'function') {
      const points = bodyPolygon(x, y, height, orientation, angle, outline), hull = { points, bounds: bounds(points) }
      return () => hull
    }
    const cache = new Map<readonly Vec[] | undefined, CollisionHull>()
    return (solid: Platform) => {
      const selected = typeof outline === 'function' ? outline(solid) : outline
      let hull = cache.get(selected)
      if (!hull) {
        const points = bodyPolygon(x, y, height, orientation, angle, selected)
        hull = { points, bounds: bounds(points) }; cache.set(selected, hull)
      }
      return hull
    }
  }
  for (let pass = 0; pass < 12; pass++) {
    const hullFor = hullsAt(x, y)
    let stuck: { depth: number; normal: Vec; platform: Platform } | null = null
    for (const b of nearby) for (const piece of collisionParts(b)) {
      const hit = penetration(hullFor(b), piece)
      if (hit && (!stuck || hit.depth < stuck.depth)) stuck = { ...hit, platform: b }
    }
    if (!stuck) break
    x += stuck.normal[0] * (stuck.depth + 1e-5); y += stuck.normal[1] * (stuck.depth + 1e-5)
    contacts.push(stuck)
  }
  for (let pass = 0; pass < 8 && Math.hypot(dx, dy) > EPS; pass++) {
    const hullFor = hullsAt(x, y)
    let first: { time: number; normal: Vec; platform: Platform } | null = null, best: SweepHit | null = null
    const travel = Math.hypot(dx, dy)
    for (const b of nearby) for (const piece of collisionParts(b)) {
      const hit = sweep(hullFor(b), piece, [dx, dy])
      if (hit && sooner(hit, best, travel)) { best = hit; first = { time: hit.time, normal: hit.normal, platform: b } }
    }
    if (!first) { x += dx; y += dy; break }
    x += dx * first.time; y += dy * first.time
    dx *= 1 - first.time; dy *= 1 - first.time
    const into = dx * first.normal[0] + dy * first.normal[1]
    dx -= first.normal[0] * into; dy -= first.normal[1] * into
    contacts.push(first)
  }
  return { x, y, contacts }
}
function findBoundary(geometry: BoundaryGeometry, x: number, y: number, normal?: Vec, maxDistance = Infinity) {
  const edges = boundaryEdges(geometry)
  const hint = !normal && edges.length ? geometry.nearest ?? 0 : -1
  let bestX = x, bestY = y, bestDistance = maxDistance, bestNx = 0, bestNy = -1
  let bestIndex = Infinity
  // Adjacent rope particles usually meet the same face. Its exact distance is
  // an upper bound, so distant faces can be rejected before a square root.
  // Preserve the original first-edge tie policy among all reachable edges.
  if (hint >= 0) {
    const { a, dx, dy, squared, nx, ny, left, right, top, bottom } = edges[hint]
    // An outside clearance query often cannot reach the previous face at all.
    // Its bounds reject that hint before projection and a costly hypot.
    if (x >= left - maxDistance - EPS && x <= right + maxDistance + EPS
      && y >= top - maxDistance - EPS && y <= bottom + maxDistance + EPS) {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / squared))
      const px = a[0] + dx * t, py = a[1] + dy * t
      const distance = Math.hypot(px - x, py - y)
      if (distance <= maxDistance) { bestX = px; bestY = py; bestDistance = distance; bestNx = nx; bestNy = ny; bestIndex = hint }
    }
  }
  // Small shapes and one-off physics queries do not amortize a spatial lookup.
  const indices = queryGeometry && !normal && edges.length > 8 ? nearbyEdges(geometry, x, y) : undefined
  for (let k = 0; k < (indices?.length ?? edges.length); k++) {
    const i = indices ? indices[k] : k
    if (i === hint) continue // Its exact distance was already tested above.
    const { a, dx, dy, squared, nx, ny, left, right, top, bottom } = edges[i]
    // A collision query must keep a face that can supply its separating normal.
    // The midpoint of a tall body's side can lie above a short box: a tiny
    // overlap must not relabel that side contact as the box's walkable top.
    if (normal && nx * normal[0] + ny * normal[1] <= EPS) continue
    // The edge's bounding box supplies a cheap lower distance bound. Preserve
    // close candidates, including the normal-directed corner tie tolerance.
    const limit = bestDistance + (normal ? 1e-5 : EPS)
    const boxX = Math.max(left - x, 0, x - right), boxY = Math.max(top - y, 0, y - bottom)
    if (boxX * boxX + boxY * boxY > limit * limit) continue
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / squared))
    const px = a[0] + dx * t, py = a[1] + dy * t, gapX = px - x, gapY = py - y
    // Reject clearly farther edges before a square root. Keep the original
    // hypot comparison for close candidates and the normal tie-break policy.
    if (!normal && gapX * gapX + gapY * gapY > (bestDistance + EPS) * (bestDistance + EPS)) continue
    const distance = Math.hypot(gapX, gapY)
    // Adjacent faces can share the contact point. Prefer the face that supplied
    // the collision normal instead of depending on vertex order or roundoff.
    const tied = normal && Math.abs(distance - bestDistance) < 1e-5
    if (tied ? nx * normal[0] + ny * normal[1] > bestNx * normal[0] + bestNy * normal[1]
      : distance < bestDistance || !normal && distance === bestDistance && i < bestIndex) {
      bestX = px; bestY = py; bestDistance = distance; bestNx = nx; bestNy = ny; bestIndex = i
    }
  }
  if (!normal && bestIndex !== Infinity) geometry.nearest = bestIndex
  return bestIndex === Infinity ? null : { x: bestX, y: bestY, distance: bestDistance, nx: bestNx, ny: bestNy }
}
export function nearestBoundary(b: Platform, x: number, y: number, normal?: Vec) {
  return findBoundary(boundaryGeometry(b), x, y, normal) ?? { x, y, distance: Infinity, nx: 0, ny: -1 }
}
/** Clearance only needs an outside edge when the visible skin can reach it. */
export function nearbyBoundary(b: Platform, x: number, y: number, radius: number) {
  return findBoundary(boundaryGeometry(b), x, y, undefined, radius)
}
export { parts as convexParts }
export function polygonIntersects(hull: readonly Vec[], terrain: Platform, tolerance = 0) {
  const hullBounds = bounds(hull), { left, right, top, bottom } = hullBounds
  if (right <= terrain.x || left >= terrain.x + terrain.w || bottom <= terrain.y || top >= terrain.y + terrain.h) return false
  const prepared = { points: hull, bounds: hullBounds }
  return collisionParts(terrain).some(piece => (penetration(prepared, piece)?.depth ?? 0) > tolerance)
}
/** Locate the face at the part of the hull that actually made contact. At a
 * concave corner, the face nearest the feet can differ from the blocking face. */
export function bodyContact(b: Platform, x: number, y: number, normal: Vec, height = 62, outline?: readonly Vec[]) {
  const hull = bodyPolygon(x, y, height, 1, 0, outline), depth = Math.min(...hull.map(p => dot(p, normal)))
  const touching = hull.filter(p => dot(p, normal) <= depth + EPS)
  return nearestBoundary(b, touching.reduce((sum, p) => sum + p[0], 0) / touching.length,
    touching.reduce((sum, p) => sum + p[1], 0) / touching.length, normal)
}
/** The way a vertical face pushes when its top corner met the toe bevel of an upright body
 * whose feet are below and outside it, or 0. A rectangle answers this contact with its
 * wall; every other outline finds the same wall here. The bevel is 12 across and 18 deep.
 * The body slides along it for the rest of the step, so the corner stays on the bevel's
 * line and can end past its upper end by no more than the step's travel. */
export function toeCornerWall(b: Platform, from: Vec, x: number, y: number, normal: Vec, walkable: (angle: number) => boolean = () => false) {
  // Only the bevel itself pushes along this diagonal: a face of the terrain has its own.
  if (normal[1] >= 0 || Math.abs(Math.abs(normal[0]) * 12 + normal[1] * 18) > 1e-6) return 0
  const side = Math.sign(normal[0]), travel = Math.hypot(x - from[0], y - from[1])
  const edges = boundaryEdges(boundaryGeometry(b))
  for (let i = 0; i < edges.length; i++) {
    const { a, nx, top, bottom } = edges[i]
    if (nx * side < 1 - EPS) continue
    const rise = y - top
    if (rise > 0 && rise <= 18 + travel + 1e-3 && Math.abs((x - a[0]) * side * 18 - rise * 12) < .02) {
      // A riser no taller than the bevel that tops out onto a walkable slope has no rectangle to match and no step
      // onto it (steps land on flat tops): the bevel rides the body up over the corner onto the slope, as walking
      // onto a ramp's foot does.
      const lid = edges[(i + (side < 0 ? 1 : edges.length - 1)) % edges.length]
      if (bottom - top <= 18 && lid.dx > EPS && Math.abs(lid.dy) > EPS * lid.dx
        && walkable(Math.atan(lid.dy / lid.dx))) return 0
      return side
    }
  }
  return 0
}
/** A lip the feet came down across in this step, on any outline that is not a plain rectangle.
 * A rectangle settles that crossing before the body sweep, and this finds the same corner:
 * the wall under the lip, the way it faces, and the top that meets it there. `over` means the
 * feet ended above that top, which is a landing; otherwise the body's width overlaps the wall
 * from outside, which is a missed corner. */
export function lipCrossing(b: Platform, fromX: number, fromY: number, x: number, y: number) {
  const edges = boundaryEdges(boundaryGeometry(b))
  for (let i = 0; i < edges.length; i++) {
    const { a, nx, top } = edges[i]
    if (Math.abs(nx) < 1 - EPS || fromY > top + .1) continue
    const side = Math.sign(nx), out = (x - a[0]) * side
    // The face that meets the wall at its upper end must be the top of the solid.
    const lid = edges[(i + (side < 0 ? 1 : edges.length - 1)) % edges.length]
    if (lid.dx <= EPS || out >= 12) continue
    const slope = lid.dy / lid.dx, angle = Math.atan(slope)
    if (out > 0) { if (y >= top) return { x: a[0], y: top, side, angle, over: false }; continue }
    const height = top + (x - a[0]) * slope
    if ((fromX - a[0]) * side > 0 && x >= lid.left && x <= lid.right && y >= height) return { x: a[0], y: height, side, angle, over: true }
  }
  return null
}
export function lineBlocked(a: Vec, b: Vec, terrain: Iterable<Platform>) {
  const rx = b[0] - a[0], ry = b[1] - a[1]
  for (const shape of terrain) {
    if (Math.max(a[0], b[0]) < shape.x || Math.min(a[0], b[0]) > shape.x + shape.w
      || Math.max(a[1], b[1]) < shape.y || Math.min(a[1], b[1]) > shape.y + shape.h) continue
    const points = boundaryGeometry(shape).points
    for (let i = 0; i < points.length; i++) {
      const c = points[i], d = points[(i + 1) % points.length], sx = d[0] - c[0], sy = d[1] - c[1], denominator = rx * sy - ry * sx
      if (Math.abs(denominator) < EPS) continue
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / denominator
      const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / denominator
      if (t > EPS && t < 1 - EPS && u >= 0 && u <= 1) return true
    }
    if (pointInside(shape, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) return true
  }
  return false
}

/** Interior intervals catch thin terrain and corners between rope particles. */
export function segmentPenetration(a: Vec, b: Vec, shape: Platform, clearance: number) {
  if (Math.max(a[0], b[0]) <= shape.x - clearance || Math.min(a[0], b[0]) >= shape.x + shape.w + clearance
    || Math.max(a[1], b[1]) <= shape.y - clearance || Math.min(a[1], b[1]) >= shape.y + shape.h + clearance) return null
  const dx = b[0] - a[0], dy = b[1] - a[1], cuts = [0, 1], points = boundaryGeometry(shape).points
  // Maintain clearance at convex corners, rather than repeatedly penetrating and
  // popping out by the rope radius. That also lets an unloaded rope settle quietly.
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (cross(points[(i + points.length - 1) % points.length], p, points[(i + 1) % points.length]) <= EPS) continue
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    const x = a[0] + dx * t - p[0], y = a[1] + dy * t - p[1], distance = Math.hypot(x, y)
    if (distance > EPS && distance < clearance && !pointInside(shape, p[0] + x, p[1] + y)) return { t, dx: x * (clearance / distance - 1), dy: y * (clearance / distance - 1) }
  }
  for (let i = 0; i < points.length; i++) {
    const c = points[i], d = points[(i + 1) % points.length], sx = d[0] - c[0], sy = d[1] - c[1], denominator = dx * sy - dy * sx
    if (Math.abs(denominator) < EPS) continue
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / denominator
    const u = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / denominator
    if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t)
  }
  cuts.sort((x, y) => x - y)
  for (let i = 1; i < cuts.length; i++) {
    const t = (cuts[i - 1] + cuts[i]) / 2, x = a[0] + dx * t, y = a[1] + dy * t
    if (pointInside(shape, x, y)) {
      const edge = nearestBoundary(shape, x, y)
      if (edge.distance > EPS) {
        // Move the whole span to that face, not just its interior sample. A small
        // correction at the sample can leave the ends on opposite sides of a slab.
        const depth = Math.max((edge.x - a[0]) * edge.nx + (edge.y - a[1]) * edge.ny,
          (edge.x - b[0]) * edge.nx + (edge.y - b[1]) * edge.ny) + clearance
        return { t: .5, dx: edge.nx * depth, dy: edge.ny * depth }
      }
    }
  }
  return null
}

/** A rope can bend between particles at an exposed convex terrain corner. The
 * corner carries the transverse force; neighboring particles only carry tension. */
export function ropeBend(a: Vec, b: Vec, terrain: readonly Platform[], clearance: number): [number, number] | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], direct = Math.hypot(dx, dy)
  let best: [number, number] | null = null, length = Infinity
  for (const shape of terrain) {
    if (Math.max(a[0], b[0]) < shape.x - clearance || Math.min(a[0], b[0]) > shape.x + shape.w + clearance
      || Math.max(a[1], b[1]) < shape.y - clearance || Math.min(a[1], b[1]) > shape.y + shape.h + clearance) continue
    const points = boundaryGeometry(shape).points, blocked = lineBlocked(a, b, [shape])
    for (let i = 0; i < points.length; i++) {
      const before = points[(i + points.length - 1) % points.length], p = points[i], after = points[(i + 1) % points.length]
      if (cross(before, p, after) <= EPS) continue
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (direct * direct || 1)))
      if (!blocked && (t <= EPS || t >= 1 - EPS || Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) > clearance + .01)) continue
      const u = Math.hypot(p[0] - before[0], p[1] - before[1]), v = Math.hypot(after[0] - p[0], after[1] - p[1])
      const n1 = [(p[1] - before[1]) / u, (before[0] - p[0]) / u], n2 = [(after[1] - p[1]) / v, (p[0] - after[0]) / v]
      const scale = clearance / Math.max(.1, 1 + n1[0] * n2[0] + n1[1] * n2[1])
      const c: [number, number] = [p[0] + (n1[0] + n2[0]) * scale, p[1] + (n1[1] + n2[1]) * scale]
      const along = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / (direct * direct || 1)
      if (along <= EPS || along >= 1 - EPS) continue
      const arc = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])
      if (arc - direct < EPS || arc >= length || arc > direct + clearance * 6 || lineBlocked(a, c, terrain) || lineBlocked(c, b, terrain)) continue
      best = c; length = arc
    }
  }
  return best
}
