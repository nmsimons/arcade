import { local, worldPoint } from './buildings/axes.ts'
import { landing, walkAt, inside } from './buildings/walking.ts'
import { stairCount, type XY } from './buildings/interiors.ts'
import type { Lot } from './buildings/inventory.ts'
import { walkingHeight } from './valley.ts'
import { zebra } from './townPaving.ts'
import { pavementHeight } from './roadSurface.ts'
import type { Activity,DriveId } from './story/stations.ts'
import type { Driving } from './serviceRoad.ts'
import type { CustomerCar } from './fillingStation.ts'
import type { Period } from './story/schema.ts'

// Rehearse each walk through the actual floor plan once. Everyone using a
// flight of stairs, including the pilot, walks the same centre line and treads.
export const sill = 0.075
export type Motion = 'cot' | 'ankle' | 'sling' | 'eyes' | Activity['motion']
export type Task = [label:string, seconds:number, yaw:number, motion:Motion]
export type Point = XY & {
  z: number
  chair?:XY
  lot?: Lot
  level?: number
  stairs?: number
  crossing?: boolean
  climb?: 'ladder' | number
  via?:DriveId
  cab?:DriveId | CustomerCar
  nozzle?: 'lift' | 'fill' | 'replace'
  wait?: number
  face?: number
  destination?:string
  untilCall?:string
  interrupt?:string
  meet?:string
  after?:Activity['after']
  basket?: boolean
  groceries?: boolean
  relay?: { action: 'lift' | 'load'; bends: XY[] }
  action?: string
  motion?: Motion
  terrain?: boolean
  pace?: number | 'pilot'
}
export type Journey = {
  gaze?:number
  company?:'waiting'|'present'|'left'
  deferred?:boolean
  recall?:Point
  facing?:number
  period?: Period | 'pickup' | 'arrival' | 'care' | 'mill'
  // Derived from the current route, including on reload.
  beforeRide?: boolean
  circuit?: boolean
  recovery?: { when:Period; motion:Activity['motion'] }
  climbing?: number
  driving?:Driving
  fuel?:CustomerCar
  rerouted?: boolean
  passing?: XY[]
  aside?: XY
  stalled?: number
  path: Point[]
  next: number
  wait: number
  action: string
  motion?: Motion
  duration: number
  elapsed: number
  terrain: boolean
  inside?: Lot
  door?: Lot
  level: number
  stairs?: number
}

export function street(x: number, y: number): Point {
  return { x, y, z: pavementHeight(x, y) || 0.006 }
}

export function trail(x:number,y:number,z = 0):Point {
  return {x,y,z:walkingHeight(x,y,z), terrain:true}
}

export function crossStreet(offset = 0) {
  return [6.4, -6.4].map((d) => ({ ...street(zebra.x + offset, zebra.y + d), crossing: true }))
}

export function pause(p: Point, action: string, wait: number, face: number, motion: Motion): Point {
  return { ...p, action, wait, face, motion }
}

export function localPoint(lot: Lot, level: number, p: XY): Point {
  const f = walkAt(lot)(level).floor
  return {
    lot, level,
    ...worldPoint(lot,p.x,p.y),
    z: lot.z + f.z + (inside(f, p) ? sill : 0),
  }
}

export function visit(lot: Lot, level: number, target: string | XY, which = 0) {
  const site = walkAt(lot)
  const { entry } = site(0).floor
  let here = entry
  const path = [localPoint(lot, 0, here)]
  const via = (i: number, point: XY, range = 0.15) => {
    const way = site(i).route(here, point, range)
    if (!way.length) throw Error(`No walk to ${lot.id} ${i} (${point.x}, ${point.y})`)
    for (const p of way) path.push(localPoint(lot, i, p))
    here = way[way.length - 1]
  }
  via(0, { x: entry.x, y: entry.y - 2.05 })
  for (let i = 0; i < level; i++) {
    const floor = site(i).floor
    via(i, landing(floor, 1))
    const { x, d } = floor.stair!
    path.push({ ...localPoint(lot, i, { x, y: d / 2 }), stairs: i })
    path.push({ ...localPoint(lot, i + 1, { x, y: -d / 2 }), stairs: i })
    here = landing(floor, -1)
    path.push(localPoint(lot, i + 1, here))
  }
  if (typeof target === 'string') {
    const room = site(level).floor.rooms.filter((r) => r.name === target)[which]
    if (!room) throw Error(`Missing ${target} in ${lot.id}, floor ${level}`)
    via(level, room, 1.85)
  } else via(level, target)
  return path
}

