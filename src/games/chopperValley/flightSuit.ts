import { form, panels, shell, type Section } from './forms.ts'
import { hands } from './hands.ts'
import { drawHead, slender } from './portraits.ts'
import { headset as earphones } from './headwear.ts'
import type { Appearance } from './cast.ts'
import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import type { spineFrame } from './gait.ts'

const jacket = 0x84502e,
  sleeveLeather = 0x814c2c,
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

// Starting at the chest, go over the shoulder, down the shoulder
// blade and under the arm. The first loop is shared with the jacket.
// The second is the set-in sleeve seam, which moves with the shoulder.
const chestEdge: Point[] = [
  [.116, .146, .404], [.092, .13, .497], [-.008, .14, .522], [-.095, .137, .498],
  [-.127, .16, .402], [-.114, .172, .3], [.002, .209, .301], [.101, .167, .305],
]
const armhole: Point[] = [
  [.096, .18, .396], [.068, .189, .477], [-.005, .21, .501], [-.076, .188, .478],
  [-.102, .187, .386], [-.06, .206, .321], [.006, .212, .321], [.068, .195, .316],
]

function jacketBody(vest: Mesh, sections: Section[]) {
  const rings = sections.map(([x, , z, depth, width]) =>
    Array.from({ length: 12 }, (_, i): Point =>
      [x + depth * Math.cos(i * Math.PI / 6), width * Math.sin(i * Math.PI / 6), z]))
  // Cut two faces out of each side of the two bands below the collar.
  // Match their eight corners to the sleeve, mirroring the back panels.
  const edge = [[6, 2], [7, 2], [7, 3], [7, 4], [6, 4], [5, 4], [5, 3], [5, 2]]
  for (const [i, [row, j]] of edge.entries()) {
    const [x, y, z] = chestEdge[i]
    rings[row][j] = [x, y, z]
    rings[row][12 - j] = [x, -y, z]
  }
  for (const side of [-1, 1]) {
    rings[5][6 + side] = [-.145, -side * .094, .304]
    rings[6][6 + side] = [-.154, -side * .092, .417]
    rings[7][6 + side] = [-.133, -side * .076, .493]
  }
  rings[6][6] = [-.161, 0, .428]
  shell(vest, rings.slice(0, 6), band => [denim, knit][band] ?? jacket, true)
  for (let row = 5; row < rings.length - 1; row++) {
    const a = rings[row], b = rings[row + 1]
    for (let j = 0; j < 12; j++) {
      if (row < 7 && (j % 6 === 2 || j % 6 === 3)) continue
      const k = (j + 1) % 12
      // Mirror the diagonals too, so both blades catch the light alike.
      if (j < 6) vest.quad(a[j], a[k], b[k], b[j], jacket)
      else vest.quad(a[k], b[k], b[j], a[j], jacket)
    }
  }
}

const circle = armhole.map((_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)])

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function unit(v: number[]) {
  const length = Math.hypot(...v) || 1
  return v.map(x => x / length)
}

// Swing a cross-section around the joint without rolling it along the
// bone. A world-up reference would turn the cloth over on a vertical arm.
function around(axis: number[], from: number[], to: number[]) {
  const turn = dot(to, axis) / Math.max(.00001, 1 + dot(from, to))
  return axis.map((v, i) => v - (from[i] + to[i]) * turn)
}

// Both arms reuse the same two meshes. Bind each triangle to its ring
// corners once, then only copy the posed positions before each stamp.
function sleevePanels(mesh: Mesh, count: number, paint: (band: number, face: number) => number, closeWrist = false) {
  const rings = Array.from({ length: count }, () => circle.map((): Point => [0, 0, 0]))
  const corners: Point[] = []
  function face(color: number, ...points: Point[]) {
    for (const p of points) {
      corners.push(p)
      mesh.vertex(p, color)
    }
  }
  for (let i = 1; i < count; i++) {
    const a = rings[i - 1], b = rings[i]
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length
      face(paint(i, j), a[j], a[k], b[k], b[k], b[j], a[j])
    }
  }
  if (closeWrist) {
    const end = rings[count - 1]
    for (let i = 2; i < end.length; i++) face(knit, end[0], end[i - 1], end[i])
  }
  function update() {
    const data = mesh.data
    for (let i = 0; i < corners.length; i++) {
      const p = corners[i]
      data[5 * i] = p[0]
      data[5 * i + 1] = p[1]
      data[5 * i + 2] = p[2]
    }
  }
  return { rings, update }
}

