import { atStep, rearReach } from './boarding.ts'
import { roadFrame } from './roadFrame.ts'
import type { Flight } from './flight.ts'
import { ease } from './gait.ts'
import { footing } from './traversal.ts'
import { deliverySurface } from './consignments.ts'
import { order } from './jobs.ts'

type Action = 'pack' | 'take' | 'pick' | 'put' | 'load' | 'unload'
type Transfer = {
  action: Action
  x: number
  y: number
  yaw: number
  side: number
  elapsed: number
  time: number
}

// The grips sit at the same span on all parcels. Their shells
// change, but the pick, stow and set-down all use the same hand targets.
export const parcels = {
  relay: { name: 'yellow case', label: 'Case', color: 0xffc43a },
  filters: { name: 'filter carton', label: 'Filters', color: 0x4c9bb4 },
  bolts: { name: 'bolt kit', label: 'Bolts', color: 0x48a99e },
  shears: { name: 'toolbox', label: 'Tools', color: 0xdb5536 },
}
export type Parcel = keyof typeof parcels

export function medicalBag(start = { x: 0, y: 0, z: 0 }) {
  return {
    x: start.x + 5,
    y: start.y + 2.4,
    z: start.z,
    yaw: 0,
    freight: null as Parcel | null,
    shelf: 0,
    delivered: false,
    place: 'ground' as 'ground' | 'hands' | 'aboard' | 'truck' | 'ken' | 'hydro',
    transfer: null as Transfer | null,
  }
}

// The pilot can inspect the load space even on a day with no parcel.
// Keep this reach behind the bumper, clear of the side-door controls.
export function atCargoDoors(f: Flight) {
  const d = f.truck, p = f.pilot
  if (f.region || p.mode !== 'walking' || p.travel.mode !== 'ground' ||
      f.carry || p.ballast || f.kit.transfer || f.kit.place === 'hands' || f.kit.place === 'truck' ||
      f.hose.place !== 'pump' || f.hose.transfer || f.ball?.play || f.conversation) return false
  const x = p.x - d.x, y = p.y - d.y
  const along = x * d.c + y * d.s
  return along < -2 && Math.hypot(along + 2.9, y * d.c - x * d.s) < 1.34 &&
    Math.abs(p.z - d.z + 2.9 * d.slope) < .48
}

export function tendCargoDoors(
  f: Flight, dt: number, use: boolean, cancel: boolean,
  lineUp: (f: Flight, mark: { x: number; y: number; yaw: number }, dt: number) => boolean,
) {
  const d = f.truck
  if (!d.cargoHandle) {
    if (!use || !atCargoDoors(f)) return false
    const [x, y] = roadFrame(d).place([-3.084, -.225, .748])
    if (footing(f, x, y, f.pilot.z) === undefined) {
      f.pilot.feedback = 'Clear the space behind the SUV'
      f.pilot.messageUntil = f.time + 1.2
      return true
    }
    d.cargoHandle = { x, y, yaw: Math.atan2(d.s, d.c), elapsed: 0, time: 0 }
    f.pilot.feedback = ''
  }
  const t = d.cargoHandle
  if (!t.time && !lineUp(f, t, dt)) {
    if (cancel || (t.elapsed += dt) > 2.25) d.cargoHandle = null
    return true
  }
  t.time += dt
  if (t.time >= .96) {
    d.cargoOpen = !d.cargoOpen
    d.cargoHandle = null
  }
  return true
}

export function cargoOpening(f: Flight) {
  const d = f.truck
  if (d.cargoHandle) {
    const turn = ease((d.cargoHandle.time - .236) / .486)
    return d.cargoOpen ? 1 - turn : turn
  }
  if (d.cargoOpen) return f.pilot.mode === 'mounting' ? 1 - ease(d.clock / .64) : 1
  return tailgateOpen(f.kit)
}

// Share the exact target between the hint, the face button and the pilot.
export function bagAction(f: Flight): Action | undefined {
  const p = f.pilot,
    bag = f.kit
  if (f.carry || p.mode !== 'walking' || p.travel.mode !== 'ground' || bag.transfer || bag.delivered) return
  if (bag.place === 'ground') {
    if (bag.shelf && !f.rooms?.contains(bag.x,bag.y,bag.z)) return
    // A parcel offered by radio shares this slot with the spare medical
    // bag. Keep the slot free until the pilot accepts the delivery.
    if (f.day?.jobs.some(job => job.offer && order(job).kind === 'freight')) return
    if (Math.abs(p.z - bag.z) < 0.24 && Math.hypot(bag.x - p.x, bag.y - p.y) < 1.42) return 'pick'
    return
  }
  const d = f.truck
  if (
    !f.region &&
    bag.place !== 'aboard' &&
    Math.abs(p.z - d.z + 2.9 * d.slope) < 0.48 &&
    Math.hypot(p.x - d.x + 2.9 * d.c, p.y - d.y + 2.9 * d.s) < 1.72
  )
    return bag.place === 'truck' ? 'take' : 'pack'
  if (bag.place === 'truck') return
  // As with passengers, never lock the pilot into a door animation
  // during the brief window to regain control at flight RPM.
  if (bag.place === 'hands' && f.day?.shift?.service) return 'put'
  if (f.grounded && !f.bouncing && !f.unattended && rearReach(f, bag.place === 'aboard'))
    return bag.place === 'hands' ? 'load' : 'unload'
  if (bag.place === 'hands') return 'put'
}

