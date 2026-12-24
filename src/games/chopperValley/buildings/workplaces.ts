import type { Layout } from './interiors.ts'
import { palette } from './inventory.ts'
import { craneDesk, rackX, rackY, rollersX, runwayEnds, runwayX, skids } from '../lumber.ts'

// Service doors on the surveyed riverside sheds face east. Keep the
// cross aisle and the line between personnel doors clear for different
// reasons: a loaded trolley turns in from the side, staff walk through.
export function riversideWorks(p: Layout, a: number, d: number) {
  const { put, area, f } = p
  switch (f.id) {
    case 'sawmill':
      area('Saw line', -a, -d, a, d, 'concrete')
      // Leave a service aisle between the saw and the first rack, and
      // a continuous pedestrian route between the two personnel doors.
      put('logDeck', -4.376, -4.7)
      put('sawLine', 4.478, -4.7)
      put('rollers', rollersX, 0)
      put('skids', skids.x, skids.y)
      for (const side of [-1, 1]) {
        put('sortingBay', rackX, side * rackY)
        for (const y of runwayEnds) put('cranePost', side * runwayX, y)
      }
      put('craneDesk', craneDesk.x, craneDesk.y)
      put('logs', -4.275, -6.812)
      put('timber', 4.895, -6.906)
      put('parts', a - 0.51, 2.514, 1)
      put('tool', a - 0.598, 4.69, 1)
      put('gearbox', a - 1.256, d - 0.78, 2)
      for (const x of [-5.837, -2.578]) {
        put('timber', x, 3.475)
        put('timber', x, 5.007)
      }
      put('bootBench', -a + 1.469, d - 0.644, 2, palette.ochre)
      put('firstAid', -1.871, d - 0.563, 2)
      break
    case 'kiln':
      area('Timber stacks', -a, -d, a, d, 'concrete')
      for (const s of [-1, 1]) put('fans', s * 2.486, -d + 0.61)
      for (const y of [-2.926, 0.43, 3.887]) put('timber', -a + 0.898, y, 3)
      for (const y of [-3.291, 3.829]) put('timber', a - 0.89, y, 1)
      put('console', 2.544, d - 0.658, 2)
      break
    case 'packing':
      area('Sorting room', -a, -d, a, d, 'concrete')
      put('belt', -4.759, -0.128)
      put('scales', -2.527, -0.128)
      put('produceCrate', -5.719, d - 0.686, 2, palette.red)
      put('produceCrate', -4.415, d - 0.686, 2, palette.sage)
      put('packingDesk', -2.377, d - 0.674, 2)
      put('sink', -a + 0.95, -d + 0.529)
      put('prep', -a + 2.085, -d + 0.529)
      put('locker', -1.492, -d + 0.522)
      put('desk', 2.185, -d + 0.634)
      put('chair', 2.185, -d + 1.451, 2)
      put('rack', 4.901, -d + 0.576)
      for (const y of [2.211, 3.447]) for (const x of [3.439, 4.657]) put('crate', x, y)
      break
    case 'powerhouse':
      area('Turbine hall', -a, -d, a, d, 'concrete')
      for (const x of [-3.42, 2.898]) {
        for (const y of [-3.446, 1.079]) put('turbine', x, y)
        put('console', x, 4.896, 2)
        put('pipeValve', x - 0.361, -d + 0.74)
      }
      put('tool', -a + 0.55, 4.5, 3)
      put('firstAid', a - 0.597, 4.514, 1)
      break
    case 'pump':
      area('Pump room', -a, -d, a, d, 'concrete')
      put('console', -2.697, -1.836, 3)
      put('pump', 1.866, 0.963, 1)
      put('pipeValve', 1.866, -2.049, 1)
      put('pipeValve', -2.008, -d + 0.839)
      put('tool', 1.92, d - 0.577, 2)
      put('worktop', -2.741, 2.875, 3)
      put('parts', -2.07, d - 0.495, 2)
      break
    case 'stable':
      area('Loose boxes', -a, -d, a, d, 'concrete')
      // Four 3.8 m boxes, each with an open half-gate onto the aisle.
      for (const s of [-1, 1]) {
        for (const x of [2.724, 6.524]) area('Loose box', s * x - 1.88, -d, s * x + 1.88, -1.63, 'straw')
        for (const x of [0.824, 4.624]) put('rail', s * x, -3.259, 1)
        for (const x of [1.921, 5.678]) put('gate', s * x, -1.605)
        for (const x of [4.038, 7.939]) put('trough', s * x, -2.769, s < 0 ? 3 : 1)
      }
      put('feeder', 6.93, d - 0.811, 2)
      put('bales', 4.514, d - 0.912, 2)
      put('saddle', -a + 1.186, d - 0.645, 2)
      put('saddle', -a + 2.85, d - 0.645, 2)
      put('bootBench', -2.063, d - 0.629, 2)
      put('sink', -a + 0.572, 2.09, 3)
      break
    case 'dairy':
      area('Milking parlour', -a, -d, a, d, 'tile')
      put('tank', -2.897, -1.857)
      put('pump', -2.799, 1.087)
      put('sink', -2.799, d - 0.52, 2)
      put('milker', 2.729, -d + 0.823)
      put('milker', 2.729, d - 0.823, 2)
      break
    case 'shearing':
      area('Shearing floor', -a, -d, a, d)
      put('worktop', -a + 1.211, 0.146, 3)
      put('fleece', -a + 1.735, -3.472)
      put('fleece', -a + 1.735, 3.412)
      put('locker', -2.741, -d + 0.49)
      put('tool', -1.273, -d + 0.56)
      put('bootBench', -2.62, d - 0.614, 2)
      put('press', 2.383, -3.753)
      put('scales', 4.716, -3.595, 1)
      for (const x of [2.334, 4.362]) for (const y of [2.546, 4.031]) put('wool', x, y)
      break
    case 'machinery':
      area('Tractor workshop', -a, -d, a, d, 'concrete')
      put('gearbox', -2.064, -d + 0.697)
      put('parts', -4.163, -d + 0.481)
      put('tyres', 4.776, -d + 0.647)
      put('compressor', -a + 0.739, -1.25, 3)
      for (const y of [-1.848, 1.848]) put('lift', 2.492, y)
      put('worktop', -3.89, d - 0.696, 2)
      put('tool', -2.14, d - 0.623, 2)
      put('rack', 4.382, d - 0.613, 2)
      break
    default:
      throw Error('Missing riverside plan for ' + f.id)
  }
}

