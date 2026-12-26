import { axles, traction, type Bog } from './traction.ts'
import { parkedContact } from './parking.ts'
import { contact, free, overlap, vehicleBlocker } from './vehicleContact.ts'
import { recordDamage } from './daybook.ts'
import { zebra, usingZebra } from './townPaving.ts'
import { onDeck, onStreet, verge } from './roadSurface.ts'
import { passingTraffic } from './traffic.ts'
import { cross, rightDoorsBusy, roadGuest } from './boarding.ts'
import { boardingClock, boardingDog } from './dogRide.ts'
import { createDrive, drive, chassis } from './driving.ts'
import { trackTyres, tyreTracks } from './tyreTracks.ts'
import type { Flight, Controls } from './flight.ts'
import { ease } from './gait.ts'
import { footwork, stand } from './footwork.ts'
import { capturePose } from './poseTransfer.ts'
import { outdoorPose } from './traversalPose.ts'
import { footing, traversal } from './traversal.ts'
import { streetGround } from './valley.ts'
import { truckMeetsHerd } from './wildlife.ts'

export const pickup = () => ({
  ...createDrive(),
  x: 10.6,
  y: 8.6,
  z: 0.025,
  slope: 0,
  lift: 0,
  grade: 0,
  bend: 0,
  reverseLook: 0,
  lookRate: 0,
  bump: 0,
  scrape: 0,
  metal: false,
  bumpTime: -1,
  side: -1,
  // The exit door can change if a bank blocks it. Keep the seat until both boots are out.
  shotgun: false,
  driverLook: 0,
  stance: null as ReturnType<typeof capturePose> | null,
  blend: 0,
  cabCover: 0,
  unload: false,
  cargoOpen: false,
  cargoHandle: null as null | { x: number; y: number; yaw: number; time: number; elapsed: number },
  pace: 0,
  grass: 0,
  paved: false,
  deck: false,
  gear: 1,
  tracks: tyreTracks(),
  power: 0,
  wheelSlip: 0,
  slipTravel: 0,
  axleWarp: 0,
  bank: false,
  depth: 0,
  bog: null as Bog | null,
  ready: false,
  headlights: false,
  clock: 0,
  lead: 0,
  queue: 0,
})
type Truck = ReturnType<typeof pickup>

export function insideTruck(d: Truck, x: number, y: number, margin = 0) {
  const dx = x - d.x,
    dy = y - d.y
  return Math.abs(dx * d.c + dy * d.s) < 2.16 + margin && Math.abs(dy * d.c - dx * d.s) < 0.95 + margin
}

export function nearTruck(f: Flight) {
  const p = f.pilot,
    d = f.truck
  if (
    f.region ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    Math.abs(p.z - d.z) > 0.55 ||
    f.kit.place === 'hands' ||
    f.kit.transfer
  )
    return 0
  const x = p.x - d.x,
    y = p.y - d.y
  const lateral = y * d.c - x * d.s
  return Math.abs(x * d.c + y * d.s) < 1.59 && Math.abs(lateral) > 1 && Math.abs(lateral) < 2.65
    ? Math.sign(lateral)
    : 0
}

// The standing pose stays behind the door at full swing.
export const truckFoot = { along: -0.57, across: 1.428 }
// The rear doors are shorter, with the step just behind their arc.
export const rearFoot = { along: -1.412, across: 1.428 }
export function truckStep(d: Pick<Truck,'x'|'y'|'c'|'s'>, side: number, rear = false) {
  const foot = rear ? rearFoot : truckFoot
  return {
    x: d.x + foot.along * d.c - side * foot.across * d.s,
    y: d.y + foot.along * d.s + side * foot.across * d.c,
    yaw: Math.atan2(d.s, d.c) - (side * Math.PI) / 2,
  }
}

export function cabDoor(t: number, side: number, entering = true) {
  // The passenger-side handle only comes within reach partway
  // across the bench. Both doors clear the boot before it swings out.
  const open = side > 0 ? ease((t - 0.487) / 0.455) : ease((t - 0.196) / 0.493)
  return open * (entering ? ease((cross + 0.38 - t) / 0.465) : ease((2.671 - t) / 1.108))
}

