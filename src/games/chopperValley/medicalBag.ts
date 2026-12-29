import type { Flight, Point } from './flight.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { BoardingPose } from './crew.ts'
import { roadFrame } from './roadFrame.ts'
import { hydroLocker, suv } from './motorPool.ts'
import { handleGrip, hingeGrip, slideOffset, slideTravel } from './doors.ts'
import { panels } from './forms.ts'
import { ease } from './gait.ts'
import { pilotPose } from './footwork.ts'
import { hydroTruck, relayLift, relayLoad } from './hydroRelay.ts'
import { liftedAt, pickDuration, stowedAt, bagAction, sliderOpen, cargoOpening, tailgate, throughDoor, transferDuration, parcels, type Parcel } from './supplies.ts'

function cargoGrip(f: Flight, open: number, hand: number): Point {
  const p = f.pilot, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const [across, back] = hand > 0
    ? hingeGrip(suv.tailHinge, 2.148, suv.tailHandle, 2.2, open)
    : hingeGrip(-suv.tailHinge, 2.148, -.297, 2.18, -open)
  const [x, y, z] = roadFrame(f.truck).place([-back, across, hand > 0 ? .748 : 1.029])
  return [(x - p.x) * c + (y - p.y) * s, (y - p.y) * c - (x - p.x) * s, z - p.z]
}

// The hatch handle runs across the SUV, a quarter turn from a side door.
function latchGrip(f: Flight, open: number, amount: number) {
  const angle = Math.atan2(f.truck.s, f.truck.c) + Math.PI / 2
  return handleGrip(1, f.pilot.yaw - angle, open, amount)
}

// The right glove works the latch under the spare. The other catches
// the free edge of the small door as the two leaves swing apart.
export function tendCargoPose(f: Flight, pose: BoardingPose) {
  const t = f.truck.cargoHandle?.time
  if (f.homecoming !== undefined && f.homecoming > 1.74) {
    const look = ease((f.homecoming - 1.74) / .58)
    pose.look = (pose.look ?? 0) - .76 * look
    pose.duck += .2 * look
  }
  if (!t) return
  const weight = ease(t / .224) * ease((.96 - t) / .232)
  const open = cargoOpening(f)
  // The spare describes a wide arc. Lead with the left shoulder, sit
  // back on the heels as it passes and let the heavy door finish the turn.
  const clear = ease(open / .68)
  pose.duck += (.83 - .653 * clear) * weight
  pose.hipX = (.143 - .237 * clear) * weight
  pose.hips = (pose.gait?.height ?? .97) - (.181 - .096 * clear) * weight
  pose.shift = -.048 * weight
  pose.look = -.39 * weight
  pose.twist = (.076 - .391 * clear) * weight
  pose.elbowDown = .78
  const latch = weight * (1 - ease((open - .72) / .28))
  pose.gripWeight = side => side > 0 ? latch : weight
  pose.grip = side => side > 0 ? latchGrip(f, open, latch) : { axis: [0, 0, 1], amount: weight }
  pose.hand = side => cargoGrip(f, open, side)
}

