// Going through a doorway in the back wall as a movement in depth (docs/jumping-3d-renderer.md, section 8). Drawing
// only: the run's exit and entrance keep their own positions and times. Going in, the robot turns its back to us as
// the bus passenger does and walks away into the opening; coming out, it steps out toward us in profile.
import { SHIN, THIGH, TAU, smooth } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import { limbOnBend, limbReach } from '../limbPose.ts'
import type { Point } from '../limbPose.ts'
import { busPassengerPose, rearWalkingPose } from './passengerPose.ts'

/** How far one stride (two steps) carries the robot through the depth. */
const STRIDE = 44
/** Within the exit's 0.85 seconds: the turn as it reaches the door's middle, then the walk in. */
const TURN: readonly [number, number] = [.05, .35], WALK: readonly [number, number] = [.35, .85]
/** The share of the walk spent getting up to pace. */
const PICK_UP = .3
/** The doorway's dark takes the robot over the last of its walk. */
const FADE: readonly [number, number] = [.6, .85]
const span = (t: number, [from, to]: readonly [number, number]) => Math.max(0, Math.min(1, (t - from) / (to - from)))

/** How far through the depth the robot going in has walked, 0 at the play plane to 1 in the opening. */
export function doorwayWalkIn(elapsed: number) {
  const u = span(elapsed, WALK)
  return u < PICK_UP ? u * u / (2 * PICK_UP) / (1 - PICK_UP / 2) : (u - PICK_UP / 2) / (1 - PICK_UP / 2)
}
/** The robot going in, as the doorway's dark takes it. */
export const doorwayExitOpacity = (elapsed: number) => 1 - smooth(span(elapsed, FADE))

/** Going in: from `walking` (today's pose as it reaches the door's middle), turning its back, then walking away. */
export function doorwayExitPose(walking: AthletePose, elapsed: number, depth: number): AthletePose {
  const turn = span(elapsed, TURN)
  if (turn < 1) return busPassengerPose(walking, turn, 0)
  const walked = doorwayWalkIn(elapsed) * depth
  return rearWalkingPose(walked / STRIDE, Math.min(1, walked / 8))
}

/**
 * Coming out, in profile: each foot in turn lifts and sets down again, the knee coming forward, while the robot
 * comes toward us out of the opening. `progress` runs 0 to 1 over the step out, `depth` is how far it comes.
 */
export function doorwayStepOutPose(pose: AthletePose, progress: number, depth: number): AthletePose {
  const amount = Math.min(1, progress * 4, (1 - progress) * 4)
  if (amount <= 0) return pose
  const turn = smooth(progress) * depth / STRIDE * TAU
  const lifted = (leg: Leg, side: number): Leg => {
    const lift = amount * 2.4 * Math.max(0, Math.sin(turn + (side < 0 ? 0 : Math.PI)))
    if (lift < .01) return leg
    const end: Point = [leg.end[0] + lift * .4, leg.end[1] - lift]
    return { ...leg, ...limbOnBend(limbReach(leg.root, end, THIGH, SHIN, leg.endDepth ?? 0), [1, 0, 0]), planted: false }
  }
  return { ...pose, frontLeg: lifted(pose.frontLeg, -1), backLeg: lifted(pose.backLeg, 1) }
}
