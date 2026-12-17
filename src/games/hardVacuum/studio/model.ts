import { districts, type Station, type District, type Room, type Rect } from '../stationData.ts'
import { pointInPolygon } from '../worldGeometry.ts'
import type { Vector2 as Point } from '../types'

export const tools={
  rooms:'Room',passages:'Passage',gates:'Door',spawn:'Spawn',circuits:'Receiver',source:'Cell',
  berths:'Haven berth',routes:'Haven route',bots:'Bot',emitters:'Radiation',pickups:'Module',
  caches:'Salvage',pods:'Pod',banks:'Pod berth',records:'Terminal',machines:'Machine',signs:'Sign',labels:'Text',
  core:'Core',cradle:'Cradle',outerLock:'Outer lock',departure:'Launch path',patrol:'Patrol',
}
export type Kind=keyof typeof tools
export type Tool=Kind|'select'|'pan'
export type Selection={kind:Kind;index:number}
export const same=(a:Selection|undefined,b:Selection|undefined)=>a?.kind===b?.kind&&a?.index===b?.index
export const ref=(kind:Kind,index=0):Selection=>({kind,index})
export const lineTools:Kind[]=['passages','routes','departure']
export const center=(r:Rect)=>({x:r.x+r.w/2,y:r.y+r.h/2})
export const pathText=(points:Point[])=>points.map(p=>p.x+','+p.y).join(' ')
export const roomAt=(s:Station,p:Point)=>s.rooms.find(r=>pointInPolygon(p,r.outline))
export const regionAt=(s:Station,room?:string)=>s.regions.find(r=>room&&r.rooms.includes(room)) ?? s.regions[0]
export const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
export const gridPoint=(p:Point,step:number)=>({x:Math.round(p.x/step)*step,y:Math.round(p.y/step)*step})

export function blankStation():Station {
  return {version:1,name:'Untitled station',mission:'sandbox',width:3600,height:2200,
    spawn:{x:1800,y:1100},core:null,cradle:null,departure:[],outerLock:null,
    regions:[{id:'breach',name:'Launch sector',bounds:[0,0,3600,2200],rooms:[]}],
    rooms:[],passages:[],gates:[],circuits:[],objectives:[],berths:[],routes:[],pickups:[],
    caches:[],pods:[],banks:[],bots:[],emitters:[],records:[],signs:[],machines:[],labels:[]}
}

export function vertices(s:Station,{kind,index}:Selection){
  switch(kind){
    case 'rooms':return s.rooms[index].outline
    case 'passages':return s.passages[index].outline ?? s.passages[index].points
    case 'routes':return s.routes[index].points
    case 'departure':return s.departure
  }
}

export function anchor(s:Station,item:Selection):Point{
  const {kind,index}=item
  switch(kind){
    case 'spawn':case 'core':case 'cradle': return s[kind]!
    case 'outerLock':return center(s.outerLock!)
    case 'rooms':case 'gates':return center(s[kind][index])
    case 'routes':case 'passages':case 'departure':{
      const points=vertices(s,item)!
      return midpoint(points[0],points[points.length-1])
    }
    case 'machines':case 'banks':return s[kind][index]
    case 'source':return s.circuits[index].source
    case 'bots':return s.bots[index].home
    case 'patrol':return s.bots[index].patrol
    default:return s[kind][index].pos!
  }
}

export function items(s:Station):Selection[]{
  return (Object.keys(tools) as Kind[]).flatMap(kind=>{
    switch(kind){
      case 'spawn':return s.rooms.length?[ref(kind)]:[]
      case 'core':case 'cradle':case 'outerLock':return s[kind] ? [ref(kind)] : []
      case 'departure':return s.departure.length ? [ref(kind)] : []
      case 'source':return s.circuits.map((_,i)=>ref(kind,i))
      case 'patrol':return s.bots.map((_,i)=>ref(kind,i))
      case 'records':return s.records.flatMap((r,i)=>r.pos ? [ref(kind,i)] : [])
      default:return s[kind].map((_,i)=>ref(kind,i))
    }
  })
}

