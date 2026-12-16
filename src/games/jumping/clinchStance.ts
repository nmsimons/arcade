// The stance two bodies take in a clinch (docs/jumping-melee.md): geometry only, in a body's own units, shared by the
// simulation (where each body's hands hold the other) and the pose that draws it. It reads no animation.
export type StancePoint = [number, number]

/** Standing rig lengths the stance keeps: hip to waist, hip to shoulder, shoulder to head. */
const WAIST = 6.5, TRUNK = 16.6, NECK = 7.3
/** The hips sit back and low under a trunk leaning in. */
const HIP_BACK = 3.5, HIP_HEIGHT = 29.6
/** The feet's split base at rest, ahead of and behind the body's middle, and where the ankles ride. */
export const CLINCH_FEET: readonly [number, number] = [6, -8]
export const CLINCH_ANKLE = -2.8
/** Walking, each foot works about a place under the hips, this far either side of it: the most a leg reaches without
 * the hips dropping. A planted foot the body has left `STEP_TRIGGER` behind steps, to land `STEP_REACH` ahead. */
const STEP_CENTER: readonly [number, number] = [-2.5, -4.5]
export const STEP_REACH = 9.5
const STEP_TRIGGER = 8.5
/** A step lands where the body will be this many seconds on, up to the whole reach: a drift is met with a short step. */
const STEP_AHEAD = .35
/** A step takes this long at most, and less only when the pair moves too fast for the other foot to wait that long. */
export const CLINCH_STEP = .2
const STEP_SHORTEST = .1
/** Below this pace (own units a second) the body is standing: after `SETTLE` seconds of it a foot left more than
 * `SETTLE_OFF` from its place at rest is brought back to it. */
const STANDING = 8, SETTLE = .25, SETTLE_OFF = 4
/** A foot's place ahead of the body's middle; in a step, where it left the floor and where it will land (both ahead
 * of the body's middle as it is now) and how far through it is, from 0 to 1. */
export interface StanceFoot { x: number; step?: { from: number; to: number; through: number } }
export interface StanceFeet { feet: [StanceFoot, StanceFoot]; still: number }
export const restingFeet = (): StanceFeet => ({ feet: [{ x: CLINCH_FEET[0] }, { x: CLINCH_FEET[1] }], still: 0 })

/**
 * The feet of a body in a hold, one tick on, the body having moved `moved` the way it faces (its own units). A foot on
 * the floor stays where it was set down while the body moves over it. One the body has left behind takes a step, one
 * foot at a time: a whole stride to where the body is going, in a fixed time, however slowly the pair is moving. So a
 * slow struggle is a few long, placed steps and not a shuffle. `plant` lets a step under way finish and starts none.
 */
export function stepFeet(stance: StanceFeet, moved: number, dt: number, plant = false): StanceFeet {
  const speed = moved / dt, heading = Math.abs(speed) > STANDING ? Math.sign(speed) : 0
  // A step is as long as the pace allows: one begun slowly hurries if the pair gathers pace under it.
  const seconds = heading ? Math.min(CLINCH_STEP, Math.max(STEP_SHORTEST, (STEP_REACH + STEP_TRIGGER) * .75 / Math.abs(speed))) : CLINCH_STEP
  const feet = stance.feet.map((foot): StanceFoot => {
    if (!foot.step) return { x: foot.x - moved }
    const step = { ...foot.step, from: foot.step.from - moved, through: foot.step.through + dt / seconds }
    return step.through >= 1 ? { x: step.to } : { x: foot.x - moved, step }
  }) as [StanceFoot, StanceFoot]
  const still = heading ? 0 : stance.still + dt
  if (plant) return { feet, still }
  // How far each planted foot is past where it should step: behind the body's travel, or off its place at rest.
  const due = feet.map((foot, i) => foot.step ? -Infinity : heading ? (STEP_CENTER[i] - foot.x) * heading - STEP_TRIGGER
    : still >= SETTLE ? Math.abs(foot.x - CLINCH_FEET[i]) - SETTLE_OFF : -Infinity)
  const i = due[0] >= due[1] ? 0 : 1, other = feet[1 - i]
  // One foot at a time, unless the body has left this one further behind than a leg reaches.
  if (due[i] > 0 && (!other.step || heading && due[i] > STEP_REACH - STEP_TRIGGER + 4.5)) {
    feet[i] = { x: feet[i].x, step: { from: feet[i].x, to: heading ? STEP_CENTER[i] + heading * STEP_REACH * Math.min(1, Math.max(.35, Math.abs(speed) * STEP_AHEAD / STEP_REACH)) : CLINCH_FEET[i], through: 0 } }
  }
  return { feet, still }
}
/** Where a foot is drawn: on the floor where it was set down, or through its step, lifted and carried over. */
export function clinchFoot(foot: StanceFoot): { x: number; lift: number } {
  if (!foot.step) return { x: foot.x, lift: 0 }
  const t = Math.min(1, foot.step.through), ease = t * t * (3 - 2 * t), reach = Math.abs(foot.step.to - foot.step.from)
  return { x: foot.step.from + (foot.step.to - foot.step.from) * ease, lift: Math.sin(Math.PI * t) * Math.min(5.5, 2 + reach * .16) }
}
/** Half the drawn trunk's thickness, side on. */
const TRUNK_HALF = 2.6

