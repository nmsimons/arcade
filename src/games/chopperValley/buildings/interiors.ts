import { buildings, door, outerWallThickness, type BuildingId, type Envelope, type Household } from './inventory.ts'
import { wingRoom } from './institutions.ts'
import { hardwareOffice, riversideWorks, serviceBay, workAnnex, workingBays } from './workplaces.ts'
import { schoolRoom } from './flightSchool.ts'
import { outpostPanes } from './glazing.ts'
import { assembly, camp, clinic, dispatch, inn, mess, outpost, shop } from './village.ts'
import { cabin, cottage, crewRoom, familyRoom, farmhouseKitchen, lodgings, shopFlat } from './housing.ts'
import { bayCentres, footprint, type Item } from './dimensions.ts'

export const stairCount = (height: number) => Math.ceil(height / 0.176)
export type XY = { x: number; y: number }
export type Rect = XY & { w: number; d: number }
export type Wall = Rect & { outer: boolean; side: boolean }
export type Prop = Rect & { item: Item; turn: number; cloth?: number }
export type Room = Rect & { name: string; finish: 'wood' | 'tile' | 'concrete' | 'straw' }
export type Portal = XY & { width: number; side: boolean; outside: boolean }
export type Layout = {
  f: Floor
  area(name: string, l: number, t: number, r: number, b: number, finish?: Room['finish']): Room
  line(side: boolean, fixed: number, lo: number, hi: number, holes?: number[][]): void
  put(item: Item, x: number, y: number, turn?: number, cloth?: number): Prop
  rug(x: number, y: number, w: number, d: number, color: number): void
}
export type Floor = {
  use?: Envelope['use']
  household?: Household
  vacant?: boolean
  rugs: (Rect & { color: number })[]
  id: BuildingId
  windows?: Envelope['windows']
  veranda?: boolean
  shutter?: Envelope['shutter']
  sideShutter?: boolean
  level: number
  floors: number
  z: number
  height: number
  slabs: Rect[]
  rooms: Room[]
  walls: Wall[]
  props: Prop[]
  doors: Portal[]
  stair?: Rect
  entry: XY
  rear: XY
}
export const overlaps = (a: Rect, b: Rect, gap = 0) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.d + b.d) / 2 + gap

