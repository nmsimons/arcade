import type { Limb, Point } from './limbPose.ts'
import type { AthleteOutline } from './athleteDraw.ts'

/** Size relative to the first hand study. The mitt's half-depth across the
 * palm is 1.275, which fills the 1.6-unit contact depth at this size. */
export const ANDROID_HAND_SIZE = 1.25
export const HAND_CLEARANCE_REACH = 2.1 * ANDROID_HAND_SIZE

/** The existing wrist/palm frame is shared by art and contact clearance. */
export function handGeometry(limb: Limb) {
  const forearmAngle = Math.atan2(limb.end[1] - limb.joint[1], limb.end[0] - limb.joint[0])
  const angle = limb.handAngle ?? forearmAngle
  const palm: Point = limb.hand ?? [limb.end[0] + Math.cos(angle) * 1.4, limb.end[1] + Math.sin(angle) * 1.4]
  return { palm, angle }
}

/** An open working palm points its fingers up the face. Its wrist joins the
 * heel of the hand while the existing palm contact keeps its 1.6-unit depth. */
export function pushPalmFrame(point: Point, normal: Point) {
  return { wrist: [point[0] + normal[0] * 2.8 + normal[1] * .7,
    point[1] + normal[1] * 2.8 - normal[0] * .7] as Point,
    palm: [point[0] + normal[0] * 1.6, point[1] + normal[1] * 1.6] as Point,
    angle: Math.atan2(normal[0], -normal[1]) }
}

/** A plain mitt: one rounded block with no thumb, fingers or pad, so it reads
 * as a hand at gameplay scale. A closed hand is a short, full fist; an open one
 * is longer and a little flatter. Its depth fits the original contact plane.
 * The contour winds with the other joint artwork so overlaps remain solid. */
export function traceAndroidHand(path: Pick<AthleteOutline, 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'closePath'>, limb: Limb, scale = 1) {
  scale *= ANDROID_HAND_SIZE
  const open = Math.max(0, Math.min(1, limb.handOpen ?? 0))
  const blend = (a: number, b: number) => a + (b - a) * open
  const { palm, angle } = handGeometry(limb), cos = Math.cos(angle), sin = Math.sin(angle)
  const at = (x: number, y: number): Point => [palm[0] + (x * cos - y * sin) * scale, palm[1] + (x * sin + y * cos) * scale]
  const heel = -1.35, tip = blend(1.75, 2), half = blend(1.275, 1.2), back = .75, front = blend(1.1, .95)
  path.moveTo(...at(heel, half - back))
  path.quadraticCurveTo(...at(heel, half), ...at(heel + back, half))
  path.lineTo(...at(tip - front, half))
  path.quadraticCurveTo(...at(tip, half), ...at(tip, half - front))
  path.lineTo(...at(tip, front - half))
  path.quadraticCurveTo(...at(tip, -half), ...at(tip - front, -half))
  path.lineTo(...at(heel + back, -half))
  path.quadraticCurveTo(...at(heel, -half), ...at(heel, back - half))
  path.closePath()
}
