import { attachTether } from './tether.ts'
import { converse, startConversation } from './conversation.ts'
import { fromPump, handleHose, pumpAt, reach } from './hose.ts'
import { helpHiker } from './rescue.ts'
import { watchingKen } from './firstWeek.ts'
import { paceLimit } from './injury.ts'
import { atControls, millFor, operatorSpot } from './millStation.ts'
import { traceLine } from './abseil.ts'
import { outdoorPose } from './traversalPose.ts'
import { moveRopes } from './swing.ts'
import { wetSteps } from './swim.ts'
import { inStream, streamSurface } from './mineWater.ts'
import { scramble, faceSlope } from './scramble.ts'
import { attach, atLine, pickupLine, catchHoist, requestRelease, rig, rappel, type Rappel } from './rappel.ts'
import { tendSlider, handlePassenger, updatePassenger } from './passenger.ts'
import { callDog, greetPepper } from './pepper.ts'
import { playBall } from './ball.ts'
import { interruptThrow } from './ballPose.ts'
import { boardingClock, boardingDog, jumpDown } from './dogRide.ts'
import { canExit, nearTruck, truckStep, updateTruck } from './pickup.ts'
import { passingTraffic } from './traffic.ts'
import { bagAction, startTransfer, tendCargoDoors, transferDuration } from './supplies.ts'
import type { Flight, Controls } from './flight.ts'
import { crossChimney } from './mineDoor.ts'
import { carryRadius, clearSolids, holdingPatient, pilotPassage } from './pilotClearance.ts'
import { footbridge } from './footbridge.ts'
import { displayDepth, nearbyPost, nearbyTrees, verandaCorner } from './valley.ts'
import { checkStride, footing, recoverFooting, stepOff, strideRoom, trunkClearance, traversal, traverse } from './traversal.ts'
import { cross, readyToTravel, rightDoorsBusy } from './boarding.ts'
import { ease } from './gait.ts'
import {
  balance,
  footwork,
  hillPace,
  jogSpeed,
  runSpeed,
  stand,
  steer,
  stepToMark,
  stride,
} from './footwork.ts'

type Mode =
  | 'seated'
  | 'exiting'
  | 'walking'
  | 'approaching'
  | 'entering'
  | 'toTruck'
  | 'mounting'
  | 'driving'
  | 'dismounting'
export type FootInput = {
  x: number
  y: number
  jump?: boolean
  push?: number
  ropeBearing?: number
  throttle?: number
  climb?: number
  across?: number
  drop?: boolean
}

export function pilot(floor?: (x: number, y: number) => number) {
  return {
    mode: 'seated' as Mode,
    side: 1,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    ...footwork(),
    floor,
    parking: undefined as import('./parking.ts').Parking | undefined,
    travel: traversal(),
    rappel: null as Rappel | null,
    clock: 0,
    focus: 0,
    feedback: '',
    messageUntil: 0,
    ballast: 0,
  }
}

export const pilotId = 52
export const walkSpeed = 1.52
export { jogSpeed, runSpeed }
export const doorway = (f: Flight, side = f.pilot.side) => ({
  x: f.x - 0.63 * Math.cos(f.yaw) - side * 1.552 * Math.sin(f.yaw),
  y: f.y - 0.63 * Math.sin(f.yaw) + side * 1.552 * Math.cos(f.yaw),
})

export function nearDoor(f: Flight) {
  const p = f.pilot
  if (p.rappel || f.crash || !f.grounded) return 0
  for (const side of [1, -1]) {
    const door = doorway(f, side)
    const lateral = (p.y - f.y) * Math.cos(f.yaw) - (p.x - f.x) * Math.sin(f.yaw)
    if (lateral * side > 1 && Math.abs(p.z - f.z) < 0.35 && Math.hypot(p.x - door.x, p.y - door.y) < 1.75)
      return side
  }
  return 0
}

// The forward part of the rear handle's reach overlaps the boarding
// step. E boards here. The separate cargo action remains available.
export function cockpitStep(f: Flight) {
  const p = f.pilot
  const dx = p.x - f.x, dy = p.y - f.y
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  return !!nearDoor(f) && dx * c + dy * s > -1.05 && Math.abs(dy * c - dx * s) < 2.55
}

