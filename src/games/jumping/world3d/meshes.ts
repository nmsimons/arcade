/**
 * Solids for the 3D renderer: a vertex format and a builder for faces, boxes and prisms. A vertex is its position
 * (x, y, z), its outward normal, its colour (four bytes, straight), the loose thing it belongs to (0 for structure,
 * which never shadows itself through the loose maps), its readability floor (1 for a face that lights itself) and
 * a material mark (positive for a ball, -50 for equipment, -100 minus the part index for an android, 0 otherwise).
 */
import { parseColor } from '../webgl/recorder.ts'
import { earClip, signedArea } from '../webgl/geometry.ts'

export const MESH_WORDS = 10
export const MESH_BYTES = MESH_WORDS * 4

export type Vec3 = readonly [number, number, number]

const packed = new Map<string, number>()
function pack(color: string) {
  let value = packed.get(color)
  if (value === undefined) {
    const rgba = parseColor(color) ?? [1, 0, 1, 1]
    const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255)
    value = (byte(rgba[0]) | byte(rgba[1]) << 8 | byte(rgba[2]) << 16 | byte(rgba[3]) << 24) >>> 0
    packed.set(color, value)
  }
  return value
}

export interface MeshRange { first: number; count: number }

/**
 * Where an edge crosses the play plane. Worked from its nearer end whichever way the edge runs, so the two faces that
 * share an edge cut it at the same point, to the last bit, and leave no crack between them.
 */
function crossing(p: Vec3, q: Vec3): Vec3 {
  const [near, far] = p[2] < q[2] ? [p, q] : [q, p], t = -near[2] / (far[2] - near[2])
  return [near[0] + (far[0] - near[0]) * t, near[1] + (far[1] - near[1]) * t, 0]
}
/** The part of a flat convex face in front of the play plane (`side` -1) or behind it (1). */
function half(points: readonly Vec3[], side: -1 | 1) {
  const kept: Vec3[] = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length]
    if (side * p[2] >= 0) kept.push(p)
    if (p[2] * q[2] < 0) kept.push(crossing(p, q))
  }
  return kept
}

export class MeshBuilder {
  private f32 = new Float32Array(MESH_WORDS * 1024)
  private u32 = new Uint32Array(this.f32.buffer)
  count = 0
  /** The largest ball's radius among what is built (a ball's light is read up to that far from its surface). */
  widest = 0

