import { passengerAction } from './passenger.ts'
import { available } from './conversation.ts'
import { nearbyPerson } from './staff.ts'
import { stepCargo, releaseTether } from './tether.ts'
import { dt, initialFlight, rotorRadius, step, type Controls, type Flight } from './flight.ts'
import { reserveLitres } from './engine.ts'
import { inReach } from './hose.ts'
import { insideTruck, recoverPickup } from './pickup.ts'
import { cottageRooms } from './lakeBuildings.ts'
import { stand } from './footwork.ts'
import { canPetPepper, pepper } from './pepper.ts'
import { tennisBall } from './ball.ts'
import { atRiverside, neighbours, riverside } from './district.ts'
import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { sill } from './errands.ts'
import { fuelBill, money, notify, openDay, takeHome, updateRadio, wakeTime, type Assignment, type Day, type Morning } from './daybook.ts'
import { checkFlying } from './flyingRules.ts'
import { checkRide } from './sentiment.ts'
import { overnight } from './story/runtime.ts'
import { offers, setUpJobs, checkJobs, routeWind } from './jobs.ts'

export type WorkingFlight = Flight & { day: Day }

const cabin = neighbours.pilot.lot
const dispatch = riverside.hangar.lot
function furniture(lot: typeof cabin, item: string) {
  const prop = walkAt(lot)(0).floor.props.find((p) => p.item === item)!
  return { ...worldPoint(lot, prop.x, prop.y), z: lot.z + sill, prop }
}
const bed = furniture(cabin, 'bed')
const charts = furniture(cabin, 'charts')
const board = furniture(dispatch, 'board')

export const atHome = (f: Flight) => f.rooms?.cut?.lot === cabin

const homePad = { x: 0, y: 0, z: 0, yaw: -Math.PI / 2 }
export const firstMorning = (): Morning => ({
  number: 1,
  balance: 42000,
  aircraft: { ...homePad, fuel: 180 },
})

export function startDay(
  morning = firstMorning(),
  dream = false,
  slate: Assignment[] = offers(morning.number),
): WorkingFlight {
  const day = openDay(morning, slate, dream)
  const f = Object.assign(initialFlight(undefined, 0, true), { day })
  f.memories = morning.memories
  const { fuel, ...position } = morning.aircraft
  Object.assign(f, position)
  f.engine.fuel = fuel
  if (morning.pickup) Object.assign(f.truck, morning.pickup)
  const p = f.pilot
  Object.assign(p, {
    mode: 'walking',
    x: bed.x - 1.12,
    y: bed.y,
    z: cabin.z + sill,
    yaw: Math.PI,
    focus: 1,
    parking: f.parking,
  })
  f.rooms = cottageRooms()
  f.pepper=pepper()
  f.ball=tennisBall()
  setUpJobs(f)
  if (morning.pickup) recoverPickup(f)
  f.rooms.resume?.(f, 0)
  stand(p)
  return f
}

export function atDesk(f: Flight, waking = false): 'board' | 'bed' | undefined {
  const p = f.pilot
  if (
    !f.day ||
    f.carry ||
    f.pepper?.pet ||
    f.time < wakeTime ||
    f.crash ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    f.kit.place === 'hands' ||
    f.kit.transfer ||
    f.hose.place === 'hands' ||
    f.hose.transfer
  )
    return
  const near = (point: { x: number; y: number }, distance: number) => Math.hypot(point.x - p.x, point.y - p.y) < distance
  const lot = f.rooms?.cut?.lot
  if (lot === cabin) {
    // The turn-in prompt is hidden when we first wake. Don't let a
    // hidden bed action steal the visible greeting beside the stove.
    if (near(bed, 1.83) && ((!waking && near(bed, 1.47)) || !canPetPepper(f))) return 'bed'
    if (near(charts, 1.95)) return 'board'
  }
  if (lot === dispatch && near(board, 2.66)) {
    // Kit works beside the board. Use the closer target, except that a
    // highlighted invitation always takes priority over either of them.
    if (passengerAction(f)?.booking) return
    const person = available(f, nearbyPerson(f))
    if (!person || !near(person, Math.hypot(board.x - p.x, board.y - p.y))) return 'board'
  }
}

