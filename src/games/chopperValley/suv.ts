import { drawDoors, type Leaf } from './doors.ts'
import { windowCut } from './coachwork.ts'
import { chassis } from './driving.ts'
import type { Point } from './flight.ts'
import { panels } from './forms.ts'
import type { Mesh } from './geometry.ts'
import { suv } from './motorPool.ts'
import { runningGear, utilityPaint, wheels } from './vehicles.ts'
import { tiredTruck, weather } from './weathering.ts'

type Builder = new () => Mesh
const paint = utilityPaint('player')
const enamel = 0xfff6df, steel = 0x404c50, tyre = 0x24272b, tint = 0x426374
const rail = 1.795, width = .898, shoulder = 1.052, belt = 1.106, sill = .491
// Leave a hand's breadth between the inside pull and the lining.
const doorDepth = .032, lining = width - doorDepth, trim = .84 - doorDepth
const { rear, front, halfTrack } = chassis.pickup
const axles = [-rear, front]
const radius = .431

// Jason arrives with everything he owns. Keep the sunroof, cargo doors
// and rear step free. The bedroll and suitcase come down the first night
// and only go back up if he takes the job with Eddie.
export function luggage(m: Mesh) {
  const z = suv.roof + .054, leather = 0x593623, brass = 0xffb844
  for (const x of [-1.76, -.64]) m.box(x, -.6, z - .06, .085, 1.2, .062, steel)
  m.box(-1.91, -.56, z, 1.46, 1.12, .044, steel)
  // Canvas roll, dark webbing and the folded edge of the blanket.
  const roll = (x: number, length: number, r: number, color: number) =>
    m.tube([x, -.29, z + .28], [x + length, -.29, z + .28], r, color, 12)
  roll(-1.86, 1.33, .24, 0x488274)
  roll(-1.876, .019, .191, 0x8db2a1)
  roll(-1.89, .016, .143, 0x376358)
  roll(-1.905, .02, .079, 0x739c87)
  // Tuck the body just inside the rim so only the lid draws the top face.
  m.box(-1.82, -.005, z + .044, 1.2, .546, .21, 0xa95728)
  m.box(-1.836, -.018, z + .25, 1.232, .569, .084, 0xd8833d)
  for (const x of [-1.64, -.89]) {
    roll(x, .066, .249, leather)
    m.box(x, -.024, z + .04, .066, .582, .305, leather)
    m.box(x - .01, .555, z + .191, .086, .02, .072, brass)
  }
  for (const y of [.06, .416]) m.box(-1.85, y, z + .2, .03, .06, .082, brass)
  m.box(-1.865, .172, z + .145, .033, .19, .046, leather)
  // A red tool chest and the last two boxes visible through the glass.
  m.box(-2.015, -.688, .95, .64, .78, .5, 0xbb864b)
  m.box(-2.016, -.358, .95, .642, .089, .502, 0xffd894)
  m.box(-2.028, -.606, 1.453, .46, .618, .191, 0xa62b1c)
  m.box(-2.04, -.62, 1.64, .49, .645, .071, 0xe24f2c)
  m.box(-2.05, -.345, 1.57, .019, .084, .086, steel)
  m.box(-1.97, .11, .95, .52, .56, .61, 0xd59d5a)
  return m
}

const arch = [
  [-.498, sill], [-.478, .791], [-.39, .918], [-.261, .971],
  [.261, .971], [.39, .918], [.478, .791], [.498, sill],
]

// The raised lip returns into a dark wheel well. On the back row the
// front of the flare is cut from the same profile as the moving door.
function mudguard(m: Mesh, x: number) {
  // Turn the raised shoulder down into a short painted face before
  // returning inside the dark wheel well. Cap both ends of the flare.
  const lip = (u: number, h: number, v: number, scale: number): Point =>
    [x + scale * u, v, sill + scale * (h - sill)]
  for (let i = 1; i < arch.length; i++) {
    const [l, a] = arch[i - 1], [r, b] = arch[i]
    const left = lip(l, a, 1.015, .945), right = lip(r, b, 1.015, .945)
    const low = lip(l, a, 1.009, .864), high = lip(r, b, 1.009, .864)
    m.quad([x + l, width, a], [x + r, width, b], right, left, paint)
    m.quad(left, right, high, low, paint)
    const u = lip(l, a, .621, .864), v = lip(r, b, .621, .864)
    m.quad(low, high, v, u, tyre)
    if (i === 1) m.quad([x + l, width, a], left, low, [low[0], width, a], paint)
    if (i === arch.length - 1) m.quad([x + r, width, b], right, high, [high[0], width, b], paint)
    m.vertex(u, tyre)
    m.vertex(v, tyre)
    m.vertex([x, .621, sill], tyre)
  }
  const flap = x - .463
  m.quad([flap, .686, .462], [flap, .95, .462], [flap - .027, .95, .176], [flap - .027, .686, .176], tyre)
}

