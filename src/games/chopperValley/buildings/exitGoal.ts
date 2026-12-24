import type { Flight } from '../flight.ts'
import type { Goal } from '../goals.ts'
import { local, worldPoint } from './axes.ts'
import { landing, walkAt } from './walking.ts'
import type { Portal, XY } from './interiors.ts'
import type { Lot } from './inventory.ts'

type Choice = { start: XY; target: XY; door: Portal }
const choices = new WeakMap<Lot, Choice>()

// Compare real walks around the furniture. On the far side, include
// the walk around the corner instead of measuring through the building.
function bestExit(lot: Lot, start: XY, target: XY) {
  const previous = choices.get(lot)
  const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
  if (previous && distance(start, previous.start) < .4 && distance(target, previous.target) < .5)
    return previous.door
  const nav = walkAt(lot)(0)
  const { doors, shutter, slabs } = nav.floor
  let best: Portal | undefined, shortest = Infinity
  for (const d of doors) {
    if (!d.outside || (d.y > 0 && d.x === shutter?.x)) continue
    const path = nav.route(start, d, .15)
    if (!path.length) continue
    let cost = 0, from = start
    for (const step of path) {
      cost += distance(from, step)
      from = step
    }
    if ((target.y - d.y) * d.y >= 0) cost += distance(d, target)
    else {
      const slab = slabs[0]
      const corner = (x: number) => {
        const turn = { x, y: d.y }
        return distance(d, turn) + distance(turn, target)
      }
      cost += Math.min(corner(slab.x - slab.w / 2), corner(slab.x + slab.w / 2))
    }
    if (cost < shortest) {
      best = d
      shortest = cost
    }
  }
  if (best) choices.set(lot, { start, target, door: best })
  return best
}

export function exitGoal(f: Flight, site: XY): Goal | undefined {
  const rooms = f.rooms, lot = rooms?.showing?.lot
  if (!lot || !rooms || f.pilot.mode !== 'walking') return
  if (rooms.level) {
    const { floor } = walkAt(lot)(rooms.level)
    if (!floor.stair) return
    const down = landing(floor, -1)
    return { site: { ...worldPoint(lot, down.x, down.y), z: lot.z + floor.z }, radius: 0 }
  }
  const exit = bestExit(lot, local(lot, f.pilot.x, f.pilot.y), local(lot, site.x, site.y))
  if (exit) return { site: { ...worldPoint(lot, exit.x, exit.y), z: lot.z }, radius: 0, door: lot, exit }
}