// Keep the seam in the rib cage's frame. The outside of the sleeve
// rounds over the deltoid while the inside folds into the armpit.
function jacketSleeve(upper: Mesh, lower: Mesh) {
  const { rings, update: updateArm } = sleevePanels(upper, 10, (band, face) => {
    const inside = face === 4 || face === 5
    if (band === 1) return inside ? 0x774226 : jacket
    if (band === 2) return inside ? 0x593321 : 0x714228
    return sleeveLeather
  })
  const { rings: cuff, update: updateCuff } = sleevePanels(lower, 5, band => band === 4 ? knit : sleeveLeather, true)
  return (
    root: Point, elbow: Point, wrist: Point, side: number,
    origin: Point, axes: ReturnType<typeof spineFrame>, breath: number,
  ) => {
    const { forward, lateralAxis, spine } = axes
    const arm = unit(elbow.map((v, i) => v - root[i]))
    const forearm = unit(wrist.map((v, i) => v - elbow[i]))
    const out = lateralAxis.map(v => v * side)
    const hinge = unit(arm.map((v, i) => v + forearm[i]))
    const front = around(forward, out, arm), top = around(spine, out, arm)
    const foldFront = around(front, arm, hinge), foldTop = around(top, arm, hinge)
    const wristFront = around(foldFront, hinge, forearm), wristTop = around(foldTop, hinge, forearm)
    // The shoulder blade slides around the ribs on a forward reach.
    // Raise the sleeve with the arm, leaving the collar on the chest.
    const reach = dot(forward, wrist.map((v, i) => v - root[i]))
    const shrug = dot(spine, root.map((v, i) => v - origin[i])) - look.spine
    const ahead = dot(arm, forward), raised = dot(arm, spine), spread = dot(arm, out)
    const advance = .009 * reach + .019 * ahead
    const rise = .038 * Math.max(0, .46 + raised) + .38 * shrug
    const tucked = Math.min(.05, .17 * Math.max(0, .35 - spread))
    const hanging = clamp((-raised - .38) * 2) * clamp((.65 - spread) * 3)
    const contact = hanging * clamp((spread - .06) * 7)
    const opening = dot(arm, hinge), foldX = dot(front, hinge), foldY = dot(top, hinge)
    for (let j = 0; j < circle.length; j++) {
      const [x, y, z] = chestEdge[j], [sx, sy, sz] = armhole[j]
      const [a, b] = circle[j]
      const inside = a * ahead + b * raised
      const under = Math.max(0, -b)
      // The top follows the shoulder blade. The bottom stays close
      // to the ribs even when the arm swings forward or shrugs.
      const slide = advance * (1 - .84 * under), lift = rise * (1 - .6 * under)
      const squash = tucked * Math.max(0, inside)
      const fold = under * clamp(-1.52 * raised) * (1 - .74 * Math.abs(ahead))
      const round = clamp(.64 - inside) * (1 - clamp(1.6 * fold))
      const length = .128 - .09 * inside
      const bend = a * foldX + b * foldY
      const outside = Math.max(0, -bend)
      const crease = .084 * Math.max(0, bend - .85 * opening)
      for (let i = 0; i < 3; i++) {
        const base = origin[i] - root[i]
        const up = spine[i] + (i === 2 ? 2 * breath : 0)
        const start = base + x * forward[i] + y * out[i] + z * up
        const seam = base + (sx + slide) * forward[i] + (sy + .35 * advance * (1 + b)) * out[i] + (sz + lift) * up
        rings[0][j][i] = start
        rings[1][j][i] = mix(start, seam, .875)
        rings[2][j][i] = seam

        // A cubic over the outside of the shoulder leaves the jacket
        // laterally and joins the sleeve tangent to the upper arm.
        const u = a * front[i], v = b * top[i], along = elbow[i] - root[i]
        const cap = .415 * along + .094 * u + .08 * v + .83 * squash * out[i]
        const leave = seam + length * (.26 * out[i] - .116 * b * (b * spine[i] + a * forward[i]))
        const arrive = cap - length * arm[i] / 3
        const first = (8 * seam + 12 * leave + 6 * arrive + cap) / 27
        const last = (seam + 6 * leave + 12 * arrive + 8 * cap) / 27

        // On the inside the cloth drops straight from the armhole.
        // Gather it into a deeper fold behind the arm than in front.
        const room = under * Math.max(0, -raised) * (.019 + tucked) + Math.max(0, b) * squash
        const muscle = (.585 + .025 * fold) * along + .083 * u + .078 * v + room * out[i] + .013 * fold * a * forward[i]
        const gather = contact * under * ((a < 0 ? .042 : .008) * a * forward[i] - .022 * spine[i])
        rings[3][j][i] = mix(mix(seam, muscle, .33), first + .004 * a * forward[i], round) + .48 * gather
        rings[4][j][i] = mix(mix(seam, muscle, .62), last + .004 * a * forward[i], round) + .91 * gather
        rings[5][j][i] = mix(mix(seam, muscle, .81), cap, round) + .96 * gather
        rings[6][j][i] = muscle + .88 * gather

        // A shared elbow ring bisects the bend. The leather rounds over
        // the point of the elbow and gathers in the crook on the inside.
        const lowerAxis = wrist[i] - elbow[i]
        const wristOut = a * wristFront[i] + b * wristTop[i]
        const point = (.073 - .01 * Math.max(0, bend)) * (a * foldFront[i] + b * foldTop[i])
        const above = -.28 * along + .078 * u + .072 * v + (.48 * squash + .014 * fold) * out[i] - crease * hinge[i]
        const below = .34 * lowerAxis + .069 * wristOut + crease * hinge[i]
        rings[7][j][i] = along + above + .64 * gather
        rings[8][j][i] = along + .15 * gather + .28 * above + .72 * point + .43 * outside * (.074 * (u + v) - point)
        rings[9][j][i] = along + point
        cuff[0][j][i] = point
        cuff[1][j][i] = .28 * below + .72 * point + .43 * outside * (.072 * wristOut - point)
        cuff[2][j][i] = below
        cuff[3][j][i] = .81 * lowerAxis + .052 * wristOut
        cuff[4][j][i] = 1.028 * lowerAxis + .046 * wristOut
      }
    }

    // Flatten the inner sleeve against the ribs when the arm hangs at
    // the side. Release it when reaching up or folding across a patient.
    if (contact) {
      const shoulder = dot(out, root.map((v, i) => v - origin[i]))
      for (let row = 3; row <= 7; row++) {
        for (const j of [5, 6, 7]) {
          const p = rings[row][j]
          const rib = armhole[6][1] + .004 + (j === 6 ? 0 : .003) + (row - 3) * .001
          const press = (rib - shoulder - dot(out, p)) * contact * (j === 6 ? 1 : .92)
          for (let i = 0; i < 3; i++) p[i] += press * out[i]
        }
      }
    }
    updateArm()
    updateCuff()
  }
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
    poseSleeve = jacketSleeve(sleeve, cuff),
    thigh = new MeshType(),
    shin = new MeshType()
  // The jacket hangs almost straight from the chest to the waistband.
  const torso: Section[] = [
    [0, 0, -0.088, 0.128, 0.166],
    [0, 0, 0.03, 0.154, 0.202],
    [0, 0, 0.072, 0.15, 0.193],
    [0, 0, 0.076, 0.154, 0.197],
    [0.002, 0, 0.167, 0.155, 0.206],
    [0.002, 0, 0.32, 0.16, 0.209],
    [-0.001, 0, 0.429, 0.154, 0.231],
    [-0.006, 0, 0.494, 0.136, 0.184],
    [0, 0, 0.535, 0.092, 0.118],
  ]
  jacketBody(vest, torso)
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
    if (h >= .3) continue
    const weight = Math.min(1, (.3 - h) / .16)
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
  return { head, headset, vest, boot, hand, sleeve, cuff, thigh, shin, turnWaist, poseSleeve }
}
