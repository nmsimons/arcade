// Two-seat school airframe. The front hinge and latch line up with the
// shared boarding pose, even though the canopy curves down to the sill.
import { lettering } from './lettering.ts'
import { trainer } from './aircraft.ts'
import { outfitCabin } from './cabin.ts'
import type { Leaf } from './doors.ts'
import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'

const { tail, paint: orange } = trainer
const white = 0xfffdf5,
  black = 0x171e24,
  steel = 0x778186
type Builder = new () => Mesh
const side = (x: number, z: number, d = 0): Point => [x, 1 - 0.082 * z + d, z]
const post = (z: number) => side(1.23 - (0.32 * (z + 0.4)) / 1.12, z)

function door(MeshType: Builder, right: boolean): Leaf {
  const panel = new MeshType()
  panel.material = 5
  const rim = [
    side(0.025, -0.61),
    side(1.23, -0.61),
    post(-0.4),
    post(0.64),
    post(0.72),
    side(0.19, 0.72),
    side(0.025, 0.62),
    side(0.025, -0.14),
  ]
  const pane = [
    side(0.17, -0.195),
    side(1.08, -0.519),
    side(1.172, -0.389),
    side(0.883, 0.589),
    side(0.81, 0.662),
    side(0.213, 0.662),
    side(0.089, 0.575),
    side(0.089, -0.128),
  ]
  for (const p of [rim[6], rim[5], side(0.025, 0.72)]) panel.vertex(p, white)
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length
    const inner = ([x, y, z]: Point): Point => [x, y - 0.038, z]
    panel.quad(rim[i], rim[j], pane[j], pane[i], i === 0 || i === 7 ? orange : white)
    panel.quad(rim[i], rim[j], inner(rim[j]), inner(rim[i]), i === 0 ? orange : white)
    panel.quad(inner(rim[i]), inner(rim[j]), inner(pane[j]), inner(pane[i]), 0xbbb9a6)
    panel.quad(pane[i], pane[j], inner(pane[j]), inner(pane[i]), white)
  }
  panel.quad(
    side(0.025, -0.155, 0.005),
    side(1.23, -0.585, 0.005),
    side(1.23, -0.559, 0.005),
    side(0.025, -0.129, 0.005),
    white,
  )
  panel.box(0.092, 1.01, -0.26, 0.19, 0.065, 0.043, black)
  panel.box(0.092, 0.929, -0.303, 0.194, 0.063, 0.049, black)
  panel.material = 6
  for (let i = 2; i < pane.length; i++)
    for (const [x, y, z] of [pane[0], pane[i - 1], pane[i]]) panel.vertex([x, y - .014, z], 0x467591)
  return {
    face: right ? 'right' : 'left',
    motion: 'hinge',
    start: 0.025,
    end: 1.23,
    bottom: -0.61,
    top: 0.72,
    outside: 1.022,
    inside: 0.61,
    panel,
  }
}

