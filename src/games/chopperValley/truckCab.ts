import { cabBootTimes } from './boarding.ts'
import { type DogRide, benchSpace, makeRoom } from './dogRide.ts'
import { driverSeat as seat, roadFrame, steeringWheel as wheel } from './roadFrame.ts'
import { traveller, type BoardingPose } from './crew.ts'
import type { Point, Flight } from './flight.ts'
import { ease } from './gait.ts'
import type { Mesh } from './geometry.ts'
import { atDoor } from './poseTransfer.ts'
import { crossingTime, pilotId } from './pilot.ts'
import { hingeGrip } from './doors.ts'
import { cabDoor, rearFoot, truckFoot, truckStep, type cabVisit } from './pickup.ts'
import { suv } from './motorPool.ts'
import { streetGround } from './valley.ts'

export function cabPose(
  side: number,
  t: number,
  entering: boolean,
  steer = 0,
  groundZ = 0,
  stance?: Flight['truck']['stance'],
  contact?: (p: Point) => Point,
  guest = false,
  middle = 0,
  rear = false,
  service = false,
) {
  const ramp = (a: number, b: number) => ease((t - a) / (b - a))
  const foot = rear ? rearFoot : truckFoot
  const shift = foot.along - truckFoot.along
  const hinge = rear ? suv.rearHinge : suv.frontHinge
  // Get out through the other door only if the usual step is blocked.
  const cushion = rear ? Number(side > 0) : Number(guest)
  const slide = cushion + (Number(side > 0) - cushion) * ramp(0.067, 0.702)
  const pivot = ramp(0.36, 1.12)
  const rise = ramp(0.72, 1.43)
  const step = ramp(1.25, 2.14)
  // Slide behind the wheel before bringing the inside knee across.
  const through = ramp(.56, 1.06) * (1 - ramp(1.57, 2.14))
  const x =
    shift - 0.045 + (rear ? entering ? .123 : -.051 : service ? 0 : .083) * through +
    0.104 * (side > 0 ? pivot : ramp(0.675, 1.12)) -
    (side < 0 ? 0.051 * ramp(0.276, 0.569) * (1 - ramp(0.669, 0.991)) : 0) +
    (truckFoot.along - 0.059) * ramp(1.19, 2.35)
  // Each person can use the last handspan of bench by the window.
  // Keep the wheel, latch, running board and final boot marks fixed.
  const room = middle * (1 - pivot)
  const hip = (seat - 0.068 * room) * (1 - 2 * slide)
  const y = hip + side * (0.397 * pivot + 0.294 * rise + (truckFoot.across - 1.071) * step)
  const yaw = ((side * Math.PI) / 2) * (entering ? -(rear ? ramp(.57, 1.36) : ramp(.75, 1.78)) : pivot)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const local = (a: number, b: number, z: number, ground = 0): Point => {
    if (contact && ground < 1) {
      const [u, v, h] = contact([a, b, z])
      a += (u - a) * (1 - ground)
      b += (v - b) * (1 - ground)
      z += (h - z) * (1 - ground)
    }
    return [(a - x) * c + (b - y) * s, -(a - x) * s + (b - y) * c, z]
  }
  const lean = entering ? ramp(1.61, 2.11) * (1 - ramp(2.601, 2.81)) : 0
  const arc = (entering ? ramp(2.16, 2.36) : ramp(1.739, 2.117)) * (1 - ramp(2.515, 2.734))
  const away = side * (entering ? -1 : 1) * arc
  const passenger = rear || side > 0
  const release = passenger ? 0.481 : 0.195
  const mix = (a: Point, b: Point, u: number): Point => [
    a[0] + u * (b[0] - a[0]),
    a[1] + u * (b[1] - a[1]),
    a[2] + u * (b[2] - a[2]),
  ]
  function latch(outside: boolean) {
    const [u, v] = hingeGrip(
      hinge,
      0.898,
      rear ? suv.rearHandle : service ? -.26 : suv.frontHandle,
      outside ? 0.97 : 0.778,
      cabDoor(outside ? t : Math.min(t, release + 0.074), passenger ? 1 : side),
    )
    return local(u, side * v, service ? .899 : suv.handleHeight)
  }
  // Stand later on a high kerb to clear the roof and reach the latch.
  const hips =
    0.78 + (rear ? .053 * (1 - rise) + (entering ? .061 : .048) * through : 0) +
    0.252 * rise -
    0.053 * step +
    groundZ * (entering && groundZ > 0 ? ramp(1.494, 2.14) * (0.5 + 0.5 * ramp(2.622, 2.81)) : step) -
    0.103 * lean -
    0.052 * ramp(0.84, 1.34) * (1 - ramp(1.625, 1.955))
  const pose: BoardingPose = {
    hips,
    duck: (rear ? .956 : 0.93) * ramp(0.22, 0.96) * (1 - ramp(1.35, 2.07)) + 0.478 * lean,
    shift: 0.093 * away,
    roll: -0.16 * away,
    glance: 0.21 * side * lean,
    kneeOut: 0.26 * ramp(0.245, 0.71) * (1 - ramp(1.09, 1.48)),
    elbowDown:
      (1 - (passenger ? 0.28 : 0) * (1 - ramp(release, release + 0.15))) *
        (1 - (entering ? ramp(1.51, 1.94) : ramp(release, release + 0.328))) +
      1.45 * arc,
    reach: 0,
    // The latch arm folds back, the other stays outside the ribs.
    // Neither bend plane passes through the shoulder-to-glove line
    // as the passenger turns to face the road.
    elbowPole(d) {
      if (service) return
      return d === side ? [-1, -.25 * d, -.4] : [-.15, .86 * d, -.37]
    },
    foot(d) {
      const lead = entering ? d !== side : d === side
      const timing = lead ? cabBootTimes.lead : cabBootTimes.trail
      const over = ramp(timing.leaveSeat, timing.step)
      const down = ramp(timing.leaveStep, timing.ground)
      const settle = lead ? ramp(2.03, 2.49) : 0
      const board = rear ? (lead ? -.619 : -.448) : (lead ? -.126 : .157)
      const facing = entering ? -1 : 1
      const sole = stance?.limbs[d > 0 ? 1 : 0].foot
      const land =
        foot.along - (sole?.y ?? 0.132 * d) * side * facing + (lead ? 0.065 * (1 - settle) : 0)
      const z =
        0.45 -
        0.078 * over +
        (groundZ + (sole?.clearance ?? 0) - 0.372) * down +
        0.125 * Math.sin(Math.PI * over) +
        0.128 * Math.sin(Math.PI * down) +
        0.042 * Math.sin(Math.PI * settle)
      const rest = rear ? -.546 : .473
      const boot = local(
        rest + over * (board - rest) + down * (land - board),
        (hip + d * 0.134) * (1 - over) +
          side * (0.928 * over + (truckFoot.across - 0.928 + facing * (sole?.x ?? 0)) * down),
        z,
        down,
      )
      return {
        x: boot[0],
        y: boot[1],
        clearance: boot[2],
        pitch: (sole?.pitch ?? 0) * down,
        slope: (sole?.slope ?? 0) * down,
        camber: (sole?.camber ?? 0) * down,
        yaw:
          0.085 * d * (1 - down) +
          (sole ? Math.atan2(Math.sin(sole.yaw), Math.cos(sole.yaw)) : 0.085 * d) * down +
          ((side * Math.PI) / 2) * (entering ? -down : over) -
          yaw,
      }
    },
    gripWeight(d) {
      if (d === side) {
        if (!entering) return 1 - ramp(1.486, 1.812)
        return 1 - ramp(2.62, 2.81)
      }
      // Settle the inside hand over the knee before releasing the
      // grip, keeping the swinging glove out of Pepper's space.
      const free = ramp(0.121 + 0.32 * middle, 0.41 + 0.27 * middle)
      if (!entering) return 1 - free + ramp(0.895, 1.371) * (1 - ramp(1.793, 2.195))
      return 1 - free + ramp(0.825, 1.188) * (1 - ramp(1.473, 1.892))
    },
    hand(d) {
      const rim = wheel((d > 0 ? 0.27 : Math.PI - 0.27) - steer)
      const start = guest
        ? local(shift + (rear ? .25 : .21), hip + d * (.14 - .037 * room), rear ? .994 : 1.074)
        : local(...rim)
      const postX = rear ? suv.rearJamb : service ? -.37 : suv.frontJamb
      const jamb = local(postX + .118, 0.828 * side, 1.281)
      if (d !== side) {
        const lap: Point = [0.31, d * 0.109, 0.951]
        const rest = middle * ramp(0.018, 0.26) * (1 - ramp(0.68, 0.83))
        if (!entering && t > 0.45) {
          // Pull the window sill in as the boot leaves the board.
          const [u, v] = hingeGrip(hinge, .898, rear ? -.78 : .126, .733, cabDoor(t, passenger ? 1 : side, false))
          return mix(local(u, side * v, 1.166), lap, rest)
        }
        const hand = mix(start, jamb, ramp(0.415, 0.657))
        hand[1] += d * 0.28 * ramp(0.115, 0.258) * (1 - ramp(0.413, 0.652))
        return mix(hand, lap, rest)
      }
      if (entering && t > release + 0.074) {
        // Withdraw around the door, brace on the jamb, then move the
        // glove over the raised knee to the end of the dash.
        const post = local(postX + .069, 0.854 * side, 1.358 + Math.min(0, groundZ) * 0.75)
        const clear = mix(post, local(shift - .577, 1.5 * side, 0.93), ramp(2.08, 2.39))
        const dash = local(rear ? -.386 : .611, 0.759 * side, 1.151)
        const a = ramp(release + 0.074, release + 0.496)
        const place = mix(latch(false), dash, a)
        place[1] -= 0.09 * side * 4 * a * (1 - a)
        return mix(mix(place, clear, ramp(1.396, 1.814)), latch(true), ramp(2.33, 2.568))
      }
      // The near handle is a short reach. Get up to speed early,
      // leaving time to brake at the latch before the door swings.
      const tGrip = Math.min(1, t / release)
      const tail = Math.min(tGrip, 1 - tGrip)
      const travel = (tail < 0.16 ? (tail * tail) / 0.32 : tail - 0.08) / 0.84
      const u = passenger ? ramp(0, release) : tGrip < 0.5 ? travel : 1 - travel,
        v = 4 * u * (1 - u)
      const hand = mix(start, latch(false), u)
      hand[0] += (passenger ? 0.08 : 0.058) * v
      hand[1] += (passenger ? -0.19 : 0.091) * side * v
      hand[2] -= (passenger ? 0.006 : 0.096) * v
      // Let the glove pass inside the elbow as it leaves the jamb.
      // Releasing straight back aligns the forearm with the bend axis.
      const free = ramp(1.48, 1.82)
      jamb[1] -= side * 0.216 * 4 * free * (1 - free)
      return mix(hand, jamb, ramp(release + 0.07, release + 0.351))
    },
  }
  if (room) {
    const tucked = room * (1 - ramp(0.46, 0.78))
    pose.elbowOut = -0.47 * tucked
    if (guest) pose.elbowDown = (pose.elbowDown ?? 0) + 0.28 * tucked
  }
  if (stance && crossingTime - t < stance.duration)
    return { x, y, yaw, pose: atDoor(stance, pose, crossingTime - t, groundZ) }
  return { x, y, yaw, pose }
}

