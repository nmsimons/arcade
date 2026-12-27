import dialogue from './gameDialogue.ts'
import type { WorkingFlight } from './workingDay.ts'
import { activeCall, fuelBudget, focusJob, fuelBill, litrePrice, missionUpdate, money, notify, pending, recoveryFee, cabinRent, resumeJob, food, serviceBase, takeHome } from './daybook.ts'
import { inCharge, limited } from './extraWork.ts'
import { tabLimit } from './season.ts'
import { reserveLitres, tankLitres } from './engine.ts'
import { insideTruck, pickup, recoverPickup } from './pickup.ts'
import { pads } from './valley.ts'
import { atRiverside } from './district.ts'
import { stand } from './footwork.ts'
import { inReach } from './hose.ts'
import { order } from './jobs.ts'

export type HelpAction = { help: 'manifest' | 'retrieve' | 'supply' | 'truck' } | { help: 'fuel'; cents: number }
export const roadManifest = [
  { site: 'Town green', load: 'Post bags for Main Street' },
  { site: 'Freight depot', load: 'Empty produce crates' },
  { site: 'Dam works', load: 'Pump seals for Ken' },
  { site: 'Riverside', load: 'Return Bo’s tools' },
].map(({site, load}) => ({...pads.find(p => p.name === site)!, load}))

export function creditRoom(day: WorkingFlight['day']) {
  const s = day.morning.season!
  return Math.max(0, tabLimit - s.tab - s.invoices - (day.shift?.fuelAdvance ?? 0))
}

export function fuelCredit({ day, engine }: WorkingFlight) {
  const litres = tankLitres - engine.fuel
  const cost = Math.round((litres + day.litres) * litrePrice) - fuelBill(day)
  return Math.max(0, Math.min(creditRoom(day), cost - fuelBudget(day)))
}

export function workingForDispatch(f: WorkingFlight) {
  const { day } = f
  return day.jobs.find(j => pending(j) && !j.offer && (j.priority === 'rescue' || j.priority === 'duty' || j.aboard || j.transport) &&
    (j.priority === 'rescue' || order(j).flight || j.transport === 'helicopter' || j.aboard))
}

export function helpBlock(f: WorkingFlight, kind: HelpAction['help']) {
  const { day, engine, pilot, kit, hose, truck } = f
  const shift = day.shift!
  if (kind === 'fuel') {
    if (limited(day)) return 'Clear the outstanding bills and leave $100 of credit free.'
    if (!inReach(f) || engine.stage !== 'off') return 'Park at the pump and shut down first.'
    if (engine.fuel >= tankLitres) return 'Tank full.'
    if (!fuelCredit(f)) return creditRoom(day) ? 'You have enough for a full tank.' : 'No credit left on your tab.'
    return ''
  }
  if (kind === 'manifest') {
    if (shift.recovery) return 'You’ve already taken today’s deliveries.'
    if (shift.orders.receipts.length) return 'You’ve already done extra work today.'
    if (activeCall(day)) return 'Finish the rescue first.'
    if (shift.orders.active) return shift.orders.practice ? 'End practice first.' : 'Finish or release your order.'
    if (inCharge(f)) return 'Finish the current handoff first.'
    // An empty tank or a voluntary payment can be covered by the pump
    // advance. The district steps in only when ordinary credit is restricted.
    if (!limited(day)) return 'Reserved for unpaid bills or less than $100 of free credit. For fuel, use the pump advance.'
    return ''
  }
  if (kind === 'supply') {
    if (!workingForDispatch(f) && !(shift.returnFuel && !atRiverside(f, 'air')))
      return 'Accept an essential flight or a rescue first.'
    if (engine.fuel >= reserveLitres) return 'You still have reserve fuel.'
    if (fuelBudget(day) >= reserveLitres * litrePrice && inReach(f) && !limited(day)) return 'Use the nearby fuel pump.'
  }
  if (kind === 'truck') {
    if (kit.place === 'truck' || kit.transfer || f.riders.some(r => !!r.truck) || f.pepper?.ride?.kind === 'truck') return 'Unload the SUV first.'
    if (pilot.mode !== 'walking' || pilot.travel.mode !== 'ground' || truck.speed) return 'Step out of the SUV first.'
    return ''
  }
  if (engine.stage !== 'off' || !f.grounded || f.rpm > .001 || f.crash) return 'Land and shut down first.'
  if (f.cargo?.line) return 'Release the sling first.'
  if (hose.place !== 'pump' || hose.transfer) return 'Return the hose to the pump first.'
  if (kind === 'supply') return ''
  if (pilot.mode !== 'walking' || pilot.travel.mode !== 'ground' || f.rider || f.carry || kit.transfer || kit.place === 'hands' ||
      f.pepper?.ride || pilot.rappel || pilot.travel.lifeline) return 'Reach firm ground and see everyone off first.'
  if (insideTruck(truck, 0, 0, 7) && kit.place === 'truck') return 'Move the loaded SUV clear of the pad first.'
  if (inReach(f) && atRiverside(pilot, 'road')) return 'Already at Riverside.'
  return ''
}