export function cabVisit(f: Flight) {
  const mode = f.pilot.mode,
    time = f.truck.clock
  if (mode !== 'mounting' && mode !== 'dismounting') return
  const out = mode === 'mounting' ? cross + 0.57 - time : time
  const open = cabDoor(out, f.truck.side, mode === 'mounting')
  return { time: out, open, entering: mode === 'mounting' }
}

type Contact = { u: number; v: number; z: number; helicopter?: boolean; terrain?: boolean }
function wheelsDown(d: Truck, f: Flight | null, contact: Contact = { u: 0, v: 0, z: 0 }) {
  const { slope, grade, z, warp, bank, depth, blocked } = axles(d.x, d.y, d.c, d.s)
  if (Math.abs(z - d.z) > 0.23 || blocked) {
    contact.u = contact.v = 0
    contact.helicopter = false
    contact.terrain = true
    return false
  }
  if (f && (
    truckMeetsHerd(f.wildlife, d) ||
    f.staff.some((a) => Math.abs(a.z - z) < 1.7 && insideTruck(d, a.x, a.y, 0.42))
  )) {
    contact.u = contact.v = 0
    contact.helicopter = contact.terrain = false
    return false
  }
  // Sample the full swept width at intervals smaller than the contact
  // margin. Even a thin fence crossing the bed must stop a reverse.
  for (let i = -3; i <= 3; i++)
    for (let j = -1; j <= 1; j++) {
      const x = 0.62 * i,
        y = 0.63 * j
      const h = z + slope * x + grade * y
      const blocker = vehicleBlocker(f, d.x + x * d.c - y * d.s, d.y + x * d.s + y * d.c, h, bank)
      if (blocker) {
        contact.u = x
        contact.v = y
        contact.z = h
        contact.helicopter = blocker === 'helicopter'
        contact.terrain = blocker === 'terrain'
        return false
      }
    }
  d.z = z + 0.025
  d.slope = slope
  d.grade = grade
  d.axleWarp = warp
  d.bank = bank
  d.depth = depth
  return true
}

// Older saves could leave a bumper in a wall after a parked-car impact.
// Never tow a legal truck just because someone is now walking beside it.
export function recoverPickup(f: Flight) {
  const d = f.truck, p = f.pilot
  if (wheelsDown({ ...d }, null)) return
  const fits = (t: Truck) => wheelsDown(t, f) && !t.depth &&
    !(p.mode === 'walking' && Math.abs(p.z - t.z) < 1.7 && insideTruck(t, p.x, p.y, .42)) &&
    !f.parking.cars.some(car => overlap(t, car)) && !f.traffic.some(car => overlap(t, car))
  // Keep the original heading. Require enough room to pull forward or
  // reverse, so the nearest vacant spot isn't another tight pocket.
  for (let i = 1; i <= 32; i++) {
    for (let k = 0; k < 16; k++) {
      // Try square to the road and walls before the diagonals.
      const angle = (k % 4) * Math.PI / 2 + Math.floor(k / 4) * Math.PI / 8
      const x = d.x + i * .25 * Math.cos(angle), y = d.y + i * .25 * Math.sin(angle)
      const t = { ...d, x, y, z: streetGround(x, y) }
      if (!fits(t) || ![-1, 1].some(dir => fits({ ...t, x: x + dir * t.c, y: y + dir * t.s }))) continue
      Object.assign(d, t, { speed: 0, spin: 0, slide: 0, steer: 0, curvature: 0, power: 0, bog: null })
      if (p.mode === 'driving') Object.assign(p, { x, y, z: d.z, yaw: Math.atan2(d.s, d.c) })
      return
    }
  }
}