// Two reinforced end grips, a rubber base and a white first-aid mark.
export function bagModel(MeshType: new () => Mesh, freight?: Parcel) {
  const m = new MeshType()
  if (freight === 'filters') {
    // Kraft carton with a blue sleeve and end slots.
    m.box(-.164,-.244,0,.328,.488,.34,0xc99053)
    m.box(-.166,-.106,.002,.332,.212,.34,parcels.filters.color)
    m.box(-.113,-.071,.342,.226,.142,.004,0xfff1cc)
    for (const s of [-1,1]) m.box(-.076,s*.244-.004,.196,.152,.008,.04,0x694328)
    return m
  }
  if (freight === 'shears' || freight === 'bolts') {
    // Low enamel tool chest with a folded handle.
    panels(m, [[-.147,.147,.228,0,.016],[-.154,.154,.239,.176,.016],
      [-.154,.154,.239,.222,.016],[-.105,.105,.208,.27,.018]], [freight === 'bolts' ? 0x31766f : 0xb73220,0x343d40,parcels[freight].color])
    m.box(-.022,-.087,.27,.044,.174,.019,0x343d40)
    for (const s of [-1,1]) m.box(-.075,s*.24-.02,.17,.15,.04,.05,0xb8b6a2)
    return m
  }
  if (freight === 'relay') {
    m.box(-.17,-.244,.007,.34,.488,.225,0xf3aa20)
    m.box(-.174,-.248,.219,.348,.496,.021,0x404944)
    m.box(-.17,-.244,.24,.34,.488,.055,parcels.relay.color)
    for(const s of [-1,1]) m.box(-.081,s*.245-.017,.18,.162,.034,.042,0x263d46)
    m.box(-.07,-.122,.295,.14,.244,.003,0xfff0ca)
    return m
  }
  panels(
    m,
    [
      [-0.15, 0.15, 0.218, 0, 0.039],
      [-0.17, 0.17, 0.244, 0.046, 0.042],
      [-0.17, 0.17, 0.244, 0.226, 0.042],
      [-0.13, 0.13, 0.205, 0.292, 0.039],
    ],
    [0x384049, 0xd63426, 0xf1462e],
  )
  for (const s of [-1, 1]) {
    m.box(-0.083, 0.245 * s - 0.017, 0.18, 0.166, 0.034, 0.042, 0x263d46)
    // The straps sit 4 mm proud of the fabric on both sides.
    m.box(-0.174, s * 0.151 - 0.016, 0.042, 0.348, 0.032, 0.182, 0xffbc44)
  }
  m.box(-0.097, -0.031, 0.292, 0.194, 0.062, 0.004, 0xfff6df)
  m.box(-0.031, -0.097, 0.292, 0.062, 0.194, 0.004, 0xfff6df)
  return m
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const gripWidth = 0.3
const gripHeight = 0.218
const wristLift = 0.17

// Once the case is level, support it with the elbows down, just outside
// the handles. Let the hips keep their stride underneath the steadier load.
function supportCase(pose: BoardingPose, weight: number) {
  pose.levelGrip = weight
  const { action, gait } = pose
  if (!action || !gait || !weight) return
  action.swing *= 1 - 0.55 * weight
  action.bank *= 1 - 0.6 * weight
  action.lean -= (0.04 + 0.1 * gait.run + 0.3 * action.lean) * weight
  pose.twist = (pose.twist ?? 0) - 0.25 * gait.lead * weight
  pose.roll = (pose.roll ?? 0) + (0.5 * action.hipRoll + 0.4 * gait.shift) * weight
}

type Transfer = NonNullable<Flight['kit']['transfer']>
// The centre passage between the front seats stays clear of all six
// boots on the rear bench, even with the wide relay case aboard.
const cabinX = .035
// The case is wider than the gap between the bench and the door post.
// It comes in high over the bench, a little forward of the pilot.
const doorwayX = -.7

const onWayIn = (t: Transfer) => t.action === 'load' || t.action === 'pack' || t.action === 'pick'
const motionTime = (t: Transfer) => (onWayIn(t) ? t.time : transferDuration(t) - t.time)

// Keep the kit with the pilot in the visibility pass while it can be
// picked up or is in motion. A stowed bag belongs inside its vehicle.
export function handlingBag(f: Flight) {
  const { place, transfer } = f.kit
  if (!transfer) return place === 'hands' || (place === 'ground' && bagAction(f) === 'pick')
  return (!throughDoor(transfer) && !tailgate(transfer)) || motionTime(transfer) < stowedAt
}

type Placement = { x: number; y: number; z: number; yaw: number }

// The stow and retrieve motions share the same clock, running in
// opposite directions. Keep both end grips available through the lift.
function stow(
  f: Flight,
  pose: BoardingPose | undefined,
  t: Transfer,
  time: number,
  heldZ: number,
  target: Placement,
) {
  const p = f.pilot,
    gate = tailgate(t),
    side = t.side
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const r = (a: number, b: number) => ease((time - a) / (b - a))
  // Tuck the kit under one arm until the other hand has cleared the opening.
  const tuck = r(0, 0.285) * (1 - r(0.488, 0.758))
  const lift = r(0.436, 0.733)
  const travel = gate ? r(0.674, stowedAt) : r(0.47, 0.85)
  // Carry the case past the edge of the rear bench, set it down, then
  // push it with the near hand between the front seats. It never meets
  // the door post or the seat back.
  const forward = gate ? 0 : r(0.8, stowedAt)
  const reach = r(gate ? 0.718 : 0.46, gate ? 1.036 : 0.87) * (1 - r(1.078, gate ? 1.433 : 1.46))
  const down = gate ? r(0.967, 1.087) : r(0.87, 0.98)
  const near = gate ? 0.298 : 0.36
  const advance = mix(0.405, near, tuck) - (gate ? 0.116 : 0) * lift * (1 - r(0.69, 0.911))
  const across = -(gate ? 0.075 : 0.082) * side * tuck
  const nose = (doorwayX - cabinX) * (1 - forward)
  const sill = gate ? target : { x: target.x + nose * Math.cos(f.yaw), y: target.y + nose * Math.sin(f.yaw) }
  const x = mix(p.x + c * advance - s * across, sill.x, travel)
  const y = mix(p.y + s * advance + c * across, sill.y, travel)
  const z = mix(
    mix(heldZ - (gate ? 0.166 : 0.046) * tuck, target.z + (gate ? 0.129 : 0.199), lift),
    target.z,
    down,
  )
  const result = { x, y, z, yaw: p.yaw }
  if (!pose) return result
  // Reach for the outer latch on the way in. When the kit is down,
  // the other hand can draw the slider back by its leading edge.
  const release = r(0, 0.154)
  const first = release * (1 - r(gate ? 0.446 : 0.263, gate ? 0.621 : 0.492))
  supportCase(pose, 1 - release)
  const latchAt = 1.367
  const last = r(1.146, latchAt) * (1 - r(gate ? 1.71 : 1.529, gate ? 1.86 : 1.839))
  const brace = first + last
  const low = Math.max(0, p.z - (gate ? f.truck.z - 2.114 * f.truck.slope : f.z)) * first
  const puller = gate || time < 0.93 ? side : -side
  const withdraw = r(stowedAt, gate ? 1.384 : 1.478)
  const grip = 1 - r(gate ? 1.32 : 1.477, gate ? 1.584 : 1.823)
  const latch = gate ? cargoOpening(f) : sliderOpen(f.kit)
  pose.duck += low * 0.42 + brace * (gate ? 0.278 : 0.245) + reach * (gate ? 0.883 : 1.85)
  pose.hipX =
    0.267 * low +
    brace * (gate ? 0.06 : 0.041) +
    reach * (gate ? 0.187 : 0.62) -
    tuck * (gate ? 0.152 : 0.119) -
    (gate ? 0.087 : 0) * lift * (1 - r(0.68, 0.899))
  pose.elbowDown = 0.485 * (1 - r(0.39, 0.639)) + 0.463 * last
  pose.elbowDown += (gate ? -0.94 : 1.132) * r(0.501, 0.936) * (1 - r(1.146, 1.478))
  pose.look = (pose.look ?? 0) - 0.114 * brace
  pose.glance = (pose.glance ?? 0) + puller * brace * 0.292
  const free = gate ? 0 : r(0.88, 0.98)
  const boot = pose.foot!
  if (gate) {
    pose.hips = (pose.gait?.height ?? 0.97) + 0.067 * reach - 0.34 * low
    pose.foot = (d) => {
      const sole = boot(d)
      return { ...sole, pitch: sole.pitch - 0.464 * reach }
    }
  } else {
    // The second boot follows once the first lands. Both soles stay
    // on the step while reaching between the rear seats.
    const step = r(0.163, 0.529) * (1 - r(1.481, 1.842))
    const trailing = r(0.537, 0.919) * (1 - r(1.087, 1.471))
    pose.hips =
      (pose.gait?.height ?? 0.971) -
      0.294 * low +
      (0.44 + f.z - p.z) * trailing -
      0.082 * Math.sin(Math.PI * step)
    pose.foot = (d) => {
      const a = boot(d)
      const plant = d !== side ? trailing : step
      return {
        x: mix(a.x, d === side ? 0.467 : 0.509, plant),
        y: mix(a.y, (d === side ? 0.08 : 0.116) * d, plant),
        clearance: mix(a.clearance, 0.462 + f.z - p.z, plant) + 0.267 * Math.sin(plant * Math.PI),
        pitch: mix(a.pitch, 0.018, plant),
        yaw: mix(Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw)), d * (d === side ? 0.76 : 0.452), plant),
        slope: (a.slope ?? 0) * (1 - plant),
        camber: (a.camber ?? 0) * (1 - plant),
      }
    }
    // Shift the hips into the push and lean over the planted glove.
    // Taking the whole reach as a twist folds that arm across the chest.
    const push = free * (1 - r(stowedAt, 1.4))
    pose.hipX += 0.12 * free * reach
    pose.twist = (pose.twist ?? 0) + 0.45 * side * push
    pose.kneeOut = 1.59 * step
    pose.shift = (pose.shift ?? pose.gait?.shift ?? 0) + side * (0.286 * trailing + .015 * free * (1 - r(stowedAt, 1.3)))
    pose.roll = (pose.roll ?? 0) - (0.147 + 0.066 * push) * side * trailing
  }
  pose.gripWeight = (d) =>
    d === puller && time > 1 ? 1 - r(gate ? 1.689 : 1.456, gate ? 1.86 : 1.813) : grip
  pose.grip = d => {
    // Release one end before reaching for the latch. The other hand
    // keeps its grip until the case is resting on the bed or floor.
    if (d === puller && brace > .5) {
      const amount = ease(2 * brace - 1)
      // The near hand opens the outside latch. The opposite hand
      // closes the slider from its leading edge, thumb the other way.
      return gate ? latchGrip(f, latch, amount) : handleGrip(side, p.yaw - f.yaw, 0, amount, d === side)
    }
    const amount = (1 - withdraw) * (d === side ? 1 - free : 1) * (d === puller ? 1 - ease(2 * brace) : 1)
    return { axis: [1, 0, 0], wristLift, amount }
  }
  // Points on the airframe: along the cabin, out from its centre, up.
  const onCraft = (u: number, v: number, h: number): Point => {
    const a = f.x + u * Math.cos(f.yaw) - v * Math.sin(f.yaw) - p.x
    const b = f.y + u * Math.sin(f.yaw) + v * Math.cos(f.yaw) - p.y
    return [a * c + b * s, b * c - a * s, h + f.z - p.z]
  }
  pose.hand = (d): Point => {
    const dx = x - p.x,
      dy = y - p.y
    // Match the height of the two end grips as the kit rolls onto a banked bed.
    const tilt = gate ? 0.245 * f.truck.grade * travel * d : 0
    const end: Point = [
      dx * c + dy * s - ((gate ? 0.052 : 0.081) + 0.028 * free) * reach,
      dy * c - dx * s + mix(gripWidth, gate ? 0.269 : 0.278, release) * d,
      z - p.z + mix(gripHeight, 0.2, release) + tilt,
    ]
    // Brace on the deck. Draw the hand back along it before clearing
    // the door post so the elbow has room to follow the shoulder.
    if (free && d === side) {
      const deck = onCraft(-0.3 - 0.48 * r(stowedAt, 1.29), side * 0.46, 1.0)
      for (let i = 0; i < 3; i++) end[i] = mix(end[i], deck[i], free)
    }
    if (d !== puller || (time < 1 && !brace))
      return [
        mix(end[0], 0.304, withdraw),
        mix(end[1], d * (gate ? 0.367 : 0.26), withdraw),
        mix(end[2], 1.215, withdraw) + (gate ? 0.228 : 0.17) * Math.sin(Math.PI * withdraw),
      ]
    let handle: Point
    if (gate) {
      handle = cargoGrip(f, latch, 1)
    } else {
      const back = slideTravel(latch)
      handle = onCraft(
        time < 1 ? -0.465 - back : Math.min(-0.72, -0.208 - back),
        side * (1.147 + slideOffset(latch, time < 1 ? 0.127 : 0.065) + 0.187 * r(1.412, 1.621)),
        1.212,
      )
    }
    // Sweep forward and out from the case. A straight return to the
    // latch takes the wrist under the shoulder and flips the elbow.
    const press = time < 1 ? first : r(stowedAt, latchAt)
    const arc = Math.sin(press * Math.PI)
    return [
      mix(end[0], handle[0], press) + (time > 1 ? 0.153 * arc : 0),
      mix(end[1], handle[1], press) + d * 0.153 * arc,
      mix(end[2], handle[2], press) + 0.057 * arc,
    ]
  }
  return result
}

