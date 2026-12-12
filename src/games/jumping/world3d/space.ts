/**
 * The room's space for the 3D renderer (docs/jumping-3d-renderer.md, section 4): `x` right and `y` down exactly as
 * the level's coordinates, `z` into the screen, zero on the play plane. One perspective camera looks straight along
 * `z`, `EYE_DISTANCE` in front of the play plane and `EYE_ABOVE` above the middle of the view, its frustum shifted so
 * the play plane fills the view exactly as today's camera does.
 *
 * Flat art lies on planes of constant `z`. Seen through this camera a plane is the play plane scaled about the
 * vanishing point `V` by `s(z)`, so each plane has its own two-dimensional transform to the screen (`planeDevice`),
 * which the recorder gives the art drawn on it: pixel snapping sees the truth there. Its offset is rounded to whole
 * canvas pixels, as the camera's is today, so a plane's lettering and hairlines stay crisp as the view moves. Solids
 * go through the true projection, nudged by the same rounding at the planes they meet (`rounding`), so their faces
 * meet the flat art on those planes without a seam.
 */
import type { Matrix } from '../webgl/artPath.ts'

/** The front of everything built into the room: the section's cut. */
export const CUT_Z = -20
/** The back wall. */
export const WALL_Z = 76
/** A lamp's bulb. */
export const LAMP_Z = -10
/** How far above the middle of the view, and in front of the play plane, the eye is. */
export const EYE_ABOVE = 1000
export const EYE_DISTANCE = 6000
/** The depth buffer spans this far either side of the play plane. */
export const DEPTH_RANGE = 300

/** How much a plane at `z` is scaled about the vanishing point. */
export const planeScale = (z: number) => EYE_DISTANCE / (EYE_DISTANCE + z)

export interface View3D { x: number; y: number; zoom: number; width: number; height: number }

/** The vanishing point, in world units: above the middle of the view, following the camera in both axes. */
export function vanishingPoint(view: View3D) {
  return { x: view.x + view.width / view.zoom / 2, y: view.y + view.height / view.zoom / 2 - EYE_ABOVE }
}

/** The exact transform from world units on the plane at `z` to canvas pixels, before rounding. */
function exactDevice(view: View3D, z: number): Matrix {
  const s = planeScale(z), v = vanishingPoint(view), a = s * view.zoom
  return { a, b: 0, c: 0, d: a, e: (v.x * (1 - s) - view.x) * view.zoom, f: (v.y * (1 - s) - view.y) * view.zoom }
}

/** The plane at `z`'s transform to the screen, its offset on whole canvas pixels. */
export function planeDevice(view: View3D, z: number): Matrix {
  const m = exactDevice(view, z)
  return { ...m, e: Math.round(m.e), f: Math.round(m.f) }
}

/** How far rounding moved the planes at the cut, the play plane and the wall, in canvas pixels: (x, y) for each. */
export function rounding(view: View3D) {
  const at = (z: number) => { const m = exactDevice(view, z); return [Math.round(m.e) - m.e, Math.round(m.f) - m.f] as const }
  return { cut: at(CUT_Z), play: at(0), wall: at(WALL_Z) }
}

/** The depth buffer's value for `z`, as the projection writes it: ordinary projective depth over the room. */
export function depthOf(z: number) {
  const n = EYE_DISTANCE - DEPTH_RANGE, f = EYE_DISTANCE + DEPTH_RANGE, d = EYE_DISTANCE + z
  return (f + n) / (f - n) - 2 * f * n / ((f - n) * d)
}

/** Where a world point at depth `z` lands on the canvas, in canvas pixels (unrounded). */
export function project(view: View3D, x: number, y: number, z: number) {
  const m = exactDevice(view, z)
  return { x: m.a * x + m.e, y: m.d * y + m.f }
}

/** The world rectangle the view shows on the plane at `z`. */
export function planeBounds(view: View3D, z: number) {
  const m = exactDevice(view, z)
  return { x: -m.e / m.a, y: -m.f / m.d, w: view.width / m.a, h: view.height / m.d }
}
