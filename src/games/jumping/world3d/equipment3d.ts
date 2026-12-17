import type { Prop, RobotState } from '../challenge.ts'
import type { GadgetKind } from '../gadgets.ts'
import { EMP_PALETTE, ROBOT_PALETTE, TRACTOR_PALETTE } from '../equipmentPalette.ts'
import { robotTop } from '../robotPhysics.ts'
import { propHeight } from '../propGeometry.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { faceValues } from './palette3d.ts'
import { FIGURE_SELF } from './space.ts'

type XY = [number, number]
type Placement = (x: number, y: number, z: number) => Vec3
const front: Vec3 = [0, 0, -1],
  back: Vec3 = [0, 0, 1]
function rounded(l: number, t: number, r: number, b: number, d: number): XY[] {
  const q = 0.293 * d
  return [
    [l + d, t],
    [r - d, t],
    [r - q, t + q],
    [r, t + d],
    [r, b - d],
    [r - q, b - q],
    [r - d, b],
    [l + d, b],
    [l + q, b - q],
    [l, b - d],
    [l, t + d],
    [l + q, t + q],
  ]
}

function model(mesh: MeshBuilder, place: Placement, id: number, floor: number) {
  const face = (points: XY[], z: number, color: string, n = front) => {
    const a = place(...points[0], z)
    for (let i = 2; i < points.length; i++) mesh.triangle(a, place(...points[i - 1], z), place(...points[i], z), n, color, id, floor)
  }
  const rect = (x: number, y: number, w: number, h: number, z: number, color: string) =>
    mesh.quad(place(x, y, z), place(x + w, y, z), place(x + w, y + h, z), place(x, y + h, z), front, color, id, floor)
  // The silhouette is the original outline. Carry it straight through the body,
  // with its side normals in world space even when the body is reflected.
  function shell(points: XY[], z0: number, z1: number, color: string) {
    const tones = faceValues(color)
    // Interpolate a shallow crown across the original silhouette, so the
    // highlight moves with the lamp and the aiming arm. No extra edge strip.
    const rows = points.map((p) => p[1]),
      top = Math.min(...rows),
      bottom = Math.max(...rows)
    const midY = (top + bottom) * 0.5,
      height = (bottom - top) * 0.5
    const origin = place(0, 0, 0),
      up = place(0, 1, 0)
    const dx = up[0] - origin[0],
      dy = up[1] - origin[1],
      unit = Math.hypot(dx, dy) || 1
    const normals = points.map(([, y]): Vec3 => {
      const slope = ((y - midY) / height) * (height === 4 ? 0.95 : 0.35)
      return [(slope * dx) / unit, (slope * dy) / unit, -1]
    })
    const corners = points.map((p) => place(...p, z0))
    for (let i = 2; i < points.length; i++)
      mesh.smoothTriangle([corners[0], corners[i - 1], corners[i]], [normals[0], normals[i - 1], normals[i]], color, id, -50, floor)
    face(points, z1, color, back)
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length]
      const n = place(b[1] - a[1], a[0] - b[0], 0)
      const x = n[0] - origin[0],
        y = n[1] - origin[1],
        len = Math.hypot(x, y) || 1
      const tone = y / len < -0.45 ? tones.top : y / len > 0.45 ? tones.under : tones.end
      mesh.quad(place(...a, z0), place(...b, z0), place(...b, z1), place(...a, z1), [x / len, y / len, 0], tone, id, floor)
    }
  }
  return { face, rect, shell }
}

const wheel = Array.from({ length: 20 }, (_, i): XY => [9 * Math.cos((i * Math.PI) / 10), 9 * Math.sin((i * Math.PI) / 10)])
/** Keep the front at the play plane, where the original lights, grille,
 * headlight and EMP markings are composited by drawShovebot. */
export function shovebotSolid(mesh: MeshBuilder, r: RobotState) {
  const c = Math.cos(r.angle),
    s = Math.sin(r.angle)
  const { face, shell } = model(mesh, (u, v, z) => [r.x + u * r.facing * c - v * s, r.y - 9 + v * c + u * r.facing * s, z], FIGURE_SELF, 0)
  const ink = r.definition.mode === 'emp' ? EMP_PALETTE : ROBOT_PALETTE
  const u = Math.cos(r.x / 9),
    v = Math.sin(r.x / 9)
  for (const axle of [-17, 17]) {
    shell(
      wheel.map(([x, y]) => [axle + x, y]),
      1.5,
      10,
      '#68736e',
    )
    face(
      [
        [-0.75, 0],
        [0.75, 0],
        [0.75, 5],
        [-0.75, 5],
      ].map(([h, l]) => [axle + u * l - v * h, v * l + u * h]),
      1.3,
      '#a5afa8',
    )
  }
  shell(rounded(-26, robotTop(r) + 9, 25, -3, 4), 0.2, 28, ink.body)
}

/** Same cuff, emitter and blocked signal on the ground and on the rig.
 * Coordinates are in the original 40-unit sleeve artwork's local frame. */
export function sleeveSolid(mesh: MeshBuilder, kind: GadgetKind, place: Placement, id: number, floor: number, blocked = false) {
  const ink = kind === 'emp' ? EMP_PALETTE : kind === 'tractor' ? TRACTOR_PALETTE : ROBOT_PALETTE
  const { face, rect, shell } = model(mesh, place, id, floor)
  shell(rounded(-8, -4, 8, 4, 2), -3.5, 3.5, ink.body)
  const z = -3.57,
    mark = blocked ? '#a66c55' : ink.light
  rect(-7, -3, 2, 6, z, ink.metal)
  rect(-7, -3, 2, 1, z - 0.05, ink.trim)
  if (kind === 'tractor') {
    face(
      [
        [2, -2.5],
        [-1.5, 0],
        [0.5, 0],
        [2, -1],
      ],
      z,
      mark,
    )
    face(
      [
        [2, 2.5],
        [-1.5, 0],
        [0.5, 0],
        [2, 1],
      ],
      z,
      mark,
    )
    rect(4, -4, 4, 2.5, z, ink.metal)
    rect(4, 1.5, 4, 2.5, z, ink.metal)
    rect(4, -1.5, 2, 3, z, faceValues(ink.body).end)
  } else if (kind === 'emp') {
    face(
      [
        [1, -3],
        [-2, 0.5],
        [0.5, 0.5],
      ],
      z,
      mark,
    )
    face(
      [
        [-0.5, 3],
        [3, -0.5],
        [0.5, -0.5],
      ],
      z,
      mark,
    )
    rect(5, -3, 2, 6, z, ink.metal)
  } else {
    rect(-2, -2.5, 5, 1.5, z, mark)
    rect(4, -3.5, 3, 7, z, ink.metal)
    rect(6, -2.5, 1, 5, z - 0.05, faceValues(ink.metal).end)
  }
}

export function looseSleeve(mesh: MeshBuilder, p: Prop) {
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle),
    k = p.size / 40,
    y = p.y - propHeight(p) / 2
  if (p.gadget) sleeveSolid(mesh, p.gadget, (u, v, z) => [p.x + k * (c * u - s * v), y + k * (s * u + c * v), z * k], FIGURE_SELF, 0)
}
