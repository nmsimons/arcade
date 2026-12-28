import { untilLanding } from './fall.ts'
import type { Flight, Point } from './flight.ts'
import {
  pilotPose,
  restReach,
  landingTurn,
  landingReach,
  landingHeel,
  sprintAmount,
  jogSpeed,
  runSpeed,
} from './footwork.ts'
import { reachBack } from './ledgeRelease.ts'
import { ease, plant } from './gait.ts'
import { soilUnder, onBank } from './valley.ts'

function cap(height: number, limit: number, band: number) {
  const blend = Math.max(0, band - Math.abs(height - limit))
  return Math.min(height, limit) - (blend * blend) / (4 * band)
}

// The free leg punches through first. The trailing heel stays behind the
// hips until the apex, then folds up as the lead boot opens for contact.
// Use velocity for the descent so a tap and a held jump both find the floor.
export function jumpMotion(p: Flight['pilot'], time: number, vz: number) {
  const t = p.travel
  const { gait, action, hipX: launch } = pilotPose(p)
  const speed = t.mode === 'air' ? t.strideSpeed : t.line ? t.carry : p.speed
  // When reversing, speed passes through zero. Keep the original push
  // until the stride has opened, then follow the new landing velocity.
  const takeoffSpeed = t.launchSpeed + (speed - t.launchSpeed) * ease((time - 0.19) / 0.225)
  const run = ease(takeoffSpeed / 3.2)
  const sprint = sprintAmount(takeoffSpeed)
  const fast = ease((t.launchSpeed - jogSpeed) / (runSpeed - jogSpeed))
  const lead = t.front
  const line = ease(t.reaching)
  const brace = t.mode === 'air' ? ease(Math.min(t.brace, (time - 0.038) / 0.214)) : 0
  // A rising trail reaches the feet before the vertical speed alone
  // predicts touchdown. Open the stride relative to the incline.
  let grade = t.mode === 'air' ? t.airSlope : p.gradeX * Math.cos(p.yaw) + p.gradeY * Math.sin(p.yaw)
  vz -= p.gradeX * p.vx + p.gradeY * p.vy
  const liftOff = t.takeoff
  // The physical jump is immediate. At a standstill the first few
  // centimetres go into flexion, then extension off two planted toes.
  const pressTime = Math.max(0, time - 0.035 * liftOff)
  const open = ease(pressTime / 0.138)
  const drive = ease((vz + 2.6) / 6.4)
  // Open the feet against the actual ground. A short tap reaches
  // heel strike sooner. A long fall keeps some bend until the floor.
  const distance = t.airGap
  const untilContact = untilLanding(vz,distance,t.freeFall)
  const recover = t.mode === 'air' ? ease(1 - untilContact / 0.267) : ease((-vz - 0.3) / 5.5)
  const strideTurn = t.mode === 'air' && !t.stepPlant && !t.edge ? landingTurn(p, t.spin) * recover : 0
  const shore =
    t.mode === 'air' &&
    !p.floor &&
    recover > 0 &&
    onBank(p.x, p.y) &&
    Math.abs(p.z - distance - soilUnder(p)(p.x, p.y)) < 0.11
  const contactX = p.x + p.vx * untilContact
  const contactY = p.y + p.vy * untilContact
  let camber = 0
  if (shore) {
    const gx = (soilUnder(p)(contactX + 0.49, contactY) - soilUnder(p)(contactX - 0.49, contactY)) / 0.98
    const gy = (soilUnder(p)(contactX, contactY + 0.49) - soilUnder(p)(contactX, contactY - 0.49)) / 0.98
    grade += (gx * Math.cos(p.yaw) + gy * Math.sin(p.yaw) - grade) * recover
    camber = gy * Math.cos(p.yaw) - gx * Math.sin(p.yaw)
  }
  const arc = ease(pressTime / 0.21)
  const tuck = arc * (1 - recover)
  const steer = (p.vy * Math.cos(p.yaw) - p.vx * Math.sin(p.yaw)) / Math.max(jogSpeed, p.speed)
  const turn = steer * open * (1 - recover)
  const swing = lead * run
  const incoming = 1 - open
  // Carry the approach through the leap. A walk-off, wall kick or
  // standing jump that gains speed in midair has no running push-off.
  const runningStart =
    !t.kickTurn && !t.scrambleJump && !t.released && !t.letGo && (!t.freeFall || (t.apex ?? t.launchZ) > t.launchZ)
  const approach = runningStart ? ease((t.launchSpeed - 1) / 3.5) * (0.8 + 0.2 * fast) : 0
  const free = (1 - brace) * (1 - line) * (1 - recover)
  const bound = approach * run * free
  // At a walk or easy jog let the lead boot hang lower. Keep the
  // standing tuck and the high knee of a sprint at either end.
  const jog = runningStart ? ease(t.launchSpeed / 2.8) * (1 - sprintAmount(t.launchSpeed)) : 0
  // Drive the knee first, then unfold the shin past the knee as the
  // body crests. A tapped jump has less time to open out.
  const extend = ease((5.6 - vz) / 10.4)
  const flight = bound * open
  // Drive the rear leg down and back, then let the heel fold up.
  // Reach past the landing spot on descent and sweep back into contact.
  const stride = runningStart ? ease(t.launchSpeed / 1.95) * free : 0
  const pushOff = stride * ease(pressTime / 0.082) * (1 - ease((pressTime - 0.084) / 0.23))
  const heelReach = stride * run * ease((1.4 - vz) / 5.1)
  const contact = 0.22 + 0.37 * sprint
  // A left-foot takeoff can arrive anywhere in the arm cycle. When
  // the glove is still behind the hip, give it the full stride to rise.
  const arm = ease(time / (0.179 + 0.061 * ease(0.34 + action.swing * swing)))
  action.swing =
    action.swing * (1 - arm) -
    swing * arm * (contact + (0.98 - contact) * drive - 0.39 * (1 - drive) * (1 - recover))
  action.follow = action.follow * (1 - arm) - swing * arm * 0.76 * drive * (1 - recover)
  action.run = action.run * incoming + open * (0.24 + 0.55 * sprint + 0.22 * drive)
  action.bank = action.bank * incoming - 0.092 * swing * tuck + 0.105 * turn
  action.lean = action.lean * incoming + run * open * (0.05 + 0.1 * drive)
  action.radio *= incoming
  action.chest *= incoming
  action.head *= incoming
  // A jump can come straight out of a hard stop. Unwind the
  // braking elbows through the takeoff instead of dropping them.
  action.brake = action.brake * incoming + 0.18 * open * (1 - drive) * (1 - recover)
  gait.pelvis = gait.pelvis * incoming - swing * (0.1 * open + 0.15 * tuck)
  gait.shift *= incoming
  gait.lead *= incoming
  gait.walk = gait.walk * incoming + run * open
  gait.run = gait.run * incoming + run * open
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  // Don't retract the arms if acceleration starts in mid-leap.
  // The launch determines their backswing, landing speed the recovery.
  const ready = liftOff * (1 - 0.72 * ease(t.launchSpeed / 3.2))
  // Let the launch compress against both planted toes. Read the
  // rise over the push rather than the button state so a release
  // halfway through never switches poses in a single tick.
  const heightAbove = Math.max(0, p.z - t.launchZ)
  const strength = t.mode === 'air' ? ease((heightAbove / Math.max(time, 1 / 60) + 9 * time - 6.2) / 2) : 0
  const load = ease((time + 0.009) / 0.054) * (1 - ease((time - 0.039) / (0.072 + 0.026 * strength)))
  const swingUp = ease((time - 0.014 * liftOff) / (0.174 + 0.028 * liftOff))
  const uncoil = swingUp * (1 - ease((1.85 - vz) / 6.7))
  const balance = arc * (1 - drive)
  const sink =
    liftOff *
      cap(heightAbove, 0.421 + 0.147 * strength, 0.116 + 0.052 * strength) *
      (1 - ease((time - 0.052 - 0.022 * strength) / (0.223 + 0.119 * strength))) +
    (1 - liftOff) * cap(heightAbove * 0.56, 0.161, 0.092) * (1 - ease((time - 0.028) / 0.172))
  const gather = (0.011 + 0.073 * liftOff) * load
  const rise = 0.968 - 0.036 * run + 0.062 * drive - 0.078 * tuck
  const rock = t.scrambleJump && t.mode === 'air'
  const wind = liftOff * load
  const flare = ease((2.3 - vz) / 6.5) * arc
  const landing = (0.35 + 0.65 * (1 - run)) * flare
  // Free arms follow joint arcs instead of chasing a moving IK
  // target through the shoulder. A two-foot push swings both arms.
  // A running jump drives the elbow opposite the leading knee.
  action.raise = action.raise * incoming - 0.42 * wind + ready * 1.42 * uncoil - 0.56 * landing
  action.fold = action.fold * incoming + 0.44 * wind + 0.172 * ready * uncoil + 0.123 * flare
  action.spread = action.spread * incoming + 0.108 * wind + 0.32 * landing + 0.118 * balance + 0.396 * tuck
  action.swing -= (0.24 * run + 0.755 * ready) * lead * uncoil
  action.follow -= 0.21 * lead * uncoil
  // Keep the opposite arm reaching through the apex. Open the elbows
  // as the heel reaches out, before the arms resume their running swing.
  const reachArm = arm * bound
  action.swing += (-lead * (1.56 - 0.29 * extend) - action.swing) * reachArm
  action.follow *= 1 - reachArm
  action.run += (0.63 - 0.28 * extend - action.run) * flight
  action.raise += (0.24 - 0.16 * extend - action.raise) * flight
  action.spread *= 1 - 0.72 * flight
  const carry = bound * ease(pressTime / (0.24 - 0.102 * fast))
  const hipX =
    launch * incoming - 0.096 * wind - 0.049 * tuck - 0.031 * recover - 0.054 * brace +
    carry * (0.19 - 0.08 * extend)
  const hips = gait.height * incoming + rise * open - gather - sink
  // The chest comes over the toes before extension. The head and
  // the far glove anticipate the next footfall as the legs gather.
  action.hipRoll = action.hipRoll * incoming - 0.093 * lead * tuck
  action.head += 0.023 * wind
  action.bank -= lead * 0.091 * tuck
  action.bank *= 1 - 0.54 * flight
  action.lean += 0.26 * wind + 0.042 * tuck
  gait.shift += 0.023 * lead * tuck
  action.swing *= 1 - 0.49 * brace
  action.follow *= 1 - 0.59 * brace
  // Keep the elbows wide through the push. Turn the head and chest
  // toward the landing before the stride opens out.
  const edge = t.release
  const spin = edge && t.kickTurn ? t.spin : 0
  if (edge) {
    const push = 1 - ease((time - 0.16) / 0.229)
    action.swing *= 1 - 0.86 * push
    action.follow *= 1 - push
    action.raise += ((t.kickTurn ? 0.42 : 0.857) - action.raise) * push
    action.spread += ((t.kickTurn ? 0.47 : 0.62) - action.spread) * push
    action.fold += ((t.kickTurn ? 0.21 : -0.084) - action.fold) * push
  }
  const returnGrip = edge?.reach ?? 0
  const catchWeight = ease(returnGrip)
  if (catchWeight) {
    action.lean += (0.171 + 0.244 * ease((1.5 - t.grip.z + p.z) / 0.396)) * catchWeight
    action.swing *= 1 - catchWeight
    action.follow *= 1 - catchWeight
    action.raise += (0.79 - action.raise) * returnGrip
    action.spread += (0.32 - action.spread) * catchWeight
  }
  // Lift the hands away from the lip as the trailing knee catches
  // up, then reach down with one heel just before touching down.
  const falling = t.freeFall ? ease((t.launchZ - p.z + 0.05) / 0.66) * (1 - recover) * arc : 0
  const stretch = ease((-vz - 3.1) / 7.4)
  const catchUp = falling * (0.85 + 0.15 * stretch)
  if (falling) {
    action.swing *= 1 - 0.84 * falling
    action.bank += lead * (0.019 + 0.138 * stretch) * falling
    action.lean += falling * (0.142 - 0.207 * stretch)
    action.raise += (0.75 - 0.63 * stretch - action.raise) * falling
    action.spread += (1.03 + 0.66 * stretch - action.spread) * falling
    action.fold -= 0.35 * falling * run
    gait.pelvis += 0.21 * lead * falling
  }
  // Bring the legs under the body before breaking the surface. Let
  // the hands spread to arrest the plunge instead of reaching for a step.
  const plunge = ease(t.waterEntry) * ease((-vz - 1.6) / 5.4)
  action.spread += (1.24 - action.spread) * plunge
  action.raise += (0.04 - action.raise) * plunge
  action.fold -= plunge * (0.11 + 0.67 * run)
  action.swing *= 1 - 0.86 * plunge
  action.lean -= plunge * 0.094
  if (rock) {
    action.lean = 0.18
    action.swing *= 0.16
  }
  return {
    gait,
    action,
    kneeOut: rock ? 2 : 0.22 * wind + 0.06 * tuck + 0.43 * brace,
    hips,
    hipX,
    glance: 0.063 * spin,
    twist: 0.023 * spin - 0.25 * turn + 0.093 * lead * tuck,
    duck: (0.265 - 0.16 * flight) * tuck + 0.16 * recover + 0.09 * Math.abs(turn) + 0.112 * wind,
    look: open * (0.226 * drive - 0.125 * recover) + 0.162 * wind + 0.32 * brace + 0.35 * line - 0.264 * falling,
    reach: 0,
    palm: catchWeight,
    gripWeight: (side: number) =>
      Math.max(
        catchWeight,
        side === lead ? line : ease((line - 0.18) / 0.82),
        rock ? 1 : side === lead ? 0 : brace,
      ),
    hand(side: number): Point {
      if (edge && catchWeight) return reachBack(p, edge, side)
      if (line) return [0.476, t.crossLine + side * (0.125 - 0.079 * line), side === lead ? 1.793 : 1.614]
      if (brace && !rock) return [0.255, side * 0.293, 1.595]
      return [0.42 - 0.06 * tuck, side * 0.33, 1.36 + (0.25 - side * lead * 0.16) * drive]
    },
    foot(side: number) {
      const front = side === lead,
        boot = p.feet[side > 0 ? 1 : 0]
      const dx = boot.x - t.start.x,
        dy = boot.y - t.start.y
      const ground =
        (1 - ease((boot.lift - 0.008) / 0.102)) * (boot.start ? 1 - fast * ease(boot.lift / 0.021) : 1)
      // Keep the pushing toe still until the ankle has opened. A
      // foot which already left the ground travels with the stride.
      const pushTime = 0.017 + 0.064 * liftOff
      const plantTime = pushTime * ground * (1 - fast)
      const releaseTime = front ? 0.189 : 0.168 - 0.055 * approach * (1 - 0.6 * ground)
      const from =
        t.lock || (t.fromAir && t.mode === 'air') || Math.hypot(dx, dy) > 0.91
          ? 0
          : 1 - ease((time - plantTime) / (releaseTime + 0.012 * liftOff))
      // A descending lead foot may have just brushed the ground. Limit
      // its hold to one sprint tick of travel, then ease it forward.
      const hold = front && fast ? Math.min(1, runSpeed / (Math.max(1, time * 60) * t.launchSpeed * fast)) : 1
      const unpin = 0.119 + 0.012 * liftOff - fast * (front ? 0.018 : 0.076)
      const pin =
        (t.mode === 'air' || t.stepPlant) && vz > 0
          ? ground * hold * (1 - ease((time - plantTime) / unpin))
          : 0
      const press = cap(heightAbove, 0.227 + (0.318 + 0.089 * strength) * liftOff, 0.076)
      const extension = ease((time + 0.009 - 0.054 * liftOff) / (0.052 + 0.018 * liftOff))
      const startX = dx - (p.x - t.start.x) * pin,
        startY = dy - (p.y - t.start.y) * pin
      const across = startY * c - startX * s
      const width = across + side * ease(time / 0.056) * Math.max(0, 0.122 - side * across)
      const heading = boot.yaw - t.facing - side * 0.085
      const unwind = Math.atan2(Math.sin(heading), Math.cos(heading)) - (p.yaw - t.facing)
      const lift = front ? ease(pressTime / 0.191) * (1 - recover) : ease(pressTime / 0.315) * (1 - recover)
      const finish = landingReach(front, speed, grade)
      const release = edge && t.kickTurn ? 1 - ease((time - 0.182) / 0.185) : 0
      const reach = front ? 0.178 + 0.236 * (1 - drive) : -0.67 + 0.298 * (1 - drive) + release * 0.38
      const longStride = front ? 0.34 + 0.43 * extend : -0.82 + 0.19 * extend
      const airborneX =
        run * reach * (1 - recover) + bound * (longStride - reach) +
        (front ? 0.09 * heelReach : -(0.19 - 0.14 * approach) * pushOff)
      const step = ease(speed / 1.24)
      const still = p.tread ? 0 : 1 - step
      const rest = restReach(side, grade)
      const x =
        (finish + still * rest) * recover +
        (rock ? -0.13 * lift : airborneX + ready * lift * (front ? 0.177 : -0.244) * (1 - run))
      const height = front
        ? (0.292 + 0.065 * run - jog * (0.11 + 0.066 * drive)) * lift + flight * (0.114 - 0.087 * extend)
        : landingHeel(speed, grade) * step * recover + (0.227 + 0.023 * run) * lift + flight * (0.19 - 0.04 * extend)
      const pitch = front
        ? -(0.55 * drive + 0.094) * lift + flight * (0.12 + 0.09 * extend) + 0.07 * heelReach
        : -step * (0.46 + 0.41 * sprint) * recover - (0.43 + 0.72 * run) * (1 - recover)
      const flat = Math.min(boot.pitch, 0) * ground + boot.pitch * (1 - ground)
      const extended = flat - Math.max(0, 0.713 + flat) * ground * extension
      // Jumping late in a long stride can leave the support knee fully
      // extended. Roll up on the toe instead of pulling the hips down.
      const plantedX = startX * c + startY * s
      const trailing = hipX - plantedX
      const roll = ground * ease((trailing - 0.38) / 0.5) * ease(p.strideLean / 0.46)
      const bootPitch = extended - Math.max(0, 1.03 + extended) * roll
      const foot = {
        x:
          (x +
            ((front ? 0.19 - 0.14 * stretch : -0.28 + 0.09 * stretch) - x) * catchUp -
            (front ? 0.115 : 0) * brace) *
            (1 - from) +
          plantedX * from,
        y:
          side *
            (0.132 - 0.046 * run * (1 - recover) + (0.018 * still - 0.054 * step) * recover) *
            (1 - from) +
          width * from,
        clearance:
          (height +
            ((front ? 0.37 - 0.302 * stretch : 0.251 - 0.089 * stretch) - height) * catchUp +
            finish * grade * recover) *
            (1 - from) +
          (boot.lift + (p.terrain ? boot.z - t.launchZ : 0) - (press * ground + sink * (1 - ground))) * from,
        slope: boot.slope * from + Math.atan(grade) * recover,
        camber: boot.camber * (from + recover),
        pitch: (pitch + ((front ? -0.27 : -0.78) - pitch) * catchUp) * (1 - from) + bootPitch * from,
        yaw: side * (0.085 + 0.062 * still * recover) + unwind * from,
      }
      if (strideTurn) {
        const a = Math.cos(strideTurn),
          b = Math.sin(strideTurn)
        const dx = foot.x,
          dy = foot.y
        foot.x = dx * a - dy * b
        foot.y = dx * b + dy * a
        foot.yaw += strideTurn
      }
      if (shore) {
        const forward = finish + still * rest
        const lateral = side * (0.132 - 0.054 * step + 0.018 * still)
        const contact = soilUnder(p)(
          contactX + c * forward - s * lateral,
          contactY + s * forward + c * lateral,
        )
        const dz = contact - soilUnder(p)(contactX, contactY)
        const offset = dz - grade * finish
        foot.clearance += Math.max(-0.44, Math.min(0.44, offset)) * recover * (1 - from)
        foot.camber += (Math.atan(camber / Math.hypot(1, grade)) - boot.camber) * recover
      }
      if (plunge) {
        foot.x += (side * lead * 0.093 - 0.028 - foot.x) * plunge
        foot.clearance *= 1 - 0.8 * plunge
        foot.pitch += (-0.53 - foot.pitch) * plunge
        foot.slope *= 1 - plunge
        foot.camber *= 1 - plunge
      }
      const pressDown = front ? 0 : pushOff * (0.83 + 0.17 * approach)
      if ((from || pressDown) && time > 0 && (t.mode === 'air' || t.stepPlant)) {
        // Once the leg extends it carries the boot away. Forcing a
        // trailing toe to stay down would drag the whole pelvis back.
        const leg = plant(undefined, side, gait.shift, gait.pelvis, foot, action.hipRoll, hipX)
        foot.clearance += ease(time / 0.027) * (hips - cap(hips, leg.reach - 0.012, 0.04))
        // Use the remaining reach while keeping a soft bend in the knee.
        foot.clearance -= pressDown * Math.max(0, leg.reach - hips - 0.026)
      }
      return foot
    },
  }
}
