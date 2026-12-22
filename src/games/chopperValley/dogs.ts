import type { Flight, Point } from './flight.ts'
import { form } from './forms.ts'
import { ease } from './gait.ts'
import { Mesh } from './geometry.ts'
import { drawShepherd } from './shepherdPose.ts'
import type { DogPose } from './dogMotion.ts'
import { seatPose, type DogRide } from './dogRide.ts'
import { walkingHeight } from './valley.ts'

const honey = 0xd69749,
  straw = 0xf6c571,
  flax = 0xffdfa0,
  grey = 0xf1e3bc
const ear = 0x9c5c32,
  nose = 0x2e2c32,
  collar = 0xca4e32
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function make() {
  const m = new Mesh()
  m.material = 26
  return m
}
function retriever() {
  const body = make(),
    head = make(),
    paw = make(),
    far = make()
  // A broad rib cage, a tuck at the flank, pale feathering under the neck.
  form(
    body,
    [
      [-0.37, 0, 0, 0.066, 0.093],
      [-0.29, 0, 0.018, 0.14, 0.152],
      [-0.17, 0, 0.018, 0.148, 0.155],
      [-0.052, 0, 0.042, 0.126, 0.137],
      [0.126, 0, 0.004, 0.161, 0.19],
      [0.235, 0, 0.011, 0.164, 0.196],
      [0.341, 0, 0.042, 0.103, 0.126],
    ],
    (i, j) => (j === 5 || j === 6 ? (i > 3 ? flax : straw) : i === 5 ? straw : honey),
    8,
    true,
  )
  form(
    head,
    [
      [-0.085, 0, 0, 0.066, 0.081],
      [0, 0, 0.025, 0.131, 0.131],
      [0.079, 0, 0.021, 0.13, 0.125],
      [0.14, 0, -0.022, 0.098, 0.089],
      [0.218, 0, -0.04, 0.081, 0.066],
      [0.257, 0, -0.039, 0.062, 0.055],
    ],
    (i, j) => (i > 2 ? grey : i === 2 ? flax : j === 5 || j === 6 ? straw : honey),
    8,
    true,
  )
  for (const side of [-1, 1]) {
    form(
      head,
      [
        [-0.029, 0.14 * side, -0.142, 0.047, 0.022],
        [-0.017, 0.139 * side, -0.083, 0.069, 0.033],
        [0.01, 0.115 * side, 0.065, 0.074, 0.04],
        [0.031, 0.091 * side, 0.092, 0.037, 0.026],
      ],
      [ear],
      6,
    )
    head.tube([0.123, 0.083 * side, 0.041], [0.134, 0.09 * side, 0.044], 0.016, nose, 6)
  }
  form(
    head,
    [
      [0.238, 0, -0.015, 0.057, 0.044],
      [0.277, 0, -0.011, 0.045, 0.036],
      [0.287, 0, -0.014, 0.025, 0.021],
    ],
    [nose],
    6,
    true,
  )
  form(
    paw,
    [
      [-0.056, 0, 0.042, 0.039, 0.037],
      [-0.01, 0, 0.05, 0.058, 0.054],
      [0.066, 0, 0.034, 0.054, 0.039],
      [0.093, 0, 0.03, 0.03, 0.022],
    ],
    [straw, flax],
    6,
    true,
  )
  form(
    far,
    [
      [-0.36, 0, 0, 0.09, 0.16],
      [0.2, 0, 0, 0.178, 0.22],
      [0.36, 0, 0.09, 0.123, 0.133],
    ],
    [honey, flax],
    5,
    true,
  )
  return { body, head, paw, far }
}

// The same few sections bend at every joint. Stamp a unit tube along
// the current bone instead of rebuilding and transforming every ring.
const sections = new Map<number, Mesh>()
function link(m: Mesh, a: Point, b: Point, r: number, paint: number, sides: number) {
  const key = paint * 16 + sides
  let section = sections.get(key)
  if (!section) {
    section = make()
    section.tube([0, 0, 0], [0, 0, 1], 1, paint, sides)
    sections.set(key, section)
  }
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2]
  const span = Math.hypot(dx, dy),
    length = Math.hypot(span, dz)
  if (!length) return
  const u = span ? dy / span : 1,
    v = span ? -dx / span : 0
  const parent = m.transform
  m.transform = ([x, y, z]) =>
    parent([
      a[0] + z * dx + r * (u * x - (v * dz * y) / length),
      a[1] + z * dy + r * (v * x + (u * dz * y) / length),
      a[2] + z * dz - (r * span * y) / length,
    ])
  m.stamp(section)
  m.transform = parent
}

