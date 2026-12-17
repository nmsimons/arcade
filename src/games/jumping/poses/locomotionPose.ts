// Ground and air locomotion, crouching, landing, reaching and pushing.
import { handGeometry, pushPalmFrame } from '../androidHand.ts'
import { bodyIntrusion, clearAirborneFoot, clearLimb, clearRiserLeg, limbClearance, clearSlidingArm, clearSlidingJoint, pushBallSurface } from '../athleteClearance.ts'
import { FOREARM, READY_BACK_ARM, READY_FRONT_ARM, RELAXED_ARM, HEAD_RADIUS, UPPER_ARM, add, armPose, clamp, lerp, mix, mixAngle, smooth, solveLeg, transferPose } from '../athleteRig.ts'
import type { AthletePose } from '../athleteRig.ts'
import { TAKEOFF_FADE, sampleStride } from '../footwork.ts'
import { BACK_GRIP, BACK_WRIST, FRONT_GRIP, FRONT_WRIST } from '../ledge.ts'
import type { Limb, Point } from '../limbPose.ts'
import { solidTopAt } from '../terrain.ts'
import { TUNING } from '../movementTuning.ts'
import { landingPreparation } from './fallPose.ts'

/** How far from the hip a shoe carried off the ground may be (the leg is 29.5 long; see takeoff below). */
const TAKEOFF_REACH = 26
import { clearLedgeReach, grippingArm } from './ledgePose.ts'
import { slidingPose, wallBraceSharesSlide } from './slidingPose.ts'
import { transferPushTurn } from './turnPose.ts'
import { wallBracePose } from './wallBracePose.ts'
import { gaitPose } from '../gait.ts'
import type { Player } from '../characterTypes.ts'

/** The most a prop push palm moves past its solved wrist to stay on the surface. */
const PUSH_PALM_CARRY = 2

/** A head nudge that turns the neck further than this from the torso folds it; turn the trunk instead (#106). */
const NECK_FOLD = 75 * Math.PI / 180
/** How far looking up tips the head back, in radians, and where it hinges: the top of the neck, this far below the
 * head's centre along its own axis (athleteDraw neckPoints, idleGlance NECK_JOINT). */
const LOOK_TILT = .42, NECK_JOINT = 4
/** How far a full crouch lowers the palms leaning on a wall. */
export const WALL_PALM_DROP = 20