// Evaluate the pick and the set-down on the same path in reverse. The
// bag stays put until the gloves have closed around the handles.
export function bagPose(f: Flight, pose?: BoardingPose) {
  const p = f.pilot,
    bag = f.kit,
    t = bag.transfer
  const floor = { x: bag.x, y: bag.y, z: bag.z + (bag.shelf || 0), yaw: bag.yaw }
  const aboard = {
    x: f.x + cabinX * Math.cos(f.yaw),
    y: f.y + cabinX * Math.sin(f.yaw),
    z: f.z + 0.888,
    yaw: f.yaw - Math.PI / 2,
  }
  const d = f.truck
  const bed = () => {
    const [x, y, z] = roadFrame(d).place([-1.72, 0, suv.loadHeight])
    return { x, y, z, yaw: Math.atan2(d.s, d.c) }
  }
  if (bag.place === 'truck' && !t?.time) return bed()
  if (bag.place === 'hydro') return onLocker(f)
  if (bag.place === 'ken' || (bag.delivered && typeof f.day?.hydroDeparture === 'number')) {
    const ken = f.staff.find(a => a.profile.id === 'ken')
    const carried = ken && kenRelay(f, ken)
    if (carried) return carried.case
  }
  if (!t?.time && bag.place !== 'hands') return bag.place === 'ground' ? floor : aboard
  if (t?.time && (throughDoor(t) || tailgate(t)))
    return stow(f, pose, t, motionTime(t), heldHeight(p, pose), tailgate(t) ? bed() : aboard)
  return liftCase(p, pose, floor, bag.shelf, t?.time ? motionTime(t) : undefined)
}

