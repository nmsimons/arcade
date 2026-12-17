import type { Part } from '../../model3d.ts'
import { decals } from './armor.ts'
import { bakeMesh, rotation } from './geometry.ts'
import { rgba } from './paths.ts'

/** Bake rigid parts in model space, preserving the order of the original
 * triangles and coplanar decals. Only the whole model's pose changes in flight.
 * Spin, articulated tools and changing materials use the individual part path. */
export function bakeAssembly(parts:readonly Part[]) {
  const output:number[]=[]
  function append(part:Part) {
    const data=bakeMesh(part)
    const [r,g,b]=rgba(part.color),glow=Number(!!part.glow)
    const [x,y,z]=part.at,m=rotation(part.rotation ?? [0,0,0])
    for(let i=0;i<data.length;i+=13){
      const px=data[i],py=data[i+1],pz=data[i+2],nx=data[i+3],ny=data[i+4],nz=data[i+5]
      output.push(
        m[0]*px+m[3]*py+m[6]*pz+x,m[1]*px+m[4]*py+m[7]*pz+y,m[2]*px+m[5]*py+m[8]*pz+z,
        m[0]*nx+m[3]*ny+m[6]*nz,m[1]*nx+m[4]*ny+m[7]*nz,m[2]*nx+m[5]*ny+m[8]*nz,
        data[i+6],data[i+7],data[i+8],data[i+9],data[i+10],data[i+11],data[i+12],r,g,b,glow)
    }
    if(part.markings)for(const decal of decals(part))append(decal)
  }
  for(const part of parts)append(part)
  return new Float32Array(output)
}