/** Ground and air locomotion: gait, crouch, landing, flight, reach and pushing. */
export function locomotionPose(p: Player): AthletePose {
  // Sliding blends from the same locomotion pose on contact and release. A
  // momentary slip must not replace the airborne gait before its blend begins.
  const pose = p.anim.gait ?? gaitPose(p.vx, !p.grounded)
  const { speed, moving, run } = pose, air = p.hang || p.mantle ? 0 : pose.air
  const walk = 1 - smooth(run / .2)
  const cycle = p.anim.stride * p.facing
  const pushing = smooth(Math.max(p.pushing?.amount ?? 0, p.pushing?.ready ?? 0))
  // Gather the supported body with the hands before contact. Otherwise the
  // first force-bearing frame moves the shoulders and both wrists at once.
  // The drawn push eases this across a touchdown (playerContacts.ts nextStance); the motor's rig has no stance.
  const bodyPush = p.pushing?.stance !== undefined ? smooth(p.pushing.stance) : p.grounded ? pushing : smooth(p.pushing?.amount ?? 0)
  // Preparation aims at the incoming working stance, not the distant surface.
  // Keep the real palm coordinates for contact, but cap unloaded reach so a
  // faster, earlier anticipation cannot pull the pelvis toward the object.
  const preparationOffset = p.grounded && !p.contacts?.push?.hands && !p.pushing?.effort && p.pushing
    ? Math.max(0, (p.pushing.wallX - p.x) * p.pushing.direction - 38) : 0
  const gait = moving * (1 - p.crouch) * (1 - air) * (1 - bodyPush)
  // Without weight the crouch is a spring in the legs, absorbing a hit and pushing off: it eases in and out, by its own
  // spring once the body is settled weightless (model.ts springCrouch).
  const squat = p.crouchRate === undefined && Math.abs(p.gravity ?? TUNING.gravity) < TUNING.gravity * .05 ? smooth(p.crouch) : p.crouch
  // Walking loads the knee after heel contact, passes over the foot, then
  // rises before the next contact. Carry the walking chest and head with
  // that knee compression so the weight transfer reads at gameplay scale.
  const bodyWave = (lag: number) => lerp(
    lerp(Math.cos(cycle * 2 - lag) * 1.7, Math.cos(cycle * 2 - .9 - lag) * 3.4, run),
    Math.sin(cycle * 2 - lag) * 1.8, walk) * gait
  // A crouch walk takes the same short, resolved steps as a push, so the
  // stride clock does not advance. Follow each forward swing instead: sink
  // onto the supporting leg with the chest and head settling after the hips.
  // A blocked crouch has no step and stays still. The still crouch already
  // meets the top of a two-tile opening, so this motion only lowers the body.
  const step = p.anim.crouchStep
  const duck = step ? squat * (1 - air) * (1 - bodyPush) * step.cadence * step.amount : 0
  const duckWave = (lag: number) => step ? Math.sin(Math.PI * clamp((step.phase - lag) / (1 - lag))) ** 2 * duck : 0
  const duckShift = step?.shift ?? 0
  const hipBob = bodyWave(0) + duckWave(0) * 1.6
  const chestBob = bodyWave(lerp(.32, .08, walk)) * lerp(.92, 1, walk) + duckWave(.1) * 2.1
  const headBob = bodyWave(lerp(.55, .12, walk)) * lerp(.72, 1, walk) + duckWave(.18) * 2.5
  // Contact sets motor vy to zero. Keep the descending balance while its air
  // amount fades; interpreting that zero as a new apex would curl on impact.
  const flightVy = p.grounded && p.landing > 0 ? Math.max(250, 150 + p.landingImpact * 850) : p.vy
  const rising = smooth(-flightVy / 180), extension = smooth((-flightVy - 260) / 400)
  // A contact can remove falling speed without creating a jump apex. Curl
  // near zero vy only above the actual takeoff height, then relax in descent.
  const apex = (1 - smooth(Math.abs(flightVy) / 220)) * smooth((p.jumpStart - p.y) / 12)
  const tuck = Math.max(rising * (1 - extension), apex)
  const descent = smooth(flightVy / 250), preparation = air > 0 ? landingPreparation(p) : 0
  const lift = clamp(p.airBoost.lift), steering = p.airBoost.x * p.facing
  const landingTime = 1 - p.landing
  // A quick, eased compression absorbs the impact, followed by a longer recovery.
  const landing = (landingTime < .28 ? smooth(landingTime / .28) : 1 - smooth((landingTime - .28) / .72)) * (1 - air * .7)
  const landingDepth = landing * lerp(2.5, 16, p.landingImpact) * (1 - squat)
  // Sliding fast across ice with nothing held (characterAnimation.ts advanceCurl), a curler's crouch: hips sunk and
  // the trunk pitched forward over the sliding front foot. The push stance owns the trunk while the hands work.
  const glide = smooth(p.anim.curl ?? 0) * (1 - bodyPush)
  // The idle crouch must fit the same 40-unit opening as its walking pose.
  const dip = squat * (13.4 + 1.8 * (1 - moving)) + landingDepth + glide * 8
  const slopeLean = -p.groundAngle * p.facing * (1 - air) * .3
  const hipHeight = lerp(lerp(-33.2, lerp(-31.4, -28.3, run), moving), -31.5 + tuck * 2.5, air)
  // A walk still carries the chest ahead of the supported pelvis. Keep the
  // running pitch while giving the slower gait a small, sustained forward lean.
  const pelvicPitch = (lerp(.065, .225, run) + Math.sin(cycle * 2 + .4) * lerp(.035, .1, run)) * gait + squat * .65 + air * (.08 + tuck * .28) + landingDepth * .014 + glide * .3
  const chestPitch = (lerp(.16, .435, run) + Math.sin(cycle * 2 - .55) * lerp(.035, .1, run)
    + Math.sin(cycle - .3) * run * .035) * gait + squat * 1.25 + duckWave(.1) * .1 + air * (.12 + speed * .18 + tuck * .18 - descent * .06 + preparation * .12 + steering * .025) + landingDepth * .035 + slopeLean + glide * .4
  const hip: Point = [-squat * 3 - landingDepth * .24 + gait * (run * .8 + Math.sin(cycle * 2) * .4) + duckWave(0) * duckShift, hipHeight + dip + hipBob]
  const waist: Point = [hip[0] + Math.sin(pelvicPitch) * 6.5, hip[1] - Math.cos(pelvicPitch) * 6.5]
  const shoulder: Point = [waist[0] + Math.sin(chestPitch) * 10.1, waist[1] - Math.cos(chestPitch) * 10.1 + chestBob - hipBob]
  // The head leads the run while its vertical motion lags behind the shoulders.
  const head: Point = [shoulder[0] + .45 + Math.sin(chestPitch) * 2.2, shoulder[1] - 7.3 + headBob - chestBob]
  // Looking up tips the head back at the top of its neck, as the idle glance cocks it (idleGlance.ts), so the face
  // and its eye lights turn up with it; the body stays put. A lean at the neck alone read as looking for the old
  // round head, but leaves a face looking straight ahead.
  const lookTilt = -p.anim.look * LOOK_TILT
  head[0] += Math.sin(lookTilt) * NECK_JOINT; head[1] -= (Math.cos(lookTilt) - 1) * NECK_JOINT
  const frontStep = sampleStride(cycle, run, moving, pose.jog), backStep = sampleStride(cycle + Math.PI, run, moving, pose.jog)
  if (bodyPush) {
    // Crouching already lowers the body; do not add a second squat when pushing.
    const pushDip = bodyPush * (1 - squat)
    const load = p.pushing!.palms ? p.pushing!.load ?? p.pushing!.effort : .5
    hip[0] -= bodyPush * 3; hip[1] += pushDip * 4
    waist[0] += bodyPush; waist[1] += pushDip * 3
    shoulder[0] += bodyPush * 4; shoulder[1] += pushDip * 3
    head[0] += bodyPush * 5; head[1] += pushDip * 3
    const compression = pushDip * (load - .5) * 4
    hip[1] += compression; waist[1] += compression; shoulder[1] += compression; head[1] += compression
    const lean = bodyPush * (load - .5) * 2.8
    waist[0] += lean * .35; shoulder[0] += lean; head[0] += lean
    // Weight rises over the planted leg while the other foot clears the floor.
    // This follows the actual short step; blocked feet produce no body cycle.
    const balance = p.anim.footwork?.pushBalance
    if (balance) {
      for (let axis = 0; axis < 2; axis++) {
        hip[axis] += balance[0][axis] * bodyPush
        waist[axis] += lerp(balance[0][axis], balance[1][axis], .4) * bodyPush
        shoulder[axis] += balance[1][axis] * bodyPush; head[axis] += balance[2][axis] * bodyPush
      }
    }
    // Lower the hips and hinge at the waist to reach short objects. Keep the
    // planted feet and limb lengths, and retain the tall-box stance at height 43.
    const low = smooth((43 - (p.pushing!.height ?? 43)) / 28)
    if (low) {
      hip[1] += pushDip * low * 3
      const pelvis = .25 + low * .4
      const lowWaist = add(hip, [Math.sin(pelvis) * 6.5, -Math.cos(pelvis) * 6.5])
      // Grounded downhill work can put a palm below the usual short-prop
      // reach. Continue hinging the chest toward the real wrist while keeping
      // the supported pelvis. Airborne preparation retains its own torso.
      const wristY = Math.max(...(p.grounded ? p.pushing!.palms ?? [] : []).map(palm =>
        pushPalmFrame([(palm.x - p.x) * p.facing, palm.y - p.y], [palm.nx * p.facing, palm.ny]).wrist[1]))
      const shoulderY = wristY - .7 - 18.4
      const chest = Math.max(.35 + low * .9,
        Number.isFinite(shoulderY) ? Math.acos(Math.max(-1, Math.min(1, (lowWaist[1] - shoulderY) / 10.1))) : 0)
      const lowShoulder = add(lowWaist, [Math.sin(chest) * 10.1, -Math.cos(chest) * 10.1])
      const lowHead = add(lowShoulder, [.45 + Math.sin(chest) * 2.2, -7.3])
      const blend = bodyPush * low
      for (const [point, target] of [[waist, lowWaist], [shoulder, lowShoulder], [head, lowHead]]) {
        point[0] = lerp(point[0], target[0], blend); point[1] = lerp(point[1], target[1], blend)
      }
    }
  }
  let frontAnkle = moving ? frontStep.ankle : [2, -2.8] as Point
  let backAnkle = moving ? backStep.ankle : [-2, -2.8] as Point
  frontAnkle = mix(frontAnkle, [4 + Math.sin(cycle) * speed * 3, -2.8], squat)
  backAnkle = mix(backAnkle, [-5 - Math.sin(cycle) * speed * 3, -2.8], squat)

  const armOffset = p.anim.armOffset
  const armCycle = cycle + (armOffset ? armOffset.angle * (1 - smooth(armOffset.time / .2)) : 0)
  const swing = Math.cos(armCycle - run * .12) * moving * lerp(.52, 1.18, run)
  const relaxed = (1 - moving) * (1 - air) * (1 - squat)
  const armCarry = lerp(.03, .07, moving) + run * .13
  // The tucked crouch arms still counter each duck-walk step, more gently.
  const duckSwing = (step?.foot === 0 ? 1 : -1) * duckWave(.05) * (1 - pushing) * .3
  // Both empty arms settle into the same profile, with the elbow behind
  // the shoulder. Keep the asymmetric carry for a tool or ready repulsors.
  const ready = p.armAim || (p.heldTool && !p.wallBrace?.active) ? 1 : pushing
  const frontRest = lerp(RELAXED_ARM.angle, READY_FRONT_ARM.angle, ready)
  const backRest = lerp(RELAXED_ARM.angle, READY_BACK_ARM.angle, ready)
  let frontAngle = lerp(-swing - armCarry + relaxed * frontRest, -.65, squat) - duckSwing
  let backAngle = lerp(swing - armCarry + relaxed * backRest, -.75, squat) + duckSwing
  // The backward arm opens; the forward arm folds up toward the chest.
  const bend = relaxed * (1 - pushing)
  let frontFlex = lerp(.1 + bend * lerp(RELAXED_ARM.bend, READY_FRONT_ARM.bend, ready) + moving * lerp(.12 + (1 - Math.cos(armCycle)) * .14 * walk, 1.2 - Math.cos(armCycle - .12) * .5, run), 2.1, squat)
  // Keep both forearms gently raised and slightly apart in a crouch.
  const crouchRest = (1 - moving) * (1 - air) * (1 - pushing)
  let backFlex = lerp(.1 + bend * lerp(RELAXED_ARM.bend, READY_BACK_ARM.bend, ready) + moving * lerp(.12 + (1 + Math.cos(armCycle)) * .14 * walk, 1.2 + Math.cos(armCycle - .12) * .5, run), 2.2 - .15 * crouchRest, squat)
  if (air > 0) {
    // Stretch off the ground, gather through the apex, then open the arms for
    // balance. A real approaching support sweeps them back for the contact.
    const airborneFront = mix(mix([2, -7], [2, -3], descent), mix([9, -15], [11, -8], extension), rising)
    const airborneBack = mix(mix([-2, -7.5], [-2, -3.5], descent), mix([-6, -12], [-10, -1], extension), rising)
    frontAnkle = mix(frontAnkle, airborneFront, air)
    backAnkle = mix(backAnkle, airborneBack, air)
    const armRise = smooth(-flightVy / 260)
    const frontFlight = lerp(lerp(.18, .7, descent), 1.1 + extension * .35, armRise)
    const backFlight = lerp(lerp(-.75, -.6, descent), .65 + extension * .35, armRise)
    // Arms follow the hips slightly later during push-off. On contact retain
    // the descending pose while the motor's eased air amount settles.
    // A standing jump starts with both wrists behind the shoulder. Ease
    // their longer forward swing without delaying the running arm cycle.
    const delay = .35 * (1 - moving) * rising * (1 - air) ** 2
    const armAir = p.grounded ? air : (1 - (1 - air) ** .55) * (1 - delay)
    frontAngle = lerp(frontAngle, lerp(frontFlight + lift * .06, -.6, preparation), armAir)
    backAngle = lerp(backAngle, lerp(backFlight + lift * .04, -.85, preparation), armAir)
    frontFlex = lerp(frontFlex, lerp(lerp(lerp(1.4, .55, descent), 1, armRise), .65, preparation), armAir)
    backFlex = lerp(backFlex, lerp(lerp(lerp(.85, .7, descent), .8, armRise), .25, preparation), armAir)
  }
  // Just off the ground the shoes ease out from where they left it (footwork.ts), each within easy reach of the
  // rising hips: a shoe left far behind would straighten its leg until the knee flipped. This holds from the first
  // step off, before the flight pose has any weight, as walking off a ledge. A body that mirrors as it goes leaves
  // them: held where they were, they would cross behind it and then swing back.
  const takeoff = !p.grounded && p.anim.takeoff?.facing === p.facing ? p.anim.takeoff : undefined, held = takeoff ? 1 - smooth(takeoff.time / TAKEOFF_FADE) : 0
  if (held) {
    const legRoot = add(hip, [0, 1]), reachable = (foot: Point): Point => {
      const dx = foot[0] - legRoot[0], dy = foot[1] - legRoot[1], length = Math.hypot(dx, dy)
      return length > TAKEOFF_REACH ? [legRoot[0] + dx * TAKEOFF_REACH / length, legRoot[1] + dy * TAKEOFF_REACH / length] : foot
    }
    frontAnkle = mix(frontAnkle, reachable([takeoff!.feet[0][0] * p.facing, takeoff!.feet[0][1]]), held)
    backAnkle = mix(backAnkle, reachable([takeoff!.feet[1][0] * p.facing, takeoff!.feet[1][1]]), held)
  }
  frontAngle = lerp(frontAngle, Math.PI - .08, p.reach)
  backAngle = lerp(backAngle, Math.PI + .06, p.reach)
  frontFlex = lerp(frontFlex, .03, p.reach); backFlex = lerp(backFlex, .03, p.reach)
  const contacts = p.grounded && !p.hang && !p.mantle ? p.anim.footwork?.feet : undefined
  const frontPlanted = contacts ? contacts[0].planted : p.grounded && !p.mantle && (frontStep.planted || !moving)
  const backPlanted = contacts ? contacts[1].planted : p.grounded && !p.mantle && (backStep.planted || !moving)
  if (contacts) {
    frontAnkle = [(contacts[0].x - p.x) * p.facing, contacts[0].y - p.y]
    backAnkle = [(contacts[1].x - p.x) * p.facing, contacts[1].y - p.y]
  }
  // Gliding across ice (characterAnimation.ts advanceCurl): the front foot slides under the hips and the
  // trailing leg stretches back, within the push crouch's reach.
  const curl = smooth(p.anim.curl ?? 0)
  // Standing taller once the hands are off, the trailing foot comes in so the leg still reaches it.
  if (curl) { frontAnkle = mix(frontAnkle, [6, -2.8], curl); backAnkle = mix(backAnkle, [-15 - 6 * bodyPush, -2.8], curl) }
  if (bodyPush && p.pushing!.palms) {
    // Meet the farther palm before applying a load. A long approach reach
    // advances the pelvis with the chest, rather than stretching the spine.
    let reach = 0
    for (const palm of p.pushing!.palms) {
      const wrist = pushPalmFrame([(palm.x - p.x) * p.facing, palm.y - p.y], [palm.nx * p.facing, palm.ny]).wrist
      const x = wrist[0] - preparationOffset, y = wrist[1]
      const dy = y - shoulder[1] - .7
      reach = Math.max(reach, x - shoulder[0] - Math.sqrt(Math.max(0, 18.7 ** 2 - dy * dy)))
    }
    const lean = reach * bodyPush, shift = Math.max(0, lean - 5)
    hip[0] += shift; waist[0] += shift + Math.min(5, lean) * .35
    shoulder[0] += lean; head[0] += lean
  }
  // Lower the pelvis when necessary; a planted foot must never be pulled off its anchor by IK.
  let supportDip = 0
  for (const [index, [ankle, planted]] of ([[frontAnkle, frontPlanted], [backAnkle, backPlanted]] as const).entries()) if (p.grounded && !p.mantle) {
    const rise = Math.sqrt(Math.max(0, 29 ** 2 - (ankle[0] - hip[0]) ** 2))
    const groundY = contacts ? contacts[index].groundY - p.y : 0
    const weight = planted ? 1 : smooth((ankle[1] - groundY + 8) / 5.2)
    supportDip = Math.max(supportDip, (ankle[1] - rise - (hip[1] + 1)) * weight)
  }
  if (supportDip) { hip[1] += supportDip; waist[1] += supportDip; shoulder[1] += supportDip; head[1] += supportDip }
  if (bodyPush) {
    // Clear the final pose after reach and balance adjustments. An earlier
    // head clamp was undone by the subsequent lean toward the palms.
    const trunk = [waist, shoulder, head].map(point => [...point] as Point)
    const faceX = (p.pushing!.wallX - p.x) * p.facing - HEAD_RADIUS - .1
    head[0] = Math.min(head[0], faceX)
    const clamped = [...head] as Point
    for (let pass = 0; pass < 8; pass++) {
      const intrusion = bodyIntrusion(p, head, HEAD_RADIUS)
      if (!intrusion) break
      head[0] += intrusion.x; head[1] += intrusion.y
    }
    // A small head nudge reads as looking. When something else at head height
    // (a crate riding the pushed one, a low ceiling, a crate caught in front)
    // would fold the neck instead, turn the whole trunk at the hip just far
    // enough, keeping the torso and neck whole: straightening back from
    // something in front, ducking forward under something above (#106). It
    // blends in over the next 20 degrees of fold so the pose never jumps; a
    // crouched push keeps its own low-ceiling clearance.
    const turn = (points: readonly Point[]) => {
      const angle = Math.atan2(points[2][1] - points[1][1], points[2][0] - points[1][0]) - Math.atan2(points[1][1] - points[0][1], points[1][0] - points[0][0])
      return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)))
    }
    const fold = p.crouching ? 0 : smooth((turn([waist, shoulder, head]) - NECK_FOLD) / (20 * Math.PI / 180))
      * smooth((turn([waist, shoulder, head]) - turn([waist, shoulder, clamped])) / .17)
    if (fold > 0) {
      const bend = (angle: number) => trunk.map(([x, y]) => {
        const dx = x - hip[0], dy = y - hip[1], c = Math.cos(angle), s = Math.sin(angle)
        return [hip[0] + dx * c - dy * s, hip[1] + dx * s + dy * c] as Point
      })
      const blocked = (angle: number) => bend(angle)[2][0] > faceX || !!bodyIntrusion(p, bend(angle)[2], HEAD_RADIUS)
      const clearAt = (limit: number) => {
        if (blocked(limit)) return null
        let low = 0, high = limit
        for (let i = 0; i < 12; i++) { const mid = (low + high) / 2; if (blocked(mid)) low = mid; else high = mid }
        return high
      }
      const intrusion = bodyIntrusion(p, trunk[2], HEAD_RADIUS)
      // Held back by the face, or pushed back (local -x) more than down: straighten first; otherwise duck first.
      const back = trunk[2][0] > faceX || !!intrusion && -intrusion.x > Math.abs(intrusion.y), duck = 1.1, straighten = -.8
      const angle = back ? clearAt(straighten) ?? clearAt(duck) : clearAt(duck) ?? clearAt(straighten)
      if (angle !== null) {
        const [bentWaist, bentShoulder, bentHead] = bend(angle)
        const blend = (point: Point, to: Point, from: Point = point) => { point[0] = lerp(from[0], to[0], fold); point[1] = lerp(from[1], to[1], fold) }
        blend(waist, bentWaist); blend(shoulder, bentShoulder); blend(head, bentHead)
      }
    }
  }
  // Near and far joints coincide in profile; depth comes only from overlap.
  const frontRoot = () => add(shoulder, [0, .7]), backRoot = frontRoot
  let frontArm = armPose(frontRoot(), frontAngle, frontFlex), backArm = armPose(backRoot(), backAngle, backFlex)
  const relaxedHands = squat * (1 - air)
  if (relaxedHands) for (const arm of [frontArm, backArm]) {
    arm.handAngle = handGeometry(arm).angle + relaxedHands * .28
    arm.handOpen = relaxedHands * .45
  }
  if (!p.grounded && p.terrain) {
    frontArm = clearLimb(p, frontArm, UPPER_ARM, FOREARM, 1, true)
    backArm = clearLimb(p, backArm, UPPER_ARM, FOREARM, 1, true)
  }
  if (pushing) {
    const wall = (p.pushing!.wallX - p.x) * p.facing
    const press = (arm: Limb, y: number, index: number) => {
      const palm = p.pushing!.palms?.[index]
      if (palm) {
        const point: Point = [(palm.x - p.x) * p.facing - preparationOffset, palm.y - p.y], normal: Point = [palm.nx * p.facing, palm.ny]
        const frame = pushPalmFrame(point, normal)
        // Anticipation starts a quarter second out, often far beyond arm's
        // reach, and a released push fades while the body leaves. The arm
        // rises toward the prop; the palm must not stretch out to it.
        const result = grippingArm(arm.root, frame.wrist, frame.palm, arm, pushing, 0, preparationOffset > 0, PUSH_PALM_CARRY)
        result.handAngle = mixAngle(handGeometry(arm).angle, frame.angle, pushing)
        result.handOpen = lerp(arm.handOpen ?? 0, 1, pushing)
        return result
      }
      const contactX = wall + (y + 43) * (p.pushing!.slope ?? 0) * p.facing
      const slope = (p.pushing!.slope ?? 0) * p.facing, length = Math.hypot(1, slope)
      const frame = pushPalmFrame([contactX, y], [-1 / length, slope / length])
      const result = grippingArm(arm.root, frame.wrist, frame.palm, arm, pushing)
      result.handAngle = mixAngle(handGeometry(arm).angle, frame.angle, pushing)
      result.handOpen = lerp(arm.handOpen ?? 0, 1, pushing)
      return result
    }
    // A wall's palms come down with a crouch, as a prop's do (playerContacts.ts): at standing height they were over
    // the crouched body's own head.
    const lowered = WALL_PALM_DROP * p.crouch
    frontArm = press(frontArm, -43 + lowered, 0); backArm = press(backArm, -46 + lowered, 1)
    // Loaded prop elbows clear a rotating face without moving either palm.
    // Unloaded reaches and blending wall palms retain their free clearance.
    // So do drawn palms still on their way to a new contact (playerContacts.ts eases them in): only a palm that has
    // arrived is an anchor. The motor's rig (no stance) places its palms at once.
    const arrived = p.pushing!.stance === undefined || pushing >= 1 && !p.pushing!.shift
    const contact = !!p.contacts?.push?.hands, anchored = contact && !!p.pushing!.palms && arrived
    frontArm = clearLimb(p,frontArm,UPPER_ARM,FOREARM,1,true,contact,anchored)
    backArm = clearLimb(p,backArm,UPPER_ARM,FOREARM,1,true,contact,anchored)
  }
  if (p.ledgeReach && !p.grounded) {
    const origin: Point = [(p.ledgeReach.x - p.x) * p.facing, p.ledgeReach.y - p.y]
    frontArm = clearLedgeReach(p, add(origin, FRONT_WRIST), add(origin, FRONT_GRIP), frontArm, p.ledgeReach.amount)
    backArm = clearLedgeReach(p, add(origin, BACK_WRIST), add(origin, BACK_GRIP), backArm, p.ledgeReach.amount)
  }
  const frontFacing = (contacts?.[0].facing ?? p.facing) * p.facing, backFacing = (contacts?.[1].facing ?? p.facing) * p.facing
  // A swinging foot or knee rises only out of a solid it has entered, never onto a face that leans over it.
  const terrainHeight = p.anim.footwork ? (x: number, y: number) => {
    const top = solidTopAt(p.anim.footwork!.terrain, p.x + x * p.facing, p.y + y, p.y)
    return top === null ? null : top - p.y
  } : undefined
  // Let the walking foot recover independently of the folding shin. The
  // tighter airborne limit pointed its toes down even on this low swing.
  const ankleFlex = .35 + .25 * gait * walk
  // Curl only the free toes toward the ground during the forward swing.
  // Loaded soles retain their forefoot contact as the heel lifts.
  const frontLeg = solveLeg(add(hip, [0, 1]), frontAnkle, contacts ? contacts[0].angle * frontFacing : lerp(frontStep.angle * (1 - squat) * moving, -.15, air), p.grounded, frontPlanted, frontFacing, 1 - air, -1,
    contacts ? contacts[0].groundY - p.y : 0, (contacts?.[0].groundAngle ?? 0) * p.facing, terrainHeight, squat, ankleFlex, frontStep.toeCurl * gait)
  const backLeg = solveLeg(add(hip, [0, 1]), backAnkle, contacts ? contacts[1].angle * backFacing : lerp(backStep.angle * (1 - squat) * moving, .12, air), p.grounded, backPlanted, backFacing, 1 - air, -1,
    contacts ? contacts[1].groundY - p.y : 0, (contacts?.[1].groundAngle ?? 0) * p.facing, terrainHeight, squat, ankleFlex, backStep.toeCurl * gait)
  const result: AthletePose = { hip, waist, shoulder, head, frontArm, backArm, frontLeg, backLeg, ...(lookTilt ? { headTilt: lookTilt } : {}) }
  // The trunk meets the palms as fully as the push has formed (playerContacts.ts eases the drawn stance in on every
  // footing): from a standstill against a crate, fitting it at once leapt from standing to a full reach in a single
  // frame. Letting go, it leaves them as gradually as the release fades, so pressing again picks up the pose drawn.
  // The motor's rig (gameplayPose.ts draws it in place of the drawn push, and it has no stance) keeps its own rule,
  // which gameplay reads: fitted at once, except on ice.
  // The drawn trunk also joins the palms over the first half unit past full stretch: fitting it at once there, which
  // draws the trunk in to a 17.5 reach, made it lurch a couple of units in one frame whenever a moving or tipping face
  // crossed that line.
  const drawn = p.pushing?.stance !== undefined
  const eased = drawn || !!p.contacts?.support?.platform.frictionless
  const weight = !eased ? 1 : smooth(p.pushing?.amount ?? 0) * (drawn && p.pushing?.palms ? smooth((pushReach(p, result) - FULL_STRETCH) / .5) : 1)
  // The drawn push mixes through the limbs' own bends, so bones keep their lengths part way; the rig keeps its own mix.
  const mixed = (fit: AthletePose) => drawn ? transferPose(result, fit, [0, 0], weight) : mixPoints(result, fit, weight)
  const fitted = p.grounded && p.pushing?.palms && (p.contacts?.push?.hands || eased && p.pushing.amount) && weight > 0
    ? weight >= 1 ? fitLoadedPushTrunk(p, result) : mixed(fitLoadedPushTrunk(p, structuredClone(result)))
    : result
  // Part way, neither arm is the one cleared above: a hand the blend has sunk into a solid (a letting-go palm carried
  // with the body into the face it left) is cleared again. One resting on a face is left there: refolding it moved
  // the hand a dozen units in a frame as a push let go. A palm that has arrived on its contact stays its anchor.
  if (fitted !== result && weight < 1 && p.pushing?.stance !== undefined) {
    const contact = !!p.contacts?.push?.hands, anchored = contact && pushing >= 1 && !p.pushing.shift
    for (const name of ['frontArm', 'backArm'] as const) if (limbClearance(p, fitted[name], { hands: true, handContact: true }).handIntrusion(fitted[name])) {
      fitted[name] = clearLimb(p, fitted[name], UPPER_ARM, FOREARM, 1, true, contact, anchored)
    }
  }
  return settleLocomotionContacts(p, fitted)
}