// Spend the last stride slowing the closing speed. A glancing
// approach to a person or post should retain the tangential step.
type Brush = { x: number; y: number; radius: number }
function stepAround(
  f: Flight,
  move: FootInput,
  length: number,
  vx: number,
  vy: number,
  dt: number,
): { vx: number; vy: number; brush?: Brush; nearestGap: number } {
  const p = f.pilot
  const patient = holdingPatient(f)
  let brush: Brush | undefined
  let nearestGap = Infinity
  function avoid(x: number, y: number, clearance: number, radius: number) {
    const u = x - p.x,
      v = y - p.y
    const r2 = u * u + v * v
    if (r2 > 1.4 ** 2 || r2 < 0.0001) return
    const r = Math.sqrt(r2)
    const gap = Math.max(0, r - clearance)
    if (gap < nearestGap) {
      nearestGap = gap
      brush = radius ? { x, y, radius } : undefined
    }
    const closing = (u * vx + v * vy) / r
    if (closing <= 0) return
    // Within the last millimetre the braking curve alone permits up to
    // twice the remaining gap. A rejected step would also lose the
    // tangential motion and pin a walker brushing past a trunk.
    const limit = Math.min(gap / dt, Math.sqrt(64 * gap + (16 * dt) ** 2) - 16 * dt)
    if (closing > limit) {
      const brake = closing - limit
      const tangent = (u * vy - v * vx) / r
      // Redirect only an oblique push. Bound the sidestep by the
      // forward speed given up, even on a nearly parallel pass.
      const ratio = Math.min(0.47, closing / (closing + 2 * Math.abs(tangent)))
      // A nearly centred push stops squarely. Tiny stick error
      // should not choose a side once the player has stopped.
      const miss = length ? Math.abs(u * move.y - v * move.x) / length : 1
      const square = (1 - ease((miss - 0.03) / 0.065)) * (1 - ease(Math.abs(tangent) / 0.56))
      const slide =
        ratio * brake * Math.tanh(tangent / 0.68) * ease(length) * (1 - square) -
        (square * tangent * brake) / closing
      vx -= (u * brake + v * slide) / r
      vy -= (v * brake - u * slide) / r
    }
  }
  // Slow only the component into the closest face so an oblique
  // approach can keep its stride along the runner or the skid.
  function hull(x: number, y: number, c: number, s: number, min: number, max: number, width: number) {
    const dx = p.x - x,
      dy = p.y - y
    const u = Math.max(min, Math.min(max, dx * c + dy * s))
    const v = Math.max(-width, Math.min(width, dy * c - dx * s))
    avoid(x + u * c - v * s, y + u * s + v * c, patient ? carryRadius + .04 : .434, 0)
  }
  if (!f.rooms?.cut) {
    if (!p.rappel && Math.abs(p.x - f.x) < 9 && Math.abs(p.y - f.y) < 9) {
      const c = Math.cos(f.yaw),
        s = Math.sin(f.yaw)
      // The slider comes out before it runs aft. Keep the full sweep
      // clear, even during an approach from behind the aircraft.
      hull(f.x, f.y, c, s, patient ? -3 : f.aircraft.aft, f.aircraft.nose, patient ? 1.15 : 1)
      hull(f.x, f.y, c, s, f.aircraft.tail - 0.35, f.aircraft.aft + 0.02, 0.491)
    }
    const q = f.cargo
    if (q && p.z < q.z + 1.55 && p.z + 1.8 > q.z) hull(q.x, q.y, 1, 0, -1.2, 1.2, 0.8)
    const d = f.truck
    if (!f.region && p.z < d.z + 0.66 && Math.abs(p.x - d.x) < 4.5 && Math.abs(p.y - d.y) < 4.5)
      hull(d.x, d.y, d.c, d.s, -2.16, 2.16, 0.95)
  }
  if (!f.rooms?.cut && p.mode === 'walking') {
    const corner = !f.region && p.z < 0.36 && verandaCorner(p.x, p.y)
    if (corner) avoid(corner.x, corner.y, patient ? carryRadius + .14 : .579, 0)
    const post = !f.region && nearbyPost(p.x, p.y, p.z, f.training)
    if (post) {
      // Mooring posts end below the cradle. Allow for the swinging
      // boots there. A shoulder-sized margin overlaps the opposite
      // post's margin and steers the pilot from side to side.
      const clearance = post.h - p.z <= .45 ? .82 : carryRadius + .112
      avoid(post.x, post.y, (patient ? clearance : .591) + post.w, post.w + .112)
    }
    if (!f.mine.inside) for (const tree of (f.region?.nearbyTrees ?? nearbyTrees)(p.x, p.y)) {
      // The grip solved both shoulders against the fork. Do not also
      // steer the departing wrists around the root at ground height.
      if (tree === p.travel.branch && p.travel.time < 0.26) continue
      if (p.z < tree.z + tree.h) avoid(tree.x, tree.y, patient ? carryRadius + .257 : trunkClearance, .257)
    }
    if (patient && !f.region && Math.abs(p.x - footbridge.x) < 2.4) {
      const { x, y, w, half } = footbridge
      const along = Math.max(-half, Math.min(half, p.y - y))
      // The timber uprights have depth and a wider base. A point at
      // the middle of each post leaves its corners in a sidestep.
      const end = y + (p.y < y ? -half : half)
      const postY = end + Math.max(-.28, Math.min(.28, p.y - end))
      for (const side of [-1, 1]) {
        avoid(x + side * w, y + along, carryRadius + .056, 0)
        avoid(x + side * w, postY, carryRadius + .16, 0)
      }
    }
    const seated = f.day?.jobs.find(j => j.rescue?.resting !== undefined)?.rescue
    for (const a of f.staff) if (Math.abs(a.z - p.z) < 1.65) {
      avoid(a.x, a.y, patient ? carryRadius + .342 : .647, .342)
      if (a.profile.id === seated?.id) {
        const reach = a.injury?.kind === 'leg' ? .73 : .58
        avoid(a.x + reach * Math.cos(a.yaw), a.y + reach * Math.sin(a.yaw), .61, 0)
      }
    }
    // Keep the passenger's landing free during the handoff to cabin space.
    for (const r of f.riders) {
      if ((r.mode === 'boarding' || r.mode === 'leaving') && Math.abs(r.person.z - p.z) < 1.65)
        avoid(r.person.x, r.person.y, 0.647, 0.342)
    }
  }
  return { vx, vy, brush, nearestGap }
}

