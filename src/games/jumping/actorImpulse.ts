import { cancelJumpInput } from './model.ts'
import type { Player } from './model.ts'
import type { Vec } from './geometry.ts'
import { startImpactRagdoll } from './athleteAnimation.ts'
import { bodySize } from './sizeFrame.ts'

export const REPULSOR_BOT_IMPULSE = 1100

/** Release grips and add velocity; the normal swept motor resolves the result. */
export function repulsePlayer(actor: Player, direction: Vec) {
  if (Math.hypot(...direction) * REPULSOR_BOT_IMPULSE >= 750 && !actor.waterMotion) {
    startImpactRagdoll(actor, [direction[0] * REPULSOR_BOT_IMPULSE, direction[1] * REPULSOR_BOT_IMPULSE], 'repulsor')
  }
  const gripping = !!(actor.climbing || actor.hang || actor.mantle)
  actor.climbing = null; actor.hang = null; actor.mantle = null; actor.releaseTurn = undefined
  actor.wallJump = null; actor.wallBrace = null; actor.jumpLift = null; actor.pushing = null; actor.pushRig = null
  actor.anim.dryTurn = null; actor.freeFall = null; actor.stepIntent = null; actor.shove = undefined
  actor.grabCooldown = .4; actor.coyote = 0; cancelJumpInput(actor)
  if (gripping || direction[1] * (actor.inverted ? -1 : 1) < -.1) actor.grounded = false
  // A larger body brakes and falls its size times as hard (sizeFrame.ts): the square root of its size in speed
  // carries it as far as a hit carries the player, so a shove still clears room or tips it off a ledge.
  const carry = Math.sqrt(bodySize(actor)), limit = 1300 * carry
  actor.vx = Math.max(-limit, Math.min(limit, actor.vx + direction[0] * REPULSOR_BOT_IMPULSE * carry))
  actor.vy = Math.max(-limit, Math.min(limit, actor.vy + direction[1] * REPULSOR_BOT_IMPULSE * carry))
}

/** Legs taken from under it: the body goes down where it stands. Presentation only, as every ragdoll is. */
export function tripActor(actor: Player, direction: number) {
  startImpactRagdoll(actor, [direction * 520, 0], 'repulsor')
}
