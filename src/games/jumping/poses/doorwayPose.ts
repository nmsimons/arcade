// Going through a doorway in the back wall as a movement in depth (docs/jumping-3d-renderer.md, section 8). Drawing
// only: the run's exit and entrance keep their own positions and times. Both ways it is one side step in profile: the
// robot keeps facing along the room and steps sideways into the opening or out of it. It turned its back and walked in
// for a while; the owner, 2026-12-12: "Door animation should always just be a side step. The turn and walk through is
// awkward."
import { SHIN, THIGH, smooth } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import { limbOnBend, limbReach } from '../limbPose.ts'
import type { Point } from '../limbPose.ts'

/** Within the exit's 0.85 seconds: the step in, once the robot has reached the door's middle. */
const STEP_IN: readonly [number, number] = [.2, .85]
/** The doorway's dark takes the robot over the last of its step. */
const FADE: readonly [number, number] = [.55, .85]
/** The height a foot lifts in the side step, at a doorway's full depth. */
const STEP_LIFT = 7, FULL_DEPTH = 100
const span = (t: number, [from, to]: readonly [number, number]) => Math.max(0, Math.min(1, (t - from) / (to - from)))

/** How far through the depth the robot going in has stepped, 0 at the play plane to 1 in the opening: eased, one step. */
export const doorwayWalkIn = (elapsed: number) => smooth(span(elapsed, STEP_IN))
/** The robot going in, as the doorway's dark takes it. */
export const doorwayExitOpacity = (elapsed: number) => 1 - smooth(span(elapsed, FADE))

/**
 * One side step in profile through `depth`: a foot lifts with the knee coming forward and sets down again as the robot
 * crosses. `progress` runs 0 to 1 over the step; a short way (out of a pod) is a smaller step. Stepping away from us
 * the far leg leads (`away`), stepping toward us the near one.
 */
function sideStep(pose: AthletePose, progress: number, depth: number, away: boolean): AthletePose {
  const lift = STEP_LIFT * Math.min(1, Math.abs(depth) / FULL_DEPTH + .35) * Math.sin(Math.PI * smooth(Math.max(0, Math.min(1, progress))))
  if (lift < .01) return pose
  const leg = away ? pose.backLeg : pose.frontLeg, end: Point = [leg.end[0] + lift * .4, leg.end[1] - lift]
  const lifted: Leg = { ...leg, ...limbOnBend(limbReach(leg.root, end, THIGH, SHIN, leg.endDepth ?? 0), [1, 0, 0]), planted: false }
  return away ? { ...pose, backLeg: lifted } : { ...pose, frontLeg: lifted }
}

/** Going in: from `walking` (today's pose as it reaches the door's middle), one side step away into the opening. */
export const doorwayExitPose = (walking: AthletePose, elapsed: number): AthletePose => sideStep(walking, span(elapsed, STEP_IN), FULL_DEPTH, true)

/** Coming out: one side step toward us out of the opening. `progress` runs 0 to 1, `depth` is how far it comes. */
export const doorwayStepOutPose = (pose: AthletePose, progress: number, depth: number): AthletePose => sideStep(pose, progress, depth, false)
