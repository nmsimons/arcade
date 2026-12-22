import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { windowCut } from './coachwork.ts'
import { form, panels, shell } from './forms.ts'

const ivory = 0xfff3d1, metal = 0x8f9996, tyre = 0x252c31, blue = 0x344c54

// The high-wing pair on the school apron. The upper surface and span
// agree with the walking fixtures, including at the striped wingtips.
export function highWing(m: Mesh, paint: number) {
  m.material = 27
  const sections = [
    [-4.58, .091, 1.086, 1.362],
    [-3.68, .172, .992, 1.462],
    [-1.305, .562, .788, 1.434],
    [1.194, .576, .771, 1.434],
    [1.843, .493, .87, 1.497],
    [2.134, .447, .958, 1.452],
    [2.229, .372, 1.034, 1.399],
  ].map(([x, w, bottom, top], i) => {
    const z = top - .159
    const lip = i < 4 ? w : w * .776
    return [
      [x, -lip, top], [x, -w, z], [x, -w * .908, bottom + .123],
      [x, -w * .602, bottom], [x, w * .602, bottom],
      [x, w * .908, bottom + .123], [x, w, z], [x, lip, top],
    ] as Point[]
  })
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i]
    for (let j = 0; j < 8; j++) {
      if (i === 3 && j === 7) continue // Open cockpit under the wing.
      const k = (j + 1) % 8
      m.quad(a[j], b[j], b[k], a[k], j === 0 || j === 6 || i > 3 ? paint : ivory)
    }
  }
  for (const i of [0, 6]) {
    const ring = sections[i]
    m.quad(ring[0], ring[1], ring[6], ring[7], paint)
    m.quad(ring[1], ring[2], ring[5], ring[6], paint)
    m.quad(ring[2], ring[3], ring[4], ring[5], paint)
  }

  // Small rear lights and full-height door glazing separated by a
  // substantial centre post where the wing is attached.
  for (const s of [-1, 1]) {
    m.transform = ([x, y, z]) => [x, s * y, z]
    for (const rear of [false, true]) {
      const left = (v: number) => rear ? -1.305 + .605 * v : -.284
      const right = (v: number) => rear ? -.284 : 1.194 - .524 * v
      windowCut(m, m, (u, v) => {
        const x = left(v) + u * (right(v) - left(v))
        return [x, .562 + .014 * (x + 1.305) / 2.499 - v * .079, 1.434 + .661 * v]
      }, ivory, .062, .957, .047, .918, .048, .087, .032)
    }
    m.box(-.206, .563, 1.189, .155, .029, .041, metal)
    m.box(.007, .554, .669, .371, .224, .052, blue)
    m.tube([.251, .422, .825], [.253, .655, .698], .038, metal, 5)
    m.tube([.456, .477, .887], [.168, 3.28, 2.124], .053, ivory, 6)
    m.tube([.456, .477, .887], [.421, .743, 1.005], .064, paint, 6)
    m.tube([-.231, .342, .875], [-.43, 1.158, .269], .069, metal, 6)
    m.tube([-.33, .713, .581], [-.412, 1.106, .305], .086, ivory, 6)
    wheel(m, -.43, 1.155, .27)
    wing(m, paint)
    m.box(2.189, .173, 1.191, .049, .159, .101, tyre)
    m.box(2.231, .173, 1.293, .023, .159, .018, ivory)
    m.tube([1.76, .291, .916], [1.671, .339, .722], .047, blue, 6)
  }
  m.transform = p => p
  for (const back of [false, true]) {
    windowCut(m, m, (u, v) => [back ? -1.305 + .605 * v : 1.194 - .524 * v,
      (u * 2 - 1) * ((back ? .562 : .576) - v * (back ? .0756 : .0819)), 1.434 + v * .661],
      ivory, .047, .953, back ? .145 : .063, .906, .056, .072)
  }
  // Two empty seats and the glare shield are visible through the panes.
  m.box(2.205, -.144, 1.068, .04, .288, .047, tyre)
  m.box(-1.286, -.443, .819, 2.38, .886, .055, blue)
  m.box(.828, -.461, 1.174, .31, .922, .267, tyre)
  for (const y of [-.253, .253]) {
    m.box(-.063, y - .155, .862, .342, .31, .182, blue)
    m.box(-.108, y - .209, 1.02, .436, .418, .134, 0x9d643d)
    m.box(-.164, y - .206, 1.065, .139, .412, .568, 0x9d643d)
    m.box(-.177, y - .141, 1.598, .126, .282, .156, 0xb78652)
  }
  m.box(-1.012, -.407, .874, .45, .814, .29, 0xa9774b)
  m.box(-1.082, -.391, 1.063, .122, .782, .461, 0x9d643d)
  panels(m, [[-4.59, -3.32, .084, 1.344, .039], [-4.587, -3.944, .059, 2.132, .035],
    [-4.581, -4.04, .054, 2.264, .035], [-4.58, -4.19, .047, 2.48, .032]], [paint, ivory, paint])
  m.tube([1.627, 0, 1.004], [1.78, 0, .22], .042, metal)
  m.tube([1.627, 0, 1.004], [1.718, 0, .543], .069, ivory)
  wheel(m, 1.78, 0, .22)
  propeller(m, paint)
}