// Sweep the combined forward, sideways and turning motion to first contact.
function moveBody(f: Flight, before: Truck, dt: number) {
  const d = f.truck
  if (d.x === before.x && d.y === before.y && d.turn === before.turn) return
  const hit: Contact = { u: 0, v: 0, z: 0 }
  if (wheelsDown(d, f, hit)) return

  // Shorten this step to first contact, including the wheel odometers.
  const end = { ...d }
  const place = (amount: number) => {
    for (const key of ['x', 'y', 'turn', 'distance', 'frontLeft', 'frontRight'] as const)
      d[key] = before[key] + (end[key] - before[key]) * amount
    const theta = d.turn - before.turn,
      c = Math.cos(theta),
      s = Math.sin(theta)
    d.c = before.c * c - before.s * s
    d.s = before.s * c + before.c * s
  }
  let lo = 0,
    hi = 1
  if (Math.abs(d.speed) + Math.abs(d.slide) > 0.35)
    for (let i = 0; i < 6; i++) {
      const t = (lo + hi) * 0.5
      place(t)
      if (wheelsDown(d, f, hit)) lo = t
      else hi = t
    }
  place(lo)

  // At parking speed a tyre pressed against a solid object settles
  // without creeping or repeatedly exciting the suspension.
  if (Math.hypot(d.speed, d.slide, d.spin * 1.4) < 0.6) {
    d.speed = d.slide = d.spin = 0
    d.pitchRate = before.pitchRate + (-before.pitch * 172 - before.pitchRate * 17) * dt
    d.pitch = before.pitch + d.pitchRate * dt
    d.braking = true
    return hit.terrain
  }

  // Probe only the struck point, using the same shapes as the sweep.
  // Axis-aligned rails give a straight normal, curved trunks a radial one.
  const x = d.x + hit.u * d.c - hit.v * d.s,
    y = d.y + hit.u * d.s + hit.v * d.c
  let nx = 0,
    ny = 0
  if (hit.u || hit.v)
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        c = Math.cos(a),
        s = Math.sin(a)
      if (free(f, x + c * 0.09, y + s * 0.09, hit.z)) {
        nx += c
        ny += s
      }
    }
  const length = Math.hypot(nx, ny)
  let forward = -Math.sign(d.speed),
    side = 0
  if (length > 1) {
    forward = (nx * d.c + ny * d.s) / length
    side = (ny * d.c - nx * d.s) / length
  }
  // A flat impact loads both front corners equally. Otherwise the
  // offset impulse rotates the nose away and preserves tangential speed.
  const opposite = !free(
    f,
    x + 2 * hit.v * d.s - forward * d.c * 0.04,
    y - 2 * hit.v * d.c - forward * d.s * 0.04,
    hit.z,
  )
  const arm = Math.abs(side) < 0.14 && opposite ? 0 : hit.u * side - hit.v * forward
  const closing = -(forward * d.speed + side * d.slide + arm * d.spin)
  // Only the actual sweep can damage a parked helicopter. Clearance
  // probes and gentle parking nudges never incur a repair.
  if (hit.helicopter && f.day && !f.crash && f.grounded && closing > 1.3 && Math.abs(f.z - hit.z) < 1.85)
    recordDamage(f.day, f.time, 'Vehicle strike')
  // A corner can still graze a rail as the nose turns clear. Carry
  // the unused part of this step along its tangent instead of pinning
  // the truck to the last good position and wiping its rotation.
  if (length > 1 && Math.abs(side) > 0.14) {
    const x = d.x,
      y = d.y
    const along = ((end.y - y) * nx - (end.x - x) * ny) / length
    d.x -= (ny * along - nx * 0.003) / length
    d.y += (nx * along + ny * 0.003) / length
    if (!wheelsDown(d, f, hit)) {
      d.x = x
      d.y = y
    } else {
      const travel = -along * side
      d.distance += travel
      d.frontLeft += travel
      d.frontRight += travel
    }
  }
  if (closing <= 0) return
  const rebound = Math.min(0.19, 2.6 / closing, Math.max(0, (closing - 1.8) * 0.034))
  const inertia = 2.1 // yaw inertia per unit mass, m²
  const impulse = (closing * (1 + rebound)) / (1 + (arm * arm) / inertia)
  d.speed += forward * impulse
  d.slide += side * impulse
  d.spin = Math.max(-1.8, Math.min(1.8, d.spin + (arm * impulse) / inertia))
  d.pitchRate += Math.max(-1.6, Math.min(1.6, forward * impulse * 0.16))
  d.rollRate += Math.max(-1.5, Math.min(1.5, side * impulse * 0.18))
  impact(f, closing, false)
}

