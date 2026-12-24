// The title only reads the opening balance. Validate the heavier parts of
// a shift here, before live gameplay can dereference an incomplete save.
import { briefs, subjects, type Exposure } from './aerial.ts'
import { closing, orderPrice, orderQuote, rackNumber, rackPay } from './extraWork.ts'
import { consignments, kinds, places } from './story/schema.ts'
import { directory } from './residents.ts'
import { seasonLength, tabLimit, validSeason, type Summer } from './season.ts'
import type { Day } from './daybook.ts'
import { inspections } from './lineSurvey.ts'
import { rackX, rackY, sling, support, type Mill } from './lumber.ts'

const count = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max

function print(p: Exposure) {
  if (!Object.hasOwn(subjects, p.id) || !count(p.score, 100) || !Number.isFinite(p.at)) return false
  // A lost thumbnail needn't cost someone a paid day. Only our little
  // local camera JPEGs may become the source of an image on the board.
  if (p.image != null && (typeof p.image !== 'string' || p.image.length > 150000 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(p.image))) delete p.image
  return true
}

export function validSummerPlan(s: Summer) {
  if (s.postcard && !print(s.postcard)) delete s.postcard
  const plan = s.plan
  if (!plan) return true
  if (!count(plan.page) || typeof plan.title !== 'string' || typeof plan.note !== 'string' ||
      !Array.isArray(plan.jobs) || !plan.jobs.length !== !!plan.off) return false
  return plan.jobs.every(j => {
    if (!j || typeof j === 'string' || !j.terms || !j.agreed || !count(j.agreed)) return false
    const t = j.terms
    const call = j.call
    return Object.hasOwn(kinds, t.type) && places.includes(t.from) && places.includes(t.to) &&
      (!t.line || (['patrol', 'marker', 'connection'].includes(t.line) && t.type === 'ride' && t.helicopter &&
        t.from === 'Dam works' && t.to === t.from && t.client === 'ken')) &&
      (!t.sights || t.sights.every(name => places.includes(name))) &&
      [t.client, ...t.companions ?? []].every(id => directory.some(p => p.id === id)) &&
      (t.type !== 'freight' || (!!t.parcel && Object.hasOwn(consignments, t.parcel))) &&
      (!call || !('after' in call) || plan.jobs.some(p => typeof p !== 'string' && p.id === call.after))
  })
}

function validMill(m: Mill) {
  const point = (p: { x: number; y: number }) => p && Number.isFinite(p.x) && Number.isFinite(p.y)
  return ['empty', 'hook', 'miss', 'rig', 'clear', 'hoist', 'loaded', 'lower', 'strap', 'raise', 'done'].includes(m.stage) &&
    count(m.placed, 3) && (m.placed < 3 || m.stage === 'raise' || m.stage === 'done') &&
    (m.lastPlacement === undefined || count(m.lastPlacement, 100)) &&
    Array.isArray(m.pattern) && m.pattern.length === 3 && m.pattern.every(b => b === 1 || b === -1) &&
    [m.x, m.y, m.z, m.vx, m.vy, m.swingX, m.swingY, m.dx, m.dy, m.elapsed, m.stride, m.tying,
      m.precision, m.helperX, m.helperY, m.helperYaw, m.until].every(Number.isFinite) &&
    (m.seats === undefined || (Array.isArray(m.seats) && m.seats.length === m.placed &&
      m.seats.every((p, i) => point(p) && Math.abs(p.x - rackX) <= .48 && Math.abs(p.y - m.pattern[i] * rackY) <= .36))) &&
    (m.waiting === undefined || (!!m.seats && count(m.waiting, 2) && m.waiting > 0 &&
      (m.waiting === m.placed + 1 || (m.stage === 'raise' && !m.rest && m.waiting === m.placed)))) &&
    (m.rest === undefined || (m.placed < 3 && ['empty', 'hook', 'miss', 'raise'].includes(m.stage) &&
      point(m.rest) && !!support(m, m.rest))) &&
    (m.stage !== 'strap' || !m.seats || !!support(m, sling(m)))
}

