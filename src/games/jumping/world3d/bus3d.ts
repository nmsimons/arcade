/**
 * The bus at the end, as a solid, and its stop's paving (docs/jumping-bus-ending.md). It stands in the road against the
 * kerb with its back to us at the cut, its body running away into the room's depth, so the eye sees its roof and, off
 * to one side, a sliver of its flank. Its back is today's rear view, laid out to stand on its wheels
 * (busEndingRender.ts drawBusStanding), raised on them by the road's drop so its roof stays where the solid the robot
 * can stand on has it (goal.ts busBody).
 *
 * Leaving, it drives straight back along the road to the ground's far edge as a solid, getting smaller on the distance
 * model the painted road uses (busRoad.ts busRoute), and hands over there, at the same size and place, to the bus
 * painted on the sky's plane, which climbs the painted road and goes over the hill (frame3d.ts).
 */
import type { Goal } from '../goal.ts'
import { boardingDoor, busEndingFrame } from '../busEnding.ts'
import type { BusEnding } from '../busEnding.ts'
import { BUS_CONTACT, BUS_CONTACT_CORE, BUS_STANDING, BUS_UNDER, BUS_WHEELS, TYRE_SIDE, busUnderDepth, treadBands, tyreRadius } from '../busEndingRender.ts'
import { BUS_BODY, BUS_ROAD, CENTRE_DASH, busRoute } from '../busRoad.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { CUT_Z, WALL_Z } from './space.ts'

/** The body's length through the depth, parked: from the cut nearly to the ground's far edge. */
export const BUS_LENGTH = WALL_Z - 6 - CUT_Z
const UNDER = '#2b332e'
/** The ground under it, in its shade. */
export const BUS_SHADE = 'rgba(22,30,24,.6)'

export interface BusPlacement {
  /** Its middle, the road under its wheels, its back's depth, and the ground its rear view stands on (raised by the road's drop). */
  x: number; y: number; z: number; ground: number
  scale: number
  door: number
  cabin: ReturnType<typeof busEndingFrame>['cabin']
}

/** Where the bus stands in the room this frame, or null once it has left the room for the painted road (or gone). */
export function busPlacement(goal: Goal, ending: BusEnding | undefined, boarding: number, drop: number): BusPlacement | null {
  const road = goal.y + drop
  if (!ending) return { x: goal.x, y: road, z: CUT_Z, ground: goal.y, scale: 1, door: boardingDoor(boarding), cabin: null }
  const frame = busEndingFrame(ending), route = busRoute(goal, ending.elapsed, drop)
  if (route.at !== 'room') return null
  const s = route.scale
  return { x: goal.x, y: road, z: CUT_Z + (WALL_Z - CUT_Z) * route.depth, ground: road - drop * s, scale: s, door: frame.door, cabin: frame.cabin }
}

/**
 * Where the bus painted on the sky's plane is this frame, once it is on the painted road (`at: 'far'`): only behind a
 * landscape, where the road away is painted (frame3d.ts). Without one nothing carries the bus on past the ground's far
 * edge (docs/jumping-3d-stabilization.md, item 6).
 */
export function busFarRoute(goal: Goal, ending: BusEnding | undefined, drop: number, landscape: boolean) {
  return landscape && ending ? busRoute(goal, ending.elapsed, drop) : undefined
}

/** The body behind its back and its wheels. */
export function busSolid(mesh: MeshBuilder, at: BusPlacement, id: number, floor: number) {
  const { half, roof, corner, clearance, skirt } = BUS_STANDING, s = at.scale
  const z0 = at.z + .1, z1 = at.z + BUS_LENGTH * s
  const p = (x: number, up: number, z: number): Vec3 => [at.x + x * s, at.ground - up * s, z]
  // The outline as seen from behind, clockwise from the bottom left: flank, rounded shoulder, roof, shoulder, flank.
  const outline: { x: number; up: number; color: string }[] = [{ x: -half, up: clearance, color: BUS_BODY.skirt }, { x: -half, up: skirt, color: BUS_BODY.flank }]
  const arc = (cx: number, from: number, to: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = from + (to - from) * i / 4
      outline.push({ x: cx + Math.cos(a) * corner, up: roof - corner + Math.sin(a) * corner, color: i < 2 === (cx < 0) ? BUS_BODY.flank : BUS_BODY.roof })
    }
  }
  arc(-half + corner, Math.PI, Math.PI / 2)
  arc(half - corner, Math.PI / 2, 0)
  outline.push({ x: half, up: skirt, color: BUS_BODY.skirt }, { x: half, up: clearance, color: UNDER })
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length], dx = b.x - a.x, dy = b.up - a.up, length = Math.hypot(dx, dy) || 1
    mesh.quad(p(a.x, a.up, z1), p(b.x, b.up, z1), p(b.x, b.up, z0), p(a.x, a.up, z0), [-dy / length, -dx / length, 0], a.color, id, floor)
  }
  // Under it, the road in its shade on a screen behind the back tyres (busEndingRender.ts BUS_UNDER): the camera looks
  // under the body farther than the ground runs, so without it the hill behind showed through, and the robot's legs
  // walking into the side door.
  const gap = clearance + (at.y - at.ground) / s, under = at.z + busUnderDepth(gap, BUS_LENGTH) * s
  for (const band of BUS_UNDER) {
    const x0 = at.x - half * s, x1 = at.x + half * s, y0 = at.y - band.up0 * gap * s, y1 = at.y - band.up1 * gap * s
    mesh.quad([x0, y1, under], [x1, y1, under], [x1, y0, under], [x0, y0, under], [0, 0, -1], band.color, id, floor)
  }
  // The tyres, from the road up under the body: the back of each built in bands, and its sidewalls.
  const r = tyreRadius(gap), bands = treadBands(gap)
  for (const { along, x } of BUS_WHEELS) for (const [a, b] of x) {
    const back = at.z + BUS_LENGTH * s * along
    const q = (x: number, up: number, d: number): Vec3 => [at.x + x * s, at.y - up * s, back + d * s]
    for (const { up0, up1, d0, d1, inset, color } of bands)
      mesh.quad(q(a + inset, up1, d1), q(b - inset, up1, d1), q(b - inset, up0, d0), q(a + inset, up0, d0), [0, 0, -1], color, id, floor)
    for (const [side, nx] of [[a, -1], [b, 1]] as const) for (const { up0, up1, d0, d1, inset } of bands)
      mesh.triangle(q(side - nx * inset, up0, d0), q(side - nx * inset, up1, d1), q(side, r, r), [nx, 0, 0], TYRE_SIDE, id, floor)
  }
}

