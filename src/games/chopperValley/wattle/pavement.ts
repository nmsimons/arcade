import type { Mesh } from '../geometry.ts'
import { roads, crossings, widths, type XY, type RoadKind } from './plan.ts'
import { junctions, segments, marked, paved, sample, town } from './roads.ts'
import { spacing, terrainHeight } from './survey.ts'

type Add = (x: number, y: number, draw: (m: Mesh) => void) => void
const material = { highway: 22, street: 23, track: 24, trail: 25 }
const height = { highway: 0.042, street: 0.039, track: 0.034, trail: 0.028 }
const limit = (t: number) => Math.max(0, Math.min(1, t))
type P = { x: number; y: number; u: number; v: number; fade: number; paint: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Clip the ribbon against each terrain diagonal it crosses. Reusing the
// terrain's actual planes prevents grass showing through on a change of grade.
function surface(m: Mesh, kind: RoadKind, quad: P[]) {
  const dz = height[kind]
  function emit(poly: P[]) {
    for (let i = 2; i < poly.length; i++)
      for (const p of [poly[0], poly[i - 1], poly[i]]) {
        const packed = (Math.round(p.u * 255) << 16) | (Math.round(p.fade * 255) << 8) | Math.round(p.paint * 255)
        m.write(p.x, p.y, Math.max(0, terrainHeight(p.x, p.y)) + dz, packed, material[kind] + p.v / 16)
      }
  }
  if (quad.every((p) => terrainHeight(p.x, p.y) <= 0)) return emit(quad)
  function split(poly: P[], axis: number) {
    if (axis === 3) return emit(poly)
    const coordinate = (p: P) => (axis === 0 ? p.x : axis === 1 ? p.y : p.x - p.y)
    const values = poly.map(coordinate)
    const min = Math.min(...values),
      max = Math.max(...values)
    const edge = (Math.floor((min + 0.00001) / spacing) + 1) * spacing
    if (edge >= max - 0.00001) return split(poly, axis + 1)
    const lo: P[] = [],
      hi: P[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length],
        da = coordinate(a) - edge,
        db = coordinate(b) - edge
      if (da <= 0) lo.push(a)
      if (da >= 0) hi.push(a)
      if (da * db < 0) {
        const t = da / (da - db)
        const p = {
          x: mix(a.x, b.x, t),
          y: mix(a.y, b.y, t),
          u: mix(a.u, b.u, t),
          v: mix(a.v, b.v, t),
          paint: mix(a.paint, b.paint, t),
          fade: mix(a.fade, b.fade, t),
        }
        lo.push(p)
        hi.push(p)
      }
    }
    split(lo, axis + 1)
    split(hi, axis)
  }
  split(quad, 0)
}