export interface ClinchTrunk { hip: StancePoint; waist: StancePoint; shoulder: StancePoint; head: StancePoint }

/** The trunk leaning `lean` radians toward the other body; `drive` (-1 to 1) sinks it further into a push. */
export function clinchTrunk(lean: number, drive: number): ClinchTrunk {
  const sink = Math.max(0, drive) * 1.2
  const hip: StancePoint = [-HIP_BACK - .8 * drive, -HIP_HEIGHT + sink]
  const along = (length: number, angle: number, from: StancePoint): StancePoint => [from[0] + Math.sin(angle) * length, from[1] - Math.cos(angle) * length]
  const shoulder = along(TRUNK, lean, hip)
  return { hip, waist: along(WAIST, lean * .6, hip), shoulder, head: along(NECK, lean * .85 + .08, shoulder) }
}

/**
 * Where the other body's two hands hold this one, in its own units, with the way each palm faces. A larger body takes
 * the smaller by the shoulders from above; a smaller one gets under, hands on the ribs; equals take a shoulder and a
 * side.
 */
export function clinchHolds(trunk: ClinchTrunk, holder: 'larger' | 'smaller' | 'equal'): [{ point: StancePoint; normal: StancePoint }, { point: StancePoint; normal: StancePoint }] {
  const rib = (t: number): { point: StancePoint; normal: StancePoint } => ({
    point: [trunk.waist[0] + (trunk.shoulder[0] - trunk.waist[0]) * t + TRUNK_HALF, trunk.waist[1] + (trunk.shoulder[1] - trunk.waist[1]) * t], normal: [1, 0] })
  const shoulder = (back: number): { point: StancePoint; normal: StancePoint } => ({ point: [trunk.shoulder[0] - back, trunk.shoulder[1] - 1.6], normal: [.35, -.94] })
  if (holder === 'larger') return [shoulder(0), shoulder(2.2)]
  if (holder === 'smaller') return [rib(.55), rib(.3)]
  return [shoulder(0), rib(.45)]
}

// The shoulder throw (docs/jumping-melee.md): the thrown body turns forward about its middle, over the thrower's back,
// and comes down on its own back in front of them.

/** The middle a thrown body turns about, and the upright rig it is carried as, in its own units. */
export const TOSS_PIVOT: StancePoint = [0, -30]
export const TOSS_BODY: ClinchTrunk = { hip: [0, -HIP_HEIGHT], waist: [0, -HIP_HEIGHT - WAIST], shoulder: [0, -HIP_HEIGHT - TRUNK], head: [.45, -HIP_HEIGHT - TRUNK - NECK] }
/** Where the carried rig's ankles hang, ahead of its middle, and how far a full tuck draws them up under the hips. */
export const TOSS_ANKLES: readonly [number, number] = [2.5, -3]
export const TOSS_TUCK = 15
/**
 * How a thrown body is turned: its trunk and its legs each by their own angle forward from upright (the legs trail
 * over the top and come down after the back does), lifted `rise` while it is carried, and let down onto whatever of
 * it is lowest by `rest` (0 carried, 1 lying on the floor). `tuck` draws the feet under it to get up.
 */
export interface Toss { trunk: number; legs: number; rise: number; rest: number; tuck: number }

const turned = ([x, y]: StancePoint, angle: number): StancePoint => {
  const dx = x - TOSS_PIVOT[0], dy = y - TOSS_PIVOT[1], cos = Math.cos(angle), sin = Math.sin(angle)
  return [TOSS_PIVOT[0] + dx * cos - dy * sin, TOSS_PIVOT[1] + dx * sin + dy * cos]
}
/** How far down the turned body is moved from where it turns: up by its rise while carried, down onto the floor at
 * rest, and never through the floor. */
export function tossShift(toss: Toss): number {
  const trunk: [StancePoint, number][] = [[TOSS_BODY.head, 5.2], [TOSS_BODY.shoulder, 3], [TOSS_BODY.hip, 3.4]]
  const feet = -TOSS_TUCK * toss.tuck
  const legs: [StancePoint, number][] = [[[-2.5, feet], 0], [[6, feet], 0], [[4 + 5 * toss.tuck, -15 - 3 * toss.tuck], 2.4]]
  const lowest = Math.max(...trunk.map(([point, radius]) => turned(point, toss.trunk)[1] + radius), ...legs.map(([point, radius]) => turned(point, toss.legs)[1] + radius))
  return Math.min(-lowest, -toss.rise + (toss.rise - lowest) * toss.rest)
}
/** A point of the upright rig's trunk (or of its legs), where the throw has carried it. */
export function tossedPoint(point: StancePoint, toss: Toss, part: 'trunk' | 'legs' = 'trunk'): StancePoint {
  const [x, y] = turned(point, part === 'trunk' ? toss.trunk : toss.legs)
  return [x, y + tossShift(toss)]
}