/** Every point of two poses, mixed (the motor rig's trunk fit on ice). */
function mixPoints(from: AthletePose, to: AthletePose, weight: number): AthletePose {
  const point = (a: Point | undefined, b: Point | undefined) => a && b ? mix(a, b, weight) : b ?? a
  const limb = <T extends Limb>(a: T, b: T): T => ({ ...b, root: point(a.root, b.root)!, joint: point(a.joint, b.joint)!, end: point(a.end, b.end)!,
    ...(a.hand || b.hand ? { hand: point(a.hand, b.hand) } : {}) })
  return { ...to, hip: point(from.hip, to.hip)!, waist: point(from.waist, to.waist)!, shoulder: point(from.shoulder, to.shoulder)!, head: point(from.head, to.head)!,
    frontArm: limb(from.frontArm, to.frontArm), backArm: limb(from.backArm, to.backArm), frontLeg: limb(from.frontLeg, to.frontLeg), backLeg: limb(from.backLeg, to.backLeg) }
}

/** Both arms placed on their working palms' wrists (lengths not yet kept). */
function armsOnPalms(p: Player, result: AthletePose) {
  return [result.frontArm, result.backArm].map((arm, index) => {
    const palm = p.pushing!.palms![index]
    const point: Point = [(palm.x - p.x) * p.facing, palm.y - p.y]
    const normal: Point = [palm.nx * p.facing, palm.ny]
    const frame = pushPalmFrame(point, normal)
    return { ...arm, end: frame.wrist, hand: frame.palm, handAngle: frame.angle, handOpen: 1 }
  })
}

