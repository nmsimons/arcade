import type { Mesh } from './geometry.ts'
import { roadWheel, chrome } from './roadWheel.ts'
import { panels, shell } from './forms.ts'
import type { Point } from './flight.ts'
import { hydroLocker, type Tray, type VehicleId } from './motorPool.ts'

const iron = 0x3a494e, alloy = 0xc3c6b8, leather = 0x694635, linen = 0xe5d9b9

// Every load sits on the same floor and clears the drop gate. A pronounced
// shape and its fastenings do more work here than a collection of loose props.
function caseBox(m: Mesh, x: number, y: number, w: number, d: number, height: number, paint: number) {
  m.box(x, y, 1.101, w, d, height - 1.172, paint)
  m.box(x - .013, y - .012, height - .071, w + .026, d + .024, .071, alloy)
  for (const a of [.22, .78]) m.box(x - .019, y + d * a - .037, height - .13, .027, .074, .103, iron)
}

function strapped(m: Mesh, start: number, end: number, w: number, floor: number, top: number,
    cloth: number, band: number) {
  // A soft roll, compressed under both tie-downs.
  const corner = Math.min(.094, w * .48)
  panels(m, [[start, end, w, floor, corner], [start, end, w, top - .105, corner],
    [start + .072, end - .072, w - .066, top, corner]], [cloth])
  for (const x of [start + .227, end - .227]) {
    for (const side of [-1, 1]) {
      const edge = side * (w + .007), lip = side * (w - .057)
      m.quad([x, edge, floor], [x + .058, edge, floor],
        [x + .058, edge, top - .1], [x, edge, top - .1], band)
      m.quad([x, edge, top - .1], [x + .058, edge, top - .1],
        [x + .058, lip, top + .008], [x, lip, top + .008], band)
    }
    m.sheet(x, .057 - w, top + .008, .058, 2 * (w - .057), band)
  }
}

type Truck = VehicleId | 'practice' | undefined

// Stock boards, a steel tub or side lockers. Each version ends at the
// same two hinge posts, leaving the full width of the drop gate clear.
export function bedSides(m: Mesh, id: Truck, paint: number, far: boolean) {
  const stock = id === 'herd' || id === 'wool' || id === 'mill'
  const repair = id === 'mechanic' || id === 'workshop'
  const wood = id === 'mill' ? 0x99532c : 0xb57642
  for (const s of [-1, 1]) {
    const side = (x: number, y: number, z: number, length: number, w: number, h: number, color: number) =>
      m.box(x, s * y - w / 2, z, length, w, h, color)
    if (stock) {
      // Keep a slot for a lashing on each side of the lower board.
      side(-2.114, .777, 1.06, 1.624, .1, .122, wood)
      side(-2.114, .777, 1.231, 1.624, .1, .157, wood)
      for (const x of [-2.106, -.714])
        side(x, .792, 1.041, .102, .141, id === 'mill' ? .55 : .367, iron)
    } else if (repair) {
      side(-2.114, .798, 1.065, 1.624, .145, .364, paint)
      side(-2.12, .802, 1.429, 1.635, .154, .053, alloy)
      if (!far) {
        side(-1.98, .873, 1.117, 1.308, .012, .258, id === 'workshop' ? 0x626f77 : 0xb36b32)
        side(-1.458, .879, 1.255, .26, .032, .054, iron)
      }
    } else if (far) side(-2.114, .777, 1.06, 1.624, .104, .328, paint)
    else {
      side(-2.114, .777, 1.06, 1.624, .104, .276, paint)
      side(-2.118, .777, 1.336, 1.632, .104, .052, chrome)
    }
  }
  m.box(-2.114, -.724, 1.07, .081, 1.448, .301, stock ? wood : paint)
  if (stock && !far) for (const s of [-1, 1])
    m.box(-2.124, .557 * s - .041, 1.07, .039, .082, .301, iron)
}

function canvasCover(m: Mesh) {
  // A canvas cover stretched across the hoops on the felling crew's tub.
  const hoop = (x: number, lift: number): Point[] => [
    [x, -.708, 1.298], [x, -.708, 1.522 + lift], [x, -.515, 1.731 + lift],
    [x, .515, 1.731 + lift], [x, .708, 1.522 + lift], [x, .708, 1.298],
  ]
  shell(m, [hoop(-2.014, 0), hoop(-1.386, -.043), hoop(-.718, 0)], () => 0x747751)
  for (const x of [-1.94, -.842]) {
    const edge = hoop(x, .007)
    for (let i = 0; i < edge.length - 1; i++) {
      const across = (p: Point, d: number): Point => [x + d, p[1] * 1.009, p[2]]
      m.quad(across(edge[i], 0), across(edge[i], .057), across(edge[i + 1], .057), across(edge[i + 1], 0), leather)
    }
  }
}