export function pickupCab(MeshType: new () => Mesh, rear = false) {
  const interior = new MeshType()
  const lining = 0x3c4341,
    cloth = 0x53615e
  if (rear) {
    interior.box(-1.146, -.699, .452, .47, 1.398, .274, cloth)
    interior.box(-1.165, -.729, .715, .123, 1.458, .588, cloth)
    for (const side of [-1, 1]) {
      interior.box(-1.151, .38 * side - .154, 1.303, .117, .308, .144, lining)
      interior.box(-.331, .38 * side - .154, 1.23, .117, .308, .144, lining)
    }
  } else {
    interior.box(-0.49, -0.84, 0.362, 1.48, 1.68, 0.088, lining)
    interior.box(-0.51, -0.811, 0.45, 0.09, 1.622, 0.63, lining)
  }
  interior.box(0.662, -0.81, 0.45, 0.33, 1.62, 0.63, lining)
  interior.box(-0.31, -0.685, 0.45, 0.475, 1.37, 0.223, cloth)
  interior.box(-0.344, -0.685, 0.65, 0.12, 1.37, 0.58, cloth)
  if (!rear) for (const d of [-1, 1]) interior.box(-0.393, d * 0.844 - 0.05, 0.417, 1.177, 0.1, 0.074, lining)
  interior.tube([0.696, seat, 0.946], [0.534, seat, 1.184], 0.048, lining, 6)
  interior.tube(wheel(0), wheel(Math.PI), 0.024, lining, 5)
  // A continuous rim shares every bend. The triangles saved on tube
  // end caps give us twice as many steps around the wheel.
  const n = 24, grip = 0.017
  const rim = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n
    return [wheel(a, grip), wheel(a, 0, grip), wheel(a, -grip), wheel(a, 0, -grip)]
  })
  for (let i = 0; i < n; i++) {
    const a = rim[i], b = rim[(i + 1) % n]
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length
      interior.quad(a[j], b[j], b[k], a[k], lining)
    }
  }
  return { interior, seated: new Map<number, Mesh>(), guests: new Map<string, Mesh>(), MeshType }
}

