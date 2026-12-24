import { missionUpdate, notify, type Booking } from './daybook.ts'
import type { Controls, Flight } from './flight.ts'
import { earlySurvey, highLine, inspections, missingBall, nearestSpan, outstanding, platformJob, platformPoint, searching, station, type Station } from './lineSurvey.ts'
import type { WorkingFlight } from './workingDay.ts'
import { fieldControls, surveying, type FieldLens } from './fieldSurvey.ts'

export type SpanLens = { field?: undefined; span: number; slot: number; held: number; repeat: number; rejected?: number }
export type LineLens = SpanLens | FieldLens

// The pilot can only see the nearest span, never cycle through a list
// from the pad. Check the actual ball only on a deliberate radio call.
function surveyBlock(f: Flight, range: number, pad?: boolean) {
  if (f.riders.some(r => !r.truck) || f.cargo?.line) return 'Drop off passengers and loads before the survey'
  if (range > 85) return 'Fly the high line · Dam works to the tunnel'
  const height = f.z - f.ground(f.x, f.y)
  if (height < 32 || height > 85) return 'Survey between 32 and 85 m · Stay above the wires'
  if (!f.autoHover) return (pad === undefined ? '' : pad ? 'LB / L1 · ' : 'H · ') + 'Use auto-hover to inspect a span'
  if (!f.hoverAnchor || Math.hypot(f.vx, f.vy, f.vz) > 1.5) return 'Ease to a stop to inspect the span'
  return ''
}
export function surveyHint(f: Flight, pad: boolean) {
  if (f.pilot.mode !== 'seated' || f.grounded) return 'Take off solo · Look for three orange balls per span'
  const { site, range } = nearestSpan(f)
  const block = surveyBlock(f, range, pad)
  if (block) return block
  return site.name + ' · ' + (pad ? 'A / ×' : 'Space') + ' to inspect · Three balls per span'
}
export function surveyControls(f: WorkingFlight, input: Controls) {
  const { day } = f, job = day.jobs[day.selected]
  const early = earlySurvey(f)
  const field = surveying(f)
  if ((!searching(job) && !early && !field) || f.pilot.mode !== 'seated' || f.grounded || f.crash || input.chart || input.toggleHover) {
    f.lineLens = undefined
    return input
  }
  if (field) return fieldControls(f, input, field)
  const press = input.camera
  if (!press && !f.lineLens) return input
  // The shutter belongs to a photography order when that order has focus.
  const flight = { ...input, camera: false, right: 0, interact: false, vehicle: false }
  const { index, range } = nearestSpan(f)
  const block = surveyBlock(f, range)
  if (block || input.closeLens) {
    f.lineLens = undefined
    if (block && press) {
      if (early) notify(day, f.time, block)
      else missionUpdate(day, day.selected, f.time, block)
    }
    return flight
  }
  const lens = f.lineLens
  if (!lens || lens.field) {
    f.lineLens = { span: index, slot: 1, held: 0, repeat: 0 }
    return flight
  }
  const move = Math.abs(input.right) > .24 ? Math.sign(input.right) : 0
  if (move && (lens.held !== move || f.time >= lens.repeat)) {
    const slot = Math.max(0, Math.min(2, lens.slot + move))
    if (slot !== lens.slot) delete lens.rejected
    lens.slot = slot
    lens.repeat = f.time + .42
  }
  lens.held = move
  if (press) {
    if (highLine[lens.span].balls[lens.slot] === missingBall(day)) {
      f.lineLens = undefined
      if (early && day.shift) {
        day.shift.reported = lens.span * 3 + lens.slot
        notify(day, f.time, 'Ken · Span ' + (lens.span + 1) + '. I’ll have the spare ready tomorrow.')
      } else {
        job.visits = 1
        missionUpdate(day, day.selected, f.time, 'Ken · I’ve got your fix. Pick me up at Dam works.')
      }
    } else lens.rejected = f.time
  }
  return flight
}

