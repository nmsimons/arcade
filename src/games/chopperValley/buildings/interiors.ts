import { bays, buildings, door, type BuildingId, type Envelope } from './inventory.ts'
import { bayCentres, footprint, type Item } from './dimensions.ts'

export const stairCount = (height: number) => Math.ceil(height / 0.176)
export type XY = { x: number; y: number }
export type Rect = XY & { w: number; d: number }
export type Wall = Rect & { outer: boolean; side: boolean }
export type Prop = Rect & { item: Item; turn: number }
export type Room = Rect & { name: string; finish: 'wood' | 'tile' | 'rug' | 'concrete' }
export type Portal = XY & { width: number; side: boolean; outside: boolean }
export type Floor = {
  id: BuildingId
  windows?: Envelope['windows']
  veranda?: boolean
  shutter?: Envelope['shutter']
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

// Room lists run from the back of the building to the street. A corridor
// connects both entrances. Long rooms get multiple work or sleeping stations.
const suites: Record<string, Item[]> = {
  Bedroom: ['bed', 'locker', 'lamp'],
  'Main bedroom': ['double', 'locker', 'lamp', 'plant'],
  'Guest room': ['bed', 'desk', 'locker', 'lamp'],
  'Bunk room': ['bunk', 'bunk', 'locker'],
  Bathroom: ['bath', 'toilet', 'sink'],
  Washroom: ['toilet', 'sink'],
  Kitchen: ['fridge', 'range', 'sink', 'worktop'],
  'Dining room': ['dining', 'chair', 'chair', 'plant'],
  Lounge: ['sofa', 'books', 'tv', 'plant'],
  'Reading room': ['books', 'sofa', 'lamp'],
  'Studio flat': ['bed', 'sink', 'range', 'fridge', 'dining', 'chair', 'books'],
  Laundry: ['sink', 'locker', 'shelf'],
  'Drying room': ['locker', 'bench', 'locker'],
  Office: ['desk', 'chair', 'books', 'plant'],
  Reception: ['counter', 'chair', 'shelf', 'plant'],
  'Waiting room': ['bench', 'plant', 'bench', 'books'],
  'Nurses’ station': ['desk', 'chair', 'medicine', 'cart'],
  Treatment: ['cot', 'monitor', 'medicine', 'sink', 'cart'],
  Ward: ['cot', 'monitor', 'cot', 'cart', 'cot', 'monitor', 'sink'],
  Pharmacy: ['medicine', 'counter', 'medicine', 'shelf'],
  'Consulting room': ['desk', 'chair', 'cot', 'sink'],
  Recovery: ['cot', 'monitor', 'cart', 'chair'],
  Stores: ['shelf', 'crate', 'parts', 'locker'],
  'Staff room': ['sofa', 'fridge', 'sink', 'dining', 'chair'],
  Dispatch: ['desk', 'chair', 'console', 'locker'],
  Workshop: ['worktop', 'tool', 'parts', 'rack'],
  Bakehouse: ['oven', 'worktop', 'sink', 'fridge'],
  'Cold room': ['fridge', 'shelf', 'produce', 'fridge'],
  'Parcel room': ['mail', 'desk', 'crate', 'shelf'],
  'Sorting room': ['worktop', 'crate', 'shelf', 'crate'],
  Classroom: ['board', 'desk', 'books'],
  Cloakroom: ['locker', 'bench', 'locker'],
  Bar: ['counter', 'shelf', 'fridge', 'sink'],
  'Linen room': ['shelf', 'locker', 'shelf', 'cart'],
  Examination: ['cot', 'monitor', 'sink', 'medicine'],
  Records: ['books', 'books', 'desk', 'chair', 'locker'],
  'Day room': ['sofa', 'tv', 'plant', 'books', 'chair'],
  Sterilising: ['sink', 'worktop', 'locker', 'cart'],
  Library: ['books', 'books', 'desk', 'chair', 'sofa', 'plant'],
  'Lecture room': ['board', 'desk', 'chair', 'books'],
  Lab: ['worktop', 'sink', 'medicine', 'monitor'],
}
type Suites = [string[], string[]]
const plans: Partial<Record<BuildingId, Suites[]>> = {
  cottage: [
    [
      ['Bedroom', 'Bathroom'],
      ['Kitchen', 'Lounge'],
    ],
  ],
  farmhouse: [
    [['Laundry'], ['Dining room', 'Lounge']],
    [['Bathroom'], ['Main bedroom', 'Bedroom']],
  ],
  chalet: [
    [['Kitchen'], ['Dining room', 'Lounge']],
    [['Bathroom'], ['Main bedroom', 'Guest room']],
  ],
  bunkhouse: [
    [
      ['Bunk room', 'Drying room'],
      ['Bunk room', 'Washroom'],
    ],
  ],
  lodge: [
    [
      ['Kitchen', 'Dining room'],
      ['Drying room', 'Reception', 'Lounge'],
    ],
    ...guestFloors(),
  ],
  flats: Array.from(
    { length: 3 },
    () =>
      [
        ['Studio flat', 'Bathroom', 'Studio flat'],
        ['Studio flat', 'Bathroom', 'Studio flat'],
      ] as Suites,
  ),
  hotel: [
    [
      ['Kitchen', 'Bar', 'Dining room'],
      ['Washroom', 'Reception', 'Lounge'],
    ],
    ...guestFloors(),
  ],
  school: [
    [
      ['Cloakroom', 'Classroom'],
      ['Washroom', 'Classroom'],
    ],
  ],
  surgery: [
    [
      ['Treatment', 'Pharmacy', 'Waiting room'],
      ['Washroom', 'Consulting room', 'Reception'],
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
      ['Laundry', 'Ward', 'Ward', 'Ward'],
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
        ['Stores', 'Ward', 'Ward'],
        ['Washroom', 'Nurses’ station', 'Ward'],
      ] as Suites,
  ),
}
function guestFloors(): Suites[] {
  return Array.from({ length: 2 }, () => [
    ['Guest room', 'Bathroom', 'Guest room'],
    ['Guest room', 'Bathroom', 'Guest room'],
  ])
}
export function floorPlan(id: BuildingId, level = 0, envelope?: Envelope): Floor {
  // Lay out the rooms inside the surveyed shell. Doors, stairs, furniture
  // and the people walking past them always keep their real dimensions.
  const b = envelope ? { ...buildings[id], ...envelope } : buildings[id],
    a = b.width / 2,
    d = b.depth / 2,
    height = b.eaves / b.floors
  if (!Number.isInteger(level) || level < 0 || level >= b.floors) throw RangeError('No such floor')
  const porch = level || envelope ? 0 : id === 'lodge' ? 3 : ['school', 'hall', 'chapel'].includes(id) ? 1.9 : 0
  const porchHalf = id === 'lodge' ? 3.3 : id === 'school' ? 3 : 2
  const wing = level || envelope
    ? undefined
    : id === 'farmhouse'
      ? { w: 4.75, y: -0.85, d: 6.8 }
      : ['packing', 'shearing', 'hangar'].includes(id)
        ? { w: 5.3, y: 2, d: 8 }
        : id === 'station'
          ? { w: 1.85, y: -d + 2.1, d: 4 }
          : undefined
  const mainX = envelope?.shutter ? envelope.shutter.doorX : envelope?.veranda ? 0 : b.bay
    ? a - 1.12
    : id === 'bunkhouse'
      ? -4
      : ['pump', 'wharf', 'mess'].includes(id)
        ? -b.width * 0.31
        : 0
  const f: Floor = {
    id,
    veranda: envelope?.veranda,
    windows: envelope?.windows,
    shutter: envelope?.shutter,
    level,
    floors:b.floors,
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
    const thickness = outer ? 0.21 : 0.135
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
  const entries = level ? [] : [[mainX, envelope?.shop ? 2 * envelope.shop.half : door.width * (double ? 2 : 1)]]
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
  function put(item: Item, x: number, y: number, turn = 0) {
    const prop = { item, x, y, turn, ...footprint(item, turn) }
    f.props.push(prop)
    return prop
  }
  // Fill a room around its perimeter. Keep a clear approach to the
  // corridor, door swings and stair landings even in the smallest rooms.
  function fit(r: Room, items: Item[], side: number) {
    const inner = { ...r, w: r.w - 0.34, d: r.d - 0.34 }
    const lanes = [{ x: r.x - side * r.w * 0.27, y: r.y, w: r.w * 0.54, d: 1.05 }]
    const through = f.doors.filter(
      (q) => q.side && Math.abs(q.x - r.x) <= r.w / 2 + 0.02 && Math.abs(q.y - r.y) < 0.1,
    )
    if (through.length >= 2) lanes.push({ ...r, d: 0.99 })
    if (id === 'hardware' || id === 'bakery') lanes.push({ x: 0, y: r.y, w: 1.03, d: r.d })
    for (const door of f.doors) lanes.push({ ...door, w: door.side ? 2 : 1.08, d: door.side ? 1.08 : 2 })
    for (const item of items) {
      const options = [side > 0 ? 1 : 3, 0, 2, side > 0 ? 3 : 1]
      if (['bed', 'bunk', 'double', 'cot', 'bath'].includes(item)) options.unshift(0)
      // Start with an anchor related to the activity. Place the desk chair
      // in front of its desk and pull tables and beds away from corners.
      const repeat = f.props.filter((p) => p.item === item && overlaps(p, r)).length
      const table = f.props.find((p) => ['desk', 'dining', 'counter'].includes(p.item) && overlaps(p, r))
      const anchor: Record<string, number[]> = {
        dining: [0.14, -0.21, 0],
        counter: [-0.04, -0.29, 0],
        desk: [0.05, -0.31, 0],
        bed: [0.12, -0.4, 0],
        double: [0.07, -0.4, 0],
        bunk: [repeat ? -0.24 : 0.28, -0.43, 0],
        cot: [0.34 - repeat * 0.34, -0.36, 0],
        monitor: [0.19 - repeat * 0.34, -0.37, 0],
        cart: [0.25, 0.35, 2],
        sofa: [0.018, 0.38, 2],
        tv: [0.02, -0.44, 0],
        plant: [0.39, 0.42, 2],
        lamp: [-0.32, -0.37, 0],
        sink: [0.4, 0.3],
        locker: [repeat ? -0.27 : 0.26, 0.43, 2],
        books: [0.37, repeat ? 0.3 : -0.27],
        bench: [repeat ? -0.09 : 0.14, repeat ? 0.39 : -0.39, repeat ? 2 : 0],
        worktop: [0.14, 0.42, 2],
        chair: [0.17, 0.28],
        medicine: [0.31, 0.44, 2],
        board: [0.17, -0.46, 0],
      }
      const [u, v, angle] = anchor[item] ?? [0.36, -0.36 + 0.23 * (items.indexOf(item) % 4)]
      let tx = r.x + side * u * r.w,
        ty = r.y + v * r.d
      if (table && item === 'chair') {
        tx = table.x
        ty = table.y + (repeat ? -1 : 1) * (0.38 + table.d / 2)
      }
      let score = Infinity
      let choice: Prop | undefined
      for (const turn of options) {
        const { w, d } = footprint(item, turn)
        const dx = (inner.w - w) / 2,
          dy = (inner.d - d) / 2
        if (dx < 0 || dy < 0) continue
        function consider(x: number, y: number) {
          const cost = (x - tx) ** 2 + (y - ty) ** 2 + (angle !== undefined && turn !== angle ? 0.93 : 0)
          if (cost >= score) return
          const rect = { x, y, w, d }
          if (lanes.some((q) => overlaps(q, rect, 0.03)) || f.props.some((q) => overlaps(q, rect, 0.065)))
            return
          choice = { ...rect, item, turn }
          score = cost
        }
        if (
          ['chair', 'dining', 'desk', 'counter', 'bed', 'cot', 'double', 'bunk', 'monitor', 'sofa'].includes(
            item,
          )
        ) {
          consider(r.x + Math.max(-dx, Math.min(dx, tx - r.x)), r.y + Math.max(-dy, Math.min(dy, ty - r.y)))
        }
        const length = turn % 2 ? dy : dx
        for (let i = 0; i <= length * 2 + 0.001; i += 0.12) {
          const x = r.x + (turn % 2 ? (turn === 1 ? dx : -dx) : side * (dx - i))
          const y = r.y + (turn % 2 ? i - dy : turn === 0 ? -dy : dy)
          consider(x, y)
        }
      }
      if (choice) f.props.push(choice)
    }
  }
  function suite(name: string, l: number, t: number, r: number, bot: number, s: number) {
    const medical = ['hospital', 'ward', 'surgery'].includes(id)
    // An extra division down the shop flat would split the stair landing
    // from the only door into the next room.
    if (r - l > 8.4 && name !== 'Classroom' && id !== 'hardware' && id !== 'bakery') {
      const auxiliary: Record<string, string> = {
        Treatment: 'Sterilising',
        Recovery: 'Examination',
        Ward: 'Day room',
        Stores: 'Linen room',
        'Consulting room': 'Records',
        Reception: 'Office',
        Lecture: 'Records',
        'Nurses’ station': 'Pharmacy',
        Washroom: 'Staff room',
        Cloakroom: 'Library',
        Kitchen: 'Stores',
        'Guest room': 'Bathroom',
        Bathroom: 'Laundry',
        'Dining room': 'Bar',
        Lounge: 'Reading room',
        'Drying room': 'Stores',
        'Waiting room': 'Reception',
        'Studio flat': 'Bedroom',
        Office: 'Records',
        'Staff room': 'Kitchen',
        Lab: 'Sterilising',
      }
      const split = s > 0 ? r - (r - l) * 0.42 : l + (r - l) * 0.42
      line(true, split, t, bot, [[(t + bot) / 2, medical ? 1.5 : 1.08]])
      suite(name, s > 0 ? l : split, t, s > 0 ? split : r, bot, s)
      suite(auxiliary[name] ?? 'Stores', s > 0 ? split : l, t, s > 0 ? r : split, bot, s)
      return
    }
    const finish =
      medical || ['Kitchen', 'Bathroom', 'Washroom', 'Laundry', 'Lab', 'Bakehouse'].includes(name)
        ? 'tile'
        : /room|Lounge|Office|flat|Reception/.test(name)
          ? 'rug'
          : 'wood'
    const room = area(name, l, t, r, bot, name === 'Classroom' ? 'wood' : finish)
    if (name === 'Classroom') {
      put('board', room.x, room.y - 2.12)
      put('desk', room.x + s * 4.53, room.y - 0.82, s > 0 ? 1 : 3)
      put('books', room.x + s * 5.86, room.y + 1.1, s > 0 ? 1 : 3)
    } else {
      const items = [...suites[name]]
      if (room.w >= 4.2 && room.d > 3.8) {
        if (name === 'Stores') items.push('crate', 'rack', 'shelf')
        if (name === 'Office' || name === 'Consulting room') items.push('plant', 'chair', 'books')
        if (name === 'Ward' || name === 'Treatment') items.push('cart', 'monitor', 'medicine')
        if (name === 'Dining room' || name === 'Staff room') items.push('chair', 'chair', 'plant')
        if (name === 'Waiting room' || name === 'Lecture room') items.push('bench', 'bench', 'plant')
      }
      fit(room, items, s)
    }
    if (name === 'Classroom') {
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 2; i++) {
          const x = room.x - 2.6 + j * 1.76,
            y = room.y - 1.45 + i * 1.83
          put('school', x, y)
          put('chair', x, y + 0.64, 2)
        }
    }
  }
  const plan = plans[id]?.[level]
  if (plan) {
    const aisle = b.width >= 15 ? 1.26 : 0.83
    for (const s of [-1, 1]) {
      const names = plan[s < 0 ? 0 : 1]
      const edge = s < 0 && stair ? -a + 1.73 : s * a
      const margin = s < 0 && stair ? 1.54 : 0
      const span = (b.depth - 2 * margin) / names.length
      const t = -d + margin
      const boundary = s * aisle + (id === 'chalet' && s < 0 ? 0.34 : 0)
      const l = Math.min(boundary, edge),
        r = Math.max(boundary, edge)
      const passages = names.map((_, i) => [t + span * (i + 0.5), medicalDoor(id)])
      line(true, boundary, t, d - margin, passages)
      if (margin) for (const end of [t, d - margin]) line(false, end, l - 0.08, r)
      for (let i = 0; i < names.length; i++) {
        const top = t + i * span
        if (i) line(false, top, l, r)
        suite(names[i], l, top, r, top + span, s)
      }
    }
  } else if (f.veranda && id === 'hangar') {
    area('Dispatch', -a, -d, a, d)
    put('desk', -2.2, -1.08, 2)
    put('chair', -2, -1.86)
    put('board', -2.2, -d + 0.38)
    put('locker', a - 0.47, -1.85, 1)
    put('locker', a - 0.47, -0.5, 1)
    put('worktop', 2, d - 0.61, 2)
    put('bench', -2.38, d - 0.59, 2)
    put('medicine', -a + 0.48, 0.69, 3)
  } else if (f.veranda && id === 'mess') {
    const cafe = a < 6
    const hatch = -a + 3.45
    line(true, hatch, -d, d, [[0, 1.32]])
    suite('Kitchen', -a, -d, hatch, d, -1)
    area(cafe ? 'Café' : 'Mess room', hatch, -d, a, d)
    for (const x of cafe ? [2.32] : [-1.86, 1.66])
      for (const y of [-d*0.48,d*0.48]) {
        const plans = x < 0 && y > 0
        put(plans ? 'charts' : !cafe && x > 0 ? 'breakfast' : 'dining', x, y, y > 0 ? 0 : 2)
        for (const s of [-1, 1]) if (!plans || s > 0) put('bench', x, y + s * 0.91)
      }
    if (cafe) {
      put('bread', a-0.67,-1.77,1)
      put('plant',a-0.58,d-0.6)
      put('counter',hatch+0.52,d-1.36,3)
    } else {
      const bench = f.props.find(p => p.item === 'worktop')!
      bench.item = 'waterBench'
      put('pegs',a-.48,d-1.33,1)
      put('bench',a-1.3,d-1.33,1)
      put('stove',a-1.1,-d+1.13)
      put('board',a-3.06,-d+.45)
      put('locker',a-.54,-.64,1)
    }
  } else if (f.veranda && id === 'packing') {
    area('Sorting room', -a, -d, a, d, 'concrete')
    put('belt',-3.95,0)
    put('produce',-5.33,d-0.7,2)
    put('worktop',-3.8,-d+0.72)
    put('locker',-1.3,-d+0.61)
    put('desk',2.48,-d+0.7)
    put('chair',2.48,-d+1.57,2)
    for (const y of [-2.8,-1.5,2]) for (const x of [4.5,5.77]) put('crate',x,y)
  } else if (f.veranda && id === 'powerhouse') {
    area('Turbine hall', -a, -d, a, d, 'concrete')
    for (const x of [-3.42,3.42]) {
      for (const y of [-3.9,1.04]) put('turbine',x,y)
      put('console',x,4.86,2)
    }
    put('tool',-a+0.55,4.5,3)
  } else if (f.veranda && id === 'dairy') {
    area('Milking parlour', -a, -d, a, d, 'tile')
    put('tank',-2.9,-1.86)
    put('pump',-2.8,1.09)
    put('sink',2.59,-d+0.6)
    for (const y of [-0.33,1.88]) put('trough',a-0.58,y,1)
  } else if (f.veranda && id === 'shearing') {
    area('Shearing floor', -a, -d, a, d, 'wood')
    for (const y of [-3.72,0.12,3.76]) {
      put('worktop', -a + 1.21, y, 3)
      put('bales', a - 1.58,y)
    }
    put('locker',-2.74,-d+0.47)
    put('tool',-1.27,-d+0.58)
    put('bench',2.35,-d+0.48)
  } else if (envelope?.use === 'freight') {
    area('Freight depot',-a,-d,a,d,'concrete')
    // A clear lane connects the shutter to the rear path. Small consignments
    // go across the counter, with the waybill ledger under the side windows.
    put('counter',-5.58,2.23,2)
    put('cart',-3.64,1.88,1)
    put('desk',-a+.76,-1.2,3)
    put('mail',-a+.59,.74,3)
    put('board',-6.57,-d+.47)
    put('locker',-3.24,-d+.55)
    for (const x of [3.27,6.22]) put('rack',x,-d+.65)
    for (const y of [-2.13,1.02,3.79]) put('rack',a-.6,y,1)
    for (const x of [4.54,5.77]) for (const y of [-1.67,-.44,3.24]) put('crate',x,y)
  } else if (envelope?.use === 'signal') {
    area('Tunnel control',-a,-d,a,d,'concrete')
    put('console',-2.35,d-.78,2)
    put('chair',-2.36,d-1.67)
    put('tool',-a+.63,-1.6,3)
    put('board',-1.89,-d+.45)
    put('desk',2.67,d-.76,2)
    put('locker',a-.54,-1.46,1)
  } else if (envelope?.use === 'hoist') {
    area('Spillway controls',-a,-d,a,d,'concrete')
    put('console',-a+.68,0,1)
    put('pump',a-.78,.76,3)
    put('tool',a-.66,-.96,3)
  } else if (envelope?.use === 'watch') {
    area('Fire lookout', -a,-d,a,d)
    put('desk', -a+.54, -.82, 1)
    put('board', a-.36, -.77, 3)
    put('books', a-.45, .93, 3)
    put('bench', -a+.48, .92, 1)
  } else if (id === 'cabin') {
    const pilot = envelope?.use==='pilot'
    area(pilot?'Pilot’s Cabin':'Living room', -a, -d, a, d)
    put('bed', -2.12, -2.55)
    put('stove', -1.66, -0.85)
    put('sink', 2.45, -2.68, 1)
    put('range', 2.45, -1.58, 1)
    put('books', -2.51, 0.8, 3)
    put(pilot?'charts':'dining', 1.77, 1.27, 1)
    put('chair', 1, 1.29, 3)
    put('chair', 1.81, 2.62, 2)
    put('sofa', -1.85, 3.26, 2)
  } else if (['bakery', 'produce', 'hardware', 'post'].includes(id)) {
    const split = -d + Math.min(5, b.depth * 0.38)
    const left = -a + (stair ? 1.74 : 0)
    if (stair)
      line(true, left, -d, d, [
        [d - 0.91, 1.36],
        [-d + 0.91, 1.36],
      ])
    line(false, split, left, a, [[0, 1.24]])
    if (level) {
      const home = id === 'bakery' || (id === 'hardware' && !!envelope)
      suite(home ? 'Kitchen' : 'Office', left, -d, a, split, 1)
      line(false, 2, left, a, [[0, 1.18]])
      suite(home ? 'Lounge' : 'Lecture room', left, split, a, 2, -1)
      suite(home ? 'Bedroom' : 'Stores', left, 2, a, d, 1)
    } else {
      const name =
        id === 'bakery'
          ? 'Bakehouse'
          : id === 'produce'
            ? 'Cold room'
            : id === 'post'
              ? 'Parcel room'
              : 'Stores'
      suite(name, left, -d, a, split, 1)
      area('Shop floor', left, split, a, d, 'tile')
      const item = id === 'bakery' ? 'bread' : id === 'produce' ? 'produce' : id === 'post' ? 'mail' : 'parts'
      for (let y = split + 1.24; y < d - 1.08; y += 2.04) put(item, a - 0.68, y, 1)
      put('counter', left + 0.68, d - (stair ? 2.86 : 1.95), 3)
      if (a > 3.6) for (let y = split + 1.33; y < d - 4.75; y += 2.36) put(item, left + 0.72, y, 3)
      if (a >= 5) for (let y = split + 2; y < d - 2; y += 2.5) put(item, 1.77, y, 1)
    }
  } else if (id === 'chapel' || id === 'hall' || id === 'mess') {
    const church = id === 'chapel',
      mess = id === 'mess'
    area(church ? 'Nave' : mess ? 'Mess room' : 'Assembly floor', -a, -d, a, d)
    if (mess) {
      line(true, -4.5, -d, d, [[0, 1.32]])
      suite('Kitchen', -a, -d, -4.5, d, -1)
      for (const x of [-2.5, 1.45, 5.5])
        for (const y of [-2, 1.85]) {
          put('dining', x, y)
          for (const s of [-1, 1]) put('bench', x, y + s * 0.91)
        }
    } else {
      for (const s of [-1, 1])
        for (let y = -d + 4; y < d - 1.55; y += 1.37) {
          put('pew', s * 2.14, y, 2)
          if (!church) put('bench', s * 4.85, y, 2)
        }
      put(church ? 'pulpit' : 'desk', -1.72, -d + 1.7)
      put(church ? 'piano' : 'board', 1.87, -d + 1.28)
      for (const s of [-1, 1]) put('plant', s * (a - 0.64), d - 0.62)
    }
  } else if (id === 'wharf' || id === 'pump') {
    area(id === 'wharf' ? 'Camp office' : 'Pump room', -a, -d, a, d, 'concrete')
    if (id === 'wharf') {
      put('counter', 1.45, 1.83)
      put('chair', 1.49, 1.03)
      put('desk', 2.98, -2.23)
      put('locker', -3.54, -2.26)
      put('bench', -3.93, 0.12, 3)
    } else {
      for (const y of [-1, 1]) put('pump', 1.78, y)
      put('console', -2.38, -1.78, 3)
      put('tool', 1.9, 3.28)
    }
  } else if (f.shutter) {
    // A single appliance leaves a turning lane. A roster and kit lockers
    // belong on the back wall, hoses and tools within reach of the truck.
    const fire = id === 'station'
    area(fire ? 'Engine bay' : 'Repair bay', -a, -d, a, d, 'concrete')
    if(fire){
      put('board', -2.13, -d+.46)
      put('console', 2.4, -d+.77)
      for(const y of [-.08,1.65]) put('hose',a-.55,y,1)
      put('tool',a-.55,-2.23,1)
      for(const y of [-2.5,-1.21,.08]) put('locker',-a+.5,y,3)
      put('bench', -a+1.38, -1.21,3)
    }else{
      put('worktop',-2.13,-d+.83)
      put('tool',-a+.66,-d+1.1,3)
      put('locker',a-.62,-d+1.07,1)
      for(const y of [-1.44,.48]) put('parts',a-.59,y,1)
      put('cart',-a+.74,2.66,3)
    }
  } else if (b.bay) {
    const bay = bays[b.bay],
      centres = bayCentres(b)
    const use =
      id === 'stable'
        ? 'Loose boxes'
        : id === 'dairy'
          ? 'Milking parlour'
          : id === 'powerhouse'
            ? 'Generator floor'
            : id === 'sawmill'
              ? 'Saw line'
              : id === 'hangar'
                ? 'Aircraft floor'
                : 'Working bays'
    const places:Partial<Record<BuildingId,string>> = {
      kiln:'Timber stacks', ambulance:'Ambulance bay', machinery:'Tractor workshop',
      station:'Appliance bay', depot:'Coach garage',
    }
    area(places[id] ?? use, -a, -d, a, d, 'concrete')
    // Keep the door's entire marked depth free. Stock lanes have pens
    // alongside them. Tall vehicles need room to turn outside the building.
    for (const s of [-1, 1]) {
      const edge = s < 0 ? centres[0] - bay.width / 2 : centres.at(-1)! + bay.width / 2
      const spare = a - Math.abs(edge)
      if (id === 'stable' || id === 'dairy' || id === 'shearing') {
        const width = spare - 0.36
        for (let y = -d + 2; y < d - 2.3; y += 3.45) {
          if (wing && s === 1 && Math.abs(y - wing.y) < 2.7) continue
          if (width > 2.2) line(false, y, Math.min(s * a, edge), Math.max(s * a, edge))
          put(
            id === 'dairy' ? 'pump' : id === 'shearing' ? 'worktop' : 'trough',
            s * (a - 0.62),
            y + 1.28,
            s > 0 ? 1 : 3,
          )
        }
      } else {
        if (spare < 1.39) continue
        const item: Item =
          id === 'barn'
            ? 'bales'
            : id === 'kiln'
              ? 'timber'
              : id === 'station'
                ? 'hose'
                : id === 'ambulance'
                  ? 'medicine'
                  : id === 'hangar'
                    ? 'rack'
                    : id === 'packing'
                      ? 'crate'
                      : id === 'garage' || id === 'workshop'
                        ? 'tool'
                        : 'parts'
        const { w, d: length } = footprint(item, 1)
        for (let y = -d + length / 2 + 0.46; y < d - length / 2 - 1.65; y += length + 0.75) {
          if (wing && s > 0 && Math.abs(y - wing.y) < length / 2 + 1.2) continue
          put(item, s * (a - w / 2 - 0.23), y, s > 0 ? 1 : 3)
        }
      }
    }
    if (id === 'powerhouse') {
      for (const y of [-d + 3.2, -d + 8.4, -d + 13.6]) for (const x of [-3.52, 3.52]) put('turbine', x, y)
      put('console', 0, -d + 3.15)
    }
    if (id === 'sawmill' || id === 'packing' || id === 'kiln') {
      for (const x of centres) {
        for (let y = -d + 1.86; y < d - bay.depth - 1; y += 2.84) put(id === 'kiln' ? 'timber' : 'belt', x, y)
      }
    }
    if (['station', 'ambulance', 'depot', 'hangar', 'workshop', 'machinery'].includes(id)) {
      for (const x of centres) {
        const side = x < 0 ? -1 : 1
        put(
          id === 'ambulance' ? 'cot' : id === 'station' ? 'locker' : 'worktop',
          side * Math.max(2.13, Math.abs(x)),
          -d + 0.83,
          id === 'ambulance' ? 1 : 0,
        )
        if (id === 'workshop') for (const sign of [-1, 1]) put('lift', x + sign * 2.12, 1, sign === 1 ? 0 : 2)
      }
    }
  }
  if (id === 'barn') {
    for (const x of [-3.28, 2.41]) for (let y = -d + 1.62; y < -d + 9; y += 2.1) put('bales', x, y, 1)
  }
  if (wing) {
    if (id === 'station') {
      area('Hose tower', a, wing.y - 2, a + wing.w, wing.y + 2, 'concrete')
      put('hose', a + 0.94, wing.y - 1.42)
    } else {
      const name = id === 'farmhouse' ? 'Kitchen' : id === 'hangar' ? 'Dispatch' : 'Sorting room'
      suite(name, a, wing.y - wing.d / 2, a + wing.w, wing.y + wing.d / 2, 1)
    }
  }
  return f
}
function medicalDoor(id: BuildingId) {
  return ['hospital', 'surgery', 'ward'].includes(id) ? 1.5 : 1.1
}