const localView = { x: 0, y: 0, z: 0, time: 0, crash: null, pilot: { x: 0, y: 0, z: 0, focus: 0 } }
// Look through the bend. Backing up turns the shoulders partway
// towards the passenger window while both gloves stay on the rim.
type DriverView=Pick<Flight['truck'],'steer'|'reverseLook'|'pitch'|'roll'>
export function watchRoad(pose: BoardingPose, d: DriverView, weight: number, room = 0) {
  const back = ease(d.reverseLook)
  const ahead = d.steer * (1 - back)
  pose.glance = (pose.glance ?? 0) + (0.79 * ahead + 1.68 * back) * weight
  pose.look = (pose.look ?? 0) - (0.08 * back + 0.64 * d.pitch) * weight
  pose.twist = (pose.twist ?? 0) + (0.177 * ahead + 0.318 * back) * weight
  pose.roll = (pose.roll ?? 0) + (0.057 * back - (0.65 - 0.48 * room) * d.roll) * weight
  pose.duck += (0.09 * back - 0.44 * d.pitch) * weight
}
export function drawDriver(
  m: Mesh,
  cab: ReturnType<typeof pickupCab>,
  d: DriverView & Pick<Flight['truck'],'x'|'y'|'z'|'s'|'c'|'slope'|'grade'|'side'|'stance'> &
    Partial<Pick<Flight['truck'], 'shotgun' | 'driverLook'>>,
  visit: ReturnType<typeof cabVisit>,
  person?:Flight['staff'][number],
  dog?: DogRide,
) {
  const body = m.transform
  // Bake steady driving and small distant poses. In motion stamp the
  // individual rig parts directly into the same batch as the truck.
  const turn = Math.round(d.steer * 10)
  const room = benchSpace(dog)
  const key = d.shotgun ? 200 : room ? turn + 100 : turn
  const active =
    !!visit || !!person || !!d.driverLook || (room > 0 && room < 1) ||
    (m.pixelsPerMetre >= 16 &&
      (d.reverseLook > 0 || Math.abs(d.steer) > 0.009 || Math.abs(d.pitch) + Math.abs(d.roll) > 0.004))
  let actor = active ? undefined : cab.seated.get(key)
  if (!actor) {
    let floor = 0
    let contact: ((p: Point) => Point) | undefined
    if (visit) {
      const at = truckStep(d, d.side)
      const level = truckFoot.along * d.slope + d.side * truckFoot.across * d.grade
      floor = streetGround(at.x, at.y, 0.42) - d.z - level
      // The driver comes upright while loading the step. Convert grips
      // and the boot still on the tread back into the driver's frame.
      const seated = 1 - ease((visit.time - 0.65) / 0.94)
      if (seated < 1) {
        const driver = roadFrame(d, true, seated, level)
        contact = (p) => driver.local(body(p))
        m.transform = driver.place
      }
    }
    const { x, y, yaw, pose } = cabPose(
      d.side,
      visit?.time ?? 0,
      visit?.entering ?? false,
      active ? d.steer : turn * 0.1,
      floor,
      d.stance,
      contact,
      d.shotgun,
      room,
      false,
      !!person,
    )
    if (active) {
      const seated = 1 - ease((visit?.time ?? 0) / 0.4)
      if (d.shotgun) {
        const glance = seated * ease(d.driverLook ?? 0)
        pose.glance = (pose.glance ?? 0) - 1.04 * glance
        pose.twist = -0.19 * glance
        pose.look = -0.17 * glance
      } else watchRoad(pose, d, seated, room)
      if (dog && visit) makeRoom(dog, visit.entering ? crossingTime - visit.time : visit.time, pose)
      traveller(m, localView, [x, y, 0], yaw, pilotId, pose, person, m.transform)
      m.transform = body
      return
    }
    actor = new cab.MeshType()
    traveller(actor, localView, [x, y, 0], yaw, pilotId, pose)
    cab.seated.set(key, actor)
  }
  m.stamp(actor)
}