export function describe(s:Station,{kind,index:i}:Selection){
  switch(kind){
    case 'rooms':case 'berths':case 'emitters':return s[kind][i].name
    case 'machines':return s.machines[i].kind
    case 'bots':case 'caches':case 'banks':return s[kind][i].id
    case 'patrol':return s.bots[i].id+' patrol'
    case 'source':return s.circuits[i].id+' cell'
    case 'gates':case 'circuits':return s[kind][i].id
    case 'labels':return s.labels[i].text
    case 'records':return s.records[i].title
    case 'signs':return s.signs[i].lines.join(' ')
    case 'pickups':case 'pods':return s[kind][i].label
    case 'passages':return s.passages[i].rooms.join(' → ')
    case 'routes':return s.routes[i].from+' → '+s.routes[i].to
    default:return tools[kind]
  }
}

export function roomRect(a:Point,b:Point):Rect {
  return Math.abs(a.x-b.x)<40 || Math.abs(a.y-b.y)<40
    ? {x:a.x-350,y:a.y-250,w:700,h:500}
    : {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}
}
export function bevel({x,y,w,h}:Rect){
  const k=Math.min(w,h)*.18
  return [[k,0],[w-k,0],[w,k],[w,h-k],[w-k,h],[k,h],[0,h-k],[0,k]].map(([u,v])=>({x:x+u,y:y+v}))
}
export function resize(room:Room,w:number,h:number){
  for(const p of room.outline){
    p.x=room.x+(p.x-room.x)*w/Math.max(room.w,1)
    p.y=room.y+(p.y-room.y)*h/Math.max(room.h,1)
  }
  room.w=w;room.h=h
}
export function fitRoom(room:Room) {
  const xs=room.outline.map(p=>p.x),ys=room.outline.map(p=>p.y)
  room.x=Math.min(...xs);room.y=Math.min(...ys)
  room.w=Math.max(...xs)-room.x;room.h=Math.max(...ys)-room.y
}

function shift(p:Point,dx:number,dy:number){p.x+=dx;p.y+=dy}
export function move(s:Station,item:Selection,dx:number,dy:number,contents=false){
  const {kind,index}=item
  const points=vertices(s,item)
  if(kind==='rooms'){
    const room=s.rooms[index]
    if(contents){
      for(const child of items(s)){
        if(child.kind==='rooms' || lineTools.includes(child.kind))continue
        if(child.kind==='pods'&&s.pods[child.index].locked&&s.banks.some(b=>b.id===s.pods[child.index].id))continue
        if(pointInPolygon(anchor(s,child),room.outline))move(s,child,dx,dy)
      }
      for(const path of s.passages)for(const p of path.points ?? path.outline ?? [])
        if(pointInPolygon(p,room.outline))shift(p,dx,dy)
    }
    shift(room,dx,dy)
  }
  if(points)points.forEach(p=>shift(p,dx,dy))
  else if(kind==='gates')shift(s.gates[index],dx,dy)
  else if(kind==='outerLock')shift(s.outerLock!,dx,dy)
  else{
    shift(anchor(s,item),dx,dy)
    if(kind==='berths')for(const route of s.routes){
      if(route.from===s.berths[index].id)shift(route.points[0],dx,dy)
      if(route.to===s.berths[index].id)shift(route.points.at(-1)!,dx,dy)
    }
    if(kind==='pods'&&s.pods[index].locked){
      const bank=s.banks.find(b=>b.id===s.pods[index].id)
      if(bank)shift(bank,dx,dy)
    }
    if(kind==='banks'){
      const pod=s.pods.find(p=>p.locked&&p.id===s.banks[index].id)
      if(pod)shift(pod.pos,dx,dy)
    }
  }
}

