import type { BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import type { Injury } from './injury.ts'
import { besideCot, treatmentCot } from './admission.ts'
import { rearPosition, transferDistance } from './boarding.ts'
import { carryDuration, liftingGap } from './carry.ts'
import { cotEdge, cotSeat } from './chores.ts'
import { capturePose, mixFoot, transferPose } from './poseTransfer.ts'
import { ease } from './gait.ts'
import { appearances } from './cast.ts'

const upright: BoardingPose = {
  hips: .953, duck: .06, reach: 0, look: -.15,
  foot: s => ({ x: .05*s, y: .135*s, yaw: .12*s, pitch: 0, clearance: 0 }),
}

// Keep the injured leg long and brace on the sound hand. The heel stays
// on the ground as the knees fold and the patient settles back.
export function restingPose(injury: Injury, elapsed: number): BoardingPose {
  const sore = injury.kind === 'leg' ? injury.side : 0
  const sit: BoardingPose = {
    hips: .154, duck: .28, shift: -.043*sore, look: -.32, reach: 0, kneeOut: .14,
    hand: s => s === sore ? [.42,.12*s,.33] : [-.1,.28*s,.09],
    elbowDown: .63,
    foot: s => ({ x: s === sore ? .82 : .56, y: .16*s, yaw:.14*s, pitch: s === sore ? .68 : .08, clearance:0 }),
  }
  if (elapsed >= .95) return sit
  const pose = transferPose(capturePose(upright, .95), sit, elapsed)
  pose.duck += .46 * Math.sin(Math.PI * ease(elapsed / .95))
  return pose
}

// Slide the pack forward. Keep injured passengers centered so a full
// bench has room for the sling or the hand at the temple.
// Match the occupied seat to the last frame of the transfer.
export function passengerSeat(pose: BoardingPose, person: Flight['staff'][number], amount = 1) {
  // Hands in lap and elbows close to the ribs, even in the middle seat.
  pose.elbowDown = amount
  pose.elbowOut = (person.injury?.kind === 'head' ? -.54 : -.45) * amount
  if (amount === 1) pose.hand = d => [.28, .12 * d, 1.29]
  if (person.outfit === 'hiker') pose.hipX = .057 * amount
  return pose
}

const mix = (a: number, b: number, u: number) => a + (b - a) * u

function cradle(injury: Injury, seat: number, step: number, pace: number, tuck: number): BoardingPose {
  return {
    hips: seat, duck: -.9, reach: 0, look: -.59, glance: .37, shift: 0, twist: .13, elbowDown: .72,
    // Arms stay together over the lap. The sling or the hand at the
    // temple takes precedence over this free-arm pose.
    hand: d => d > 0 ? [.097, -.045, seat + .363] : [.214, .01, seat + .228],
    foot: d => {
      const leg = injury.kind === 'leg' && injury.side === d
      const swing = .016 * Math.sin(step - .64 + .17 * d) * pace
      return {
        // Keep the boots clear of the pilot's stride as the hips come in.
        x: (leg ? .508 : .322) + swing + .4 * tuck, y: .124 * d - tuck, yaw: .14 * d, pitch: (leg ? -.255 : -.73) + swing,
        clearance: seat - (leg ? .452 : .552) + .015 * d + .012 * Math.cos(2 * step) * pace,
      }
    },
  }
}

type Ramp = (start: number, end: number) => number

function reachFrom(a: Point, b: Point, u: number): Point {
  return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]
}

// The patient faces across the pilot. The left forearm reaches behind
// the waist, the right scoops under the knees. A pack adds depth, and
// a patient guarding their head leans further over their lap.
function groundGrip(back: boolean, seated: boolean, pack: boolean, injury: Injury): Point {
  if (seated) {
    // A seated patient has shifted onto the sound hip.
    const side = injury.kind === 'leg' ? injury.side : 0
    if (!back) return [.624 + .013 * side, .356, .168]
    return [pack ? .62 + .025 * side : .71, -.211, .321]
  }
  if (!back) return [.375, .356, .8]
  if (!pack) return [.643, injury.kind === 'arm' && injury.side < 0 ? -.213 : -.177, 1.12]
  return [.623, injury.kind === 'leg' ? -.268 : -.233, 1.12]
}

