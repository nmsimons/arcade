import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import type { BoardingPose } from './crew.ts'
import { stations } from './destinations.ts'
import { localPoint, type Journey, type Point } from './errands.ts'
import type { Flight } from './flight.ts'
import { ease } from './gait.ts'
import type { Activity, StationId } from './story/stations.ts'

// Pick the chair from the actual floor plan. A pair of people sharing
// a table have different places. A walk ends in the aisle beside it.
const tableSide: Partial<Record<StationId, 0 | 2>> = {
  garageHome: 0,
  bellTable: 0,
  toolsHome: 2,
  bakerHome: 2,
  bakeryTable: 0,
  bakerySeat: 2,
  rayBed: 0,
  coleDinner: 0,
  hartTable: 0,
  hartSeat: 2,
  farmHead: 2,
  farmDinner: 0,
  solisDinner: 0,
  lakeTable: 0,
  lakeSeat: 2,
  farmTable: 2,
  orchardHome: 2,
  diner: 0,
  room11: 0,
  room12: 0,
  room14: 0,
  patient: 0,
  waitingRoom: 0,
}
const access = new Map<StationId, Point>()
const sitting = new Set<Activity['motion']>(['eat', 'pour', 'talk', 'list', 'read', 'letter'])
export function chairFor({ at, motion }: Activity, previous: Point) {
  if (at === 'kitBed') {
    // The walk ends in front of the couch. Step back onto the cushion,
    // clear of the folded bedding on the other end.
    const { lot, x, y, yaw } = stations.kitBed
    const sofa = walkAt(lot!)(0).floor.props.find(p => p.item === 'sofa')!
    const place = localPoint(lot!, 0, { x, y })
    place.chair = worldPoint(lot!, x, sofa.y - .15)
    place.face = yaw
    return place
  }
  if (!sitting.has(motion) && !(at === 'patient' && motion === 'rest')) return
  if (at === 'here') return previous.chair ? previous : undefined
  const turn = tableSide[at]
  if (turn === undefined) return
  if (access.has(at)) return access.get(at)
  const { lot, level = 0, x, y } = stations[at]
  if (!lot) return
  const room = walkAt(lot)(level)
  const distance = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y)
  const chair = room.floor.props
    .filter((p) => p.item === 'chair' && p.turn === turn && distance(p) < 1.8)
    .sort((a, b) => distance(a) - distance(b))[0]
  if (!chair) return
  // At the hospital the chairs touch. Approach from the aisle in front.
  const here = at === 'patient' || at === 'waitingRoom'
    ? { x: chair.x, y: chair.y + .78 }
    : { x: chair.x + 0.67 * Math.sign(x - chair.x), y: chair.y }
  if (!room.clear(here)) return
  const place = localPoint(lot, level, here)
  place.chair = worldPoint(lot, chair.x, chair.y)
  place.face = lot.turn + (turn === 0 ? Math.PI / 2 : -Math.PI / 2)
  access.set(at, place)
  return place
}

// Reverse the same step on departure. Time on the seat is independent
// of the route clock so pausing for a conversation also holds the pose.
export const sittingTime = 2
const stepIn = (j: Journey) => Math.min(j.elapsed - 0.57, j.wait)
export function takeSeat(a: Flight['staff'][number], j: Journey, stop: Point) {
  const t = stepIn(j)
  const chair = stop.chair!
  const step = ease(t / 0.94)
  a.x = stop.x + (chair.x - stop.x) * step
  a.y = stop.y + (chair.y - stop.y) * step
}

export function seatedPose(pose: BoardingPose, j: Journey, stop: Point) {
  const t = stepIn(j)
  if (t <= 0) return
  const across = ease(t / 0.94)
  const sit = ease((t - 0.36) / 0.97)
  const lean = Math.sin(Math.PI * sit)
  const height = 0.55,
    down = (0.956 - height) * sit
  const sideways = Math.cos(stop.face!) * (stop.chair!.y - stop.y) - Math.sin(stop.face!) * (stop.chair!.x - stop.x)
  const sideIn = Math.abs(sideways) < .01 ? 0 : Math.sign(sideways)
  const start = pose.foot!,
    hold = pose.hand
  pose.hips = (pose.gait?.height ?? 0.956) * (1 - sit) + height * sit
  pose.hipX = 0.16 * lean
  pose.duck += 0.53 * lean + 0.056 * sit
  pose.kneeOut = 0.1 * sit
  pose.shift = (pose.shift ?? 0) * (1 - 0.58 * sit)
  pose.foot = (side) => {
    const foot = start(side)
    const reach = ease((t - (side === sideIn ? 0 : 0.48)) / 0.59)
    const lift = Math.sin(reach * Math.PI)
    return {
      x: foot.x * (1 - reach) + (0.362 + 0.043 * side) * reach,
      y: side * (0.149 + 0.02 * sit) + sideIn * 0.67 * (reach - across),
      yaw: foot.yaw * (1 - reach) + 0.09 * side * reach,
      clearance: 0.068 * lift,
      pitch: 0.078 * lift,
    }
  }
  if (hold)
    pose.hand = (side) => {
      const [x, y, z] = hold(side)
      return [x + 0.095 * lean, y, z - down + 0.062 * sit + 0.072 * lean]
    }
}
