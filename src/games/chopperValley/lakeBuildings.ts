import { Mesh } from './geometry.ts'
import { at } from './buildings/structure.ts'
import { exterior } from './wattle/facades.ts'
import { rooms } from './wattle/rooms.ts'
import { ground } from './valley.ts'
import { cottages } from './lake.ts'
import type { Tile } from './region.ts'

export const cottageRooms = () => rooms(cottages, ground)

// Riverside has a baked landscape. Only the handful of tiles with
// occupied cottages have to exchange a roof for a working interior.
const tileSize = 64
const sites = new Map<number, { i: number; j: number; lots: typeof cottages }>()
for (const l of cottages) {
  const i = Math.floor(l.x / tileSize), j = Math.floor(l.y / tileSize)
  const key = i * 2048 + j
  if (!sites.has(key)) sites.set(key, { i, j, lots: [] })
  sites.get(key)!.lots.push(l)
}
export const lakeBuildings = {
  tileSize,
  cells: [...sites.values()],
  tile(i: number, j: number) {
    const m: Tile = new Mesh()
    m.facades = new Map()
    for (const l of sites.get(i * 2048 + j)!.lots) {
      const start = m.data.length / 5
      at(m, l.x, l.y, l.z, l.turn, () => m.stamp(exterior(l.id, l.metal)))
      m.facades.set(l, [start, m.data.length / 5])
    }
    return m
  },
}
