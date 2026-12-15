import type { Player } from './characterTypes.ts'
import { climbGait } from './climbables.ts'
import { climbFrame, ladderMantleProgress, LEDGE_CATCH_TIME, LEDGE_CLIMB_TIME } from './ledge.ts'

/** The equipped right arm is the rear arm when facing left. Contact slots use
 * the same front/rear order as the rig, wall brace and climbing choreography. */
export function rightArmSupporting(p: Player): boolean {
  const hand = p.facing < 0 ? 1 : 0
  if (p.hang) return true
  if (p.mantle) {
    const m = p.mantle
    let progress = m.descending ? 1 - Math.max(0, (m.time - LEDGE_CATCH_TIME) / LEDGE_CLIMB_TIME) : m.time / LEDGE_CLIMB_TIME
    if (m.ladder) progress = ladderMantleProgress(m.time, m.ladder.entry)
    if (m.step) {
      const step = m.step, t = Math.min(1, m.time / step.duration)
      if (step.rise > 40.01 && !step.climbing) {
        const start = (74 - step.rise) / 100
        progress = start + (1 - start) * t
      } else {
        // stepUpPose uses the lip briefly above a 20-unit rise, and keeps the
        // incoming rope grip during its initial .18 phase of the transfer.
        return step.rise > 20 && t > 0 && t < .48 || !!step.climbing && t < .18
      }
    }
    const frame = climbFrame(progress, m.braced, m.slope, m.crouched, m.inset, m.outwardSlope)
    return (hand ? frame.backRelease : frame.frontRelease) < .999
  }
  if (p.climbing) {
    const c = p.climbing
    // Catching, rappelling and gravity turns keep both rope grips. Traveling hand over hand, a rope hand is
    // free while it reaches to its next hold; hanging still, both hold, even as one slides up beside the other.
    if (c.time < .16 || c.turn || c.wall || (c.wallBlend ?? 0) > .01) return true
    if (c.rope) { const hold = c.holds?.[hand]; return !hold || hold.reach >= 1 || !hold.toward }
    if (c.hangBlend > .01) return true
    return climbGait(c.distance, undefined, c.ladder ? c.ladder.bottom - c.ladder.top : undefined).hands[hand].planted
  }
  if (p.wallBrace?.active && p.wallBrace.hands[hand] > .01) return true
  // The motor's push rig, never the presented one, decides a loaded palm.
  if (p.contacts?.push?.hands && p.pushRig?.palms?.[hand] && (p.pushRig.load ?? 0) > .01) return true
  const motion = p.waterMotion
  if (motion?.ceiling && motion.ceiling.amount > .01 && motion.ceiling.load > 0 && motion.ceiling.hands[hand]) return true
  const recovery = p.freeFall?.recovery
  return recovery != null && recovery >= .18 && recovery < .48
}

/** A stroke, a hold or a throw has both arms. A tool worn on the right forearm goes where that arm goes, and is
 * neither aimed nor fired until the arm is free again: being armed takes no melee move away (shove.ts, clinch.ts). */
export function rightArmFighting(p: Player): boolean {
  return !!p.shove || !!p.throwing || !!p.clinch && p.clinch.released === undefined
}

/** Keep the ordinary traversal pose even when its hand is between grips.
 * An explicit, legal aim may use that free hand; passive carry never replaces it.
 * Gameplay reads this, so it uses physical state only, never animation. */
export function rightArmAnimating(p: Player): boolean {
  return rightArmSupporting(p) || !!(p.climbing || p.hang || p.mantle
    || p.pushRig && Math.max(p.pushRig.amount, p.pushRig.ready ?? 0) > .001
    || p.wallBrace && p.wallBrace.hands[p.facing < 0 ? 1 : 0] > .001
    || p.waterMotion?.ceiling || p.releaseTurn || p.freeFall)
}