function walk(f: Flight, move: FootInput, dt: number, speed = runSpeed) {
  const p = f.pilot
  const patient = holdingPatient(f)
  let facing: number | undefined
  if (patient && !f.region && Math.abs(p.x - footbridge.x) < footbridge.w &&
      Math.abs(p.y - footbridge.y) < footbridge.half + 2 && Math.abs(move.y) > Math.abs(move.x)) {
    // The portal is narrower than the span. Step across to the centre
    // before the patient's head or boots reach the timber uprights.
    const centre = Math.max(-1, Math.min(1, (footbridge.x - p.x) * 4))
    move = { x: centre * Math.abs(move.y), y: move.y }
  } else if (!f.kit.transfer) {
    const guided = f.rooms?.guide(p.x, p.y, move, patient) ?? { ...move, facing: undefined }
    facing = guided.facing
    // Back through a narrow opening if the player reverses before
    // the patient is clear. There isn't room to pivot on the sill.
    if (facing !== undefined && Math.cos(facing - p.yaw) < -.25) facing += Math.PI
    move = guided
    if (facing !== undefined && patient) {
      // If a walker interrupts the turn, finish lining up before
      // advancing into the jamb. Keep the lateral centring step free.
      const c = Math.cos(facing), s = Math.sin(facing)
      const forward = c * move.x + s * move.y
      const wait = ease((Math.abs(Math.sin(facing - p.yaw)) - .28) / .55)
      move = { x: move.x - c * forward * wait, y: move.y - s * forward * wait }
    }
  }
  // Door and bridge guidance can add a lateral step. Keep the same
  // walking limit in a diagonal correction and on a straight path.
  let length = Math.hypot(move.x, move.y)
  if (patient && length * runSpeed > 1.95) {
    const scale = 1.95 / (length * runSpeed)
    move = { x: move.x * scale, y: move.y * scale }
    length = 1.95 / runSpeed
  }
  const pace = length ? hillPace(p, move.x / length, move.y / length) : 1
  // On stairs transfer weight to the pivot foot before driving away.
  // On an open slope only an uphill reversal needs the full pause.
  const plant =
    p.turn && !p.turn.transferred
      ? p.tread?.(p.x, p.y)
        ? 1
        : ease((p.gradeX * move.x + p.gradeY * move.y) / 1.2)
      : 0
  const grade = Math.hypot(p.gradeX, p.gradeY)
  const ceiling = jogSpeed + (speed - jogSpeed) * (1 - ease((grade - 0.16) / 0.64))
  const top = f.rooms?.cut ? Math.min(speed, 2.65 / Math.max(0.01, length)) : ceiling
  const depth = p.bed ? Math.max(0, p.travel.waterZ - p.z) : 0
  const drag = ease(depth / 0.96)
  const landPace = Math.min(pace * top * (1 - 0.69 * p.travel.crouch), paceLimit(p.injury))
  const wadePace = 1.92 * (2.12 - 1.12 * Math.min(1, length))
  const scale = ((1 - 0.62 * plant) * (landPace - drag * Math.max(0, landPace - wadePace))) / Math.max(1, length)
  const dx = move.x * scale - p.vx,
    dy = move.y * scale - p.vy
  const braking = dx * p.vx + dy * p.vy < 0
  // Keep the existing walking response. Push harder out of a sprint
  // plant so a longer stride doesn't increase the turning circle.
  const target = Math.min(1, length) * scale
  const sprint = ease((Math.max(p.speed, target) - 1.65) / (jogSpeed - 1.65))
  const burst = ease((target - jogSpeed) / (runSpeed - jogSpeed))
  const brake = ease((p.speed - jogSpeed) / (runSpeed - jogSpeed))
  // A decisive push comes from the supporting leg. Taper it as the
  // runner opens their stride and keep small stick corrections precise.
  const push = sprint * (p.turn ? 1 : 0.35) * (1 - ease(p.speed / 3.7))
  const acceleration = braking
    ? length
      ? 16 + 13 * sprint + 45 * Math.max(brake, burst)
      : 24 + 15 * sprint + 56 * brake
    : 14 + 4 * sprint + 6 * push + 9 * burst
  // Filter small stick corrections while running. Large cuts, takeoff
  // and releasing the stick still get the full impulse on the first tick.
  const change = Math.hypot(dx, dy)
  const trim = ease((Math.min(target, p.speed) - jogSpeed) / 2) * (1 - ease(change / 1.6))
  const gain = Math.min(
    1 - trim * Math.exp(-dt / 0.053),
    (dt * (p.turn && !p.turn.transferred && !braking ? Math.min(18, acceleration) : acceleration)) /
      Math.max(0.001, change),
  )
  const x0 = p.x,
    y0 = p.y,
    previous = p.speed,
    yaw = p.yaw
  // Resolve axes separately to slide along walls and skids.
  // Spend the end of a sprint braking on the approach to a face.
  // Clamp the normal velocity only, leaving wall-parallel motion free.
  let roomX = 0,
    roomY = 0,
    nearest = Infinity
  function travel(v: number, axisX: number, axisY: number) {
    if (Math.abs(v) < 0.01 || f.rooms?.cut) return v * dt
    const sign = Math.sign(v)
    const space = strideRoom(f, axisX * sign, axisY * sign, (v * v) / 84 + Math.abs(v) * dt)
    if (space < nearest) {
      nearest = space
      roomX = axisX * sign
      roomY = axisY * sign
    }
    if (!Number.isFinite(space)) return v * dt
    const front = axisY && !f.region && p.z < 2.6 ? displayDepth(p.x, p.y + sign * space, 0.28) : 0
    const gap = Math.max(0, space - 0.46 - front)
    if (gap < 0.003) return 0
    // Include this tick in the stopping distance. The last stride
    // would otherwise use up its braking room before the last plant.
    const half = 21 * dt
    const limit = Math.sqrt(84 * gap + half * half) - half
    return sign * Math.min(Math.abs(v) * dt, limit * dt, gap)
  }
  const around = stepAround(f, move, length, p.vx + dx * gain, p.vy + dy * gain, dt)
  const { brush, nearestGap } = around
  // Resolve travel and rotation independently. Backing out of a
  // tight corner must remain possible, even from an older save.
  const loaded = patient && (f.rooms?.cut || f.rooms?.open)
  const space = (x: number, y: number, yaw: number) => f.rooms?.carryRoom?.(f, x, y, yaw) ?? 0
  let margin = loaded ? space(x0, y0, yaw) : 0
  const free = (x: number, y: number) => {
    if (!loaded) return true
    const next = space(x, y, yaw)
    if (next < margin) return false
    margin = next
    return true
  }
  // Brake into the room that's left. Rejecting whole steps behind someone
  // backing out of the way would stop and restart the pilot several times
  // a second, and shake the patient each time.
  let squeezing = false
  function settleInto(v: number, x: number, y: number, axisX: number, axisY: number) {
    if (!loaded || Math.abs(v) < 0.01) return v
    const sign = Math.sign(v), half = 9 * dt
    const fits = (d: number) => space(x + axisX * sign * d, y + axisY * sign * d, yaw) >= margin
    let far = (v * v) / 18 + Math.abs(v) * dt
    if (fits(far)) return v
    squeezing = true
    let near = 0
    for (let i = 0; i < 8; i++) {
      const d = (near + far) / 2
      if (fits(d)) near = d
      else far = d
    }
    return sign * Math.min(Math.abs(v), near / dt, Math.sqrt(18 * near + half * half) - half)
  }
  // Take both components of the last stride through the lip, even
  // when just the first axis leaves the deck.
  function leaveEdge() {
    p.vx = (p.x - x0) / dt
    p.vy = (p.y - y0) / dt
    p.travel.launchSpeed = p.travel.strideSpeed = p.speed = Math.hypot(p.vx, p.vy)
  }
  const vx = settleInto(around.vx, p.x, p.y, 1, 0)
  const x = p.x + travel(vx, 1, 0)
  const zx = footing(f, x, p.y, p.z)
  const hose = f.hose.place === 'hands'
  const carrying = f.carry || f.kit.place === 'hands' || hose
  if (!carrying && !f.kit.transfer && zx === undefined && stepOff(f, x, p.y)) {
    p.x = x
    p.y += travel(around.vy, 0, 1)
    leaveEdge()
    return
  }
  if (zx !== undefined && (!carrying || zx >= 0) && (!hose || fromPump(x, p.y, pumpAt(f)) <= reach) && free(x, p.y)) {
    p.x = x
    p.z = zx
  }
  const vy = settleInto(around.vy, p.x, p.y, 0, 1)
  const y = p.y + travel(vy, 0, 1)
  const zy = footing(f, p.x, y, p.z)
  if (!carrying && !f.kit.transfer && zy === undefined && stepOff(f, p.x, y)) {
    p.y = y
    leaveEdge()
    return
  }
  if (zy !== undefined && (!carrying || zy >= 0) && (!hose || fromPump(p.x, y, pumpAt(f)) <= reach) && free(p.x, y)) {
    p.y = y
    p.z = zy
  }
  clearSolids(f, p.z, x0, y0)
  p.vx = (p.x - x0) / dt
  p.vy = (p.y - y0) / dt
  p.speed = Math.hypot(p.vx, p.vy)
  const climb = !carrying && !f.kit.transfer ? faceSlope(p, dt) : undefined
  // Keep looking along the chosen course through a shoulder brush.
  // The brief lateral stride is not a second change of direction.
  const pass = (length && brush ? 0.52 : 1) * ease(1 - nearestGap / 0.51)
  // When a wall removes almost the entire stride, the small
  // remaining sidestep shouldn't start another turn every few ticks.
  const into = length && (move.x * roomX + move.y * roomY) / length
  const sidle = ease((0.88 - nearest) / 0.32) * ease((into - 0.78) / 0.2) * (1 - 0.67 * ease(p.speed / 2))
  const aim =
    climb ??
    steer(
      p,
      facing ?? (length > 0.01 ? Math.atan2(move.y, move.x) : undefined),
      dt,
      length * scale,
      p.travel.landing,
      facing === undefined ? Math.max(pass, sidle) : 1,
    )
  if (facing !== undefined && p.speed < .03 && !p.turn) {
    const turn = Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw))
    p.yaw = yaw + Math.max(-dt * 7, Math.min(dt * 7, turn))
  }
  // Edging past the cot, the course flickers as each axis finds room.
  // Follow it gradually so the patient's feet don't flick with it.
  if (squeezing) {
    const turn = Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)), most = 1.5 * dt
    p.yaw = yaw + Math.max(-most, Math.min(most, turn))
  }
  if (loaded && space(p.x, p.y, p.yaw) < margin) p.yaw = yaw
  if (!length && p.speed < .05 && (f.conversation || watchingKen(f))) {
    const a = f.staff.find(person => person.profile.id === (f.conversation?.id ?? 'ken'))
    if (a) {
      // Follow the handoff, then look a little ahead of the truck.
      const lead = a.trip?.driving?.id === 'hydro' ? 2 : 0
      const turn = Math.atan2(a.y-p.y,a.x-p.x-lead) - p.yaw
      const limit = dt * (f.conversation ? 5.6 : 3.8)
      p.yaw += Math.max(-limit, Math.min(limit, Math.atan2(Math.sin(turn),Math.cos(turn))))
    }
  }
  balance(p, previous, yaw, aim, dt)
  // Holding a direction against an obstacle is still active input.
  if (length > 0.05) p.idle = 0
  const room = p.speed > 0.02 ? strideRoom(f, Math.cos(p.yaw), Math.sin(p.yaw)) : Infinity
  checkStride(f, nearest - roomX * (p.x - x0) - roomY * (p.y - y0), roomX, roomY, dt)
  // Clear the near face with the toe on a cut. Only the boot
  // in flight can change its destination.
  let near
  if (brush && nearestGap < 0.58) {
    const yaw = Math.atan2(brush.y - p.y, brush.x - p.x)
    const reach = brush.radius - 0.075
    near = { x: brush.x - Math.cos(yaw) * reach, y: brush.y - Math.sin(yaw) * reach, yaw }
  }
  stride(p, dt, room, p.travel.scramble?.weight, p.travel.stop ?? undefined, near)
  if (!carrying && !f.kit.transfer) scramble(p, dt)
  return brush
}

