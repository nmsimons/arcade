import type { Part, V3, Vector2 } from '../../model3d.ts'
import { normalize3 } from '../math.ts'
import { triangulate } from './paths.ts'

type Shape = Pick<Part,'verts'|'faces'|'edges'>
const key = (a:number,b:number) => Math.min(a,b)*65536 + Math.max(a,b)

// One attribute per triangle edge opposite a barycentric coordinate. Never
// expose the fan diagonals as wires. Keep authored bevels and hull seams.
export function bakeMesh(shape: Shape, mineral = false) {
  const { verts, faces } = shape
  const edges = shape.edges && new Map(shape.edges.map(([a,b,weight])=>[key(a,b),weight]))
  const data:number[] = []
  for (const [index,face] of faces.entries()) {
    if (face.length < 3) continue
    let x=0, y=0, z=0
    for (let i=0;i<face.length;i++) {
      const a=verts[face[i]], b=verts[face[(i+1)%face.length]]
      x+=(a[1]-b[1])*(a[2]+b[2])
      y+=(a[2]-b[2])*(a[0]+b[0])
      z+=(a[0]-b[0])*(a[1]+b[1])
    }
    const p=verts[face[0]]
    const flip=mineral && x*p[0]+y*p[1]+z*p[2]<0
    const n=normalize3(flip ? [-x,-y,-z] : [x,y,z])
    const weight=(a:number,b:number)=>edges ? edges.get(key(a,b)) ?? 0 : 1
    for (let i=1;i<face.length-1;i++) {
      const a=face[0], b=face[i], c=face[i+1]
      const wires=[weight(b,c),i===face.length-2 ? weight(c,a) : 0,i===1 ? weight(a,b) : 0]
      const fissure = mineral && index%3===0 ? 1 : 0
      data.push(...verts[a],...n,1,0,0,...wires,fissure,
        ...verts[b],...n,0,1,0,...wires,fissure,
        ...verts[c],...n,0,0,1,...wires,fissure)
    }
  }
  return new Float32Array(data)
}

// Avoid drawing overlapping, station-sized triangles into a multisampled
// stencil every frame. Only the static terrain needs concave triangulation.
// Small convex door leaves can stream straight through a fan.
export function stencilTriangles(contours: readonly (readonly Vector2[])[]) {
  const data:number[]=[]
  for (const points of contours) {
    if(points.length>=12){
      const p=points.flatMap(({x,y})=>[x,y])
      triangulate(p,(a,b,c)=>data.push(p[a],p[a+1],p[b],p[b+1],p[c],p[c+1]))
      continue
    }
    for(let i=1;i<points.length-1;i++) {
      const a=points[0], b=points[i], c=points[i+1]
      data.push(a.x,a.y,b.x,b.y,c.x,c.y)
    }
  }
  return new Float32Array(data)
}

/** Column-major rotation with the same X, Y, Z order as the Canvas ship. */
export function rotation([x,y,z]:V3, spin = 0) {
  const a=Math.cos(x), b=Math.sin(x), c=Math.cos(y), d=Math.sin(y), e=Math.cos(z+spin), f=Math.sin(z+spin)
  return new Float32Array([c*e,c*f,-d,b*d*e-a*f,b*d*f+a*e,b*c,a*d*e+b*f,a*d*f-b*e,a*c])
}