// Express corrections in the pilot's axes. A right call should stay
// right even with a fixed camera, looking aft or crossing north.
export function alignment(f: Flight, site: Station) {
  const target = site.platform ?? site
  const from = site.platform ? platformPoint(f) : f
  const dx = target.x - from.x, dy = target.y - from.y, dz = target.z - from.z
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const ahead = c * dx + s * dy, right = c * dy - s * dx
  const yaw = Math.atan2(Math.sin(site.yaw - f.yaw), Math.cos(site.yaw - f.yaw))
  const distance = Math.hypot(dx, dy)
  const { heading } = site
  const patrol = !site.platform
  const speed = Math.hypot(f.vx, f.vy)
  let call = ''
  if (distance > 45) call = patrol ? 'Fly to ' + site.name + ' · Hold alongside at 32 m' : 'Approach ' + site.name + ' from above'
  else if (distance > 10 && f.z < 31) call = 'Climb above the wires first'
  else if (distance < 8 && Math.abs(yaw) > heading)
    call = 'Turn ' + (yaw > 0 ? 'right ' : 'left ') + Math.ceil(Math.abs(yaw) * 180 / Math.PI) + '°'
  else if (distance > site.radius) {
    const direction = Math.abs(right) > Math.abs(ahead) ? right > 0 ? 'Right' : 'Left' : ahead > 0 ? 'Forward' : 'Back'
    call = direction + ' ' + Math.ceil(Math.max(Math.abs(ahead), Math.abs(right)) - 1e-8) + ' m'
  } else if (Math.abs(dz) > site.height) call = (dz > 0 ? 'Up ' : 'Down ') + Math.ceil(Math.abs(dz)) + ' m'
  else if (speed > (patrol ? 3 : .85) || Math.abs(f.vz) > (patrol ? 1 : .5) ||
    Math.abs(f.yawRate) > .17 || Math.max(Math.abs(f.pitch), Math.abs(f.roll)) > .17) call = 'Ease to a hover'
  return { distance, ahead, right, dz, yaw, heading, call }
}

export function lineHint(f: Flight, site: Station, progress: number) {
  if (f.grounded) return 'Take Ken up to ' + site.name
  const { call, distance, right, ahead, yaw } = alignment(f, site)
  if (distance > 45) return call
  if (Math.abs(yaw) <= site.heading && distance > site.radius && distance < 4 && Math.abs(right) > Math.abs(ahead))
    return right > 0 ? 'Ken · A little further right' : 'Ken · A little further left'
  return 'Ken · ' + (call || (progress < 1 ? 'Hold it there' : 'Steady…') + ' · ' + Math.floor(progress * 100 / site.seconds) + '%')
}

export function workLine(f: WorkingFlight, job: Booking, flying: boolean, dt: number) {
  const site = station(f.day, job)
  if (!site || !flying || f.crash || f.cargo?.line || f.day.jobs[f.day.selected] !== job ||
      f.riders.some(r => !r.truck && r.getOut) || alignment(f, site).call) {
    job.dwell = 0
    return
  }
  job.dwell += dt
  if (job.dwell + 1e-8 < site.seconds) return
  job.visits++
  job.dwell = 0
  const patrol = job.terms!.line === 'patrol'
  const report = patrol ? job.visits === 1 ? 'First one clear. Count three orange balls per span.' :
    job.visits < inspections.length ? site.name + ' clear. On to ' + inspections[job.visits].name + '.' :
      'All seven clear. Take me home.' :
    job.terms!.line === 'marker' ? 'Ball secured. Back to Dam works.' : 'New clamp in. We’re clear. Nice flying.'
  missionUpdate(f.day, f.day.selected, f.time, 'Ken · ' + report)
}

export function stepPlatform(f: WorkingFlight, dt: number) {
  // Give Ken a speed margin so he can finish a step even if the pilot
  // wavers at the threshold. Stow immediately when the work is complete.
  const job = platformJob(f)
  const riding = job && outstanding(job) && f.riders.some(r => !r.truck && r.mode === 'riding' && !r.getOut && !r.slide &&
    r.person.profile.id === job.terms!.client)
  const speed = Math.hypot(f.vx, f.vy, f.vz)
  f.linePlatformOut = !!riding && !f.grounded && !f.crash && !f.cargo?.line && f.pilot.mode === 'seated' &&
    (f.linePlatformOut ? speed < 5 : speed <= 3.5)
  f.linePlatform = Math.max(0, Math.min(1, f.linePlatform + dt * (f.linePlatformOut ? .46 : -.56)))
}
