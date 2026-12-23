import { floorPlan } from './buildings/interiors.ts'
import { interiorMesh } from './buildings/rooms.ts'
import { traveller, type BoardingPose } from './crew.ts'
import { riverside } from './district.ts'
import type { Flight } from './flight.ts'
import { ease, patrol } from './gait.ts'
import { beginActors, Mesh, type LiveMesh } from './geometry.ts'
import type { View } from './view.ts'
import { band, feederX, landing, latchTime, rackX, rackY, rigged, safetyLine, stacks, stackStep, type Mill } from './lumber.ts'
import { pilotId } from './pilot.ts'

const steel = 0x34464a, iron = 0x233035, rail = 0x90a5a1, cream = 0xffedc5
const yellow = 0xffb528, shade = 0xbb6719, teal = 0x146f71, mint = 0x73ffc0
const paint = (bay: number) => bay < 0 ? 0x328ec1 : 0xe85822
const stripes = (bay: number) => bay < 0 ? 0x73ddff : 0xff9d56
const { x: cx, y: cy, lot } = riverside.sawmill
const sides = [-1, 1]

function hazard(m: Mesh, left: number, y: number, z: number, count: number) {
  m.sheet(left, y, z, count * .36 + .13, .18, iron)
  for (let i = 0; i < count; i++) {
    const x = left + i * .36
    m.quad([x, y, z + .006], [x + .17, y, z + .006], [x + .33, y + .18, z + .006], [x + .16, y + .18, z + .006], yellow)
  }
}

// Roll the short feed table and two sets of bearers onto the gangway
// of the same room the pilot can walk through when the crane is idle.
function workingFloor() {
  const m = interiorMesh(floorPlan('sawmill', 0, lot.envelope))
  m.material = 8
  m.sheet(-80, -80, -.21, 160, 160, 0x142727)
  // Roller table with a chain drive and one open end.
  m.box(-7.94, -.54, .04, 5.53, 1.08, .18, iron)
  for (const side of sides) {
    m.box(-7.97, side * .68 - .07, .015, 5.64, .14, .34, teal)
    m.sheet(-7.97, side * .68 - .03, .36, 5.64, .06, rail)
    for (const x of [-7.89, -6.47, -2.42]) m.box(x, side * .74 - .06, 0, .13, .12, .41, yellow)
  }
  for (let i = 0; i < 19; i++) {
    const x = -7.79 + i * .293
    m.tube([x, -.63, .253], [x, .63, .253], .107, i % 2 ? rail : 0xb6c5bb)
  }
  for (const side of sides) {
    const x = rackX, y = rackY * side
    m.sheet(x - 2.04, y - .847, .012, 4.08, 1.694, paint(side))
    m.sheet(x - 1.93, y - .756, .022, 3.86, 1.512, 0x596661)
    for (const i of sides) {
      m.box(x + 1.29 * i - .098, y - .74, .025, .196, 1.48, .125, 0x75452b)
      for (const j of sides) {
        const u = x + 1.82 * i
        m.box(u - .072, y + .69 * j - .074, .02, .144, .148, .38, iron)
        m.sheet(u - .075, y + .69 * j - .075, .404, .15, .15, stripes(side))
      }
    }
    // The white bars also identify the bay without relying on colour.
    for (let i = 0; i < (side < 0 ? 1 : 2); i++) m.sheet(x - (side < 0 ? .07 : .23) + i * .32, y - .43, .033, .15, .86, cream)
    for (const i of sides) {
      const u = x + i * .86
      for (const j of sides)
        m.quad([u, y, .032], [u + .35 * i, y + j * .35, .032], [u + .21 * i, y + j * .35, .032], [u - .14 * i, y, .032], cream)
    }
  }
  // Leon controls the latches from the apron below the safety stripe.
  for (const s of sides) {
    for (let j = 0; j < 8; j++) m.sheet(1.03 * s - .032, -1.72 + j * .75, .012, .064, .39, 0xf3db92)
    const x = 7.57 * s
    for (const y of [-5.3, 5.83]) {
      m.box(x - .19, y - .18, .015, .38, .36, .21, iron)
      m.box(x - .104, y - .12, .18, .208, .24, 4.07, steel)
      for (let i = 0; i < 3; i++) m.box(x - .11, y - .129, .4 + i * .31, .22, .258, .16, yellow)
      m.box(x - .18, y - .14, 4.16, .36, .28, .34, shade)
    }
    m.box(x - .14, -5.59, 4.2, .28, 11.7, .17, steel)
    m.box(x - .045, -5.59, 4.37, .09, 11.7, .086, rail)
  }
  hazard(m, -1, 3.82, .014, 5)
  m.sheet(-.97, safetyLine - .61, .012, 1.89, 1.37, teal)
  m.sheet(-.88, safetyLine - .52, .018, 1.71, 1.19, 0x769a88)
  // Operator's console, switch guard, levers and emergency stop.
  m.box(4.74, 4.9, 0, 1.46, .68, 1, steel)
  m.box(4.67, 4.86, 1, 1.6, .79, .12, yellow)
  m.box(4.81, 4.88, 1.12, 1.27, .7, .03, iron)
  for (const x of [5.19, 5.74]) {
    m.tube([x, 5.39, 1.12], [x, 5.33, 1.32], .023, rail)
    m.cone(x, 5.33, 1.28, .057, .065, .106, steel)
    m.sheet(x - .15, 4.98, 1.16, .3, .15, 0x82c7a8)
  }
  m.cone(6.11, 5.13, 1.14, .11, .12, .12, 0xf24820)
  hazard(m, 2.13, 3.82, .014, 11)
  const placed = new Mesh()
  placed.transform = ([x, y, z]) => [cx + x, cy + y, z]
  placed.stamp(m)
  return new Float32Array(placed.data)
}

