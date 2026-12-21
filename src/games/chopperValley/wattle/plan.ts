import { utilityPaint } from '../vehicles.ts'
import type { BuildingId } from '../buildings/inventory.ts'
import type { Site } from '../region.ts'

// Wattle Valley. Local metres, east and south positive. Datum is the airstrip.
// Road nodes are shared by the chart, the road surface and the earthworks.
export const boundary = 6300
export type XY = [number, number]
export type XYZ = [number, number, number]
export const pads: (Site & { id: string })[] = [
  { id: 'base', name: 'Wattle Airfield', x: 0, y: 0, z: 0 },
  { id: 'hospital', name: 'District Hospital', x: 212, y: 1104, z: 16, surface: 'roof' },
  { id: 'mill', name: 'Sawyers Mill', x: -1264, y: 360, z: 6, surface: 'roof' },
  { id: 'works', name: 'Hydro Works', x: -226, y: 1780, z: 0 },
  { id: 'gorge', name: 'Gorge Bend', x: 310, y: 3910, z: 0, surface: 'grass' },
  { id: 'south', name: 'South Intake', x: 1370, y: 5970, z: 0 },
  { id: 'lodge', name: 'Snowgum Lodge', x: 4530, y: 2950, z: 128 },
  { id: 'camp', name: 'Timber Camp', x: 3080, y: -2180, z: 62 },
  { id: 'spur', name: 'Eagle Spur', x: 5700, y: -4024, z: 205, surface: 'grass' },
  { id: 'orchard', name: 'Pear Tree', x: 740, y: -3810, z: 0, surface: 'grass' },
  { id: 'stock', name: 'North Station', x: -1040, y: -5950, z: 0, surface: 'grass' },
  { id: 'dairy', name: 'Flat Creek', x: -1300, y: -2180, z: 0, surface: 'grass' },
  { id: 'pass', name: 'Wattle Gap', x: -5560, y: -1020, z: 156, surface: 'grass' },
  { id: 'hut', name: 'Ridge Hut', x: -4140, y: 3940, z: 194, surface: 'grass' },
]
export const riverNodes: XY[] = [
  [-380, -7000],
  [-410, -5950],
  [160, -5400],
  [360, -4890],
  [-60, -4400],
  [-140, -3830],
  [150, -3180],
  [-90, -2520],
  [-370, -1900],
  [-570, -1480],
  [-200, -720],
  [-270, -80],
  [-510, 480],
  [-520, 1080],
  [-490, 1650],
  [-560, 2060],
  [-240, 2490],
  [-290, 2890],
  [120, 3330],
  [80, 3920],
  [610, 4490],
  [580, 5000],
  [1000, 5500],
  [1190, 6020],
  [1660, 7000],
]
export function river(y: number) {
  let i = 1
  while (i < riverNodes.length - 1 && riverNodes[i][1] < y) i++
  const [x0, y0] = riverNodes[i - 1],
    [x1, y1] = riverNodes[i]
  const u = (y - y0) / (y1 - y0)
  return x0 + (x1 - x0) * u * u * (3 - 2 * u) + Math.sin(y * 0.014) * 24 + Math.sin(y * 0.027) * 8
}
export const bank = (y: number) => 15 + 3 * Math.sin(0.019 * y) + 2 * Math.sin(0.053 * y)
// A broad hydro basin above the northern outlet. Both banks converge back
// on the river well before the southern road bridge.
export const basin = (y: number) => Math.sqrt(Math.max(0, 1 - ((y - 1130) / 475) ** 2)) * 242
export const waterWidth = (y: number) => bank(y) + basin(y)
export const crossings = [-3830, -80, 2060, 600, 1640].map((y) => ({
  x: river(y),
  y,
  length: 82,
  foot: y === 600 || y === 1640,
}))
export type RoadKind = 'highway' | 'street' | 'track' | 'trail'
export const widths = { highway: 7.4, street: 6.5, track: 4.6, trail: 1.45 }
type Node = XY | XYZ
export const roads: { name: string; kind: RoadKind; points: XYZ[] }[] = []
function road(name: string, kind: RoadKind, ...nodes: Node[]) {
  // Trim bends with quadratic arcs. Leave straight junctions at their surveyed points.
  const points: XYZ[] = []
  function blend(a: Node, b: Node, t: number): XYZ {
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), (a[2] ?? 0) + t * ((b[2] ?? 0) - (a[2] ?? 0))]
  }
  const sweep = kind === 'highway' || name === 'Snowgum Road' ? 160 : kind === 'street' ? 12 : 96
  const cut = (a: Node, b: Node) => blend(a, b, Math.min(0.36, sweep / Math.hypot(a[0] - b[0], a[1] - b[1])))
  for (const [i, p] of nodes.entries()) {
    if (!i || i === nodes.length - 1) {
      points.push(blend(p, p, 0))
      continue
    }
    const a = cut(p, nodes[i - 1]),
      b = cut(p, nodes[i + 1])
    // Resolve the tightest turns by heading change as well as distance.
    const heading = (u: Node, v: Node) => Math.atan2(v[1] - u[1], v[0] - u[0])
    const delta = heading(p, b) - heading(a, p)
    const turn = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)))
    const count = Math.max(1, Math.ceil(turn * 20))
    for (let j = 0; j <= count; j++) {
      const t = j / count
      points.push(blend(blend(a, p, t), blend(p, b, t), t))
    }
  }
  roads.push({ name, kind, points })
}
road(
  'Valley Highway',
  'highway',
  [-860, -6700],
  [-930, -6070],
  [-930, -5700],
  [-580, -5100],
  [-780, -4220],
  [-780, -3380],
  [-1090, -2600],
  [-1090, -1740],
  [-970, -940],
  [-970, 590],
  [-1120, 1500],
  [-930, 1990],
  [-930, 2060],
  [-930, 2200],
)
road('Orchard Bridge', 'street', [-780, -3830], [990, -3830])
road(
  'Mill Bridge',
  'highway',
  [-970, -80],
  [105, -80],
  [320, -80],
  [320, 680],
  [90, 960],
  [90, 1520],
  [300, 1780],
  [300, 1850],
  [300, 2340],
)
road('Tailrace Road', 'highway', [-930, 2060], [300, 2060])
road(
  'Gorge Road',
  'track',
  [300, 2340],
  [300, 2400],
  [80, 2630],
  [230, 2980],
  [476, 3370],
  [370, 3680],
  [370, 3980],
  [370, 4070],
  [880, 4480],
  [860, 4980],
  [1440, 5670],
  [1440, 6020],
  [1340, 6020],
)
road('Hospital Road', 'street', [-112, 1136], [284, 1136])
road('High Street', 'street', [-112, 1210], [284, 1210])
road('School Lane', 'street', [-112, 1320], [284, 1320])
road('Lake Street', 'street', [-112, 1136], [-112, 1320])
road('Church Street', 'street', [284, 1136], [284, 1320])
road('Powerhouse Lane', 'street', [300, 1850], [-120, 1850], [-190, 1740], [-330, 1740])
road('Airfield Lane', 'street', [-56, -80], [-56, 54], [35, 54])
road('Timber Yard', 'street', [-970, 390], [-1380, 390])
road('Station Lane', 'track', [-930, -5910], [-1220, -5910])
road('Dairy Lane', 'track', [-1090, -2140], [-1470, -2140])
road(
  'East Bank Road',
  'track',
  [960, -3830],
  [1120, -3120],
  [850, -2240],
  [640, -1570],
  [780, -940],
  [450, 54],
  [410, 150],
  [320, 150],
)
road(
  'Sawyers Track',
  'track',
  [849, -2240],
  [1280, -2330],
  [1850, -1900, 15],
  [2450, -2400, 37],
  [2840, -2220, 62],
  [3230, -2220, 62],
)
road(
  'Eagle Track',
  'trail',
  [3230, -2220, 62],
  [3690, -2380, 87],
  [3910, -2970, 110],
  [4480, -3180, 136],
  [4910, -3690, 147],
  [5310, -3720, 176],
  [5620, -4070, 205],
  [5770, -4070, 205],
)
road(
  'Gap Road',
  'highway',
  [-970, -700],
  [-1700, -730],
  [-2280, -1160, 22],
  [-2690, -928, 37],
  [-3030, -935, 49],
  [-3360, -1320, 70],
  [-3940, -1190, 89],
  [-4660, -1570, 112],
  [-5070, -970, 156],
  [-5430, -970, 156],
  [-5770, -970, 156],
  [-6550, -1490, 119],
)
road(
  'Snowgum Road',
  'street',
  [300, 2060],
  [1050, 2000],
  [1270, 2136, 0],
  [1840, 2490, 22],
  [2180, 2390, 30],
  [2560, 2420, 40],
  [3030, 2870, 64],
  [3740, 2550, 91],
  [4080, 3010, 128],
  [4700, 3010, 128],
)
road(
  'Ridge Track',
  'track',
  [-930, 2200],
  [-930, 2250],
  [-1530, 2490],
  [-1950, 2600, 12],
  [-2510, 2400, 34],
  [-3040, 2880, 65],
  [-3460, 2850, 89],
  [-3500, 2850, 89],
)
road(
  'Hut trail',
  'trail',
  [-3500, 2850, 89],
  [-3500, 2890, 89],
  [-3470, 3300, 122],
  [-3970, 3490, 155],
  [-4060, 3990, 194],
  [-4200, 3990, 194],
)
road('Mill service lane', 'track', [-1150, 390], [-1150, 320], [-1360, 320], [-1360, 390])
road('Packing lane', 'track', [774, -3830], [774, -3890], [878, -3890], [878, -3830])
road('Airfield gate', 'street', [35, 54], [35, 8])
road('Intake walk', 'trail', [1340, 6020], [1260, 6020], [1238, 6070])
road('Medical drive', 'street', [117, 1136], [117, 1073], [265, 1073], [265, 1136])
road('Gorge walk', 'trail', [370, 3980], [254, 4030], [400, 4180], [540, 4320], [687, 4480], [684, 4660])
road(
  'Pond circuit',
  'trail',
  [-112, 1210],
  [-205, 1210],
  [-240, 1490],
  [-370, 1640],
  [-640, 1640],
  [-710, 1540],
  [-870, 1270],
  [-880, 970],
  [-756, 690],
  [-630, 600],
  [-376, 600],
  [-270, 746],
  [-205, 960],
  [-205, 1210],
  [-112, 1210],
)

