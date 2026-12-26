import type { Flight, Point } from './flight.ts'
import { Mesh } from './geometry.ts'
import type { Portal } from './buildings/interiors.ts'
import { worldPoint } from './buildings/axes.ts'
import { door, type Lot } from './buildings/inventory.ts'
import { walkAt } from './buildings/walking.ts'
import { bagModel } from './medicalBag.ts'
import type { Parcel } from './supplies.ts'
import type { View } from './view.ts'
import { inFrame, localScale } from './visibility.ts'

// The site is the actual surface or object. The floor raises the cue
// above it. Point objectives have no scoring area.
export type Goal = {
  site: { x: number; y: number; z: number }
  radius: number
  floor?: number
  terrain?: (x: number, y: number) => number
  // An identity in the live mesh, never a lookalike at the same spot.
  subject?: { x: number; y: number; profile?: { id: string } } | Flight['sliders']['left']
  drop?: { parcel: Parcel | 'generator'; yaw: number }
  door?: Lot
  exit?: Portal
  vehicles?: 'helicopter' | 'truck' | 'both'
  flyover?: boolean
  slot?: 'A' | 'B'
}

// Emissive world colours stay a little stronger than the HUD ink.
const cool = { ink: 0x093f4a, edge: 0x00b8b0, glow: 0x51ffe0, paint: 0x22edcb }
const warm = { ink: 0x572607, edge: 0xe77320, glow: 0xffb46b, paint: 0xff973f }
const white = 0xeffff0
const paint = 30, luminous = 31

function ring({ site, radius: r, floor = 0, terrain }: Goal, palette: typeof cool) {
  const { ink, edge: shade, glow } = palette
  const m = new Mesh()
  // Just above the apron lettering. At unsurfaced mountain fixes, drape
  // the stencil over the same survey that supports the skids.
  const z = site.z + (floor || 0.032)
  if (terrain) m.transform = ([x, y]) => [x, y, terrain(x, y) + 0.06]
  const w = Math.min(3.6, r * 0.16)
  const edge = (angle: number, u: number, h = 0): Point =>
    [site.x + (r + u * w) * Math.cos(angle), site.y + (r + u * w) * Math.sin(angle), z + h * w]

  if (!floor) {
    // Round all three layers so the dark outline and the pale outer
    // highlight follow the curve around both ends of each stroke.
    const span = (2 * Math.PI) / 12
    function stroke(axis: number, inner: number, outer: number, inset: number, corner: number, color: number, opacity: number) {
      const gap = span / 12 + (inset * w) / r
      const start = axis + gap, end = axis + span - gap
      const arc = (corner * w) / r
      m.material = paint + opacity
      let a = edge(start, inner + corner), b = edge(start, outer - corner)
      function section(angle: number, trim: number) {
        const c = edge(angle, outer - trim), d = edge(angle, inner + trim)
        m.quad(a, b, c, d, color)
        a = d
        b = c
      }
      for (let i = 1; i <= 4; i++) {
        const t = (i * Math.PI) / 8
        section(start + arc * (1 - Math.cos(t)), corner * (1 - Math.sin(t)))
      }
      for (let i = 1; i <= 6; i++) section(start + arc + ((end - start - 2 * arc) * i) / 6, 0)
      for (let i = 1; i <= 4; i++) {
        const t = (i * Math.PI) / 8
        section(end - arc * (1 - Math.sin(t)), corner * (1 - Math.cos(t)))
      }
    }
    for (let i = 0; i < 12; i++) {
      const axis = i * span
      stroke(axis, -1, 0.13, 0, 0.49, ink, 0.94)
      stroke(axis, -0.86, 0, 0.134, 0.35, white, 0.97)
      stroke(axis, -0.86, -0.225, 0.134, 0.30, palette.paint, 0.98)
    }
  } else {
    // A continuous rim stays legible edge-on. The lip is on the scoring
    // radius and the light fades down below the crossing height.
    const steps = Math.max(84, Math.ceil(3 * r))
    function strip(inner: number, outer: number, color: number, from: number, to = from, low = 0, high = 0) {
      let a = edge(0, inner, low), b = edge(0, outer, high)
      for (let i = 1; i <= steps; i++) {
        const angle = (2 * Math.PI * i) / steps
        const c = edge(angle, outer, high), d = edge(angle, inner, low)
        m.material = luminous + from
        m.vertex(a, color)
        m.material = luminous + to
        m.vertex(b, color)
        m.vertex(c, color)
        m.vertex(c, color)
        m.material = luminous + from
        m.vertex(d, color)
        m.vertex(a, color)
        a = d
        b = c
      }
    }
    strip(0, 0, glow, 0, 0.48, -2.2, -0.42)
    strip(0, 0, shade, 0.64, 0.99, -0.42, -0.16)
    strip(0, -0.08, white, 0.96, 0.96, -0.16, 0)
    strip(-1.7, -1, glow, 0, 0.32)
    strip(-1, -0.86, ink, 0.86)
    strip(-0.86, -0.28, glow, 0.94)
    strip(-0.28, -0.08, white, 0.98)
    strip(0, 0.68, glow, 0.32, 0)
  }
  return new Float32Array(m.data)
}

