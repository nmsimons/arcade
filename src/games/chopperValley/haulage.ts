import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { cab, type CabGear } from './coachwork.ts'
import { panels } from './forms.ts'

const steel = 0x414f54, rubber = 0x282e30, alloy = 0xb5bbb2, ivory = 0xfff1ce

// A common short cab keeps the driver above the leading axle, leaving
// almost five metres for the logs or the depot's insulated freight box.
export function haulBody(m: Mesh, paint: number, freight: boolean, gear?: CabGear) {
  const far = !!gear?.distant
  m.box(-3.405, -.69, .578, 6.742, 1.38, .406, steel)
  panels(m, [[1.282, 3.449, 1.016, 1.06, .116], [1.282, 3.449, 1.016, 1.582, .116],
    [1.298, 3.38, .951, 1.68, .124]], [paint])
  cab(m, 'lorry', [1.323, 3.381, .951, 1.68, .103], [1.43, 3.112, .912, 2.519, .129],
    paint, ivory, [], gear)
  m.box(3.084, -.964, .709, .356, 1.928, .398, paint)
  m.box(3.425, -.621, .88, .058, 1.242, .526, rubber)
  m.box(3.312, -1.037, .609, .176, 2.074, .194, alloy)
  m.box(-3.423, -.954, .353, .143, 1.908, .133, steel)
  if (!far) {
    for (const z of [.969, 1.133, 1.297]) m.box(3.482, -.552, z, .018, 1.104, .043, steel)
    m.box(3.497, -.101, 1.066, .017, .202, .176, alloy)
    m.box(3.471, -.208, .647, .031, .416, .106, ivory)
    m.box(-3.432, -.216, .587, .041, .432, .126, ivory)
    // A stepped sun visor, swept at the same angle as the screen.
    panels(m, [[2.926, 3.278, .951, 2.479, .079], [2.927, 3.231, .946, 2.547, .088]], [ivory])
  }
  for (const side of [-1, 1]) {
    m.box(3.423, side * .791 - .124, .974, .068, .248, .194, ivory)
    m.box(1.392, side * 1.015 - .014, 1.322, 1.916, .028, .138, ivory)
    m.box(-3.466, side * .686 - .127, .563, .071, .254, .187, 0xb32a17)
    m.box(-3.466, side * .686 - .127, .75, .071, .254, .078, 0xf29f24)
    if (far) continue
    m.box(3.425, side * .791 - .124, .891, .064, .248, .075, 0xf4a122)
    m.box(1.611, side * 1.026 - .019, 1.479, .213, .038, .061, rubber)
    m.box(1.307, side * .874 - .137, .607, .559, .274, .463, paint)
    for (let i = 0; i < 2; i++) m.box(1.321, side * .942 - .119, .387 + .234 * i, .548, .238, .069, steel)
    m.box(-3.295, .893 * side - .167, .186, .048, .334, .57, rubber)
    // Folded mudguards over both rear tyres. Leave the gap between the
    // wheels and frame open so the load looks supported, not boxed in.
    m.box(-3.268, .906 * side - .173, 1.027, 2.267, .346, .059, steel)
    m.box(-3.284, .906 * side - .163, .737, .062, .326, .333, steel)
    m.box(-1.056, .906 * side - .163, .737, .062, .326, .333, steel)
    const point = (k: number, r: number, w: number): Point => [
      2.482 + r * Math.cos(k * Math.PI / 8), side * w, .507 + r * Math.sin(k * Math.PI / 8),
    ]
    for (let i = 0; i < 8; i++) {
      const a = point(i, .549, 1.087), b = point(i + 1, .549, 1.087)
      m.quad(a, b, point(i + 1, .634, 1.06), point(i, .634, 1.06), paint)
      m.quad(a, b, point(i + 1, .549, .739), point(i, .549, .739), rubber)
    }
    m.box(-.874, side * .825 - .152, .407, 1.612, .304, .519, alloy)
    for (const x of [-.698, .451]) m.box(x, side * .825 - .163, .395, .082, .326, .54, steel)
  }
  if (freight) boxBody(m, paint, far)
  else loggingBed(m, far)
}

function boxBody(m: Mesh, paint: number, far: boolean) {
  const cream = 0xf5ecd4
  panels(m, [[-3.424, 1.14, 1.05, 1.084, .086], [-3.424, 1.14, 1.05, 3.064, .086],
    [-3.328, 1.05, .964, 3.18, .114]], [cream])
  m.box(-3.427, -1.002, .934, 4.565, 2.004, .153, steel)
  // Deflector connects the high roof of the box to the smaller cab.
  panels(m, [[1.454, 2.806, .777, 2.62, .115], [1.454, 1.841, .714, 2.984, .135]], [ivory])
  for (const side of [-1, 1]) {
    m.box(-3.339, side * 1.05 - .012, 1.33, 4.398, .024, .33, paint)
    m.box(-3.339, side * 1.05 - .012, 1.713, 4.398, .024, .097, 0xf9a528)
    if (far) continue
    // Two full-height rear leaves, their locking bars and grab handles.
    m.box(-3.457, side * .478 - .47, 1.119, .041, .94, 1.913, 0xe1dfce)
    m.box(-3.481, side * .309 - .026, 1.183, .033, .052, 1.772, steel)
    m.box(-3.497, side * .41 - .136, 1.54, .047, .272, .061, steel)
    m.box(-3.445, side * .834 - .09, 3.012, .036, .18, .065, 0xaf3422)
  }
}

function loggingBed(m: Mesh, far: boolean) {
  m.box(1.123, -1.019, .954, .126, 2.038, 1.389, steel)
  for (const x of [-2.819, .397]) {
    m.box(x - .068, -.986, .958, .136, 1.972, .154, steel)
    for (const side of [-1, 1]) m.box(x - .061, side * .994 - .045, 1.076, .122, .09, 1.146, steel)
  }
  for (let i = 0; i < 5; i++) {
    const y = i < 3 ? (i - 1) * .63 : (i - 3.5) * .63
    const z = i < 3 ? 1.424 : 1.968
    const start = [-3.423, -3.337, -3.492, -3.316, -3.451][i]
    m.tube([start, y, z], [1.128, y, z], .314, [0x8f5837, 0x744631, 0x82492a, 0x713c27, 0x945738][i], far ? 6 : 9)
    if (far) continue
    m.tube([start - .014, y, z], [start, y, z], .27, i % 2 ? 0xecc789 : 0xddaa6c, 9)
  }
  // One continuous strap over the stack, tied to each bunk.
  for (const x of [-2.819, .397]) {
    const band = (y: number, z: number, v: number, h: number) =>
      m.quad([x - .046, y, z], [x + .046, y, z], [x + .046, v, h], [x - .046, v, h], 0xf3a634)
    band(-.319, 2.292, .319, 2.292)
    for (const s of [-1, 1]) {
      band(s * .319, 2.292, s * .572, 2.207)
      band(s * .572, 2.207, s * .854, 1.728)
      band(s * .854, 1.728, s * .96, 1.223)
    }
  }
}