export function truckLoad(m: Mesh, tray: Tray | undefined, id?: Truck) {
  if (tray === 'flight') {
    caseBox(m, -1.26, -.656, .65, 1.312, 1.54, 0xc14921)
    for (const x of [-1.887, -1.573]) {
      m.box(x, -.558, 1.101, .249, .429, .431, 0xf9a228)
      m.box(x + .066, -.488, 1.528, .114, .232, .099, iron)
    }
    return
  }

  for (const s of [-1, 1]) m.box(-.674, s * .701 - .032, 1.1, .069, .064, .641, iron)
  m.box(-.674, -.735, 1.741, .069, 1.47, .058, iron)
  switch (id) {
    case 'pump':
    case 'hydro': {
      // Irrigation hose and the Hydro crew's cable reel.
      const hose = id === 'pump'
      const x = hose ? -1.452 : hydroLocker.reel, r = hose ? .313 : .272, h = 1.104 + r
      const paint = hose ? 0xb35c38 : 0xe6a52f
      m.tube([x, -.49, h], [x, .49, h], r - .045, hose ? 0x365756 : 0x344156, 12)
      for (const side of [-1, 1]) {
        const y = side * .48
        m.tube([x, y, h], [x, y * 1.075, h], r, paint, 12)
        m.tube([x, y * 1.075, h], [x, y * 1.14, h], .099, iron, 8)
        m.box(x - .24, side * .585 - .032, 1.105, .48, .064, .122, iron)
      }
      if (hose) caseBox(m, -1.035, -.655, .31, 1.31, 1.486, iron)
      else caseBox(m, hydroLocker.x - hydroLocker.width / 2, -.655, hydroLocker.width, 1.31, hydroLocker.top, iron)
      break
    }
    case 'mill': {
      // A short stack of rough-cut boards with alternating end grain.
      for (let i = 0; i < 3; i++) {
        const length = i === 1 ? 1.118 : 1.22
        m.box(-.72 - length, -.59, 1.105 + .118 * i, length, 1.18, .118, i === 1 ? 0xbf8248 : 0xe1b578)
      }
      for (const x of [-1.741, -1.017]) m.box(x, -.596, 1.107, .057, 1.192, .361, leather)
      break
    }
    case 'herd':
      // A low retaining rack keeps the two milk churns together.
      for (const x of [-1.372, -.82]) m.box(x, -.62, 1.095, .049, 1.24, .187, 0x99613d)
      for (const y of [-.328, .328]) {
        m.cone(-1.077, y, 1.096, .231, .231, .366, alloy, 10)
        m.cone(-1.077, y, 1.462, .231, .149, .107, alloy, 10)
        m.cone(-1.077, y, 1.569, .165, .165, .052, iron, 10)
      }
      break
    case 'felling':
      canvasCover(m)
      break
    case 'wool':
      strapped(m, -1.976, -.717, .584, 1.105, 1.624, linen, leather)
      break
    case 'mechanic':
    case 'workshop':
      caseBox(m, -1.214, -.67, .492, 1.34, 1.54, id === 'mechanic' ? 0xa73f27 : 0x3f616e)
      if (id === 'workshop') {
        const place = m.transform
        m.transform = ([x, y, z]) => place([x - 1.646, z + .07, 1.212 + y])
        roadWheel(m, .336, 'work')
        m.transform = place
      } else {
        m.box(-1.939, -.549, 1.106, .639, .389, .218, 0xa73f27)
        m.tube([-1.843, -.358, 1.259], [-1.339, -.358, 1.484], .051, iron, 6)
      }
      break
    default:
      if (tray === 'canvas') strapped(m, -1.926, -.718, .652, 1.104, 1.499, 0x727653, leather)
      else caseBox(m, -1.238, -.69, .522, 1.38, 1.545, iron)
  }
}

export function wagonLoad(m: Mesh, id?: VehicleId | 'practice') {
  // A raised cargo floor bridges the two wheel housings. Keep the load
  // in front of the rear hatch so it stays put as the glass swings up.
  m.box(-1.602, -.689, .659, .6, 1.378, .183, iron)
  if (id === 'cafe') {
    // Two bread crates visible through the quarter windows.
    for (const y of [-.554, .059]) {
      m.box(-1.567, y, .842, .521, .495, .251, 0xb8783e)
      m.box(-1.58, y - .008, 1.092, .547, .511, .052, 0xe0ad6a)
    }
    return
  }
  if (id !== 'campers' && id !== 'tools') return
  for (const s of [-1, 1]) {
    for (const x of [-1.29, .037]) m.box(x, s * .498 - .036, 1.613, .109, .072, .082, iron)
    m.box(-1.459, s * .498 - .034, 1.69, 1.817, .068, .047, iron)
  }
  for (const x of [-1.211, .092]) m.box(x, -.624, 1.706, .084, 1.248, .056, alloy)
  if (id === 'campers') {
    // A weatherproof bag and rolled sleeping mat share the climbers' rack.
    const place = m.transform
    m.transform = ([x, y, z]) => place([x, y - .18, z])
    strapped(m, -1.346, .272, .378, 1.76, 1.986, 0xe19332, iron)
    m.transform = place
    m.tube([-1.313, .367, 1.89], [.225, .367, 1.89], .139, 0x367977, 9)
    for (const x of [-1.117, .05]) m.tube([x, .367, 1.89], [x + .057, .367, 1.89], .147, iron, 9)
  } else if (id === 'tools') {
    for (const s of [-1, 1]) m.box(-1.707, s * .169 - .126, 1.761, 2.447, .252, .108, 0xc78a4c)
    for (const x of [-1.211, .092]) m.box(x, -.305, 1.751, .065, .61, .128, leather)
  }
}
