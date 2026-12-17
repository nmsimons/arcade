import type { Station } from '../stationData'
import { districts, mechanisms } from '../stationData.ts'
import { CIRCUIT_IDS, MODULE_IDS, ROOM_IDS, GATE_IDS } from '../stationIds.ts'
import { corridor, outline } from '../stationGeometry.ts'
import { isInsideCavern } from '../worldGeometry.ts'
import type { Vector2 } from '../types'
import { blankStation, ref, type Selection } from './model.ts'

export function encode(s:Station){
  // Keep one authored item per line so moving a prop produces a small diff.
  const fields=Object.entries(s).map(([key,value])=>'  '+JSON.stringify(key)+': '+(
    Array.isArray(value)&&value.length ? '[\n'+value.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]' : JSON.stringify(value)))
  return '{\n'+fields.join(',\n')+'\n}\n'
}

const finite=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=50000
const point=(p:Vector2)=>p&&finite(p.x)&&finite(p.y)
const path=(ps:Vector2[]|undefined,min=2)=>Array.isArray(ps)&&ps.length>=min&&ps.length<=256&&ps.every(point)
const string=(v:unknown)=>typeof v==='string'
const color=(v:string)=>string(v)&&/^#[0-9a-f]{6}$/i.test(v)
const optionalId=(v?:string)=>v===undefined||id(v)
const strings=(list:string[])=>Array.isArray(list)&&list.every(string)
const id=(v:string)=>string(v)&&/^[a-z0-9][a-z0-9_-]{0,79}$/.test(v)&&!Object.hasOwn(Object.prototype,v)

/** Files may contain unfinished stations. Reject malformed records before
 * replacing an open draft or passing data to a geometry builder. */
export function decode(text:string):Station {
  if(text.length>2_000_000)throw Error('Station files must be under 2 MB.')
  const s:Station=JSON.parse(text)
  if(s?.version!==1||!string(s.name)||!['orison','sandbox'].includes(s.mission))throw Error('Expected a version 1 Station Studio file.')
  const check=(test:unknown,section:string)=>{if(!test)throw Error('Invalid station data in '+section+'.')}
  for(const [k,v] of Object.entries(blankStation())){
    const value=s[k as keyof Station]
    if(Array.isArray(v))check(Array.isArray(value)&&value.length<=512&&value.every(row=>row&&typeof row==='object'),k)
  }
  check(finite(s.width)&&finite(s.height)&&s.width>0&&s.height>0,'dimensions')
  check(point(s.spawn)&&[s.core,s.cradle,s.outerLock].every(p=>p===null||point(p))&&(!s.departure.length||path(s.departure)),'flight points')
  check(s.regions.length&&s.regions.every(r=>districts.includes(r.id)&&string(r.name)&&strings(r.rooms)&&Array.isArray(r.bounds)&&r.bounds.length===4&&r.bounds.every(finite)),'regions')
  check(s.rooms.length<=100&&s.rooms.every(r=>id(r.id)&&point(r)&&finite(r.w)&&finite(r.h)&&string(r.name)&&path(r.outline,3)),'rooms')
  check(s.rooms.every(r=>string(r.subtitle)&&color(r.color)&&(r.debris===undefined||
    Number.isInteger(r.debris)&&r.debris>=0&&r.debris<=64)),'room appearance')
  check(s.passages.every(p=>strings(p.rooms)&&p.rooms.length===2&&optionalId(p.gate)&&(p.outline ? !p.points&&path(p.outline,3) : path(p.points)&&finite(p.width!)&&p.width!>0)),'passages')
  check(s.routes.every(r=>districts.includes(r.from)&&districts.includes(r.to)&&strings(r.gates)&&path(r.points)),'routes')
  check([...s.gates,...(s.outerLock?[s.outerLock]:[])].every(g=>id(g.id)&&point(g)&&finite(g.w)&&finite(g.h)&&string(g.label)&&color(g.color)&&['socket','blast','rubble'].includes(g.kind)),'doors')
  for(const list of [s.caches,s.pickups,s.pods,s.circuits,s.berths,s.emitters])check(list.every(o=>id(o.id)&&point(o.pos)),'equipment')
  check(s.berths.every(b=>districts.includes(b.id)&&id(b.room)&&string(b.name)&&optionalId(b.power)),'Haven berths')
  check(s.pods.length<=12&&s.pods.every(p=>string(p.label)&&optionalId(p.power)&&typeof p.locked==='boolean'&&finite(p.value)),'pods')
  check([...s.pods,...s.pickups,...s.caches].every(p=>id(p.sector)),'cargo locations')
  check(s.circuits.every(c=>point(c.source)&&strings(c.gates)&&(!c.flags||strings(c.flags))&&string(c.label)),'receivers')
  check(s.objectives.every(o=>id(o.id)&&districts.includes(o.region)&&strings(o.barriers)&&string(o.title)&&string(o.detail)),'objectives')
  check(s.bots.every(b=>id(b.id)&&id(b.power)&&point(b.home)&&point(b.patrol)&&['security','tug'].includes(b.kind)),'bots')
  check(s.emitters.every(e=>finite(e.range)&&finite(e.coreRange)&&finite(e.bodyRadius)&&e.bodyRadius>0&&e.range>e.coreRange&&e.range<=3000&&string(e.name)),'emitters')
  check(s.machines.every(m=>point(m)&&id(m.feed)&&mechanisms.includes(m.kind)&&finite(m.radius)&&finite(m.scale??1)),'machines')
  check(s.banks.every(b=>id(b.id)&&point(b)&&finite(b.w)&&finite(b.h)&&[1,-1].includes(b.facing)),'pod berths')
  check(s.records.every(r=>id(r.id)&&optionalId(r.power)&&optionalId(r.room)&&(r.pos===undefined||point(r.pos))&&string(r.text)&&string(r.speaker)&&string(r.title)),'recordings')
  check(s.labels.every(l=>point(l.pos)&&optionalId(l.feed)&&string(l.text)&&(l.live===undefined||string(l.live))),'wall text')
  check(s.signs.every(a=>districts.includes(a.region)&&point(a.pos)&&strings(a.lines)&&point(a.direction)),'signs')
  check(s.caches.every(c=>finite(c.value))&&s.pickups.every(p=>['impact','blaster','teleporter','radiation'].includes(p.id)&&string(p.label)&&string(p.detail)),'salvage and modules')
  const nodes=s.rooms.reduce((n,r)=>n+r.outline.length,0)+s.passages.reduce((n,t)=>n+(t.outline?.length??(t.points!.length-1)*4),0)
  check(nodes<3500,'terrain complexity')
  return s
}

export type Issue={text:string;item?:Selection}
export function diagnose(s:Station):Issue[]{
  const issues:Issue[]=[]
  const warn=(text:string,item?:Selection)=>issues.push({text,item})
  if(!s.rooms.length)return [{text:'Place the first room to add a spawn and home berth.'}]
  const ids=(list:{id:string}[])=>{
    const found=new Set<string>()
    for(const {id} of list){
      if(found.has(id))warn('Duplicate ID · '+id)
      found.add(id)
    }
    return found
  }
  const rooms=ids(s.rooms),gates=ids(s.gates),buses=ids(s.circuits),berths=ids(s.berths)
  ids([...s.circuits,...s.caches,...s.pods,...s.pickups,...s.bots]);ids(s.records);ids(s.regions)
  ids(s.objectives);ids(s.emitters);ids(s.banks)
  if(s.mission==='orison'){
    const missing=[...ROOM_IDS.filter(k=>!rooms.has(k)),...GATE_IDS.filter(k=>!gates.has(k)),
      ...CIRCUIT_IDS.filter(k=>!buses.has(k)||!s.objectives.some(o=>o.id===k)),
      ...MODULE_IDS.filter(k=>!s.pickups.some(m=>m.id===k))]
    if(missing.length)warn('Restore Orison IDs or switch to Sandbox · '+missing.join(', '))
    if(!s.core||!s.cradle||!s.outerLock||s.departure.length<2)warn('Orison needs the core, cradle, outer lock and launch path.')
  }
  if(!berths.has('breach'))warn('Place a home berth.')
  for(const region of s.regions)for(const room of region.rooms)if(!rooms.has(room))warn(region.name+' references missing room '+room)
  for(const r of s.rooms){
    const target=ref('rooms',s.rooms.indexOf(r))
    if(s.regions.filter(d=>d.rooms.includes(r.id)).length!==1)warn('Choose one district for '+r.name,target)
    if(r.w<=0||r.h<=0)warn('Expand the outline of '+r.name,target)
    if(r.outline.some(p=>p.x<0||p.y<0||p.x>s.width||p.y>s.height))warn(r.name+' extends beyond the station',target)
  }
  for(const kind of ['pickups','pods','caches'] as const)s[kind].forEach((o,i)=>{
    if(!rooms.has(o.sector))warn('Choose a room for '+o.id,ref(kind,i))
  })
  s.banks.forEach((b,i)=>{if(!s.pods.some(p=>p.id===b.id))warn('Missing pod for '+b.id,ref('banks',i))})
  s.labels.forEach((l,i)=>{if(l.feed&&!buses.has(l.feed))warn('Missing wall text feed',ref('labels',i))})
  s.records.forEach((r,i)=>{
    if(r.power&&!buses.has(r.power)||r.room&&!rooms.has(r.room))warn('Missing trigger for '+r.title,r.pos?ref('records',i):undefined)
  })
  s.pods.forEach((pod,i)=>{if(pod.locked&&!buses.has(pod.power??'ward-power'))warn('Missing pod power for '+pod.id,ref('pods',i))})
  s.passages.forEach((p,i)=>{
    if(p.rooms.some(r=>!rooms.has(r)) || p.gate&&!gates.has(p.gate))warn('Missing room or gate in passage '+(i+1),ref('passages',i))
  })
  s.circuits.forEach((c,i)=>{
    if(c.gates.some(g=>!gates.has(g)))warn(c.id+' supplies a missing door',ref('circuits',i))
  })
  s.gates.forEach((g,i)=>{
    const feeds=s.circuits.filter(c=>c.gates.includes(g.id))
    if(feeds.length>1||g.kind!=='socket'&&feeds.length)warn('Check competing feeds for '+g.id,ref('gates',i))
    if(g.kind==='socket'&&!feeds.length)warn('Choose a power feed for '+g.id,ref('gates',i))
  })
  s.routes.forEach((r,i)=>{
    if(!berths.has(r.from)||!berths.has(r.to)||r.gates.some(g=>!gates.has(g)))warn('Missing berth or gate on route '+(i+1),ref('routes',i))
  })
  s.bots.forEach((b,i)=>{if(!buses.has(b.power))warn('Missing bot power for '+b.id,ref('bots',i))})
  s.berths.forEach((b,i)=>{if(!rooms.has(b.room)||b.power&&!buses.has(b.power))warn('Check room and power for '+b.name,ref('berths',i))})
  s.machines.forEach((m,i)=>{if(m.feed!=='haven'&&!buses.has(m.feed))warn('Missing machine feed',ref('machines',i))})
  for(const o of s.objectives){
    if(!buses.has(o.id))warn('Missing objective circuit '+o.id)
    if(o.barriers.some(g=>!gates.has(g)))warn('Missing barrier for '+o.id)
  }
  try{
    const spaces=[...s.rooms.map(r=>r.outline),...s.passages.flatMap(p=>p.outline?[p.outline]:corridor(p).map(segment=>segment.shape))]
    const {boundary,islands}=outline(spaces)
    const map={id:0,name:s.name,boundary,obstacles:islands}
    const clear=(p:Vector2,radius:number,label:string,item:Selection)=>{
      if(!isInsideCavern(p,radius,map))warn(label+' needs floor clearance',item)
    }
    clear(s.spawn,15,'Spawn',ref('spawn'))
    if(s.core)clear(s.core,27,'Core',ref('core'))
    if(s.cradle)clear(s.cradle,60,'Cradle',ref('cradle'))
    s.bots.forEach((b,i)=>clear(b.home,22,b.id,ref('bots',i)))
    for(const kind of ['circuits','pickups','pods','caches','berths','emitters'] as const){
      s[kind].forEach((r,i)=>clear(r.pos,kind==='berths'?118:20,r.id,ref(kind,i)))
    }
    s.circuits.forEach((r,i)=>clear(r.source,20,r.id+' cell',ref('source',i)))
    s.records.forEach((r,i)=>{if(r.pos)clear(r.pos,40,r.title,ref('records',i))})
  }catch(err){warn((err as Error).message)}
  return issues
}
