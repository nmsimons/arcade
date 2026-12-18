import { repairCrew } from './mechanics.ts'
import { rotX, rotY, rotZ } from '../../hardVacuum/math.ts'
import { bevel } from '../../model3d.ts'
import type { Part, V3 } from '../../model3d'
import { vehiclePose } from '../appearance.ts'
import type { VehicleVisuals } from '../appearance'
import { jeepParts, tankParts, helicopterParts } from '../vehicleModels.ts'
import { dropInView, inView } from '../spatial.ts'
import type { ServiceState } from './garages'
import type { Tank, Helicopter } from '../types'
import type { Traffic } from './traffic'
import { TANK_DROP } from '../reinforcements.ts'
import { eastGate } from './region.ts'
import { deckHeight } from './camera.ts'
import type { Camera } from './camera'

// Leave room for the banked skids to clear the radio mast at 146.
const flightHeight = 176
export const shadowMargin = 192

// Fitted parts use the jeep's local frame, including suspension and recoil.
const guards = [-1, 1].map((side) =>
  bevel(
    [
      [-9, side * 5.8],
      [2, side * 5.8],
      [1, side * 8.6],
      [-8, side * 8.6],
    ],
    [
      [-8, side * 6],
      [1, side * 6],
      [0, side * 8],
      [-7, side * 8],
    ],
    '#67978e',
    -3,
    -5.7,
  ),
)
const glacis = bevel(
  [
    [10, -6],
    [14, -5],
    [14, 5],
    [10, 6],
  ],
  [
    [10.5, -5.4],
    [13.5, -4.5],
    [13.5, 4.5],
    [10.5, 5.4],
  ],
  '#67978e',
  -3,
  -5,
)
const loader = bevel(
  [
    [2, -2.4],
    [7, -2.4],
    [7, 2.4],
    [2, 2.4],
  ],
  [
    [2.3, -2],
    [6.7, -2],
    [6.7, 2],
    [2.3, 2],
  ],
  '#545e52',
  -4.4,
  -8.8,
)
loader.markings = [
  {
    face: 1,
    verts: [
      [5, -2, -8.85],
      [6.5, -2, -8.85],
      [6.5, 2, -8.85],
      [5, 2, -8.85],
    ],
    color: '#ebad58',
  },
]
const brake = bevel(
  [
    [13, -2],
    [17, -2],
    [17, 2],
    [13, 2],
  ],
  [
    [13.3, -1.8],
    [16.7, -1.8],
    [16.7, 1.8],
    [13.3, 1.8],
  ],
  '#263839',
  -7.2,
  -8.7,
)