function canopy(m: Mesh, glass: Mesh) {
  // Each horizontal arc starts at the side post and runs to the centre
  // mullion. Continue the same curves below the glass for the black chin.
  const rows: [Point, number, number][] = [
    [post(0.72), 1.19, 0.823],
    [post(0.6), 1.49, 0.729],
    [post(0.38), 1.769, 0.515],
    [post(0.12), 1.968, 0.24],
    [post(-0.16), 2.072, -0.047],
    [post(-0.4), trainer.nose, -0.356],
    [side(1.23, -0.61), 2.04, -0.593],
    [[1.23, 0.823, -0.772], 1.838, -0.755],
    [[1.23, 0.545, -0.842], 1.527, -0.842],
  ]
  const arcs = rows.map(([[x, y, z], u, h]) =>
    Array.from({ length: 7 }, (_, j): Point => {
      const a = (j * Math.PI) / 12
      return [x + (u - x) * Math.sin(a), y * Math.cos(a), z + (h - z) * Math.sin(a)]
    }),
  )
  for (const s of [-1, 1]) {
    m.transform = glass.transform = ([x, y, z]) => [x, y * s, z]
    for (let i = 1; i < arcs.length; i++) {
      const a = arcs[i - 1],
        b = arcs[i]
      const mesh = i <= 5 ? glass : m
      for (let j = 0; j < 6; j++) {
        const colour = i <= 5 ? (j < 2 ? 0x346488 : i < 3 ? 0x709bb1 : 0x507e9d) : j === 0 ? orange : black
        mesh.quad(a[j], b[j], b[j + 1], a[j + 1], colour)
      }
      if (s === 1 && i <= 5) m.tube(a[6], b[6], 0.018, black, 5)
    }
    for (let j = 0; j < 6; j++) {
      m.tube(arcs[5][j], arcs[5][j + 1], 0.019, white, 5)
      m.tube(arcs[0][j], arcs[0][j + 1], 0.018, white, 5)
      const roof = (j: number): Point => [-0.23, arcs[0][j][1], arcs[0][j][2]]
      m.quad(roof(j), arcs[0][j], arcs[0][j + 1], roof(j + 1), white)
      const rearRoof = (j: number): Point => [-0.81, 0.605 * Math.cos((j * Math.PI) / 12), 0.616]
      m.quad(roof(j), roof(j + 1), rearRoof(j + 1), rearRoof(j), white)
      for (const p of [[1.23, 0, -0.842] as Point, arcs[8][j], arcs[8][j + 1]]) m.vertex(p, orange)
    }
    const rear = side(-0.23, -0.61)
    m.quad(rear, side(1.23, -0.61), arcs[7][0], [-0.23, 0.813, -0.772], orange)
    m.quad([-0.23, 0.813, -0.772], arcs[7][0], arcs[8][0], [-0.23, 0.545, -0.842], orange)
    m.quad([-0.23, 0.545, -0.842], arcs[8][0], [1.23, 0, -0.842], [-0.23, 0, -0.842], orange)
    // A sloping fire wall behind the two seats, with the fuel tank high
    // above an open engine cradle.
    const aft: Point = [-0.81, 0.605, 0.616],
      corner: Point = [-0.81, 0.67, 0.139]
    m.quad(side(-0.23, 0.72), side(0.025, 0.72), side(0.025, -0.129), side(-0.23, 0.012), white)
    m.quad(side(-0.23, 0.012), side(0.025, -0.129), side(0.025, -0.61), rear, orange)
    m.quad(side(-0.23, 0.012), side(-0.23, 0.72), aft, corner, white)
    m.quad(side(-0.23, 0.012), corner, [-0.29, 0.75, -0.73], rear, orange)
    m.quad(corner, aft, [-0.81, 0, 0.616], [-0.81, 0, 0.139], white)
    m.quad(corner, [-0.81, 0, 0.139], [-0.29, 0, -0.73], [-0.29, 0.75, -0.73], black)
    m.quad(rear, [-0.29, 0.75, -0.73], [-0.23, 0, -0.842], [-0.23, 0.813, -0.772], orange)
    m.quad([-0.29, 0.75, -0.73], [-0.29, 0, -0.73], [-0.23, 0, -0.842], [-0.23, 0.545, -0.842], orange)
    // A small rising sun and two wings on the cheek of the cabin.
    const badge = (x: number, z: number) => side(x, z, 0.008)
    for (let i = 0; i < 12; i++) {
      const ray = (a: number) =>
        badge(-0.108 + 0.096 * Math.cos((a * Math.PI) / 6), 0.391 + 0.096 * Math.sin((a * Math.PI) / 6))
      for (const p of [ray(i), ray(i + 1), badge(-0.108, 0.391)]) m.vertex(p, orange)
    }
    for (const wing of [-1, 1]) {
      const tip = -0.108 + wing * 0.124
      for (const p of [side(-0.108, 0.324, 0.016), side(tip, 0.45, 0.016), side(-0.108, 0.384, 0.016)])
        m.vertex(p, black)
    }
    // Bent runners and a narrow boarding step below the door.
    m.tube([-1.44, 0.99, -1.403], [1.61, 0.99, -1.403], 0.047, black)
    m.tube([1.61, 0.99, -1.403], [1.852, 0.99, -1.352], 0.047, black)
    m.tube([1.852, 0.99, -1.352], [2.019, 0.99, -1.236], 0.047, black)
    for (const x of [-0.695, 0.932]) m.tube([x * 0.88, 0.561, -0.709], [x, 0.99, -1.403], 0.042, black, 6)
    m.box(-0.724, 1, -1.046, 1.257, 0.224, 0.052, black)
    for (const x of [-0.625, 0.468]) m.tube([x, 0.99, -1.384], [x, 1.108, -1.029], 0.029, steel, 5)
  }
  m.transform = glass.transform = (p) => p
  m.tube([trainer.filler, -0.923, -0.205], [trainer.filler, -0.997, -0.205], 0.076, black)
  m.tube([trainer.filler, -0.997, -0.205], [trainer.filler, -1.004, -0.205], 0.054, steel)
}

function engine(m: Mesh) {
  // Bare, braced engine bay and finned cylinder heads.
  m.box(-1.072, -0.355, -0.651, 0.813, 0.71, 0.852, 0x31373b)
  m.tube([-0.992, 0, -0.273], [trainer.aft, 0, -0.273], 0.414, black, 12)
  m.tube([trainer.aft, 0, -0.273], [trainer.aft - 0.031, 0, -0.273], 0.289, 0x44494c, 12)
  for (const s of [-1, 1]) {
    m.transform = ([x, y, z]) => [x, y * s, z]
    for (const x of [-0.905, -0.604]) {
      m.tube([x, 0.312, -0.219], [x, 0.619, -0.219], 0.136, 0x635f56)
      for (let j = 0; j < 3; j++)
        m.tube([x, 0.467 + j * 0.043, -0.219], [x, 0.48 + j * 0.043, -0.219], 0.144, steel, 6)
      m.tube([x, 0.619, -0.219], [x, 0.671, -0.219], 0.105, black, 6)
      m.tube([x, 0.515, -0.228], [x - 0.086, 0.497, -0.557], 0.049, 0xb88c65, 6)
    }
    m.tube([-0.28, 0.55, -0.734], [-1.005, 0.493, -0.734], 0.051, black)
    m.tube([-1.005, 0.493, -0.734], [-0.75, 0.576, 0.167], 0.039, black)
    m.tube([-0.457, 0.725, -0.189], [-1.005, 0.493, -0.734], 0.032, black)
    m.tube([-0.813, 0.496, -0.52], [-1.245, 0.426, -0.595], 0.068, steel, 6)
    m.tube([-1.245, 0.426, -0.595], [-1.258, 0.424, -0.598], 0.048, black, 6)
  }
  m.transform = (p) => p
  // Tall orange mast fairing with a black articulated rotor head.
  m.cone(0, 0, 0.742, 0.364, 0.209, 0.681, orange, 10, 0.7)
  m.cone(0, 0, 1.422, 0.093, 0.093, 0.228, steel)
  m.cone(0, 0, 1.451, 0.164, 0.118, 0.063, black)
  m.cone(0, 0, 1.577, 0.195, 0.201, 0.128, black)
  m.cone(0, 0, 1.705, 0.101, 0.08, 0.045, steel)
  m.tube([-0.68, 0, 0.595], [-0.941, 0, 1.065], 0.015, white, 5)
}

