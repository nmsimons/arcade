/**
 * The side view's light fields beyond today's lamp shadows (docs/jumping-3d-renderer.md sections 6.2 and 6.3): the
 * slim shadows of what stands proud of the wall, and by day the sun through the roof lights. All of it is outlines
 * in the side view, drawn into a layer of the mask as triangles in the mask's canvas pixels, so every edge is a
 * straight one.
 */
import type { Vec } from '../geometry.ts'
import { polygonPoints } from '../geometry.ts'
import type { CasterGroup } from '../lightingModel.ts'
import type { ShadowBatch } from '../lightingGpuShadows.ts'
import { clipShadowPolygon, triangulateCaster } from '../lightingGpuGeometry.ts'
import { DAYLIGHT_DIRECTION, daylightShadowPolygons } from '../daylight.ts'

/** A thing standing proud of the wall, as its outline: each point with how far it stands proud there. */
export type Fitting = readonly (readonly [number, number, number])[]
export interface MaskRect { x: number; y: number; w: number; h: number; zoom: number }

/**
 * The roof lights: slots across the room's ceiling on a fixed module along the building, as the prototype's bands
 * are (spatialRoom.ts drawRearWall): a wide one, and a narrow one a little before it.
 */
const ROOF_MODULE = 2640, ROOF_ORIGIN = 290
const ROOF_SLOTS = [{ at: -120, width: 58 }, { at: 0, width: 820 }] as const

class Triangles {
  readonly vertices: number[] = []
  private mask: MaskRect
  constructor(mask: MaskRect) { this.mask = mask }
  get count() { return this.vertices.length / 2 }
  point(p: readonly number[]) { this.vertices.push((p[0] - this.mask.x) * this.mask.zoom, (p[1] - this.mask.y) * this.mask.zoom) }
  polygon(points: readonly (readonly number[])[]) {
    for (let i = 1; i < points.length - 1; i++) { this.point(points[0]); this.point(points[i]); this.point(points[i + 1]) }
  }
}

/** Whether an outline's box, grown by `grow`, reaches the mask's rectangle. */
function reaches(points: Fitting, mask: MaskRect, grow: number) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return x1 + grow >= mask.x && y1 + grow >= mask.y && x0 - grow <= mask.x + mask.w && y0 - grow <= mask.y + mask.h
}

/**
 * The fittings' slim shadows on the wall, appended to `out`: each outline swept away from the light (`away` gives the
 * unit direction at a point) as far as it stands proud there. Returns the run of vertices it added.
 */
export function fittingShadows(fittings: readonly Fitting[], away: (x: number, y: number) => readonly [number, number], mask: MaskRect, out: number[]) {
  const start = out.length / 2, triangles = new Triangles(mask)
  for (const outline of fittings) {
    if (!reaches(outline, mask, 12)) continue
    const cast = outline.map(([x, y, proud]) => { const [ux, uy] = away(x, y); return [x + ux * proud, y + uy * proud] as const })
    for (let i = 0; i < outline.length; i++) {
      const j = (i + 1) % outline.length
      triangles.polygon([outline[i], outline[j], cast[j], cast[i]])
    }
  }
  out.push(...triangles.vertices)
  return { start, count: out.length / 2 - start }
}

/**
 * The sun's field over the mask: everything outside the roof lights' shafts in shade (one batch: the whole mask, with
 * the shafts as its bodies), then structure's shadows along the sun as today's day casts them, then each loose
 * thing's (crates, balls, the robots, the player) with its own outline kept out of its own shadow. Each shaft runs
 * from the room's top (y 0) down along the sun's 25 degrees.
 */
export function daylightField(structures: readonly CasterGroup[], loose: readonly CasterGroup[], mask: MaskRect, roomWidth: number, roomHeight: number) {
  const bounds = { x: mask.x, y: mask.y, w: mask.w, h: mask.h }
  const W = mask.w * mask.zoom, H = mask.h * mask.zoom
  const quad = [0, 0, W, 0, W, H, 0, 0, W, H, 0, H]
  const vertices: number[] = [...quad], batches: ShadowBatch[] = []
  const append = (triangles: Triangles) => vertices.push(...triangles.vertices)
  const { x: dx, y: dy } = DAYLIGHT_DIRECTION
  const bottom = mask.y + mask.h + 1, run = Math.max(0, bottom) / dy

  // The shafts.
  {
    const start = vertices.length / 2
    vertices.push(...quad)
    const shafts = new Triangles(mask)
    const first = Math.floor((mask.x - run * dx - ROOF_ORIGIN - 1000) / ROOF_MODULE), last = Math.ceil((mask.x + mask.w - ROOF_ORIGIN + 200) / ROOF_MODULE)
    for (let k = first; k <= last; k++) for (const slot of ROOF_SLOTS) {
      const a = ROOF_ORIGIN + k * ROOF_MODULE + slot.at, b = a + slot.width
      const shaft: Vec[] = [[a, 0], [b, 0], [b + run * dx, run * dy], [a + run * dx, run * dy]]
      const clipped = clipShadowPolygon(shaft, bounds)
      if (clipped.length >= 3) shafts.polygon(clipped)
    }
    append(shafts)
    batches.push({ start, shadows: 6, bodies: shafts.count, opacity: 1 })
  }
  // Structure, as today's day shadows it.
  {
    const start = vertices.length / 2, triangles = new Triangles(mask)
    for (const polygon of daylightShadowPolygons(structures.flatMap(group => group.boundary ?? []), bounds, roomWidth, roomHeight)) triangles.polygon(polygon)
    append(triangles)
    if (triangles.count) batches.push({ start, shadows: triangles.count, bodies: 0, opacity: 1 })
  }
  // Loose things: every edge swept along the sun, the thing's own outline then lit again as one front.
  for (const group of loose) {
    const start = vertices.length / 2, shadows = new Triangles(mask), bodies = new Triangles(mask)
    for (const shape of group) {
      if (shape.x > mask.x + mask.w || shape.y > mask.y + mask.h || shape.x + shape.w + (bottom - shape.y) / dy * dx < mask.x) continue
      const points = polygonPoints(shape), reach = (bottom - Math.min(...points.map(p => p[1]))) / dy
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length]
        const polygon = clipShadowPolygon([a, b, [b[0] + reach * dx, b[1] + reach * dy], [a[0] + reach * dx, a[1] + reach * dy]], bounds)
        if (polygon.length >= 3) shadows.polygon(polygon)
      }
      for (const p of triangulateCaster(points)) bodies.point(p)
    }
    if (!shadows.count) continue
    append(shadows); append(bodies)
    batches.push({ start, shadows: shadows.count, bodies: bodies.count, opacity: group.opacity ?? 1 })
  }
  return { vertices, batches }
}

/** A board, sign or placard on the wall, `proud` in front of it, as a fitting. */
export function rectFitting(r: { x: number; y: number; w: number; h: number }, proud: number): Fitting {
  return [[r.x, r.y, proud], [r.x + r.w, r.y, proud], [r.x + r.w, r.y + r.h, proud], [r.x, r.y + r.h, proud]]
}