function doorGrip(held: Point, side: number, door: number, pack: boolean, u: number, ramp: Ramp) {
  const back = side < 0
  const aft = side !== door
  const hand = reachFrom([1.02, side * (aft ? .094 : .264), aft ? 1.27 : 1.066], held, u)
  // Slip the trailing hand past the boots as they clear the sill.
  if (aft) {
    const heel = ramp(.51, .65) * (1 - ramp(.7, .82))
    hand[0] -= .044 * heel
    hand[1] -= side * .038 * heel
  }
  if (door > 0) {
    // On the right the patient already faces the nose of the aircraft.
    const support = ramp(.15, .336) * (1 - ramp(.748, .927))
    const turn = ramp(.5, .79)
    hand[0] += support * (back ? .028 + .041 * turn : .063 - .025 * turn)
    if (back) hand[1] += support * ((pack ? .082 : .061) + .064 * turn)
    hand[2] += support * (back ? .015 : .056)
  } else {
    // On the left the hands change sides around a half turn. Move
    // in with the knees first, then bring the pack round the post.
    const slide = ramp(.14, .29) * (1 - ramp(.341, .55))
    const pivot = ramp(.631, .723) * (1 - ramp(.759, .923))
    hand[0] += .041 * slide + (back ? .05 : .015) * pivot
    hand[1] += (back ? .12 : -.015) * pivot
    hand[2] += (back ? .037 : .034) * pivot
    if (back && !pack) hand[1] -= .03 * ramp(.42, .59) * (1 - ramp(.664, .75))
  }
  return hand
}

