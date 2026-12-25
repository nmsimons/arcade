import assert from 'node:assert/strict'
import test from 'node:test'
import { dock, dockRamps, freightPad, loadingDecks, onFreightPaving, receiving, signalBox, tunnel } from '../src/games/chopperValley/blackwood.ts'
import { worldPoint,worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { tents, picnicSites } from '../src/games/chopperValley/camp.ts'
import { initialFlight, neutral, rotorRadius, step } from '../src/games/chopperValley/flight.ts'
import { footbridge } from '../src/games/chopperValley/footbridge.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { dam, lakeDocks } from '../src/games/chopperValley/lake.ts'
import { cottageRooms, lots } from '../src/games/chopperValley/lakeBuildings.ts'
import { timberLots } from '../src/games/chopperValley/lostTimber.ts'
import { lookoutTrail, towerLadder, watchHouse, washPaths, washHouse } from '../src/games/chopperValley/lookout.ts'
import { foxTrail, northWoods, trailhead, woodPaths } from '../src/games/chopperValley/northWoods.ts'
import { gallery, northShore, southShore, valveTrail } from '../src/games/chopperValley/reservoir.ts'
import { bakeSurface, surfaceIndex, surfaceWidth } from '../src/games/chopperValley/surface.ts'
import { bays, bridge, creekDepth,deckHeight,fishingPier,fixtures,ground,jettyDeck,nearbyTrees, pads,terrainHeight,walkingHeight } from '../src/games/chopperValley/valley.ts'

// Sample the same linearly filtered wear as the ground shader, including
// half-texel offsets. Only a physical crossing may take us across water.
function network(){
 const data=bakeSurface()
 function wear(x,y){
   x-=.5
   y-=.5
   const i=surfaceIndex(x,y)+1,j=i+2*surfaceWidth
   const u=x-Math.floor(x),v=y-Math.floor(y)
   return (data[i]*(1-u)+data[i+2]*u)*(1-v)+(data[j]*(1-u)+data[j+2]*u)*v
 }
 function open(x,y){
  if(Math.abs(x-dam.x)<=.6&&Math.abs(y-dam.y)<=33.6)return true
  if(Math.abs(x-bridge.x)<=2.54&&Math.abs(y-bridge.y)<=bridge.length/2+2.18)return true
  if(Math.abs(x-footbridge.x)<=.8&&Math.abs(y-footbridge.y)<=footbridge.half+.21)return true
  const platform=loadingDecks.some(d=>Math.abs(x-d.x)<=d.w&&Math.abs(y-d.y)<=d.d)||
    dockRamps.some(r=>Math.abs(x-r.x)<=r.w&&(y-r.start)*(y-r.end)<=0)
  if(!platform&&!onFreightPaving(x,y)&&wear(x,y)<126)return false
  if(nearbyTrees(x,y).some(t=>(x-t.x)**2+(y-t.y)**2<.72**2))return false
  const base=terrainHeight(x,y)
  const z=ground(x,y,base)
  if(deckHeight(x,y,.235,true)>Math.max(z,base)+.31)return false
  return (platform||z-base<.55)&&creekDepth(x,y)<.14
 }
 // Walk the connected component from a single point on the tunnel road.
 // Four neighbours rule out a diagonal squeeze between adjacent obstacles.
 const row=16384
 const key=(x,y)=>Math.round(x*2)+row*Math.round(y*2)+row/2
 const reached=new Set([key(tunnel.x,dock.y)]),seen=new Set(reached)
 for(const k of reached)for(const step of [-row,row,1,-1]){
   const next=k+step
   if(seen.has(next))continue
   seen.add(next)
   const j=Math.floor(next/row)
   if(open((next-j*row-row/2)/2,j/2))reached.add(next)
 }
 return (name,x,y,margin=0)=>{
   for(let i=-margin;i<=margin;i+=.5)for(let j=-margin;j<=margin;j+=.5)
      if(reached.has(key(x+i,y+j)))return
   assert.fail(`No worn approach to ${name} at ${x},${y}`)
 }
}

test('road-served entrances, vehicles, workplaces and jetties have a route to the tunnel road',()=>{
 const check=network()
 for(const lot of lots){
   // The fire tower and Lost Timber have separate approaches on foot.
   if(lot===watchHouse.lot || timberLots.includes(lot))continue
   const {entry,rear}=walkAt(lot)(0).floor
   for(const door of [entry,rear]){
     const p=worldPoint(lot,door.x,door.y)
     check(lot.id,p.x,p.y)
   }
 }
 check('ladder',towerLadder.x,towerLadder.y+.53)
 for(const b of bays)if(!b.training)
   for(const s of [-1,1])check(b.id,b.x-.57*b.c,b.y+s*(b.width+.55))
 for(const {use,x,y,d} of fixtures)if(use!=='lookout')check(use,x,y+d+.85,.5)
 for(const t of tents)check(t.name,t.x+(t.turn?-2:0),t.y+(t.turn?0:2),.5)
 check('Fox ridge trailhead',trailhead.x,trailhead.y+1.5,.5)
 check('Fox ridge viewpoint',...foxTrail.at(-1),.5)
 for(const p of picnicSites.filter(p=>p.h>.6))check('table',p.x+1.67,p.y,.5)
 for(const {left,right,shore,end} of [jettyDeck,fishingPier,...lakeDocks])
   check('pier',(left+right)/2,shore+Math.sign(shore-end)*.75,.5)
 for(const p of pads)if(p.surface!=='grass')check(p.name,p.x,p.y)
 for(const s of [-1,1])check('canyon crossing',footbridge.x,footbridge.y+s*(footbridge.half+1))
})

function outside(x,y,z=0,yaw=0){
 const f=initialFlight()
 f.staff=[]
 f.rooms=cottageRooms()
 const p=f.pilot
 Object.assign(p,{x,y,z:walkingHeight(x,y,z,f.parking),mode:'walking',yaw,focus:1})
 stand(p)
 return f
}
function tick(f,walk={},interact=false){
 step(f,{...neutral(),walk:{x:0,y:0,...walk},interact})
}

test('both doors of every occupied building can be used from the actual exterior surface',()=>{
 for(const lot of lots)for(const side of [1,-1]){
   const floor=walkAt(lot)(0).floor
   const d=side>0?floor.entry:floor.rear
   const {x,y}=worldPoint(lot,d.x,d.y+side*.52)
   const f=outside(x,y,lot.z,lot.turn-side*Math.PI/2)
   const p=f.pilot
   const walk=t=>tick(f,worldVector(lot,0,t*side))
   walk(0)
   for(let i=0;i<105&&!f.rooms.name;i++)walk(-.72)
   const label=`${lot.id} at ${x},${y}`
   assert.ok(f.rooms.open&&f.rooms.name,label)
   assert.equal(f.rooms.cut?.lot,lot,label)
   assert.equal(p.z,lot.z+.075,label)
   for(let i=0;i<110&&f.rooms.cut;i++)walk(.72)
   assert.equal(f.rooms.cut,undefined,label)
   // The lookout's front door points straight at the ladder. Walking
   // beyond the landing now starts the descent as the cutaway closes.
   if(lot===watchHouse.lot&&side>0){
     assert.equal(p.travel.mode,'ladder',label)
     assert.equal(p.travel.line,towerLadder)
     assert.ok(p.travel.start.y>y-.15)
   }else assert.equal(p.travel.mode,'ground',label)
   assert.ok(Math.abs(p.z-lot.z)<.27,label)
 }
})

function hike(f,route){
 const p=f.pilot,visited=new Set()
 for(const [x,y]of route)for(let i=0;;i++){
    const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy)
    if(d<.32)break
    if(i>1000)assert.fail(`Stuck at ${p.x},${p.y} going to ${x},${y}`)
    const pace=Math.min(.78,d*1.1)/d
    tick(f,{x:dx*pace,y:dy*pace})
    assert.equal(p.travel.mode,'ground')
    if(f.rooms.name)visited.add(f.rooms.cut.lot)
 }
 return visited
}

