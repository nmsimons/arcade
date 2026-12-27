/**
 * The room's space for the 3D renderer (docs/jumping-3d-renderer.md, section 4): `x` right and `y` down exactly as
 * the level's coordinates, `z` into the screen, zero on the play plane. One perspective camera looks straight along
 * `z`, `LENS` in front of the play plane, its frustum shifted so the play plane fills the view exactly as today's
 * camera does, and `PITCH` above the middle of the view. The eye belongs to the camera and to nothing else: when the
 * robot moves and the camera does not, not one pixel of the room changes. The deck and the lens are the Codex
 * prototype's (`spatial.ts` there); its eye's habit of following the robot's height is not taken.
 *
 * Flat art lies on planes of constant `z`. Seen through this camera a plane is the play plane scaled about the
 * vanishing point `V` by `s(z)`, so each plane has its own two-dimensional transform to the screen (`planeDevice`),
 * which the recorder gives the art drawn on it: pixel snapping sees the truth there. Its offset is rounded to whole
 * canvas pixels, as the camera's is today, so a plane's lettering and hairlines stay crisp as the view moves. Solids
 * go through the true projection, nudged by the same rounding at the planes they meet (`rounding`), so their faces
 * meet the flat art on those planes without a seam.
 */
import { PIXEL_TOLERANCE } from '../pixelGrid.ts'
import type { Matrix } from '../webgl/artPath.ts'

/** The front of everything built into the room: the section's cut. */
export const CUT_Z = -42
/** The back wall. */
export const WALL_Z = 106
/**
 * How far either side of the play plane a figure's shadow reaches on a crate: a crate's top takes
 * it and its front, further forward than this, takes none. A ball takes it whatever its depth: limited to this, the
 * shadow was an arc along the ball's rim, which read as an outline.
 */
export const THIN_SHADOW_REACH = 19
/**
 * How deep a loose thing's shadow strip is across the surface under it: about a crate. It starts at the thing's own
 * contact with the surface and runs back toward the wall, so the thing is always in front of its shadow (section 6.2).
 */
export const STRIP_DEPTH = 48
/** Characters and guns share this identity to receive prop shadows without their own projected silhouettes. */
export const FIGURE_SELF = 1
/** A plane of matter in the air (dust, splash spray): it takes the room's light and shade but no shadow, its own or structure's. */
export const MATTER_SELF = -2
/** How far in front of the play plane the eye is. */
export const LENS = 8100
/** The eye's height above the middle of the view, as an angle. */
export const PITCH = 4.5 * Math.PI / 180
/** The depth buffer spans this far either side of the play plane. */
export const DEPTH_RANGE = 300

/** How much a plane at `z` is scaled about the vanishing point. */
export const planeScale = (z: number) => LENS / (LENS + z)

/** A view of the room: the camera's. */
export interface View3D { x: number; y: number; zoom: number; width: number; height: number }

/** The vanishing point, in world units: the eye's foot on the play plane, `LENS * tan(PITCH)` above the view's middle. */
export function vanishingPoint(view: View3D) {
  return { x: view.x + view.width / view.zoom / 2, y: view.y + view.height / view.zoom / 2 - LENS * Math.tan(PITCH) }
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

/** Match the solid vertex shader's interpolated plane offsets at the body's depth.
 * Move the root to a whole art pixel without rounding any individual vertex. */
export function snapBodyOrigin(view: View3D, offsets: ReturnType<typeof rounding>, x: number, y: number, z: number) {
  const m = exactDevice(view, z)
  const far = z < 0 ? offsets.cut : offsets.wall
  const t = Math.min(1, z / (z < 0 ? CUT_Z : WALL_Z))
  const dx = m.e + offsets.play[0] * (1 - t) + far[0] * t
  const dy = m.f + offsets.play[1] * (1 - t) + far[1] * t
  const snap = (value: number, offset: number) => (Math.round(value * m.a + offset + PIXEL_TOLERANCE) - offset) / m.a
  return { x: snap(x, dx), y: snap(y, dy) }
}

/** The depth buffer's value for `z`, as the projection writes it: ordinary projective depth over the room. */
export function depthOf(z: number) {
  const n = LENS - DEPTH_RANGE, f = LENS + DEPTH_RANGE, d = LENS + z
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
