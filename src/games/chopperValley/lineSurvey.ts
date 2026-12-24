import { activeCall, type Booking, type Day } from './daybook.ts'
import type { Flight, Point } from './flight.ts'
import { basis, utilityShip } from './aircraft.ts'
import { benchPitch } from './boarding.ts'
import { spans, supports } from './powerGrid.ts'
import { draw } from './summerCalendar.ts'
import { ease } from './gait.ts'

// All the fixes, including the inspection camera, come from the same
// survey as the sagging conductors. Number from the works to the tunnel.
export const highLine = spans.filter(s => s.high)
const pylons = supports.filter(s => s.kind === 'tower')
const point = ([x, y, z]: Point) => ({ x, y, z })
const angle = (a: Point, b: Point) => Math.atan2(b[1] - a[1], b[0] - a[0])
export const sections = highLine.map(({ balls }, i) => ({
  ...point(balls[1]), name: 'Span ' + (i + 1), yaw: angle(balls[0], balls[2]),
}))
export const inspections = pylons.map(({ at, taps }, i) => ({
  ...point(at(-22, 32)), name: 'Pylon ' + (i + 1), yaw: angle(at(0, 0), at(0, 0, 1)),
  fitting: taps[0], seconds: 2, radius: 11, height: 6, heading: Math.PI,
}))
// The chord from the works to the tunnel end crosses both wooded
// ridges. Give low flights a bearing around the outside of the bend.
export const westBend = { x: inspections[3].x, y: inspections[3].y, z: 40, name: 'West bend' }
type Position = { x: number; y: number }
export function lineBend(from: Position, to: Position) {
  const { x, y } = westBend
  const west = (p: Position) => p.x < x + 20 && p.y < y - 22
  const south = (p: Position) => p.x > x + 22 && p.y > y - 20
  if ((west(from) && south(to)) || (south(from) && west(to))) return westBend
}
// The surveyed approach is the safe aircraft position. The ring and the
// hold both use the spot between Ken's boots on the extended platform.
export const stance = { x: -.7, y: 2.26, z: -1.24 }
export function platformPoint({ x, y, z, yaw, pitch = 0, roll = 0 }: Position & {
  z: number; yaw: number; pitch?: number; roll?: number
}) {
  const [dx, dy, dz] = basis(yaw, pitch, roll)(stance.x, stance.y, stance.z)
  return { x: x + dx, y: y + dy, z: z + utilityShip.skid + dz }
}
export type Station = typeof inspections[number] & { platform?: ReturnType<typeof platformPoint> }
const repair = (site: Station) => ({ ...site, platform: platformPoint(site) })
// Leave room above the crossarm for the downhill rotor tip when the
// pilot is banked on the low, tower-facing edge of the work area.
const clamps = pylons.map(({ at, taps }, i) => repair({
  ...point(at(-12, 22.5)), name: inspections[i].name, yaw: inspections[i].yaw,
  fitting: taps[0], seconds: 6, radius: 1.35, height: 1, heading: .31,
}))
const replacements = highLine.flatMap(({ balls, start, end }, i) => balls.map(fitting => {
  const { yaw, name } = sections[i]
  const [x, y, z] = fitting
  // At either gantry the outer wires rise to meet the marker wire.
  // Reach down from above so even the low edge of the ring is clear.
  const terminal = start.kind === 'gantry' || end.kind === 'gantry'
  return repair({
    x: x + 6.3 * Math.sin(yaw), y: y - 6.3 * Math.cos(yaw), z: terminal ? z + 1.1 : z, yaw,
    name, fitting, seconds: 4, radius: 1.85, height: 1.25, heading: .46,
  })
}))
const pick = ({ morning }: Day, salt: number, count: number) => draw(morning.season!.seed, morning.number, salt, count)
export const markerIndex = (seed: number, date = 34) => draw(seed, date, 301, replacements.length)
const replacement = ({ morning }: Day) => replacements[markerIndex(morning.season!.seed, morning.number)]
export const connection = (day: Day) => clamps[pick(day, 302, clamps.length)]