function recoverTruck(f: WorkingFlight) {
  const d = pickup()
  if (Math.hypot(d.x - f.x, d.y - f.y) < 8 || insideTruck(d, f.pilot.x, f.pilot.y, .6)) d.x += 6
  Object.assign(f.truck, d)
  recoverPickup(f)
}

export function helpAction(f: WorkingFlight, action: HelpAction) {
  const { day } = f
  const shift = day.shift
  if (!shift || !day.morning.season || helpBlock(f, action.help)) return false
  switch (action.help) {
    case 'manifest':
      shift.recovery = { stops: 0, total: 0 }
      focusJob(day, -1)
      notify(day, f.time, 'Take the SUV to Town green')
      break
    case 'fuel':
      if (!Number.isSafeInteger(action.cents) || action.cents <= 0 || action.cents > fuelCredit(f)) return false
      shift.fuelLimit = action.cents
      delete shift.fuelPaused
      notify(day, f.time, 'Fuel authorised up to ' + money(action.cents) + ' on account')
      break
    case 'truck':
      recoverTruck(f)
      notify(day, f.time, 'Bo · ' + dialogue.incidental.boSUV)
      break
    case 'supply': {
      const litres = Math.min(100, tankLitres - f.engine.fuel)
      shift.supplied = (shift.supplied ?? 0) + litres
      shift.suppliedLeft = (shift.suppliedLeft ?? 0) + litres
      f.engine.fuel += litres
      notify(day, f.time, 'Dispatch · ' + litres + ' L delivered.')
      break
    }
    case 'retrieve': {
      if (insideTruck(f.truck, 0, 0, 7)) {
        if (f.kit.place === 'truck') return false
        recoverTruck(f)
      }
      Object.assign(f, { x: 0, y: 0, z: 0, yaw: -Math.PI / 2, vx: 0, vy: 0, vz: 0, roll: 0, pitch: 0, wet: 0 })
      if (!atRiverside(f.pilot, 'road') || Math.hypot(f.pilot.x, f.pilot.y) < 7) {
        Object.assign(f.pilot, { x: -8, y: 3, z: 0, yaw: 0 })
        stand(f.pilot)
        f.rooms?.resume?.(f, 0)
      }
      if (shift.recovery && !shift.recovery.retrieved) shift.recovery.retrieved = true
      else shift.towing = (shift.towing ?? 0) + recoveryFee
      notify(day, f.time, 'Bo · ' + dialogue.incidental.boPad)
      break
    }
  }
  return true
}

// Dispatch bills the used fraction of its cans. Privately bought fuel
// stays in the tank. The remaining loan is returned once safely home.
export function reconcileFuel(f: WorkingFlight) {
  const shift = f.day.shift!
  // A remote drop can use the last litre. Preserve the homeward leg
  // until the skids reach base, even when the receipt has already printed.
  if (!f.grounded) {
    if (!shift.returnFuel && workingForDispatch(f)) shift.returnFuel = true
    return
  }
  if (!atRiverside(f, 'air')) return
  delete shift.returnFuel
  const unused = shift.suppliedLeft
  if (!unused || workingForDispatch(f) || f.engine.stage !== 'off') return
  f.engine.fuel = Math.max(0, f.engine.fuel - unused)
  shift.suppliedLeft = 0
  notify(f.day, f.time, 'Unused fuel returned to Dispatch')
}

export function stepManifest(f: WorkingFlight, dt: number) {
  const { day, pilot, truck, time } = f
  const run = day.shift?.recovery
  if (!run || run.stops >= roadManifest.length || activeCall(day)) return
  const stop = roadManifest[run.stops]
  if (pilot.mode !== 'driving' || Math.abs(truck.speed) > .4 || Math.hypot(truck.x - stop.x, truck.y - stop.y) > 14) {
    run.wait = 0
    return
  }
  run.wait = (run.wait ?? 0) + dt
  if (run.wait < 1.2) return
  run.wait = 0
  const final = run.stops + 1 === roadManifest.length
  const earnedBefore = Math.max(0, takeHome(day) - day.morning.balance + cabinRent(day) + food + serviceBase - run.total)
  const cents = 3600 + (final ? Math.max(0, 7200 - earnedBefore) : 0)
  day.earnings += cents
  run.total += cents
  missionUpdate(day, -1, time, final ? 'All four deliveries complete' : stop.name + ' · Delivered', true)
  run.stops++
  if (final) resumeJob(day)
}
