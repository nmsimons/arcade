import type { Prop } from './challenge.ts'
import type { Platform } from './model.ts'
import { TUNING } from './model.ts'
import { groundAt, type GroundSurface } from './terrain.ts'
import { BOX_RESTING_ANGLE_TOLERANCE, propWidth } from './propGeometry.ts'

/**
 * Two flat contacts under the base distinguish a resting face from a balancing corner. `except`, when given, is a
 * solid left out of `solids`, as if filtered away, without a copy of the list.
 */
export function flatBoxSupport(b: Prop, solids: readonly Platform[], allowRestingTilt = false, except?: Platform) {
  const others = except ? (surface: GroundSurface) => surface.platform !== except : undefined
  const left = groundAt(solids, b.x - propWidth(b) * .4, b.y, .25, others)
  const right = groundAt(solids, b.x + propWidth(b) * .4, b.y, .25, others)
  if (!left || !right) return null
  // A grip tolerates the supporting crates' resting solver tilt. Squaring a
  // crate still requires horizontal supports, so it cannot open a contact gap
  // by flattening one layer independently of the rest of its stack.
  const flat = (surface: typeof left) => Math.abs(surface.angle)
    < (allowRestingTilt && surface.platform.looseProp ? BOX_RESTING_ANGLE_TOLERANCE : 1e-6)
  const heightTolerance = .001 + (allowRestingTilt && (left.platform.looseProp || right.platform.looseProp)
    ? b.size * .8 * BOX_RESTING_ANGLE_TOLERANCE : 0)
  return flat(left) && flat(right) && Math.abs(left.y - right.y) < heightTolerance ? left.y : null
}

export function canHangFromBox(b: Prop, solids: readonly Platform[], own?: Platform) {
  const flatAngle = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2)
  return b.kind === 'box' && !b.gadget && b.size >= TUNING.hangReach + 4 && b.grounded
    && Math.abs(b.angle - flatAngle) <= BOX_RESTING_ANGLE_TOLERANCE && Math.abs(b.angularVelocity) < .01
    && Math.abs(b.vy) < 2 && flatBoxSupport(b, solids, true, own) !== null
}