export function startTransfer(f: Flight, action: Action, facing = f.pilot.yaw) {
  const p = f.pilot,
    bag = f.kit
  let { x, y } = p
  let yaw = facing
  let side = 1
  const bench=action==='put' && deliverySurface(f)
  if (action === 'pick') {
    yaw = bag.shelf ? bag.yaw : Math.atan2(bag.y - y, bag.x - x)
    // An end-on approach needs room between the leading boot and
    // the near handle as the pilot turns the bag across the body.
    const space = bag.shelf ? .651 : 0.48 + 0.076 * ease(Math.abs(Math.sin(yaw - bag.yaw)) / 0.5)
    x = bag.x - space * Math.cos(yaw)
    y = bag.y - space * Math.sin(yaw)
  } else if (bench) {
    const b = bench
    yaw = b.yaw
    x = b.x - .651 * Math.cos(yaw)
    y = b.y - .651 * Math.sin(yaw)
    if (footing(f,x,y,p.z) === undefined) return false
    Object.assign(bag,{x:b.x,y:b.y,z:b.z,shelf:b.shelf,yaw})
  } else if (action === 'put') {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const a = x + 0.48 * c,
      b = y + 0.48 * s
    const z = footing(f, a, b, p.z)
    if (z === undefined || z < 0 || Math.abs(z - p.z) > 0.14) return false
    for (const i of [-0.16, 0.16])
      for (const j of [-0.23, 0.23]) {
        const floor = footing(f, a + i * c - j * s, b + i * s + j * c, z)
        if (floor === undefined || Math.abs(floor - z) > 0.055) return false
      }
    Object.assign(bag, { x: a, y: b, z, yaw, shelf: 0 })
  } else if (action === 'pack' || action === 'take') {
    const d = f.truck
    yaw = Math.atan2(d.s, d.c)
    // Line up with the tilted tailgate at waist height.
    const mark = roadFrame(d).place([-2.9, 0, 1.069])
    x = mark[0]
    y = mark[1]
  } else {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw)
    side = (y - f.y) * c - (x - f.x) * s > 0 ? 1 : -1
    if (atStep(f, side) || f.riders.some(r => !r.truck && (r.slide || (r.side === side && r.mode !== 'riding')))) return false
    x = f.x + cargoMark * c - side * 1.72 * s
    y = f.y + cargoMark * s + side * 1.72 * c
    yaw = f.yaw - (side * Math.PI) / 2
  }
  if (footing(f, x, y, p.z) === undefined) return false
  bag.transfer = { action, x, y, yaw, side, elapsed: 0, time: 0 }
  return true
}

// Lean in through the middle of the open slider, a shoulder's width aft
// of the door post. The case goes in here, then forward along the deck.
export const cargoMark = -.76

export const stowedAt = 1.086
export const liftedAt = 0.5
export const throughDoor = (t: Transfer) => t.action === 'load' || t.action === 'unload'
export const tailgate = (t: Transfer) => t.action === 'take' || t.action === 'pack'
export const pickDuration = 1.14
export const transferDuration = (t: Transfer) => (throughDoor(t) || tailgate(t) ? 1.86 : pickDuration)
export function tailgateOpen(bag: Flight['kit']) {
  const t = bag.transfer
  return t && tailgate(t) ? ease((t.time - 0.15) / 0.38) * ease((1.71 - t.time) / 0.38) : 0
}
export function sliderOpen(bag: Flight['kit']) {
  const t = bag.transfer
  return t && throughDoor(t) ? 0.86 * ease((t.time - 0.15) / 0.38) * ease((1.71 - t.time) / 0.38) : 0
}

// The kit and Pepper each weigh a quarter of one passenger. The
// collective mark and actual lift use the same load, including a
// cockpit companion when a paying passenger occupies the back.
export const payload = (f: Flight, passengers: number) =>
  Math.max(passengers, f.riders.reduce((n, r) => n + Number(!r.truck && r.mode === 'riding'), 0)) +
  (f.kit.place === 'aboard' ? 0.25 : 0) +
  (f.pepper?.ride?.kind === 'aircraft' && f.pepper.ride.stage === 'riding' ? 0.25 : 0)
