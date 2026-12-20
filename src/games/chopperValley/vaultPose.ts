import type { BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import { pilotPose, landingReach, sprintAmount } from './footwork.ts'
import { ease } from './gait.ts'
import { jumpMotion } from './jumpPose.ts'
import { palmRise, tuckHeight } from './ledge.ts'

// The grip is in the pilot's forward, lateral and vertical axes.
// The two sides of the crest share a pose even when the approach
// takes longer than the push off the sill.
export function vaultPose(p: Flight['pilot'], grip: Point, c: number, s: number): BoardingPose {
  const t = p.travel
  const foot = (x: number, y: number, clearance: number, pitch: number) => ({
    x,
    y,
    clearance,
    pitch,
    yaw: 0,
  })
  grip[0] += t.setback
  const lead = t.front
  const sprint = sprintAmount(t.carry)
  const high = t.stepUp ? ease((t.end.z - (t.fromAir ? t.launchZ : t.start.z) - 0.75) / 1.1) : 0
  // Keep the airborne stride until the hand can actually reach the edge.
  // A high pull starts earlier than a one-handed pass over a rail.
  const crest = t.span * t.crest
  const prepare = t.fromAir ? Math.max(0, crest - (0.295 + 0.122 * high)) : 0
  const elapsed = Math.max(0, t.time - prepare)
  // Spread the recovering stride over the press and the landing.
  // A close takeoff can leave only a few ticks beyond the crest.
  const portion = elapsed / (t.span - prepare)
  const phase =
    t.time < crest ? (0.5 * elapsed) / (crest - prepare) : 0.5 + (0.5 * (t.time - crest)) / (t.span - crest)
  const u = t.stepUp ? phase + 0.74 * (portion - phase) : phase
  // Reach up the face first. Leave the shoulders outside the lip
  // until the hands have pulled the chest above the ledge.
  const tight = t.stepUp ? ease((0.88 - grip[0]) / 0.56) * ease((grip[2] - 0.35) / 0.92) : 0
  const pass =
    ease((1.32 - grip[0]) / 0.72) *
    ease((grip[0] + 0.16) / 0.54) *
    ease((2.87 - grip[2]) / 0.91) *
    ease(elapsed / Math.min(0.143, crest * 0.67))
  const wall = t.stepUp ? ease((t.grip.z - (t.fromAir ? t.launchZ : t.start.z) - 1.49) / 0.47) : 0
  const reach = Math.min(1, elapsed / 0.157)
  const grasp =
    ease((2.14 - grip[0]) / 1.45) *
    ease((3.24 - grip[2]) / 1.62) *
    ease((grip[0] + 0.19) / 0.57) *
    ease((grip[2] + 0.123) / 0.898) *
    (0.76 * reach + 0.24 * ease(reach))
  const align = t.fromAir ? ease(elapsed / 0.166) : 1
  const brace = (pass + wall * (grasp - pass)) * align
  const low = t.stepUp ? 1 - wall : 0
  // Align the reach during the run-up. The same two points carry
  // the body if the pilot stops here instead of going over the top.
  const face = (t.lipAngle ?? p.yaw) - p.yaw
  const angle = wall * Math.atan2(Math.sin(face), Math.cos(face))
  const square = wall * ease((grip[2] - 0.37) / 0.66) * ease((2.32 - grip[2]) / 0.69)
  const load = Math.sin(Math.PI * ease(u / 0.9))
  const lift = ease(u / 0.36)
  const push = ease((u - 0.46) / 0.37)
  const plantWeight = t.stepPlant?.weight ?? 0
  const stepOver = plantWeight * low
  const enter = 1 - ease((elapsed - 0.052 * plantWeight) / Math.min(0.15, (crest - prepare) * 0.7))
  const exit = ease((u - 0.62) / 0.38)
  const sweep = lift * (1 - push)
  const twist = Math.sin(Math.PI * u)
  const air =
    t.fromAir && enter
      ? jumpMotion(p, t.incomingTime + t.time, t.incomingVz - 5.2 * t.time)
      : t.stepPlant && enter
        ? jumpMotion(p, t.time, t.vz)
        : undefined
  if (t.time < prepare && air) return air
  const { gait, action } = air ?? pilotPose(p)
  const drive = enter + exit
  gait.pelvis = gait.pelvis * enter - lead * (0.24 * twist + 0.1 * exit)
  gait.shift = gait.shift * enter + lead * 0.051 * sweep
  gait.lead *= enter
  gait.walk = gait.walk * drive
  gait.run = gait.run * drive
  // As the palm falls behind the shoulders, let that arm follow
  // the push before it comes forward for the heel strike.
  const sweepBack = ease((u - 0.32) / 0.24) * (1 - ease((u - 0.55) / 0.32))
  // A second arm swing while reaching can whip the trailing hand
  // through the chest. Carry its backswing until the glove takes hold.
  const driveArms =
    t.fromAir || t.stepPlant ? enter : enter + wall * (1 - ease((elapsed - 0.072) / 0.129) - enter)
  action.swing =
    action.swing * driveArms -
    lead * (0.74 * load * (1 - wall * driveArms) + (0.22 + 0.37 * sprint) * exit - 1.12 * sweepBack)
  action.follow = action.follow * enter - lead * 0.47 * Math.sin(2 * Math.PI * u)
  action.run = action.run * enter + 0.55 * twist + (0.24 + 0.55 * sprint) * exit
  const arriving = t.fromAir ? enter : 0
  action.lean = action.lean * enter + 0.17 * twist + 0.14 * brace * (1 - high) - 0.33 * tight * (1 - arriving)
  action.bank = action.bank * enter - lead * (t.stepUp ? 0.115 : 0.23) * load
  action.hipRoll = action.hipRoll * enter + lead * 0.115 * load
  action.chest *= enter
  action.head *= enter
  action.radio *= enter
  action.brake *= enter
  action.raise *= enter
  action.fold *= enter
  if (air) action.spread *= enter
  const settle = brace * ((1 - load) * 0.29 + (t.fromAir ? 0.103 : 0.055)) * (1 - 0.6 * high)
  // On a high standing pull the belt comes up first. Leave the legs
  // hanging for a beat before lifting the knee onto the sill.
  const catchLoad =
    (1 - enter) *
    plantWeight *
    ease((t.grip.z - t.start.z - 1.71) / 0.98) *
    ease(u / 0.26) *
    ease((0.625 - u) / 0.255)
  const seat = plantWeight * ease((u - 0.63) / 0.25) * ease((1.23 - u) / 0.35)
  const poseHeight = 0.941 - 0.078 * seat - (t.stepUp ? 0.19 : 0.165) * load - 0.054 * exit - settle
  const fold = ease(u / 0.39) * (1 - ease((u - 0.54) / 0.33))
  const entryHeight = air?.hips ?? gait.height
  action.lean += 0.122 * seat
  const hips = poseHeight + (entryHeight - poseHeight) * enter
  return {
    gait,
    action,
    hips,
    palm: t.stepUp ? 1 : wall,
    shrug: 0.042 * catchLoad,
    look: 0.32 * catchLoad + (air?.look ?? 0) * arriving,
    glance: (air?.glance ?? 0) * arriving,
    twist: angle * square * 0.74 * (1 - arriving) + (air?.twist ?? 0) * arriving,
    hipX:
      (0.078 * square * Math.abs(Math.sin(angle)) - t.setback) * (1 - arriving) +
      (air?.hipX ?? 0) * (arriving + enter * plantWeight),
    kneeOut:
      (0.41 * fold + 0.671 * tight * (1 - arriving)) * (1 - 0.76 * catchLoad) +
      (air?.kneeOut ?? 0) * arriving,
    duck: ((0.94 + 0.11 * high) * load + 1.5 * settle) * (1 - 0.75 * tight) + (air?.duck ?? 0) * enter,
    reach: 0,
    gripWeight(side) {
      const contact = side !== lead ? 1 : Math.max(high, wall)
      const press = side === lead ? 0 : plantWeight * ease((u - 0.428) / 0.122) * ease((0.72 - u) / 0.124)
      return contact * (brace + press * (1 - brace))
    },
    hand(side) {
      const spread = side * (t.stepUp ? 0.27 - 0.033 * wall : 0.24)
      return [
        grip[0] - t.setback + 0.044 * low - spread * Math.sin(angle),
        grip[1] + spread * Math.cos(angle),
        grip[2] + 0.036 + (0.042 + 0.52 * brace * (1 - brace)) * low + palmRise(p, side),
      ]
    },
    foot(side) {
      const front = side === lead
      const finish = landingReach(front, t.carry)
      const unfold = ease((u - (front ? 0.52 : 0.62)) / (front ? 0.43 : 0.36))
      const knee = ease(u / (front ? 0.32 : 0.47)) * (1 - unfold)
      const boot = p.feet[side > 0 ? 1 : 0]
      const dx = boot.x - t.start.x,
        dy = boot.y - t.start.y
      const approach = air?.foot(side)
      const x = approach?.x ?? dx * c + dy * s
      const y = approach?.y ?? dy * c - dx * s
      const h = approach?.clearance ?? boot.lift
      const pitch = approach?.pitch ?? boot.pitch
      // The free leg hangs back until the arms have lifted the belt.
      // Only the leading knee needs to drive up beside the chest.
      const trail = front ? 0 : wall * (1 - ease((u - 0.513) / 0.263))
      const tuck = front ? 0.11 : -0.54 - 0.135 * trail
      const lateral = t.stepUp ? 0.08 : 0.29
      const forward = x * enter + tuck * knee * (1 - enter) + finish * unfold
      const height =
        h * enter +
        (front ? 0.46 : 0.31 - 0.254 * trail) * knee * (1 - enter) +
        (front ? 0 : (0.06 + 0.14 * sprint) * unfold)
      // The boot pivots about the toe, 22 cm ahead of the ankle.
      // Fold it behind the face until the sole clears the lip. On a
      // narrow rail lift the trailing foot for the rear edge as well.
      const edge = grip[2] + (t.stepUp ? 0 : 0.12)
      const blocked =
        Math.max(0, forward + 0.35 + 0.087 * wall - grip[0]) *
        (1 - ease((u - (t.stepUp ? 0.39 : 0.305)) / 0.31))
      const clear = t.stepUp
        ? 0
        : ease((forward - blocked + 0.42 - grip[0]) / 0.17) * ease((grip[0] - forward + 0.36) / 0.19)
      const bootPose = foot(
        forward - (blocked + t.setback) * (1 - arriving),
        y * enter +
          0.095 * side * (1 - enter) +
          lead * lateral * knee +
          side * (0.073 - 0.051 * trail) * fold,
        tuckHeight(height + clear * Math.min(0.18, Math.max(0, edge + 0.055 - height)), hips),
        pitch * enter -
          (front ? 0.28 : 1.1 - 0.43 * trail) * knee * (1 - enter) -
          (front ? 0 : (0.46 + 0.41 * sprint) * unfold),
      )
      if (approach && arriving) bootPose.yaw = approach.yaw * arriving
      if (approach && plantWeight) {
        const pin = enter * plantWeight
        bootPose.x += (approach.x - bootPose.x) * pin
        bootPose.y += (approach.y - bootPose.y) * pin
        bootPose.yaw = approach.yaw * pin
      }
      if (stepOver && !front) {
        // Keep the pushing leg long as the other knee rises. Let the
        // heel follow through once the toes have left the ground.
        const extend = stepOver * ease((u - 0.109) / 0.19) * ease((0.81 - u) / 0.41)
        bootPose.clearance -= 0.255 * extend
      }
      if (catchLoad) {
        const lag = front ? catchLoad : catchLoad * ease((0.548 - u) / 0.22)
        bootPose.x += ((front ? -0.137 : -0.453) - t.setback - bootPose.x) * lag
        bootPose.y += (side * 0.139 - bootPose.y) * lag
        bootPose.clearance += (hips - (front ? 0.863 : 0.94) - bootPose.clearance) * lag
        bootPose.pitch += ((front ? -0.89 : -1.09) - bootPose.pitch) * lag
      }
      // Roll onto the same spot the walking rig will be standing on.
      if (front && t.stepPlant) {
        const step = t.stepPlant
        // With a reachable step, set the leading boot down while the
        // palm is still loaded, then stand over it. On a tall pull the
        // shoulders have to clear the edge first.
        const plant = step.weight * ease((u - 0.565 + 0.136 * stepOver) / (0.228 + 0.038 * stepOver))
        const x = (step.x - p.x) * c + (step.y - p.y) * s
        const y = (step.y - p.y) * c - (step.x - p.x) * s
        bootPose.x += (x - bootPose.x) * plant
        bootPose.y += (y - bootPose.y) * plant
        bootPose.clearance += (step.z - p.z - bootPose.clearance) * plant
        bootPose.pitch *= 1 - plant
        bootPose.yaw +=
          (Math.atan2(Math.sin(step.yaw - p.yaw), Math.cos(step.yaw - p.yaw)) - bootPose.yaw) * plant
        return { ...bootPose, slope: step.slope * plant, camber: step.camber * plant }
      }
      return bootPose
    },
  }
}
