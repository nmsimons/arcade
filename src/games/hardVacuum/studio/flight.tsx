import { createRoot } from 'react-dom/client'
import '../../../index.css'
import { station, stationTest } from '../stationData'
import { HardVacuumFlight } from '../HardVacuumGameImpl'
import { freshExpedition, newExpedition, powerReceiver } from '../expedition'
import { restoreShipSystems } from '../supplies'

if(!stationTest)throw Error('Open a station in Station Studio to test it.')
const mode=window.frameElement?.getAttribute('data-power')
const state=station.mission==='orison' && mode==='arrival' ? newExpedition() : freshExpedition()
state.position={...station.spawn}
if(mode!=='arrival'){
  state.blasterInstalled=state.impactShieldInstalled=state.teleporterInstalled=true
  state.upgrades.push('radiation')
  restoreShipSystems(state)
}
if(mode==='powered'){
  for(const circuit of station.circuits)powerReceiver(state,circuit.id,circuit.id)
  state.doors={};state.botDoors={}
  state.campaign.berths=station.berths.map(b=>b.id)
}
const leave=()=>parent.postMessage('station-studio:return',location.origin)
createRoot(document.getElementById('root')!).render(<HardVacuumFlight preview={state} onExit={leave} training={false}/>)
