import { channel, crags, east, landing, mouth, riverLevel, tracks, width } from './canyon.ts'
import { footbridge } from './footbridge.ts'
import { boundary, forestHeight, terrainHeight, treeLine } from './relief.ts'

type Tree = { x: number; y: number; h: number; z: number; kind: number }
const edges = tracks.flatMap(path=>path.slice(1).map(([u,v],i)=>{
  const [a,b] = path[i], dx = u-a, dy = v-b
  return {a,b,dx,dy,k:1/(dx*dx+dy*dy),x:(a+u)/2,y:(b+v)/2,w:Math.abs(dx)/2,d:Math.abs(dy)/2}
}))
export function besideTrack(x: number,y: number,r: number) {
  if(y < -184 || y > 108 || x > 1340) return false
  for(const e of edges) {
    if(Math.abs(e.x-x)>e.w+r || Math.abs(e.y-y)>e.d+r)continue
    const t = Math.max(0,Math.min(1,((x-e.a)*e.dx + (y-e.b)*e.dy)*e.k))
    if ((x-e.a-t*e.dx)**2 + (y-e.b-t*e.dy)**2 < r*r) return true
  }
  return false
}
export function nearClearing(x: number,y: number){
  if((x-landing.x)**2+(y-landing.y)**2 < 19**2) return true
  if(Math.abs(x-footbridge.x)<7 && Math.abs(y-footbridge.y)<footbridge.half+9)return true
  return crags.some(c=>Math.abs(x-c.x)<8 && Math.abs(y-c.y)<13)
}

// Keep the throat largely bare. On the inside of the bends the taller
// pines give way to pockets of golden lowland trees and open gravel.
export function canyonForest(trees: Tree[], occupied: Set<number>, rand:()=>number,
  rock:(x:number,y:number,z:number)=>number) {
  for(let i=0;i<4600;i++) {
    const inside = i<1350
    const u = mouth + rand()*(inside ? 665 : 932)
    const v = inside ? channel(u)+(rand()-.5)*225 : (rand()-.5)*1570
    const spread = inside ? 13 : 22
    for(let j=0;j<7;j++){
      const x = u + (rand()-.5)*spread*2, y = v + (rand()-.5)*spread*2
      if(x<mouth || x>east+54 || Math.abs(y)>boundary+54 || (x>1299 && Math.abs(y+22)<43))continue
      const key = Math.floor(x/3)*1024+Math.floor(y/3)
      if(occupied.has(key))continue
      const z = forestHeight(x,y)
      if(z>treeLine || z<riverLevel(x)+1.35 || nearClearing(x,y))continue
      if(x < 1320 && Math.abs(y-channel(x)) < width(x)+2)continue
      const glade = Math.sin(.106*x+.037*y)+.59*Math.cos(y*.16-x*.047)+.63*Math.sin(.23*(x-y))
      if(z<25 && glade<-.18)continue
      const dx = forestHeight(x+2,y)-forestHeight(x-2,y)
      const dy = forestHeight(x,y+2)-forestHeight(x,y-2)
      if(dx*dx+dy*dy>6 || rock(x,y,z)>z || besideTrack(x,y,3.85))continue
      const h = (5.4+8.6*rand())*(1-.0058*Math.max(0,z))
      const kind = z < 5 && h<8.6 && x>810 ? 2 : h>8 ? 1 : 0
      occupied.add(key)
      const ground = terrainHeight(x,y)
      if (ground > treeLine || Math.hypot(terrainHeight(x+2,y)-terrainHeight(x-2,y),
        terrainHeight(x,y+2)-terrainHeight(x,y-2)) > 2.45) continue
      trees.push({x,y,z:ground,h,kind})
    }
  }
}