/**
 * The bus's shadow on the road, under its body and a little wider than it, so the tyres stand in it as they do in the
 * shadow under a real one, and darker in a core under each pair of back tyres. It runs at least to the screen under
 * the body (busEndingRender.ts BUS_UNDER), past the ground's far edge as the bus leaves, so it never comes loose from
 * the bus at the hand-over.
 */
export function busShade(mesh: MeshBuilder, at: BusPlacement) {
  const s = at.scale, y = at.y - .3, gap = BUS_STANDING.clearance + (at.y - at.ground) / s
  const under = at.z + busUnderDepth(gap, BUS_LENGTH) * s, front = Math.max(under, Math.min(WALL_Z, at.z + BUS_LENGTH * s))
  const patch = (x0: number, x1: number, z0: number, z1: number, color: string, lift = 0) => {
    z0 = Math.max(CUT_Z, z0)
    if (z1 > z0) mesh.quad([at.x + x0 * s, y - lift, z1], [at.x + x1 * s, y - lift, z1], [at.x + x1 * s, y - lift, z0], [at.x + x0 * s, y - lift, z0], [0, -1, 0], color)
  }
  const w = BUS_STANDING.half + 3
  patch(-w, w, at.z + 1, front, BUS_SHADE)
  const back = at.z + BUS_LENGTH * s * BUS_WHEELS[0].along
  for (const [a, b] of BUS_CONTACT) patch(a, b, back - 1.5 * s, under, BUS_CONTACT_CORE, .05)
}

/** The stop's paving colours: the sidewalk, its kerb stone, the road and its centre line. */
export const PAVING = { sidewalk: '#c4bfad', kerb: '#d3cfbf', kerbFace: '#aaa595', road: '#6b6f69', line: '#d8d4ba'} as const
/** The sidewalk's edging stone, wide. */
export const EDGING = 6

/**
 * The stop's paving through the room's depth, a hair over the ground's tops: the sidewalk at the ground line, the
 * kerb stone along its edge and the kerb's face down to the road, and the road in its bed, with its centre line.
 */
export function busPaving(mesh: MeshBuilder, goal: Goal, drop: number, right: number) {
  const top = (x0: number, x1: number, y: number, color: string) => mesh.quad([x0, y, WALL_Z], [x1, y, WALL_Z], [x1, y, CUT_Z], [x0, y, CUT_Z], [0, -1, 0], color)
  const r = BUS_ROAD, kerb = goal.x + r.kerb, road = goal.y + drop, end = Math.min(right, goal.x + r.right)
  top(goal.x + r.sidewalk, kerb - r.kerbStone, goal.y - .2, PAVING.sidewalk)
  top(kerb - r.kerbStone, kerb, goal.y - .25, PAVING.kerb)
  if (drop > 0) mesh.quad([kerb + .2, goal.y, CUT_Z], [kerb + .2, goal.y, WALL_Z], [kerb + .2, road, WALL_Z], [kerb + .2, road, CUT_Z], [1, 0, 0], PAVING.kerbFace)
  top(kerb, end, road - .2, PAVING.road)
  // Where the sidewalk meets the grass, an edging stone.
  top(goal.x + r.sidewalk, goal.x + r.sidewalk + EDGING, goal.y - .3, PAVING.kerb)
  const c = goal.x + r.centre
  for (let start = CUT_Z + CENTRE_DASH.start; start < WALL_Z; start += CENTRE_DASH.period) {
    const z = Math.max(CUT_Z, start), z1 = Math.min(WALL_Z, start + CENTRE_DASH.length)
    if (z1 <= z) continue
    const w = CENTRE_DASH.width / 2
    mesh.quad([c - w, road - .3, z1], [c + w, road - .3, z1], [c + w, road - .3, z], [c - w, road - .3, z], [0, -1, 0], PAVING.line)
  }
}