export function pavement(add: Add) {
  for (const s of segments) {
    const { kind, offset, length } = s
    const half = widths[kind] / 2,
      span = half + (paved(kind) ? 1.55 : kind === 'track' ? 1.05 : 0.48)
    const bend = Math.abs(s.bend) > 0.012 && s.length < 34
    // Split at exact paint periods, independent of survey and tile boundaries.
    for (let d = 0; d < length - 1e-6; ) {
      const start = d,
        phase = (offset + d + 1e-6) % 12
      const step = Math.min(3, length - start, 12 - phase)
      d += step
      const [x, y] = sample(s, start, 0)
      add(x, y, (m) => {
        const edge = (t: number, side: number): P => {
          const [x, y] = sample(s, t, side * span)
          let fade = 1
          for (const j of junctions) {
            const dx = x - j.x,
              dy = y - j.y
            if (Math.abs(dx) < 15 && Math.abs(dy) < 15)
              fade = Math.min(fade, limit((Math.hypot(dx, dy) - 9) / 3.5))
          }
          const urban = town(x, y)
          const paint = marked(s) ? (bend && !urban ? 1 : 0.5) : 0
          return { x, y, u: side * 0.5 + 0.5, v: phase + t - start, fade, paint }
        }
        surface(m, kind, [edge(start, -1), edge(start + step, -1), edge(start + step, 1), edge(start, 1)])
      })
    }
  }
  // A junction fan covers the intersecting shoulders. The inner returns
  // are tangent to the two kerb lines and the outer elbows have a round cap.
  for (const { x, y, arms } of junctions) {
    const lanes = arms.filter((a) => a.kind !== 'trail')
    if (lanes.length < 2) continue
    const tar = lanes.some((l) => paved(l.kind))
    const urban = town(x, y)
    add(x, y, (m) => {
      const z = Math.max(0, terrainHeight(x, y)) + (tar ? 0.048 : 0.037)
      m.material = tar ? 23 : 24
      const center: XY = [x, y]
      const vertex = (p: XY) => m.vertex([...p, z], 0x550000)
      const fan = (a: XY, b: XY) => {
        vertex(center)
        vertex(a)
        vertex(b)
      }
      for (let i = 0; i < lanes.length; i++) {
        const a = lanes[i],
          b = lanes[(i + 1) % lanes.length]
        const u = Math.cos(a.angle),
          v = Math.sin(a.angle),
          r = Math.cos(b.angle),
          s = Math.sin(b.angle)
        const sweep = (b.angle - a.angle + 2 * Math.PI) % (2 * Math.PI)
        const A: XY = [x - v * a.half, y + u * a.half],
          B: XY = [x + s * b.half, y - r * b.half]
        if (sweep >= Math.PI - 0.04) {
          if (sweep > Math.PI + 0.04) {
            let last = A
            for (let j = 1; j <= 14; j++) {
              const t = j / 14,
                angle = a.angle + Math.PI / 2 + t * (sweep - Math.PI),
                h = mix(a.half, b.half, t)
              const p: XY = [x + Math.cos(angle) * h, y + Math.sin(angle) * h]
              fan(last, p)
              last = p
            }
          }
          continue
        }
        const cross = u * s - r * v
        const run = ((B[0] - A[0]) * s - (B[1] - A[1]) * r) / cross
        const C: XY = [A[0] + u * run, A[1] + v * run]
        const radius = Math.min(urban ? 3.6 : tar ? 6 : 3, 8 * Math.tan(sweep / 2))
        const tangent = radius / Math.tan(sweep / 2)
        const start: XY = [C[0] + u * tangent, C[1] + v * tangent]
        const end: XY = [C[0] + r * tangent, C[1] + s * tangent]
        let last = start
        for (let j = 1; j <= 12; j++) {
          const t = j / 12
          const p: XY = [
            mix(mix(start[0], C[0], t), mix(C[0], end[0], t), t),
            mix(mix(start[1], C[1], t), mix(C[1], end[1], t), t),
          ]
          fan(last, p)
          last = p
        }
        // Cover the full side-road mouth without leaving a triangular strip of gravel.
        const reach = urban ? 7.1 : 8
        fan(
          [
            x + u * (a.kind === 'track' ? run + tangent : reach),
            y + v * (a.kind === 'track' ? run + tangent : reach),
          ],
          start,
        )
        const stop = (end[0] - x) * r + (end[1] - y) * s
        fan(end, [x + r * (b.kind === 'track' ? stop : reach), y + s * (b.kind === 'track' ? stop : reach)])
      }
    })
  }
  // Rounded gravel turning heads at the point where vehicle access ends.
  for (const [name, r] of [
    ['Ridge Track', 10],
    ['Sawyers Track', 11],
    ['Dairy Lane', 8],
    ['Station Lane', 8],
    ['Snowgum Road', 10],
    ['Gorge Road', 8],
    ['Powerhouse Lane', 8],
  ] as const) {
    const [x, y] = roads.find((road) => road.name === name)!.points.at(-1)!
    add(x, y, (m) => {
      m.material = 24
      for (let i = 0; i < 32; i++) {
        m.vertex([x, y, terrainHeight(x, y) + 0.032], 0x800000)
        for (const j of [i, i + 1]) {
          const a = (j * Math.PI) / 16,
            u = x + r * Math.cos(a),
            v = y + r * Math.sin(a)
          m.vertex([u, v, terrainHeight(u, v) + 0.032], 0xff0000)
        }
      }
    })
  }
  for (const { x, y, length, foot } of crossings) {
    add(x, y, (m) => {
      m.material = 0
      for (const s of [-1, 1]) {
        const edge = x + (s * length) / 2
        if (foot) {
          for (let j = 0; j < length / 2; j += 0.32)
            m.sheet(x + s * j - 0.15, y - 1.22, 0.05, 0.3, 2.44, j % 1 > 0.5 ? 0x956f4f : 0xa67d5b)
          continue
        }
        m.sheet(edge - 0.13, y - 4.24, 0.056, 0.26, 8.48, 0x30383b)
        m.sheet(edge - 0.046, y - 4.24, 0.061, 0.092, 8.48, 0x92908a)
        for (const side of [-1, 1]) {
          const v = y + side * 4.28
          m.box(edge - 0.07, v - 0.21, 0, 0.14, 0.42, 1.36, 0xffbb39)
          for (const h of [0.1, 0.55, 1]) m.box(edge - 0.08, v - 0.22, h, 0.16, 0.44, 0.18, 0x282b27)
          m.box(x - length / 2, v - 0.14, 0, length, 0.28, 0.16, 0xb8b5a4)
        }
      }
    })
  }
}