const nextId=(s:Station,prefix:string)=>{
  const existing=new Set([s.rooms,s.gates,s.circuits,s.bots,s.emitters,s.caches,s.records,s.pods,s.banks].flatMap(list=>list.map(r=>r.id)))
  let n=1
  while(existing.has(prefix+'-'+n))n++
  return prefix+'-'+n
}
const nearestBerth=(s:Station,p:Point)=>s.berths.slice().sort((a,b)=>distance(a.pos,p)-distance(b.pos,p))[0]
export function addPath(s:Station,kind:Kind,points:Point[]):Selection{
  const first=points[0],last=points.at(-1)!
  if(kind==='departure'){s.departure=points;return ref(kind)}
  if(kind==='routes'){
    const a=nearestBerth(s,first),b=nearestBerth(s,last)
    if(!a||!b||a===b)throw Error('Start and end the route at different Haven berths.')
    points[0]={...a.pos};points[points.length-1]={...b.pos}
    return ref(kind,s.routes.push({from:a.id,to:b.id,points,gates:[]})-1)
  }
  const a=roomAt(s,first),b=roomAt(s,last)
  if(!a||!b||a===b)throw Error('Place the two ends inside different rooms.')
  return ref('passages',s.passages.push({rooms:[a.id,b.id],width:200,radiation:false,points})-1)
}

export function place(s:Station,kind:Kind,p:Point,end=p):Selection{
  const {x,y}=p, pos={x,y}, sector=roomAt(s,p)?.id ?? s.rooms[0]?.id
  const region=regionAt(s,sector)
  const feed=s.circuits.at(-1)?.id
  switch(kind){
    case 'rooms':{
      const rect=roomRect(p,end),id=nextId(s,'room')
      const room={...rect,id,outline:bevel(rect),color:'#8cbdac',name:'Room '+(s.rooms.length+1),subtitle:''}
      regionAt(s,roomAt(s,p)?.id).rooms.push(id)
      if(!s.rooms.length){
        s.spawn=center(room)
        s.berths.push({id:'breach',name:'Home berth',room:id,pos:center(room)})
      }
      return ref(kind,s.rooms.push(room)-1)
    }
    case 'spawn':case 'core':case 'cradle':s[kind]=pos;return ref(kind)
    case 'outerLock':{
      const gate=s.outerLock??{id:'outer-lock',kind:'socket',label:'OUTER LOCK',w:24,h:200,color:'#65baff'}
      s.outerLock={...gate,x:x-gate.w/2,y:y-gate.h/2}
      return ref(kind)
    }
    case 'gates':{
      let best=150,vertical=true,passage
      for(const t of s.passages)for(let i=1;i<(t.points?.length??0);i++){
        const a=t.points![i-1],b=t.points![i],dx=b.x-a.x,dy=b.y-a.y
        const k=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)))
        const gap=Math.hypot(x-a.x-dx*k,y-a.y-dy*k)
        if(gap<best){best=gap;vertical=Math.abs(dx)>Math.abs(dy);passage=t}
      }
      const span=passage?.width??200,w=vertical?30:span,h=vertical?span:30,id=nextId(s,'gate')
      if(passage&&!passage.gate)passage.gate=id
      return ref(kind,s.gates.push({id,x:x-w/2,y:y-h/2,w,h,kind:'socket',label:'POWER OFF',color:'#65baff'})-1)
    }
    case 'circuits':{
      const id=nextId(s,'bus')
      s.objectives.push({id,title:'Power '+id,detail:'Tow a battery into the receiver.',region:region.id,barriers:[]})
      return ref(kind,s.circuits.push({id,pos,label:'POWER BUS',source:{x:x+150,y},gates:[]})-1)
    }
    case 'berths':{
      const id=districts.find(d=>!s.berths.some(b=>b.id===d))
      if(!id)throw Error('All six regional berths are installed.')
      if(!s.regions.some(r=>r.id===id)){
        s.regions.push({id,name:id,rooms:[],bounds:[x-700,y-550,1400,1100]})
        assignRoom(s,sector,id)
      }
      return ref(kind,s.berths.push({id,name:'Service berth',pos,room:sector})-1)
    }
    case 'caches':return ref(kind,s.caches.push({id:nextId(s,'salvage'),value:500,pos,sector})-1)
    case 'bots':
      if(!feed)throw Error('Add a receiver first to supply the bot garage.')
      return ref(kind,s.bots.push({id:nextId(s,'bot'),kind:'security',power:feed,home:pos,patrol:{x:x+180,y}})-1)
    case 'emitters':return ref(kind,s.emitters.push({id:nextId(s,'leak'),name:'EXPOSED FEED',pos,range:240,coreRange:70,bodyRadius:26})-1)
    case 'records':return ref(kind,s.records.push({id:nextId(s,'log'),pos,speaker:'STATION LOG',title:'New recording',text:'Signal received.'})-1)
    case 'machines':return ref(kind,s.machines.push({...pos,kind:'press',feed:feed??'haven',radius:292,scale:.8})-1)
    case 'labels':return ref(kind,s.labels.push({text:'SERVICE BAY',pos})-1)
    case 'signs':return ref(kind,s.signs.push({lines:['TRANSIT'],region:region.id,direction:{x:1,y:0},pos})-1)
    case 'pickups':{
      const id=['impact','blaster','radiation','teleporter'].find(v=>!s.pickups.some(m=>m.id===v))
      if(!id)throw Error('Each of the four modules already has a location.')
      return ref(kind,s.pickups.push({id,pos,label:id,detail:'Tow to Haven for installation.',sector})-1)
    }
    case 'pods':{
      if(s.pods.length>=12)throw Error('Haven has twelve passenger slots.')
      return ref(kind,s.pods.push({id:nextId(s,'survival'),pos,sector,label:'Survival pod',locked:false,value:1000})-1)
    }
    case 'banks':{
      const pod=s.pods.find(pod=>!s.banks.some(b=>b.id===pod.id))
      if(!pod)throw Error('Place a pod before adding its berth.')
      return ref(kind,s.banks.push({id:pod.id,x,y,w:64,h:68,facing:1})-1)
    }
    default:throw Error('Select an existing object to move this endpoint.')
  }
}