/** How far the farther working wrist is from its shoulder. */
function pushReach(p: Player, result: AthletePose) {
  return Math.max(...armsOnPalms(p, result).map(arm => Math.hypot(arm.end[0] - arm.root[0], arm.end[1] - arm.root[1])))
}

/** The farthest a working wrist sits from its shoulder before the trunk must lean to it. */
const FULL_STRETCH = 18.98

/** A loaded grounded push fits the supported trunk to both force-bearing wrists. */
function fitLoadedPushTrunk(p: Player, result: AthletePose): AthletePose {
  const arms = armsOnPalms(p, result)
  if (arms.some(arm => Math.hypot(arm.end[0] - arm.root[0], arm.end[1] - arm.root[1]) > FULL_STRETCH + .001)) {
    // A canted face can expose only a high grip to a crouching body. Fit
    // the supported trunk to those wrists before folding the arms around
    // the face; a clamped wrist cannot represent a force-bearing palm.
    result = transferPushTurn(p, result, result, { ...result, frontArm: arms[0], backArm: arms[1] }, 1, 17.5)
    for (let pass = 0; pass < 8; pass++) {
      result.frontArm = clearLimb(p, result.frontArm, UPPER_ARM, FOREARM, 1, true, true, true)
      result.backArm = clearLimb(p, result.backArm, UPPER_ARM, FOREARM, 1, true, true, true)
      const visibleBall = pushBallSurface(p)
      let intrusion = bodyIntrusion(p, result.shoulder, 2.8, visibleBall)
      for (const arm of [result.frontArm, result.backArm]) {
        for (const [a, b] of [[arm.root, arm.joint], [arm.joint, arm.end]]) {
          for (let i = 0; !intrusion && i <= 10; i++) intrusion = bodyIntrusion(p, mix(a, b, i / 10), 1.65, visibleBall)
        }
      }
      if (!intrusion) break
      const shift: Point = [-Math.max(.2, Math.abs(intrusion.x)), 0]
      result.shoulder = add(result.shoulder, shift); result.head = add(result.head, shift)
      result = transferPushTurn(p, result, result, { ...result, frontArm: arms[0], backArm: arms[1] }, 1, 17.5)
    }
    result.frontArm = clearLimb(p, result.frontArm, UPPER_ARM, FOREARM, 1, true, true, true)
    result.backArm = clearLimb(p, result.backArm, UPPER_ARM, FOREARM, 1, true, true, true)
  }
  return result
}