let golden: ReturnType<typeof retriever> | undefined
export function dogOnSeat(m: Mesh, f: Flight, r: DogRide) {
  drawDog(m, f, { ...f.pepper!, ...seatPose(r) }, true)
}
export function drawDog(m: Mesh, f: Flight, d: DogPose, pepper = false) {
  if (pepper) return drawShepherd(m, f, d)
  const kit = (golden ??= retriever())
  const start = m.transform,
    material = m.material
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw)
  const place = (x: number, y: number, z: number): Point =>
    start([d.x + c * x - s * y, d.y + s * x + c * y, d.z + z])
  const local = ([x, y, z]: Point) => place(x, y, z)
  const time = f.time,
    walk = ease(d.speed / 1.45),
    nap = d.nap,
    sit = d.sit * (1 - nap)
  const phase = d.stride
  const run = ease((d.speed - 2.8) / 2.2)
  const beat = Math.sin(phase * 2 * Math.PI)
  const bound = walk * ((1 - run) * 0.026 * Math.sin(phase * 4 * Math.PI) + run * 0.072 * beat)
  const grade =
    d.speed > 0.01
      ? Math.max(
          -0.35,
          Math.min(
            0.35,
            walkingHeight(d.x + c * 0.5, d.y + s * 0.5, d.z) - walkingHeight(d.x - c * 0.5, d.y - s * 0.5, d.z),
          ),
        )
      : 0
  const hips = 0.49 + bound - 0.285 * sit - 0.32 * nap - 0.244 * grade - 0.042 * run * beat
  const shoulder =
    0.514 + bound - 0.062 * sit - 0.325 * nap + 0.214 * grade + 0.007 * Math.sin(time * 2.65) + 0.036 * run * beat
  const far = m.pixelsPerMetre < 11
  m.transform = ([x, y, z]) => place(x - 0.062 * sit, y, z + mix(hips, shoulder, (x + 0.24) / 0.46))
  m.stamp(far ? kit.far : kit.body)
  m.transform = local
  m.material = 26
  const glance = (1 - nap) * (1 - walk * 0.75) * d.glance
  const lift = 0.047 + 0.333 * d.gaze + 0.066 * Math.sin(time * 1.84) - 0.15 * walk
  const head: Point = [
    0.307 - 0.105 * sit + 0.074 * nap,
    0.057 * Math.sin(glance),
    shoulder + 0.176 + 0.069 * sit - 0.193 * nap,
  ]
  const neck: Point = [head[0] - 0.034, head[1], head[2] - 0.065]
  link(m, [0.179 - 0.053 * sit, 0, shoulder - 0.01], neck, 0.139, straw, 7)
  if (!far) link(m, [neck[0] - 0.014, neck[1], neck[2] - 0.054], neck, 0.143, collar, 8)
  const pitch = mix(lift, -0.225, nap),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const cg = Math.cos(glance),
    sg = Math.sin(glance)
  const ct = Math.cos(d.tilt),
    st = Math.sin(d.tilt)
  m.transform = ([x, y, z]) => {
    const h = z * ct + y * st,
      b = y * ct - z * st
    const a = x * cp - h * sp
    return place(head[0] + a * cg - b * sg, head[1] + a * sg + b * cg, head[2] + x * sp + h * cp)
  }
  if (far) m.box(-0.084, -0.112, -0.09, 0.301, 0.224, 0.205, straw)
  else m.stamp(kit.head)
  m.transform = local
  const wag = (0.19 + 0.63 * d.interest + 0.23 * walk) * Math.sin(d.tail) * (1 - nap)
  const tail: Point = [-0.306 - 0.058 * sit, 0, hips + 0.068]
  const tip: Point = [
    tail[0] - 0.428 + 0.055 * wag * wag,
    0.327 * wag - 0.083 * sit,
    0.069 + 0.268 * (1 - d.sit) + 0.214 * walk + 0.057 * wag * wag,
  ]
  if (far) link(m, tail, tip, 0.055, honey, 4)
  else {
    const joint: Point = [tail[0] - 0.224, 0.123 * wag, hips - 0.034]
    link(m, tail, joint, 0.073, honey, 6)
    link(m, joint, tip, 0.05, straw, 6)
  }

  const length = 0.996
  for (const side of [-1, 1])
    for (const front of [true, false]) {
      const reach = side === -1 && front ? d.paw : 0
      const step = (phase + mix(side === 1 ? 0.5 : 0, side === 1 ? 0.095 : 0, run) + (front ? 0 : 0.54)) % 1
      const stance = mix(0.59, 0.29, run)
      const swing = ease((step - stance) / (1 - stance))
      const stride = (stance * 0.5 - step + swing) * length
      const up = (0.103 + 0.128 * run) * walk * Math.sin(Math.PI * swing)
      const base = front ? 0.241 : -0.237
      const x = mix(
        base +
          walk * stride +
          (front ? 0.021 : 0.065) * sit +
          (front ? 0.246 : 0.127) * nap +
          d.leap * (front ? 0.107 : -0.122),
        0.453,
        reach,
      )
      const y = side * (0.108 + 0.032 * nap + 0.015 * sit)
      const ground = x * grade
      const foot: Point = [x, y, 0.048 + up + ground + 0.316 * reach + 0.136 * d.leap]
      const root: Point = [base - 0.056 * sit, side * 0.102, front ? shoulder : hips]
      if (far) {
        link(m, root, foot, 0.061, honey, 4)
        continue
      }
      if (front) {
        const elbow: Point = [
          mix(root[0], x, 0.41) - 0.068 - 0.073 * reach,
          side * 0.12,
          root[2] - 0.208 + 0.14 * nap,
        ]
        link(m, root, elbow, 0.077, honey, 6)
        link(m, elbow, foot, 0.045, straw, 6)
      } else {
        const knee: Point = [
          root[0] + 0.123 + 0.061 * d.sit + walk * 0.43 * stride,
          side * (0.125 + 0.025 * d.sit),
          root[2] - 0.174 + 0.121 * d.sit,
        ]
        const hock: Point = [x - 0.114 - 0.087 * d.sit, y, foot[2] + 0.118 - 0.083 * d.sit]
        link(m, root, knee, 0.107, honey, 7)
        link(m, knee, hock, 0.071, honey, 6)
        link(m, hock, foot, 0.044, straw, 6)
      }
      m.transform = ([u, v, h]) => place(x + u, y + v, foot[2] - 0.044 + h)
      m.stamp(kit.paw)
      m.transform = local
    }
  m.material = material
  m.transform = start
}