function boom(m: Mesh) {
  const point = (x: number, j: number): Point => {
    const a = (j * Math.PI) / 6,
      t = (x - tail) / (-0.735 - tail),
      r = 0.083 + 0.12 * t
    return [x, r * Math.cos(a), 0.62 - 0.232 * t + r * Math.sin(a)]
  }
  for (let j = 0; j < 12; j++) {
    const colour = j === 6 || j === 11 ? orange : j > 6 ? 0xc03a1b : white
    m.quad(point(tail - 0.18, j), point(-0.735, j), point(-0.735, j + 1), point(tail - 0.18, j + 1), colour)
    for (const p of [point(tail - 0.18, j), point(tail - 0.18, j + 1), [tail - 0.18, 0, 0.62] as Point])
      m.vertex(p, white)
  }
  // White vertical fin with an orange leading edge. A little tail guard
  // protects the striped two-blade rotor on a nose-high landing.
  for (const s of [-1, 1]) {
    m.transform = ([x, y, z]) => [x, y * s, z]
    m.quad(
      [tail - 0.29, 0.034, -0.028],
      [tail - 0.11, 0.034, -0.028],
      [tail - 0.055, 0.034, 1.21],
      [tail - 0.295, 0.034, 1.21],
      white,
    )
    m.quad(
      [tail - 0.11, 0.034, -0.028],
      [tail - 0.063, 0.034, -0.028],
      [tail + 0.033, 0.034, 1.21],
      [tail - 0.055, 0.034, 1.21],
      orange,
    )
    m.transform = ([x, , z]) => [tail - 0.174 - s * x, s * 0.039, z]
    lettering(m, '01', 0, 0, 1.019, 0.023, black)
    // The registration follows the angle and the taper of the boom.
    m.transform = ([u, , z]) => {
      const x = -1.598 - s * u,
        t = (x - tail) / (-0.735 - tail),
        r = 0.083 + 0.12 * t
      return [x, s * (r + 0.011 - 0.28 * z), 0.62 - 0.232 * t + z]
    }
    lettering(m, 'KF01', 0, 0, 0.001, 0.026, black)
    const ridge = [
      0.002, 0.015, 0.072, 0.037, 0.097, 0.067, 0.021, 0.039, 0.007, 0.009, 0.047, 0.039, 0.068, 0.018, 0.005,
    ]
    m.transform = ([x, , z]) => {
      const t = (x - tail) / (-0.735 - tail)
      return [x, s * (0.088 + 0.12 * t - 0.23 * z), 0.62 - 0.232 * t + z]
    }
    for (let i = 1; i < ridge.length; i++) {
      const x = -2 - i * 0.158
      m.quad([x, 0, -0.004], [x + 0.158, 0, -0.004], [x + 0.158, 0, ridge[i - 1]], [x, 0, ridge[i]], orange)
    }
  }
  m.transform = (p) => p
  m.tube([tail - 0.29, 0, -0.028], [tail - 0.295, 0, 1.21], 0.035, white, 4)
  m.tube([tail - 0.063, 0, -0.028], [tail + 0.033, 0, 1.21], 0.035, orange, 4)
  m.quad(
    [tail - 0.155, 0, 0.558],
    [tail + 0.133, 0, 0.558],
    [tail + 0.21, -0.808, 0.592],
    [tail - 0.05, -0.808, 0.592],
    white,
  )
  m.tube([tail - 0.163, 0, -0.02], [tail - 0.365, 0, -0.141], 0.021, steel, 5)
  m.tube([tail, -0.096, 0.62], [tail, 0.28, 0.62], 0.087, black)
}

export function finch(MeshType: Builder) {
  const body = new MeshType(),
    glass = new MeshType()
  body.material = 5
  glass.material = 6
  canopy(body, glass)
  engine(body)
  boom(body)
  return outfitCabin(MeshType, body, [door(MeshType, true), door(MeshType, false)], glass, -0.196, false)
}
