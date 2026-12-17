import { useEffect, useRef, useState, useMemo } from 'react'
import type { PointerEvent as Pen, WheelEvent } from 'react'
import { ArrowLeft, Check, ChevronDown, CircleAlert, FileDown, FolderOpen, Grid3X3, Hand, Layers, Maximize, Minus, MousePointer2, PanelsTopLeft, Play, Plus, Redo2, Save, Search, Undo2, X } from 'lucide-react'
import type { Vector2 as Point } from '../types'
import { builtInStation, type Station } from '../stationData'
import { Inspector } from './Inspector'
import { StationMap } from './Map'
import { icons, tones } from './symbols'
import { addPath, anchor, bevel, blankStation, describe, distance, fitRoom, gridPoint, items, lineTools, midpoint, move, pathText, place, ref, remove, roomAt, roomRect, tools, vertices, type Kind, type Selection, type Tool } from './model'
import { decode, diagnose } from './document'
import { draftId, initialDraft, listDrafts, openDraft, picker, readStationFile, saveDraft, writeStationFile, type Draft, type StationFile } from './files'
import relay from '../stations/Relay.station.json'
import './studio.css'

const palette:[string,Kind[]][]=[
  ['Structure',['rooms','passages','gates','spawn']],
  ['Systems',['circuits','berths','routes','bots','emitters']],
  ['Recovery',['caches','pickups','pods','banks','core','cradle']],
  ['Back wall',['machines','signs','labels','records']],
  ['Departure',['outerLock','departure']],
]
const initialCamera=(s:Station)=>({x:s.width/2,y:s.height/2,zoom:1})
type Camera=ReturnType<typeof initialCamera>
type Drag={start:Point;pixel:Point;original:Station;camera:Camera;kind:'pan'|'room'|'move';target?:Selection;node?:number;insert?:boolean}
type Revision={station:Station;target?:Selection}
const errorMessage=(error:unknown)=>error instanceof Error ? error.message : String(error)
const testURL=new URL('./flight.html',import.meta.url).href
const offset=(x:number,y:number)=>({x,y})
const hints:Partial<Record<Tool,string>>={
  select:'Drag to move · Space + drag to pan · Scroll to zoom',
  rooms:'Click for a standard room or drag to size it',
  passages:'Start inside a room · Click to bend · Finish in another room',
  routes:'Start at a berth · Click to bend · Finish at a different berth',
  departure:'Click to mark the launch path · Enter to finish',
  circuits:'Place a receiver and its battery · Drag either end to adjust',
  gates:'Place across a passage · Choose a feed in the inspector',
  pan:'Drag to pan · Scroll to zoom',
}

