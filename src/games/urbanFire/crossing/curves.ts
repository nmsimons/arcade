import type { Vector2 } from '../types'

// A street optionally ends with its quadratic control point. Distances along
// the street (including lot addresses) use the same chords as the pavement.
const cache = new WeakMap<number[], { parts: number[][]; distances: number[]; length: number }>()
export function path(line: number[]) {
  const saved = cache.get(line)
  if (saved) return saved
  const [x, y, u, v, w, cx, cy] = line
  const parts: number[][] = []
  const distances: number[] = []
  let length = 0
  const count =
    cx === undefined
      ? 1
      : Math.min(64, Math.max(4, Math.round((Math.hypot(cx - x, cy - y) + Math.hypot(cx - u, cy - v)) / 42)))
  let a = x,
    b = y
  for (let i = 1; i <= count; i++) {
    const t = i / count,
      s = 1 - t
    const px = i === count ? u : x * s * s + 2 * s * t * cx + u * t * t
    const py = i === count ? v : y * s * s + 2 * s * t * cy + v * t * t
    if (px === a && py === b) continue
    distances.push(length)
    parts.push(count === 1 ? line : [a, b, px, py, w])
    length += Math.hypot(px - a, py - b)
    a = px
    b = py
  }
  const result = { parts, distances, length }
  cache.set(line, result)
  return result
}
export function streetAt(line: number[], along: number) {
  const { parts, distances } = path(line)
  let index = parts.length - 1
  while (index > 0 && distances[index] > along) index--
  const [a, b, u, v] = parts[index] ?? line
  const heading = Math.atan2(v - b, u - a)
  const d = along - (distances[index] ?? 0)
  return { x: a + Math.cos(heading) * d, y: b + Math.sin(heading) * d, heading }
}
export function control([x, y, u, v, , cx, cy]: number[]): Vector2 {
  return { x: cx ?? (x + u) / 2, y: cy ?? (y + v) / 2 }
}
export function validBend(line: number[]) {
  const [x, y, u, v, w, cx, cy] = line
  if (line.length === 5) return true
  const span = Math.hypot(u - x, v - y)
  const f = ((cx - x) * (u - x) + (cy - y) * (v - y)) / (span * span)
  if (!(f > 0.03 && f < 0.97)) return false
  // At the tightest point the inner curb must still have a positive radius.
  const ax = cx - x,
    ay = cy - y,
    dx = u - cx - ax,
    dy = v - cy - ay
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
  return 2 * Math.hypot(ax + t * dx, ay + t * dy) ** 3 > (w / 2 + 12) * Math.abs(ax * dy - ay * dx)
}
