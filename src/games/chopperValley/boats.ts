import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { panels } from './forms.ts'

const cream = 0xffedc8, steel = 0x334349, alloy = 0xa7b4ab
type Skiff = 'dispatchBoat' | 'surveyBoat' | 'southBoat'

// Port or starboard depends on which bank the boat is tied to.
function cleat(bow: boolean, side: number): Point {
  return bow ? [1.53, side * .657, .744] : [-1.53, side * .791, .634]
}

export function painter(m: Mesh, place: (p: Point) => Point, side: number, bow: boolean, post: Point) {
  const rail = place(cleat(bow, side))
  const sag: Point = [(rail[0] + post[0]) / 2, (rail[1] + post[1]) / 2, (rail[2] + post[2]) / 2 - .14]
  m.tube(rail, sag, .024, 0xd6bd88, 4)
  m.tube(sag, post, .024, 0xd6bd88, 4)
}

// The same pressed hull at three jetties. The survey skiff carries a
// waterproof instrument case. The Hydro tender has a raised, dry bow locker.
export function dinghy(m: Mesh, id: Skiff) {
  const rescue = id === 'dispatchBoat', hydro = id === 'southBoat'
  const paint = rescue ? 0xc54c28 : hydro ? 0x28746c : 0x486b89
  const seat = rescue ? 0xde9950 : hydro ? 0xc1b69a : 0xd7ab6b
  const stations = [
    [-1.93, .777, .589], [-1.53, .856, .601], [-.67, .908, .62],
    [.39, .915, .645], [1.076, .842, .673], [1.53, .706, .708],
    [1.886, .529, .735], [2.18, .272, .76], [2.32, 0, .776],
  ]
  const depth = hydro ? 4 : 6
  for (const s of [-1, 1]) {
    const rings = stations.map(([x, y, h]): Point[] => {
      const w = y * s, chine = .95 * x - .087
      return [
        [.87 * x - .224, w * .533, -.157],
        [chine, w * .82, .183],
        [x, w * .985, h - .139],
        [x, w, h - .081],
        [x, w, h],
        [x, w * .888, h],
        [x, w * .888, h - .069],
        [chine, w * .749, .226],
        [chine, 0, .226],
      ]
    })
    const colors = [steel, paint, cream, steel, cream, steel, alloy, 0x99846b]
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1], b = rings[i]
      for (let j = 0; j < colors.length; j++)
        m.quad(a[j], b[j], b[j + 1], a[j + 1], colors[j])
      if (i > depth) m.quad(a[5], b[5], [b[5][0], 0, b[5][2]], [a[5][0], 0, a[5][2]], hydro ? paint : cream)
      if (i === depth)
        m.quad(b[5], b[7], b[8], [b[5][0], 0, b[5][2]], hydro ? paint : alloy)
      if (i === 2 || i === 3) {
        const [x, y, h] = b[6]
        const [u, v, z] = b[7]
        m.quad([x - .046, y, h], [x + .046, y, h], [u + .046, v * .91, z], [u - .046, v * .91, z], 0x788581)
      }
    }
    // Raked transom and the timber pad behind the motor clamp.
    const stern = rings[0]
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = stern[i], [u, v, h] = stern[i + 1]
      m.quad([x, y, z], [u, v, h], [u, 0, h], [x, 0, z], colors[i])
    }
    m.quad(stern[4], [stern[4][0] + .044, stern[4][1], stern[4][2]],
      [stern[4][0] + .044, 0, stern[4][2]], [stern[4][0], 0, stern[4][2]], cream)
    for (const bow of [false, true]) {
      const [x, y, z] = cleat(bow, s)
      m.box(x - .042, y - .025, z - .054, .084, .05, .068, steel)
      m.box(x - .101, y - .027, z, .202, .054, .034, steel)
    }
  }
  m.box(-1.916, -.625, .226, .086, 1.25, .371, alloy)
  m.box(-1.946, -.311, .377, .146, .622, .226, 0xaa7344)
  for (const x of [-1.357, -.123, .911]) {
    const w = x > 0 ? .726 : .756
    m.box(x - .174, -w, .406, .348, w * 2, .069, seat)
    for (const s of [-1, 1]) m.box(x - .129, s * (w - .111) - .057, .221, .258, .114, .185, 0x76837f)
  }
  for (const s of [-1, 1]) {
    m.box(-1.806, s * .384 - .029, .225, 2.947, .058, .022, 0xb8a286)
    // The blades rest on the aft thwart. The grips sit just under the bow.
    const x = -1.634, y = s * .562
    const place = m.transform
    m.transform = ([a, b, h]) => place([a, y + b, h])
    panels(m, [[x, x + .624, .081, .475, .05],
      [x + .013, x + .764, .067, .519, .044]], [seat])
    m.transform = place
    m.tube([-1.199, y, .512], [1.119, y, .512], .035, 0xe7ba72, 6)
    m.tube([.959, y, .512], [1.11, y, .512], .043, 0x714734, 6)
  }
  if (hydro) {
    const place = m.transform
    m.transform = ([x, y, z]) => place([x, y, z + .077 * (x - 1.076)])
    m.box(1.153, -.361, .667, .516, .722, .036, 0x94b7a0)
    m.box(1.196, -.079, .699, .056, .158, .034, steel)
    m.transform = place
  } else if (!rescue) {
    m.box(.663, -.345, .475, .47, .69, .188, 0xe89b21)
    m.box(.648, -.356, .663, .5, .712, .069, 0xfcb72f)
    for (const y of [-.25, .178]) m.box(.641, y, .603, .041, .072, .092, steel)
    m.box(.874, -.138, .728, .047, .276, .038, steel)
  }
  outboard(m, rescue, paint)
}

function outboard(m: Mesh, rescue: boolean, paint: number) {
  const top = rescue ? .927 : .78
  panels(m, [[-2.26, -2.037, .092, -.238, .049], [-2.237, -1.977, .161, .365, .064],
    [-2.32, -1.9, .205, top - .31, .075]], [steel])
  panels(m, [[-2.324, -1.865, .211, top - .324, .062], [-2.37, -1.808, .232, top - .232, .075],
    [-2.366, -1.803, .233, top - .134, .078], [-2.34, -1.82, .224, top - .061, .081],
    [-2.235, -1.861, .181, top, .073]], [steel, paint, cream, steel])
  for (const s of [-1, 1]) m.box(-2.083, s * .178 - .036, .317, .326, .072, .305, steel)
  m.tube([-1.921, -.167, .581], [-1.572, -.343, .633], .032, steel, 6)
  m.tube([-1.572, -.343, .633], [-1.383, -.438, .662], .043, 0x26292a, 6)
}