// A central corridor connects both entrances. List rooms from back to front.
type Suites = [string[], string[]]
const plans: Partial<Record<BuildingId, Suites[]>> = {
  farmhouse: [
    [
      ['Washroom', 'Laundry'],
      ['Dining room', 'Lounge'],
    ],
    [
      ['Bathroom', 'Sewing room'],
      ['Main bedroom', 'Bedroom'],
    ],
  ],
  chalet: [
    [['Kitchen'], ['Dining room', 'Lounge']],
    [
      ['Bathroom', 'Laundry'],
      ['Main bedroom', 'Guest room'],
    ],
  ],
  bunkhouse: [
    [
      ['Bunk room', 'Drying room'],
      ['Bunk room', 'Washroom'],
    ],
  ],
  school: [
    [
      ['Cloakroom', 'Classroom'],
      ['Washroom', 'Classroom'],
    ],
  ],
  hospital: [
    [
      ['Stores', 'Treatment', 'Treatment', 'Waiting room'],
      ['Washroom', 'Pharmacy', 'Consulting room', 'Reception'],
    ],
    [
      ['Lab', 'Treatment', 'Recovery', 'Recovery'],
      ['Washroom', 'Stores', 'Nurses’ station', 'Ward'],
    ],
    [
      ['Laundry', 'Ward', 'Ward', 'Day room'],
      ['Washroom', 'Treatment', 'Nurses’ station', 'Ward'],
    ],
    [
      ['Staff room', 'Office', 'Lecture room', 'Lab'],
      ['Washroom', 'Pharmacy', 'Office', 'Dispatch'],
    ],
  ],
  ward: Array.from(
    { length: 3 },
    () =>
      [
        ['Stores', 'Ward', 'Day room'],
        ['Washroom', 'Nurses’ station', 'Ward'],
      ] as Suites,
  ),
}
export function floorPlan(id: BuildingId, level = 0, envelope?: Envelope, household?: Household, vacant = false): Floor {
  // Lay out the rooms inside the surveyed shell. Doors, stairs, furniture
  // and the people walking past them always keep their real dimensions.
  const b = envelope ? { ...buildings[id], ...envelope } : buildings[id],
    a = b.width / 2,
    d = b.depth / 2,
    height = b.eaves / b.floors
  if (!Number.isInteger(level) || level < 0 || level >= b.floors) throw RangeError('No such floor')
  const porch =
    level || envelope ? 0 : id === 'lodge' ? 3 : ['school', 'hall', 'chapel'].includes(id) ? 1.9 : 0
  const porchHalf = id === 'lodge' ? 3.3 : id === 'school' ? 3 : 2
  // Only the aircraft hangars have a dispatch annex. The smaller
  // Riverside office shares the catalogue id and has a veranda.
  const use = envelope?.use
  const schoolHangar = use === 'maintenance' || use === 'briefing'
  const wing =
    level || (envelope && !schoolHangar)
      ? undefined
      : id === 'farmhouse'
        ? { w: 4.75, y: -0.85, d: 6.8 }
        : ['packing', 'shearing', 'hangar'].includes(id)
          ? { w: 5.3, y: 2, d: 8 }
          : id === 'station'
            ? { w: 1.85, y: -d + 2.1, d: 4 }
            : undefined
  const mainX = envelope?.shutter
    ? envelope.shutter.doorX
    : envelope?.veranda
      ? 0
      : b.bay
        ? a - 1.12
        : id === 'bunkhouse'
          ? -4
          : ['pump', 'wharf', 'mess'].includes(id)
            ? -b.width * 0.31
            : 0
  const f: Floor = {
    id,
    use,
    household,
    vacant,
    rugs: [],
    veranda: envelope?.veranda,
    windows: envelope?.windows ?? (envelope?.use ? outpostPanes(envelope) : undefined),
    shutter: envelope?.shutter,
    sideShutter: envelope?.sideShutter,
    level,
    floors: b.floors,
    z: level * height,
    height,
    slabs: [{ x: 0, y: 0, w: b.width, d: b.depth }],
    rooms: [],
    walls: [],
    props: [],
    doors: [],
    entry: { x: mainX, y: d + porch + 1.15 },
    rear: { x: envelope?.rearX ?? 0, y: -d - 1.1 },
  }
  const stair = b.floors > 1 ? { x: -a + 0.94, y: 0, w: 1.42, d: stairCount(height) * 0.267 } : undefined
  f.stair = stair
  // A line is split into solid lengths at the exact door centres. Gaps are
  // walkable. A working roller door shares this survey with the personnel door.
  function line(side: boolean, fixed: number, lo: number, hi: number, holes: number[][] = [], outer = false) {
    const thickness = outer ? outerWallThickness : 0.135
    function segment(start: number, end: number) {
      if (end - start < 0.005) return
      const mid = (start + end) / 2
      f.walls.push({
        outer,
        side,
        x: side ? fixed : mid,
        y: side ? mid : fixed,
        w: side ? thickness : end - start,
        d: side ? end - start : thickness,
      })
    }
    for (const [c, w = 1.12, open = 0] of holes.sort((p, q) => p[0] - q[0])) {
      segment(lo, c - w / 2)
      if (!open) f.doors.push({ x: side ? fixed : c, y: side ? c : fixed, width: w, side, outside: outer })
      lo = c + w / 2
    }
    segment(lo, hi)
  }
  const double =
    !!porch ||
    (!b.bay && (b.group === 'Main Street' || b.group === 'Community' || id === 'flats' || id === 'chalet'))
  const entries = level
    ? []
    : [[mainX, envelope?.shop ? 2 * envelope.shop.half : door.width * (double ? 2 : 1)]]
  if (f.shutter && !level) {
    entries[0][1] = f.shutter.doorWidth
    entries.push([f.shutter.x, f.shutter.width])
  }
  if (id === 'bunkhouse' && !envelope) entries.push([4, door.width])
  line(false, -d, -a, a, level ? [] : [[f.rear.x, door.width]], true)
  line(true, -a, -d, d, [], true)
  line(true, a, -d, d, wing ? [[wing.y, 1.3]] : [], !wing)
  if (wing) {
    const y0 = wing.y - wing.d / 2,
      y1 = wing.y + wing.d / 2
    f.slabs.push({ x: a + wing.w / 2, y: wing.y, w: wing.w, d: wing.d })
    line(true, a + wing.w, y0, y1, [], true)
    line(false, y0, a, a + wing.w, [], true)
    line(
      false,
      y1,
      a,
      a + wing.w,
      id === 'station' ? [] : [[a + (id === 'farmhouse' ? 1 : 1.5), door.width]],
      true,
    )
  }
  if (porch) {
    for (const s of [-1, 1]) {
      if (id === 'lodge') put('bench', s * (porchHalf - 0.46), d + porch * 0.48, s > 0 ? 1 : 3)
      else put('plant', s * (porchHalf - 0.48), d + 0.48)
    }
    f.slabs.push({ x: 0, y: d + porch / 2, w: 2 * porchHalf, d: porch })
    line(false, d, -a, a, [[0, porchHalf * 2, 1]], true)
    line(false, d + porch, -porchHalf, porchHalf, entries, true)
    for (const s of [-1, 1]) line(true, s * porchHalf, d, d + porch, [], true)
  } else line(false, d, -a, a, entries, true)
  if (stair) {
    if (id !== 'bakery' && id !== 'hardware') line(true, stair.x + stair.w / 2, -d + 1.54, d - 1.54)
  }
  function area(
    name: string,
    left: number,
    top: number,
    right: number,
    bottom: number,
    finish: Room['finish'] = 'wood',
  ) {
    const r = { name, x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, d: bottom - top, finish }
    f.rooms.push(r)
    return r
  }
  function put(item: Item, x: number, y: number, turn = 0, cloth?: number) {
    const prop = { item, x, y, turn, cloth, ...footprint(item, turn) }
    f.props.push(prop)
    return prop
  }
  const layout: Layout = {
    f,
    area,
    line,
    put,
    rug(x, y, w, d, color) {
      f.rugs.push({ x, y, w, d, color })
    },
  }
  const plan = plans[id]?.[level]
  if (id === 'surgery') {
    clinic(layout, a, d)
  } else if (id === 'cottage') {
    cottage(layout, a, d)
  } else if (id === 'flats' || (level && (id === 'hotel' || id === 'lodge'))) {
    lodgings(layout, a, d)
  } else if (id === 'hotel' || id === 'lodge') {
    inn(layout, a, d)
  } else if (plan) {
    const aisle = b.width >= 15 ? 1.26 : 0.83
    for (const s of [-1, 1]) {
      const names = plan[s < 0 ? 0 : 1]
      const edge = s < 0 && stair ? -a + 1.73 : s * a
      const margin = s < 0 && stair ? 1.54 : 0
      const span = (b.depth - 2 * margin) / names.length
      const t = -d + margin
      const boundary = s * aisle + (id === 'chalet' ? (s < 0 ? 0.34 : -0.167) : 0)
      const l = Math.min(boundary, edge),
        r = Math.max(boundary, edge)
      const passages = names.map((_, i) => [t + span * (i + 0.5), medicalDoor(id)])
      line(true, boundary, t, d - margin, passages)
      if (margin) for (const end of [t, d - margin]) line(false, end, l - 0.08, r)
      for (let i = 0; i < names.length; i++) {
        const top = t + i * span
        if (i) line(false, top, l, r)
        if (id === 'chalet' || id === 'farmhouse') familyRoom(layout, names[i], l, top, r, top + span)
        else if (id === 'bunkhouse') crewRoom(layout, names[i], l, top, r, top + span)
        else wingRoom(layout, names[i], l, top, r, top + span, s)
      }
    }
  } else if (f.veranda && id === 'hangar') {
    dispatch(layout)
  } else if (id === 'mess') {
    mess(layout, a, d)
  } else if (
    f.veranda &&
    ['sawmill', 'kiln', 'packing', 'powerhouse', 'pump', 'stable', 'dairy', 'shearing', 'machinery'].includes(
      id,
    )
  ) {
    riversideWorks(layout, a, d)
  } else if (envelope?.use === 'freight') {
    area('Freight depot', -a, -d, a, d, 'concrete')
    // A clear lane connects the shutter to the rear path. Small consignments
    // go across the counter, with the waybill ledger under the side windows.
    put('counter', -5.58, 2.23, 2)
    put('scales', -4.154, 2.23, 2)
    put('packingDesk', -4.48, -1.509)
    put('cases', -7.902, 4.676, 2)
    put('desk', -a + 0.76, -1.2, 3)
    put('mail', -a + 0.59, 0.74, 3)
    put('board', -6.57, -d + 0.47)
    put('locker', -3.24, -d + 0.55)
    for (const x of [3.27, 6.22]) put('rack', x, -d + 0.65)
    for (const y of [-2.13, 1.02, 3.79]) put('rack', a - 0.6, y, 1)
    for (const x of [4.54, 5.77]) for (const y of [-1.67, -0.44, 3.24]) put('crate', x, y)
  } else if (use === 'ready' || use === 'rescue' || use === 'tower' || schoolHangar) {
    schoolRoom(layout, use, a, d)
  } else if (use === 'watch' || use === 'washroom' || use === 'hoist' || use === 'signal' || use === 'railway' || use === 'baths') {
    outpost(layout, use, a, d)
  } else if (id === 'cabin') {
    cabin(layout, envelope?.use === 'pilot')
  } else if (['bakery', 'produce', 'hardware', 'post'].includes(id)) {
    const split = -d + (f.sideShutter ? 2.58 : Math.min(5, b.depth * 0.38))
    const left = -a + (stair ? 1.74 : 0)
    if (stair)
      line(true, left, -d, d, [
        [d - 0.91, 1.36],
        [-d + 0.91, 1.36],
      ])
    const home = id === 'bakery' || (id === 'hardware' && !!envelope)
    if (!home || !level) line(false, split, left, a, [[0, 1.24]])
    if (level && home) {
      shopFlat(layout, left, a, d)
    } else if (level) {
      hardwareOffice(layout, left, a, d, split)
    } else {
      shop(layout, left, a, d, split)
    }
  } else if (id === 'chapel' || id === 'hall') {
    assembly(layout, a, d)
  } else if (id === 'wharf') {
    camp(layout, a, d)
  } else if (id === 'pump') {
    area('Pump room', -a, -d, a, d, 'concrete')
    put('pump', 1.78, 0.042, 1)
    put('pipeValve', 1.78, -1.893, 1)
    put('console', -2.341, -1.733, 3)
    put('tool', 1.015, d - 0.566, 2)
  } else if (f.shutter && id !== 'hangar') {
    serviceBay(layout, a, d)
  } else if (b.bay) {
    workingBays(layout, a, d, bayCentres(b))
  }
  if (wing) {
    if (id === 'station') {
      area('Hose tower', a, wing.y - 2, a + wing.w, wing.y + 2, 'concrete')
      put('hose', a + 0.94, wing.y - 1.42)
    } else if (id === 'farmhouse') {
      farmhouseKitchen(layout, a, wing.y - wing.d / 2, a + wing.w, wing.y + wing.d / 2)
    } else {
      workAnnex(layout, a)
    }
  }
  return f
}
function medicalDoor(id: BuildingId) {
  return ['hospital', 'surgery', 'ward'].includes(id) ? 1.5 : 1.1
}
