import type { Part, V3 } from '../model3d'

// Actual flight dimensions. The raised button fits the 20-unit tow radius.
// Reuse these meshes after seating so the cell keeps its copper jacket.
export const CELL_RADIUS = 7.6
const SIDES = 8
const STEP = Math.PI * 2 / SIDES
const NICKEL = '#d7e5e4'

function cylinder(radius:number, top:number, bottom:number, color:string, glow=false): Part {
  const rim = Array.from({length:SIDES}, (_,i) => {
    const angle=(i-.5)*STEP
    return [radius*Math.sin(angle),-radius*Math.cos(angle)] as const
  })
  const verts = [top,bottom].flatMap(y=>rim.map(([x,z]):V3=>[x,y,z]))
  const indices = rim.map((_,i)=>i)
  const faces = [indices,indices.map(i=>i+SIDES).reverse()]
  const edges:[number,number,number][]=[]
  for(const i of indices){
    const j=(i+1)%SIDES
    faces.push([i,i+SIDES,j+SIDES,j])
    edges.push([i,j,1],[i+SIDES,j+SIDES,1],[i,i+SIDES,glow ? 0 : .28])
  }
  return {verts,faces,edges,color,glow,at:[0,0,0]}
}

// A raised print layer on the front flat. The sleeve rolls freely in the
// flight plane and rocks in depth, keeping both terminals in view.
function polarity(): Part {
  const verts:V3[]=[],faces:number[][]=[]
  const z=-CELL_RADIUS*Math.cos(STEP/2)-.09
  const stripe=(y:number,w:number,h:number)=>{
    const i=verts.length
    verts.push([-w,y-h,z],[-w,y+h,z],[w,y+h,z],[w,y-h,z])
    faces.push([i,i+1,i+2,i+3])
  }
  stripe(.4,2.65,.34)
  stripe(.4,.34,2.65)
  stripe(9.5,2.5,.34)
  return {verts,faces,color:'#e5f7ff',at:[0,0,0]}
}

export function cellPose([pitch,yaw,roll]:V3):V3 {
  return [.2+.36*Math.sin(pitch),-.16+.32*Math.sin(yaw),roll]
}

const jacket = [
  cylinder(CELL_RADIUS,-4.6,13,'#89bad0'),
  cylinder(CELL_RADIUS,-13,-4.6,'#ff994b',true),
  cylinder(3.1,-16.3,-13,NICKEL,true),
  polarity(),
]
export const LOOSE_CELL = [...jacket,cylinder(7.3,13,15,'#6bcaff',true)]
export const SEATED_CELL = [...jacket,cylinder(7.3,13,15,'#65efb2',true)]
