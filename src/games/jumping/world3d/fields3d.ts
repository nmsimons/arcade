/**
 * The side view's light fields beyond today's lamp shadows (docs/jumping-3d-renderer.md sections 6.2 and 6.3): the
 * slim shadows of what stands proud of the wall, and by day the sun through the roof lights. All of it is outlines
 * in the side view, drawn into a layer of the mask as triangles in the mask's canvas pixels, so every edge is a
 * straight one.
 */
import type { CasterGroup } from '../lightingModel.ts'
import type { ShadowBatch } from '../lightingGpuShadows.ts'
import { daylightShadowPolygons } from '../daylight.ts'

/** A thing standing proud of the wall, as its outline: each point with how far it stands proud there. */
export type Fitting = readonly (readonly [number, number, number])[]
export interface MaskRect { x: number; y: number; w: number; h: number; zoom: number }

/**
 * The roof lights: slots across the room's ceiling on a fixed module along the building, as the prototype's bands
 * are (spatialRoom.ts drawRearWall): a wide one, and a narrow one a little before it.
 */
export const ROOF_MODULE = 2640, ROOF_ORIGIN = 290
export const ROOF_SLOTS = [{ at: -120, width: 30 }, { at: 0, width: 410 }] as const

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
 * unit direction at a point) as far as it stands proud there, then each of `standing` moved whole by `thrown` (by
 * default that far too). Returns the run of vertices it added.
 */
export function fittingShadows(fittings: readonly Fitting[], away: (x: number, y: number) => readonly [number, number], mask: MaskRect, out: number[],
  standing: readonly Fitting[] = [], thrown?: (x: number, y: number, proud: number) => readonly [number, number]) {
  const start = out.length / 2, triangles = new Triangles(mask)
  const cast = (outline: Fitting) => outline.map(([x, y, proud]) => { const [ux, uy] = away(x, y); return [x + ux * proud, y + uy * proud] as const })
  for (const outline of fittings) {
    if (!reaches(outline, mask, 12)) continue
    const far = cast(outline)
    for (let i = 0; i < outline.length; i++) {
      const j = (i + 1) % outline.length
      triangles.polygon([outline[i], outline[j], far[j], far[i]])
    }
  }
  // What stands well out from the wall (a ladder's stiles and rungs, ladders3d.ts): its outline moved away from the
  // light, not swept, so a thin part far from the wall casts its own shape on it. A lamp gives its own `thrown`, one
  // that keeps straight things straight (lampThrow).
  for (const outline of standing) {
    const far = thrown ? outline.map(([x, y, proud]) => thrown(x, y, proud)) : cast(outline)
    if (reaches(far.map(([x, y]) => [x, y, 0] as const), mask, 0)) triangles.polygon(far)
  }
  out.push(...triangles.vertices)
  return { start, count: out.length / 2 - start }
}

/** How far in front of a standing thing a lamp's light is taken to come from, for the thing's shadow on the wall. */
const LAMP_THROW = 330
/**
 * Where a lamp at `light` throws the shadow of a point standing `proud` in front of the wall: away from the lamp in
 * proportion to its distance from it, as a point light does. A straight stile's shadow is then straight and its rungs
 * lie between the stiles' shadows. Moved a fixed distance away from the lamp instead, as the slim shadows are, a tall
 * stile's shadow was the chord between its ends and each rung's fell beside it.
 */
export const lampThrow = (light: { x: number; y: number }) => (x: number, y: number, proud: number) =>
  [x + (x - light.x) * proud / LAMP_THROW, y + (y - light.y) * proud / LAMP_THROW] as const

/**
 * The sun's field over the mask: structure's shadows along the sun as today's day casts them, in one batch. Loose
 * things cast their strips apart (strips3d.ts), and the roof lights' shafts are worked out in the shader (gl3d.ts).
 */
export function daylightField(structures: readonly CasterGroup[], mask: MaskRect, roomWidth: number, roomHeight: number) {
  const bounds = { x: mask.x, y: mask.y, w: mask.w, h: mask.h }
  const W = mask.w * mask.zoom, H = mask.h * mask.zoom
  const vertices: number[] = [0, 0, W, 0, W, H, 0, 0, W, H, 0, H], batches: ShadowBatch[] = []
  // Structure, as today's day shadows it.
  {
    const start = vertices.length / 2, triangles = new Triangles(mask)
    for (const polygon of daylightShadowPolygons(structures.flatMap(group => group.boundary ?? []), bounds, roomWidth, roomHeight)) triangles.polygon(polygon)
    vertices.push(...triangles.vertices)
    if (triangles.count) batches.push({ start, shadows: triangles.count, bodies: 0, opacity: 1 })
  }
  return { vertices, batches }
}

/** A board, sign or placard on the wall, `proud` in front of it, as a fitting. */
export function rectFitting(r: { x: number; y: number; w: number; h: number }, proud: number): Fitting {
  return [[r.x, r.y, proud], [r.x + r.w, r.y, proud], [r.x + r.w, r.y + r.h, proud], [r.x, r.y + r.h, proud]]
}
