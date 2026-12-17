import { memo } from 'react'
import { icons, tones } from './symbols'
import type { Station } from '../stationData'
import type { Vector2 as Point } from '../types'
import { corridor } from '../stationGeometry'
import { anchor, describe, items, midpoint, pathText, ref, same, vertices, type Kind, type Selection } from './model'

const districtColor=['#72e8b2','#7fc6fa','#ffc27b','#bbabff','#80dfd5','#ff9e72']
type Props={s:Station; selected?:Selection;node?:number;scale:number;showPower:boolean;showDetails:boolean;showNames:boolean;showRoutes:boolean}
export const StationMap=memo(function StationMap({s,selected,node,scale,showPower,showDetails,showNames,showRoutes}:Props){
  const unit=1/scale
  const paths=selected&&vertices(s,selected)
  const active=(kind:Kind,index:number)=>same(selected,ref(kind,index))
  const show=(kind:Kind,index:number)=>active(kind,index)||showDetails||scale>.24||['spawn','core','cradle','berths','circuits','source','bots','emitters','gates','outerLock'].includes(kind)
  const tag=(kind:Kind,index:number)=>({'data-object':kind+' '+index,className:active(kind,index)?'ss-object selected':'ss-object'})
  const route=(kind:'routes'|'departure',points:Point[],i:number)=><g key={i} {...tag(kind,i)}>
    <polyline points={pathText(points)} stroke="transparent" strokeWidth={10} fill="none"/>
    <polyline points={pathText(points)} stroke={tones[kind]} strokeWidth={active(kind,i)?2.4:1.2} strokeDasharray="7 5" fill="none"/>
  </g>
  return <>
    <rect width={s.width} height={s.height} fill="url(#ss-grid)" stroke="#2e4945" strokeDasharray="5 6"/>
    {s.passages.map((p,i)=>{
      let shapes:Point[][]=[]
      try{shapes=p.outline?[p.outline]:corridor(p).map(v=>v.shape)}catch{return null}
      return <g key={i} {...tag('passages',i)}>
        {shapes.map((shape,j)=><polygon key={j} points={pathText(shape)} stroke="#426962" fill="#183330"/>)}
        {p.points&&<polyline points={pathText(p.points)} fill="none" stroke={p.radiation?'#bc9bfe':'#578981'} strokeDasharray="3 5"/>}
      </g>
    })}
    {s.rooms.map((r,i)=>{
      const n=s.regions.findIndex(d=>d.rooms.includes(r.id)),color=districtColor[n%6]??'#8acdb6'
      return <g {...tag('rooms',i)} key={r.id}>
        <polygon points={pathText(r.outline)} fill="#0d1d1c" stroke={color} strokeWidth="1.35"/>
        <polygon points={pathText(r.outline)} fill={color} fillOpacity=".095"/>
      </g>
    })}
    {showPower&&s.circuits.map((c,i)=>{
      const targets=[...s.gates.filter(g=>c.gates.includes(g.id)).map(g=>anchor(s,ref('gates',s.gates.indexOf(g)))),
        ...s.bots.filter(b=>b.power===c.id).map(b=>b.home),...s.machines.filter(m=>m.feed===c.id),
        ...s.berths.filter(b=>b.power===c.id).map(b=>b.pos),
        ...s.labels.filter(l=>l.feed===c.id).map(l=>l.pos),
        ...s.records.flatMap(r=>r.power===c.id&&r.pos?[r.pos]:[]),
        ...s.pods.filter(p=>p.locked&&(p.power??'ward-power')===c.id).map(p=>p.pos),
        ...(s.core&&c.flags?.includes('ignition-ready')?[s.core]:[])]
      return <g key={i} pointerEvents="none" stroke={active('circuits',i)?'#fff799':'#75cff2'} strokeDasharray="3 4" opacity={active('circuits',i)?1:.67}>
        {targets.map((p,j)=><line key={j} x1={c.pos.x} y1={c.pos.y} x2={p.x} y2={p.y}/>)}
      </g>
    })}
    {s.routes.map((r,i)=>(showRoutes||active('routes',i))&&route('routes',r.points,i))}
    {!!s.departure.length&&(showRoutes||active('departure',0))&&route('departure',s.departure,0)}
    {s.bots.map((b,i)=>(showDetails||active('bots',i)||active('patrol',i))&&<line key={i} x1={b.home.x} y1={b.home.y} x2={b.patrol.x} y2={b.patrol.y} stroke="#ef887c" opacity=".64" strokeDasharray="2 4" pointerEvents="none"/>)}
    {s.emitters.map((e,i)=><circle key={i} cx={e.pos.x} cy={e.pos.y} r={e.range} fill="#b691ff12" stroke="#c499ff88" strokeDasharray="3 5" pointerEvents="none"/>)}
    {items(s).sort((a,b)=>Number(same(a,selected))-Number(same(b,selected))).map(item=>{
      const {kind,index:i}=item
      if(vertices(s,item)||!show(kind,i))return null
      const p=anchor(s,item),Icon=icons[kind],color=tones[kind],hot=active(kind,i)
      const door=kind==='gates'?s.gates[i]:kind==='outerLock'?s.outerLock:undefined
      const tiny=scale<.18&&!hot
      const r=Math.max(7*unit,kind==='berths'?100:kind==='machines'?s.machines[i].radius*.55:19)
      const text=kind==='labels'?s.labels[i].text:kind==='signs'?s.signs[i].lines.join(' '):undefined
      return <g key={kind+i} {...tag(kind,i)} transform={'translate('+p.x+' '+p.y+')'} style={{color}}>
        <title>{describe(s,item)}</title>
        {door?<rect x={-door.w/2} y={-door.h/2} width={door.w} height={door.h} strokeWidth={2} stroke={color} fill="#b75d36"/>:
        text&&scale>.5?<text fill={color} fontSize={kind==='labels'?11:18} textAnchor="middle" dominantBaseline="middle">{text}</text>:
        tiny&&kind!=='berths'?<path d="M0 -4 L4 0 0 4 -4 0Z" transform={'scale('+unit+')'} fill={color} stroke="#081313" strokeWidth="1"/>:
        <><circle r={r} fill="#091614" stroke={color} strokeOpacity=".65"/>
        <Icon x={-r*.73} y={-r*.73} width={r*1.46} height={r*1.46} strokeWidth={1.6}/></>}
        {hot&&<circle r={r+5*unit} stroke="#fff9bb" strokeDasharray="4 3" fill="none"/>}
      </g>
    })}
    {showNames&&s.rooms.map((room,i)=>{
      const text=room.name
      const fs=Math.min(13,Math.max(9,room.w*scale/(text.length*.66)))
      if(room.w*scale<text.length*4.4&&!active('rooms',i))return null
      return <text key={room.id} x={room.x+room.w/2} y={room.y+room.h*.37} pointerEvents="none" textAnchor="middle"
        fontSize={fs*unit} fontWeight="600" stroke="#0e1a19" strokeWidth={3} paintOrder="stroke" fill="#e0f0eb">{text}</text>
    })}
    {paths&&selected&&<>
      <polyline points={pathText(paths)} stroke="#ffe7a3" strokeWidth="1.7" fill="none" pointerEvents="none"/>
      {paths.map((p,i)=>{
        const next=paths[i+1]??(selected.kind==='rooms'||selected.kind==='passages'&&s.passages[selected.index].outline?paths[0]:undefined)
        const mid=next&&midpoint(p,next)
        return <g key={i}>
          {mid&&<circle className="ss-handle insert" data-insert={i+1} cx={mid.x} cy={mid.y} r={3.3*unit} fill="#071d18" stroke="#e7d391"/>}
          <circle className="ss-handle" data-node={i} cx={p.x} cy={p.y} r={(node===i?6:4.5)*unit} stroke="#fff6cd" fill={node===i?'#ff9a47':'#345646'}/>
        </g>
      })}
    </>}
  </>
})
