import { ArrowDown, ArrowUp, Scan, Trash2 } from 'lucide-react'
import { mechanisms, type Station, type District } from '../stationData'
import { anchor, assignRoom, describe, distance, fitRoom, items, move, ref, same, regionAt, resize, tools, vertices, type Selection } from './model'

type Edit=(mutate:(s:Station)=>void,group?:string)=>void
type Choice=string|{value:string;name:string}
type Props={s:Station;item?:Selection;edit:Edit;select:(item?:Selection)=>void;focus:()=>void;remove:()=>void;node?:number;step:number;contents:boolean;toggleContents:()=>void}
const options=(list:{id:string;name?:string}[])=>list.map(o=>({value:o.id,name:o.name??o.id}))
function Pick({label,value,choices,set,empty}:{label:string;value?:string;choices:readonly Choice[];set:(v:string)=>void;empty?:string}){
  return <label>{label}<select value={value??''} onChange={e=>set(e.target.value)}>
    {empty&&<option value="">{empty}</option>}
    {choices.map(c=>typeof c==='string'?<option key={c}>{c}</option>:<option key={c.value} value={c.value}>{c.name}</option>)}
  </select></label>
}
function Field({label,value,set,long=false}:{label:string;value:string;set:(v:string)=>void;long?:boolean}){
  return <label>{label}{long?<textarea rows={4} value={value} onChange={e=>set(e.target.value)}/>:<input value={value} onChange={e=>set(e.target.value)}/>}</label>
}
function Numeric({label,value,set,min=-50000,max=50000,step=1}:{label:string;value:number;set:(v:number)=>void;min?:number;max?:number;step?:number}){
  return <label>{label}<input type="number" min={min} max={max} step={step} key={value} defaultValue={+value.toFixed(3)}
    onFocus={e=>e.target.select()} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
    onBlur={e=>{const v=e.target.valueAsNumber
      if(e.target.value!==String(+value.toFixed(3))&&Number.isFinite(v))set(Math.max(min,Math.min(max,v)))
      else e.target.value=String(+value.toFixed(3))
    }}/></label>
}