// Expand the articulated Arcade meshes into a single small dynamic batch.
// Model coordinates point down along Z. The landscape uses positive height.
export type ActorScene = ServiceState & {
  ferryOffset?: { x: number; y: number }
  tanks: Tank[]
  helicopters: Helicopter[]
  region: { jeepScale: number }
  progress: { elapsed: number; route?: string | null }
  traffic: { buses?: Traffic['buses']; models: Traffic['models'] }
}
export function actorGeometry(s: ActorScene, v: VehicleVisuals, view: Camera) {
  const data: number[] = []
  function polygon(points: V3[], paint: number, material = 4, flash = 0) {
    const r = (paint >> 16) / 255 + flash,
      g = ((paint >> 8) & 255) / 255 + flash,
      b = (paint & 255) / 255 + flash
    for (let i = 2; i < points.length; i++) {
      for (const p of [points[0], points[i - 1], points[i]]) data.push(p[0], p[1], p[2], r, g, b, material)
    }
  }
  function model(
    parts: Part[],
    pos: { x: number; y: number },
    angle: number,
    lift: number,
    roll = 0,
    pitch = 0,
    hit = 0,
    size = 1,
    heightScale = 1.35,
  ) {
    for (const part of parts) {
      function world(p: V3): V3 {
        const rotation = part.rotation
        const q = rotation ? rotZ(rotation[1] ? rotY(p, rotation[1]) : p, rotation[2]) : p
        const at: V3 = [q[0] + part.at[0], q[1] + part.at[1], q[2] + part.at[2]]
        const [x, y, z] = rotZ(rotY(rotX(at, roll), pitch), angle)
        return [pos.x + x * size, pos.y + y * size, lift - z * heightScale]
      }
      const vertices = part.verts.map(world)
      const paint = parseInt(part.color.slice(1), 16)
      for (const face of part.faces)
        polygon(
          face.map((i) => vertices[i]),
          paint,
          part.glow ? 5 : 4,
          hit * 0.52,
        )
      for (const mark of part.markings ?? []) polygon(mark.verts.map(world), parseInt(mark.color.slice(1), 16))
    }
  }
  for (const actor of s.tanks) {
    if (actor.state === 'exploding' || (actor.arrival && actor.arrival.elapsed < 0)) continue
    const height = actor.arrival?.height ?? 0
    if (!dropInView(view.bounds, actor.pos, height, 50)) continue
    // Follow the suspension lines in screen space while the falling hull
    // casts a moving shadow. Compress the suspension briefly on touchdown.
    const center = height ? { x: actor.pos.x, y: actor.pos.y - height * 0.8 } : actor.pos
    const pose = vehiclePose(v, actor)
    const parts = tankParts(actor, pose, v.time)
    const lift = deckHeight(actor.pos) + 4 + pose.lift
    const t = actor.arrival?.landed ? actor.arrival.elapsed - TANK_DROP.descent : 0
    const bounce = Math.sin(t * 15) ** 2 * Math.exp(-t * 5) * 3
    model(parts, center, actor.angle, lift + height + bounce, pose.roll, pose.pitch, pose.hit)
  }
  function frame(p: { x: number; y: number; angle: number }, base: number, roll = 0, pitch = 0) {
    const a = Math.cos(p.angle),
      b = Math.sin(p.angle)
    const at = (x: number, y: number, z: number): V3 => [
      p.x + x * a - y * b,
      p.y + x * b + y * a,
      z + base + roll * y + pitch * x,
    ]
    return (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
      const ring = (height: number) => [
        at(x, y, height),
        at(x + w, y, height),
        at(x + w, y + h, height),
        at(x, y + h, height),
      ]
      const top = ring(z + d),
        bottom = ring(z)
      polygon(top, color)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        polygon([bottom[i], bottom[j], top[j], top[i]], color)
      }
    }
  }
  for (const bus of s.traffic.buses ?? []) {
    const p = { ...bus.pos, angle: bus.angle }
    if (s.ferryOffset) {
      p.x += s.ferryOffset.x
      p.y += s.ferryOffset.y
    }
    const gap = bus.gap
    if (!inView(view.bounds, p, 60)) continue
    const box = frame(
      p,
      s.ferryOffset ? 8 : p.x >= 8580 && Math.abs(p.y - 5600) < 40 ? (p.x > 9120 ? 8 : 3) : deckHeight(p),
      bus.roll,
      bus.pitch,
    )
    // Two commandeered city coaches. Keep the windshield, mirrors, route
    // stripe and evacuation placard visible even directly overhead.
    const livery = gap ? 0x398480 : 0xe6a539
    box(-31, -12, 3, 62, 24, 12, livery)
    box(-30, -12, 15, 60, 24, 5, 0x213638)
    box(-27, -10, 20, 50, 20, 2, 0xede6cb)
    for (const side of [-1, 1]) {
      for (const x of [-22, 15]) box(x, side * 12 - 1.5, 0, 9, 3, 7, 0x252e2b)
      for (let x = -27; x < 22; x += 7) box(x, side * 11 - 1, 18, 1.6, 2, 3, livery)
      box(-27, side * 8 - 1, 22, 49, 2, 0.4, livery)
      box(19, side * 13 - 1, 15, 7, 2, 2, 0x283434)
      box(24, side * 15 - 1.5, 16, 4, 3, 2, 0x627c76)
      box(24, side * 5 - 4, 20, 5, 8, 1, 0x5d939c)
      box(29, side * 9 - 1.5, 18, 2, 3, 3, 0xffefaf)
      box(-31, side * 9 - 2, 16, 2, 4, 4, 0xe55033)
    }
    // Roof plant and a painted medical cross between the two escape hatches.
    box(-24, -6, 22, 12, 12, 2, 0xa7b0a2)
    for (let i = 0; i < 4; i++) box(-23 + i * 3, -5, 24, 1, 10, 0.3, 0x4b5b55)
    box(-8, -2, 22, 13, 4, 0.5, 0xc63c2c)
    box(-3.5, -6.5, 22, 4, 13, 0.5, 0xc63c2c)
    box(9, -5, 22, 8, 10, 1, 0x8c9f95)
    box(10, -4, 23, 6, 8, 0.4, 0x4e7276)
    box(19, -5, 22, 3, 10, 1, 0x3b4545)
    for (const sign of [-1, 1])
      box(19, sign * 3 - 1.5, 23, 3, 3, 0.6, Math.sin(s.progress.elapsed * 9 + gap) * sign > 0 ? 0xffbc47 : 0x96522d)
  }
  if (s.progress.route !== undefined && s.progress.route !== 'east' && inView(view.bounds, eastGate, 125)) {
    const box = frame({ ...eastGate, angle: 0 }, 4.6)
    box(0, 0, 0, eastGate.width, eastGate.height, 14, 0x29322f)
    for (let i = 0; i < 7; i++) box(3 + i * 16, 0, 0, 8, eastGate.height + 0.5, 15, 0xea8058)
  }
  repairCrew(s, polygon)
  const jeepStart = data.length / 7
  const j = s.jeep
  if (j.state === 'active') {
    const pose = vehiclePose(v, j)
    const parts = jeepParts(j, pose)
    if (s.progress.armor >= 5) parts.push(...guards)
    if (s.progress.armor >= 6) parts.push(glacis)
    if (s.progress.weapon >= 1) parts.push(loader)
    if (s.progress.weapon >= 2) parts.push({ ...brake, at: [-pose.recoil * 1.5, 0, 0] })
    model(
      parts,
      j.pos,
      j.angle,
      deckHeight(j.pos) + (4 + pose.lift) * s.region.jeepScale,
      pose.roll,
      pose.pitch,
      pose.hit,
      s.region.jeepScale,
      s.region.jeepScale,
    )
  }
  // Aircraft cast shadows even while just outside the camera.
  const airStart = data.length / 7
  for (const heli of s.helicopters) {
    if (heli.state === 'exploding' || !inView(view.bounds, heli.pos, shadowMargin + 32)) continue
    const pose = vehiclePose(v, heli)
    model(helicopterParts(heli), heli.pos, heli.angle, flightHeight, pose.roll, pose.pitch, pose.hit)
  }
  return { vertices: new Float32Array(data), jeepStart, airStart }
}
