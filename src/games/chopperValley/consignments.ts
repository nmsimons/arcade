import { receiving } from './blackwood.ts'
import { worldPoint } from './buildings/axes.ts'
import type { Item } from './buildings/dimensions.ts'
import type { Lot } from './buildings/inventory.ts'
import { walkAt } from './buildings/walking.ts'
import { mainStreet, riverside } from './district.ts'
import { sill } from './errands.ts'
import type { Flight } from './flight.ts'
import type { Parcel } from './supplies.ts'

type Position = {
  entrance: { x: number; y: number; z: number }
  x: number
  y: number
  z: number
  yaw: number
  shelf: number
  where: string
}

// Use the actual furniture survey for both the mesh and the handoff.
// z is the floor under the pilot. shelf is relative to that floor.
function surface(
  lot: Lot,
  item: Item,
  dx: number,
  dy: number,
  shelf: number,
  yaw: number,
  where: string,
): Position {
  const { props, entry } = walkAt(lot)(0).floor
  const prop = props.find((q) => q.item === item && (item !== 'crate' || (q.x < 5 && q.y > 3)))!
  const point = worldPoint(lot, prop.x, prop.y)
  const entrance = { ...worldPoint(lot, entry.x, entry.y), z: lot.z }
  return { x: point.x + dx, y: point.y + dy, z: lot.z + sill, yaw, shelf, where, entrance }
}

const pickups: Partial<Record<Parcel, Position>> = {}
export function collection(parcel: Parcel) {
  const mark = pickups[parcel]
  if (mark) return mark
  const south = Math.PI / 2
  switch (parcel) {
    case 'relay':
      return (pickups.relay = surface(
        riverside.hangar.lot,
        'bench',
        0,
        -0.062,
        0.488,
        south,
        'the bench inside Riverside Dispatch',
      ))
    case 'filters':
      return (pickups.filters = surface(
        receiving.lot,
        'crate',
        0,
        -0.281,
        1.02,
        south,
        'the crates inside the freight depot',
      ))
    case 'shears':
    case 'bolts':
      return (pickups[parcel] = surface(
        mainStreet.hardware.lot,
        'counter',
        0.143,
        -0.594,
        1.03,
        Math.PI,
        'the counter inside Pike Hardware',
      ))
  }
}

let bench: Position | undefined
export const filterBench = () =>
  (bench ??= surface(
    riverside.mess.lot,
    'waterBench',
    -0.035,
    -0.17,
    0.93,
    Math.PI / 2,
    'the kitchen bench beside the sink',
  ))

export function deliverySurface(f: Flight) {
  if (f.kit.freight !== 'filters' || f.rooms?.cut?.lot !== riverside.mess.lot) return
  const b = filterBench()
  const p = f.pilot
  if (Math.abs(p.x - b.x) < 0.95 && p.y < b.y && b.y - p.y < 1.5 && Math.abs(p.z - b.z) < 0.16) return b
}