// Press one strong shoulder along the whole vehicle. Use the return of
// the sheet metal to catch the light instead of drawing panel outlines.
function lower(m: Mesh, from: number, to: number, axle?: number, door = false) {
  function rim(u: number) {
    if (axle === undefined) return sill
    const x = u - axle
    for (let i = 1; i < arch.length; i++) {
      const [a, b] = arch[i - 1], [c, d] = arch[i]
      if (x >= a && x <= c) return b + (x - a) * (d - b) / (c - a)
    }
    return sill
  }
  const marks = axle === undefined ? [] : arch.map(([x]) => x + axle).filter(x => x > from && x < to)
  let a = from
  for (const b of [...marks, to]) {
    const h = rim(a), k = rim(b)
    m.quad([a, width, h], [b, width, k], [b, width, shoulder], [a, width, shoulder], paint)
    if (door) {
      m.quad([a, lining, h], [b, lining, k], [b, lining, shoulder], [a, lining, shoulder], steel)
      m.quad([a, width, h], [b, width, k], [b, lining, k], [a, lining, h], paint)
    }
    a = b
  }
  m.quad([from, width, shoulder], [to, width, shoulder], [to, .84, belt], [from, .84, belt], paint)
  if (door) {
    for (const u of [from, to]) {
      m.quad([u, lining, rim(u)], [u, width, rim(u)], [u, width, shoulder], [u, lining, shoulder], paint)
      m.quad([u, lining, shoulder], [u, width, shoulder], [u, .84, belt], [u, trim, belt], paint)
    }
    m.quad([from, lining, shoulder], [to, lining, shoulder], [to, trim, belt], [from, trim, belt], steel)
  }
}

function sideWindow(m: Mesh, glass: Mesh, start: number, end: number, rake = 0) {
  windowCut(m, glass, (u, v) => [
    start + u * (end - start - v * rake), .84 - .052 * v, belt + v * (rail - belt),
  ], paint, .054, .946, .126, .931, .038, .049, doorDepth)
}

function sideDoor(MeshType: Builder, rear: boolean) {
  const m = new MeshType(), glass = new MeshType()
  m.material = 27
  glass.material = 6
  const start = rear ? suv.rearJamb : suv.frontJamb, end = rear ? suv.rearHinge : suv.frontHinge
  lower(m, start, end, rear ? axles[0] : undefined, true)
  // The skirt covers the running board when closed. Take it with the door
  // so a passenger can put a boot flat on the exposed tread.
  const skirt = rear ? -.72 : start
  m.box(skirt, .833, .398, end - skirt, .064, sill - .398, paint)
  sideWindow(m, glass, start, end, rear ? 0 : .146)
  const handle = rear ? suv.rearHandle : suv.frontHandle
  // The hands and the moving pulls share the same centres. Keep the
  // space behind each bar open for curled fingers.
  const z = suv.handleHeight
  for (const v of [suv.insidePull, suv.outsidePull]) {
    const panel = v < width ? lining : width
    m.tube([handle - .074, v, z], [handle + .074, v, z], .016, tyre, 6)
    for (const offset of [-.07, .07])
      m.box(handle + offset - .014, Math.min(v, panel) - .012, z - .018, .028, Math.abs(v - panel) + .024, .036, tyre)
  }
  if (!rear) {
    m.tube([.754, .855, 1.137], [.673, 1.038, 1.214], .021, steel, 5)
    m.box(.634, .978, 1.192, .064, .143, .212, tyre)
    m.box(.63, .99, 1.207, .006, .118, .181, 0x91a4a3)
  }
  const leaf = { start, end, outside: width, inside: lining, bottom: .398, top: rail, motion: 'hinge' as const }
  return { leaf, panel: m, glass }
}

