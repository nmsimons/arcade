/**
 * Charging bays and pods as housings (docs/jumping-3d-renderer.md, section 5): today's capsule shell, a ring round
 * the recess, standing out from the back wall to just behind the play plane, so the robot sleeping in it is inside
 * it and whatever walks past goes in front of it, and its glass cover is a plate over the recess's mouth. The cradle stays on the wall at the recess's
 * back; the sill is a block on the floor across the mouth. Form values only: the ring's front is today's shell
 * colour, its outer faces a step lighter on top and darker at the ends, the recess's sides its dark lining.
 */
import { faceValues } from './palette3d.ts'
import { WALL_Z } from './space.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'

/**
 * The housing's front: behind the walking line, so a figure on the play plane (12 deep either side of it) passes in
 * front of a pod rather than through its sides. The owner: "Rbot and player pods allow walking through the side but
 * they are 3D things now and should act like it."
 */
export const BAY_FRONT_Z = 20
/** Where a robot sleeping in a pod stands, inside the recess; it steps forward out of it as the glass opens. */
export const POD_SLEEP_Z = 40
/** The sill: the pod's own floor, this far above the room's, its front edge just proud of the housing's. */
export const POD_FLOOR = 10, SILL_FRONT_Z = BAY_FRONT_Z - 2
/**
 * How far above the room's floor a figure at depth `z` in a pod stands: on the pod's floor while it is over the sill,
 * and down to the room's as it comes forward off the sill's front edge. On the room's floor all the way back, its
 * shins went through the sill's top (the owner: "the player appears to be inside the floor of the pod").
 */
export function podLift(z: number, size = 1) {
  // The ankle is at the centre of the body. Wait for the back boot to clear
  // the sill before descending, including the wider boot of the larger Rbot.
  const t = Math.max(0, Math.min(1, z / (SILL_FRONT_Z - 6.1 * size)))
  return POD_FLOOR * t * t * (3 - 2 * t)
}
const SHELL = '#718178', LINING = '#34463d', SILL = '#87958b'
const ARC_STEPS = 8

type Point = readonly [number, number]
/** A rounded rectangle's outline, clockwise from its bottom left corner, the same number of points for any size. */
function outline(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: readonly [number, number, number, number]) {
  const points: Point[] = []
  const arc = (cx: number, cy: number, r: number, from: number) => {
    for (let k = 0; k <= ARC_STEPS; k++) { const a = from + k / ARC_STEPS * Math.PI / 2; points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]) }
  }
  arc(x + bl, y + h - bl, bl, Math.PI / 2)
  arc(x + tl, y + tl, tl, Math.PI)
  arc(x + w - tr, y + tr, tr, Math.PI * 1.5)
  arc(x + w - br, y + h - br, br, 0)
  return points
}

/** One bay's housing at `entrance` (its floor centre), today's width scale applied across. */
export function bayHousing(mesh: MeshBuilder, entrance: { x: number; y: number }, widthScale: number, id: number) {
  const { x, y } = entrance, s = widthScale
  const outer = outline(x - 47 * s, y - 126, 94 * s, 124, [32, 32, 7, 7]), inner = outline(x - 36 * s, y - 114, 72 * s, 104, [25, 25, 3, 3])
  const shell = faceValues(SHELL), lining = faceValues(LINING)
  const n = outer.length
  const faceOf = (nx: number, ny: number, values: typeof shell) => ny < -.5 ? values.top : ny > .5 ? values.under : Math.abs(nx) > .01 ? values.end : values.body
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, o0 = outer[i], o1 = outer[j], i0 = inner[i], i1 = inner[j]
    // The ring's front, between the two outlines.
    mesh.quad([o0[0], o0[1], BAY_FRONT_Z], [o1[0], o1[1], BAY_FRONT_Z], [i1[0], i1[1], BAY_FRONT_Z], [i0[0], i0[1], BAY_FRONT_Z], [0, 0, -1], shell.body, id)
    // Its outer face back to the wall, facing out (the outline runs clockwise on screen).
    const ex = o1[0] - o0[0], ey = o1[1] - o0[1], el = Math.hypot(ex, ey) || 1, onx = -ey / el, ony = ex / el
    const wall = (p: Point): Vec3 => [p[0], p[1], WALL_Z], front = (p: Point): Vec3 => [p[0], p[1], BAY_FRONT_Z]
    if (i !== n - 1) mesh.quad(front(o0), wall(o0), wall(o1), front(o1), [-onx, -ony, 0], faceOf(-onx, -ony, shell), id)
    // The recess's lining, facing in.
    const fx = i1[0] - i0[0], fy = i1[1] - i0[1], fl = Math.hypot(fx, fy) || 1, inx = -fy / fl, iny = fx / fl
    if (i !== n - 1) mesh.quad(front(i0), front(i1), wall(i1), wall(i0), [inx, iny, 0], faceOf(inx, iny, lining), id)
  }
  // The sill across the mouth, on the floor.
  const sill = faceValues(SILL)
  mesh.box(x - 51 * s, y - POD_FLOOR, SILL_FRONT_Z, x + 51 * s, y, WALL_Z, { front: sill.body, top: sill.top, end: sill.end, under: sill.under }, id)
}