// Contact planes are relative to the pilot's position and heading.
// Scripted steps must refresh them too, or a hand can still be bracing
// against the cabin after the pilot steps back and turns to the seat.
function updatePassage(f: Flight, brush?: Brush) {
  const p = f.pilot, t = p.travel
  t.passage =
    !f.rooms?.cut &&
    !t.driveStep &&
    !t.edge &&
    (t.mode === 'air' || t.mode === 'ground' || t.mode === 'wall')
      ? pilotPassage(f)
      : undefined
  if (brush) {
    // Keep the passing arm inside the available space.
    const dx = brush.x - p.x,
      dy = brush.y - p.y
    const angle = Math.atan2(dy, dx) - p.yaw
    const gap = Math.hypot(dx, dy) - brush.radius
    const space = (t.passage ??= { post: undefined, wall: undefined })
    if (!space.post || space.post.gap > gap) space.post = { x: Math.cos(angle), y: Math.sin(angle), gap }
  }
}

// Take the last step with the normal gait. Keep both feet planted while
// reaching down or passing through the door.
function lineUp(f: Flight, target: { x: number; y: number; yaw: number }, dt: number) {
  const p = f.pilot, t = p.travel
  // Straighten up from petting Pepper on the way, and only reach for a door
  // or a handle once upright. A hand still on a line can catch it again.
  const rising = t.transfer?.support === 'free' && t.mode === 'ground' && t.time < t.transfer.start + t.transfer.duration
  if (rising) t.time += dt
  const dx = target.x - p.x,
    dy = target.y - p.y
  const distance = Math.hypot(dx, dy)
  const shuffle = distance < 0.434
  if (!shuffle || p.speed > 0.32) {
    const brake = shuffle || (p.speed > walkSpeed && distance < (p.speed * p.speed) / 38)
    const rate = brake ? 0 : Math.min(walkSpeed * 1.2, Math.sqrt(16 * distance)) / distance / runSpeed
    const brush = walk(f, { x: dx * rate, y: dy * rate }, dt)
    updatePassage(f, brush)
    return false
  }
  p.travel.stop = null
  const ready = stepToMark(p, target, dt, (x, y) => footing(f, x, y, p.z))
  // At the mark the transfer owns the contacts. An arm must be able
  // to reach through an open hatch to the seat or a cargo handle.
  if (ready) p.travel.passage = undefined
  else updatePassage(f)
  return ready && !rising
}

