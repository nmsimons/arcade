import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { panels, type Deck } from './forms.ts'

const tint = 0x426374

// A pane let into a painted frame with clipped corners. Stamp the glass
// after the opposite doors and pillars, including when a door is moving.
export function windowCut(
  m: Mesh, glass: Mesh, project: (u: number, v: number) => Point, frame: number,
  left: number, right: number, bottom: number, top: number, dx: number, dy: number, depth = 0,
) {
  const outer = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => project(u, v))
  const pane = [
    [left + dx, bottom], [right - dx, bottom], [right, bottom + dy], [right, top - dy],
    [right - dx, top], [left + dx, top], [left, top - dy], [left, bottom + dy],
  ].map(([u, v]) => project(u, v))
  const inset = (p: Point, d: number): Point => [p[0], p[1] - d, p[2]]
  function skin(corners: Point[], edge: Point[]) {
    for (let i = 0; i < 4; i++) {
      const corner = corners[i]
      m.quad(corner, corners[(i + 1) % 4], edge[2 * i + 1], edge[2 * i], frame)
      m.vertex(corner, frame)
      m.vertex(edge[2 * i], frame)
      m.vertex(edge[(2 * i + 7) % 8], frame)
    }
  }
  skin(outer, pane)
  if (depth) {
    // Return the paint around the aperture and down the exposed ends of
    // the rail. A single pane sits inside the rebate, clear of both faces.
    const inside = outer.map(p => inset(p, depth)), lip = pane.map(p => inset(p, depth))
    skin(inside, lip)
    for (const i of [1, 2, 3]) {
      const j = (i + 1) % 4
      m.quad(outer[i], outer[j], inside[j], inside[i], frame)
    }
    for (let i = 0; i < pane.length; i++) {
      const j = (i + 1) % pane.length
      m.quad(pane[i], pane[j], lip[j], lip[i], frame)
    }
  }
  const material = glass.material
  glass.material = 6
  const surface = depth ? pane.map(p => inset(p, depth * .4)) : pane
  for (let i = 2; i < pane.length; i++) {
    glass.vertex(surface[0], tint)
    glass.vertex(surface[i - 1], tint)
    glass.vertex(surface[i], tint)
  }
  glass.material = material
}

export type CabStyle = 'compact' | 'saloon' | 'wagon' | 'utility' | 'coach' | 'rescue' | 'lorry'
export type DriverSeat = {
  x: number
  y: number
  hips: number
  floor: number
  wheel: (angle: number, r?: number) => Point
}
export type CabGear = { distant: boolean; seat?: DriverSeat }
// Seats, floor, dash and wheel stay fixed when the shell and glazing are cut into doors.
export const cabinMaterial = 0
const rubber = 0x293238, cloth = 0x435558

