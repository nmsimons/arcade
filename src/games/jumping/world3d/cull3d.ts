/**
 * What the 3D renderer's replay may leave out (gl3d.ts): a pass that can touch no pixel of the canvas. A retained
 * scene (the wall, the terrain's fronts, the ground cover's rows) is built once for the whole level and replayed each
 * frame, and before this every one of its passes was issued wherever the camera stood, so its draws grew with the
 * level, not with what is in view. Today's renderer skips them the same way (webgl/glFrame.ts).
 *
 * A pass's box bounds every vertex it draws, in world units on its plane (webgl/recorder.ts and scene.ts widen a
 * stroke's for its width and its thin coverage), and its plane's transform is the one its vertices are drawn with,
 * so a box wholly off the canvas means none of its samples are on it: nothing it writes, colour, depth or stencil,
 * is ever read on screen. A clip off the canvas marks no sample on it, so everything inside it, which draws only
 * where it marked, draws nothing either, up to and including its unclip, which then has nothing to undo.
 */
import type { Box } from '../webgl/recorder.ts'
import type { Pass } from '../webgl/scene.ts'

/** Device pixels the canvas is widened by: more than any float rounding of a vertex, so nothing that touches it is left out. */
export const CULL_MARGIN = 2

/** World units on a plane to canvas pixels; with none, the camera's play plane. */
export interface CullPlane { scale: number; e: number; f: number }
export interface CullView { x: number; y: number; zoom: number; width: number; height: number }

/** Whether `box`, drawn on `plane`, reaches the canvas `view` draws into. */
export function reachesCanvas(box: Box, plane: CullPlane | undefined, view: CullView) {
  const scale = plane?.scale ?? view.zoom, e = plane?.e ?? -view.x * view.zoom, f = plane?.f ?? -view.y * view.zoom
  return box.x1 * scale + e >= -CULL_MARGIN && box.x0 * scale + e <= view.width + CULL_MARGIN
    && box.y1 * scale + f >= -CULL_MARGIN && box.y0 * scale + f <= view.height + CULL_MARGIN
}

/**
 * Whether the replay leaves out `passes[i]`, drawn on `plane`: -1 to draw it, else the index of the last pass it
 * leaves out with it (a clip's unclip, past all it holds). A mesh, a scene or an effect has no box and is decided by
 * what it holds; an unclip is left out only with its clip, since a drawn clip's mark must always be undone.
 */
export function leftOutThrough(passes: readonly Pass[], i: number, plane: CullPlane | undefined, view: CullView) {
  const pass = passes[i]
  switch (pass.kind) {
    case 'clip': return reachesCanvas(pass.box, plane, view) ? -1 : pass.end
    case 'clear': case 'direct': case 'stencil-fill': case 'stroke-once': case 'thin-max': return reachesCanvas(pass.box, plane, view) ? -1 : i
    default: return -1
  }
}
