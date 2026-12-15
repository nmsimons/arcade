import type { Platform } from '../characterTypes.ts'
import { CUT_Z, WALL_Z, planeScale, vanishingPoint } from './space.ts'
import type { View3D } from './space.ts'

/**
 * How much of the wall a deck's lower edge at `y` hides from the eye, in world units. The eye is always above the view
 * (its foot on the play plane LENS tan(PITCH) above the view's middle), so it looks down past every deck: the deck runs
 * from the cut to the wall, and its near lower edge hides the wall under it, more the further below the eye it is.
 */
export function wallHidden(view: View3D, y: number) {
  return Math.max(0, y - vanishingPoint(view).y) * (planeScale(CUT_Z) / planeScale(WALL_Z) - 1)
}

interface Area { x: number; y: number; w: number; h: number }

/** The lowest solid edge of `s` directly above `y` along the column at `x`, or -Infinity. */
function edgeAbove(s: Platform, x: number, y: number) {
  if (!s.polygon) return s.x <= x && x <= s.x + s.w && s.y + s.h <= y ? s.y + s.h : -Infinity
  let best = -Infinity
  const points = s.polygon, lx = x - s.x
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length]
    if ((ax <= lx) === (bx <= lx) || ax === bx) continue
    const cy = s.y + ay + (by - ay) * (lx - ax) / (bx - ax)
    if (cy <= y) best = Math.max(best, cy)
  }
  return best
}

/** The highest solid edge of `s` directly below `y` along the column at `x`, or Infinity (boxes only). */
const edgeBelow = (s: Platform, x: number, y: number) => !s.polygon && s.x <= x && x <= s.x + s.w && s.y >= y ? s.y : Infinity

/**
 * Wall art that today's shows whole but that sits just under a deck slides down the wall until the deck's edge does not
 * hide it from this view (polish C2), with a unit to spare: the levels stay as authored and every piece still reads. It
 * slides at most until its middle meets what is under it (an art's area is often taller than what is drawn in it).
 */
export function clearOfStructure<T extends Area>(art: T, solids: readonly Platform[], view: View3D, floor = Infinity): T {
  const middle = art.y + art.h / 2, columns = [art.x + 1, art.x + art.w / 2, art.x + art.w - 1]
  let ceiling = -Infinity, ground = floor
  for (const s of solids) {
    if (s.looseProp || s.profile) continue
    for (const x of columns) { ceiling = Math.max(ceiling, edgeAbove(s, x, middle)); ground = Math.min(ground, edgeBelow(s, x, middle)) }
  }
  if (ceiling === -Infinity) return art
  const down = Math.min(ceiling + wallHidden(view, ceiling) + 1 - art.y, ground - art.y - art.h / 2)
  return down > 0 ? { ...art, y: art.y + down } : art
}
