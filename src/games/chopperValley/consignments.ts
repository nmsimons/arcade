import { receiving } from './blackwood.ts'
import { local, worldPoint } from './buildings/axes.ts'
import type { Item } from './buildings/dimensions.ts'
import type { Lot } from './buildings/inventory.ts'
import { walkAt } from './buildings/walking.ts'
import { mainStreet, riverside } from './district.ts'
import type { Booking } from './daybook.ts'
import { sill } from './errands.ts'
import type { Flight } from './flight.ts'
import { consignments } from './story/schema.ts'
import { pickupAt } from './story/brief.ts'
import { order } from './jobs.ts'
import type { Parcel } from './supplies.ts'

type Position = {
  entrance: { x: number; y: number; z: number; door: Lot }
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
  const entrance = { ...worldPoint(lot, entry.x, entry.y), z: lot.z, door: lot }
  return { x: point.x + dx, y: point.y + dy, z: lot.z + sill, yaw, shelf, where, entrance }
}

const pickups: Record<string, Position> = {}
export function collection(parcel: Parcel, from = consignments[parcel][0]): Position {
  const mark = pickups[from]
  if (mark) return mark
  const south = Math.PI / 2
  switch (from) {
    case 'Riverside':
      return (pickups[from] = surface(
        riverside.hangar.lot,
        'bench',
        0,
        -0.062,
        0.488,
        south,
        pickupAt[from],
      ))
    case 'Freight depot':
      return (pickups[from] = surface(
        receiving.lot,
        'crate',
        0,
        -0.281,
        1.02,
        south,
        pickupAt[from],
      ))
    case 'Town green':
      return (pickups[from] = surface(
        mainStreet.hardware.lot,
        'counter',
        0.143,
        -0.594,
        1.03,
        Math.PI,
        pickupAt[from],
      ))
    default:
      throw Error('Unknown collection point ' + from)
  }
}

let bench: Position | undefined
export const filterBench = () =>
  (bench ??= surface(
    riverside.mess.lot,
    'waterBench',
    // Leave room for the carton grips and the glowing footprint between
    // the edge of the bench and the two filter canisters.
    -0.125,
    -0.105,
    0.93,
    Math.PI / 2,
    'the kitchen bench beside the sink',
  ))

// Mel has the paperwork on the first run. A player who already knows
// the kitchen can still set the carton on the bench without a conversation.
export function filterRecipient(f: Flight, job: Booking) {
  if (!f.day?.shift || f.day.morning.number !== 4 || job.id !== 'filters' || job.offer || job.closed || job.paid ||
      job.terms?.client !== 'ray' || f.kit.freight !== 'filters' || f.day.shift.firstWeek?.seen.includes('waybill')) return
  return f.staff.find(a => a.profile.id === 'mel' && a.trip?.inside === riverside.mess.lot)
}

export function atWaybill(f: Flight) {
  const p = f.pilot, lot = riverside.mess.lot
  if (p.mode !== 'walking' || f.rooms?.cut?.lot !== lot || !f.rooms.name ||
      f.kit.place !== 'hands' || f.kit.freight !== 'filters' || f.kit.transfer) return false
  const mel = f.staff.find(a => a.profile.id === 'mel' && a.trip?.inside === lot)
  return !!mel && Math.hypot(p.x - mel.x, p.y - mel.y, p.z - mel.z) < 2 &&
    walkAt(lot)(0).across(local(lot, p.x, p.y), local(lot, mel.x, mel.y))
}

export function deliverySurface(f: Flight) {
  if (!f.kit.freight || f.rooms?.cut?.lot !== riverside.mess.lot) return
  if (!f.day?.jobs.some(job => {
    const task = order(job)
    return !job.offer && !job.paid && task.kind === 'freight' && task.to === 'Logging camp'
  })) return
  const b = filterBench()
  const p = f.pilot
  if (Math.abs(p.x - b.x) < 0.95 && p.y < b.y && b.y - p.y < 1.5 && Math.abs(p.z - b.z) < 0.16) return b
}
