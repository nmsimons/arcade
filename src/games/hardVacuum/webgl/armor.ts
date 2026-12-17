import { bevel, type Part, type V3 } from '../../model3d.ts'
import { havenPanels, type HavenPanel } from '../havenGeometry.ts'
import { box } from '../objectModels.ts'
import { triangulate } from './paths.ts'

// The pivots are exactly the physical outer edges. Each panel retains its
// handedness when the transport folds into two banks of three nested leaves.
export function hingeAngle(panel:HavenPanel){
  const [a,b]=panel.vertices
  return Math.atan2(b.y-a.y,b.x-a.x)
}

export const leaves=havenPanels({pos:{x:0,y:0},angle:0,deployment:1}).map(panel=>{
  const angle=hingeAngle(panel),x=Math.cos(angle),y=Math.sin(angle)
  const [origin]=panel.vertices
  const rim=panel.vertices.map(p=>{
    const dx=p.x-origin.x,dy=p.y-origin.y
    return [dx*x+dy*y,dy*x-dx*y] as const
  })
  const cx=rim.reduce((s,p)=>s+p[0]*.25,0),cy=rim[2][1]*.5
  const inset=(k:number)=>rim.map(([u,v])=>[cx+(u-cx)*k,cy+(v-cy)*k] as const)
  const plate=bevel(rim,inset(.86),'#c9e5d9',0,-6)
  const bus=bevel(inset(.81),inset(.72),'#759e97',-6,-8)
  const hinge=box(14,4,5,[(rim[2][0]+rim[3][0])/2,cy*2-3,-7],'#a8c5b9')
  const vents=[-2,-1,0,1,2].map(i=>box(1.2,8,1,[cx+i*3,cy,-8.5],'#5a8276'))
  return [plate,bus,hinge,...vents]
})

// A decal is drawn at the same pose as its carrier. Bake only the perimeter
// seams. The pod cross is concave, so a fan would fill its corners.
const markings=new WeakMap<Part,Part[]>()
export function decals(part:Part){
  const cached=markings.get(part)
  if(cached)return cached
  const value=(part.markings??[]).map(({verts,color,glow},index)=>{
    const faces:number[][]=[]
    triangulate(verts.flatMap(([x,y])=>[x,y]),(a,b,c)=>{
      const ids=[a/2,b/2,c/2]
      const [u,v,w]=ids.map(i=>verts[i])
      if((v[0]-u[0])*(w[1]-u[1])>(w[0]-u[0])*(v[1]-u[1]))ids.reverse()
      faces.push(ids)
    })
    return {
      verts,faces,color,glow,at:[0,0,-.08*(index+1)] as V3,
      edges:verts.map((_,i):[number,number,number]=>[i,(i+1)%verts.length,.85]),
    }
  })
  markings.set(part,value)
  return value
}
