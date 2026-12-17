import type { RoomId } from './stationIds'
import { doorPanels } from './doors.ts'
import { station, type District } from './stationData.ts'
import { corridor } from './stationGeometry.ts'

export const STATION_WIDTH = station.width
export const STATION_HEIGHT = station.height
// Scratch stations can omit the evacuation system. The renderer still
// projects a position for each socket, outside any accessible viewport.
const absent={x:-100000,y:-100000}
export const IGNITION_CRADLE = station.cradle ?? absent
export const IGNITION_CRADLE_ANGLE = -Math.PI/2
export const ARRIVAL_POSITION = station.spawn
export const DEPARTURE_ROUTE = station.departure
export const OUTER_LOCK = station.outerLock ?? {...absent,id:'outer-lock',kind:'socket',label:'',w:0,h:0,color:'#65baff'}
export const OUTER_LOCK_PANELS = station.outerLock ? doorPanels(OUTER_LOCK,0) : []
export const outerLockProgress = (departing: boolean) => departing ? 1 : 0
export const CORE_RETURN_ROUTE = station.passages.find(p=>p.gate==='breach-return')?.points ?? []
export const IGNITION_POSITION = station.core ?? absent
export { WARD_POD_BERTHS as WARD_BANKS } from './survivalPods.ts'
export type BerthId = District
export const REGIONS = station.regions
export const BERTHS = station.berths
export const SERVICE_ROUTES = station.routes

// Preserve the expansion order used by the original excavation, debris
// generator and migration of saves made before the Ring was integrated.
const ring = new Set(REGIONS.find(r=>r.id==='ring')?.rooms)
export const CAMPAIGN_CHAMBERS = Object.fromEntries(station.rooms.filter(r=>!ring.has(r.id)).map(r=>[r.id,r.outline]))
export const CAMPAIGN_PASSAGES = station.passages.flatMap(corridor)
const ringGates = new Set(station.passages.filter(p=>p.outline).map(p=>p.gate))
export const CAMPAIGN_GATES = station.gates.filter(g=>!ringGates.has(g.id))
export const CAMPAIGN_SOCKETS = station.circuits.filter(s=>!['foundry','heart','relay'].includes(s.id))
export const campaignRooms = station.rooms.map(room=>{
  const copy:Omit<typeof room,'outline'> & {outline?:typeof room.outline}={...room}
  delete copy.outline
  return {...copy,id:room.id as RoomId}
})