export default function StationStudio(){
  const [draft,setDraft]=useState(initialDraft)
  const s=draft.station
  const [file,setFile]=useState<StationFile>()
  const [preview,setPreview]=useState<Station>()
  const [selected,setSelected]=useState<Selection>()
  const [node,setNode]=useState<number>()
  const [tool,setTool]=useState<Tool>('select')
  const [camera,setCamera]=useState(()=>initialCamera(s))
  const [size,setSize]=useState({w:900,h:600})
  const [step,setStep]=useState(20),[snap,setSnap]=useState(true)
  const [keep,setKeep]=useState(false),[contents,setContents]=useState(false)
  const [layers,setLayers]=useState({Names:true,Equipment:false,Power:false,Routes:false})
  const [popup,setPopup]=useState<'file'|'layers'|'checks'|'find'|undefined>()
  const [mobile,setMobile]=useState<'tools'|'inspector'>()
  const [query,setQuery]=useState('')
  const [notice,setNotice]=useState('')
  const [storageError,setStorageError]=useState('')
  const [cursor,setCursor]=useState<Point>()
  const [line,setLine]=useState<Point[]>([])
  const [mode,setMode]=useState('arrival')
  const [testing,setTesting]=useState<Station>()
  const [writing,setWriting]=useState(false)
  const exported=useRef<Station|undefined>(undefined)
  const input=useRef<HTMLInputElement>(null),surface=useRef<SVGSVGElement>(null),frame=useRef<HTMLIFrameElement>(null)
  const past=useRef<Revision[]>([]),future=useRef<Revision[]>([])
  const [history,setHistory]=useState([0,0])
  const grouped=useRef(''),drag=useRef<Drag|undefined>(undefined),space=useRef(false)
  const timer=useRef<number>(0)
  const saveButton=useRef<HTMLButtonElement>(null)
  const scale=Math.max(.01,Math.min((size.w-56)/s.width,(size.h-60)/s.height))*camera.zoom
  const w=size.w/scale,h=size.h/scale
  const issues=useMemo(()=>diagnose(s),[s])
  const world=preview??s
  const draftList=useMemo(()=>{try{return popup==='file'?listDrafts():[]}catch{return []}},[popup])
  const index=useMemo(()=>items(s),[s])
  function notify(text:string){
    clearTimeout(timer.current)
    setNotice(text);timer.current=window.setTimeout(()=>setNotice(''),4200)
  }
  function cancel(){
    setPopup(undefined);setTool('select');setLine([]);setPreview(undefined);drag.current=undefined
  }
  function choose(target?:Selection,n?:number){
    setSelected(target);setNode(n);grouped.current=''
    if(target)setMobile(undefined)
  }
  function zoom(factor:number,p?:Point){
    const next=Math.max(.4,Math.min(80,camera.zoom*factor))
    setCamera({x:p?p.x+(camera.x-p.x)*camera.zoom/next:camera.x,
      y:p?p.y+(camera.y-p.y)*camera.zoom/next:camera.y,zoom:next})
  }
  function focus(target=selected){
    if(!target){setCamera(initialCamera(s));return}
    const at=anchor(s,target)
    const room=target.kind==='rooms'?s.rooms[target.index]:undefined
    setCamera({...at,zoom:Math.min(80,camera.zoom/scale*Math.min(size.w/(room?room.w*1.4:950),size.h/(room?room.h*1.5:740)))})
  }
  function locate(target?:Selection){
    cancel();choose(target);if(target)focus(target)
  }
  function push(station:Station,target=selected,group=''){
    if(!group||group!==grouped.current){
      past.current.push({station:s,target:selected})
      if(past.current.length>80)past.current.shift()
    }
    future.current=[];grouped.current=group
    setHistory([past.current.length,0])
    setDraft({...draft,station});setSelected(target)
  }
  function edit(mutate:(d:Station)=>void,group=''){
    try{
      const d=structuredClone(s);mutate(d);push(d,selected,group)
    }catch(error){notify(errorMessage(error))}
  }
  function undo(redo=false){
    const from=redo?future:past,to=redo?past:future
    const rev=from.current.pop()
    if(!rev)return
    to.current.push({station:s,target:selected})
    cancel();choose(rev.target);setDraft({...draft,station:rev.station})
    setHistory([past.current.length,future.current.length])
  }
  function erase(){
    if(!selected)return
    const d=structuredClone(s),path=vertices(d,selected)
    try{
      if(path&&node!==undefined){
        const closed=selected.kind==='rooms'||selected.kind==='passages'&&d.passages[selected.index].outline
        if(path.length<=(closed?3:2))throw Error('This shape needs its remaining nodes.')
        path.splice(node,1)
        if(selected.kind==='rooms')fitRoom(d.rooms[selected.index])
        push(d);setNode(undefined)
      }else{
        remove(d,selected);push(d);choose()
      }
    }catch(error){notify(errorMessage(error))}
  }
  function arm(next:Tool){
    cancel();choose();setTool(next===tool?'select':next);setMobile(undefined)
  }
  function apply(mutator:(d:Station)=>Selection){
    try{
      const d=structuredClone(s),target=mutator(d)
      push(d,target);setLine([]);setNode(undefined)
      if(!keep)setTool('select')
    }catch(error){notify(errorMessage(error))}
  }
  function finishLine(points:Point[]){
    if(points.length<2)return
    apply(d=>addPath(d,tool as Kind,points))
  }
  function point(event:{clientX:number;clientY:number;altKey:boolean},raw=false){
    const box=surface.current!.getBoundingClientRect()
    const p=offset(camera.x+(event.clientX-box.left-box.width/2)/scale,camera.y+(event.clientY-box.top-box.height/2)/scale)
    return raw?p:gridPoint(p,snap&&!event.altKey?step:1)
  }
  function down(e:Pen<SVGSVGElement>){
    if(e.button===2){cancel();return}
    e.preventDefault()
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    setPopup(undefined);setMobile(undefined)
    const start=point(e),pixel=offset(e.clientX,e.clientY)
    const data={start,pixel,camera,original:s}
    surface.current?.setPointerCapture(e.pointerId)
    if(space.current||tool==='pan'||e.button===1){drag.current={...data,kind:'pan'};return}
    if(tool==='rooms'){drag.current={...data,kind:'room'};setCursor(start);return}
    if(tool!=='select'){
      if(!s.rooms.length){notify('Draw a room first.');return}
      if(lineTools.includes(tool)){
        if(line.length&&distance(start,line.at(-1)!)<1){if(tool==='departure')finishLine(line);return}
        const room=roomAt(s,start)
        if(tool==='passages'&&!line.length&&!room){notify('Start inside a room.');return}
        if(tool==='routes'&&s.berths.length<2){notify('Place a second berth first.');return}
        const points=[...line,start]
        if(line.length&&(tool==='passages'&&room&&room!==roomAt(s,line[0])||tool==='routes'&&s.berths.some(b=>distance(b.pos,start)<140)))finishLine(points)
        else setLine(points)
      }else apply(d=>place(d,tool,start))
      return
    }
    const hit=e.target as Element
    const handle=hit.closest<SVGElement>('[data-node],[data-insert]')?.dataset
    const object=hit.closest<SVGElement>('[data-object]')?.dataset.object?.split(' ')
    const target=handle?selected:object?ref(object[0] as Kind,Number(object[1])):undefined
    if(!target){choose();drag.current={...data,kind:'pan'};return}
    let original=s
    const n=handle?Number(handle.node??handle.insert):undefined
    if(handle?.insert&&n!==undefined){
      original=structuredClone(s)
      const path=vertices(original,target)!
      path.splice(n,0,midpoint(path[n-1],path[n%path.length]))
      setPreview(original)
    }
    choose(target,n)
    drag.current={...data,original,kind:'move',target,node:n,insert:!!handle?.insert}
  }
  function motion(e:Pen<SVGSVGElement>){
    const p=point(e),action=drag.current
    setCursor(p)
    if(!action)return
    const u=(e.clientX-action.pixel.x)/scale,v=(e.clientY-action.pixel.y)/scale
    if(action.kind==='pan'){
      setCamera({...camera,x:action.camera.x-u,y:action.camera.y-v})
    }else if(action.target){
      const d=structuredClone(action.original)
      const path=vertices(d,action.target)
      if(path&&action.node!==undefined){
        path[action.node]=p
        if(action.target.kind==='rooms')fitRoom(d.rooms[action.target.index])
      }else{
        const delta=gridPoint({x:u,y:v},snap&&!e.altKey?step:1)
        move(d,action.target,delta.x,delta.y,contents)
      }
      setPreview(d)
    }
  }
  function up(e:Pen<SVGSVGElement>){
    const action=drag.current
    if(action?.kind==='room')apply(d=>place(d,'rooms',action.start,point(e)))
    if(preview&&action?.kind==='move')push(preview)
    drag.current=undefined;setPreview(undefined)
  }
  function wheel(e:WheelEvent<SVGSVGElement>){
    if(!drag.current)zoom(Math.exp(-e.deltaY*.002),point(e,true))
  }
  function replace(next:Draft,source?:StationFile){
    if(writing)return
    try{saveDraft(draft)}catch{
      if(s!==exported.current&&s!==builtInStation&&history[0]){
        notify('Save your current draft to a file before switching.');return
      }
    }
    exported.current=source?next.station:undefined
    cancel();choose();setDraft(next);setFile(source)
    setCamera(initialCamera(next.station));setMode('arrival')
    past.current=[];future.current=[];setHistory([0,0])
    if(!next.station.rooms.length)setTool('rooms')
  }
  async function open(){
    if(!picker.showOpenFilePicker){input.current?.click();return}
    try{
      const [handle]=await picker.showOpenFilePicker()
      const {station,file}=await readStationFile(handle)
      replace({key:draftId(),station},file)
    }catch(error){if((error as Error).name!=='AbortError')notify(errorMessage(error))}
  }
  async function save(copy=false){
    if(writing)return
    setPopup(undefined);setWriting(true)
    try{
      const saved=await writeStationFile(s,copy?undefined:file)
      exported.current=s
      if(saved)setFile(saved)
      notify(saved?'Saved '+saved.handle.name:'Station downloaded')
    }catch(error){if((error as Error).name!=='AbortError')notify(errorMessage(error))}
    finally{setWriting(false)}
  }
  function test(here=false){
    if(issues.length){setPopup('checks');return}
    const snapshot=here&&selected ? {...s,spawn:anchor(s,selected)} : s
    if(snapshot!==s&&diagnose(snapshot).length){
      notify('Room center is obstructed. Move the spawn point and use Test flight.');return
    }
    try{saveDraft(draft)}catch{notify('Storage unavailable. Test uses the in-memory draft.')}
    cancel();setTesting(snapshot)
  }
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>setSize({w:entry.contentRect.width,h:entry.contentRect.height}))
    observer.observe(surface.current!)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    const persist=()=>{
      try{saveDraft(draft);setStorageError('')}
      catch{setStorageError('Draft storage unavailable. Save a file.')}
    }
    const timeout=setTimeout(persist,180)
    window.addEventListener('pagehide',persist)
    return ()=>{clearTimeout(timeout);window.removeEventListener('pagehide',persist)}
  },[draft])
  useEffect(()=>{
    if(!testing)return
    function receive(e:MessageEvent){
      if(e.origin===location.origin&&e.source===frame.current?.contentWindow&&e.data==='station-studio:return')setTesting(undefined)
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[testing])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(testing)return
      const meta=e.ctrlKey||e.metaKey
      const k=e.key.toLowerCase()
      if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement){
        if(meta&&k==='s'){
          // Commit a numeric inspector field before saving the next render.
          e.preventDefault();e.target.blur()
          requestAnimationFrame(()=>saveButton.current?.click())
        }
        return
      }
      if(meta&&k==='z')undo(e.shiftKey)
      else if(meta&&k==='y')undo(true)
      else if(meta&&k==='s')void save(e.shiftKey)
      else if(meta&&k==='f')setPopup('find')
      else if(k==='escape'){cancel();choose();setMobile(undefined)}
      else if(k===' '){space.current=true}
      else if(k==='delete'||k==='backspace'){if(line.length)setLine(line.slice(0,-1));else erase()}
      else if(k==='enter'&&line.length>1)finishLine(line)
      else if(k==='f')focus()
      else if(k==='v')arm('select')
      else if(k==='r')arm('rooms')
      else if(k==='t')arm('passages')
      else if(k==='+'||k==='=')zoom(1.3)
      else if(k==='-')zoom(1/1.3)
      else if(k==='0')setCamera(initialCamera(s))
      else if(k.startsWith('arrow')&&selected){
        const amount=e.shiftKey||!snap?1:step
        const dx=amount*((k==='arrowright'?1:0)-(k==='arrowleft'?1:0))
        const dy=amount*((k==='arrowdown'?1:0)-(k==='arrowup'?1:0))
        edit(d=>{
          const path=vertices(d,selected)
          if(node!==undefined&&path){
            path[node].x+=dx;path[node].y+=dy
            if(selected.kind==='rooms')fitRoom(d.rooms[selected.index])
          }else move(d,selected,dx,dy,contents)
        })
      }else return
      e.preventDefault()
    }
    function release(e:KeyboardEvent){if(e.key===' ')space.current=false}
    function blur(){space.current=false}
    window.addEventListener('keydown',key);window.addEventListener('keyup',release);window.addEventListener('blur',blur)
    return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('keyup',release);window.removeEventListener('blur',blur)}
  })
  const toggle=(key:typeof popup)=>setPopup(popup===key?undefined:key)
  const openDraftByKey=(key:string)=>{try{replace(openDraft(key))}catch(error){notify(errorMessage(error))}}
  const spacing=step*Math.max(1,Math.ceil(18/(scale*step)))
  const action=drag.current
  const Icon=tool==='select'||tool==='pan'?null:icons[tool]
  return <main className="ss" data-mobile={mobile}>
    <header>
      <button className="ss-icon" title="Back to Hard Vacuum" onClick={()=>{try{saveDraft(draft);location.search=''}catch{if(s===exported.current||s===builtInStation)location.search='';else notify('Save a file before leaving.')}}}><ArrowLeft/></button>
      <div className="ss-brand"><PanelsTopLeft/><div>Station Studio<small>Hard Vacuum</small></div></div>
      <button className="ss-project" aria-expanded={popup==='file'} onClick={()=>toggle('file')}>{s.name||'Untitled'}<ChevronDown/></button>
      <button className="ss-icon" title="Undo (⌘Z)" disabled={!history[0]} onClick={()=>undo()}><Undo2/></button>
      <button className="ss-icon" title="Redo (⇧⌘Z)" disabled={!history[1]} onClick={()=>undo(true)}><Redo2/></button>
      <div className="ss-flex"/>
      <button className="ss-icon" aria-label="Find object" title="Find object (⌘F)" onClick={()=>toggle('find')}><Search/></button>
      <button ref={saveButton} title="Save station file" disabled={writing} onClick={()=>save()}><Save/><span>Save file</span></button>
      <select aria-label="Test conditions" value={mode} onChange={e=>setMode(e.target.value)}>
        <option value="arrival">Fresh start</option><option value="equipped">All gear</option><option value="powered">Powered</option>
      </select>
      <button className="ss-test" onClick={()=>test()}><Play/>Test flight</button>
    </header>
    <aside className="ss-tools">
      <div className="ss-pair"><button aria-pressed={tool==='select'} onClick={()=>arm('select')}><MousePointer2/>Select</button><button aria-pressed={tool==='pan'} onClick={()=>arm('pan')}><Hand/>Pan</button></div>
      {palette.map(([label,group])=><div key={label}><h3>{label}</h3>{group.map(kind=>{
        const Icon=icons[kind]
        return <button key={kind} className="ss-row" aria-pressed={tool===kind} onClick={()=>arm(kind)}><Icon color={tones[kind]}/>{tools[kind]}<small aria-hidden="true">{index.filter(o=>o.kind===kind).length||''}</small></button>
      })}</div>)}
      <label className="ss-check"><input type="checkbox" checked={keep} onChange={()=>setKeep(!keep)}/>Keep placing</label>
    </aside>
    <div className="ss-stage">
      <div className="ss-bar">
        <button className="ss-mobile" onClick={()=>setMobile(mobile==='tools'?undefined:'tools')}>Tools</button>
        <button aria-pressed={snap} onClick={()=>setSnap(!snap)}><Grid3X3/>Snap</button>
        <select aria-label="Grid spacing" value={step} onChange={e=>setStep(Number(e.target.value))}>{[1,5,10,20,50,100].map(n=><option value={n} key={n}>{n} units</option>)}</select>
        <button onClick={()=>toggle('layers')}><Layers/>Layers</button>
        <div className="ss-flex"/>
        <button className="ss-icon" title="Zoom out" onClick={()=>zoom(.8)}><Minus/></button>
        <button title="Reset zoom" onClick={()=>setCamera(initialCamera(s))}>{Math.round(camera.zoom*100)}%</button>
        <button className="ss-icon" title="Zoom in" onClick={()=>zoom(1.25)}><Plus/></button>
        <button className="ss-icon" title="Fit station (0)" onClick={()=>setCamera(initialCamera(s))}><Maximize/></button>
        <button className="ss-mobile" onClick={()=>setMobile(mobile==='inspector'?undefined:'inspector')}>Inspect</button>
      </div>
      <svg ref={surface} className="ss-map" aria-label="Station map" data-tool={tool} viewBox={[camera.x-w/2,camera.y-h/2,w,h].join(' ')}
        onPointerDown={down} onPointerMove={motion} onPointerUp={up} onPointerCancel={cancel} onWheel={wheel} onPointerLeave={()=>setCursor(undefined)} onContextMenu={e=>e.preventDefault()}>
        <defs><pattern id="ss-grid" patternUnits="userSpaceOnUse" width={spacing} height={spacing}>
          <path d={'M0 '+spacing+' V0 H'+spacing} fill="none" stroke="#15312c" strokeWidth=".8"/>
        </pattern></defs>
        <StationMap s={world} selected={selected} scale={scale} node={node} showPower={layers.Power} showDetails={layers.Equipment} showNames={layers.Names} showRoutes={layers.Routes}/>
        {cursor&&Icon&&<g pointerEvents="none" stroke="#7efbb4" fill="#7efbb418">
          {tool==='rooms'?<polygon points={pathText(bevel(roomRect(action?.start??cursor,cursor)))} strokeDasharray="5 4"/>:
          <Icon x={cursor.x-10/scale} y={cursor.y-10/scale} width={20/scale} height={20/scale} color="#96febe"/>}
          {!!line.length&&<polyline points={pathText([...line,cursor])} fill="none" strokeWidth={2} strokeDasharray="6 4"/>}
        </g>}
      </svg>
      {!s.rooms.length&&<div className="ss-empty"><strong>Draw your first room</strong>Drag to set its size. Haven and your spawn start here.</div>}
      <div className="ss-hint" role="status">{notice||storageError||hints[tool]||'Click to place '+tools[tool as Kind]}</div>
    </div>
    <aside className="ss-inspector">
      {selected?.kind==='rooms'&&<button className="ss-here" onClick={()=>test(true)}><Play/>Test from this room</button>}
      <Inspector key={selected?selected.kind+selected.index:'station'} s={world} item={selected} edit={edit} select={locate} focus={()=>focus()} remove={erase} node={node} step={step} contents={contents} toggleContents={()=>setContents(!contents)}/>
    </aside>
    <footer>
      <button className={issues.length?'ss-issues':''} onClick={()=>toggle('checks')}>{issues.length?<><CircleAlert/>{issues.length} to fix</>:<><Check/>Checks passed</>}</button>
      <small>{cursor?'X '+cursor.x+'   Y '+cursor.y:s.width+' × '+s.height}</small>
      <div className="ss-flex"/><small>{file?.handle.name??'Local draft'} · {storageError?'Not saved':'Autosave on'}</small>
    </footer>
    <input hidden ref={input} type="file" accept=".json" onChange={async e=>{
      const f=e.target.files?.[0];e.target.value=''
      if(f)try{replace({key:draftId(),station:decode(await f.text())})}catch(error){notify(errorMessage(error))}
    }}/>
    {popup&&<div className="ss-pop" data-popup={popup}>
      <button className="ss-close ss-icon" aria-label="Close panel" onClick={()=>setPopup(undefined)}><X/></button>
      {popup==='file'&&<>
        <h3>Station files</h3>
        <button onClick={()=>replace({key:draftId(),station:blankStation()})}><Plus/>New station</button>
        <button onClick={open}><FolderOpen/>Open file…</button>
        <button onClick={()=>save(true)}><FileDown/>Save as…</button>
        <button onClick={()=>replace({key:draftId(),station:{...s,name:s.name+' copy'}})}>Duplicate draft</button>
        <h3>Built-in</h3><button onClick={()=>replace({key:draftId(),station:builtInStation})}>Orison · Original campaign</button>
        <button onClick={()=>replace({key:draftId(),station:relay as Station})}>Relay · Two-room example</button>
        <h3>Local drafts</h3>{draftList.map(d=><button key={d.key} onClick={()=>openDraftByKey(d.key)}>{d.name}{draft.key===d.key&&<Check/>}</button>)}
      </>}
      {popup==='layers'&&<><h3>Map layers</h3>{(Object.keys(layers) as (keyof typeof layers)[]).map(k=><label key={k} className="ss-check"><input type="checkbox" checked={layers[k]} onChange={()=>setLayers({...layers,[k]:!layers[k]})}/>{k}</label>)}</>}
      {popup==='checks'&&<><h3>Preflight</h3>{!issues.length&&<p>Geometry and references passed. Fly the route to check clearances and progression.</p>}
        {issues.map((issue,i)=><button key={i} onClick={()=>locate(issue.item)}>{issue.text}</button>)}</>}
      {popup==='find'&&<><h3>Find an object</h3><input autoFocus aria-label="Search objects" placeholder="Name, type or ID" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setPopup(undefined)}}/>
        {index.filter(target=>(tools[target.kind]+' '+describe(s,target)).toLowerCase().includes(query.toLowerCase())).map(target=>
          <button key={target.kind+target.index} onClick={()=>locate(target)}><small>{tools[target.kind]}</small>{describe(s,target)}</button>)}</>}
    </div>}
    {testing&&<div className="ss-testing"><header><button onClick={()=>setTesting(undefined)}><ArrowLeft/>Return to Studio</button>
      <strong>{s.name} · Test flight</strong><div className="ss-flex"/><small>Campaign saves disabled</small></header>
      <iframe title="Station flight test" ref={frame} data-station-test={JSON.stringify(testing)} data-power={mode} src={testURL} onLoad={()=>frame.current?.contentWindow?.focus()}/>
    </div>}
  </main>
}
