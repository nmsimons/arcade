import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import { pilotPose } from './footwork.ts'
import { ease } from './gait.ts'
import type { Mesh } from './geometry.ts'
import { stations } from './story/stations.ts'

// The drafting gate is off its hinges against the front of the shed.
// Art holds the top rail. Joy slides the bolt with her free hand.
const { gateHinge, gateLatch } = stations
const y = gateLatch.y - .56
const bolt = gateLatch.x + .44

function slide(t: number) {
  const s = t % 6
  return .19 * ease((s - 1.4) / .47) * ease((3.3 - s) / .32)
}

export function gatePose(a: Flight['staff'][number], time: number, fitted: boolean): BoardingPose | undefined {
  const art = a.profile.id === 'art'
  const spot = art ? gateHinge : gateLatch
  if ((!art && a.profile.id !== 'joy') || !a.trip?.wait || Math.hypot(a.x - spot.x, a.y - spot.y) > .04) return
  const pose: BoardingPose = pilotPose(a)
  pose.elbowDown = .77
  pose.gripWeight = () => 1
  if (art) {
    pose.hand = side => [.54, side * .275, 1.29]
    pose.glance = .63 + .16 * Math.sin(time * 2)
    pose.look = -.23
  } else {
    pose.look = -.46
    pose.duck = .19
    pose.twist = .17
    pose.hand = side => side < 0 ? [.55, -.25, 1.29] :
      fitted ? [.41, bolt - a.x - slide(time), .97] : [.49, .46, 1.12 + .073 * Math.cos(5 * time)]
  }
  return pose
}

export function musterGate(m: Mesh, time: number, fitted: boolean) {
  const left = gateHinge.x - .5, w = 3.02
  const timber = 0xce8b48, dark = 0x7a4934, steel = 0x38454a, zinc = 0xd9d9ca
  for (let i = 0; i < 4; i++) m.box(left, y - .086, .07 + i * .36, w, .082, .14, timber)
  for (const x of [left, left + w - .14]) m.box(x, y - .006, 0, .14, .074, 1.3, dark)
  m.tube([left + .11, y, .14], [left + w - .11, y, 1.22], .056, dark, 5)
  for (const z of [.12, 1.19]) {
    m.box(left - .087, y + .073, z, .55, .027, .074, steel)
    m.cone(left - .062, y + .09, z - .033, .048, .048, .15, zinc, 7)
  }
  if (fitted) {
    m.box(bolt - .32, y, .78, .62, .081, .19, steel)
    for (const x of [bolt - .29, bolt + .15]) m.box(x, y + .065, .79, .076, .082, .17, zinc)
    const x = bolt - slide(time)
    m.box(x - .36, y + .083, .834, .73, .064, .072, 0xf9be41)
    m.box(x - .041, y + .134, .857, .082, .043, .21, 0xf34c29)
  } else {
    // Art's old fix, several turns of wire twisted around the stile.
    for (let i = 0; i < 4; i++)
      m.tube([bolt, y + .049, 1.08 + .059 * i], [left + w, y + .103, 1.2 - .049 * i], .019, steel, 5)
  }
}
