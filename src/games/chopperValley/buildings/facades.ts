import type { BuildingId } from './inventory.ts'
import { buildingMesh } from './models.ts'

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