export function assignRoom(s:Station,id:string,district:District){
  for(const region of s.regions){
    region.rooms=region.rooms.filter(room=>room!==id)
    if(region.id===district)region.rooms.push(id)
  }
}

export function remove(s:Station,{kind,index}:Selection){
  switch(kind){
    case 'spawn':throw Error('Move the spawn point instead.')
    case 'core':case 'cradle':case 'outerLock':s[kind]=null;return
    case 'departure':s.departure=[];return
    case 'source':case 'patrol':throw Error('Remove the parent receiver or bot to delete this endpoint.')
    case 'rooms':{
      const id=s.rooms[index].id
      if(s.berths.some(b=>b.room===id))throw Error('Reassign the Haven berth before deleting this room.')
      s.passages=s.passages.filter(p=>!p.rooms.includes(id))
      for(const region of s.regions)region.rooms=region.rooms.filter(r=>r!==id)
      break
    }
    case 'gates':{
      const id=s.gates[index].id
      for(const owner of [...s.circuits,...s.routes])owner.gates=owner.gates.filter(g=>g!==id)
      for(const t of s.passages)if(t.gate===id)delete t.gate
      for(const step of s.objectives)step.barriers=step.barriers.filter(g=>g!==id)
      break
    }
    case 'circuits':{
      const id=s.circuits[index].id
      if(s.bots.some(b=>b.power===id))throw Error('Reassign the connected bots first.')
      for(const pod of s.pods)if(pod.power===id){delete pod.power;pod.locked=false}
      for(const b of [...s.berths,...s.records])if(b.power===id)delete b.power
      for(const m of s.machines)if(m.feed===id)m.feed='haven'
      for(const l of s.labels)if(l.feed===id)delete l.feed
      s.objectives=s.objectives.filter(o=>o.id!==id)
      break
    }
    case 'berths':{
      const id=s.berths[index].id
      if(id==='breach')throw Error('The home berth is required. Drag it to relocate Haven.')
      s.routes=s.routes.filter(r=>r.from!==id&&r.to!==id)
      break
    }
    case 'pods':s.banks=s.banks.filter(b=>b.id!==s.pods[index].id);break
  }
  s[kind].splice(index,1)
}
