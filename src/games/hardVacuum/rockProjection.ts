import { cross3, normalize3 } from './math.ts'
import type { Rock, V3 } from './types'

type Mesh = Rock['mesh']
type Face = { idxs: number[]; normal: V3; z: number; shade: number; isFront: boolean; isBack: boolean }
type Edge = { a: number; b: number; faces: Face[] }
const light = normalize3([.25, -.35, -1])
const projections = new WeakMap<Mesh, ReturnType<typeof prepare>>()

// Mesh topology is immutable. Keep edge adjacency and outward normals in
// object space, plus scratch storage for this mesh's next projection.
function prepare({ verts, polys }: Mesh) {
  const faces: Face[] = []
  const edges = new Map<number, Edge>()
  for (const idxs of polys) {
    if (idxs.length < 3) continue
    const [a,b,c] = idxs
    const offset = (i: number): V3 => [verts[i][0]-verts[a][0], verts[i][1]-verts[a][1], verts[i][2]-verts[a][2]]
    const normal = normalize3(cross3(offset(b),offset(c)))
    const outward = idxs.reduce((sum,i) => sum + normal[0]*verts[i][0] + normal[1]*verts[i][1] + normal[2]*verts[i][2], 0)
    if (outward < 0) { normal[0] *= -1; normal[1] *= -1; normal[2] *= -1 }
    const face = { idxs, normal, z: 0, shade: 0, isFront: false, isBack: false }
    faces.push(face)
    for (let i = 0; i < idxs.length; i++) {
      const u = idxs[i], v = idxs[(i+1)%idxs.length]
      const a = Math.min(u,v), b = Math.max(u,v), key = a * verts.length + b
      const edge = edges.get(key)
      if (edge) edge.faces.push(face)
      else edges.set(key, { a, b, faces: [face] })
    }
  }
  return { faces, edges: [...edges.values()], points: verts.map(() => ({ x: 0, y: 0, z: 0 })) }
}

/** Borrowed until the next draw of this mesh. No simulation values are written. */
export function projectRock(mesh: Mesh, [rx, ry, rz]: V3) {
  let projection = projections.get(mesh)
  if (!projection) { projection = prepare(mesh); projections.set(mesh,projection) }
  const { points, faces } = projection
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz)
  // Rz * Ry * Rx, shared by vertices and normals.
  const xx = cy*cz, xy = sx*sy*cz - cx*sz, xz = cx*sy*cz + sx*sz
  const yx = cy*sz, yy = sx*sy*sz + cx*cz, yz = cx*sy*sz - sx*cz
  const zx = -sy, zy = sx*cy, zz = cx*cy
  for (let i = 0; i < points.length; i++) {
    const [x,y,z] = mesh.verts[i], p = points[i]
    p.z = x*zx + y*zy + z*zz
    const scale = 260 / Math.max(60, 260 + p.z)
    p.x = (x*xx + y*xy + z*xz) * scale
    p.y = (x*yx + y*yy + z*yz) * scale
  }
  for (const face of faces) {
    const [x,y,z] = face.normal
    const nx = x*xx + y*xy + z*xz, ny = x*yx + y*yy + z*yz, nz = x*zx + y*zy + z*zz
    face.isFront = nz < -1e-4
    face.isBack = nz > 1e-4
    face.shade = .18 + .82 * Math.max(0, nx*light[0] + ny*light[1] + nz*light[2])
    let depth = 0
    for (const index of face.idxs) depth += points[index].z
    face.z = depth / face.idxs.length
  }
  faces.sort((a,b) => b.z-a.z)
  return projection
}
