import { inFrame, localScale } from './visibility.ts'
import type { Flight, Point } from './flight.ts'
import type { View } from './view.ts'
import { type CattlePose, strideLength } from './wildlife.ts'
import type { Mesh } from './geometry.ts'
import { form } from './forms.ts'

const milk = 0xffedcf,
  hoof = 0x2a2221

const shoulder = 0.38, poll = 0.87, neckLength = poll - shoulder

export function cattleModels(MeshType: new () => Mesh) {
  return Array.from({ length: 6 }, (_, pattern) => {
    const body = new MeshType(),
      neck = new MeshType(),
      head = new MeshType(),
      tail = new MeshType()
    const hide = [0x402c23, 0x944828, 0x773920, 0x3c3430, 0x3c322c, 0xaa5733][pattern]
    const pied = pattern === 0 || pattern === 3
    const blaze = pattern === 4 || pattern === 0 ? hide : milk
    let m = body
    // High pin bones, hollow behind the shoulder and a low, full barrel.
    form(
      m,
      [
        [-0.94, 0, 1.08, 0.16, 0.23],
        [-0.77, 0, 1, 0.345, 0.42],
        [-0.49, 0, 0.98, 0.37, 0.421],
        [-0.28, 0, 0.943, 0.385, 0.441],
        [0.09, 0, 0.935, 0.39, 0.451],
        [0.36, 0, 0.978, 0.341, 0.426],
        [0.59, 0, 1, 0.28, 0.35],
        [0.67, 0, 1.04, 0.18, 0.23],
      ],
      (band, face) => {
        if (pattern === 3 && (band === 2 || band === 3)) return milk
        if (pied && ((band === 1 && face >= 3) || (band === 4 && face <= 2) || face === 6)) return milk
        if (pattern === 1 && face >= 4 && band > 0 && band < 5) return milk
        return hide
      },
      8,
      true,
    )
    const sock = pied || pattern === 2 ? milk : hide
    m = neck
    form(
      m,
      [
        [0.34, 0, 1.11, 0.234, 0.26],
        [0.605, 0, 1.09, 0.259, 0.252],
        [poll, 0, 1.035, 0.16, 0.176],
      ],
      [hide],
      6,
      true,
    )
    // Build perpendicular to the bridge of the nose, from poll to lip.
    // The jaw hangs below the cheeks and the nose widens again at the end.
    m = head
    form(
      m,
      [
        [-0.11, 0, 0.05, 0.12, 0.13],
        [0.015, 0, 0.044, 0.196, 0.216],
        [0.153, 0, 0, 0.224, 0.238],
        [0.272, 0, -0.026, 0.19, 0.205],
        [0.445, 0, -0.018, 0.137, 0.143],
        [0.515, 0, -0.014, 0.16, 0.14],
        [0.584, 0, 0.002, 0.158, 0.113],
        [0.632, 0, 0.021, 0.108, 0.07],
      ],
      [blaze, blaze, blaze, blaze, blaze, 0x845448, 0x70463e],
      10,
      true,
    )
    for (const side of [-1, 1]) {
      form(
        m,
        [
          [-0.105, side * 0.414, 0.13, 0.026, 0.032],
          [-0.026, side * 0.315, 0.108, 0.102, 0.087],
          [0.051, side * 0.164, 0.091, 0.042, 0.049],
        ],
        [hide],
        5,
        true,
      )
      // Set the eyes into the brow, above the widest part of each cheek.
      form(
        m,
        [
          [0.19, side * 0.194, 0.034, 0.012, 0.012],
          [0.188, side * 0.193, 0.069, 0.044, 0.028],
          [0.182, side * 0.175, 0.106, 0.019, 0.016],
        ],
        [hoof],
        6,
      )
      form(
        m,
        [
          [0.577, side * 0.101, 0.061, 0.031, 0.026],
          [0.608, side * 0.093, 0.065, 0.034, 0.024],
          [0.627, side * 0.083, 0.056, 0.018, 0.014],
        ],
        [hoof],
        6,
        true,
      )
    }
    m = tail
    form(
      m,
      [
        [-1.03, 0.03, 0.28, 0.019, 0.018],
        [-1.015, 0.026, 0.4, 0.062, 0.056],
        [-1, 0.015, 0.53, 0.024, 0.022],
        [-0.98, 0, 1.08, 0.034, 0.035],
        [-0.807, 0, 1.37, 0.053, 0.045],
      ],
      [hoof, hoof, hide, hide],
      4,
    )
    // A few planes retain the coat pattern, stance and moving muzzle
    // when an entire animal is smaller than a close-up hoof.
    const distant = new MeshType(),
      muzzle = new MeshType()
    form(
      distant,
      [
        [-0.91, 0, 1, 0.27, 0.32],
        [-0.35, 0, 0.97, 0.41, 0.48],
        [0.12, 0, 0.94, 0.395, 0.45],
        [0.64, 0, 1, 0.28, 0.36],
      ],
      [hide, pattern === 3 ? milk : hide, pattern === 0 ? milk : hide],
      5,
      true,
    )
    for (const x of [-0.66, 0.36]) distant.box(x, -0.205, 0, 0.15, 0.41, 0.83, sock)
    form(
      muzzle,
      [
        [0.37, 0, 1.09, 0.23, 0.24],
        [0.89, 0, 1.04, 0.235, 0.25],
        [1.29, 0, 0.744, 0.15, 0.125],
      ],
      [hide, blaze],
      5,
      true,
    )
    return { body, neck, head, tail, sock, hide, distant, muzzle }
  })
}

