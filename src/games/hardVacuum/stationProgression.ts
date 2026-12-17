import { station } from './stationData.ts'
import type { CircuitId, GateId } from './stationIds'
import type { BerthId } from './campaignWorld'
import { BERTHS, WARD_BANKS } from './campaignWorld.ts'
import { SOCKETS, CORE_POSITION } from './stationDefinitions.ts'
import { BOT_STATIONS } from './stationBots.ts'
import type { Vector2 } from './types'

export const CIRCUIT_STEPS = station.objectives as readonly { id: CircuitId; title: string; detail: string; region: BerthId; barriers: readonly GateId[] }[]

export type CircuitLoad = { circuit: CircuitId; target: string } & (
  | { kind: 'door'; gate: GateId }
  | { kind: 'core' | 'berth' | 'bot' | 'ward'; end: Vector2; exit: Vector2 }
)
/** Ordered guidance, not additional locks: players may solve accessible circuits out of order. */
export const CIRCUIT_PREREQUISITES = CIRCUIT_STEPS.map((step, index) => ({
  circuit: step.id, requires: index ? [CIRCUIT_STEPS[index - 1].id] : [],
}))
/** Every fixed consumer of a circuit, shared by validation and wire routing. */
export const CIRCUIT_LOADS: readonly CircuitLoad[] = SOCKETS.flatMap(socket => {
  const loads: CircuitLoad[] = socket.gates.map(gate => ({ circuit: socket.id, target: gate, kind: 'door', gate }))
  if (socket.flags?.includes('ignition-ready')) loads.push({circuit:socket.id,target:'ignition-ready',kind:'core',end:{x:CORE_POSITION.x-33,y:CORE_POSITION.y},exit:{x:CORE_POSITION.x-65,y:CORE_POSITION.y}})
  for(const berth of BERTHS) if(berth.power===socket.id) loads.push({circuit:socket.id,target:'berth:'+berth.id,kind:'berth',end:{x:berth.pos.x,y:berth.pos.y-145},exit:{x:berth.pos.x,y:berth.pos.y-177}})
  for(const bot of BOT_STATIONS) if(bot.power===socket.id) loads.push({circuit:socket.id,target:'bot:'+bot.id,kind:'bot',end:{x:bot.home.x-35,y:bot.home.y},exit:{x:bot.home.x-67,y:bot.home.y}})
  WARD_BANKS.forEach((bank,i)=>{
    const pod=station.pods.find(pod=>pod.id===bank.id)
    if((pod?.power??'ward-power')===socket.id)loads.push({circuit:socket.id,target:'ward:'+i,kind:'ward',end:{x:bank.x,y:bank.y-bank.facing*30},exit:{x:bank.x,y:bank.y-bank.facing*62}})
  })
  return loads
})
