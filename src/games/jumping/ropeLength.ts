import type { Rope } from './climbables.ts'

export const tiedRopeSpan = (rope: Rope) => rope.end ? Math.hypot(rope.end.x - rope.x, rope.end.y - rope.y) : 0
/** Lengthen a tied rope to reach both anchors after one of them moves. */
export function fitTiedRope(rope: Rope) {
  if (rope.end) rope.length = Math.max(rope.length, Math.min(2000, Math.ceil(tiedRopeSpan(rope))))
}