function heldHeight(p: Placement, pose?: BoardingPose) {
  return p.z + .87 + (pose?.gait ? .52 * (pose.gait.height - .956) : 0)
}

// Both people use the same two grips and crouch, including an approach
// from the short end of a case left sideways on the veranda.
function liftCase(p: Placement, pose: BoardingPose | undefined, floor: Placement, shelf: number, time?: number) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  let x = p.x + 0.405 * c,
    y = p.y + 0.405 * s,
    z = heldHeight(p, pose),
    yaw = p.yaw
  let angleTurn = 0,
    aim = 0
  let grip = 1,
    bend = 0,
    sink = 0,
    support = 1
  if (time !== undefined) {
    const lift = ease((time - liftedAt) / (pickDuration - liftedAt))
    support = ease((lift - 0.38) / 0.62)
    const reach = ease(time / 0.48)
    // Bring the palms forward clear of the bent knees, then lower
    // them onto the ends. Turn only once both grips are loaded.
    aim = 1 - ease((time - 0.22) / 0.248)
    const sweep = shelf ? 0 : 0.084 * Math.sin(lift * Math.PI)
    x = mix(floor.x, x, lift) + c * sweep
    y = mix(floor.y, y, lift) + s * sweep
    z = shelf ? mix(floor.z,z,ease((lift-.33)/.67)) + .102*Math.sin(lift*Math.PI) : mix(floor.z, z, lift)
    // The two ends are interchangeable. Turn by at most a quarter turn.
    const angle = 2 * (floor.yaw - yaw)
    angleTurn = 0.5 * Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - ease((time - 0.497) / 0.331))
    yaw += angleTurn
    grip = ease(time / (0.336 + 0.069 * Math.abs(Math.sin(angleTurn))))
    bend = reach * (1 - lift) * Math.max(.105,1-(shelf || 0) / .98)
    sink = 0.421 * bend
  }
  if (pose) {
    const endOn = Math.sin(angleTurn),
      turn = Math.abs(endOn)
    pose.duck += bend * 1.831
    pose.hipX = (pose.hipX ?? 0) - (0.231 - 0.109 * turn) * bend
    pose.kneeOut = mix(pose.kneeOut ?? 0, 0.487, ease(bend / 0.68))
    pose.elbowDown = -1.215 * bend
    supportCase(pose, support)
    pose.twist = (pose.twist ?? 0) + 0.156 * endOn * bend
    if (pose.gait) pose.gait.height -= sink
    pose.gripWeight = () => grip
    pose.grip = () => ({ axis: [Math.cos(angleTurn), endOn, 0], wristLift: wristLift * support, amount: grip * (1 - aim) })
    pose.hand = (side): Point => {
      const hold = mix(0.278, gripWidth, support),
        u = 0.075 * side * endOn
      const dx = x - p.x - side * hold * Math.sin(yaw) + u * Math.cos(yaw),
        dy = y - p.y + side * hold * Math.cos(yaw) + u * Math.sin(yaw)
      const target: Point = [
        dx * c + dy * s + 0.12 * aim * (1 - Math.max(0, -side * endOn)),
        dy * c - dx * s - 0.07 * side * aim,
        z - p.z + gripHeight + (0.328 + 0.117 * turn) * aim + 0.043 * turn,
      ]
      return target
    }
  }
  return { x, y, z, yaw }
}