// A separate call leaves X free for the rear door and any passengers.
// The pilot has to be beside the vehicle to let her out.
export function pepperDoor(f: Flight) {
  const r = f.pepper?.ride, p = f.pilot
  if (!r || r.stage !== 'riding' || r.call || p.mode !== 'walking' || p.travel.mode !== 'ground' ||
      p.rappel || f.conversation || f.rooms?.cut || f.carry || f.sliders.handle ||
      f.hose.transfer || f.hose.place === 'hands' || f.kit.transfer || f.kit.place === 'hands') return 0
  if (r.kind === 'truck') {
    const side = nearTruck(f)
    return Math.abs(f.truck.speed) < 0.1 && !(side > 0 && rightDoorsBusy(f)) ? side : 0
  }
  return !f.bouncing && !f.unattended && Math.hypot(f.vx, f.vy) < 0.1 ? nearDoor(f) : 0
}

function letPepperOut(f: Flight, input: Controls, dt: number) {
  const r = f.pepper?.ride, p = f.pilot
  if (!r) return false
  if (!r.call) {
    if (!input.callPepper || input.vehicle || input.action || input.interact || input.inspecting) return false
    const side = pepperDoor(f)
    if (!side) return false
    r.call = { side, elapsed: 0 }
    p.feedback = ''
  }
  if (r.stage === 'leaving') {
    p.travel.time += dt
    return true
  }
  const { side } = r.call
  const road = r.kind === 'truck'
  const mark = road ? truckStep(f.truck, side) : { ...doorway(f, side), yaw: f.yaw - side * Math.PI / 2 }
  if (input.walk?.drop || input.walk?.jump || input.vehicle || input.interact) {
    r.call = undefined
    return false
  }
  r.call.elapsed += dt
  const blocked = road
    ? Math.abs(f.truck.speed) >= 0.1 || passingTraffic(f, side) || !canExit(f, side)
    : !f.grounded || f.unattended || footing(f, mark.x, mark.y, f.z) === undefined
  if (!blocked && r.call.elapsed < 2.5) {
    if (!lineUp(f, mark, dt)) return true
    if (r.bench && r.bench < 1) return true
    if (jumpDown(f, r, side)) return true
  }
  r.call = undefined
  p.feedback = 'No room for Pepper here · Try the other door'
  p.messageUntil = f.time + 2
  return true
}