// Only tyre travel is lost to wheelspin. Never feed that distance into
// the speedometer, camera, collision sweep, jobs or the driven route.
function loseTraction(d: Truck, effort: number, dt: number) {
  if (!effort && !d.wheelSlip) return
  const target = effort * (effort < 0 ? 5.3 : 7.4)
  const tau = !target || d.wheelSlip * target < 0 ? .082 : .24
  d.wheelSlip += (target - d.wheelSlip) * (1 - Math.exp(-dt / tau))
  if (Math.abs(d.wheelSlip) < .015) d.wheelSlip = 0
  d.slipTravel += d.wheelSlip * dt
  if (!effort) return
  d.braking = false
  // A tyre bites, winds up the springs, then slips free. Feed unequal
  // loads into the sprung body without ever shaking the wheel contacts.
  const wind = Math.min(1, Math.abs(d.wheelSlip) / 5.2) * effort
  const phase = d.slipTravel
  const bite = .5 + .32 * Math.sin(1.69 * phase) + .18 * Math.sin(3.87 * phase)
  const rock = .78 * Math.sin(1.32 * phase) + .37 * Math.sin(2.24 * phase + 1.1)
  d.pitchRate += 172 * wind * (.011 + .06 * bite) * dt
  d.rollRate += 118 * wind * (.044 * rock + .027 * d.steer) * dt
}

function impact(f: Flight, closing: number, metal: boolean) {
  const d = f.truck
  const strength = Math.min(1, closing / 13)
  if (closing > 1.3 && (f.time - d.bumpTime > 0.22 || strength > d.bump + 0.23)) {
    d.bumpTime = f.time
    d.bump = strength
    d.metal = metal
    d.scrape = Math.min(1, Math.abs(d.slide) * 0.3 + Math.abs(d.spin) * 0.37)
  }
}

// A collision can leave less room behind the pickup than the separation
// impulse requests. Test the full hull just as we do under power.
function shiftTruck(f: Flight, dx: number, dy: number) {
  const d = f.truck
  const { x, y } = d
  d.x += dx
  d.y += dy
  if (wheelsDown(d, f)) return true
  d.x = x
  d.y = y
  return false
}

// Traffic advances before the pickup. Resolve both new positions, even
// when the player is holding the brake and the other driver hits them.
function trafficContact(f: Flight) {
  const d = f.truck
  for (const car of f.traffic) {
    const hit = contact(d, car)
    if (!hit) continue
    const { nx, ny, gap, split, closing } = hit
    let travel = (gap + 0.002) * split
    if (!shiftTruck(f, -nx * travel, -ny * travel)) travel = 0
    car.x += nx * (gap + 0.002 - travel)
    car.y += ny * (gap + 0.002 - travel)
    impact(f, closing, true)
  }
}

// Average all four tyres so putting two wheels over the shoulder does
// not switch grip across the entire truck in a single tick.
function roadContact(d: Truck) {
  d.deck = onDeck(d.x, d.y)
  d.paved = onStreet(d.x, d.y)
  d.grass = 0
  if (d.deck || d.paved) return
  const { front, rear, halfTrack } = chassis.pickup
  for (const x of [front, -rear])
    for (const y of [-halfTrack, halfTrack])
      d.grass += 0.25 * verge(d.x + x * d.c - y * d.s, d.y + x * d.s + y * d.c)
}

export function canExit(f: Flight, side: number, ignore?: Flight['staff'][number], rear = false) {
  const d = f.truck,
    foot = rear ? rearFoot : truckFoot,
    step = truckStep(d, side, rear)
  // Measure each foothold against the road plane under that part of
  // the truck. On a bank the uphill edge can be a step above the cab.
  const floor = (x: number, y: number) => d.z + x * d.slope + side * y * d.grade
  const z = footing(f, step.x, step.y, floor(foot.along, foot.across), ignore)
  if (z === undefined || z < 0) return false
  // Leave enough room for the door to swing, as well as both boots.
  for (const x of rear ? [-1.24, -.86, -.42] : [-0.25, 0.37, 0.8])
    for (const y of [1.4, 1.94]) {
      const u = d.x + x * d.c - side * y * d.s,
        v = d.y + x * d.s + side * y * d.c
      if (footing(f, u, v, floor(x, y), ignore) === undefined) return false
    }
  return true
}