export function Inspector({s,item,edit,select,focus,remove,node,step,contents,toggleContents}:Props){
  const buses=s.circuits.map(c=>c.id),regions=options(s.regions),rooms=options(s.rooms)
  const kind=item?.kind,i=item?.index??0
  const path=item&&vertices(s,item)
  const at=item&&anchor(s,item)
  const pos=node!==undefined&&path ? path[node] : at
  const adjacent=at?items(s).filter(o=>!same(o,item)&&distance(at,anchor(s,o))<58):[]
  const door=kind==='gates'?s.gates[i]:kind==='outerLock'?s.outerLock:undefined
  const setPosition=(axis:'x'|'y',v:number)=>edit(d=>{
    if(!item||!pos)return
    if(node!==undefined&&path){
      vertices(d,item)![node][axis]=v
      if(kind==='rooms')fitRoom(d.rooms[i])
    }else move(d,item,axis==='x'?v-pos.x:0,axis==='y'?v-pos.y:0,contents)
  })
  const links=(selected:string[],update:(d:Station,next:string[])=>void)=><details>
    <summary>Doors · {selected.length}</summary>
    {s.gates.filter(g=>kind==='routes'||g.kind==='socket').map(g=><label className="ss-check" key={g.id}><input type="checkbox" checked={selected.includes(g.id)}
      onChange={()=>edit(d=>update(d,selected.includes(g.id)?selected.filter(id=>id!==g.id):[...selected,g.id]))}/>{g.id}</label>)}
  </details>
  const circuit=s.circuits[i]
  const objective=circuit&&s.objectives.findIndex(o=>o.id===circuit.id)
  const order=(delta:number)=>edit(d=>{
    const [step]=d.objectives.splice(objective,1)
    d.objectives.splice(objective+delta,0,step)
  })
  const district=kind==='rooms'?regionAt(s,s.rooms[i].id):undefined
  const regionIndex=district?s.regions.indexOf(district):0
  return <div className="ss-fields">
    <div className="ss-tabs">
      <button aria-pressed={!item} onClick={()=>select()}>Station</button>
      <button aria-pressed={!!item} disabled={!item} onClick={focus}>Object</button>
    </div>
    {!kind||!item?<section>
      <Field label="Station name" value={s.name} set={v=>edit(d=>{d.name=v},'name')}/>
      <div className="ss-pair">{(['width','height'] as const).map(k=><Numeric key={k} label={k==='width'?'Width':'Height'} min={400} step={100} value={s[k]} set={v=>edit(d=>{d[k]=v;if(d.regions.length===1)d.regions[0].bounds=[0,0,d.width,d.height]})}/>)}</div>
      <Pick label="Mission" choices={[{value:'orison',name:'Orison campaign'},{value:'sandbox',name:'Sandbox'}]} value={s.mission}
        set={v=>edit(d=>{d.mission=v as Station['mission']})}/>
      <h3>Station index</h3>
      <div className="ss-stats">{[['Rooms',s.rooms.length],['Passages',s.passages.length],['Circuits',s.circuits.length],['Berths',s.berths.length]].map(([label,count])=><div key={label}><strong>{count}</strong>{label}</div>)}</div>
      {s.regions.map(r=><details key={r.id} open={s.regions.length===1||r.id==='breach'}><summary>{r.name} · {r.rooms.length}</summary>
        {r.rooms.map(id=>{const n=s.rooms.findIndex(room=>room.id===id)
          return n<0?null:<button key={id} className="ss-row" onClick={()=>select(ref('rooms',n))}>{s.rooms[n].name}</button>})}</details>)}
      <h3>Controls</h3>
      <p>Wheel to zoom · Space to pan<br/>Shift + arrows to nudge by 1<br/>Alt to bypass snap · F to frame<br/>Delete to remove · Esc to cancel</p>
    </section>:<section>
      <div className="ss-selection"><div><small>{tools[kind]}</small><strong>{describe(s,item)}</strong></div>
        <button title="Frame selection (F)" onClick={focus}><Scan/></button></div>
      {adjacent.length>0&&<div>{adjacent.map(o=><button key={o.kind+o.index} className="ss-row" onClick={()=>select(o)}>Also here · {tools[o.kind]}</button>)}</div>}
      {pos&&<div className="ss-pair">{(['x','y'] as const).map(k=><Numeric key={k} label={(node===undefined?'Center ':'Node '+(node+1)+' ')+k.toUpperCase()} step={step} value={pos[k]} set={v=>setPosition(k,v)}/>)}</div>}
      {path&&<p>{path.length} nodes · Drag a node or click a midpoint to split. Delete removes the selected node.</p>}
      {kind==='rooms'&&<>
        <Field label="Room name" value={s.rooms[i].name} set={v=>edit(d=>{d.rooms[i].name=v},'room')}/>
        <div className="ss-pair">
          <Numeric label="Width" min={80} step={step} value={s.rooms[i].w} set={v=>edit(d=>resize(d.rooms[i],v,d.rooms[i].h))}/>
          <Numeric label="Height" min={80} step={step} value={s.rooms[i].h} set={v=>edit(d=>resize(d.rooms[i],d.rooms[i].w,v))}/>
        </div>
        <label className="ss-check"><input type="checkbox" checked={contents} onChange={toggleContents}/>Move contents with room</label>
        <Pick label="District" value={district?.id} choices={regions} set={v=>edit(d=>assignRoom(d,d.rooms[i].id,v as District))}/>
        <details><summary>District bounds</summary>
          <Field label="District name" value={district!.name} set={v=>edit(d=>{d.regions[regionIndex].name=v},'district')}/>
          <div className="ss-pair">{['Left','Top','Width','Height'].map((k,j)=><Numeric key={k} label={k} value={district!.bounds[j]} min={j<2?0:100} set={v=>edit(d=>{d.regions[regionIndex].bounds[j]=v})}/>)}</div>
        </details>
        <label>Room color<input type="color" value={s.rooms[i].color} onChange={e=>edit(d=>{d.rooms[i].color=e.target.value},'room-color')}/></label>
        <Field label="Subtitle" value={s.rooms[i].subtitle} set={v=>edit(d=>{d.rooms[i].subtitle=v},'subtitle')}/>
        <label>Asteroids<input type="number" min={0} max={64} placeholder="District default" value={s.rooms[i].debris??''}
          onChange={e=>edit(d=>{d.rooms[i].debris=e.target.value===''?undefined:Math.max(0,Math.min(64,Math.round(Number(e.target.value))))})}/></label>
      </>}
      {kind==='passages'&&<>
        {['From','To'].map((label,j)=><Pick key={label} label={label} choices={rooms} value={s.passages[i].rooms[j]} set={v=>edit(d=>{d.passages[i].rooms[j]=v})}/>)}
        {s.passages[i].points&&<Numeric label="Tunnel width" min={60} value={s.passages[i].width!} set={v=>edit(d=>{d.passages[i].width=v})}/>}
        {s.passages[i].points&&<label className="ss-check"><input type="checkbox" checked={!!s.passages[i].radiation} onChange={e=>edit(d=>{d.passages[i].radiation=e.target.checked})}/>Radiation conduits</label>}
        <Pick label="Door" empty="Open passage" choices={options(s.gates)} value={s.passages[i].gate} set={v=>edit(d=>{d.passages[i].gate=v||undefined})}/>
      </>}
      {door&&<>
        <Field label="Door label" value={door.label} set={v=>edit(d=>{(kind==='outerLock'?d.outerLock!:d.gates[i]).label=v},'door-label')}/>
        {kind==='gates'&&<><Pick label="Door type" choices={['socket','blast','rubble']} value={door.kind} set={v=>edit(d=>{
          d.gates[i].kind=v
          if(v!=='socket')for(const c of d.circuits)c.gates=c.gates.filter(g=>g!==door.id)
        })}/>
        {door.kind==='socket'&&<Pick label="Power feed" choices={buses} value={s.circuits.find(c=>c.gates.includes(door.id))?.id} empty="Unwired" set={v=>edit(d=>{
          for(const c of d.circuits){c.gates=c.gates.filter(g=>g!==door.id);if(c.id===v)c.gates.push(door.id)}
        })}/>}</>}
        <div className="ss-pair">{(['w','h'] as const).map(k=><Numeric key={k} label={k==='w'?'Width':'Height'} value={door[k]} min={4}
          set={v=>edit(d=>{const g=kind==='outerLock'?d.outerLock!:d.gates[i];g[k==='w'?'x':'y']+=(g[k]-v)/2;g[k]=v})}/>)}</div>
        <button onClick={()=>edit(d=>{const g=kind==='outerLock'?d.outerLock!:d.gates[i];g.x+=(g.w-g.h)/2;g.y+=(g.h-g.w)/2;[g.w,g.h]=[g.h,g.w]})}>Rotate 90°</button>
      </>}
      {(kind==='circuits'||kind==='source')&&<>
        <button onClick={()=>select(ref(kind==='source'?'circuits':'source',i))}>Locate {kind==='source'?'receiver':'cell'}</button>
        <Field label="Receiver label" value={circuit.label} set={v=>edit(d=>{d.circuits[i].label=v},'bus')}/>
        {links(circuit.gates,(d,v)=>{
          for(const c of d.circuits)c.gates=c.gates.filter(g=>!v.includes(g))
          d.circuits[i].gates=v
        })}
        <label className="ss-check"><input type="checkbox" checked={circuit.flags?.includes('ignition-ready')??false} onChange={e=>edit(d=>{
          const flags=(d.circuits[i].flags??[]).filter(f=>f!=='ignition-ready')
          d.circuits[i].flags=e.target.checked?[...flags,'ignition-ready']:flags
        })}/>Release ignition core</label>
        {objective>=0&&<>
          <h3>Objective {objective+1} of {s.objectives.length}</h3>
          <div className="ss-pair"><button disabled={!objective} onClick={()=>order(-1)}><ArrowUp/>Earlier</button><button disabled={objective===s.objectives.length-1} onClick={()=>order(1)}><ArrowDown/>Later</button></div>
          <Pick label="District" choices={regions} value={s.objectives[objective].region} set={v=>edit(d=>{d.objectives[objective].region=v as District})}/>
          <Field label="Objective" value={s.objectives[objective].title} set={v=>edit(d=>{d.objectives[objective].title=v},'title')}/>
          <Field label="Guidance" long value={s.objectives[objective].detail} set={v=>edit(d=>{d.objectives[objective].detail=v},'detail')}/>
        </>}
      </>}
      {(kind==='bots'||kind==='patrol')&&<>
        <Pick label="Bot type" choices={['tug','security']} value={s.bots[i].kind} set={v=>edit(d=>{d.bots[i].kind=v as 'tug'|'security'})}/>
        <Pick label="Power feed" choices={buses} value={s.bots[i].power} set={v=>edit(d=>{d.bots[i].power=v})}/>
        <button onClick={()=>select(ref(kind==='bots'?'patrol':'bots',i))}>Locate {kind==='bots'?'patrol point':'garage'}</button>
      </>}
      {kind==='berths'&&<>
        <Field label="Berth name" value={s.berths[i].name} set={v=>edit(d=>{d.berths[i].name=v},'berth')}/>
        <Pick label="Room" choices={rooms} value={s.berths[i].room} set={v=>edit(d=>{d.berths[i].room=v})}/>
        <Pick label="Power feed" choices={buses} empty="Always available" value={s.berths[i].power} set={v=>edit(d=>{d.berths[i].power=v||undefined})}/>
      </>}
      {kind==='routes'&&links(s.routes[i].gates,(d,v)=>{d.routes[i].gates=v})}
      {kind==='machines'&&<>
        <Pick label="Mechanism" choices={mechanisms} value={s.machines[i].kind} set={v=>edit(d=>{d.machines[i].kind=v as typeof mechanisms[number];d.machines[i].radius=400})}/>
        <Pick label="Power feed" choices={['haven',...buses]} value={s.machines[i].feed} set={v=>edit(d=>{d.machines[i].feed=v})}/>
        <Numeric label="Scale" step={.05} min={.1} max={2} value={s.machines[i].scale??1} set={v=>edit(d=>{d.machines[i].scale=v;d.machines[i].radius=400*v})}/>
        <label className="ss-check"><input type="checkbox" checked={s.machines[i].reverse??false} onChange={e=>edit(d=>{d.machines[i].reverse=e.target.checked})}/>Reverse</label>
      </>}
      {kind==='emitters'&&<>
        <Field label="Emitter" value={s.emitters[i].name} set={v=>edit(d=>{d.emitters[i].name=v},'emitter')}/>
        <Numeric label="Field radius" min={s.emitters[i].coreRange+1} max={3000} value={s.emitters[i].range} set={v=>edit(d=>{d.emitters[i].range=v})}/>
        <Numeric label="Full dose radius" min={s.emitters[i].bodyRadius} max={s.emitters[i].range-1} value={s.emitters[i].coreRange} set={v=>edit(d=>{d.emitters[i].coreRange=v})}/>
      </>}
      {kind==='records'&&<>
        {(['title','speaker','text'] as const).map(k=><Field key={k} label={k} long={k==='text'} value={s.records[i][k]} set={v=>edit(d=>{d.records[i][k]=v},k)}/>)}
        <Pick label="Power feed" choices={buses} empty="Always available" value={s.records[i].power} set={v=>edit(d=>{d.records[i].power=v||undefined})}/>
      </>}
      {kind==='labels'&&<>
        <Field label="Wall text" value={s.labels[i].text} set={v=>edit(d=>{d.labels[i].text=v},'label')}/>
        <Pick label="Power feed" choices={buses} empty="Static" value={s.labels[i].feed} set={v=>edit(d=>{d.labels[i].feed=v||undefined})}/>
        {s.labels[i].feed&&<Field label="Powered text" value={s.labels[i].live??''} set={v=>edit(d=>{d.labels[i].live=v},'live')}/>}
      </>}
      {kind==='signs'&&<>
        <Field label="Wayfinding text" long value={s.signs[i].lines.join('\n')} set={v=>edit(d=>{d.signs[i].lines=v.split('\n')},'sign')}/>
        <button onClick={()=>edit(d=>{const a=d.signs[i].direction;d.signs[i].direction={x:-a.y,y:a.x}})}>Rotate arrow 90°</button>
      </>}
      {(kind==='pods'||kind==='caches'||kind==='pickups')&&<Pick label="Room" choices={rooms} value={s[kind][i].sector} set={v=>edit(d=>{d[kind][i].sector=v})}/>}
      {kind==='pods'&&<Pick label="Release circuit" empty="Free to tow" choices={buses} value={s.pods[i].locked?s.pods[i].power??'ward-power':''}
        set={v=>edit(d=>{d.pods[i].locked=!!v;d.pods[i].power=v||undefined})}/>}
      {kind==='banks'&&<button onClick={()=>edit(d=>{d.banks[i].facing*=-1})}>Reverse berth</button>}
      {kind==='caches'&&<Numeric label="Credits" min={0} value={s.caches[i].value} set={v=>edit(d=>{d.caches[i].value=v})}/>}
      {kind==='pickups'&&<>
        <Pick label="Module" choices={['impact','blaster','radiation','teleporter'].filter(id=>!s.pickups.some((p,j)=>j!==i&&p.id===id))} value={s.pickups[i].id}
          set={v=>edit(d=>{d.pickups[i].id=v;d.pickups[i].label=v})}/>
        <Field label="Description" long value={s.pickups[i].detail} set={v=>edit(d=>{d.pickups[i].detail=v},'description')}/>
      </>}
      <button className="ss-delete" disabled={kind==='spawn'||kind==='source'||kind==='patrol'||(kind==='berths'&&s.berths[i].id==='breach')} onClick={remove}><Trash2/>Delete {node===undefined?tools[kind]:'node'}</button>
    </section>}
  </div>
}