// Measure across the actual handles and feet. The landing tolerance is
// deliberately generous and has no bearing on the size of a parcel.
function footprint(parcel: NonNullable<Goal['drop']>['parcel']) {
  if (parcel === 'generator') return [1.2, 0.82]
  const { data } = bagModel(Mesh, parcel)
  let x = 0, y = 0
  for (let i = 0; i < data.length; i += 5) {
    x = Math.max(x, Math.abs(data[i]))
    y = Math.max(y, Math.abs(data[i + 1]))
  }
  return [x, y]
}

// A hollow, constant-width stroke. All four corners share a mitre so
// they stay the same brightness as the sides throughout the pulse.
function frame(m: Mesh, at: (u: number, v: number) => Point, x: number, y: number, line: number, glow: number) {
  const dx = x + line, dy = y + line
  m.material = luminous + 0.97
  for (const s of [-1, 1]) {
    m.quad(at(-x, s*y), at(x, s*y), at(dx, s*dy), at(-dx, s*dy), glow)
    m.quad(at(s*x, -y), at(s*x, y), at(s*dx, dy), at(s*dx, -dy), glow)
  }
}

function dropFrame(site: Goal['site'], height: number, { parcel, yaw }: NonNullable<Goal['drop']>, glow: number, driving: boolean) {
  const [x, y] = footprint(parcel)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const at = (u: number, v: number): Point =>
    [site.x + c*u - s*v, site.y + s*u + c*v, site.z + height + (height ? 0.009 : 0.044)]
  const gap = parcel === 'generator' ? 0.32 : 0.062
  // The low driving camera sees the porch almost edge-on. Thicken
  // the stroke outward, keeping the parcel-sized opening unchanged.
  const m = new Mesh()
  frame(m, at, x + gap, y + gap, driving ? .135 : gap * .59, glow)
  return new Float32Array(m.data)
}

// Use the pedestrian opening, even on a rotated facade with a roller
// shutter. The light stays on the jamb when the door swings open.
function entranceFrame(lot: Lot, glow: number, exit?: Portal) {
  const { floor } = walkAt(lot)(0)
  const portal = exit ?? floor.doors.find(d => d.outside && d.y > 0 && d.x === floor.entry.x)
  if (!portal) return
  if (exit) {
    // A vertical outline can disappear behind the near wall in the
    // cutaway. Wrap the low door cap and point out across the sill.
    const m = new Mesh()
    const at = (u: number, depth: number, h: number): Point => {
      const p = worldPoint(lot, exit.x + u, exit.y - Math.sign(exit.y) * depth)
      return [p.x, p.y, lot.z + h]
    }
    m.material = luminous + .97
    const w = exit.width / 2
    m.quad(at(-w, -.22, .83), at(w, -.22, .83), at(w, .17, .83), at(-w, .17, .83), glow)
    for (const side of [-1, 1]) {
      const a = side * w, b = side * (w - .075)
      m.quad(at(a, .17, .08), at(b, .17, .08), at(b, .17, .83), at(a, .17, .83), glow)
      const tip = (x: number, y: number): Point => at(x * side, y, .101)
      m.quad(tip(0, .56), tip(.36, .89), tip(.36, 1.08), tip(0, .75), glow)
    }
    return new Float32Array(m.data)
  }
  const shop = lot.envelope?.shop
  const height = shop ? 2.75 : door.height
  // Both cabin entrances are usable. Keep the stroke visible under the porch.
  const cabin = lot.household === 'turnoff'
  const m = new Mesh()
  for (const opening of cabin ? floor.doors.filter(d => d.outside) : [portal]) {
    const face = opening.y + Math.sign(opening.y) * (shop ? 0.25 : 0.215)
    const at = (u: number, v: number): Point => {
      const { x, y } = worldPoint(lot, opening.x + u, face)
      return [x, y, lot.z + height * 0.5 + 0.06 + v]
    }
    frame(m, at, opening.width / 2 - 0.025, height / 2 - 0.055, cabin ? 0.095 : 0.055, glow)
  }
  return new Float32Array(m.data)
}