// The spare travels with the wider half of the split rear doors.
function cargoDoor(MeshType: Builder, spare?: Mesh) {
  const wide = !!spare
  const m = new MeshType(), glass = new MeshType()
  m.material = 27
  glass.material = 6
  const start = wide ? -.216 : -suv.tailHinge, end = wide ? suv.tailHinge : -.216
  const span = end - start
  m.box(start, 2.07, .516, span, .078, belt - .516, paint)
  windowCut(m, glass, (u, v) => [start + u * span, 2.148 - .012 * v, belt + v * (rail - belt)],
    paint, .043 / span, 1 - .043 / span, .1, .922, .027 / span, .045, .063)
  if (spare) {
    // Reuse the outward-facing road wheel, right down to the pressed rim.
    const place = m.transform
    m.transform = ([x, y, h]) => [.221 + x, 2.302 + y, 1.087 + h]
    m.stamp(spare)
    m.transform = place
    m.box(-.199, 2.145, .697, .133, .055, .058, tyre)
  } else m.box(-.562, 2.146, .69, .31, .013, .111, enamel)
  const leaf = { motion: wide ? 'hinge' as const : 'reverse' as const, start, end, bottom: .516, top: rail,
    outside: 2.148, inside: 2.07 }
  return { leaf, panel: m, glass }
}

// The rolled shoulders have their own alpine lights. The front hatch is
// a real opening so Pepper and the driver are visible from above, too.
function roof(m: Mesh, glass: Mesh, far: boolean, enamel: number) {
  const place = m.transform, clear = glass.transform
  const back = -2.154, nose = .742
  if (far) {
    panels(m, [[back, nose, .83, rail, .063], [suv.back, suv.front, .67, suv.roof, .07]], [enamel])
    m.material = 5
    m.sheet(-.184, -.478, suv.roof + .004, .578, .956, tint)
    m.material = 27
    return
  }
  // Only the eaves cross the top of the pillars. A capped box here
  // would put a second, opaque ceiling immediately under the skylights.
  for (const x of [back, nose - .037])
    m.box(x, -.793, rail, .037, 1.586, 1.822 - rail, enamel)
  for (const s of [-1, 1]) {
    m.transform = ([x, y, z]) => place([x, s * y, z])
    glass.transform = ([x, y, z]) => clear([x, s * y, z])
    m.box(back + .037, .787, rail, nose - back - .074, .043, 1.822 - rail, enamel)
    const bottom: Point = [back + .037, .83, 1.822]
    const corner: Point = [nose - .037, .83, 1.822]
    const a: Point = [suv.back, .752, 1.984]
    const b: Point = [.498, .752, 1.984]
    windowCut(m, glass, (u, v) => [
      (bottom[0] + u * (corner[0] - bottom[0])) * (1 - v) + (a[0] + u * (b[0] - a[0])) * v,
      bottom[1] - .078 * v, bottom[2] + .162 * v,
    ], enamel, .256, .586, .138, .882, .016, .23)
    m.quad(a, b, [.498, .638, suv.roof], [suv.back, .638, suv.roof], enamel)
    m.quad(corner, [nose, .793, 1.822], [nose, .73, 1.88], b, enamel)
    m.vertex([nose, .73, 1.88], enamel)
    m.vertex([.498, .638, suv.roof], enamel)
    m.vertex(b, enamel)
    m.quad(bottom, [back, .793, 1.822], [suv.back, .638, suv.roof], a, enamel)
  }
  m.transform = place
  glass.transform = clear
  m.quad([back, -.793, 1.822], [back, .793, 1.822], [suv.back, .638, suv.roof], [suv.back, -.638, suv.roof], enamel)
  m.quad([nose, -.793, 1.822], [nose, .793, 1.822], [nose, .73, 1.88], [nose, -.73, 1.88], enamel)
  m.quad([nose, -.73, 1.88], [nose, .73, 1.88], [.498, .638, suv.roof], [.498, -.638, suv.roof], enamel)
  windowCut(m, glass, (u, v) => [suv.back + u * (.498 - suv.back), 1.276 * (v - .5), suv.roof],
    enamel, .736, .959, .125, .875, .018, .037)
}

