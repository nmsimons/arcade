// A single side step in profile. Keep the run's authored position, facing and
// timing. All joint targets are in the rig's own units, including for Rbot.
import { SHIN, THIGH, add, armPose, smooth, transferPose } from '../athleteRig.ts'
import type { AthletePose, Leg } from '../athleteRig.ts'
import { limbOnBend, limbReach } from '../limbPose.ts'
import type { Limb, Point } from '../limbPose.ts'

const stepIn = (elapsed: number) => (elapsed - .2) / .65
export const doorwayWalkIn = (elapsed: number) => smooth(stepIn(elapsed))
export const doorwayExitOpacity = (elapsed: number) => 1 - smooth((elapsed - .55) / .3)

// One rounded impulse, at rest at both ends.
const arc = (t: number, start: number, end: number) => Math.sin(Math.PI * smooth((t - start) / (end - start)))

/** The leading foot reaches across first. Weight transfers onto it before
 * the trailing foot comes in. On a pod the trailing foot is still on the
 * raised sill for part of the descent. */
function sideStep(rest: AthletePose, t: number, away: boolean, travel: number, ledge: number): AthletePose {
  if (t <= 0 || t >= 1) return rest
  const lead = arc(t, .04, .6), follow = arc(t, .51, .95)
  const stride = arc(t, .14, .85), load = arc(t, 0, .31), catchWeight = arc(t, .55, .96)
  const dip = .95 * load + 1.45 * stride + 1.25 * catchWeight
  const lean = .75 * load + 1.65 * stride + .65 * catchWeight
  const shift: Point = [.38 * stride, dip]
  const hip = add(rest.hip, shift), waist = add(rest.waist, [lean * .48, dip])
  const shoulder = add(rest.shoulder, [lean, dip + .09 * lean])
  const head = add(rest.head, [lean * 1.2, dip * .88 + .3 * catchWeight])
  const arm = (source: Limb, leading: boolean) => {
    const a = Math.atan2(source.joint[0] - source.root[0], source.joint[1] - source.root[1])
    const b = Math.atan2(source.end[0] - source.joint[0], source.end[1] - source.joint[1])
    const swing = (leading ? -1 : 1) * (.36 * lead - .19 * follow)
    const reach = (leading !== away ? -1 : 1) * (1.8 * stride + .7 * catchWeight)
    return armPose(add(source.root, [lean, dip + .09 * lean]), a + swing, b - a + .18 * stride, reach * .45, reach)
  }
  const leg = (source: Leg, leading: boolean): Leg => {
    const swing = leading ? lead : follow
    // Take up the entrance's horizontal travel in the swinging foot only.
    const plant = leading ? smooth((t - .04) / .56) : smooth((t - .51) / .44)
    const x = travel * (plant - smooth(t)) + (leading ? (away ? 5 : 2.1) : 1.1) * swing
    const lift = leading ? 5.9 * swing : 3.3 * swing + ledge
    const target = add(source.end, [x, -lift])
    const depth = (leading !== away ? -1 : 1) * (4.5 * stride + 1.2 * swing)
    const solved = limbOnBend(limbReach(add(source.root, shift), target, THIGH, SHIN, depth), [1, 0, 0])
    return { ...source, ...solved, footAngle: source.footAngle + swing * (leading ? -.13 : .24), planted: lift < .01 }
  }
  return { ...rest, hip, waist, shoulder, head, headTilt: (rest.headTilt ?? 0) + .085 * load - .04 * lead + .07 * catchWeight,
    frontArm: arm(rest.frontArm, !away), backArm: arm(rest.backArm, away),
    frontLeg: leg(rest.frontLeg, !away), backLeg: leg(rest.backLeg, away) }
}

/** Brake out of the incoming run while centring on the door. A held run
 * pose would otherwise carry the sprint lean and raised fist into the fade. */
export function doorwayExitPose(walking: AthletePose, standing: AthletePose, elapsed: number) {
  const step = sideStep(standing, stepIn(elapsed), true, 0, 0)
  const settle = smooth(elapsed / .29)
  return settle === 1 ? step : settle === 0 ? walking : transferPose(walking, step, [0, 0], settle)
}

export const doorwayStepOutPose = (pose: AthletePose, progress: number, travel: number, ledge: number) =>
  sideStep(pose, progress, false, travel, ledge)