function handleBag(f: Flight, use: boolean, drop: boolean, dt: number) {
  const p = f.pilot,
    bag = f.kit
  const action = use && bagAction(f)
  if (action && !startTransfer(f, action)) {
    p.feedback = action === 'put' ? 'Find level ground' : 'Approach from a clear side'
    p.messageUntil = f.time + 1.4
    return true
  }
  const t = bag.transfer
  if (!t) return false
  p.feedback = ''
  p.travel.crouch *= Math.exp(-dt / 0.084)
  t.elapsed += dt
  if (!t.time && !lineUp(f, t, dt)) {
    if (t.elapsed > (t.action === 'load' || t.action === 'unload' ? 4 : 2.25) || drop) {
      if (t.action === 'put') bag.shelf = 0
      bag.transfer = null
    }
    return true
  }
  t.time += dt
  // If the hatch was left open, hand the doors back to the parcel
  // animation only once it reaches the fully-open part of its travel.
  if (t.action === 'pack' && t.time >= .53) f.truck.cargoOpen = false
  if (t.time >= transferDuration(t)) {
    if (t.action === 'pick') bag.shelf = 0
    bag.place =
      t.action === 'pack' ? 'truck' : t.action === 'load' ? 'aboard' : t.action === 'put' ? 'ground' : 'hands'
    bag.transfer = null
  }
  return true
}

