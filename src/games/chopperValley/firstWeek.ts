import { activeCall, dispatchCalls } from './daybook.ts'
import { takeWalk, walkBetween } from './dailyLife.ts'
import { pause, trail } from './errands.ts'
import { relayLift, relayLoad, truckAtBay } from './hydroRelay.ts'
import dialogue from './gameDialogue.ts'
import { lastSeen } from './rescue.ts'
import { atWaybill, filterRecipient } from './consignments.ts'
import { jobSites, order } from './jobs.ts'
import type { Flight } from './flight.ts'
import type { WorkingFlight } from './workingDay.ts'
import type { Scene, Exchanges } from './exchanges.ts'

// Only hold the original day-one call. An edited schedule can give
// Bo a different pickup or trigger his booking independently.
export function deliveredRelay({ day, time }: WorkingFlight) {
  if (day.morning.number !== 1) return
  const ride = day.jobs.find(j => j.id === 'spare-seat' && j.offer === 'standby' && !j.closed)
  if (ride?.call?.when !== 'completed' || ride.call.after !== 'relay') return
  const task = order(ride)
  if (task.kind === 'passenger' && task.client === 'bo' && task.from === 'Dam works') day.hydroDeparture = time
}

// Once the pilot takes a step, stopping again shouldn't turn them back.
export function watchingKen(f: Flight) {
  const since = f.day?.hydroDeparture
  return typeof since === 'number' && f.pilot.idle >= f.time - since && !f.rooms?.cut
}

// Bo's call waits for the actual driver, even if the pilot reopens the
// board or saves during boarding.
export function updateHydroDeparture(f: WorkingFlight) {
  const { day, time } = f
  if (typeof day.hydroDeparture !== 'number') return
  const ken = f.staff.find(a => a.profile.id === 'ken')
  const trip = ken?.trip
  const drive = trip?.driving
  const overdue = time - day.hydroDeparture >= 35
  const collecting = trip?.period === 'afternoon' && !drive && f.kit.place !== 'hydro'
  const displaced = collecting && !truckAtBay(f)
  const relay = trip?.path[trip.next - 1].relay
  if (ken && collecting && (displaced || overdue) && trip.path.some(p => p.relay)) {
    // Leave the case on the ground or in Ken's hands. Never reach
    // across the work yard to load a truck that's been knocked away.
    const here = trail(ken.x, ken.y, ken.z)
    takeWalk(ken, [pause(here, 'Waiting for access to the truck', Infinity, ken.yaw, 'rest')], 'afternoon')
  } else if (relay && trip?.wait) {
    if (relay.action === 'lift' && trip.elapsed >= relayLift.start + relayLift.contact) f.kit.place = 'ken'
    if (relay.action === 'load' && trip.elapsed >= relayLoad.start + relayLoad.contact) f.kit.place = 'hydro'
  }
  const distance = drive?.id === 'hydro' ? drive.distance : 0
  if (distance > 0) {
    const bo = f.staff.find(a => a.profile.id === 'bo')
    const trip = bo?.trip
    const wheel = trip?.path[trip.next - 1]
    if (bo && trip?.wait && wheel?.untilCall === 'spare-seat') {
      // Give Bo a moment to get off his knee, then jog toward the
      // pickup along the shoulder while the truck pulls away.
      const rise = { ...wheel, untilCall: undefined, wait: 1 }
      const pickup = { ...trip.path.at(-1)!, pace: 3.8 }
      takeWalk(bo, walkBetween([rise, pickup]), 'pickup')
      bo.trip!.elapsed = trip.elapsed
      day.notice = 'Bo · ' + dialogue.hydro.ken
      day.until = time + 2.4
    }
  }
  // At the bend, Bo slows to a walk and Kit can call. Use Kit's
  // alternate request if the truck or the road was blocked.
  if (distance >= 18) delete day.hydroDeparture
  else if (drive?.interrupted || overdue || displaced) day.hydroDeparture = 'blocked'
  else return
  dispatchCalls(day, time)
}

// Jo and June already have their view. Only a return to it counts as a
// second pass. Never add a waypoint, reset the booking or change the fare.
export function canyonPass(f: WorkingFlight) {
  const shift = f.day.shift
  if (!shift || f.day.morning.number !== 4) return
  const state: Exchanges = shift.firstWeek ??= { seen: [], answered: [] }
  state.canyon = { x: f.x, y: f.y, dwell: 0 }
}

export function secondPass(f: WorkingFlight, visible: boolean, seconds: number) {
  const view = f.day.shift?.firstWeek?.canyon
  if (!view || view.back) return
  const distance = Math.hypot(f.x - view.x, f.y - view.y)
  if (distance >= 40) view.away = true
  view.dwell = view.away && visible && distance < 28 ? view.dwell + seconds : 0
  if (view.dwell >= 1) view.back = true
}