// When catching a slower vehicle, take up the brakes over the actual
// closing distance. Releasing the throttle early still lets the truck
// coast. Turning out of the lane immediately releases the brake.
function followingLimit(f: Pick<Flight, 'traffic' | 'truck' | 'staff'>) {
  const d = f.truck
  let limit = Infinity
  const toCrossing = (zebra.x - d.x) * d.c
  if (
    Math.abs(d.c) > 0.91 &&
    Math.abs(d.y - zebra.y) < 4.4 &&
    toCrossing > 0 &&
    toCrossing < 110 &&
    f.staff.some(usingZebra)
  ) {
    // A moving person can take several seconds to cross both lanes.
    // Brake towards the paint once, then hold until the far kerb.
    const room = toCrossing - zebra.halfWidth - 2.16 - 1.1
    // Approach a steady 3 m/s² deceleration as stopping margin runs out.
    const margin = Math.max(0, room - d.speed ** 2 / 6)
    limit = room < 0.12 ? -6 : -(d.speed ** 2) / (2 * room) + margin * 0.25
  }
  // At speed the wheels can point well inside the truck's actual arc.
  const curvature = d.curvature
  for (const car of f.traffic) {
    if (Math.abs(car.z - d.z) > 1.65) continue
    const x = car.x - d.x,
      y = car.y - d.y
    const along = x * d.c + y * d.s
    if (along <= 0 || along > 38) continue
    const across = y * d.c - x * d.s
    const heading = d.c * car.c + d.s * car.s
    if (heading < 0.76) continue
    const closing = d.speed - car.speed * heading

    // Estimate the line to the other vehicle's rear bumper. Ignore a
    // car in the adjacent lane, even when meeting on a tight bridge.
    const rear = along - car.length * 0.5 * heading
    const offset = across - car.length * 0.5 * (car.s * d.c - car.c * d.s)
    const miss = Math.abs(offset - 0.5 * curvature * rear * rear)
    if (miss > 1.86) continue
    const space = rear - 2.16 - 2.05
    const leaderSpeed = car.speed * heading
    const room = space - leaderSpeed * 0.65
    // Match speed and space together. With a steady throttle the two
    // terms settle to zero without alternating drive and brake ticks.
    const target = Math.min(
      room * 0.77 - 1.66 * closing,
      (Math.sqrt(leaderSpeed ** 2 + 8 * Math.max(0, space)) - d.speed) * 1.16,
    )
    const overlap = ease((1.86 - miss) / 0.54)
    limit = Math.min(limit, 4.8 + (target - 4.8) * overlap)
  }
  return limit
}

// With a wall or a ditch against the driver's door, the only way back to
// the wheel is in through the passenger side and across the bench.
export const slidesAcross = (f: Flight, side: number) => side > 0 && !canExit(f, -1)