// Three courses of sawn boards on two stickers. The dark seams are
// real gaps, so the boards read from the end as well as from overhead.
function parcel(side: number) {
  const m = new Mesh()
  m.material = 8
  const grain = [0xe1a263, 0xd38a4f, 0xf3bd7e, 0xeeb36d, 0xc7894b]
  for (let i = 0; i < 3; i++) {
    const z = i * .158 + .07
    for (let j = 0; j < 5; j++) {
      const x = -1.65 + ((j + i * 2) % 3) * .016, y = -.53 + j * .214
      m.box(x, y, z, 3.28, .199, .145, grain[(i * 3 + j * 2) % grain.length])
      if (i === 2) m.sheet(x + .27 + (j % 3) * .22, y + .09, z + .15, .87 + j * .18, .014, 0xbb773d)
    }
  }
  for (const s of sides) {
    const x = s * 1.12
    m.box(x - .084, -.52, 0, .168, 1.04, .07, 0x9f643b)
    m.box(x - .074, -.55, .048, .148, 1.1, .5, paint(side))
    m.sheet(x - .014, -.55, stackStep, .028, 1.1, stripes(side))
    m.box(x - .072, -.564, .255, .144, .042, .125, steel)
  }
  m.sheet(-.406, -.19, .536, .812, .38, paint(side))
  for (let i = 0; i < (side < 0 ? 1 : 2); i++) m.sheet((side < 0 ? -.04 : -.132) + i * .18, -.13, .545, .084, .26, cream)
  return m
}

function hoist(m: Mesh, lift: Mill) {
  const { x, y, z, swingX, swingY } = lift
  const u = x + swingX, v = y + swingY
  const travel = ease(Math.min(1, lift.tying / latchTime))
  const lock = lift.stage === 'rig' ? travel : lift.stage === 'strap' ? 1 - travel : Number(rigged(lift))
  const lit = lock === 1 || (landing(lift).ready && (lift.stage === 'empty' || lift.stage === 'loaded'))
  // A travelling bridge and a second carriage along its flange.
  m.box(-7.57, y - .091, 4.59, 15.14, .182, .18, shade)
  m.box(-7.57, y - .15, 4.76, 15.14, .3, .071, yellow)
  for (const i of sides) {
    m.box(i * 7.57 - .26, y - .61, 4.45, .52, 1.22, .22, shade)
    hazard(m, i * 7.57 - .25, y - .11, 4.68, 1)
    m.box(x + .42 * i - .075, y - .354, 4.31, .15, .708, .67, steel)
    m.tube([x + .215 * i, y, 4.38], [u + .097 * i, v, z + .59], .028, iron, 5)
    m.tube([u, v, z + .61], [u + i * 1.12, v, z + .09], .028, steel, 5)
    m.box(u + i * 1.12 - .079, v - .116, z + .02, .158, .232, .15, shade)
    for (const j of sides) {
      const jaw = v + (.72 - .13 * lock) * j
      const edge = z + .07 - .33 * lock
      const a = u + i * 1.12
      m.tube([a, v, z + .088], [a, jaw, z + .09], .041, steel, 5)
      m.box(a - .058, jaw - .04, edge, .116, .08, z + .14 - edge, yellow)
      m.box(a - .061, jaw - (j === 1 ? .123 : .03), edge, .122, .153, .06, iron)
    }
  }
  m.box(x - .483, y - .358, 4.96, .966, .716, .148, yellow)
  hazard(m, x - .414, y - .085, 5.117, 2)
  m.cone(x, y + .275, 5.11, .118, .096, .137, lit ? mint : 0xff6028)
  m.box(u - 1.13, v - .069, z + .105, 2.26, .138, .115, yellow)
  m.box(u - .17, v - .124, z + .24, .34, .248, .384, iron)
  m.cone(u, v, z + .18, .13, .095, .11, lit ? mint : yellow)
}

