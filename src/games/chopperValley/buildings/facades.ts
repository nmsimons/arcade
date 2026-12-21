import { localVector } from './axes.ts'
import type { BuildingId, Lot } from './inventory.ts'
import { buildingMesh } from './models.ts'
import type { View } from '../view.ts'
import { inverseFocal } from '../visibility.ts'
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
const faces = new Map<BuildingId | Lot, Float32Array>()
function panels(data: number[], start = 0, lot?: Lot) {
  const x0 = lot?.x ?? 0, y0 = lot?.y ?? 0, z0 = lot?.z ?? 0
  const result: number[] = []
  for (let i = start; i < data.length; i += 15) {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2]
    if (Math.max(z, data[i + 7], data[i + 12]) < z0 + 1.64) continue
    const ax = data[i + 5] - x,
      ay = data[i + 6] - y,
      az = data[i + 7] - z
    const bx = data[i + 10] - x,
      by = data[i + 11] - y,
      bz = data[i + 12] - z
    if (Math.hypot(ay * bz - az * by, bx * az - bz * ax, ax * by - bx * ay) < 0.38) continue
    result.push(x - x0, y - y0, z-z0, ax, ay, az, bx, by, bz)
  }
  return new Float32Array(result)
}
// Custom street elevations are baked in world coordinates and may include
// their own verandas and awnings. Use those exact surfaces for visibility.
export function recordFacade(lot: Lot, data: number[], start: number) {
  if (!faces.has(lot)) faces.set(lot,panels(data,start,lot))
}
function walls(lot: Lot) {
  const key = lot.envelope ? lot : lot.id
  if (!faces.has(key)) {
    if (lot.envelope) return
    faces.set(key, panels(exterior(lot.id).data))
  }
  return faces.get(key)
}

export function obscured(lot: Lot, p: Flight['pilot'], view: View) {
  // A custom facade is already oriented in the landscape. Only shared
  // catalogue meshes need the sightline transformed to building space.
  const focal = inverseFocal(view)
  const a = p.x-lot.x, b = p.y-lot.y
  const u = view.s * view.cos + (view.centerX - p.x) * focal
  const w = view.c * view.cos + (view.centerY - p.y) * focal
  const { x,y }=lot.envelope ? {x:a,y:b} : localVector(lot,a,b)
  const { x:dx,y:dy }=lot.envelope ? {x:u,y:w} : localVector(lot,u,w)
  const m = walls(lot)
  if (!m) return 0
  function hit(height: number) {
    if (!m) return false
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
