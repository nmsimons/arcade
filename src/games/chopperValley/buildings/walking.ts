import type { Day } from '../daybook.ts'
import { movedIn } from '../home.ts'
import { walkerRadius as radius, type Envelope, type Lot } from './inventory.ts'
import { fixturePlan } from './fixtures.ts'
import { floorPlan, type Floor, type Rect, type XY } from './interiors.ts'

const step = 0.2
const inBox = (p: XY, r: Rect, pad = 0) =>
  Math.abs(p.x - r.x) < r.w / 2 + pad && Math.abs(p.y - r.y) < r.d / 2 + pad
export function inside(f: Floor, p: XY) {
  return f.slabs.some((s) => inBox(p, s, 0.001))
}
export function roomAt(f: Floor, p: XY) {
  if (!inside(f, p)) return 'Outside'
  return (
    f.rooms
      .slice()
      .reverse()
      .find((r) => inBox(p, r))?.name ?? 'Hallway'
  )
}
function segmentClear(from: XY, to: XY, blocks: Rect[]) {
  const dx = to.x - from.x,
    dy = to.y - from.y
  for (const r of blocks) {
    const w = r.w / 2 + radius,
      d = r.d / 2 + radius
    const x = r.x - from.x,
      y = r.y - from.y
    if ((!dx && Math.abs(x) >= w) || (!dy && Math.abs(y) >= d)) continue
    const u = dx ? (x - Math.sign(dx) * w) / dx : -Infinity,
      v = dy ? (y - Math.sign(dy) * d) / dy : -Infinity
    const a = dx ? (x + Math.sign(dx) * w) / dx : Infinity,
      b = dy ? (y + Math.sign(dy) * d) / dy : Infinity
    if (Math.max(0, u, v) <= Math.min(1, a, b)) return false
  }
  return true
}
// Cache one small occupancy grid per visited storey. Search is cardinal,
// then pull the path straight using swept clearance, including corners.
export function navigation(f: Floor, envelope?: Envelope) {
  const blocks: Rect[] = [...f.props, ...f.walls]
  // The room takes over collision just outside the sill. Keep the same
  // bollards and displays solid through that handoff, even with a door open.
  if (!f.level) for (const { x, y, w, d } of fixturePlan(f.id, envelope))
    blocks.push({ x, y, w: 2 * w, d: 2 * d })
  if (f.stair) blocks.push(f.stair)
  const left = Math.min(...f.slabs.map((r) => r.x - r.w / 2)) - 2
  const right = Math.max(...f.slabs.map((r) => r.x + r.w / 2)) + 2
  const top = f.rear.y - 1,
    bottom = f.entry.y + 1
  function clear(p: XY) {
    return (
      p.x >= left &&
      p.x <= right &&
      p.y >= top &&
      p.y <= bottom &&
      (!f.level || inside(f, p)) &&
      !blocks.some((b) => inBox(p, b, radius))
    )
  }
  const cols = Math.ceil((right - left) / step) + 1,
    rows = Math.ceil((bottom - top) / step) + 1
  const point = (i: number) => ({ x: left + (i % cols) * step, y: top + Math.floor(i / cols) * step })
  const cells = Uint8Array.from({ length: cols * rows }, (_, i) => Number(clear(point(i))))
  function route(start: XY, target: XY, limit = 0.38, avoid?: XY) {
    // Reuse the floor grid for a passing encounter. The extra occupant
    // affects this one path only and never enters the storey cache.
    const guest = avoid && { ...avoid, w:.96, d:.96 }
    const obstacles = guest ? [...blocks, guest] : blocks
    const open = (cell: number) => cells[cell] && (!guest || !inBox(point(cell),guest,radius))
    if (!clear(start)) return []
    // A visit to another room should not take a shortcut via the yard.
    const stayInside = inside(f, start) && inside(f, target)
    if (clear(target) && segmentClear(start, target, obstacles)) return [target]
    const from = new Int32Array(cells.length).fill(-1),
      queue = new Int32Array(cells.length)
    let head = 0,
      end = 0,
      best = -1,
      distance = limit ** 2
    const ix = Math.round((start.x - left) / step),
      iy = Math.round((start.y - top) / step)
    for (let x = ix - 1; x <= ix + 1; x++)
      for (let y = iy - 1; y <= iy + 1; y++) {
        const i = y * cols + x
        if (open(i) && (!stayInside || inside(f, point(i))) && segmentClear(start, point(i), obstacles)) {
          queue[end++] = i
          from[i] = i
        }
      }
    while (head < end) {
      const i = queue[head++],
        p = point(i)
      const dist = (p.x - target.x) ** 2 + (p.y - target.y) ** 2
      if (dist <= distance) {
        best = i
        distance = dist
        if (dist < 0.021) break
      }
      for (const j of [i - 1, i + 1, i - cols, i + cols]) {
        if (
          !open(j) ||
          from[j] !== -1 ||
          Math.abs((j % cols) - (i % cols)) > 1 ||
          (stayInside && !inside(f, point(j)))
        )
          continue
        from[j] = i
        queue[end++] = j
      }
    }
    if (best < 0) return []
    const nodes = []
    if (clear(target) && segmentClear(point(best), target, obstacles)) nodes.push(target)
    for (let i = best; ; i = from[i]) {
      nodes.push(point(i))
      if (i === from[i]) break
    }
    const path: XY[] = []
    let anchor = start
    while (nodes.length) {
      const n = nodes.findIndex((q) => segmentClear(anchor, q, obstacles))
      if (n === -1) return []
      anchor = nodes[n]
      path.push(anchor)
      nodes.length = n
    }
    return path
  }
  return { floor: f, clear, route, direct: (a: XY,b: XY) => segmentClear(a,b,blocks), across: (a: XY,b: XY) => segmentClear(a,b,f.walls) }
}
export function landing(f: Floor, dir: number) {
  const stair = f.stair!
  return { x: stair.x, y: dir * (stair.d / 2 + 0.6) }
}
export type Storey = ReturnType<typeof navigation>
export function buildingWalk(id: Floor['id'], envelope?: Envelope, household?: Lot['household'], vacant = false) {
  const floors = new Map<number, Storey>()
  return (index: number) => {
    let storey = floors.get(index)
    if (!storey) {
      storey = navigation(floorPlan(id, index, envelope, household, vacant), envelope)
      floors.set(index, storey)
    }
    return storey
  }
}
export function walker(storey: Storey, start: XY = storey.floor.entry) {
  return {
    ...start,
    z: storey.floor.z,
    level: storey.floor.level,
    yaw: -Math.PI / 2,
    travel: 0,
    pace: 0,
    path: [] as XY[],
    goal: undefined as (XY & { level: number; limit: number }) | undefined,
    climb: 0,
  }
}
export type Walker = ReturnType<typeof walker>
export type Site = ReturnType<typeof buildingWalk>
// Visitors and the pilot share the same doors, obstacles and stair landings.
const entrances = new WeakMap<Lot, Site>()
// Keep the vacant cabin separate so a new summer cannot change another save's floor.
const vacantHomes = new WeakMap<Lot, Site>()
export function walkAt(lot: Lot, day?: Day) {
  const vacant = lot.household === 'turnoff' && day !== undefined && !movedIn(day)
  const sites = vacant ? vacantHomes : entrances
  let site = sites.get(lot)
  if (!site) {
    site = buildingWalk(lot.id, lot.envelope, lot.household, vacant)
    sites.set(lot, site)
  }
  return site
}
export function goTo(site: Site, p: Walker, target: XY, level = p.level, limit = 0.38) {
  if (p.climb || level < 0 || level >= site(0).floor.floors) return false
  const { route, floor } = site(p.level)
  const dir = Math.sign(level - p.level)
  const path = dir ? route(p, landing(floor, dir)) : route(p, target, limit)
  if (!path.length) return false
  p.path = path
  p.goal = dir ? { ...target, level, limit } : undefined
  return true
}
export function advanceWalker(site: Site, p: Walker, seconds: number, manual?: XY) {
  const startX = p.x,
    startY = p.y
  let distance = seconds * 1.64
  const { floor: f, clear } = site(p.level)
  if (p.climb) {
    const stair = f.stair!,
      dir = p.climb,
      end = landing(f, -dir)
    const done = Math.abs(end.y - p.y) <= distance
    p.y = done ? end.y : p.y - dir * distance
    const progress = Math.min(1, Math.max(0, 0.5 - (dir * p.y) / stair.d))
    p.z = f.z + dir * f.height * progress
    if (done) {
      p.climb = 0
      p.level += dir
      p.z = site(p.level).floor.z
      const goal = p.goal
      p.goal = undefined
      if (goal) goTo(site, p, goal, goal.level, goal.limit)
    }
  } else if (manual && (manual.x || manual.y)) {
    p.goal = undefined
    p.path = []
    while (distance > 0) {
      const rate = Math.min(0.06, distance) / Math.max(1, Math.hypot(manual.x, manual.y))
      const x = p.x + rate * manual.x,
        y = p.y + rate * manual.y
      if (clear({ x, y: p.y })) p.x = x
      if (clear({ x: p.x, y })) p.y = y
      else if (f.stair && Math.abs(p.x - f.stair.x) < 0.39) {
        const dir = -Math.sign(manual.y)
        if (
          dir &&
          Math.abs(p.y - landing(f, dir).y) < 0.36 &&
          p.level + dir >= 0 &&
          p.level + dir < f.floors
        ) {
          p.x = f.stair.x
          p.climb = dir
          break
        }
      }
      distance -= 0.06
    }
  } else {
    while (p.path.length && distance > 0) {
      const q = p.path[0],
        dx = q.x - p.x,
        dy = q.y - p.y,
        len = Math.hypot(dx, dy)
      if (len <= distance) {
        p.x = q.x
        p.y = q.y
        p.path.shift()
        distance -= len
      } else {
        p.x += (dx * distance) / len
        p.y += (dy * distance) / len
        distance = 0
      }
    }
    if (!p.path.length && p.goal) p.climb = Math.sign(p.goal.level - p.level)
  }
  const dx = p.x - startX,
    dy = p.y - startY,
    moved = Math.hypot(dx, dy)
  if (moved > 0.0001) {
    const delta = Math.atan2(dy, dx) - p.yaw
    p.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, seconds * 15)
  }
  p.travel += moved
  p.pace += (Number(moved > 0.0001) - p.pace) * Math.min(1, seconds * 10)
}
