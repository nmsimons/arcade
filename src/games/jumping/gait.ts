// Locomotion gait blend shared by the movement step and the poses.
import { TUNING } from './movementTuning.ts'

export interface GaitPose { speed: number; moving: number; run: number; air: number; jog?: number }
export function gaitPose(vx: number, airborne = false): GaitPose {
  const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t) }
  const speed = Math.min(1, Math.abs(vx) / TUNING.runSpeed)
  return { speed, moving: smooth(speed * 6), run: runBlend((speed - TUNING.walkSpeed / TUNING.runSpeed) / .4), air: Number(airborne) }
}
/** Keep precision walking up to the selected walk speed, then break into a jog at once instead of retaining a
 * walking stride through most of the analog range. Easing in (smoothstep) drew a hurried walking step up to about
 * 185; easing out leaves the walk at full slope, so about 155 already jogs, and still settles into the full run
 * at the same speed. The motor speed itself is unchanged. */
function runBlend(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * (2 - t)
}
