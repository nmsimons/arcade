import type { Point } from './flight.ts'
import { Mesh } from './geometry.ts'
import type { View } from './view.ts'
import { inFrame, localScale } from './visibility.ts'

// The site is the actual surface or object. The floor raises the cue
// above it. Point objectives have no scoring area.
export type Goal = {
  site: { x: number; y: number; z: number }
  radius: number
  floor?: number
  terrain?: (x: number, y: number) => number
}

const ink = 0x093f4a, teal = 0x00b8b0, mint = 0x51ffe0, white = 0xeffff0
const paint = 30, luminous = 31

function ring({ site, radius: r, floor = 0, terrain }: Goal) {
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
      stroke(axis, -0.86, -0.225, 0.134, 0.30, 0x22edcb, 0.98)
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
    strip(0, 0, mint, 0, 0.48, -2.2, -0.42)
    strip(0, 0, teal, 0.64, 0.99, -0.42, -0.16)
    strip(0, -0.08, white, 0.96, 0.96, -0.16, 0)
    strip(-1.7, -1, mint, 0, 0.32)
    strip(-1, -0.86, ink, 0.86)
    strip(-0.86, -0.28, mint, 0.94)
    strip(-0.28, -0.08, white, 0.98)
    strip(0, 0.68, mint, 0.32, 0)
  }
  return new Float32Array(m.data)
}

// Only a point objective gets a chevron. Keep its tip over the object
// as the view turns and limit its size at first-person distances.
function pointer({ x, y, z }: Goal['site'], v: View, time: number) {
  const m = new Mesh()
  const size = Math.min(1, (v.h * 0.09) / (v.zoom * localScale(v, x, y, z)))
  const base = z + 0.24 + size * 0.06 * Math.cos(time * Math.PI)
  for (const s of [-1, 1]) {
    const at = (u: number, h: number): Point =>
      [x + s * u * size * v.c, y - s * u * size * v.s, base + size * h]
    m.material = luminous + 0.98
    m.quad(at(0, 0), at(0.37, 0.29), at(0.37, 0.55), at(0, 0.27), ink)
    m.quad(at(0, 0.06), at(0.32, 0.32), at(0.32, 0.45), at(0, 0.2), mint)
  }
  return new Float32Array(m.data)
}

export function goalPainter() {
  // Rings are stationary. Reuse their triangles across frames and let
  // the simulation clock drive the light, including during a pause.
  let last: Goal | undefined, vertices: Float32Array
  return (goal: Goal, v: View, time: number) => {
    const { site, radius, floor, terrain } = goal
    const { x, y, z } = site
    if (!inFrame(v, x, y, z + (floor ?? 0), radius * 1.2 + 1)) return
    if (!radius) return pointer({ x, y, z: z + (floor ?? 0) }, v, time)
    if (!last || radius !== last.radius || floor !== last.floor || terrain !== last.terrain ||
        x !== last.site.x || y !== last.site.y || z !== last.site.z) {
      vertices = ring(goal)
      last = { site: { x, y, z }, radius, floor, terrain }
    }
    return vertices
  }
}
