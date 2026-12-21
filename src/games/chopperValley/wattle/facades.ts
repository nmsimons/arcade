import type { BuildingId } from '../buildings/inventory.ts'
import { buildingMesh } from '../buildings/models.ts'
import type { View } from '../view.ts'
import { inverseFocal } from '../visibility.ts'
import type { Lot } from './plan.ts'
import type { Flight } from '../flight.ts'

const models = new Map<string, ReturnType<typeof buildingMesh>>()
export function exterior(id: BuildingId, metal?: number) {
  const key = metal === undefined ? id : id + metal
  let mesh = models.get(key)
  if (!mesh) {
    mesh = buildingMesh(id, metal)
    models.set(key, mesh)
  }
  return mesh
}

// Keep only broad faces that can hide a walker. A handrail, mullion or
// chimney cap crossing the silhouette shouldn't dissolve an entire house.
const faces = new Map<BuildingId, Float32Array>()
function panels(id: BuildingId) {
  let cached = faces.get(id)
  if (cached) return cached
  const { data } = exterior(id)
  const result: number[] = []
  for (let i = 0; i < data.length; i += 15) {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2]
    if (Math.max(z, data[i + 7], data[i + 12]) < 1.64) continue
    const ax = data[i + 5] - x,
      ay = data[i + 6] - y,
      az = data[i + 7] - z
    const bx = data[i + 10] - x,
      by = data[i + 11] - y,
      bz = data[i + 12] - z
    if (Math.hypot(ay * bz - az * by, bx * az - bz * ax, ax * by - bx * ay) < 0.38) continue
    result.push(x, y, z, ax, ay, az, bx, by, bz)
  }
  cached = new Float32Array(result)
  faces.set(id, cached)
  return cached
}

export function obscured(lot: Lot, p: Flight['pilot'], view: View) {
  const sign = lot.turn ? -1 : 1
  const focal = inverseFocal(view)
  const x = (p.x - lot.x) * sign,
    y = (p.y - lot.y) * sign
  const dx = sign * (view.s * view.cos + (view.centerX - p.x) * focal)
  const dy = sign * (view.c * view.cos + (view.centerY - p.y) * focal)
  const m = panels(lot.id)
  function hit(height: number) {
    const z = p.z - lot.z + height
    const dz = Math.max(0.15, view.sin + (view.centerZ - p.z - height) * focal)
    const u = dx / dz,
      v = dy / dz
    // Project each face down the ray onto the horizontal plane at
    // this height. Test the point against its two projected edges.
    for (let i = 0; i < m.length; i += 9) {
      const ax = m[i + 3] - u * m[i + 5],
        ay = m[i + 4] - v * m[i + 5]
      const bx = m[i + 6] - u * m[i + 8],
        by = m[i + 7] - v * m[i + 8]
      const det = ax * by - ay * bx
      if (Math.abs(det) < 1e-7) continue
      const ox = x - m[i] + u * (m[i + 2] - z)
      const oy = y - m[i + 1] + v * (m[i + 2] - z)
      const a = (ox * by - oy * bx) / det
      if (a < 0 || a > 1) continue
      const b = (ax * oy - ay * ox) / det
      if (b < 0 || a + b > 1) continue
      const rise = m[i + 2] - z + a * m[i + 5] + b * m[i + 8]
      if (rise > 0.02 && rise * focal < dz) return true
    }
    return false
  }
  return hit(1.68) && hit(0.94) && hit(0.16) ? 0.81 : 0
}
