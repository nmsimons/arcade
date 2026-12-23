import { at } from './buildings/axes.ts'
import { cream, hazard, iron, mint, paint, rail, shade, steel, stripes, yellow } from './buildings/millFixtures.ts'
import type { BoardingPose } from './crew.ts'
import { ease, patrol } from './gait.ts'
import { Mesh } from './geometry.ts'
import { band, craneDesk, feederX, feederZ, landing, latchTime, leverTip, openMill, pickup, rigged, runwayX, seat, stackStep, type Mill } from './lumber.ts'

const sides = [-1, 1]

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
    m.box(x - .107, -.55, .048, .214, 1.1, .5, paint(side))
    m.sheet(x - .025, -.55, stackStep, .05, 1.1, stripes(side))
    m.box(x - .072, -.564, .255, .144, .042, .125, steel)
  }
  // Keep the mill stamp clear of the spreader bar even under load.
  m.sheet(-.39, .078, .536, .78, .426, paint(side))
  for (let i = 0; i < (side < 0 ? 1 : 2); i++) {
    const x = (side < 0 ? -.05 : -.16) + i * .22
    m.sheet(x, .142, .545, .10, .30, cream)
  }
  return m
}

function hoist(m: Mesh, lift: Mill) {
  const { x, y, z, swingX, swingY } = lift
  const u = x + swingX, v = y + swingY
  const travel = ease(Math.min(1, lift.tying / latchTime))
  const lock = lift.stage === 'rig' ? travel : lift.stage === 'strap' ? 1 - travel : Number(rigged(lift))
  const lit = lock === 1
  // A travelling bridge and a second carriage along its flange.
  m.box(-runwayX, y - .091, 4.59, 2 * runwayX, .182, .18, shade)
  m.box(-runwayX, y - .15, 4.76, 2 * runwayX, .3, .071, yellow)
  for (const i of sides) {
    m.box(i * runwayX - .26, y - .61, 4.45, .52, 1.22, .22, shade)
    hazard(m, i * runwayX - .25, y - .11, 4.68, 1)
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
  // The witness stripe turns with the rope drum as the cable pays out.
  const drum = (2.75 - z) / .162
  m.tube([x - .92, y, 4.98], [x - .47, y, 4.98], .162, steel)
  const vDrum = y + .162 * Math.sin(drum), zDrum = 4.98 + .162 * Math.cos(drum)
  m.tube([x - .86, vDrum, zDrum], [x - .53, vDrum, zDrum], .026, cream, 5)
  for (const a of [-.94, -.54]) {
    m.box(x + a, y - .23, 4.83, .067, .46, .324, shade)
    m.sheet(x + a, y - .18, 5.158, .067, .36, yellow)
  }
  for (let i = 0; i < 4; i++) m.sheet(x - .33 + .174 * i, y - .28, 5.12, .091, .111, iron)
  m.cone(x, y + .275, 5.11, .118, .096, .137, lit ? mint : 0xff6028)
  m.box(u - 1.13, v - .069, z + .105, 2.26, .138, .115, yellow)
  m.box(u - .17, v - .124, z + .24, .34, .248, .384, iron)
  m.cone(u, v, z + .18, .13, .095, .11, lit ? mint : yellow)
}

export function sawyer(lift: Mill, time: number): BoardingPose {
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
  if (lift.signal && lift.until - lift.elapsed > 1.5) {
    return {
      duck: 0, reach: .1, elbowDown: .56,
      hand: side => [.41 + .06 * side, -side * (.12 + .08 * wave), 1.63 + .09 * wave],
    }
  }
  if (lift.stage === 'hoist' || lift.stage === 'done') {
    return {
      duck: 0, reach: .12, look: -.23, elbowDown: .26,
      hand: side => side < 0 && lift.stage !== 'done' ? [.054, -.32, .89]
        : [.27, (.43 + .18 * wave) * side, 1.81 + .196 * wave],
    }
  }
  if (lift.stage === 'loaded' || lift.stage === 'empty' || lift.stage === 'lower' || lift.stage === 'hook') {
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

// The stock and tackle stay in the room when the pilot releases the
// controls. The floor, its fixtures, actors and shadows use the regular
// building renderer, including the view through an open door.
const idle = openMill(0)
let packets: Mesh[] | undefined
export function drawCrane(m: Mesh, lift: Mill = idle, reserved = false) {
  packets ??= [parcel(-1), parcel(1)]
  function pack(x: number, y: number, z: number, side: number) {
    at(m, x, y, z, 0, () => m.stamp(packets![side < 0 ? 0 : 1]))
  }
  for (let i = 0; i < lift.placed; i++) {
    const { x, y, z } = seat(lift, i)
    pack(x, y, z, lift.pattern[i])
  }
  if (rigged(lift)) pack(lift.x + lift.swingX, lift.y + lift.swingY, lift.z - stackStep, band(lift))
  else if (lift.placed < lift.pattern.length) {
    const { x, y, z } = pickup(lift)
    const feed = !lift.rest && !lift.waiting && lift.stage === 'raise' ? ease(Math.min(1, lift.elapsed / .29)) : 1
    pack(x - 2 * (1 - feed), y, z, band(lift))
  }
  if (lift.waiting !== undefined && lift.waiting > lift.placed)
    pack(feederX, 0, feederZ, lift.pattern[lift.waiting])
  const material = m.material
  m.material = 8
  hoist(m, lift)
  at(m, craneDesk.x, craneDesk.y, 0, 0, () => {
    for (const side of sides) {
      const { x, y, z } = leverTip(lift, side)
      m.tube([side * .28, .145, 1.16], [x, y, z], .025, rail)
      m.cone(x, y, z - .05, .057, .065, .106, yellow)
    }
  })
  if (lift.operating || reserved) m.material = 31.98
  m.sheet(craneDesk.x - .45, craneDesk.y - .345, 1.163, .9, .048, lift.operating ? mint : reserved ? yellow : steel)
  m.material = material
}