export function boardGoal(f: WorkingFlight) {
  if (f.pilot.mode !== 'walking' || f.time < wakeTime || f.conversation) return
  if (f.day.dusk !== null) {
    if (atHome(f)) return { site: bed, radius: 0, subject: bed.prop }
    if (!f.rooms?.showing) return { site: cabin, radius: 0, door: cabin }
    return
  }
  if (f.day.selected >= 0) return
  // Once checked in, the radio reaches the pilot anywhere. Don't keep
  // pointing back to an empty board while waiting for or answering a call.
  if (f.day.checkedIn !== undefined && !f.day.jobs.some(job => job.offer === 'board')) return
  const lot = f.rooms?.cut?.lot
  const desk = lot === cabin ? charts : lot === dispatch ? board : undefined
  if (desk) return { site: desk, radius: 0, subject: desk.prop }
}

export function bedtimeBlocker(f: Flight) {
  if (atDesk(f) !== 'bed') return 'Walk to the bed in your cabin.'
  if (f.rider) return 'See your passenger off first.'
  if (!f.grounded || f.engine.stage !== 'off') return 'Park and shut down the helicopter first.'
  if (f.hose.place !== 'pump') return 'Return the fuel hose to the pump first.'
  return ''
}

export function recoveryStatus(f: WorkingFlight) {
  if (!f.grounded || f.crash || f.engine.stage !== 'off' || f.engine.fuel > reserveLitres || inReach(f)) return
  if (f.rider || f.hose.place !== 'pump') return
  return insideTruck(f.truck, homePad.x, homePad.y, rotorRadius) ? 'blocked' : 'available'
}

// Closing the books is the only operation that advances the date. The
// next opening balance already includes tonight's bills. Never top up.
export function tomorrow(f: WorkingFlight, requestRecovery = false): Morning {
  const { x, y, z, c, s, slope, grade } = f.truck
  const recover = requestRecovery && recoveryStatus(f) === 'available'
  const pad = recover ? homePad : { x: f.x, y: f.y, z: f.z, yaw: f.yaw }
  return {
    number: f.day.morning.number + 1,
    balance: takeHome(f.day, recover),
    ...(f.memories && { memories: overnight(f.memories, f.day.morning.number) }),
    aircraft: { ...pad, fuel: f.engine.fuel },
    pickup: { x, y, z, c, s, slope, grade },
  }
}

export function stepDay(f: WorkingFlight, input: Controls, ambient: number) {
  const wind = routeWind(f, ambient)
  const { engine, day } = f
  const wasGrounded = f.grounded
  const refuelling = engine.refuelling
  if (f.time < wakeTime) step(f, { lever: 0, forward: 0, right: 0, pedal: 0 }, wind)
  else {
    if (input.releaseCargo) releaseTether(f)
    step(f, input, wind)
  }
  if (f.crash) return
  if (f.cargo) stepCargo(f, dt, wind)
  if (refuelling && !engine.refuelling) notify(day, f.time, 'Fuel today  ·  ' + money(fuelBill(day)))
  checkFlying(f, wasGrounded)
  checkRide(f, dt)
  if (day.dusk !== null) return
  updateRadio(day, f.time)
  if (day.finished == null) checkJobs(f)
  if (day.finished != null) {
    // Deliveries can also come back by road. A parked aircraft at home
    // doesn't count while the pilot is still away in the pickup.
    const p = f.pilot
    const arrived =
      p.mode === 'seated'
        ? f.grounded && atRiverside(f, 'air')
        : (p.mode === 'driving' || (p.mode === 'walking' && p.travel.mode === 'ground')) &&
          atRiverside(p, 'road')
    if (arrived) day.dusk = f.time
  }
}
