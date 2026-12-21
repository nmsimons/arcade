import { utilityPaint } from '../vehicles.ts'
import type { BuildingId, Lot } from '../buildings/inventory.ts'
import type { Site } from '../region.ts'

// Wattle Valley. Local metres, east and south positive. Datum is the airstrip.
// Road nodes are shared by the chart, the road surface and the earthworks.
export const boundary = 3150
export const runway = { x: 152, start: -30, length: 350, width: 22 }
export type XY = [number, number]
export type XYZ = [number, number, number]
export const pads: (Site & { id: string })[] = [
  { id: 'base', name: 'Wattle Airfield', x: 0, y: 0, z: 0 },
  { id: 'hospital', name: 'District Hospital', x: 212, y: 504, z: 16, surface: 'roof' },
  { id: 'mill', name: 'Sawyers Mill', x: -760, y: 170, z: 6, surface: 'roof' },
  { id: 'works', name: 'Hydro Works', x: -156, y: 905, z: 0 },
  { id: 'gorge', name: 'Gorge Bend', x: 175, y: 1950, z: 0, surface: 'grass' },
  { id: 'south', name: 'South Intake', x: 820, y: 2950, z: 0 },
  { id: 'lodge', name: 'Snowgum Lodge', x: 2260, y: 1470, z: 128 },
  { id: 'camp', name: 'Timber Camp', x: 1540, y: -1090, z: 62 },
  { id: 'spur', name: 'Eagle Spur', x: 2850, y: -2010, z: 205, surface: 'grass' },
  { id: 'orchard', name: 'Pear Tree', x: 380, y: -1895, z: 0, surface: 'grass' },
  { id: 'stock', name: 'North Station', x: -560, y: -2980, z: 0, surface: 'grass' },
  { id: 'dairy', name: 'Flat Creek', x: -660, y: -1090, z: 0, surface: 'grass' },
  { id: 'pass', name: 'Wattle Gap', x: -2780, y: -510, z: 156, surface: 'grass' },
  { id: 'hut', name: 'Ridge Hut', x: -2070, y: 1970, z: 194, surface: 'grass' },
]
export const riverNodes: XY[] = [
  [-180, -3500],
  [-205, -2990],
  [85, -2700],
  [163, -2445],
  [-35, -2200],
  [-70, -1915],
  [77, -1590],
  [-47, -1260],
  [-180, -950],
  [-270, -740],
  [-135, -360],
  [-176, -80],
  [-302, 260],
  [-306, 405],
  [-276, 600],
  [-325, 790],
  [-315, 900],
  [-305, 1030],
  [-120, 1245],
  [-145, 1445],
  [60, 1665],
  [49, 1975],
  [285, 2245],
  [270, 2500],
  [495, 2750],
  [598, 3010],
  [815, 3500],
]
export function river(y: number) {
  let i = 1
  while (i < riverNodes.length - 1 && riverNodes[i][1] < y) i++
  const [x0, y0] = riverNodes[i - 1],
    [x1, y1] = riverNodes[i]
  const u = (y - y0) / (y1 - y0)
  return x0 + (x1 - x0) * u * u * (3 - 2 * u) + Math.sin(y * 0.028) * 12 + Math.sin(y * 0.054) * 4
}
export const bank = (y: number) => 15 + 3 * Math.sin(0.019 * y) + 2 * Math.sin(0.053 * y)
// A broad hydro basin above the northern outlet. Both banks converge back
// on the river well before the southern road bridge.
export const basin = (y: number) => Math.sqrt(Math.max(0, 1 - ((y - 557) / 233) ** 2)) * 108
export const waterWidth = (y: number) => bank(y) + basin(y)
export const crossings = [-1915, -80, 1030, 300, 820].map((y) => ({
  x: river(y),
  y,
  length: 82,
  foot: y === 300 || y === 820,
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
  [-435, -3350],
  [-450, -3140],
  [-450, -2940],
  [-450, -2830],
  [-303, -2550],
  [-390, -2110],
  [-390, -1690],
  [-550, -1300],
  [-550, -870],
  [-610, -470],
  [-610, -350],
  [-610, 200],
  [-610, 285],
  [-650, 708],
  [-530, 954],
  [-530, 1030],
  [-530, 1125],
)
road('Orchard Bridge', 'street', [-390, -1915], [630, -1915])
road(
  'Mill Bridge',
  'highway',
  [-610, -80],
  [125, -80],
  [320, -80],
  [320, 250],
  [90, 442],
  [90, 536],
  [90, 720],
  [90, 770],
  [270, 892],
  [270, 925],
  [270, 1170],
)
road('Tailrace Road', 'highway', [-530, 1030], [270, 1030])
road(
  'Gorge Road',
  'track',
  [270, 1170],
  [270, 1220],
  [75, 1340],
  [130, 1490],
  [252, 1675],
  [235, 1840],
  [235, 2020],
  [235, 2075],
  [475, 2240],
  [433, 2450],
  [610, 2630],
  [890, 2815],
  [890, 3000],
  [790, 3000],
)
road('Hospital Road', 'street', [-112, 536], [284, 536])
road('High Street', 'street', [-112, 610], [284, 610])
road('School Lane', 'street', [-112, 720], [284, 720])
road('Lake Street', 'street', [-112, 536], [-112, 720])
road('Church Street', 'street', [284, 536], [284, 720])
road('Powerhouse Lane', 'street', [270, 925], [-57, 925], [-107, 865], [-260, 865])
road('Airfield Lane', 'street', [-56, -80], [-56, 54], [35, 54])
road('Timber Yard', 'street', [-610, 200], [-876, 200])
road('Station Lane', 'track', [-450, -2940], [-740, -2940])
road('Dairy Lane', 'track', [-550, -1050], [-830, -1050])
road(
  'East Bank Road',
  'track',
  [600, -1915],
  [625, -1610],
  [456, -1205],
  [426, -1120],
  [396, -1035],
  [341, -820],
  [437, -500],
  [314, -180],
  [395, 8],
  [382, 132],
  [320, 132],
)
road(
  'Sawyers Track',
  'track',
  [426, -1120],
  [640, -1160],
  [888, -956, 19],
  [1170, -1195, 42],
  [1420, -1130, 62],
  [1690, -1130, 62],
)
road(
  'Eagle Track',
  'trail',
  [1690, -1130, 62],
  [1845, -1190, 87],
  [1955, -1485, 110],
  [2240, -1590, 136],
  [2455, -1845, 147],
  [2655, -1860, 176],
  [2770, -2056, 205],
  [2920, -2056, 205],
)
road(
  'Gap Road',
  'highway',
  [-610, -350],
  [-838, -389, 3],
  [-1120, -640, 29],
  [-1370, -464, 49],
  [-1530, -467, 62],
  [-1690, -712, 82],
  [-1970, -639, 103],
  [-2300, -795, 129],
  [-2540, -460, 156],
  [-2670, -460, 156],
  [-3000, -460, 156],
  [-3330, -740, 126],
)
road(
  'Snowgum Road',
  'street',
  [270, 1030],
  [548, 979],
  [644, 1081, 7],
  [911, 1280, 31],
  [1100, 1166, 47],
  [1270, 1207, 60],
  [1520, 1500, 86],
  [1860, 1265, 110],
  [2025, 1530, 128],
  [2430, 1530, 128],
)
road(
  'Ridge Track',
  'track',
  [-530, 1125],
  [-530, 1170],
  [-738, 1245],
  [-950, 1326, 17],
  [-1240, 1178, 40],
  [-1536, 1518, 72],
  [-1750, 1425, 89],
  [-1790, 1425, 89],
)
road(
  'Hut trail',
  'trail',
  [-1790, 1425, 89],
  [-1790, 1465, 89],
  [-1735, 1650, 119],
  [-1985, 1745, 155],
  [-1990, 2020, 194],
  [-2130, 2020, 194],
)
road('Mill service lane', 'track', [-646, 200], [-646, 130], [-856, 130], [-856, 200])
road('Packing lane', 'track', [414, -1915], [414, -1975], [518, -1975], [518, -1915])
road('Airfield gate', 'street', [35, 54], [35, 8])
road('Intake walk', 'trail', [790, 3000], [710, 3000], [688, 3050])
road('Medical drive', 'street', [117, 536], [117, 473], [265, 473], [265, 536])
road('Gorge walk', 'trail', [235, 2020], [125, 2055], [212, 2108], [305, 2190], [344, 2250], [327, 2330])
road(
  'Pond circuit',
  'trail',
  [-112, 610],
  [-142, 610],
  [-153, 733],
  [-207, 820],
  [-410, 820],
  [-493, 759],
  [-487, 660],
  [-472, 523],
  [-487, 393],
  [-418, 300],
  [-202, 300],
  [-162, 400],
  [-110, 510],
  [-142, 610],
  [-112, 610],
)

// A frontage faces the street. Deep plots leave room for reversing and loading.
export const lots: Lot[] = []
function row(y: number, z: number, north: boolean, ...items: [BuildingId, number][]) {
  for (const [id, x] of items) lots.push({ id, x, y, z, turn: north ? Math.PI : 0 })
}
row(-23, 0, false, ['hangar', -21])
row(504, 0, false, ['surgery', 144], ['ambulance', 174], ['hospital', 212], ['ward', 248])
row(518, 0, false, ['station', -60], ['depot', -5], ['workshop', 34])
row(
  593,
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
  629,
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
  700,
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
row(741, 0, true, ['school', -24], ['chapel', 160])
row(170, 0, false, ['sawmill', -760], ['kiln', -796], ['machinery', -828])
row(225, 0, true, ['bunkhouse', -686], ['mess', -720])
row(841, 0, false, ['powerhouse', -238], ['pump', -199])
row(-2965, 0, false, ['stable', -620], ['barn', -654], ['shearing', -690])
row(-2918, 0, true, ['farmhouse', -550], ['garage', -575])
row(-1075, 0, false, ['dairy', -730], ['stable', -770], ['machinery', -800])
row(-1028, 0, true, ['farmhouse', -635], ['garage', -660])
row(-1939, 0, false, ['packing', 445], ['machinery', 490])
row(-1893, 0, true, ['farmhouse', 273], ['garage', 297])
row(-1154, 62, false, ['bunkhouse', 1584], ['mess', 1615], ['machinery', 1650])
row(-485, 156, false, ['cabin', -2830])
row(-2086, 205, false, ['cabin', 2900])
row(1489, 128, false, ['lodge', 2330], ['chalet', 2380])
row(1995, 194, false, ['cabin', -2110])
row(2975, 0, false, ['pump', 824])
row(1999, 0, false, ['cabin', 185])
export const fields: [number, number, number, number][] = []
// Origin, width and depth of each holding. Preserve access from the farm lanes.
for (const [x, y, w, d, n, m] of [
  [-842, -2877, 152, 115, 2, 3],
  [-838, -3142, 156, 73, 2, 2],
  [-863, -1005, 117, 126, 2, 3],
  [-853, -1460, 126, 108, 2, 3],
  [197, -2200, 183, 105, 2, 2],
  [185, -1854, 145, 99, 2, 4],
  [-337, -1840, 127, 117, 2, 3],
  [-504, -446, 112, 106, 2, 3],
  [-558, 28, 96, 104, 1, 2],
  [118, -897, 175, 132, 1, 3],
  [373, 741, 96, 96, 3, 1],
  [-246, -2600, 141, 96, 2, 2],
  [-917, 298, 129, 119, 2, 3],
]) {
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) fields.push([x + i * w, y + j * d, w - 6, d - 6])
}

export const parking: XYZ[] = [
  [-37, -5, 0],
  [53, 528, 0],
  [179, 575, 0],
  [247, 529, 0],
  [142, 529, 0],
  [-58, 540.5, 0],
  [-1, 540.5, 0],
  [-12, 715.5, 0],
  [30, 715.5, 0],
  [188, 614.5, 0],
  [12, 620, 0],
  [-36, 15, 0],
  [-728, 182, 0],
  [-836, 218, 0],
  [-670, -1030, 0],
  [287, -1906, 0],
  [1580, -1140, 62],
  [2308, 1506, 128],
  [178, 527, 0],
  [22, 605.5, 0],
  [-43, 605.5, 0],
  [130, 614.5, 0],
  [-34, 529, 0],
  [-200, 856, 0],
]

export const parked = parking.map(([x, y, z]) => {
  const length = y === 527 ? 5.8 : y > 500 && y < 700 ? 4.15 : 0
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
