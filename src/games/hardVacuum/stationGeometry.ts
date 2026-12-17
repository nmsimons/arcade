import type { Vector2 } from './types'
import type { GateId, RoomId } from './stationIds'
import type { Passage } from './stationData'
import { pointInPolygon } from './worldGeometry.ts'

// A small longitudinal overlap seals bent passages without square props.
export function corridor(passage:Passage) {
  const {points=[],width=200}=passage
  const rooms=passage.rooms as RoomId[], gate=passage.gate as GateId|undefined
  return points.slice(1).map((end,i)=>{
    const start=points[i], dx=end.x-start.x, dy=end.y-start.y, len=Math.hypot(dx,dy)
    if(!len)throw new Error('Separate the coincident passage nodes.')
    const nx=-dy/len*(width/2),ny=dx/len*(width/2),ex=dx/len*45,ey=dy/len*45
    return {rooms,gate,centerline:[start,end],shape:[
      {x:start.x-ex+nx,y:start.y-ey+ny},{x:end.x+ex+nx,y:end.y+ey+ny},
      {x:end.x+ex-nx,y:end.y+ey-ny},{x:start.x-ex-nx,y:start.y-ey-ny},
    ]}
  })
}

type Edge = [Vector2, Vector2]
const cross = (a: Vector2, b: Vector2) => a.x * b.y - a.y * b.x
const subtract = (a: Vector2, b: Vector2) => ({ x: a.x - b.x, y: a.y - b.y })
const vertexKey = (p: Vector2) => `${Math.round(p.x * 10000)},${Math.round(p.y * 10000)}`
const area = (p: Vector2[]) => p.reduce((sum, a, i) => sum + cross(a, p[(i + 1) % p.length]), 0) / 2

/** Union the authored spaces once. Shared room/passage edges disappear, so
 * drawing, collision and raycasts all use the very same continuous contours. */
export function outline(spaces: Vector2[][]) {
  const edges: Edge[] = spaces.flatMap(shape => shape.map((p, i): Edge => [p, shape[(i + 1) % shape.length]]))
  const open = (p: Vector2) => spaces.some(shape => pointInPolygon(p, shape))
  const exposed = new Map<string, Edge>()
  for (const [a, b] of edges) {
    const d = subtract(b, a), length = Math.hypot(d.x, d.y), cuts = [0, 1]
    for (const [c, e] of edges) {
      const v = subtract(e, c), offset = subtract(c, a), denom = cross(d, v)
      if (Math.abs(denom) < 1e-8) {
        if (Math.abs(cross(offset, d)) < 1e-8) for (const p of [c, e]) cuts.push(((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (length * length))
        continue
      }
      const t = cross(offset, v) / denom, u = cross(offset, d) / denom
      if (u >= 0 && u <= 1) cuts.push(t)
    }
    const sorted = [...new Set(cuts.filter(t => t >= 0 && t <= 1))].sort((x, y) => x - y)
    for (let i = 1; i < sorted.length; i++) {
      const lo = sorted[i - 1], hi = sorted[i]
      if ((hi - lo) * length < 0.001) continue
      const mid = { x: a.x + d.x * (lo + hi) / 2, y: a.y + d.y * (lo + hi) / 2 }
      const normal = { x: -d.y / length * 0.01, y: d.x / length * 0.01 }
      const left = open({ x: mid.x + normal.x, y: mid.y + normal.y })
      const right = open({ x: mid.x - normal.x, y: mid.y - normal.y })
      if (left === right) continue
      const p = { x: a.x + d.x * lo, y: a.y + d.y * lo }, q = { x: a.x + d.x * hi, y: a.y + d.y * hi }
      const edge: Edge = left ? [p, q] : [q, p]
      exposed.set(vertexKey(edge[0]), edge)
    }
  }
  const loops: Vector2[][] = []
  while (exposed.size) {
    const first = exposed.values().next().value!
    const loop: Vector2[] = [], start = vertexKey(first[0])
    let key = start
    do {
      const edge = exposed.get(key)
      if (!edge) throw new Error('Station contour is not closed')
      loop.push(edge[0]); exposed.delete(key); key = vertexKey(edge[1])
    } while (key !== start)
    loops.push(loop)
  }
  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))
  if (!loops.length) throw new Error('Draw a room to create a station.')
  if (loops.slice(1).some(loop=>area(loop)>0)) throw new Error('Connect the detached rooms with passages.')
  return { boundary: loops[0], islands: loops.slice(1), walls: loops.flatMap(shape => shape.map((p, i): Edge => [p, shape[(i + 1) % shape.length]])) }
}