function sawyer(lift: Mill, time: number): BoardingPose {
  if (lift.moving) {
    // patrol's running stride is one metre. Advancing by distance keeps
    // the boots planted if the operator stops and resumes mid-lift.
    const gait = patrol((4 + lift.stride) * .54 * .62, 300, 2, true)
    return { gait, duck: 0, reach: 0 }
  }
  if (lift.tying) {
    const bend = Math.sin(Math.PI * ease(Math.min(1, lift.tying / latchTime)))
    return {
      duck: .1 * bend, reach: .12, elbowDown: .74,
      hand: side => [.38, side * (.19 - .13 * bend), 1.26 - .08 * bend],
    }
  }
  const wave = .5 + .5 * Math.sin(time * 5.6)
  if (lift.stage === 'hoist' || lift.stage === 'done') {
    return {
      duck: 0, reach: .12, look: -.23, elbowDown: .26,
      hand: side => side < 0 && lift.stage !== 'done' ? [.054, -.32, .89]
        : [.27, (.43 + .18 * wave) * side, 1.81 + .196 * wave],
    }
  }
  if (lift.stage === 'loaded' || lift.stage === 'empty') {
    const mark = landing(lift)
    // Point in the direction the hook must travel. Leon turns with the
    // crane, so convert the cue into his current shoulder frame.
    const turn = Math.atan2(mark.missY, mark.missX) - lift.helperYaw
    const right = Math.sin(turn), reach = .54 + .09 * wave
    return {
      duck: 0, reach: .06, look: -.16, elbowDown: .42,
      hand: side => {
        if (mark.ready) return [.07, side * .82, 1.51]
        if (mark.aligned) return [.42, side * .34, 1.34 + .08 * wave]
        if (side * right < 0) return [.1, .31 * side, .87]
        return [Math.max(-.22, Math.cos(turn) * reach), .24 * side + right * reach, 1.55 + .13 * wave]
      },
    }
  }
  return { duck: 0, reach: 0 }
}

let floor: Float32Array | undefined
let packets: Mesh[] | undefined
export function drawSortingFloor(m: LiveMesh, f: Flight, lift: Mill, view: View, pixelRatio: number) {
  beginActors(m, view, pixelRatio)
  const initial = m.transform, material = m.material
  m.appendWorld(floor ??= workingFloor())
  packets ??= [parcel(-1), parcel(1)]
  function pack(x: number, y: number, z: number, side: number) {
    m.transform = ([u, v, a]) => [cx + x + u, cy + y + v, z + a]
    m.stamp(packets![side < 0 ? 0 : 1])
  }
  for (const side of sides) for (let j = 0; j < stacks(lift, side); j++)
    pack(rackX, side * rackY, .15 + j * stackStep, side)
  if (rigged(lift)) pack(lift.x + lift.swingX, lift.y + lift.swingY, lift.z - stackStep, band(lift))
  else if (lift.placed < lift.pattern.length) {
    const feed = lift.stage === 'raise' ? ease(Math.min(1, lift.elapsed / .29)) : 1
    pack(feederX - 2 * (1 - feed), 0, .36, band(lift))
  }
  m.transform = ([x, y, z]) => [cx + x, cy + y, z]
  m.material = 8
  hoist(m, lift)
  m.transform = p => p
  const leon = f.staff.find(a => a.profile.id === 'leon')
  traveller(m, f, [cx + lift.helperX, cy + lift.helperY, 0], lift.helperYaw, 0, sawyer(lift, f.time), leon)
  traveller(m, f, [cx + 5.47, cy + 5.84, 0], -Math.PI / 2, pilotId, {
    duck: .088, reach: .19,
    hand: side => [.47 - .028 * lift.vy, side * .28 + .031 * lift.vx, 1.31],
  })
  m.transform = initial
  m.material = material
  m.aircraftStart = m.aircraftShell = m.shadowLength = m.solidLength = m.length
  return m.buffer.subarray(0, m.length)
}
