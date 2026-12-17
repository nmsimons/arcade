import type { Vector2 } from './types'
import type { RoomId, GateId } from './stationIds'
import { station } from './stationData.ts'
import { CAMPAIGN_CHAMBERS, CAMPAIGN_PASSAGES } from './campaignWorld.ts'
import { outline } from './stationGeometry.ts'

export const CHAMBERS: Record<string,Vector2[]> = {
  ...CAMPAIGN_CHAMBERS,
  ...Object.fromEntries(station.rooms.map(r=>[r.id,r.outline])),
}
export const PASSAGES: { rooms: readonly RoomId[]; gate?: GateId; shape: Vector2[] }[] = [
  ...CAMPAIGN_PASSAGES,
  ...station.passages.flatMap(p=>p.outline ? [{rooms:p.rooms as RoomId[],gate:p.gate as GateId|undefined,shape:p.outline}] : []),
]
export const STATION_TERRAIN = outline([...Object.values(CHAMBERS), ...PASSAGES.map(p => p.shape)])
