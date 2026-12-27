import { form, panels, type Section } from './forms.ts'
import { hands } from './hands.ts'
import { drawHead, slender } from './portraits.ts'
import { headset as earphones } from './headwear.ts'
import type { Appearance } from './cast.ts'
import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'

const jacket = 0x84502e,
  knit = 0x563322,
  tee = 0xfff0cc,
  denim = 0x36506f,
  skin = 0xdb9464

// Only the face, hair and cap come from here. The body keeps the exact
// proportions that the climbing, carrying and boarding poses rely on.
const look: Appearance = {
  style: 'pilot', hairStyle: 'crop', shape: 'square', smile: 'friendly', hurt: 'grit',
  skin, hair: 0x4a3024, shirt: tee, pants: denim, boots: 0x674330, jacket,
  shoulder: .222, chest: .211, waist: .183, hip: .201, depth: .159, sleeve: .092,
  leg: 1, spine: .481, arm: 1, lean: 0, collar: .08,
  shift: 0, elbow: 0, tilt: 0, chin: 0, swing: 1,
}

// A ball cap, a brown leather flight jacket over a white tee, jeans
// and boots. The orange cap keeps the pilot easy to pick out from the ground
// crew from behind, where most of the walking is seen.
export function flightSuit(MeshType: new () => Mesh) {
  const head = new MeshType(),
    headset = new MeshType(),
    vest = new MeshType(),
    boot = new MeshType()
  const hand = hands(MeshType, skin, 1.08)
  const sleeve = new MeshType(),
    cuff = new MeshType(),
    thigh = new MeshType(),
    shin = new MeshType()
  // The jacket hangs almost straight from the chest to the waistband.
  const torso: Section[] = [
    [0, 0, -0.088, 0.128, 0.166],
    [0, 0, 0.03, 0.157, 0.208],
    [0, 0, 0.072, 0.157, 0.206],
    [0, 0, 0.076, 0.156, 0.202],
    [0.002, 0, 0.167, 0.159, 0.202],
    [0.002, 0, 0.32, 0.16, 0.211],
    [-0.001, 0, 0.429, 0.154, 0.228],
    [-0.006, 0, 0.494, 0.136, 0.184],
    [0, 0, 0.535, 0.092, 0.118],
  ]
  form(vest, torso, band => [denim, knit][band] ?? jacket, 12)
  const fabricEnd = vest.data.length
  form(vest, [[-0.012, 0, 0.518, 0.1, 0.112], [-0.016, 0, 0.562, 0.094, 0.1]], [skin], 8)
  // A stand collar, open at the throat. Its rim is the top of the outfit, so
  // the tee shows only in the V below it.
  form(
    vest,
    [
      [-0.008, 0, 0.5, 0.131, 0.151],
      [-0.012, 0, 0.526, 0.125, 0.14],
      [-0.018, 0, 0.57, 0.115, 0.126],
    ],
    (band, face) => (face === 0 || face === 11 ? [tee, skin][band] : knit),
    12,
  )
  // The V lies on the two front panels, from the zip up to the collar.
  const [, , , , , , chest, yoke, top] = torso
  const rows: [Section, number][] = [
    [[0.0005, 0, 0.375, 0.157, 0.2196], 0], [chest, 0.34], [yoke, 0.7], [top, 1],
  ]
  for (const side of [-1, 1]) {
    const edge = ([[x, , z, w, d], out]: [Section, number], t: number): Point =>
      [x + w * (1 - (1 - Math.cos(Math.PI / 6)) * out * t) + 0.003, side * d * 0.5 * out * t, z + 0.002]
    for (let i = 1; i < rows.length; i++)
      vest.quad(edge(rows[i - 1], 0), edge(rows[i - 1], 1), edge(rows[i], 1), edge(rows[i], 0), tee)
  }
  drawHead(head, look, undefined, false, 'rest')
  slender(headset, () => earphones(headset))
  // The limb solver scales the long axis of each piece between its
  // sockets. Preserve the sole limits used by the heel and toe pivots.
  form(
    sleeve,
    [
      [0, 0, 0, 0.094, 0.096],
      [0, 0, 0.12, 0.106, 0.089],
      [0, 0, 0.23, 0.101, 0.089],
      [0, 0, 0.34, 0.096, 0.088],
      [0, 0, 0.5, 0.093, 0.087],
      [0, 0, 0.8, 0.08, 0.077],
      [0, 0, 1.0, 0.073, 0.072],
      [0, 0, 1.09, 0.045, 0.045],
    ],
    [jacket],
    8,
  )
  form(
    cuff,
    [
      [0, 0, -0.127, 0.041, 0.042],
      [0, 0, 0.0, 0.074, 0.073],
      [-0.004, 0, 0.31, 0.074, 0.074],
      [0, 0, 0.811, 0.056, 0.058],
      [0, 0, 1.028, 0.047, 0.048],
    ],
    [jacket, jacket, jacket, knit],
    8,
  )
  form(
    thigh,
    [
      [0, 0, -0.118, 0.104, 0.094],
      [0, 0, 0.16, 0.126, 0.114],
      [-0.011, 0, 0.51, 0.111, 0.102],
      [-0.006, 0, 0.82, 0.098, 0.093],
      [-0.006, 0, 1.112, 0.087, 0.087],
    ],
    [denim],
    6,
  )
  form(
    shin,
    [
      [0, 0, -0.123, 0.083, 0.081],
      [0, 0, 0.12, 0.093, 0.088],
      [0.017, 0, 0.38, 0.105, 0.095],
      [0.007, 0, 0.67, 0.084, 0.08],
      [0.005, 0, 0.745, 0.083, 0.077],
      [0, 0, 1.03, 0.075, 0.069],
    ],
    [denim, denim, denim, 0x6d87a5, 0x674330],
    6,
  )
  panels(
    boot,
    [
      [-0.097, 0.219, 0.082, 0, 0.046],
      [-0.097, 0.219, 0.088, 0.038, 0.042],
      [-0.094, 0.192, 0.085, 0.098, 0.051],
      [-0.076, 0.085, 0.076, 0.186, 0.038],
    ],
    [0x26282a, 0x674330, 0x5c3e30],
  )
  // Keep one continuous skin across the belt. Only the lower rings need
  // a second joint. Cache their weights and leave the seated suit untouched.
  const movingVest = new MeshType()
  movingVest.data = vest.data.slice()
  const waist: { i: number; a: number; b: number; h: number; weight: number }[] = []
  for (let i = 0; i < fabricEnd; i += 5) {
    const h = vest.data[i + 2]
    if (h >= 0.32) continue
    const weight = Math.min(1, (0.32 - h) / 0.17)
    waist.push({ i, a: vest.data[i], b: vest.data[i + 1], h, weight })
  }
  function turnWaist(yaw: number, roll: number, pitch: number, lift: number) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const data = movingVest.data
    for (const { i, a, b, h, weight } of waist) {
      data[i] = a + weight * (a * (c - 1) - b * s + h * pitch)
      data[i + 1] = b + weight * (a * s + b * (c - 1) - h * roll)
      data[i + 2] = h + weight * (b * roll - a * pitch - lift)
    }
    return movingVest
  }
  return { head, headset, vest, boot, hand, sleeve, armhole: 0.092, cuff, thigh, shin, turnWaist }
}