// The platform belongs to Ken's booking, even while reading another job.
export function platformJob(f: Flight) {
  return f.day?.jobs.find(j => !j.paid && !j.closed && !j.offer &&
    (j.terms?.line === 'connection' || (j.terms?.line === 'marker' && j.visits > 0)))
}

// Only frame a close-up alongside the work. Follow Ken back inside after
// the repair so the camera pulls back as the platform retracts.
export function platformView(f: Flight) {
  if (!f.linePlatform || !f.day) return 0
  const job = platformJob(f)
  if (!job) return 0
  const site = job.terms!.line === 'marker' ? replacement(f.day) : connection(f.day)
  const distance = Math.hypot(f.x - site.x, f.y - site.y, f.z - site.z)
  return ease(f.linePlatform) * ease((20 - distance) / 14)
}

// Door, sliding deck and the worker all use the same extension clock.
export const deckEdge = (phase: number) => 1 + 1.72 * ease(phase / .4)
export const workerSide = (phase: number) => benchPitch + (stance.y - benchPitch) * ease((phase - .21) / .79)
export const workerX = (phase: number) => -.95 + (stance.x + .95) * ease((phase - .5) / .37)

// The storm took a ball down before Ken found its shell. On both days,
// rendering, collision and the actual repair share one surveyed fitting.
export function missingBall(day?: Day) {
  if (!day?.morning.season) return
  if (day.morning.number === 33) return replacements[markerIndex(day.morning.season.seed)].fitting
  const job = day.jobs.find(j => j.terms?.line === 'marker')
  if (job && !job.paid && job.visits < 2) return replacement(day).fitting
}

// No dependency on the fault or the player's report. This same neutral
// bearing can be used for every possible gap, from either end of the line.
export function nearestSpan(f: Flight) {
  let nearest = 0, range = Infinity
  for (let i = 0; i < sections.length; i++) {
    const d = Math.hypot(f.x - sections[i].x, f.y - sections[i].y)
    if (d < range) {
      range = d
      nearest = i
    }
  }
  return { index: nearest, site: sections[nearest], range }
}
export const searching = (job?: Booking) => job?.terms?.line === 'marker' && !job.visits && !job.paid && !job.closed && !job.offer
export function canReport(day?: Day) {
  return day?.morning.number === 33 && !!day.shift && day.shift.reported === undefined &&
    !day.shift.orders.active && !activeCall(day)
}
export function earlySurvey(f: Flight) {
  return canReport(f.day) && !f.cargo?.line && !f.riders.some(r => !r.truck) &&
    !f.grounded && f.pilot.mode === 'seated' && nearestSpan(f).range <= 85
}
export function outstanding(job: Booking) {
  switch (job.terms?.line) {
    case 'patrol': return job.visits < inspections.length
    case 'marker': return job.visits < 2
    case 'connection': return job.visits < 1
    default: return false
  }
}
export function station(day: Day, job: Booking) {
  if (!outstanding(job) || job.paid || job.offer || job.closed || searching(job)) return
  switch (job.terms?.line) {
    case 'patrol': return inspections[job.visits]
    case 'marker': return replacement(day)
    case 'connection': return connection(day)
  }
}
export function lineSite(f: Flight, job?: Booking): Station | typeof sections[number] | undefined {
  if (!job?.terms?.line || !f.day) return
  if (searching(job)) return nearestSpan(f).site
  if (f.riders.some(r => !r.truck && r.mode === 'riding' && !r.getOut && r.person.profile.id === job.terms!.client))
    return station(f.day, job)
}
export function lineCrew(f: Flight) {
  const day = f.day, job = day?.jobs[day.selected]
  if (!day || !job?.terms?.line || f.grounded || f.crash || f.pilot.mode !== 'seated') return
  const target = lineSite(f, job)
  if (target && 'fitting' in target) return { job, target }
}