/** Blend wall and slope contacts, then clear limbs against the terrain. */
function settleLocomotionContacts(p: Player, result: AthletePose): AthletePose {
  // Wall and slope contacts can coexist in a narrow gap. Blend each contact
  // instead of switching the entire rig when a brief slide starts or ends.
  const braced = p.wallBrace ? wallBracePose(p, result) : result
  const resolved = p.sliding ? slidingPose(p, braced) : braced
  if (!p.grounded && p.terrain && !p.sliding && !p.anim.slideEntry) for (const name of ['frontLeg', 'backLeg'] as const) {
    // A raised knee can cross a crate before the beveled motor hull does.
    // Apply the existing riser clearance to free legs in flight too; planted
    // shoes retain their actual support anchors.
    const leg = resolved[name]
    if (!leg.planted) resolved[name] = clearRiserLeg(p, leg, !!p.wallBrace)
  }
  if ((!p.grounded || p.sliding) && p.terrain) {
    resolved.frontLeg = clearAirborneFoot(p, resolved.frontLeg); resolved.backLeg = clearAirborneFoot(p, resolved.backLeg)
  } else if (p.terrain) {
    resolved.frontLeg = clearRiserLeg(p, resolved.frontLeg); resolved.backLeg = clearRiserLeg(p, resolved.backLeg)
  }
  if (p.sliding) {
    // Protect the final balance arms without moving a loaded wall palm away
    // from its own face. Knees still clear the actual sliding surface.
    for (const [i, name] of (['frontArm', 'backArm'] as const).entries()) {
      const bracing = wallBraceSharesSlide(p) && p.wallBrace!.hands[i] > 0
      resolved[name] = clearLimb(p, bracing ? resolved[name] : clearSlidingArm(p, resolved[name]), UPPER_ARM, FOREARM, 1, true,
        bracing, bracing && p.wallBrace!.hands[i] === 1)
    }
  }
  // A running shoe can already reach down a slope before the root starts
  // slipping. Clear its knee in both states so slide entry retains that bend.
  if (p.sliding || p.grounded) {
    resolved.frontLeg = clearSlidingJoint(p, resolved.frontLeg, 15, 14.5, 2.2)
    resolved.backLeg = clearSlidingJoint(p, resolved.backLeg, 15, 14.5, 2.2)
  }
  return resolved
}
