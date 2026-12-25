import type { BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import { ease } from './gait.ts'
import { transferPose } from './poseTransfer.ts'

// Fold over the planted feet, tip onto one hip, then let the upper leg
// and arm settle. All limbs still use the ordinary suit and joint solvers.
export function fallPose(f: Flight, fall: NonNullable<Flight['fall']>) {
  const p = f.pilot, t = p.travel
  const time = f.time - fall.start
  const side = fall.side
  const fold = ease(time / .165)
  const tip = Math.max(0, Math.min(1, (time - .076) / .445))
  const hit = tip * tip
  const settle = ease((time - .49) / .34)
  const recoil = .055 * Math.sin(Math.PI * ease((time - .521) / .145))
  const roll = (1.59 * hit - recoil) * side
  const sin = Math.sin(roll), cos = Math.cos(roll)
  const height = .39 + .36 * settle
  const tuck = .68 - .42 * settle
  const crumple: BoardingPose = {
    hips: height, hipX: -.087 + .06 * settle, shift: 0,
    roll: side * (-.24 + .36 * hit), twist: side * .095,
    duck: tuck, reach: 0, look: -.19 + .11 * settle, glance: .16 * side,
    kneeOut: .23 - .31 * hit, elbowDown: .72, palm: 1,
    elbowPole: d => d === side ? [-.25, side * (.48 - .95 * hit), -.92] : undefined,
    foot: d => ({
      x: d === side ? .17 - .24 * settle : -.21 + .41 * settle,
      y: d * (.167 - .055 * hit), yaw: .14 * d,
      pitch: d === side ? -.16 - .29 * settle : -.56 + .35 * settle,
      clearance: d === side ? 0 : .07 * hit + .072 * settle,
    }),
    // The downhill glove braces, slides away and comes to rest in
    // front of the visor. The other arm falls across the chest.
    hand: d => d === side
      ? [.37 + .28 * hit, side * (.43 - .32 * hit), .14 + .75 * hit + .35 * settle]
      : [.51 - .13 * settle, side * (-.39 + .45 * settle), .61 + .05 * hit + .31 * settle],
  }
  const from = t.transfer
  const pose = from && fold < 1 ? transferPose({ ...from, duration: .165, start: 0 }, crumple, time) : crumple
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const offset = side * (.072 * fold + .30 * hit)
  // Pivot on the outside of the boot, then the padded hip. Keep the
  // rotation rigid so the helmet, pack and sleeves follow the same arc.
  const immersion = t.mode === 'swim' ? .46 * ease(time / .52) : 0
  const frame = ([x, y, z]: Point): Point => {
    const across = (y - p.y) * c - (x - p.x) * s
    const delta = across * (cos - 1) + (z - p.z - height) * sin + offset
    const up = (z - p.z) * cos - across * sin + .24 * Math.abs(sin)
    return [x - s * delta, y + c * delta, p.z + up - immersion + fall.slope * (delta + across) * fold]
  }
  return { pose, frame }
}