type Models = ReturnType<typeof cattleModels>
const tau = Math.PI * 2
// Reuse six four-point rings for each leg. Keeping the cannon, hock and
// upper leg in one skin avoids gaps as the foot folds under the body.
const rings = Array.from({ length: 6 }, () => Array.from({ length: 4 }, (): Point => [0, 0, 0]))
function ring(index: number, x: number, y: number, z: number, w: number, d: number) {
  const row = rings[index]
  for (let j = 0; j < 4; j++) {
    row[j][0] = j === 0 ? x + w : j === 2 ? x - w : x
    row[j][1] = j === 1 ? y + d : j === 3 ? y - d : y
    row[j][2] = z
  }
}

function writeQuad(m: Mesh, a: Point, b: Point, c: Point, d: Point, color: number) {
  m.write(a[0], a[1], a[2], color, 0)
  m.write(b[0], b[1], b[2], color, 0)
  m.write(c[0], c[1], c[2], color, 0)
  m.write(c[0], c[1], c[2], color, 0)
  m.write(d[0], d[1], d[2], color, 0)
  m.write(a[0], a[1], a[2], color, 0)
}

function legs(
  m: Mesh,
  b: CattlePose,
  kit: Models[number],
  bob: number,
  move: number,
  trot: number,
  c: number,
  s: number,
  size: number,
  base: number,
) {
  // At a walk the hind hoof leads the fore on its own side. At speed the
  // opposite pairs land together and the shorter stance leaves a suspension.
  const support = 0.61 - 0.22 * trot
  const length = strideLength(trot)
  for (let i = 0; i < 4; i++) {
    const rear = i % 2 === 0
    const side = i < 2 ? -1 : 1
    const phase = (b.stride + (side > 0 ? 0.5 : 0) + (rear ? 0 : 0.75 - 0.25 * trot)) % 1
    const swing = Math.max(0, (phase - support) / (1 - support))
    const lift = move * Math.sin(swing * Math.PI) ** 2
    const root = rear ? -0.62 : 0.383
    const rest = side * (rear ? 1 : -1) * 0.114 * Math.sin(b.seed)
    const stride = length * (0.5 * support - phase + swing * swing * (3 - 2 * swing))
    const foot = root - 0.018 + rest * (1 - move) + stride * move
    // The hind hooves track outside the forefeet as they pass.
    const y = side * (0.186 + (rear ? 0.078 : -0.064) * move)
    const h = lift * (0.105 + trot * 0.17) + trot * 0.022 * Math.sin(swing * Math.PI)
    const flex = (foot - root) * 0.55 + (rear ? -1 : 1) * lift * (0.09 + 0.1 * trot)
    ring(0, foot + 0.025, y, h, 0.091, 0.067)
    ring(1, foot, y, h + 0.094, 0.069, 0.058)
    ring(2, foot - 0.012 + (root + flex - foot) * 0.33, y, 0.22 + h * 0.92, 0.047, 0.045)
    ring(3, root + flex + (rear ? -0.093 : 0.016), y, 0.448 + h * 0.65, 0.074, 0.064)
    ring(4, root + flex * 0.55 + (rear ? 0.038 : 0), y, 0.672 + h * 0.33 + bob, rear ? 0.179 : 0.107, 0.1)
    ring(5, root, side * 0.186, 1.08 + bob, rear ? 0.27 : 0.166, 0.166)
    // Transform each shared point just once, before expanding the triangles.
    for (const row of rings)
      for (const p of row) {
        const x = p[0],
          y = p[1]
        p[0] = b.x + (x * c - y * s) * size
        p[1] = b.y + (x * s + y * c) * size
        p[2] = base + p[2] * size
      }
    for (let k = 1; k < 6; k++) {
      const low = rings[k - 1],
        high = rings[k]
      const color = k === 1 ? hoof : k < 4 ? kit.sock : kit.hide
      for (let j = 0; j < 4; j++) {
        const next = (j + 1) % 4
        writeQuad(m, low[j], low[next], high[next], high[j], color)
      }
    }
    const sole = rings[0]
    writeQuad(m, sole[3], sole[2], sole[1], sole[0], hoof)
  }
}

