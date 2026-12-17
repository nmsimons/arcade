import { station } from './stationData.ts'
import { scenes } from './webgl/bridge.ts'
import type { Expedition } from './expedition'
import { powerConduits, powerTraces } from './powerWiring'
import { drawPowerCircuit } from './powerRender'
import { ARRIVAL_POSITION, OUTER_LOCK } from './campaignWorld'
import { BREACH_ANCHORAGE_SIGN, drawWayfindingSign, REGION_ENTRY_SIGNS } from './stationWayfinding'
import { segmentInRenderView } from './renderView'
import type { RenderView } from './renderView'

function circuitGeometry() {
  const circuits = powerConduits()
  const traces=powerTraces()
  return [...new Set(circuits.map(c=>c.source))].map(source=>{
    const branches=circuits.filter(c=>c.source===source)
    const contacts=new Map(branches.flatMap(c=>[c.start,c.end]).map(p=>[`${p.x},${p.y}`,p]))
    const lines = traces.filter(c=>c.source===source)
    const points = [...contacts.values(), ...lines.flatMap(l=>[l.a,l.b])]
    const xs = points.map(p=>p.x), ys = points.map(p=>p.y)
    return {source,traces:lines,paths:branches.map(branch=>branch.path),contacts:[...contacts.values()],
      min:{x:Math.min(...xs),y:Math.min(...ys)}, max:{x:Math.max(...xs),y:Math.max(...ys)}}
  })
}
let circuits: ReturnType<typeof circuitGeometry> | undefined

export function drawStationInfrastructure(ctx: CanvasRenderingContext2D, state: Expedition, time: number, view?:RenderView) {
  // Fixed authored wiring never changes with power state or moving door leaves.
  for (const circuit of circuits??=circuitGeometry()) {
    if (!segmentInRenderView(circuit.min,circuit.max,2,view)) continue
    if(!state.power[circuit.source])scenes.get(ctx)?.lights.beam?.traceFeed(ctx,circuit.paths)
    drawPowerCircuit(ctx,circuit.traces,circuit.contacts,!!state.power[circuit.source],time,view)
  }
}

export function drawStationWall(ctx:CanvasRenderingContext2D,state:Expedition,departing:boolean){
  for(const sign of REGION_ENTRY_SIGNS) drawWayfindingSign(ctx,sign)
  if(BREACH_ANCHORAGE_SIGN)drawWayfindingSign(ctx,BREACH_ANCHORAGE_SIGN)
  // Sparse industrial labels, not instructions for solving the station.
  ctx.save();ctx.font='10px monospace';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillStyle=departing ? '#83c9ac' : '#b3a17e'
  ctx.fillText(departing ? 'LAUNCH AUTHORIZED' : 'OUTER LOCK / SEALED',(ARRIVAL_POSITION.x+OUTER_LOCK.x)/2,ARRIVAL_POSITION.y)
  for(const label of station.labels){
    const on=label.feed && state.power[label.feed]
    ctx.fillStyle=label.feed ? on ? '#65ab9166' : '#b2a1c466' : '#829a8280'
    ctx.fillText(on && label.live ? label.live : label.text,label.pos.x,label.pos.y)
  }
  ctx.restore()
}