test('a walker can climb from the tractor shed to the lookout and get in and out via the ladder',()=>{
 const f=outside(...lookoutTrail[0]), p=f.pilot
 hike(f,lookoutTrail)
 const climb=sign=>{
   tick(f,{},true)
   assert.equal(p.travel.mode,'ladder')
   for(let i=0;i<450&&p.travel.mode!=='ground';i++)tick(f,{climb:sign})
   assert.equal(p.travel.mode,'ground')
 }
 climb(1)
 assert.equal(p.z,towerLadder.top)
 hike(f,[[watchHouse.lot.x,watchHouse.lot.y]])
 assert.equal(f.rooms.name,'Fire lookout')
 hike(f,[[towerLadder.x,towerLadder.y-.91]])
 climb(-1)
 assert.equal(p.z,towerLadder.base)
 hike(f,lookoutTrail.slice().reverse())
})

test('the watch room has sleeping space and supplies, and the privy is reachable from the ladder',()=>{
 const furniture=walkAt(watchHouse.lot)(0).floor.props
 for(const item of ['campBed','radio','fireMap','provisions','chair','kettle'])
   assert.ok(furniture.some(p=>p.item===item))
 const f=outside(towerLadder.x,towerLadder.y+.42,towerLadder.base)
 const {x,y}=washHouse
 hike(f,[...washPaths[0],[x,y+.61],[x-1.21,y+.61]])
 assert.equal(f.rooms.name,'Lookout privy')
 assert.equal(f.rooms.cut.lot,washHouse)
 hike(f,[[x,y+.61],[x,y-1],...washPaths[1].slice().reverse(),...washPaths[0].slice(0,-1).reverse()])
 assert.equal(f.pilot.z,towerLadder.base)
 assert.equal(f.rooms.cut,undefined)
})

