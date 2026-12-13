// Going through a doorway in the back wall as a movement in depth (docs/jumping-3d-renderer.md, section 8). Drawing
// only: the run's exit and entrance keep their own positions and times. Going in, the robot turns its back to us as
// the bus passenger does and takes one long step away into the opening; coming out, it takes one long step out toward
// us in profile. One step each way, not a walk (the owner: "It looks like tiny baby steps. I'd rather it be one big
// step.").
import { SHIN, THIGH, smooth } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import { limbOnBend, limbReach } from '../limbPose.ts'
import type { Point } from '../limbPose.ts'
import { busPassengerPose, rearWalkingPose } from './passengerPose.ts'

/** Within the exit's 0.85 seconds: the turn as it reaches the door's middle, then the step in. */
const TURN: readonly [number, number] = [.05, .35], WALK: readonly [number, number] = [.35, .85]
/** The doorway's dark takes the robot over the last of its step. */
const FADE: readonly [number, number] = [.6, .85]
/** The long step's size against a walking step's (passengerPose.ts rearWalkingPose), and the height a foot lifts stepping out. */
const LONG_STEP = 3, STEP_OUT_LIFT = 7, FULL_DEPTH = 100
const span = (t: number, [from, to]: readonly [number, number]) => Math.max(0, Math.min(1, (t - from) / (to - from)))

/** How far through the depth the robot going in has stepped, 0 at the play plane to 1 in the opening: eased, one step. */
export const doorwayWalkIn = (elapsed: number) => smooth(span(elapsed, WALK))
/** The robot going in, as the doorway's dark takes it. */
export const doorwayExitOpacity = (elapsed: number) => 1 - smooth(span(elapsed, FADE))

/** Going in: from `walking` (today's pose as it reaches the door's middle), turning its back, then one long step away. */
export function doorwayExitPose(walking: AthletePose, elapsed: number): AthletePose {
  const turn = span(elapsed, TURN)
  if (turn < 1) return busPassengerPose(walking, turn, 0)
  // Half a stride is one step: the foot lifts, travels and lands as the body crosses the depth.
  return rearWalkingPose(doorwayWalkIn(elapsed) / 2, 1, LONG_STEP)
}

/**
 * Coming out, in profile: one long step, the leading foot lifting high with the knee coming forward and setting down
 * as the robot comes toward us out of the opening. `progress` runs 0 to 1 over the step out, `depth` is how far it
 * comes: a short way (out of a pod) is a smaller step.
 */
export function doorwayStepOutPose(pose: AthletePose, progress: number, depth: number): AthletePose {
  const lift = STEP_OUT_LIFT * Math.min(1, Math.abs(depth) / FULL_DEPTH + .35) * Math.sin(Math.PI * smooth(Math.max(0, Math.min(1, progress))))
  if (lift < .01) return pose
  const leg = pose.frontLeg, end: Point = [leg.end[0] + lift * .4, leg.end[1] - lift]
  const lifted: Leg = { ...leg, ...limbOnBend(limbReach(leg.root, end, THIGH, SHIN, leg.endDepth ?? 0), [1, 0, 0]), planted: false }
  return { ...pose, frontLeg: lifted }
}