// The patient's hips travel with the pilot's centre of mass. The two
// forearms support different loads: the pack and the underside of the knees.
export function carryPose(f: Flight, pilot: BoardingPose, seated: (side: number) => BoardingPose) {
  const p = f.pilot
  const { person, move } = f.carry!
  const injury = person.injury!
  const door = move && 'side' in move
  const floor = move && 'ground' in move
  const progress = move ? Math.max(0, move.time) / carryDuration[move.kind] : 1
  const lifting = move?.kind === 'lift' || move?.kind === 'out'
  const t = !move ? 1 : lifting ? progress : 1 - progress
  const ramp = (a: number, b: number) => ease((t - a) / (b - a))
  // Keep the whole cradle outside the moving panel. Once it is
  // clear, take a short step in alongside the skid to reach the seat.
  const stepIn = door ? .145 * ramp(0, .16) * (1 - ramp(.73, .98)) : 0
  const grip = floor ? ramp(.202, .43) : ramp(.025, .24)
  const u = ramp(floor ? .397 : .28, .92)
  const bend = grip * (1 - (door ? ramp(.32, .713) : u))
  const step = pilot.gait?.cycle ?? 0
  const pace = pilot.gait?.walk ?? 0
  const sway = (pilot.gait?.shift ?? 0) * .43
  const base = pilot.hips ?? pilot.gait?.height ?? .96
  const seat = base + .175 + .012 * Math.sin(f.time * 2.1) - .016 * Math.cos(2 * step) * pace
  // Once the boots are past the sill or the pilot's knees, draw the
  // weight into the chest. The lower forearm slides under both thighs.
  const close = ramp(.72, .984)
  // Leave room for a hand guarding the head or a sling across the ribs.
  // A head carry stays a little looser, so the cap has room.
  const near = injury.kind === 'head' ? .01 : .02
  const hug = near + (injury.kind === 'head' ? .066 : injury.kind === 'arm' ? .082 : .099)
  const underKnee = injury.kind === 'leg' && injury.side > 0 ? .117 : .127
  const pack = person.outfit === 'hiker'
  const build = appearances[person.profile.id]
  // Fit the near shoulder to the pilot's jacket. A smaller sling needs
  // less space than a full coat, particularly on the outside of a step.
  const fit = build && !pack && injury.kind === 'arm' ? ease((.312 - build.shoulder - build.sleeve) / .055) * close : 0
  const tuck = .05 * fit
  const x = .516 - (hug - .024 * pace) * close - tuck
  const y = sway - (injury.kind === 'leg' ? .071 : .048)
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const held: Point = [p.x + c * x - s * y, p.y + s * x + c * y, p.z]
  const facing = p.yaw + Math.PI / 2
  const holding = cradle(injury, seat, step, pace, tuck)
  const left = pack ? (injury.kind === 'head' ? -.443 : -.507) : -.39
  const fromSeat = floor && move.seated
  const extra = fromSeat
    ? Math.max(0, (move.ground.x - p.x) * c + (move.ground.y - p.y) * s - liftingGap) * bend : 0
  const release = move?.kind === 'cot' ? ramp(.232, .431) * (1 - ramp(.55, .757)) : 0

  pilot.hips = base - .04 * u - bend * (fromSeat ? .565 : floor ? .28 : door ? .04 : .142)
  pilot.shift = sway
  pilot.duck += (fromSeat ? .62 : floor ? .48 : door ? .72 : .682) * bend - .102 * u
  pilot.hipX = (pilot.hipX ?? 0) + (floor ? -.04 : door ? .326 : .105) * bend + .71 * extra + stepIn
  // Look up and away, so the bill of the cap clears the patient.
  pilot.look = (floor ? -.36 : .08) * bend + .24 * u
  pilot.glance = -.36 * grip + .57 * fit
  pilot.elbowDown = 1
  pilot.elbowOut = .22
  // Drop the left elbow below the back as the palm wraps around the far side.
  pilot.elbowPole = side => side < 0
    ? [-.4 + 1.26 * fit, -1.45 + .56 * fit, -.46 - .89 * fit]
    : [-1, .28 + .52 * release, -1]
  pilot.kneeOut = (floor ? .56 : .23) * bend
  pilot.gripWeight = () => grip
  // A broad palm against the back and the other turned up under the knees.
  pilot.grip = side => ({ axis: side < 0 ? [0, 0, 1] : [0, 1, 0], amount: grip, support: true })
  pilot.hand = side => {
    const back = side < 0
    const held: Point = back
      ? [.365 - (.068 + near) * close + .14 * fit, y + left + .019 * fit, seat + .215 - .01 * fit]
      : [.366 - (.026 + near) * close, y + .2 + .014 * close, seat - underKnee + .028 * close - .018 * fit]
    if (!move) return held
    if (door) {
      const hand = doorGrip(held, side, move.side, pack, u, ramp)
      hand[0] += stepIn
      return hand
    }
    if (floor) {
      const hand = reachFrom(groundGrip(back, move.seated, pack, injury), held, u)
      hand[0] += extra * .82
      // Follow the patient's ground height until the weight transfers.
      // On the bridge the two sets of feet can be a step apart in height.
      hand[2] += (move.ground.z - p.z) * (1 - u)
      return hand
    }
    // Free the patient's feet to turn toward the aisle at the cot.
    if (back) {
      const sling = injury.kind === 'arm' && injury.side < 0
      return reachFrom(sling ? [.75, -.335, 1.084] : [.779, -.302, 1.084], held, u)
    }
    const hand = reachFrom([.746, .286, .85], held, u)
    hand[0] -= .303 * release
    hand[1] += .175 * release
    return hand
  }
  if (pilot.action) {
    pilot.action.swing *= 1 - grip
    pilot.action.lean *= 1 - .76 * grip
    pilot.action.bank *= 1 - .6 * grip
    pilot.action.radio = 0
  }
  // Keep the helmet behind the patient's near shoulder on sharp turns.
  if (pilot.gait) pilot.gait.lead *= 1 - .7 * grip
  // While lining up, the patient still travels with the pilot. Start
  // the path in cabin space only once the pilot is on the mark.
  if (!move || (move.kind === 'load' && move.time <= 0))
    return { position: held, yaw: facing, pose: holding }

  if (door) {
    // Step in after the slider has opened. Lift the boots level with
    // the cabin floor before turning through the narrowest part.
    const feet = pilot.foot!
    pilot.foot = d => {
      const foot = feet(d)
      const advance = ramp(d < 0 ? 0 : .15, d < 0 ? .16 : .27) * (1 - ramp(.48, .87))
      return { ...foot, x: foot.x + (d < 0 ? .505 : .269) * advance,
        clearance: foot.clearance + .064 * Math.sin(Math.PI * advance) }
    }
    const side = move.side
    const out = ramp(.23, .84) - .083 * ramp(.673, .787) * (1 - ramp(.791, .945))
    const pivot = ramp(.419, .731)
    const seatPose = passengerSeat(seated(side), person)
    const pose = transferPose(capturePose(seatPose, .34, .59), holding, t)
    const rise = ramp(.18, .365) * (1 - ramp(.73, .946))
    pose.shift = (seatPose.shift ?? 0) * (1 - ramp(.18, .43))
    pose.hips = mix(1.124, seat, u) + .122 * rise
    pose.duck += .236 * rise
    pose.kneeOut = .05 * rise
    const staged = seatPose.foot!
    const lower = ramp(.71, .887)
    pose.foot = d => {
      const overSill = {
        x: .354 + .106 * ramp(.663, .75), y: .11 * d, yaw: .03 * d, pitch: -.04,
        clearance: .895 + (side < 0 ? .171 : .015) * rise,
      }
      const lifted = mixFoot(staged(d), overSill, ramp(.15, .39))
      return mixFoot(lifted, holding.foot!(d), lower)
    }
    const spot = rearPosition(f, side, mix(.54, transferDistance - x - stepIn, out),
      -.95 + (side > 0 ? .064 : .164 * ramp(.512, .591) * (1 - ramp(.637, .72))) * rise + side * y * out)
    const yaw = side > 0 ? f.yaw : f.yaw + Math.PI * pivot
    return { position: [spot.x, spot.y, mix(f.z, p.z, out)] as Point, yaw, pose }
  }
  if (extra > 0) {
    const feet = pilot.foot!
    pilot.foot = d => {
      const foot = feet(d)
      return { ...foot, x: foot.x + extra * (d < 0 ? .91 : .38) }
    }
  }
  const restAt = floor ? move.ground : besideCot(cotEdge)
  const rest: Point = [restAt.x, restAt.y, floor ? move.ground.z : treatmentCot.z]
  // If the lift is lined up beside a rail, shift in from the edge
  // before swinging the extended boot around.
  if (floor && t > 0) {
    const offset = ((rest[1] - p.y) * c - (rest[0] - p.x) * s) * ramp(0, .19)
    rest[0] += s * offset
    rest[1] -= c * offset
  }
  const end = floor ? move.seated ? restingPose(injury, 1) : upright : cotSeat(injury)
  const yaw = floor ? move.ground.yaw : treatmentCot.yaw
  const angle = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))
  // On a side approach, turn across the clear side, away from the
  // pilot's boots. A head-on lift already leaves room for the short arc.
  const delta = floor && move.seated && angle >= -2.2
    ? Math.PI / 2 - angle : Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw))
  const pose = transferPose(capturePose(end, floor ? .523 : .64, floor ? .397 : .28), holding, t)
  if (floor) {
    const arms = transferPose(capturePose(end, .295, .032), { ...holding, hand: d => {
      const [x, y, z] = holding.hand!(d)
      return [x, y, z - seat + pose.hips!]
    } }, t)
    pose.hand = arms.hand
    pose.gripWeight = arms.gripWeight
  }
  if (!floor && injury.kind === 'leg') {
    // Bring the long boot round the pilot's planted knee as the
    // patient turns to sit on the edge of the bed.
    const feet = pose.foot!
    pose.foot = side => {
      const foot = feet(side)
      return side === injury.side ? { ...foot, x: foot.x - .092 * release } : foot
    }
  }
  const slide = floor ? u : ramp(.245, .867)
  const position: Point = [
    mix(rest[0], held[0], slide),
    mix(rest[1], held[1], slide),
    mix(rest[2], held[2], u) + (floor ? .055 : .079) * Math.sin(Math.PI * u),
  ]
  return { position, yaw: yaw + delta * (floor ? ramp(.012, .356) : ramp(.294, .702)), pose }
}