// A frontage faces the street. Deep plots leave room for reversing and loading.
export type Lot = { id: BuildingId; x: number; y: number; z: number; turn: number }
export const lots: Lot[] = []
function row(y: number, z: number, north: boolean, ...items: [BuildingId, number][]) {
  for (const [id, x] of items) lots.push({ id, x, y, z, turn: north ? Math.PI : 0 })
}
row(-23, 0, false, ['hangar', -21])
row(1104, 0, false, ['surgery', 144], ['ambulance', 174], ['hospital', 212], ['ward', 248])
row(1118, 0, false, ['station', -60], ['depot', -5], ['workshop', 34])
row(
  1193,
  0,
  false,
  ['hotel', -79],
  ['bakery', -57],
  ['produce', -42],
  ['hardware', -24],
  ['post', -5],
  ['hall', 30],
  ['flats', 151],
  ['hotel', 189],
  ['cottage', 220],
)
row(
  1229,
  0,
  true,
  ['flats', -71],
  ['cottage', -41],
  ['chalet', -15],
  ['cottage', 10],
  ['farmhouse', 38],
  ['cottage', 160],
  ['chalet', 194],
  ['farmhouse', 228],
)
row(
  1300,
  0,
  false,
  ['farmhouse', -70],
  ['flats', -30],
  ['cottage', 8],
  ['chalet', 33],
  ['cottage', 166],
  ['cottage', 192],
  ['farmhouse', 224],
)
row(1341, 0, true, ['school', -24], ['chapel', 160])
row(360, 0, false, ['sawmill', -1264], ['kiln', -1300], ['machinery', -1332])
row(415, 0, true, ['bunkhouse', -1190], ['mess', -1224])
row(1716, 0, false, ['powerhouse', -308], ['pump', -269])
row(-5935, 0, false, ['stable', -1100], ['barn', -1134], ['shearing', -1170])
row(-5888, 0, true, ['farmhouse', -1030], ['garage', -1055])
row(-2165, 0, false, ['dairy', -1370], ['stable', -1410], ['machinery', -1440])
row(-2118, 0, true, ['farmhouse', -1275], ['garage', -1300])
row(-3854, 0, false, ['packing', 805], ['machinery', 850])
row(-3808, 0, true, ['farmhouse', 633], ['garage', 657])
row(-2244, 62, false, ['bunkhouse', 3124], ['mess', 3155], ['machinery', 3190])
row(-995, 156, false, ['cabin', -5610])
row(-4100, 205, false, ['cabin', 5750])
row(2969, 128, false, ['lodge', 4600], ['chalet', 4650])
row(3965, 194, false, ['cabin', -4180])
row(5995, 0, false, ['pump', 1374])
row(3959, 0, false, ['cabin', 320])
export const fields: [number, number, number, number][] = []
// Origin, width and depth of each holding. Preserve access from the farm lanes.
for (const [x, y, w, d, n, m] of [
  [-1570, -5830, 270, 225, 2, 3],
  [-1570, -6410, 288, 190, 2, 2],
  [-1600, -2020, 228, 265, 2, 3],
  [-1570, -2870, 198, 202, 2, 3],
  [410, -4380, 235, 219, 3, 2],
  [510, -3750, 217, 189, 2, 3],
  [-701, -3650, 255, 235, 2, 3],
  [-765, -900, 208, 225, 2, 3],
  [-803, 110, 217, 173, 1, 2],
  [454, -1800, 185, 210, 1, 3],
  [520, 1790, 166, 142, 3, 1],
  [-486, -5170, 215, 235, 2, 2],
  [-1560, 600, 230, 235, 2, 3],
]) {
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) fields.push([x + i * w, y + j * d, w - 6, d - 6])
}