export function roomWalk(lot: Lot, level: number, start: XY, end: XY) {
  // The nearest point on the 20 cm grid can be 14.2 cm from a clear
  // hand-authored mark. The last segment still has to sweep clear.
  const route = walkAt(lot)(level).route(start, end, 0.15)
  if (!route.length) throw Error(`Blocked indoor walk in ${lot.id}`)
  return [start, ...route].map((q) => localPoint(lot, level, q))
}

// A walk has a real end. Reaching it doesn't send the walker back to
// the first point. A return leg is part of the person's itinerary.
export function between(path: Point[], from: Task, to: Task) {
  return [pause(path[0],...from),...path.slice(1,-1),pause(path[path.length-1],...to)]
}
export function thereAndBack(path: Point[], from: Task, to: Task, back: Task) {
  return [...between(path,from,to),...path.slice(1,-1).reverse(),pause(path[0],...back)]
}
export function begin(path: Point[]): Journey {
  const start=path[0]
  return {path, next:1, wait:start.wait??0, action:start.action??'', motion:start.motion, duration:start.wait??0,elapsed:1,level:start.level??0,terrain: !!start.terrain}
}

export function locate(j: Journey, x: number, y: number) {
  const src = j.path[j.next - 1], dest = j.path[j.next] ?? src
  j.terrain = !!(src.terrain || dest.terrain)
  j.door = src.lot ?? dest.lot
  j.inside = undefined
  j.stairs = undefined
  if (src.climb && src.climb === dest.climb && src !== dest) j.climbing ??= 0
  else j.climbing = undefined
  const lot = j.door
  if (!lot) return
  const p = local(lot,x,y)
  if (!inside(walkAt(lot)(0).floor, p)) return
  j.inside = lot
  j.level = src.level ?? 0
  if (src.stairs !== undefined && src.stairs === dest.stairs) {
    j.stairs = src.stairs
    j.level = src.stairs + Number(p.y < 0)
  }
}

export function journeyFloor(j: Journey, x: number, y: number) {
  const lot = j.inside
  if (!lot) {
    if (j.terrain) return walkingHeight(x,y,j.path[j.next-1].z,undefined,0.27)
    return pavementHeight(x, y, 0.27) || j.door?.z || 0.006
  }
  const floor = walkAt(lot)(j.level).floor
  if (j.stairs === undefined) return lot.z + sill + floor.z
  return lot.z + sill + floor.height * (j.stairs + 0.5 - local(lot,x,y).y / floor.stair!.d)
}

export function journeyTread(j: Journey, x: number, y: number) {
  const lot = j.inside
  if (!lot || j.stairs === undefined) return
  const floor = walkAt(lot)(j.level).floor
  const { d, x: center, w: width } = floor.stair!
  const up = lot.turn ? 1 : -1
  const n = stairCount(floor.height), run = d / n
  const i = Math.floor((d / 2 + up * (y - lot.y)) / run)
  if (i < -1 || i > n || Math.abs(x - lot.x + up * center) > width / 2) return
  return { run, up, center: lot.x - up * center, width, y: lot.y + up * ((i + 0.5) * run - d / 2),
    z: lot.z + sill + floor.height * (j.stairs + Math.min(1,(i+1)/n)) }
}