function onLocker(f: Flight) {
  const truck = hydroTruck(f)
  const [x, y, z] = roadFrame(truck).place([hydroLocker.x, .14, hydroLocker.top])
  return { x, y, z, yaw: Math.atan2(truck.s, truck.c) }
}

// The mesh and Ken's hands share a position through the whole transfer.
// Lift vertically above the tailgate before reaching over it. Relax the
// grip only once the bottom has landed on the locker.
export function kenRelay(f: Flight, ken: Flight['staff'][number]) {
  const j = ken.trip
  const action = j?.wait && j.path[j.next - 1].relay?.action
  if (!action && f.kit.place !== 'ken') return
  const pose: BoardingPose = pilotPose(ken)
  if (action === 'load') {
    const time = j!.elapsed - relayLoad.start
    const target = onLocker(f)
    const lift = ease(time / .59), reach = ease((time - .38) / .53)
    const down = ease((time - .84) / (relayLoad.contact - .84))
    const grip = 1 - ease((time - relayLoad.contact) / (relayLoad.duration - relayLoad.contact))
    const c = Math.cos(ken.yaw), s = Math.sin(ken.yaw)
    const x = mix(ken.x + .405 * c, target.x, reach)
    const y = mix(ken.y + .405 * s, target.y, reach)
    const z = mix(heldHeight(ken, pose), target.z + .116, lift) - .116 * down
    const lean = reach * grip
    pose.hipX = .15 * lean
    pose.duck = .36 * lean
    pose.elbowDown = .5 * grip
    supportCase(pose, grip)
    pose.gripWeight = () => grip
    pose.grip = () => ({ axis: [1, 0, 0], wristLift, amount: grip })
    pose.hand = side => [
      (x - ken.x) * c + (y - ken.y) * s,
      (y - ken.y) * c - (x - ken.x) * s + side * gripWidth,
      z - ken.z + gripHeight,
    ]
    return { pose, case: { x, y, z, yaw: ken.yaw } }
  }
  const time = action === 'lift' ? Math.max(0, j!.elapsed - relayLift.start) : undefined
  return { pose, case: liftCase(ken, pose, f.kit, 0, time) }
}