export const crossingTime = cross + 0.57

function mineSteps(p: Flight['pilot'], dt: number) {
  if (p.x >= 1370 && p.x < 1389 && !p.travel.ripples.length && !p.travel.wetBoots) return
  p.travel.waterZ = streamSurface(p.x, p.y)
  wetSteps(p, dt, (x, y) => inStream(x, y) ? streamSurface(x, y) : undefined)
}

export function updatePilot(f: Flight, input: Controls, dt: number, passengers: number) {
  const p = f.pilot
  let use = !!(input.action || input.interact)
  if (f.ball?.play && (input.vehicle || input.inspecting || input.walk?.jump)) interruptThrow(f, outdoorPose(p))
  const greeting = !!f.conversation
  if (greeting) converse(f, input, use)
  if ((!f.region || f.training) && (f.parking.mask || p.mode === 'walking')) p.parking = f.parking
  const t = p.travel
  updatePassenger(f, dt)
  p.ballast = passengers
  const parked = f.grounded && !f.bouncing && !f.crash && f.lever < 0.45 && Math.hypot(f.vx, f.vy) < 0.1

  if (p.mode === 'walking') {
    recoverFooting(f)
    if (f.time >= p.messageUntil) p.feedback = ''
    if (millFor(f)?.operating && atControls(f)) {
      // Finish the approach on the same feet that walked up to the desk.
      lineUp(f, operatorSpot, dt)
      return
    }
    if (f.truck.cargoHandle && tendCargoDoors(f, dt, false, !!input.walk?.drop, lineUp)) return
    if (f.pepper?.ride && letPepperOut(f, input, dt)) return
    if (input.callPepper && !use && !input.vehicle && !input.inspecting) callDog(f)
    // A cockpit command can interrupt the latch animation. Leave the
    // rear door independent of the pilot's path to the front seat.
    if (f.sliders.handle && (input.vehicle || (input.interact && !f.rider)) && nearDoor(f))
      f.sliders.handle = null
    if (tendSlider(f, dt, use, lineUp)) return
    if (f.day && helpHiker(f, input, dt, use, lineUp)) return
    if (input.inspecting && t.mode === 'ground') {
      // Plant immediately, even mid-sprint. Don't bank an action for
      // when the trigger comes back up. The rest of the world keeps going.
      if (p.speed || p.turn || p.vx || p.vy) stand(p, true)
      t.buffer = 0
      t.held = !!input.walk?.jump
      t.dropping = !!input.walk?.drop
      t.time += dt
      t.landing = Math.max(0, t.landing - dt * 4)
      moveRopes(f, dt)
      return
    }
    if (f.carry) {
      walk(f, input.walk ?? { x: 0, y: 0 }, dt)
      if (f.mine.inside) mineSteps(p, dt)
      return
    }
    if (p.travel.mode === 'rappel') {
      const m = input.walk ?? { x: 0, y: 0 }
      if (!requestRelease(f, m, dt)) rappel(f, m, dt, use)
      return
    }
    if (t.releaseClimb) {
      const held = (input.walk?.climb ?? 0) * (t.releaseClimb === 'up' ? 1 : -1)
      if (held > .05 && held > Math.abs(input.walk?.across ?? 0) && !input.walk?.drop && !input.walk?.jump && !input.vehicle && !use)
        input = { ...input, walk: { x: 0, y: 0 } }
      else t.releaseClimb = null
    }
    if (use && f.cargo && attachTether(f)) return
    if (use && handlePassenger(f, !!input.interact && !!nearDoor(f))) return
    if (handleHose(f, use, dt, lineUp)) return
    const board = input.interact && f.kit.place === 'aboard' && cockpitStep(f)
    if (f.hose.place === 'pump' && handleBag(f, use && !board, !!input.walk?.drop, dt)) return
    if (f.kit.place === 'hands' || f.hose.place === 'hands') {
      const { x, y } = input.walk ?? { x: 0, y: 0 }
      const scale = Math.max(1, (Math.hypot(x, y) * runSpeed) / 2.65)
      walk(f, { x: x / scale, y: y / scale }, dt)
      return
    }
    // A passenger, parcel, fuel coupling or rescue always gets first use
    // of X. E still operates the vehicle doors when standing at a handle.
    if (use && !f.mine.inside && !greeting && !input.vehicle && !(input.interact && (nearDoor(f) || nearTruck(f))) &&
        startConversation(f)) {
      use = false
      if (input.interact) input = { ...input, interact: false }
    }
    const freeAction = use && !input.vehicle && !(input.interact && (nearDoor(f) || nearTruck(f)))
    if (freeAction && tendCargoDoors(f, dt, true, false, lineUp)) return
    if (f.ball && playBall(f, input, freeAction, dt, lineUp)) return
    if (f.pepper && greetPepper(f, input, freeAction, dt)) return
  }
  const door = input.vehicle || input.interact
  if (door && atLine(f)) {
    p.clock = 0
    p.mode = 'approaching'
    return
  }
  if (updateTruck(f, input, dt, lineUp)) return
  if (p.mode !== 'walking') {
    p.travel.held = !!input.walk?.jump
    p.travel.dropping = !!input.walk?.drop
  }
  if (door && p.mode === 'seated') {
    if (boardingDog(f, 'aircraft')) {
      p.feedback = 'Pepper’s getting in'
      p.clock = 1.2
      return
    }
    if (f.cargo?.line) {
      p.feedback = 'Release the tether before leaving the cockpit'
      p.clock = 2
      return
    }
    if (f.linePlatform) {
      p.feedback = 'Wait for the work platform to retract'
      p.clock = 2
      return
    }
    const line = parked ? undefined : rig(f)
    if (line) {
      p.side = line.side
      p.rappel = line
      p.z = line.top
      p.travel = traversal()
      attach(p, line)
      p.mode = 'exiting'
      p.clock = 0
      p.feedback = ''
    } else if (!parked) {
      p.feedback = f.grounded
        ? 'Land and lower collective to exit'
        : !f.autoHover ? 'Hold a steady hover and engage auto-hover'
        : !f.hoverAnchor ? 'Wait for auto-hover to settle'
        : 'Move over a clear landing spot'
      p.clock = 2
    } else {
      p.feedback = 'Doorway blocked'
      p.clock = 2
      for (const side of [p.side, -p.side]) {
        const door = doorway(f, side)
        const z = footing(f, door.x, door.y, f.z)
        if (z === undefined) continue
        p.side = side
        p.x = door.x
        p.y = door.y
        p.z = z
        p.yaw = f.yaw + (side * Math.PI) / 2
        stand(p)
        p.travel = traversal()
        p.mode = 'exiting'
        p.clock = 0
        p.feedback = ''
        f.lever = 0
        break
      }
    }
  } else if (door && p.mode === 'walking' && p.travel.mode === 'ground' && nearDoor(f)) {
    if (!readyToTravel(f)) {
      p.feedback = 'Wait for the passenger'
      p.messageUntil = f.time + 1.2
      return
    }
    p.side = nearDoor(f)
    p.mode = 'approaching'
    p.clock = 0
  }

  if (p.mode === 'seated') {
    if (p.feedback && (p.clock -= dt) <= 0) p.feedback = ''
    return
  }
  p.clock += dt
  if (p.mode === 'exiting') {
    p.focus = ease((p.clock - 0.5) / cross)
    if (p.clock >= crossingTime) p.mode = 'walking'
  } else if (p.mode === 'entering') {
    p.clock = boardingClock(f, 'aircraft', p.clock)
    p.focus = 1 - ease(p.clock / cross)
    if (p.clock >= crossingTime) {
      p.mode = 'seated'
      p.rappel = null
      p.travel = traversal()
      p.focus = 0
    }
  } else if (p.mode === 'approaching') {
    const line = pickupLine(f)
    if (!line && (!f.grounded || f.crash || f.mine.inside)) {
      p.mode = 'walking'
      return
    }
    const target = line ?? { ...doorway(f), yaw: f.yaw - (p.side * Math.PI) / 2 }
    if (lineUp(f, target, dt)) {
      p.clock = 0
      if (line && f.mine.inside) crossChimney(f, false)
      if (p.rappel) {
        p.mode = 'walking'
        attach(p, p.rappel)
      } else p.mode = 'entering'
    } else if (p.clock > 2.25) p.mode = 'walking'
  } else {
    const axis = input.walk ?? { x: 0, y: 0 }
    // Keep fine footwork and wall-relative actions at running sensitivity.
    // Extra stick travel above a jog adds speed along the same direction.
    const length = Math.hypot(axis.x, axis.y)
    const pace = Math.max(jogSpeed, runSpeed * Math.min(1, length))
    const gain = runSpeed / pace
    const move = { ...axis, x: axis.x * gain, y: axis.y * gain }
    const t = p.travel
    const moving = (p.rappel && catchHoist(p, move)) || traverse(f, move, use, dt, pace)
    if (t.descent || t.lifeline) traceLine(p, outdoorPose(p), dt)
    // The sleeve still has to clear the trunk during a jump. Keep the
    // same contact plane across takeoff and the first frame of landing.
    const brush = !moving
      ? walk(f, move, dt, pace)
      : t.mode === 'air' || t.mode === 'ground'
        ? stepAround(f, move, 0, 0, 0, dt).brush
        : undefined
    if (f.mine.inside) mineSteps(p, dt)
    else if (p.bed || t.wetBoots || t.ripples.length) wetSteps(p, dt)
    moveRopes(f, dt)
    updatePassage(f, brush)
  }
}