function wheel(m: Mesh, x: number, y: number, r: number) {
  const axle = (d: number): Point => [x, y + d, r]
  m.tube(axle(-.086), axle(.086), r, tyre, 12)
  for (const s of [-1, 1]) {
    m.tube(axle(s * .074), axle(s * .1), r * .88, tyre, 12)
    m.tube(axle(s * .098), axle(s * .108), r * .56, ivory, 10)
    m.tube(axle(s * .108), axle(s * .127), r * .24, blue, 8)
  }
}

function wing(m: Mesh, paint: number) {
  // Round leading edge, thinning trailing edge. The stripes are part
  // of the shell, with no overlapping decals for the camera to fight.
  const spans = [
    [0, -.83, .83], [2.876, -.83, .83], [4.053, -.741, .816],
    [4.182, -.729, .814], [4.551, -.69, .808], [4.949, -.652, .806],
    [5.137, -.578, .738], [5.26, -.399, .606],
  ]
  const rings = spans.map(([y, a, b], i) => [
    [a, y, 2.113], [a + .516, y, 2.196], [b - .227, y, i === 7 ? 2.189 : 2.23],
    [b - .032, y, 2.178], [b, y, 2.118], [b - .064, y, 2.061], [a + .384, y, 2.057], [a, y, 2.085],
  ] as Point[])
  shell(m, rings, (i) => i === 2 || i === 4 ? paint : ivory)
  shell(m, [[0, -4.624, -3.662], [1.46, -4.593, -3.69], [1.82, -4.471, -3.946]]
    .map(([y, a, b]) => [[a, y, 1.408], [b - .145, y, 1.49], [b, y, 1.424], [b - .093, y, 1.373],
      [a, y, 1.367]] as Point[]), () => ivory)
}

function propeller(m: Mesh, paint: number) {
  for (const s of [-1, 1]) {
    const blade = [[.113, .034], [.331, .081], [.93, .062], [1.048, .045]]
      .map(([r, w]) => [[0, -w], [-.028, 0], [0, w], [.026, 0]].map(([d, h]): Point =>
        [2.308 + d + h * .23, s * (r * .801 - h * .599), 1.23 + s * (r * .599 + h * .801)]))
    shell(m, blade, i => i === 2 ? 0xffbd28 : tyre)
  }
  form(m, [[2.215, 0, 1.23, .175, .175], [2.359, 0, 1.23, .181, .181],
    [2.473, 0, 1.23, .102, .102], [2.52, 0, 1.23, .038, .038]], [paint, ivory], 10, true)
}