// Leave the middle of each gate open. On a head-on approach the full
// width of the old bar could sit across the aircraft and the landmark.
function gates({ site, radius, floor = 0 }: Goal, glow: number) {
  const m = new Mesh()
  const z = site.z + floor, w = Math.min(.65, radius * .035)
  const span = radius * .16, dash = radius * .075
  m.material = luminous + 0.96
  for (let i = 0; i < 4; i++) {
    const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2)
    m.transform = ([x,y,h]) => [site.x + c*x - s*y, site.y + s*x + c*y, z + h]
    for (const side of [-1, 1]) {
      m.box(radius - w, side < 0 ? -span : span - dash, -w, w, dash, w, glow)
      m.box(radius - w, side < 0 ? -span : span - w, 0, w, w, 3 * w, glow)
    }
  }
  return new Float32Array(m.data)
}

// Only a route point gets a chevron. Keep its tip over the destination
// as the view turns and limit its size at first-person distances.
function pointer({ x, y, z }: Goal['site'], v: View, time: number, { glow, ink }: typeof cool) {
  const m = new Mesh()
  const size = Math.min(1, (v.h * 0.09) / (v.zoom * localScale(v, x, y, z)))
  const base = z + 0.24 + size * 0.06 * Math.cos(time * Math.PI)
  for (const s of [-1, 1]) {
    const at = (u: number, h: number): Point =>
      [x + s * u * size * v.c, y - s * u * size * v.s, base + size * h]
    m.material = luminous + 0.98
    m.quad(at(0, 0), at(0.37, 0.29), at(0.37, 0.55), at(0, 0.27), ink)
    m.quad(at(0, 0.06), at(0.32, 0.32), at(0.32, 0.45), at(0, 0.2), glow)
  }
  return new Float32Array(m.data)
}

export function goalPainter() {
  // Rings are stationary. Reuse their triangles across frames and let
  // the simulation clock drive the light, including during a pause.
  let last: Goal | undefined, vertices: Float32Array | undefined
  let wasDriving = false
  return (goal: Goal, v: View, time: number) => {
    if (goal.subject || goal.vehicles) return
    const { site, radius, floor, terrain, door, drop, flyover } = goal
    const { x, y, z } = site
    if (!inFrame(v, x, y, z + (floor ?? 0), door ? 22 : radius * 1.2 + (drop ? 2 : 1))) return
    const palette = goal.slot === 'B' ? warm : cool
    if (!radius && !door && !drop) return pointer({ x, y, z: z + (floor ?? 0) }, v, time, palette)
    const driving = v.driving > .5
    if (!last || driving !== wasDriving || goal.slot !== last.slot || radius !== last.radius || floor !== last.floor || terrain !== last.terrain ||
        goal.exit !== last.exit || door !== last.door || flyover !== last.flyover || drop?.parcel !== last.drop?.parcel || drop?.yaw !== last.drop?.yaw ||
        x !== last.site.x || y !== last.site.y || z !== last.site.z) {
      vertices = door ? entranceFrame(door, palette.glow, goal.exit) : drop ? dropFrame(site, floor ?? 0, drop, palette.glow, driving) :
        flyover ? gates(goal, palette.glow) : ring(goal, palette)
      wasDriving = driving
      last = { ...goal, site: { x, y, z } }
    }
    return vertices
  }
}