export function serviceBay(p: Layout, a: number, d: number) {
  const { f, area, put } = p
  const fire = f.id === 'station'
  area(fire ? 'Engine bay' : 'Repair bay', -a, -d, a, d, 'concrete')
  if (fire) {
    put('board', -2.132, -d + 0.46)
    put('radio', 2.402, -d + 0.77)
    put('hose', a - 0.55, -0.08, 1)
    put('airTank', a - 0.61, 1.504, 1)
    put('tool', a - 0.55, -2.23, 1)
    put('firstAid', a - 0.559, 3.336, 1)
    for (const y of [-2.52, -1.168, 0.181]) put('turnout', -a + 0.576, y, 3)
    put('bootBench', -a + 0.611, 2.406, 3)
  } else {
    put('gearbox', -2.13, -d + 0.742)
    put('tool', -a + 0.661, -d + 1.101, 3)
    put('locker', a - 0.62, -d + 1.071, 1)
    put('tyres', a - 0.694, -1.47, 1)
    put('parts', a - 0.532, 0.514, 1)
    put('compressor', -a + 0.698, 2.564, 3)
    for (const s of [-1, 1]) put('lift', f.shutter!.x + s * 1.974, 0.625, s > 0 ? 0 : 2)
  }
}

export function hardwareOffice(p: Layout, l: number, a: number, d: number, split: number) {
  const { area, put, line } = p
  area('Estimating office', l, -d, a, split)
  put('desk', -1.28, -d + 0.596)
  put('chair', -1.28, -d + 1.431, 2)
  put('shelf', -2.14, split - 0.517, 2)
  put('charts', 2.818, -d + 2.319)
  put('chair', 2.783, -d + 1.492)
  put('chair', 2.783, -d + 3.148, 2)
  put('board', a - 0.471, -d + 2.32, 1)
  line(false, 2, l, a, [[0, 1.18]])
  area('Staff room', l, split, a, 2)
  put('kettle', l + 0.623, split + 0.683, 3)
  put('sink', l + 0.623, split + 1.67, 3)
  put('icebox', l + 0.623, split + 2.62, 3)
  put('locker', l + 1.15, 1.462, 2)
  put('breakfast', 2.702, 0.094)
  for (const s of [-1, 1]) put('chair', 2.702, 0.094 + s * 0.841, s < 0 ? 0 : 2)
  line(true, a - 2.3, split, split + 2.115, [[split + 1.36, 0.93]])
  line(false, split + 2.115, a - 2.3, a)
  area('Washroom', a - 2.3, split, a, split + 2.115, 'tile')
  put('toilet', a - 1.498, split + 0.604)
  put('basin', a - 0.482, split + 1.4, 1)
  area('Parts store', l, 2, a, d)
  for (const x of [l + 0.573, a - 0.564]) for (const y of [3.38, 5.192]) put('parts', x, y, x > 0 ? 1 : 3)
  put('packingDesk', 2.611, d - 0.678, 2)
  put('scales', 1.17, d - 0.673, 2)
  put('tool', -0.651, d - 0.535, 2)
}

