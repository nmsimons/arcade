import type { Batch, Vertex } from './mesh'

export const stretch = 0.86
export const lip = 0.72
export const floorRadius = (angle: number) => 0.35 + 0.05 * Math.sin(4 * angle) + 0.025 * Math.cos(9 * angle)

// The same cross-section drives the mesh and each tire. Keep the floor
// broad enough for both axles to drop below grade in a medium shell hole.
export function craterHeight(r: number, angle: number) {
  const floor = floorRadius(angle)
  const crest = 4.8 + 1.1 * Math.sin(5 * angle) + 0.65 * Math.cos(9 * angle)
  if (r <= floor) return -5.8 + (1.5 * r) / floor
  if (r < lip) return -4.3 + ((crest + 4.3) * (r - floor)) / (lip - floor)
  return (crest * Math.max(0, 1 - r)) / (1 - lip)
}

// Cut a concealed octagon beneath each lip once at mesh build time. Its
// sides and corners both land on the raised slope, so there are no seams
// between the crater and the underlying asphalt, line paint or grass.
type Hole = { x: number; y: number; r: number; edge: number }
const normals = Array.from({ length: 8 }, (_, i) => [
  Math.cos((i * Math.PI) / 4),
  Math.sin((i * Math.PI) / 4) / stretch,
])

function cut(poly: Vertex[], holes: Hole[], start: number, out: number[], source: number[], paint: number) {
  const xs = poly.map((v) => v[0]),
    ys = poly.map((v) => v[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  for (let i = start; i < holes.length; i++) {
    const { x, y, edge } = holes[i]
    if (left >= x + edge || right <= x - edge || top >= y + edge * stretch || bottom <= y - edge * stretch) continue
    // Split off and keep the outside of each half-plane. Only the polygon
    // remaining inside all eight edges is discarded.
    for (const [nx, ny] of normals) {
      const inside: Vertex[] = [],
        outside: Vertex[] = []
      let a = poly[poly.length - 1]
      let d = (a[0] - x) * nx + (a[1] - y) * ny - edge
      for (const b of poly) {
        const e = (b[0] - x) * nx + (b[1] - y) * ny - edge
        const wasOutside = d > 0
        const isOutside = e > 0
        if (wasOutside !== isOutside) {
          const t = d / (d - e)
          const p: Vertex = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
          inside.push(p)
          outside.push(p)
        }
        if (isOutside) outside.push(b)
        else inside.push(b)
        a = b
        d = e
      }
      if (outside.length >= 3) cut(outside, holes, i + 1, out, source, paint)
      if (inside.length < 3) return
      poly = inside
    }
    return
  }
  for (let i = 2; i < poly.length; i++)
    for (const p of [poly[0], poly[i - 1], poly[i]])
      out.push(...p, source[paint], source[paint + 1], source[paint + 2], source[paint + 3])
}

export const soilMaterial = 6
export function excavate(batches: Batch[], shells: number[][]) {
  const holes = shells.map(([x, y, r]) => ({ x, y, r, edge: 0.64 * r }))
  for (const batch of batches) {
    const near = holes.filter(
      ({ x, y, r }) => batch.left < x + r && batch.right > x - r && batch.top < y + r && batch.bottom > y - r,
    )
    if (!near.length) continue
    const v = batch.vertices,
      out: number[] = []
    // Preserve untouched runs of interleaved XYZ/RGB/material vertices.
    // Most nearby cells contain roofs or trees and need no replacement.
    let pending = 0
    for (let i = 0; i < v.length; i += 21) {
      const z = v[i + 2]
      if (v[i + 6] !== soilMaterial && (z < -3 || z > 1.2 || v[i + 9] !== z || v[i + 16] !== z)) continue
      const left = Math.min(v[i], v[i + 7], v[i + 14]),
        right = Math.max(v[i], v[i + 7], v[i + 14])
      const top = Math.min(v[i + 1], v[i + 8], v[i + 15]),
        bottom = Math.max(v[i + 1], v[i + 8], v[i + 15])
      if (
        !near.some(
          ({ x, y, edge }) =>
            left < x + edge && right > x - edge && top < y + edge * stretch && bottom > y - edge * stretch,
        )
      )
        continue
      for (let k = pending; k < i; k++) out.push(v[k])
      pending = i + 21
      cut(
        [
          [v[i], v[i + 1], z],
          [v[i + 7], v[i + 8], v[i + 9]],
          [v[i + 14], v[i + 15], v[i + 16]],
        ],
        near,
        0,
        out,
        v,
        i + 3,
      )
    }
    if (!pending) continue
    for (let k = pending; k < v.length; k++) out.push(v[k])
    batch.vertices = out
  }
  return batches
}