export const parking: XYZ[] = [
  [-37, -5, 0],
  [53, 1128, 0],
  [179, 1175, 0],
  [247, 1129, 0],
  [142, 1129, 0],
  [-58, 1140.5, 0],
  [-1, 1140.5, 0],
  [-12, 1315.5, 0],
  [30, 1315.5, 0],
  [188, 1214.5, 0],
  [12, 1220, 0],
  [-36, 15, 0],
  [-1232, 372, 0],
  [-1340, 408, 0],
  [-1310, -2120, 0],
  [647, -3821, 0],
  [3120, -2230, 62],
  [4578, 2986, 128],
  [178, 1127, 0],
  [22, 1205.5, 0],
  [-43, 1205.5, 0],
  [130, 1214.5, 0],
  [-34, 1129, 0],
  [-270, 1731, 0],
]

export const parked = parking.map(([x, y, z]) => {
  const length = y === 1127 ? 5.8 : y > 1100 && y < 1300 ? 4.15 : 0
  const paint = !length ? utilityPaint(x) : length === 5.8 ? 0x268476 : x > 0 ? 0xf0d49d : 0x557f75
  return { x, y, z, length, paint }
})

// The first gate of each grazed block faces its working yard.
export const pastures = [3, 13].map((index) => {
  const [x, y, w, d] = fields[index]
  const west = x + 2,
    east = x + w - 2,
    north = y + 2,
    south = y + d - 2
  const trough = east - 35,
    water = north + 13
  const stock = Array.from({ length: 16 }, (_, i) => ({
    x: east - 30 - 7 * (i % 5) + Math.sin(i * 8) * 2,
    y: north + 21 + 9 * Math.floor(i / 5) + 3 * Math.cos(i * 4),
    heading: i * 2.4,
  }))
  return { west, east, north, south, trough, water, stock }
})