  reset() { this.count = 0; this.widest = 0 }
  private reserve(n: number) {
    const needed = (this.count + n) * MESH_WORDS
    if (needed <= this.f32.length) return
    let size = this.f32.length * 2
    while (size < needed) size *= 2
    const next = new Float32Array(size); next.set(this.f32.subarray(0, this.count * MESH_WORDS))
    this.f32 = next; this.u32 = new Uint32Array(next.buffer)
  }
  private vertex(p: Vec3, n: Vec3, color: number, id: number, floor: number, ball = 0) {
    const w = this.count * MESH_WORDS, f = this.f32
    f[w] = p[0]; f[w + 1] = p[1]; f[w + 2] = p[2]; f[w + 3] = n[0]; f[w + 4] = n[1]; f[w + 5] = n[2]
    this.u32[w + 6] = color; f[w + 7] = id; f[w + 8] = floor; f[w + 9] = ball
    this.count++
  }
  /** A flat quad, its corners in order round it. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3, color: string, id = 0, floor = 0) {
    const k = pack(color)
    // Most faces lie to one side of the play plane and are written straight out, with no list made of their corners
    // (the same six vertices `fan` writes); only one that crosses it goes to `face` to be cut.
    const near = a[2] < 0 || b[2] < 0 || c[2] < 0 || d[2] < 0, far = a[2] > 0 || b[2] > 0 || c[2] > 0 || d[2] > 0
    if (near && far) { this.face([a, b, c, d], n, k, id, floor); return }
    this.reserve(6)
    this.vertex(a, n, k, id, floor); this.vertex(b, n, k, id, floor); this.vertex(c, n, k, id, floor)
    this.vertex(a, n, k, id, floor); this.vertex(c, n, k, id, floor); this.vertex(d, n, k, id, floor)
  }
  triangle(a: Vec3, b: Vec3, c: Vec3, n: Vec3, color: string, id = 0, floor = 0) {
    const k = pack(color)
    const near = a[2] < 0 || b[2] < 0 || c[2] < 0, far = a[2] > 0 || b[2] > 0 || c[2] > 0
    if (near && far) { this.face([a, b, c], n, k, id, floor); return }
    this.reserve(3)
    this.vertex(a, n, k, id, floor); this.vertex(b, n, k, id, floor); this.vertex(c, n, k, id, floor)
  }
  /**
   * A flat convex face, its corners in order round it, cut in two where it crosses the play plane. The projection
   * nudges each corner by its plane's rounding, which bends at the play plane (gl3d.ts `project`, space.ts
   * `rounding`), and across a face the nudge runs straight between its corners. A floor's top from the cut to the wall
   * took none of the play plane's nudge, while a plate's pad on it, with its corners nearer, took some: the two parted
   * by up to most of a pixel, and on a floor seen at a glancing angle that is several units of depth, so a pressed pad
   * 0.15 proud and a housing 0.1 proud went under the floor and came back as the camera moved (the owner, 2026-12-13:
   * "The recess just pops in and out"). With every face that crosses it cut there, all solids take the same nudge at
   * every depth, and anything a hair proud of a face stays in front of it.
   */
  private face(points: readonly Vec3[], n: Vec3, k: number, id: number, floor: number) {
    let near = false, far = false
    for (const p of points) { if (p[2] < 0) near = true; else if (p[2] > 0) far = true }
    if (near && far) { this.fan(half(points, -1), n, k, id, floor); this.fan(half(points, 1), n, k, id, floor) }
    else this.fan(points, n, k, id, floor)
  }
  /** Triangles fanned from a convex face's first corner, which keeps the face's winding. */
  private fan(points: readonly Vec3[], n: Vec3, k: number, id: number, floor: number) {
    this.reserve((points.length - 2) * 3)
    for (let i = 1; i + 1 < points.length; i++) {
      this.vertex(points[0], n, k, id, floor); this.vertex(points[i], n, k, id, floor); this.vertex(points[i + 1], n, k, id, floor)
    }
  }
  /** A smooth material. Balls carry radius in the slot other materials use for their exposure floor. */
  smoothTriangle(points: readonly [Vec3, Vec3, Vec3], normals: readonly [Vec3, Vec3, Vec3], color: string, id: number, ball: number, radius = 0) {
    this.reserve(3)
    const k = pack(color)
    if (ball > 0 && radius > this.widest) this.widest = radius
    for (let i = 0; i < 3; i++) this.vertex(points[i], normals[i], k, id, radius, ball)
  }
  /** A ball: `unit` holds its corners as unit normals (three to a triangle), placed at (cx, cy, cz) at radius `r`. */
  sphere(unit: Float32Array, cx: number, cy: number, cz: number, r: number, color: string, id: number, ball: number) {
    const n = unit.length / 3
    this.reserve(n)
    if (r > this.widest) this.widest = r
    const k = pack(color), f = this.f32, u = this.u32
    for (let i = 0, w = this.count * MESH_WORDS; i < n; i++, w += MESH_WORDS) {
      const x = unit[i * 3], y = unit[i * 3 + 1], z = unit[i * 3 + 2]
      f[w] = cx + x * r; f[w + 1] = cy + y * r; f[w + 2] = cz + z * r; f[w + 3] = x; f[w + 4] = y; f[w + 5] = z
      u[w + 6] = k; f[w + 7] = id; f[w + 8] = r; f[w + 9] = ball
    }
    this.count += n
  }
  /**
   * An axis-aligned box from (x0, y0, z0) to (x1, y1, z1). `colors` gives each face's colour by the way it faces:
   * front (toward the viewer), top, end (left and right), under, back.
   */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colors: { front: string; top: string; end: string; under: string; back?: string }, id = 0, floor = 0) {
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], colors.front, id, floor)
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0], colors.top, id, floor)
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], colors.under, id, floor)
    this.quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], colors.end, id, floor)
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], colors.end, id, floor)
    this.quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], colors.back ?? colors.end, id, floor)
  }
  /**
   * A side-view outline (x, y pairs) pushed from `z0` to `z1`: both caps and every side. For shadows only, so one
   * colour serves. False when the outline cannot be triangulated.
   */
  prism(points: readonly number[], z0: number, z1: number, color: string, id: number) {
    const n = points.length / 2
    if (n < 3) return false
    const triangles: number[] = []
    if (!earClip(points, triangles)) return false
    // earClip writes five floats a vertex (x, y and three coverage terms).
    for (let k = 0; k + 14 < triangles.length; k += 15) {
      const a = [triangles[k], triangles[k + 1]], b = [triangles[k + 5], triangles[k + 6]], c = [triangles[k + 10], triangles[k + 11]]
      this.triangle([a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z0], [0, 0, -1], color, id)
      this.triangle([a[0], a[1], z1], [c[0], c[1], z1], [b[0], b[1], z1], [0, 0, 1], color, id)
    }
    const clockwise = signedArea(points) > 0
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = points[i * 2], ay = points[i * 2 + 1], bx = points[j * 2], by = points[j * 2 + 1]
      const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy) || 1
      const normal: Vec3 = clockwise ? [dy / length, -dx / length, 0] : [-dy / length, dx / length, 0]
      this.quad([ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1], normal, color, id)
    }
    return true
  }
  /** Mark the start of a range, and close it. */
  start() { return this.count }
  range(first: number): MeshRange { return { first, count: this.count - first } }
  /** The vertices built, as a view (valid until the next build). */
  get view() { return new Float32Array(this.f32.buffer, 0, this.count * MESH_WORDS) }
  /** A copy of the vertices, for a buffer kept on the GPU. */
  copy() { return this.f32.slice(0, this.count * MESH_WORDS) }
}