function nose(m: Mesh, glass: Mesh) {
  // A short painted scuttle separates the glass from the raised bonnet.
  // Its outer posts follow the rake of the moving front door.
  m.quad([.854, -.768, belt], [.854, .768, belt], [.832, .762, 1.189], [.832, -.762, 1.189], paint)
  windowCut(m, glass, (u, v) => [.832 - v * .127, (2 * u - 1) * (.762 - .036 * v), 1.189 + v * (rail - 1.189)],
    paint, .02, .98, .028, .975, .019, .044)
  m.box(2.063, -.816, sill, .085, 1.632, .608, paint)
  m.box(2.14, -.434, .568, .046, .868, .422, tyre)
  // Widely spaced slats keep the grille readable from driving distance.
  for (const h of [.624, .711, .798, .885, .972]) m.box(2.185, -.435, h, .014, .87, .024, 0x465258)
  m.box(2.147, -.151, 1.002, .013, .302, .044, 0x809293)
  for (const s of [-1, 1]) {
    const y = s * .601
    m.box(2.149, s * .633 - .191, .567, .026, .382, .423, 0x788080)
    m.tube([2.172, y, .772], [2.197, y, .772], .145, steel, 12)
    m.tube([2.195, y, .772], [2.224, y, .772], .113, 0xfff6dc, 12)
    m.tube([2.173, s * .776, .657], [2.203, s * .776, .657], .044, 0xff9225, 8)
    m.tube([2.173, s * .776, .906], [2.203, s * .776, .906], .038, enamel, 8)
    m.box(1.918, s * .906 - .014, .969, .084, .028, .039, 0xfb9325)
    m.box(-2.176, s * .704 - .075, .526, .05, .15, .087, 0xcac1a6)
  }
}

function shell(m: Mesh, glass: Mesh, far: boolean) {
  m.material = 27
  glass.material = 6
  const place = m.transform, clear = glass.transform
  if (far) {
    panels(m, [[-2.14, 2.148, .892, sill, .087], [-2.14, 2.148, .892, belt, .087]], [paint])
    m.material = 5
    panels(m, [[-2.12, .856, .841, belt, .082], [-2.12, .705, .789, rail, .083]], [0x253e4b], paint)
    m.material = 27
    m.tube([-2.13, .221, 1.087], [-2.452, .221, 1.087], radius, tyre, 8)
    m.tube([-2.45, .221, 1.087], [-2.466, .221, 1.087], radius * .5, enamel, 8)
    m.box(2.14, -.434, .568, .046, .868, .422, tyre)
    for (const s of [-1, 1]) m.tube([2.147, s * .601, .772], [2.224, s * .601, .772], .12, enamel, 6)
  } else {
    // The belly is also the passenger floor. Keep a single walkable
    // face here even when the detailed seat and dashboard set is present.
    m.box(-2.126, -.613, .32, 4.215, 1.226, .13, tyre)
    for (const y of [-.75, .613]) m.box(-1.035, y, .372, 2.055, .137, .078, steel)
    nose(m, glass)
    for (const s of [-1, 1]) {
      m.transform = ([x, y, z]) => place([x, s * y, z])
      glass.transform = ([x, y, z]) => clear([x, s * y, z])
      lower(m, -2.068, suv.rearJamb, axles[0])
      lower(m, suv.rearHinge, suv.frontJamb)
      lower(m, .784, 2.067, axles[1])
      for (const x of axles) mudguard(m, x)
      // The rear step widens alongside the wheel arch. The two boots
      // turn inwards here before the passenger slides across the bench.
      m.box(-.72, .75, .315, suv.frontJamb + .72, .365, .057, steel)
      m.box(suv.frontJamb, .75, .315, .984 - suv.frontJamb, .225, .057, steel)
      m.box(suv.frontHinge, .833, .398, 1.056 - suv.frontHinge, .064, sill - .398, paint)
      m.box(-2.148, .604, .488, .08, .213, belt - .488, paint)
      m.quad([-2.148, .817, .486], [-2.068, width, sill], [-2.068, width, shoulder], [-2.148, .817, belt], paint)
      m.quad([2.148, .816, sill], [2.067, width, sill], [2.067, width, shoulder], [2.148, .816, 1.058], paint)
      sideWindow(m, glass, -2.068, suv.rearJamb)
      m.quad([suv.rearHinge, .84, belt], [suv.frontJamb, .84, belt], [suv.frontJamb, .788, rail], [suv.rearHinge, .788, rail], paint)
      m.quad([.784, .84, belt], [.854, .768, belt], [.705, .726, rail], [.638, .788, rail], paint)
      m.quad([-2.068, .84, belt], [-2.148, .817, belt], [-2.136, .728, rail], [-2.068, .788, rail], paint)
      m.quad([-2.148, .817, belt], [-2.136, .604, belt], [-2.136, .604, rail], [-2.136, .728, rail], paint)
      m.quad([.784, .84, belt], [2.067, .84, belt], [2.067, 0, belt], [.854, 0, belt], paint)
      m.quad([2.067, .84, belt], [2.148, .816, 1.058], [2.148, 0, 1.058], [2.067, 0, belt], paint)
      for (const [x, y, z] of [[2.067, width, shoulder], [2.148, .816, 1.058], [2.067, .84, belt]])
        m.vertex([x, y, z], paint)
      m.vertex([-2.068, width, shoulder], paint)
      m.vertex([-2.068, .84, belt], paint)
      m.vertex([-2.148, .817, belt], paint)
    }
    m.transform = place
    glass.transform = clear
    // A level cargo deck runs over both wheel wells and meets the
    // bottom of a stowed parcel, even on a banked road.
    m.box(-2.069, -.803, .45, .9, 1.606, suv.loadHeight - .45, steel)
    for (const x of [-2.148, 2.148])
      panels(m, [[x - .081, x + .081, .873, .36, .047], [x - .099, x + .099, .923, .406, .046],
        [x - .099, x + .099, .923, .499, .046]], [tyre, 0x333a3c])
  }
  panels(m, [[.844, 2.136, .587, 1.069, .049], [.862, 2.073, .515, suv.bonnet, .048]], [paint])
  roof(m, glass, far, enamel)
  for (const s of [-1, 1]) {
    m.box(-2.171, s * .704 - .087, .613, .055, .174, .137, 0x9a2214)
    m.box(-2.171, s * .704 - .087, .75, .055, .174, .102, 0xfc922e)
  }
}