// The bases of the glass, pillars and roof share the same eight stations.
// A split is the centre of a pillar, measured along the vehicle.
export function cab(
  m: Mesh, kind: CabStyle, base: Deck, top: Deck, paint: number, roof: number,
  splits: number[], gear?: CabGear,
) {
  const far = gear?.distant
  const [a, b, w, z, corner] = top
  const [tail, nose, width, belt, radius] = base
  const long = kind === 'coach', utility = kind === 'utility'
  const heavy = long || kind === 'lorry' || kind === 'rescue'
  const material = m.material
  const place = m.transform
  if (far) {
    // A single opaque, sky-coloured face stands in for the seats seen
    // through the glass. Keep the frame width when the real panes resolve.
    panels(m, [base, top], [0x455762], paint)
    for (const s of [-1, 1]) {
      for (const x of splits)
        m.quad([x - .052, s * (width + .007), belt], [x + .052, s * (width + .007), belt],
          [x + .052, s * (w + .007), z], [x - .052, s * (w + .007), z], paint)
    }
  } else {
    const step = (l: number, r: number, t: number) => l + (r - l) * t
    for (const s of [-1, 1]) {
      m.transform = ([x, y, h]) => place([x, s * y, h])
      const uprights = long && s === 1 ? [...splits, nose - .4] : splits
      const lo = [tail + radius, ...uprights, nose - radius]
      const hi = [a + corner, ...uprights, b - corner]
      for (let i = 1; i < lo.length; i++) {
        const span = .5 * (lo[i] + hi[i] - lo[i - 1] - hi[i - 1])
        const entrance = long && s === 1 && i >= lo.length - 2
        const reveal = Math.min(.13, (entrance ? .034 : long ? .059 : .044) / span)
        windowCut(m, m, (u, v) => [
          step(step(lo[i - 1], lo[i], u), step(hi[i - 1], hi[i], u), v),
          step(width, w, v), step(belt, z, v),
        ], paint, reveal, 1 - reveal, long ? .052 : .078, .932,
        Math.min(.06, .036 / span), long ? .04 : .068, long && !entrance ? 0 : .032)
      }
      for (const end of [-1, 1]) {
        const x = end > 0 ? nose : tail, t = end > 0 ? b : a
        m.quad([x, width - radius, belt], [x - end * radius, width, belt],
          [t - end * corner, w, z], [t, w - corner, z], paint)
      }
    }
    m.transform = place
    for (const end of [-1, 1]) {
      const back = end < 0
      const project = (u: number, v: number): Point => [
        step(back ? tail : nose, back ? a : b, v),
        (2 * u - 1) * step(width - radius, w - corner, v), step(belt, z, v),
      ]
      // No rear glazing into an equipment box or load headboard.
      if (back && (kind === 'rescue' || kind === 'lorry'))
        m.quad(project(0, 0), project(1, 0), project(1, 1), project(0, 1), paint)
      else windowCut(m, m, project, paint, .032, .968, back && utility ? .135 : .072,
        long && !back ? .828 : .93, .026, .072)
    }
    if (!utility) {
      const seat = cabinSeats(m, kind, base, top)
      if (gear) gear.seat = seat
    }
  }
  m.material = material
  panels(m, [
    [a - .038, b + .046, w + .037, z, corner],
    [a - .024, b + .03, w + .025, z + .049, corner + .01],
    [a + .088, b - .075, w - .089, z + .109, corner + .022],
  ], [roof])
  if (far) return

  for (const side of [-1, 1]) {
    const x = utility ? .701 : long ? nose + .016 : heavy ? b - .112 : .668
    const y = (width + (heavy ? .27 : .178)) * side
    const h = belt + (heavy ? .273 : .146)
    const size = heavy ? .174 : utility ? .119 : .078
    // Cantilever the mirror off its door so there is air behind it.
    m.tube([x + (long ? -.021 : .013), side * (width - (long ? .16 : .014)), belt + .041],
      [x - .024, y, h - size * .65], heavy ? .027 : .022, rubber, 4)
    m.box(x - .061, y - .087, h - size, .085, .174, 2 * size, heavy || utility ? rubber : paint)
    m.box(x - .066, y - .071, h - size + .014, .008, .142, 2 * size - .028, 0x8aa1a4)
  }
}

function cabinSeats(m: Mesh, kind: CabStyle, base: Deck, top: Deck): DriverSeat {
  const [tail, nose, width, belt] = base
  const [, , w, z] = top
  const coach = kind === 'coach'
  const low = kind === 'saloon' || kind === 'wagon' || kind === 'compact'
  const x = low ? .025 : nose - (coach ? .93 : 1.112)
  const y = coach ? -.584 : -.5 * w
  // Leave room for a helmet above the seat. High cabs need a raised
  // floor, pedals and column as well as a longer seat back.
  const hips = coach ? 1.428 : z - .912
  const floor = Math.max(.293, hips - (low ? .321 : .467))
  const hub = hips + (low ? .406 : .326)
  const dash = Math.max(belt + .027, hub - .091)
  const trim = kind === 'wagon' ? 0x725541 : kind === 'compact' ? 0x6a4640 : cloth
  m.material = cabinMaterial
  m.box(tail + .131, -width + .086, floor - .041, nose - tail - .26, width * 2 - .172, .041, rubber)
  const inset = .072 + Math.max(0, dash - belt) * (nose - top[1]) / (z - belt)
  m.box(x + .477, -width + .163, dash - .195, nose - inset - x - .477, 2 * width - .326, .195, rubber)
  const spacing = coach ? 1.2 : .757
  const rows = coach ? 6 : low ? 2 : 1
  const cushion = hips - .083
  for (let i = 0; i < rows; i++) {
    const seat = x - spacing * i
    for (const side of [-1, 1]) {
      if (coach && i === 0 && side < 0) continue
      const centre = y * side, r = coach && i ? .31 : .232
      m.box(seat - .173, centre - r, cushion - .108, .452, 2 * r, .108, trim)
      m.box(seat - .267, centre - r, floor, .123, 2 * r, hips + .427 - floor, trim)
      if (!coach) m.box(seat - .282, centre - .14, hips + .427, .127, .28, .145, trim)
    }
  }

  // Hands and rim use exactly the same inclined plane. A narrow spoke
  // runs through the hub so it also reads through the passenger window.
  const wheel = (t: number, r = .165): Point => [
    x + .407 + Math.sin(t) * r * .35, y + r * Math.cos(t), hub + Math.sin(t) * r * .935,
  ]
  m.tube([x + .6, y, dash - .161], wheel(0, 0), .052, rubber, 5)
  m.tube(wheel(0), wheel(Math.PI), .021, rubber, 5)
  for (let i = 0; i < 10; i++) {
    const l = Math.PI * i / 5, r = l + Math.PI / 5
    m.quad(wheel(l), wheel(r), wheel(r, .139), wheel(l, .139), rubber)
  }
  return { x, y, hips, floor, wheel }
}