export function validShift(day: Day) {
  const { shift, morning } = day
  if (!shift || !morning.season) return !shift && !morning.season
  const { orders: b, recovery, service, alarm, final } = shift
  if (!b || !b.camera || !count(b.ticks, closing * 60) || !count(b.camera.brief, briefs.length - 1) ||
      !Array.isArray(b.prints) || b.prints.length > 3 || !Array.isArray(b.receipts) || !Array.isArray(b.retired) ||
      !Number.isFinite(b.camera.steady) || !Number.isFinite(b.camera.quality) ||
      !count(b.racks, 2) || rackNumber(b) > 2 || !count(shift.fuelAdvance ?? 0, tabLimit - morning.season.tab)) return false
  const ids = briefs[b.camera.brief].shots
  if (b.prints.some((p, i) => !print(p) || p.id !== ids[i]) || (b.proof && !print(b.proof)) ||
      b.receipts.some(r => !Object.hasOwn(orderPrice, r.order) ||
        (r.accuracy !== undefined && !count(r.accuracy, 100)) ||
        (r.cents !== orderPrice[r.order] && r.cents !== (r.order === 'rack' ? rackPay(r.accuracy ?? 0) : orderQuote(b, r.order)))) ||
      b.receipts.filter(r => r.order === 'rack').length !== b.racks ||
      b.receipts.filter(r => r.order === 'photos').length !== Number(b.prints.length >= 2) ||
      b.receipts.filter(r => r.order === 'angle').length !== Number(b.prints.length === 3) ||
      (b.active && !Object.hasOwn(orderPrice, b.active)) ||
      (b.practice && b.practice !== 'rack' && !Object.hasOwn(subjects, b.practice)) ||
      (b.active === 'rack' && !b.mill) || (b.mill && !validMill(b.mill)) ||
      (b.camera.open && b.camera.shutter === undefined && b.active !== 'angle' && b.active !== 'photos') ||
      (b.camera.shutter !== undefined && (!b.camera.at || !Object.hasOwn(subjects, b.camera.at) ||
        !(b.practice ? b.proof : b.prints.length))) ||
      (!b.practice && (b.active === 'photos' && b.prints.length >= 2 || b.active === 'angle' && b.prints.length !== 2))) return false

  const plan = morning.season.plan
  if (plan && (plan.page !== shift.page || plan.jobs.length !== day.jobs.length || !!plan.part !== !!service ||
      plan.jobs.some((row, i) => {
        const j = day.jobs[i]
        const line = j.terms?.line
        if (line && (!count(j.visits, line === 'patrol' ? inspections.length : line === 'marker' ? 2 : 1) ||
            !Number.isFinite(j.dwell) || j.dwell < 0 || j.dwell > 6)) return true
        return typeof row === 'string' || row.id !== j.id || row.agreed !== j.agreed || row.priority !== j.priority ||
          JSON.stringify(row.terms) !== JSON.stringify(j.terms)
      }))) return false
  if (recovery && (!count(recovery.stops, 4) || !count(recovery.total, 21600))) return false
  if (service && (!['collect', 'return', 'fitting', 'ready'].includes(service.stage) ||
      (service.stage === 'fitting' && !Number.isFinite(service.since)))) return false
  if (alarm && (!Number.isFinite(alarm.time) || typeof alarm.clock !== 'string')) return false
  if (final && (morning.number !== seasonLength || !validSeason(final, seasonLength + Number(!!final.owned)) ||
      final.receipt?.day !== seasonLength || (final.postcard && !print(final.postcard)))) return false
  const earned = day.jobs.reduce((sum, j) => sum + (j.paid ? j.received ?? 0 : 0), 0)
    + b.receipts.reduce((sum, r) => sum + r.cents, 0) + (recovery?.total ?? 0)
  return count(earned) && earned === day.earnings
}