// Each passenger uses their own door. Keep the hips and the planted
// boot in different frames while crossing the step on a banked road.
export function drawTruckGuest(
  m: Mesh, cab: ReturnType<typeof pickupCab>, d: Flight['truck'],
  guest: NonNullable<Flight['rider']>, dog?: DogRide,
) {
  const { person, side, clock, front } = guest
  const entering = guest.mode === 'boarding'
  const room = front ? benchSpace(dog) : 0
  const steady = guest.mode === 'riding' && (room === 0 || room === 1)
  const key = steady ? [person.index, side, front ? 1 : 0, room, person.injury?.kind, person.injury?.kind === 'head' ? 0 : person.injury?.side].join('/') : ''
  const saved = steady && cab.guests.get(key)
  if (saved) {
    m.stamp(saved)
    return 0
  }
  const body = m.transform
  const step = front ? truckFoot : rearFoot
  const level = step.along * d.slope + side * step.across * d.grade
  const upright = ease((clock - .65) / .94)
  const frame = upright ? roadFrame(d, true, 1 - upright, level) : undefined
  const contact = frame && ((p: Point) => frame.local(body(p)))
  const { x, y, yaw, pose } = cabPose(
    side, clock, entering, 0, guest.ground - level, undefined, contact, true, room, !front,
  )
  if (steady) {
    const actor = new cab.MeshType()
    traveller(actor, localView, [x, y, 0], yaw, 0, pose, person)
    cab.guests.set(key, actor)
    m.stamp(actor)
  } else {
    if (frame) m.transform = frame.place
    traveller(m, localView, [x, y, 0], yaw, 0, pose, person, m.transform)
    m.transform = body
  }
  return cabDoor(clock, 1, entering)
}
