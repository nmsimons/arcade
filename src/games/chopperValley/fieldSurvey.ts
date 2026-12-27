import { riderFor } from './boarding.ts'
import { missionUpdate, type Booking } from './daybook.ts'
import { clamp, dt, type Controls, type Flight } from './flight.ts'
import { oldRoutes, pierOffset, type OldRoute } from './oldCrossings.ts'
import { northBank } from './summit.ts'
import { southPad } from './lake.ts'
import { millWatch, smokeSource } from './sawdust.ts'
import dialogue from './dialogue.json' with { type: 'json' }
import type { WorkingFlight } from './workingDay.ts'

export type SurveyKind = OldRoute | 'smoke'
export type FieldLens = { field: SurveyKind; x: number; y: number; rejected?: number; same?: boolean }
export const surveyAreas = {
  crossing: { ...oldRoutes.crossing, pad: northBank, title: 'Box Canyon' },
  channel: { ...oldRoutes.channel, pad: southPad, title: 'South cove' },
  smoke: { x: -27, y: -89, z: 0, pad: { name: 'Mill yard', x: 6, y: -76, z: 0 }, title: 'Mill yard' },
}
export const sweepX = 39, sweepY = 21
export { smokeSource }
export function fieldFor(job?: Booking) {
  if (!job || job.paid || job.offer || job.closed) return
  const kind = job.terms?.pass
  if (kind !== 'crossing' && kind !== 'channel' && kind !== 'smoke') return
  if (job.terms?.sights?.[job.visits] === surveyAreas[kind].pad.name) return kind
}
export function surveying(f: Flight) {
  const day = f.day, job = day?.jobs[day.selected]
  const kind = fieldFor(job)
  // Extra work can stay on the book while a passenger is in transit.
  // Their survey has the shutter until the handoff is complete.
  if (!kind || !job) return
  const r = riderFor(f, job.terms!.client)
  if (r?.mode === 'riding' && !r.truck && !r.getOut && !r.slide) return kind
}

function hold(f: Flight, kind: SurveyKind, pad?: boolean) {
  const stop = surveyAreas[kind].pad
  if (Math.hypot(f.x - stop.x, f.y - stop.y) > 85) return 'Fly to ' + stop.name + ' · Hover 32–100 m above the site'
  const height = f.z - stop.z
  if (height < 32 || height > 100) return 'Hold 32–100 m above ' + stop.name
  if (!f.autoHover) return (pad === undefined ? '' : pad ? 'LB / L1 · ' : 'H · ') + 'Use auto-hover for a closer look'
  if (!f.hoverAnchor || Math.hypot(f.vx, f.vy, f.vz) > 1.5) return 'Ease to a stop for a closer look'
}
export function fieldHint(f: Flight, kind: SurveyKind, pad: boolean) {
  return hold(f, kind, pad) ?? ((pad ? 'A / ×' : 'Space') +
    (kind === 'smoke' ? ' · Find the smoke outside the mill' : ' · Find the two stone piers'))
}

export function validFieldLens(lens: FieldLens, job?: Booking) {
  return lens.field === fieldFor(job) && Number.isFinite(lens.x) && Math.abs(lens.x) <= sweepX &&
    Number.isFinite(lens.y) && Math.abs(lens.y) <= sweepY
}

// A free pointer over the actual landscape. There is no list of answers
// or snap-to-target assist. Allow about one pier's width for pointing.
export function fieldControls(f: WorkingFlight, input: Controls, kind: SurveyKind) {
  const { day } = f, job = day.jobs[day.selected]
  const flight = { ...input, forward: 0, right: 0, camera: false, interact: false, vehicle: false }
  const block = hold(f, kind)
  if (block || input.closeLens) {
    f.lineLens = undefined
    if (block && input.camera) missionUpdate(day, day.selected, f.time, block)
    return flight
  }
  const lens = f.lineLens
  if (lens?.field !== kind) {
    f.lineLens = input.camera ? { field: kind, x: 0, y: 0 } : undefined
    return flight
  }
  lens.x = clamp(lens.x + input.right * 26 * dt, -sweepX, sweepX)
  lens.y = clamp(lens.y - input.forward * 26 * dt, -sweepY, sweepY)
  if (!input.camera) return flight
  const area = surveyAreas[kind]
  const x = area.x + lens.x, y = area.y + lens.y
  if (kind === 'smoke') {
    const source = smokeSource(day)
    if (Math.hypot(x - source.x, y - source.y) > 5) {
      lens.rejected = f.time
      return flight
    }
  } else {
    const { pierX, pierY } = oldRoutes[kind]
    const side = y < pierY ? -1 : 1
    const hit = Math.hypot(x - pierX, y - pierY - side * pierOffset) <= 4.5
    if (!hit || side === job.firstPier) {
      lens.rejected = f.time
      lens.same = hit
      return flight
    }
    if (!job.firstPier) {
      job.firstPier = side
      delete lens.rejected
      return flight
    }
    delete job.firstPier
  }
  f.lineLens = undefined
  job.visits++
  job.dwell = 0
  if (kind === 'smoke') {
    job.smokeMarked = f.time
    // On watch the passenger can take the next turn over the headset.
    // The chart already has the next stop.
    if (job !== millWatch(day) || day.shift?.exercise)
      missionUpdate(day, day.selected, f.time, job.terms?.client === 'nate' ? 'Drill complete' : 'Fran · ' + dialogue.smoke.heap)
  } else missionUpdate(day, day.selected, f.time, 'Owen · ' + dialogue.survey.road)
  return flight
}