export function drawBag(m: LiveMesh, model: Mesh, f: Flight, pose?: BoardingPose) {
  if (f.day?.shift?.service?.stage === 'ready' && f.kit.delivered) return
  const start = m.length
  const place = m.transform
  const { x, y, z, yaw } = bagPose(f, pose)
  if (f.kit.place === 'ground' && !f.kit.transfer && m.pixelsPerMetre < 4) {
    const w = Math.max(0.21, 0.53 / m.pixelsPerMetre)
    m.transform = (p) => p
    const mat = m.material
    m.material = 0
    m.box(x - w, y - w, z, w * 2, w * 2, 0.29, f.kit.freight ? parcels[f.kit.freight].color : 0xe23421)
    m.material = mat
    m.transform = place
    m.markSubject(f.kit, start)
    return
  }
  const t = f.kit.transfer
  if (f.kit.place === 'hydro') {
    const frame = roadFrame(hydroTruck(f))
    m.transform = ([a, b, h]) => frame.place([hydroLocker.x + a, .14 + b, hydroLocker.top + h])
  } else if (f.kit.place === 'truck' || (t?.time && tailgate(t))) {
    // Roll onto the bed during the lift. The first resting frame is
    // identical to the last one in the pilot's hands.
    const weight = t?.time ? ease((motionTime(t) - 0.688) / (stowedAt - 0.688)) : 1
    const frame = roadFrame(f.truck, true, weight)
    const [a, b, h] = frame.place([0, 0, 0])
    m.transform = (point) => {
      const [u, v, w] = frame.place(point)
      return [x + u - a, y + v - b, z + w - h]
    }
  } else if (f.kit.place === 'aboard' && !f.kit.transfer?.time) {
    m.transform = ([a, b, h]) => place([cabinX + b, -a, h - 0.562])
  } else {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    m.transform = ([a, b, h]) => [x + c * a - s * b, y + s * a + c * b, z + h]
  }
  m.stamp(model)
  if (f.kit.freight === 'relay' && f.day?.shift?.ceremony && !f.kit.delivered) {
    // The note is under the loop of twine. The dandelion goes with Pepper.
    m.tube([-.1, -.144, .309], [.092, .105, .309], .009, 0x688040, 5)
    m.tube([-.17, 0, .306], [.17, 0, .306], .009, 0xae5e2a, 5)
    m.cone(.089, .112, .303, .043, .063, .042, 0xffec32, 8)
    m.cone(.089, .112, .343, .037, .029, .009, 0xf28b19, 7)
  }
  m.markSubject(f.kit, start)
  m.transform = place
}