// The annex has an independent outside entrance and a short link to the
// working floor. Staff can take orders without crossing a vehicle lane.
export function workAnnex(p: Layout, a: number) {
  const { put, area, f } = p
  const r = a + 5.3
  if (f.id === 'hangar') {
    area('Dispatch', a, -2, r, 6)
    put('radio', a + 1.04, -1.384)
    put('chair', a + 1.08, -0.557, 2)
    put('charts', a + 3.213, -0.319)
    put('chair', a + 3.231, 0.501, 2)
    put('board', r - 0.43, -0.165, 1)
    put('ledger', r - 1.28, 3.389, 2)
    put('pegs', r - 1.327, 5.513, 2)
  } else {
    area('Sorting room', a, -2, r, 6, 'concrete')
    put('sink', a + 0.829, -1.467)
    put('prep', a + 1.978, -1.465)
    put('packingDesk', r - 0.611, 0.537, 1)
    put('scales', r - 0.61, 2.022, 1)
    put('locker', r - 1.493, 5.521, 2)
    if (f.id === 'packing') put('produceCrate', r - 0.881, 3.591)
    else put('wool', r - 1.16, 3.65)
  }
}

// Full-depth bays in the freestanding buildings. Equipment is fixed to
// the building, leaving a full manoeuvring lane for each specified load.
export function workingBays(p: Layout, a: number, d: number, centres: number[]) {
  const { f, put, area } = p
  const bay = (name: string) => area(name, -a, -d, a, d, 'concrete')
  const rear = -d + 0.691
  const sides = [-1, 1]
  switch (f.id) {
    case 'garage':
      bay('Garage')
      put('worktop', -1.55, rear)
      put('tool', 1.57, rear)
      put('parts', a - 0.529, -0.845, 1)
      put('compressor', a - 0.694, 1.043, 1)
      break
    case 'workshop':
    case 'machinery':
      bay(f.id === 'workshop' ? 'Repair bays' : 'Tractor workshop')
      for (const [i, x] of centres.entries()) {
        put(
          i === 0 ? 'gearbox' : i === 1 ? 'worktop' : 'tool',
          Math.sign(x) * Math.max(1.88, Math.abs(x)),
          rear,
        )
        if (f.id === 'workshop')
          for (const sign of sides) put('lift', x + sign * 2.149, 1, sign === 1 ? 0 : 2)
      }
      put('tyres', a - 0.73, -2.73, 1)
      put('compressor', a - 0.687, -0.697, 1)
      put('parts', a - 0.528, 1.156, 1)
      put('firstAid', a - 0.537, 2.799, 1)
      break
    case 'ambulance':
      bay('Ambulance bay')
      put('cot', -2.692, -4.907, 1)
      put('firstAid', -a + 0.544, -2.481, 3)
      put('sink', 1.56, rear)
      put('medicineBench', a - 0.631, -3.973, 1)
      put('cart', 2.46, -2.336)
      put('linen', a - 0.511, -0.838, 1)
      put('locker', a - 0.501, 1.156, 1)
      put('bootBench', a - 0.537, 3.132, 1)
      break
    case 'station':
      bay('Appliance bay')
      for (const x of [-6.306, -4.931, -3.556, -2.181]) put('turnout', x, rear)
      put('bootBench', -4.311, -4.723)
      put('board', 2.533, -d + 0.467)
      put('radio', 5.063, rear)
      put('firstAid', -a + 0.541, -0.853, 3)
      put('tool', -a + 0.568, 1.643, 3)
      for (const y of [-2.472, -0.906]) put('hose', a - 0.555, y, 1)
      put('airTank', a - 0.614, 1.169, 1)
      put('compressor', a - 0.694, 3.187, 1)
      put('sink', a - 0.575, 5.099, 1)
      break
    case 'depot':
      bay('Coach garage')
      put('gearbox', -6.532, rear)
      put('parts', -4.322, rear)
      put('worktop', -2.188, rear)
      put('radio', 2.418, rear)
      put('board', 4.429, rear)
      put('locker', 6.894, rear)
      put('tyres', a - 0.713, -4.996, 1)
      put('compressor', a - 0.689, -2.943, 1)
      put('tool', a - 0.585, -0.66, 1)
      put('cases', a - 0.605, 3.476, 1)
      put('bootBench', a - 0.628, 5.627, 1)
      break
    case 'hangar':
      bay('Aircraft floor')
      put('gearbox', -6.367, rear)
      put('worktop', -4.238, rear)
      put('parts', -2.104, rear)
      put('compressor', -a + 0.677, -6.515, 3)
      put('tool', -a + 0.592, -4.745, 3)
      for (const y of [-0.883, 2.062, 5.014]) put('rack', -a + 0.614, y, 3)
      for (const x of [2.114, 3.489, 4.864]) put('locker', x, rear)
      put('bootBench', 7.056, rear)
      put('firstAid', a - 0.557, -2.19, 1)
      put('packingDesk', a - 0.658, 4.512, 1)
      put('scales', a - 0.568, 6.069, 1)
      put('cases', a - 0.59, 7.554, 1)
      break
    case 'stable':
      bay('Loose boxes')
      for (const s of sides) {
        for (let i = 0; i < 3; i++) {
          const y = -7.031 + i * 3.832
          const x = s * 3.519
          area('Loose box', x - 1.87, y - 1.87, x + 1.87, y + 1.87, 'straw')
          put('rail', x, y + 1.873)
          put('gate', s * 1.624, y - 0.893, 1)
          put('trough', s * (a - 0.553), y + 0.34, s > 0 ? 1 : 3)
        }
        put('saddle', s * (a - 0.61), 4.287, s > 0 ? 1 : 3)
      }
      put('bales', -a + 1.242, 7.449, 1)
      put('feeder', 2.187, 7.722, 2)
      put('sink', a - 0.536, 6.126, 1)
      break
    case 'dairy':
      bay('Milking parlour')
      put('tank', -4.812, -7.894)
      put('pump', -2.379, -8.697)
      put('pipeValve', 2.421, -9.23)
      put('sink', 5.476, -9.367)
      for (const s of sides) {
        for (let i = 0; i < 4; i++) put('milker', s * 3.952, -4.923 + 2.565 * i, s > 0 ? 1 : 3)
        for (const y of [-3.758, -0.446, 2.866]) put('rail', s * 1.747, y, 1)
      }
      put('feeder', a - 0.843, 5.546, 1)
      put('bootBench', -0.893, d - 0.651, 2)
      break
    case 'shearing':
      bay('Shearing floor')
      for (const x of [-6.309, -3.856, -1.393]) {
        put('tool', x, rear)
        put('fleece', x, -6.864)
      }
      put('press', 2.955, -8.142)
      put('scales', 4.926, -8.026)
      for (const x of [2.386, 4.214, 6.042]) for (const y of [-5.231, -3.713]) put('wool', x, y)
      for (const y of [-2.014, 1.406, 4.826]) {
        put('rail', -4.458, y)
        put('gate', -2.707, y + 0.992, 1)
      }
      put('trough', -a + 0.531, 1.638, 3)
      put('locker', a - 0.54, 4.464, 1)
      put('bootBench', a - 0.62, 6.162, 1)
      break
    case 'barn':
      bay('Feed store')
      for (const x of [-4.164, -2.144, 2.144, 4.164])
        for (const y of [-8.997, -7.333, -3.975, -2.311]) put('bales', x, y)
      put('feeder', -a + 0.823, 3.106, 3)
      put('tool', -a + 0.577, 6.451, 3)
      put('trough', a - 0.53, 2.282, 1)
      put('rack', a - 0.614, 5.933, 1)
      break
    case 'powerhouse':
      bay('Turbine hall')
      for (const x of [-3.551, 3.551]) {
        put('pipeValve', x, -d + 0.806)
        for (const y of [-9.516, -4.567, 0.382]) put('turbine', x, y)
        put('console', x, 3.396, 2)
      }
      put('tool', -a + 0.561, 6.656, 3)
      put('firstAid', -a + 0.567, 8.028, 3)
      put('gearbox', 4.607, d - 0.739, 2)
      // Centre the tall spares rack on the brick pier between two lights.
      put('parts', a - 0.579, 7.778, 1)
      break
    case 'kiln':
      bay('Timber stacks')
      for (const s of sides) {
        put('fans', s * 2.612, rear)
        for (const y of [-5.87, -4.478, -2.047]) put('timber', s * 2.427, y)
      }
      put('timber', a - 0.899, 1.374, 1)
      put('console', a - 0.694, 5.248, 1)
      break
    case 'sawmill':
      bay('Saw line')
      for (const x of centres) {
        put('logDeck', x, -9.62, 1)
        put('sawLine', x, -2.642, 1)
      }
      for (const y of [-8.778, -3.696]) put('logs', -9.418, y, 3)
      for (const y of [-9.947, -6.373, -2.799, 0.775]) put('timber', a - 1.42, y, 1)
      put('gearbox', 7.853, d - 0.701, 2)
      put('parts', a - 0.501, 7.319, 1)
      put('tool', a - 0.578, 8.798, 1)
      put('firstAid', -a + 0.503, 7.714, 3)
      break
    case 'packing':
      bay('Packing floor')
      for (const x of centres) {
        put('produceCrate', x, -10.937)
        put('belt', x, -8.479, 1)
        put('scales', x, -6.186)
        put('packingDesk', x, -3.723)
        for (const s of sides) put('crate', x + s * 0.71, -0.317)
      }
      for (const y of [-8.23, -4.418, -0.604, 5.311]) put('rack', a - 0.636, y, 1)
      put('sink', -a + 0.552, 2.923, 3)
      put('locker', -a + 0.532, 7.031, 3)
      break
    default:
      throw Error('Missing building bay for ' + f.id)
  }
}
