// The stance two bodies take in a clinch (docs/jumping-melee.md): geometry only, in a body's own units, shared by the
// simulation (where each body's hands hold the other) and the pose that draws it. It reads no animation.
export type StancePoint = [number, number]

/** Standing rig lengths the stance keeps: hip to waist, hip to shoulder, shoulder to head. */
const WAIST = 6.5, TRUNK = 16.6, NECK = 7.3
/** The hips sit back and low under a trunk leaning in. */
const HIP_BACK = 3.5, HIP_HEIGHT = 29.6
/** The feet's split base, ahead of and behind the body's middle, and where the ankles ride. */
export const CLINCH_FEET: readonly [number, number] = [6, -8]
export const CLINCH_ANKLE = -2.8
/** Ground a body covers in one whole step of both feet, and the share of it a foot stays planted. */
export const CLINCH_STRIDE = 11
export const CLINCH_PLANTED = .65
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

/** A foot's place ahead of the body's middle and how high it is lifted, `travel` strides into the pair's walk. A foot
 * stays where it was set down while the body moves over it, then steps to catch up: forward or back alike. */
export function clinchFoot(index: number, travel: number): { x: number; lift: number } {
  const phase = ((travel + index * .5) % 1 + 1) % 1, span = CLINCH_STRIDE * CLINCH_PLANTED
  if (phase < CLINCH_PLANTED) return { x: CLINCH_FEET[index] + span * (.5 - phase / CLINCH_PLANTED), lift: 0 }
  const swing = (phase - CLINCH_PLANTED) / (1 - CLINCH_PLANTED)
  return { x: CLINCH_FEET[index] + span * (swing - .5), lift: Math.sin(swing * Math.PI) * 2.2 }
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