// The right-hand front bay is a pair of glazed folding leaves. Its
// uprights and the wheel arch stop short of the step well.
export function coach(m: Mesh, base: Deck, l: number, gear?: CabGear) {
  const far = gear?.distant
  const cream = 0xffedc5, enamel = 0x235858, alloy = 0xbeb9a5
  const rear = base[0] + base[4]
  const posts = Array.from({ length: 6 }, (_, i) => rear + (l - 1.064 - rear) * (i + 1) / 6)
  const roof: Deck = [-l + .193, l - .316, 1.036, 2.841, .173]
  cab(m, 'coach', base, roof, cream, cream, posts, gear)
  for (const s of [-1, 1]) {
    m.box(-l + .133, s * 1.152 - .013, 1.099, 2 * l - .266, .026, .154, enamel)
    m.box(s * l - .013, -1.022, 1.099, .026, 2.044, .154, enamel)
    for (const side of [-1, 1])
      m.quad([s * (l - .13), side * 1.165, 1.099], [s * l, side * 1.035, 1.099],
        [s * l, side * 1.035, 1.253], [s * (l - .13), side * 1.165, 1.253], enamel)
    if (!far) {
      m.box(-l + .137, s * 1.152 - .014, 1.253, 2 * l - .274, .028, .041, cream)
      m.box(l + .011, s * .843 - .098, .98, .033, .196, .078, 0xf48719)
    }
  }
  // Broad front glass, a centre rail and a recessed destination blind.
  m.quad([base[1] + .001, -.038, base[3]], [base[1] + .001, .038, base[3]],
    [roof[1] + .001, .038, roof[3]], [roof[1] + .001, -.038, roof[3]], cream)
  m.box(l - .316, -.647, 2.614, .06, 1.294, .179, enamel)
  if (far) return
  for (const s of [-1, 1]) {
    m.box(l - .274, s * .734 - .061, 2.644, .041, .122, .074, 0xf9941c)
    m.box(-l + .167, s * .726 - .064, 2.762, .051, .128, .058, 0xb7341e)
    const x = l - .66 + s * .192
    m.box(x - .185, 1.15, .473, .37, .021, .84, cream)
    m.box(x - .183, 1.17, .515, .366, .017, .112, enamel)
    m.box(x - .171, 1.168, .66, .342, .017, .032, alloy)
    m.box(x - s * .134 - .014, 1.069, 1.374, .028, .026, .852, alloy)
  }
  // The low service hatch lets the engine breathe underneath the rear window.
  m.box(-l - .024, -.563, .704, .041, 1.126, .354, enamel)
  for (const z of [.772, .872, .972]) m.box(-l - .042, -.533, z, .027, 1.066, .031, alloy)
  for (const x of [-2.151, 1.294]) {
    panels(m, [[x - .622, x + .622, .609, 2.94, .081], [x - .571, x + .571, .576, 3.047, .1],
      [x - .532, x + .363, .471, 3.161, .107]], [alloy, cream])
    for (const y of [-.238, .238]) m.box(x - .494, y - .186, 3.159, .785, .372, .012, 0x627274)
  }
  // Two recessed treads under the entrance and a continuous parcel shelf.
  for (let i = 0; i < 2; i++)
    m.box(l - 1.048, .652 - i * .235, .496 + .238 * i, .737, .246, .07, alloy)
  for (const s of [-1, 1])
    m.box(-l + .477, s * .826 - .182, 2.507, 2 * l - 1.967, .364, .05, 0xa98d67)
}