export function updateTruck(
  f: Flight,
  input: Controls,
  dt: number,
  approach: (f: Flight, target: ReturnType<typeof truckStep>, dt: number) => boolean,
) {
  const d = f.truck,
    p = f.pilot
  if (f.region) return false
  // Keep the sightline through the foreground clear until the last
  // boot is on the ground and the walking visibility pass takes over.
  const inCab = p.mode === 'mounting' || p.mode === 'dismounting' || p.mode === 'driving'
  d.cabCover = inCab ? Math.min(1, d.cabCover + dt / 0.29) : Math.max(0, d.cabCover - dt / 0.4)
  const door = input.vehicle || input.interact
  if (door && p.mode === 'walking') {
    const side = nearTruck(f)
    if (!side) return false
    if (f.riders.some(r => !r.truck)) {
      p.feedback = 'See the helicopter passenger off first'
      p.messageUntil = f.time + 1.5
      return true
    }
    if (side > 0 && rightDoorsBusy(f)) {
      p.feedback = 'Use the driver’s door'
      p.messageUntil = f.time + 1.5
      return true
    }
    const blocked = !canExit(f, side)
    if (blocked || passingTraffic(f, side)) {
      const across = blocked && side < 0 && !rightDoorsBusy(f) && canExit(f, 1)
      p.feedback = blocked ? 'Door blocked' + (across ? ' · Try the passenger side' : '') : 'Wait for traffic'
      p.messageUntil = f.time + 1.25
      return true
    }
    d.side = side
    // Settle which seat it leads to now, so Pepper can take the other one.
    d.shotgun = side > 0 && !slidesAcross(f, side)
    d.clock = 0
    p.mode = 'toTruck'
    p.feedback = ''
  }
  if (p.mode === 'toTruck') {
    d.clock += dt
    if (input.walk?.drop || d.clock > 2.5) {
      p.mode = 'walking'
      d.shotgun = false
    } else if (approach(f, truckStep(d, d.side), dt)) {
      d.stance = capturePose(outdoorPose(p), 0.24)
      p.mode = 'mounting'
      d.clock = 0
    }
    return true
  }
  if (p.mode === 'mounting' || p.mode === 'dismounting') {
    const out = p.mode === 'dismounting'
    if (out) {
      loseTraction(d, 0, dt)
      d.bend *= Math.exp(-dt * 6)
      d.pace *= Math.exp(-dt * 3.4)
      d.lead *= Math.exp(-dt * 3.4)
      d.queue *= Math.exp(-dt * 3.4)
      drive(d, 'pickup', { steer: 0, throttle: 0, brake: 0 }, dt)
    }
    d.clock = out ? d.clock + dt : boardingClock(f, 'truck', d.clock + dt)
    const step = truckStep(d, d.side)
    const seated = out ? cross + 0.57 - d.clock : d.clock
    // Hold the wide side view through Pepper's leap. Then follow the
    // pilot up the step, reaching the windscreen as the door latches.
    d.blend = d.shotgun ? ease((seated - 0.75) / 1.95) : ease((seated - 0.45) / 1.84)
    p.x = step.x + (d.x - step.x) * d.blend
    p.y = step.y + (d.y - step.y) * d.blend
    p.z = streetGround(step.x, step.y, 0.42) * (1 - d.blend) + d.z * d.blend
    if (d.clock >= cross + 0.57) {
      d.ready = false
      if (!out) d.cargoOpen = false
      p.mode = out ? 'walking' : 'driving'
      p.yaw = out ? step.yaw + Math.PI : Math.atan2(d.s, d.c)
      d.stance = null
      d.reverseLook = d.lookRate = 0
      if (out) {
        d.shotgun = false
        d.driverLook = 0
        stand(p, true)
      }
    }
    return true
  }
  if (p.mode !== 'driving') return false
  if (f.time >= p.messageUntil) p.feedback = ''
  // Let Pepper finish her hop before taking up drive or opening the door again.
  const boarding = boardingDog(f, 'truck')
  if (door) {
    if (boarding) p.feedback = 'Pepper’s getting in'
    else if (Math.hypot(d.speed, d.slide, d.spin) > 0.15) p.feedback = 'Stop to get out'
    else if (f.riders.some(r => r.truck && r.side < 0 && (r.mode === 'leaving' || r.getOut)))
      p.feedback = 'Wait for ' + roadGuest(f)!.person.profile.name.split(' ')[0] + ' to get out'
    else {
      let passing = false
      // Try the door beside the seat first, however the pilot got in.
      const near = d.shotgun ? 1 : -1
      for (const side of [near, -near]) {
        if ((side > 0 && rightDoorsBusy(f)) || !canExit(f, side)) continue
        if (passingTraffic(f, side)) {
          passing = true
          continue
        }
        d.side = side
        d.clock = 0
        d.speed = d.slide = d.spin = 0
        d.bog = null
        d.power = 0
        d.braking = false
        // Plant the feet at the door before blending the camera to them.
        // The pickup may have travelled far from the last walking step.
        const at = truckStep(d, side)
        p.travel = traversal()
        const walker = { ...p, ...footwork(), ...at, yaw: at.yaw + Math.PI, z: streetGround(at.x, at.y, 0.42) }
        stand(walker, true)
        d.stance = capturePose(outdoorPose(walker), 0.24)
        // Decide who is due to leave after the pilot clears the front step.
        if (!d.shotgun && f.rider?.truck && !roadGuest(f)) d.unload = true
        p.mode = 'dismounting'
        p.feedback = ''
        return true
      }
      p.feedback = passing ? 'Wait for traffic' : 'Both doors blocked'
    }
    p.messageUntil = f.time + 1.2
  }
  const w = input.walk
  const steer = w?.across ?? 0,
    throttle = w?.throttle ?? w?.climb ?? 0
  if (d.shotgun) {
    // Wait a beat after the latch clicks. Trying the pedals earns the
    // same expectant look across the bench, but never engages drive.
    d.clock += dt
    const seated = d.clock - (cross + 0.57)
    const waiting = seated > 0.36 && (seated < 1.9 || Math.abs(throttle) > 0.1)
    d.driverLook = Math.max(0, Math.min(1, d.driverLook + dt * (waiting ? 2.1 : -1.7)))
    return true
  }
  // Anyone already on the pedals can pull straight out.
  d.ready = true
  const guest = roadGuest(f)
  if (guest && d.ready && throttle) {
    p.feedback = 'Wait for ' + guest.person.profile.name.split(' ')[0] +
      (guest.mode === 'coming' || guest.mode === 'boarding' ? ' to get in' : ' to get out')
    p.messageUntil = f.time + 0.4
  }
  const held = boarding || !!guest
  const brake = held || !d.ready || w?.jump || w?.drop
  // Look over the shoulder on selecting reverse. Let the gaze settle
  // after braking or a bump instead of snapping it to the speedometer.
  const backing = (d.speed < -0.08 && (!d.bog || d.bog.direction < 0) && d.wheelSlip <= 0) || (d.speed < 0.12 && throttle < -0.08 && !brake)
  d.lookRate += ((backing ? 2.46 : -2.02) - d.lookRate) * (1 - Math.exp(-dt / 0.064))
  d.reverseLook = Math.max(0, Math.min(1, d.reverseLook + d.lookRate * dt))
  // Give someone already crossing the right of way, including in
  // reverse. Leave the other direction free to back out.
  const direction = d.bog?.direction ?? Math.sign(d.speed || throttle)
  const yielding =
    direction &&
    f.staff.some((a) => {
      const x = a.x - d.x,
        y = a.y - d.y
      const ahead = (x * d.c + y * d.s) * direction
      return (
        ahead > 0 &&
        ahead < 2.88 + (d.speed * d.speed) / 16 &&
        Math.abs(y * d.c - x * d.s) < 1.5 &&
        Math.abs(a.z - d.z) < 1.7
      )
    })
  roadContact(d)
  const before = { ...d }
  const limit = d.speed >= 0 && throttle >= 0 ? followingLimit(f) : Infinity
  // Allow the suspension to return before the transmission takes up
  // drive again. A held trigger should not cancel the rebound.
  const coast = d.bump > 0.29 && f.time - d.bumpTime < 0.26 * d.bump
  const request = brake || yielding || coast ? 0 : throttle
  const terrain = traction(d, request, dt)
  const applied = drive(
    d,
    'pickup',
    {
      steer: d.ready ? steer : 0,
      throttle: d.ready && !coast && !held ? throttle : 0,
      brake: brake || yielding ? 1 : 0,
      accelerationLimit: limit,
      traction: terrain,
    },
    dt,
    d,
  )
  const bogged = moveBody(f, before, dt)
  const slip = bogged ? 1 : terrain?.slip ?? 0
  loseTraction(d, Math.sign(request) * applied * slip, dt)
  trafficContact(f)
  impact(f, parkedContact(f, (dx, dy) => {
    if (shiftTruck(f, dx, dy)) return
    // Wedged between a parked car and a wall. Undo the step into the
    // car, including the turn, but keep the hit's change in momentum.
    for (const key of ['x', 'y', 'z', 'c', 's', 'turn', 'distance', 'frontLeft', 'frontRight',
      'slope', 'grade', 'axleWarp', 'depth'] as const) d[key] = before[key]
    d.bank = before.bank
  }), true)
  const angularSpeed = dt > 0 ? (d.turn - before.turn) / dt : 0
  d.bend += (Math.max(-0.174, Math.min(0.174, angularSpeed * 0.215)) - d.bend) * (1 - Math.exp(-dt * 5))
  d.power = d.braking || !d.ready ? 0 : applied
  // Hold the lower gear after a corner instead of hunting at the change point.
  if ((d.speed < -0.05 || d.wheelSlip < -.05) && throttle < 0) d.gear = -1
  else if (d.speed < 5.5) d.gear = 1
  else if (d.speed > 14.5) d.gear = 3
  else if ((d.gear === 1 && d.speed > 7.5) || (d.gear === 3 && d.speed < 11.5)) d.gear = 2
  trackTyres(d, f.time, angularSpeed)
  d.pace += (Math.hypot(d.speed, d.slide) - d.pace) * (1 - Math.exp(-dt * 2.55))
  // Hold the view down the lane while queuing so the crossing stays
  // visible beyond a tall vehicle, even when both come to a stop.
  d.queue += ((Number.isFinite(limit) ? 1 : 0) - d.queue) * (1 - Math.exp(-dt * 1.85))
  d.lead += ((d.speed < 0 ? d.speed : Math.max(d.speed, 8 * d.queue)) - d.lead) * (1 - Math.exp(-dt * 2.55))
  p.x = d.x
  p.y = d.y
  p.z = d.z
  p.yaw = Math.atan2(d.s, d.c)
  return true
}
