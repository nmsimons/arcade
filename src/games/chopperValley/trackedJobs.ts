import { searchContact, searchRadius, sweeping } from './backcountry.ts'
import { activeCall, offDuty, pins, tracking, type Booking } from './daybook.ts'
import { inCharge, onHold, orderClock, serviceDue } from './extraWork.ts'
import { routeBend, destination, jobHint, jobSites, jobVia, order, waypoint } from './jobs.ts'
import type { Site } from './region.ts'
import { shiftHint, shiftMark } from './shiftGuide.ts'
import type { WorkingFlight } from './workingDay.ts'
import { lineSite } from './lineSurvey.ts'
import { roadDirections } from './roadDirections.ts'

export type Objective = {
  slot: 'A' | 'B'
  color: string
  index: number
  focused: boolean
  held: boolean
  title: string
  job?: Booking
  hint: string
  site: Site
  via?: Site
  point: Site & { mapOnly?: boolean }
  directionOnly?: boolean
}
export type Objectives = [Objective, Objective]
export const pinColors = { A: '#83f3d2', B: '#ffb77d' }

// A and B stay attached to their jobs when focus changes, independent
// of radio sorting on the board or a third job taking a free slot.
export function trackedJobs(f: WorkingFlight, pad = false): Objectives | undefined {
  const { day } = f
  if (offDuty(day)) return
  // The part is always the first stop on a service morning. Keep the
  // accepted flight visible while Bo has the helicopter grounded.
  if (serviceDue(day)) {
    if (day.selected < 0 || !tracking(day, day.selected)) return
    const mark = shiftMark(f)
    if (!mark) return
    const site = { ...mark, name: mark.pad }
    const service = day.shift!.service!
    const flight = objective(f, day.selected, 'B', pad)!
    return [{
      index: -2, slot: 'A', color: pinColors.A, title: 'Bo · ' + service.part, site, point: site,
      focused: true, held: false, hint: shiftHint(f, pad) || 'Hand the case to Bo',
    }, { ...flight, focused: false, held: true, hint: 'After service · ' + flight.site.name }]
  }
  const pair = pins(day)
  if (!pair) return
  const a = objective(f, pair[0], 'A', pad)
  const b = objective(f, pair[1], 'B', pad)
  if (a && b) return [a, b]
}

export function remainingJob(f: WorkingFlight, pad: boolean) {
  const { day } = f
  if (day.slot && !offDuty(day) && !serviceDue(day) && tracking(day, day.selected))
    return objective(f, day.selected, day.slot, pad)
}

export type MissionRow = Pick<Objective, 'slot' | 'index' | 'focused' | 'held' | 'title' | 'hint'> & {
  range: string
  rescue: boolean
}

// The list and the wayfinder measure the same next point. In a
// search only the direction of the whistle is known.
export function missionRange(leg: Objective, here: { x: number; y: number }) {
  if (leg.directionOnly) return 'Listen'
  const distance = Math.hypot(here.x - leg.point.x, here.y - leg.point.y)
  if (sweeping(leg.job) && distance <= searchRadius) return 'In area'
  return distance < 2 ? 'Here' : Math.round(distance) + ' m'
}

// Don't retain the live booking or a whole person in React.
export function missionRows(f: WorkingFlight, pair: Objectives | undefined, pad: boolean): MissionRow[] {
  const lone = !pair && remainingJob(f, pad)
  const here = f.pilot.mode === 'seated' ? f : f.pilot
  return (pair ?? (lone ? [lone] : [])).map(leg => {
    const { slot, index, focused, held, title, hint } = leg
    const road = focused && f.pilot.mode === 'driving' && !leg.directionOnly && !leg.point.mapOnly &&
      roadDirections(f.truck, leg.point)
    const range = road ? Math.round(road.meters) + ' m' : missionRange(leg, here)
    return { slot, index, focused, held, title, hint, range, rescue: !!leg.job?.rescue }
  })
}

export function sameRows(a: MissionRow[], b: MissionRow[]) {
  return a.length === b.length && a.every((row, i) => {
    const other = b[i]
    return row.index === other.index && row.slot === other.slot && row.title === other.title &&
      row.hint === other.hint && row.focused === other.focused && row.held === other.held &&
      row.range === other.range && row.rescue === other.rescue
  })
}

function objective(f: WorkingFlight, index: number, slot: Objective['slot'], pad: boolean): Objective | undefined {
  const { day } = f
  const job = day.jobs[index]
  const focused = index === day.selected
  const color = pinColors[slot]
  if (!job) {
    const mark = shiftMark(f, true)
    if (!mark) return
    const book = day.shift!.orders
    const title = book.active === 'rack' ? 'Stack the lumber' : mark.flyover ? 'Aerial photography' : 'SUV deliveries'
    const site = { ...mark, name: mark.flyover ? mark.label : mark.pad }
    const via = routeBend(f, site)
    const rescue = activeCall(day)
    const held = !!rescue || inCharge(f)
    const clock = book.active && book.started && !book.practice ? ' · ' + orderClock(book) : ''
    const hint = rescue ? 'Paused for rescue · ' + site.name : held ? 'Finish the handoff first' + clock :
      shiftHint(f, pad, true) || mark.label
    return { slot, color, index, focused, held, title, site, via, point: via ?? site, hint }
  }
  const site = searchContact(f, job) ?? lineSite(f, job) ?? jobSites().find(p => p.name === destination(f, job))!
  const mark = f.pilot.mode !== 'seated' && waypoint(f, job)
  // The aircraft is a stop on the way to a flight. Keep the individual
  // pickup pins on the chart even when both routes start at the aircraft.
  const via = mark && mark.vehicle && mark.label === 'Heli' && order(job).flight ?
    { x: f.x, y: f.y, z: f.z, name: mark.label } : jobVia(f, job)
  const precise = mark && mark.label && (!mark.vehicle || mark.label !== 'Heli' || job.rescue ||
    Math.hypot(f.pilot.x - site.x, f.pilot.y - site.y) < 45)
  // Don't reintroduce the camp pin while listening for a whistle.
  const listening = !!mark && !mark.label && job.rescue?.call === 'woods' && job.rescue.stage === 'search'
  const point = listening ? { ...site, mapOnly: true } : mark && precise ? { ...mark, name: mark.label } : via ?? site
  const held = onHold(f, job)
  const hint = held ? 'Held for rescue · ' + site.name : jobHint(f, job, pad)
  return { slot, color, index, focused, held, title: order(job).title, job, hint, site, via, point, directionOnly: listening || (!!mark && mark.bearing) }
}