export function expedition(MeshType: Builder, worn = false) {
  const gear = runningGear(MeshType)
  const body = new MeshType(), glass = new MeshType(), closed = new MeshType(), distant = new MeshType()
  shell(body, glass, false)
  shell(distant, glass, true)
  wheels(body, axles, halfTrack + .102, radius, gear, 'expedition')
  const leaves: Leaf[] = [], panes: Leaf[] = []
  function add(face: Leaf['face'], door: ReturnType<typeof sideDoor> | ReturnType<typeof cargoDoor>) {
    leaves.push({ ...door.leaf, face, panel: door.panel })
    panes.push({ ...door.leaf, face, panel: door.glass })
  }
  for (const rear of [false, true]) {
    const door = sideDoor(MeshType, rear)
    add('right', door)
    add('left', door)
  }
  add('rear', cargoDoor(MeshType, gear.wheels.find(w => w.y > 0)!.mesh))
  add('rear', cargoDoor(MeshType))
  if (worn) {
    const tired = tiredTruck(paint, enamel)
    for (const part of [body, distant, ...new Set(leaves.map(leaf => leaf.panel))]) weather(part, tired)
  }
  const glazing = { body: glass, leaves: panes }
  closed.stamp(body)
  drawDoors(closed, { body, leaves }, 0)
  closed.stamp(glass)
  drawDoors(closed, glazing, 0)
  return { body, leaves, glazing, closed, distant, gear }
}

// Fetch uses the actual sloping screen, spare tyre and wheel openings.
export function suvContact(mesh: Mesh, MeshType: Builder, open = false) {
  const model = expedition(MeshType)
  if (open) {
    const doors = [0, 0, 0, 0, 1, 1]
    mesh.stamp(model.body)
    drawDoors(mesh, model, doors)
    mesh.stamp(model.glazing.body)
    drawDoors(mesh, model.glazing, doors)
  } else mesh.stamp(model.closed)
  const place = mesh.transform
  for (const { mesh: wheel, x, y, r } of model.gear.wheels) {
    mesh.transform = ([u, v, h]) => place([x + u, y + v, r + h])
    mesh.stamp(wheel)
  }
  mesh.transform = place
}