export function nearby(f: WorkingFlight, id: string, radius: number) {
  const a = f.staff.find(a => a.profile.id === id)
  return a && f.pilot.mode === 'walking' && f.rooms?.cut?.lot === a.trip?.inside &&
    Math.hypot(f.pilot.x - a.x, f.pilot.y - a.y, f.pilot.z - a.z) < radius
}

// Leave a conversation by walking away. Nobody in the waiting room
// should suddenly finish a sentence over the aircraft radio.
export function leftOpening(f: WorkingFlight, scene: Scene) {
  switch (scene) {
    case 'guide': return !nearby(f, 'ray', 16) || !nearby(f, 'lou', 16)
    case 'bird':
    case 'found': return !!f.carry || !nearby(f, 'lou', 12)
    case 'form': return !nearby(f, 'lucia', 12)
    case 'fuel': return !nearby(f, 'bo', 20)
    case 'name': return !nearby(f, 'june', 16)
    case 'waybill': return !atWaybill(f)
    case 'pack': return !f.day.jobs.some(j => j.id === 'lost' && !j.paid && j.rescue?.stage === 'search' && !j.rescue.lastCall && !j.rescue.torch)
    default: return false
  }
}

// Check the actual passenger, vehicle and handoff. A radio offer alone
// never puts someone in the cab. Several trips can be taken in any order.
export function firstEncounter(f: WorkingFlight, state: Exchanges): Scene | undefined {
  const { day, pilot: p } = f
  const date = day.morning.number
  const job = (id: string, who: string) => day.jobs.find(j => j.id === id && j.terms?.client === who && !j.offer && !j.closed)
  const aboard = (id: string) => f.riders.some(r => r.person.profile.id === id && r.mode === 'riding' &&
    (r.truck ? p.mode === 'driving' : p.mode === 'seated'))
  const fresh = (scene: Scene) => !state.seen.includes(scene)
  const airborne = p.mode === 'seated' && !f.grounded
  const urgent = activeCall(day)
  if (date === 1) {
    const bo = job('spare-seat', 'bo')
    if (!bo) return
    if (bo.paid) {
      if (bo.transport === 'helicopter' && nearby(f, 'bo', 16)) return 'fuel'
    } else if (aboard('bo')) {
      if (airborne) return 'rattle'
      if (day.hydroDeparture === 'blocked') return
      if (p.mode === 'driving') return 'ride'
      if (!bo.aboard) return 'wheels'
    }
  } else if (date === 2) {
    const pier = job('pier', 'lucia')
    if (pier?.paid && fresh('form') && nearby(f, 'lucia', 7)) return 'form'
    if (!urgent && job('crag', 'doug') && aboard('doug')) return 'rope'
  } else if (date === 3) {
    const photo = job('tour', 'sylvie')
    if (photo?.terms?.pass === 'birthday' && !photo.paid && photo.visits === 1 && aboard('sylvie') && aboard('robin')) return 'pour'
    const lift = job('generator', 'ray')
    if (lift && !lift.paid && f.cargo && (f.cargo.line || (day.jobs[day.selected] === lift && airborne &&
        Math.hypot(f.x - f.cargo.x, f.y - f.cargo.y) < 110))) return 'generator'
  } else if (date === 4) {
    const filters = job('filters', 'ray')
    if (filters && filterRecipient(f, filters) && atWaybill(f)) return 'waybill'
    const rolls = job('two-rolls', 'jo')
    if (rolls?.paid && fresh('name') && nearby(f, 'june', 12)) return 'name'
    if (rolls && !rolls.paid && aboard('jo') && aboard('june')) {
      if (rolls.visits && fresh('rolls')) return 'rolls'
      if (state.canyon?.back && fresh('wind')) return 'wind'
      if (rolls.visits) return
      if (airborne && fresh('granite')) {
        const wall = jobSites().find(site => site.name === 'Box Canyon')!
        if (Math.hypot(f.x - wall.x, f.y - wall.y) < 265) return 'granite'
      }
    }
  } else if (date === 5) {
    const lou = job('lost', 'lou')
    if (lou && !lou.paid && lou.rescue) {
      const here = p.mode === 'seated' ? f : p
      if (lou.rescue.stage === 'search' && !lou.rescue.lastCall && !lou.rescue.torch &&
          (lou.rescue.call === 'sar' ? airborne : Math.hypot(here.x - lastSeen.x, here.y - lastSeen.y) < 115)) return 'pack'
      if (lou.rescue.stage === 'guide' && nearby(f, 'lou', 7) && !f.carry) {
        if (fresh('bird')) return 'bird'
        if (state.answered.includes('bird')) return 'found'
      }
    }
    if (lou?.paid && job('field-notes', 'ray')?.paid && nearby(f, 'ray', 12) && nearby(f, 'lou', 12)) {
      const ray = f.staff.find(a => a.profile.id === 'ray')
      if (ray?.trip?.company === 'present') return 'guide'
    }
  }
}
