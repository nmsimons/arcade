import type { Flight } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import type { Mesh } from './geometry.ts'
import { at, worldPoint } from './buildings/axes.ts'
import { sill } from './errands.ts'
import { walkAt } from './buildings/walking.ts'
import { homeLot } from './home.ts'
import { ease } from './gait.ts'
import { supperTonight } from './summerCalendar.ts'

// Jason offered to cook next Thursday. The two kitchens have the same
// chart table turned different ways. Work at the free end, clear of the mug.
export function workbench(f: Flight) {
  const day = f.day
  if (!day?.shift?.firstWeek?.answered.includes('supper') || !supperTonight(day.morning)) return
  const lot = homeLot(day)
  if (f.rooms?.cut?.lot !== lot) return
  const p = walkAt(lot)(0).floor.props.find(p => p.item === 'charts')!
  const center = worldPoint(lot, p.x, p.y)
  const yaw = lot.turn + p.turn * Math.PI / 2
  return { x: center.x - 1.22 * Math.cos(yaw), y: center.y - 1.22 * Math.sin(yaw), z: lot.z + sill, yaw }
}

export const sandingTime = 6.4
const surface = .886
type Bench = NonNullable<ReturnType<typeof workbench>>

// Four strokes, feel along the grain with the other hand, then go back
// over the one spot he can still feel. Hands and block use the same path.
export function sandingStroke(time: number) {
  const first = Math.min(1, Math.max(0, (time - .27) / 1.78))
  const finish = Math.min(1, Math.max(0, (time - 3.87) / 1.04))
  const pass = Math.sin(first * Math.PI * 4) ** 2 + .72 * Math.sin(finish * Math.PI * 2) ** 2
  const speed = Math.sin(first * Math.PI * 8) + .62 * Math.sin(finish * Math.PI * 4)
  const check = ease((time - 2.1) / .63) * ease((3.94 - time) / .44)
  const lift = ease((time - 4.93) / .58)
  return { pass, check, lift, speed, x: .457 + .231 * pass, y: .088 + .13 * check + .021 * first }
}

export function sandingPose(bench: Bench, time: number) {
  const { x, y, pass, check, lift } = sandingStroke(time)
  const reach = ease(time / .26) * (1 - lift)
  const pose: BoardingPose = {
    duck: .35 + .21 * check + .12 * pass - .23 * lift, reach: .51, look: -.46, glance: .12 - .19 * check,
    palm: .92, elbowDown: .66, elbowOut: .32, twist: -.1 * pass + .12 * check,
    hand: side => side === 1 ? [x + .14 * lift, y + .146 * lift, surface + .098 + .09 * (1 - reach) -
      .16 * lift ** 2] : [.5 + .179 * check, -.248 + .287 * check, surface + .028],
    grip: side => ({ axis: [0, -side, 0], amount: 0, support: true }),
    foot: side => ({ x: -.073 * side, y: .148 * side, clearance: 0, yaw: .18 * side, pitch: 0 }),
  }
  return { ...bench, pose }
}

// First on the Harts’ counter, then at the far end of Jason’s table.
export function supperBowls(m: Mesh, x: number, y: number, base: number) {
  const rims = [0x0f7069, 0xb74d34, 0x2d6792, 0x0f7069]
  for (const [i, color] of rims.entries()) {
    const z = base + .052 * i
    if (i < rims.length - 1) {
      m.cone(x, y, z, .072, .143, .085, 0xffefc9, 12)
      m.cone(x, y, z + .085, .146, .146, .017, color, 12)
    } else {
      // At kitchen height Jason can see into the top one.
      const edge = (k: number, r: number, h: number): [number, number, number] =>
        [x + r * Math.cos(k * Math.PI / 6), y + r * Math.sin(k * Math.PI / 6), z + h]
      const ring = (r: number, h: number, next: number, height: number, paint: number) => {
        for (let k = 0; k < 12; k++) m.quad(edge(k, r, h), edge(k + 1, r, h),
          edge(k + 1, next, height), edge(k, next, height), paint)
      }
      ring(.072, 0, .146, .085, 0xffefc9)
      ring(.146, .085, .146, .102, color)
      ring(.146, .102, .13, .102, color)
      ring(.13, .102, .068, .018, 0xf3ddb4)
      m.cone(x, y, z, .068, .068, .018, 0xd4b992, 12)
    }
  }
}

export function tableLeaf(m: Mesh, bench: Bench, time: number) {
  const { x, y } = sandingStroke(time)
  m.material = 8
  at(m, bench.x, bench.y, bench.z, bench.yaw, () => {
    // Rest the new leaf on two battens above the folded map.
    for (const y of [-.381, .338]) m.box(.388, y, .77, 1.23, .045, .066, 0x704229)
    for (const [i, wood] of [0xbd733e, 0xe49c50, 0xd28a45, 0xe4a85f].entries()) {
      const v = -.427 + i * .214
      m.box(.324, v, surface - .05, 1.334, .21, .05, wood)
      for (let j = 0; j < 3; j++)
        m.sheet(.385 + j * .247, v + .021 + Math.sin(i + 2 * j) * .014, surface + .002, .175 + i * .048, .009, 0xa86735)
    }
    supperBowls(m, 1.192, -.203, surface)
    m.box(x - .1, y - .059, surface, .2, .118, .018, 0x963a22)
    m.box(x - .088, y - .052, surface + .018, .176, .104, .052, 0x67422c)
  })
}