function drawCow(m: Mesh, f: Flight, v: View, models: Models, b: CattlePose, drink: boolean, size = 1, base = 0) {
  const density = m.pixelsPerMetre * size * localScale(v, b.x, b.y, base + .8)
  // At this size the entire body is three or four pixels long.
  // Stagger neighbours so a whole herd never changes in one frame.
  const far = density < 1.91 + .24 * Math.sin(b.seed)
  // Keep the back longer than it is broad, even in a subpixel overhead view.
  const width = Math.max(1, 1.62 / density)
  const length = Math.max(1, 0.96 / density)
  if (!inFrame(v, b.x, b.y, base + 0.8, 2 + width)) return
  const kit = models[b.coat]
  const c = Math.cos(b.heading),
    s = Math.sin(b.heading)
  const move = Math.min(1, (b.speed + 0.29 * b.turning) / 0.65),
    trot = b.trot
  const pulse = Math.cos(b.stride * 2 * tau + 0.72)
  const bob = move * (0.017 + trot * 0.045) * pulse
  const roll = move * (0.075 - 0.049 * trot) * Math.sin(b.stride * tau)
  const place = (x: number, y: number, z: number): Point => [
    b.x + (x * c * length - y * s * width) * size,
    b.y + (x * s * length + y * c * width) * size,
    base + z * size,
  ]
  m.transform = ([x, y, z]) => place(x, y - (z - 1) * roll, z + bob + y * roll)
  m.stamp(far ? kit.distant : kit.body)
  const time = f.time + b.seed
  if (!far) {
    const flick = Math.max(0, Math.sin(time * 1.1)) ** 3
    const swish = 0.05 * Math.sin(time * 1.4) + (0.32 * flick + 0.085 * move) * Math.sin(time * 5.2)
    m.transform = ([x, y, z]) => place(x - trot * (1.37 - z) * 0.33, y + (1.37 - z) * swish, z + bob)
    m.stamp(kit.tail)
  }
  const bite = -1.22 + 0.038 * Math.cos(time * 3.1) + 0.36 * Math.max(0, Math.sin(time * 1.26)) ** 6
  const sweep = b.grazing * 0.23 * Math.sin(time * 1.9)
  // Reach forward while grazing, keeping the neck rooted in the shoulders.
  const reach = drink ? 0 : 0.26 * b.grazing
  const water = (f.region ? 0.335 : 0.415) + 0.035 * Math.sin(time * 2.1)
  const pitch =
    -0.12 +
    b.grazing * (drink ? water : bite + 0.12) +
    b.alert * 0.44 +
    move * 0.075 * pulse
  const up = Math.sin(pitch),
    flat = Math.cos(pitch)
  m.transform = ([x, y, z]) =>
    place(
      shoulder + (x - shoulder) * (flat + reach / neckLength) - (z - 1.11) * up,
      y + sweep * (x - shoulder),
      1.11 + bob + (x - shoulder) * up + (z - 1.11) * flat,
    )
  if (far) {
    m.stamp(kit.muzzle)
    return
  }
  m.stamp(kit.neck)
  // Flex at the poll as the neck lowers, keeping the nose ahead of the feet.
  const jointX = shoulder + neckLength * flat + reach + 0.075 * up
  const jointZ = 1.11 + bob + neckLength * up - 0.075 * flat
  const face = -0.65 + pitch * 0.48
  const forward = Math.cos(face), rise = Math.sin(face)
  m.transform = ([x, y, z]) =>
    place(jointX + x * forward - z * rise, y + sweep * (neckLength + x), jointZ + x * rise + z * forward)
  m.stamp(kit.head)
  legs(m, b, kit, bob, move, trot, c, s, size, base)
}

export function drawCattle(m: Mesh, f: Flight, v: View, models: Models) {
  m.material = 0
  for (const { cows, pen } of f.wildlife.herds) {
    for (const b of cows) {
      const drink = Math.abs(b.x - pen.trough) < 3.3 && Math.abs(b.y - pen.water) < 2.15
      drawCow(m, f, v, models, b, drink)
    }
  }
  const calf = f.wildlife.calf
  if (calf) drawCow(m, f, v, models, calf, false, .7, calf.z)
}