test('both reservoir walks lead from the works to the cottages across dry ground or the hoist gallery',()=>{
 for(const shore of [northShore,southShore]){
   const f=outside(...valveTrail[0]), path=[...valveTrail,...shore]
   const expected=new Set(shore===northShore?gallery:[])
   assert.deepEqual(hike(f,path),expected)
   assert.deepEqual(hike(f,path.reverse()),expected)
 }
})

test('the north woods paths connect the logging camp, campsite, landing clearings and overlook on foot',()=>{
 for(const route of woodPaths){
   const start=outside(...route[0])
   assert.deepEqual(hike(start,route),new Set())
   if(route===foxTrail)assert.ok(start.pilot.z>18)
   assert.deepEqual(hike(start,route.toReversed()),new Set())
 }
})

test('the two forest landings allow a soft touchdown from any heading clear of the trails',()=>{
 for(const pad of northWoods){
   assert.ok(pads.includes(pad))
   assert.equal(pad.surface,'grass')
   // A hiker sticking to the path must stay clear of the whole rotor disc.
   for(const path of woodPaths)for(let j=1;j<path.length;j++){
     const [x,y]=path[j-1],dx=path[j][0]-x,dy=path[j][1]-y
     const t=Math.max(0,Math.min(1,((pad.x-x)*dx+(pad.y-y)*dy)/(dx*dx+dy*dy)))
     assert.ok(Math.hypot(pad.x-x-t*dx,pad.y-y-t*dy)>rotorRadius+1.5,pad.name)
   }
   for(let i=0;i<16;i++){
     const f=initialFlight(undefined,pads.indexOf(pad))
     Object.assign(f,{yaw:i*Math.PI/8,z:pad.z+.005,vz:-.5,rpm:1,lever:.5,grounded:false,time:3})
     f.engine.stage='running'
     step(f,neutral())
     assert.ok(!f.crash&&f.grounded&&f.softLanding,pad.name+' at '+f.yaw)
   }
 }
})

test('the raised freight dock connects the clearing, the roller door and the service path without a jump',()=>{
 const f=outside(freightPad.x,freightPad.y)
 const visited=hike(f,[[25,590],[34,590],[37.5,589],[42,586],[49,582],[51,580],[51.93,574],[51.93,566],
 [56,566],[66.26,566],[66.26,575],[66.1,576.5],[62,579],[57,580.3],[51,580.3],[51.68,574],[51.68,558],[51,550],[46,548],[32,541]])
 assert.deepEqual([...visited],[receiving.lot])
 const operator=outside(37,620)
 assert.deepEqual([...hike(operator,[[43,620],[48,620],[48.8,616.8],[47,614.2],[42,614.2],[37.8,620],[31,620]])],[signalBox.lot])
})
