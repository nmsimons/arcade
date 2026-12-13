/**
 * The bus at the end, as a solid: it stands on the ground with its back to us at the cut, its body running away
 * into the room's depth, so the eye sees its roof and, off to one side, a sliver of its flank. Its back is today's
 * rear view, laid out to stand on its wheels (busEndingRender.ts drawBusStanding); in the side view the same art
 * hung in front of the ground, its wheels below the ground line, which in a room with depth read as a bus sunk into
 * the grass (the owner: "the bus at the end isn't right at all anymore. It was optimized for the 2D look").
 *
 * Leaving, it drives away into the depth on its wheels, growing smaller as today's does, up the ground's top to its
 * far edge and down behind it, where the ground hides it. The sky is tested in depth far behind the back wall's
 * plane (frame3d.ts SKY), so the bus is seen against it past the ground's edge.
 */
import type { Goal } from '../goal.ts'
import { goalEase } from '../goal.ts'
import { boardingDoor, busEndingFrame } from '../busEnding.ts'
import type { BusEnding } from '../busEnding.ts'
import { BUS_STANDING } from '../busEndingRender.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { CUT_Z, WALL_Z } from './space.ts'

/** The body's length through the depth, parked: from the cut nearly to the ground's far edge. */
const LENGTH = WALL_Z - 6 - CUT_Z
/** How far into the depth its back travels as it leaves, and how far it has sunk behind the ground's edge at the last. */
const TRAVEL = 300, SINK = 96
/** How far through leaving (0 to 1) its back passes the ground's far edge. */
const EDGE = (WALL_Z - CUT_Z) / TRAVEL
const ROOF = '#e0ddc9', FLANK = '#bbb7a1', SKIRT = '#66796a', UNDER = '#2b332e', TYRE = '#303b35', TYRE_TOP = '#3a4640'
/** The ground under it, in its shade. */
export const BUS_SHADE = 'rgba(22,30,24,.34)'

export interface BusPlacement {
  /** Its middle, the ground under its wheels, and its back's depth. */
  x: number; y: number; z: number
  scale: number
  door: number
  cabin: ReturnType<typeof busEndingFrame>['cabin']
}

/** Where the bus stands this frame, or null once it has gone. */
export function busPlacement(goal: Goal, ending: BusEnding | undefined, boarding: number): BusPlacement | null {
  if (!ending) return { x: goal.x, y: goal.y, z: CUT_Z, scale: 1, door: boardingDoor(boarding), cabin: null }
  const frame = busEndingFrame(ending)
  if (!frame.busVisible || frame.busScale <= .002) return null
  const away = 1 - frame.busScale, over = Math.max(0, (away - EDGE) / (1 - EDGE))
  return { x: goal.x, y: goal.y + SINK * goalEase(over), z: CUT_Z + TRAVEL * away, scale: frame.busScale, door: frame.door, cabin: frame.cabin }
}

/** The body behind its back, its wheels, and (as `shade`) the ground in its shade. */
export function busSolid(mesh: MeshBuilder, at: BusPlacement, id: number, floor: number) {
  const { half, roof, corner, clearance, skirt } = BUS_STANDING, s = at.scale
  const z0 = at.z + .1, z1 = at.z + LENGTH * s
  const p = (x: number, up: number, z: number): Vec3 => [at.x + x * s, at.y - up * s, z]
  // The outline as seen from behind, clockwise from the bottom left: flank, rounded shoulder, roof, shoulder, flank.
  const outline: { x: number; up: number; color: string }[] = [{ x: -half, up: clearance, color: SKIRT }, { x: -half, up: skirt, color: FLANK }]
  const arc = (cx: number, from: number, to: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = from + (to - from) * i / 4
      outline.push({ x: cx + Math.cos(a) * corner, up: roof - corner + Math.sin(a) * corner, color: i < 2 === (cx < 0) ? FLANK : ROOF })
    }
  }
  arc(-half + corner, Math.PI, Math.PI / 2)
  arc(half - corner, Math.PI / 2, 0)
  outline.push({ x: half, up: skirt, color: SKIRT }, { x: half, up: clearance, color: UNDER })
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length], dx = b.x - a.x, dy = b.up - a.up, length = Math.hypot(dx, dy) || 1
    mesh.quad(p(a.x, a.up, z1), p(b.x, b.up, z1), p(b.x, b.up, z0), p(a.x, a.up, z0), [-dy / length, -dx / length, 0], a.color, id, floor)
  }
  // Wheels: a pair under its back and a pair under its front.
  const tyre = { front: TYRE, top: TYRE_TOP, end: TYRE, under: TYRE, back: TYRE }
  for (const along of [.06, .78]) for (const side of [-1, 1]) {
    const x0 = side < 0 ? -65 : 50, w0 = at.z + LENGTH * s * along
    mesh.box(at.x + x0 * s, at.y - (clearance + 4) * s, w0, at.x + (x0 + 15) * s, at.y, w0 + 26 * s, tyre, id, floor)
  }
}

/** The ground under the bus, in its shade: a patch just over the ground from its back to its front. */
export function busShade(mesh: MeshBuilder, at: BusPlacement) {
  const s = at.scale, x0 = at.x - 68 * s, x1 = at.x + 68 * s, y = at.y - .3, z0 = at.z + 1, z1 = Math.min(WALL_Z, at.z + LENGTH * s)
  if (z1 > z0 && at.z < WALL_Z) mesh.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, -1, 0], BUS_SHADE)
}
