import type { Vector2 } from './types'
import type { RoomId, GateId, CircuitId, ProgressionId, CacheId, ModuleId } from './stationIds'
import { campaignRooms, IGNITION_POSITION } from './campaignWorld.ts'
import { station, type Gate } from './stationData.ts'

export interface Sector {
  id: RoomId
  name: string
  subtitle: string
  color: string
  x: number
  y: number
  w: number
  h: number
  dock?: Vector2
  debris?: number
}
export const SECTORS: readonly Sector[] = campaignRooms
export const GATES = station.gates as (Gate & {id:GateId})[]
export const gateCenter = (g: typeof GATES[number]): Vector2 => ({ x: g.x + g.w / 2, y: g.y + g.h / 2 })
export interface CircuitDefinition { id: CircuitId; pos: Vector2; source: Vector2; label: string; gates: readonly GateId[]; flags?: readonly ProgressionId[] }
export const SOCKETS = station.circuits as readonly CircuitDefinition[]
export const PICKUPS = station.pickups as { id: ModuleId; pos: Vector2; label: string; detail: string; sector: RoomId }[]
export const CACHES = station.caches as readonly { id: CacheId; pos: Vector2; value: number; sector: RoomId }[]
export const CORE_POSITION = IGNITION_POSITION
export const BASE_POSITION = { x: 1500, y: 1100 }
export const SAVE_KEY = 'hard-vacuum-expedition-v1'
