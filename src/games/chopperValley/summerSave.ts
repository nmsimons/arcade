import { breadStops } from './summerStories.ts'
import { matchesTour } from './guestFlights.ts'
import { visitorOuting } from './reputation.ts'
import { readTown, readFavors, fundedTrip } from './communitySave.ts'
import { lastLine, type WeddingPhoto } from './wedding.ts'
import { validEddie } from './eddie.ts'
// The title only reads the opening balance. Validate the heavier parts of
// a shift here, before live gameplay can dereference an incomplete save.
import { validVisit } from './mina.ts'
import { validCabin } from './home.ts'
import { briefs, cameraSubjects as subjects, type Exposure } from './aerial.ts'
import { closing, orderPrice, orderQuote, rackNumber, rackPay } from './extraWork.ts'
import { searchArea } from './backcountry.ts'
import { consignments, kinds, landings, places } from './story/schema.ts'
import { directory } from './residents.ts'
import { seasonLength, tabLimit, validSeason, type Summer } from './season.ts'
import type { Day } from './daybook.ts'
import { inspections, markerIndex } from './lineSurvey.ts'
import { charterWindow, supperTonight } from './summerCalendar.ts'
import type { Beach } from './summerStories.ts'
import { firstLook, validArrival } from './arrivalGuide.ts'
import { conversation } from './summerDialogue.ts'
import { validExchanges, validScene } from './exchanges.ts'
import { rackX, rackY, sling, support, type Mill } from './lumber.ts'

const count = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max

function beach(b: Beach) {
  return [b.x, b.y, b.z].every(Number.isFinite) && Math.abs(b.x) < 2000 && Math.abs(b.y) < 2000 &&
    b.z > -3 && b.z < 150 && count(b.fetches, 3) && b.fetches > 0
}

function print(p: Exposure) {
  if (!p || !Object.hasOwn(subjects, p.id) || !count(p.score, 100) || !Number.isFinite(p.at)) return false
  checkImage(p)
  return true
}

function localImage(image: string) {
  // A lost thumbnail needn't cost someone a paid day. Only our little
  // local camera JPEGs may become the source of an image on the board.
  return typeof image === 'string' && image.length <= 150000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image)
}

function checkImage(p: { image?: string }) {
  if (p.image != null && !localImage(p.image)) delete p.image
}

function validPortrait(p: WeddingPhoto) {
  if (!p || typeof p.withJason !== 'boolean' || !Number.isFinite(p.at)) return false
  checkImage(p)
  if (!p.withJason || (p.first !== undefined && !localImage(p.first))) delete p.first
  return true
}

export function validSummerPlan(s: Summer) {
  if (s.town !== undefined) {
    if (!s.town || typeof s.town !== 'object') delete s.town
    else s.town = readTown(s.town)
  }
  if (s.cabin && !validCabin(s.cabin)) delete s.cabin
  if (s.extras) {
    const { scarf, helicopter, truck, gym, helipad } = s.extras
    const home = s.owned && s.cabin?.stage === 'home'
    s.extras = {
      ...(scarf === true && { scarf }), ...(helicopter === true && { helicopter }), ...(truck === true && { truck }),
      ...(home && gym === true && { gym }), ...(home && helipad === true && { helipad }),
    }
  }
  if (s.winterWeek !== true) delete s.winterWeek
  if (s.landmarks !== true) delete s.landmarks
  if (s.safeStops !== true) delete s.safeStops
  if (s.charter) {
    const { id, date, booked } = s.charter
    // A corrupt preference must never create a second crew assignment.
    const slot = s.owned && count(booked) && booked >= s.owned && booked + 14 < Number.MAX_SAFE_INTEGER &&
      charterWindow(s.seed, booked, s.owned)
    if (!slot || slot.date !== date || (id !== slot.hydro && id !== slot.lift)) delete s.charter
  }
  if (s.postcard && !print(s.postcard)) delete s.postcard
  const memories = s.keepsakes
  if (memories) {
    if (typeof memories !== 'object' || Array.isArray(memories)) delete s.keepsakes
    else {
      // Earlier flights with Ines recorded the view under its old subject.
      if ('tents' in memories && memories.tents === true) memories.fernView = true
      if (memories.portrait && (!validPortrait(memories.portrait) || !memories.portrait.image)) delete memories.portrait
      if (memories.birthday && (!print(memories.birthday) || memories.birthday.id !== 'dam' || !memories.birthday.image)) delete memories.birthday
      if (memories.approach && (!print(memories.approach) || memories.approach.id !== 'approach')) delete memories.approach
      if (memories.eddie !== undefined && !validEddie(memories.eddie)) delete memories.eddie
      if (!validVisit(memories.mina)) delete memories.mina
      if (!count(memories.breakfasts ?? 0)) delete memories.breakfasts
      if (memories.breakfastBank !== 'north' && memories.breakfastBank !== 'south') delete memories.breakfastBank
      if (memories.beach && !beach(memories.beach)) delete memories.beach
      if (memories.reported !== markerIndex(s.seed)) delete memories.reported
      if (memories.walkIn !== 2 && memories.walkIn !== 21 && memories.walkIn !== 52) delete memories.walkIn
      if (memories.roadLift !== true) delete memories.roadLift
      for (const key of ['relay', 'lights', 'card', 'forwarding', 'hinges', 'winterList', 'calledJune', 'wish', 'ink', 'power', 'motor', 'timber',
        'glasses', 'mapCorrection', 'marker', 'bridge', 'wedding', 'lookout', 'roll', 'bread', 'fernView', 'shears'] as const)
        if (memories[key] !== true) delete memories[key]
      if (memories.survey !== 'crossing' && memories.survey !== 'channel') delete memories.survey
    }
  }
  const plan = s.plan
  if (!plan) return true
  if (!count(plan.page) || typeof plan.title !== 'string' || typeof plan.note !== 'string' ||
      !Array.isArray(plan.jobs) || !plan.jobs.length !== !!plan.off) return false
  return plan.jobs.every(j => {
    if (!j || typeof j === 'string' || !j.terms || !count(j.agreed ?? -1) ||
        (j.terms.companions !== undefined && !Array.isArray(j.terms.companions)) ||
        (j.terms.sights !== undefined && !Array.isArray(j.terms.sights)) ||
        (j.community ? !fundedTrip(j, plan.jobs, s.town) : !j.agreed && j.id !== firstLook) ||
        !count(j.premium ?? 0, j.agreed) || !count(j.holiday ?? 0, j.agreed) ||
        (j.premium && (!j.referral || (j.holiday ?? 0) + j.premium > j.agreed!)) ||
        (j.referral && !visitorOuting(j)) ||
        (j.referral && j.referral !== 'card' && j.referral !== 'breakfast')) return false
    const t = j.terms
    const call = j.call
    return Object.hasOwn(kinds, t.type) && (t.type === 'sar'
      ? !!searchArea(t.from) && t.to === 'Riverside' && !!t.injury
      : landings.includes(t.from) && landings.includes(t.to)) &&
      (!t.stopover || (t.stopover === 'Lost Timber' && t.type === 'tour' && t.client === 'vera' &&
        j.id === 'old-mill' && t.sights?.length === 1 && t.sights[0] === 'Mill yard')) &&
      (!t.line || (['patrol', 'marker', 'connection'].includes(t.line) && t.type === 'ride' && t.helicopter &&
        t.from === 'Dam works' && t.to === t.from && t.client === 'ken')) &&
      (!t.lift || (t.type === 'sling' && (['deck', 'return'].includes(t.lift) || t.lift === 'timber' && j.community === 'timber'))) &&
      (!t.hitch || (t.type === 'ride' && call?.when === 'completed' && j.priority === 'outing')) &&
      (!t.eitherBank || (j.id === 'two-rolls' && t.to === 'North bank' && t.type === 'tour')) &&
      (!t.pass || (t.type === 'tour' && ['birthday', 'ridge', 'channel', 'crossing', 'smoke'].includes(t.pass))) &&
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

// Each receipt and each paid Dispatch delivery advances the same safe
// stop as a passenger or parcel. None qualifies as regular work for title.
export function paidWork(day: Day) {
  let paid = (day.shift?.orders.receipts.length ?? 0) + (day.shift?.recovery?.stops ?? 0)
  for (const job of day.jobs) if (job.paid) paid++
  return paid
}

// Older summers had two more calls on the drive and a conversation on
// the pier. Keep the player's other replies, including Kit's flight callback.
function restoreOpening(day: Day) {
  const opening = day.shift?.firstWeek
  const a = day.arrival
  if (a?.stage === 'road' && a.line > 1 &&
      (!opening || (Array.isArray(opening.seen) && opening.seen.some(id => String(id) === 'coffee'))))
    a.line = a.line < 4 ? 1 : 2
  if (!opening) return
  // A writer may have retired a conversation or removed the current turn.
  if (Array.isArray(opening.seen)) opening.seen = opening.seen.filter(validScene)
  if (Array.isArray(opening.answered)) opening.answered = opening.answered.filter(id =>
    validScene(id) && conversation(id).lines.some(l => l.rule === 'reply'))
  const t = opening.turn
  if (t && (!validScene(t.scene) || !conversation(t.scene).lines[t.index])) {
    if (a && day.until === t.until) {
      day.notice = ''
      day.until = 0
    }
    delete opening.turn
  }
}

export function validShift(day: Day) {
  const { shift, morning } = day
  if (!shift || !morning.season) return !shift && !morning.season
  if (shift.favors) shift.favors = readFavors(shift.favors, morning.season.town?.gifts)
  if (!['proof', 'batch', 'rack', 'boxes', 'crate'].includes(shift.favor ?? '')) delete shift.favor
  if (shift.roughFlight !== true) delete shift.roughFlight
  if ('tents' in shift && shift.tents === true) shift.fernView = true
  if (!validArrival(day)) return false
  restoreOpening(day)
  if (shift.firstWeek !== undefined && (!shift.firstWeek || !validExchanges(shift.firstWeek)))
    delete shift.firstWeek
  const watch = shift.skywatch
  if (watch !== undefined && (!watch || morning.number !== 55 || day.dusk === null ||
      !Number.isFinite(watch.start) || !Number.isFinite(watch.next) || watch.next < watch.start || watch.next > watch.start + 20))
    delete shift.skywatch
  if (!shift.skywatch && shift.firstWeek?.turn?.scene === 'wish') delete shift.firstWeek.turn
  if (shift.sanding !== undefined && (!supperTonight(morning) || !shift.firstWeek?.answered.includes('supper') ||
      (shift.sanding !== 'done' && !Number.isFinite(shift.sanding)))) delete shift.sanding
  const bread = shift.bread
  if (bread !== undefined && (!bread || morning.number !== 43 || !count(bread.stop, breadStops.length) ||
      (bread.paused !== undefined && bread.paused !== true))) delete shift.bread
  const wedding = shift.ceremony
  if (wedding && (morning.number !== 42 || !count(wedding.line, lastLine))) delete shift.ceremony
  if (wedding && (wedding.line !== lastLine || !Number.isFinite(wedding.cameraAt))) delete wedding.cameraAt
  if (wedding?.photo && (wedding.line !== lastLine || !validPortrait(wedding.photo))) delete wedding.photo
  if (wedding && (!wedding.photo || wedding.mingling !== true)) delete wedding.mingling
  if (shift.eddie !== undefined && !validEddie(shift.eddie)) delete shift.eddie
  if (!shift.eddie && morning.season.keepsakes?.eddie) shift.eddie = morning.season.keepsakes.eddie
  if (!validVisit(shift.mina)) delete shift.mina
  if (!shift.mina && morning.season.keepsakes?.mina) shift.mina = morning.season.keepsakes.mina
  if (shift.cabin && !validCabin(shift.cabin)) delete shift.cabin
  if (!shift.cabin && morning.season.cabin) shift.cabin = { ...morning.season.cabin }
  if (shift.landmarks !== true) delete shift.landmarks
  const { orders: b, recovery, service, alarm, final } = shift
  const shot = shift.birthday
  if (shift.beach && !beach(shift.beach)) delete shift.beach
  if (shot && (!print(shot) || shot.id !== 'dam' || ![shot.x, shot.y, shot.z, shot.tilt, shot.yaw].every(Number.isFinite) ||
    Math.abs(shot.x) > 2000 || Math.abs(shot.y) > 2000 || shot.z < 0 || shot.z > 200)) delete shift.birthday
  if (shift.reported !== undefined && (morning.number !== 33 || shift.reported !== markerIndex(morning.season.seed))) delete shift.reported
  if (!b || !b.camera || !count(b.ticks, closing * 60) || !count(b.camera.brief, briefs.length - 1) ||
      !Array.isArray(b.prints) || b.prints.length > 3 || !Array.isArray(b.receipts) || !Array.isArray(b.retired) ||
      !Number.isFinite(b.camera.steady) || !Number.isFinite(b.camera.quality) ||
      !count(b.racks, 2) || rackNumber(b) > 2 || !count(shift.fuelAdvance ?? 0, tabLimit - morning.season.tab)) return false
  const ids = briefs[b.camera.brief].shots
  if (b.prints.some((p, i) => !print(p) || p.id !== ids[i]) || (b.proof && !print(b.proof)) ||
      (b.approach && (!print(b.approach) || b.approach.id !== 'approach')) ||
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
        !(b.practice === 'approach' ? b.approach : b.practice ? b.proof : b.prints.length))) ||
      (!b.practice && (b.active === 'photos' && b.prints.length >= 2 || b.active === 'angle' && b.prints.length !== 2))) return false

  const plan = morning.season.plan
  if (plan && (plan.page !== shift.page || plan.jobs.length !== day.jobs.length || !!plan.part !== !!service ||
      plan.jobs.some((row, i) => {
        const j = day.jobs[i]
        if (!j || typeof row === 'string' || row.id !== j.id || row.priority !== j.priority) return true
        if (j.firstPier !== -1 && j.firstPier !== 1) delete j.firstPier
        if (j.terms?.pass !== 'smoke' || !j.visits || !Number.isFinite(j.smokeMarked) || j.smokeMarked! < 0)
          delete j.smokeMarked
        if (!j.paid || !j.terms?.eitherBank || (j.breakfastBank !== 'north' && j.breakfastBank !== 'south')) delete j.breakfastBank
        const line = j.terms?.line
        if (line && (!count(j.visits, line === 'patrol' ? inspections.length : line === 'marker' ? 2 : 1) ||
            !Number.isFinite(j.dwell) || j.dwell < 0 || j.dwell > 6)) return true
        if (row.community !== j.community || row.referral !== j.referral ||
            !count(j.agreed ?? -1) || !count(j.premium ?? 0, j.agreed) || !count(j.holiday ?? 0, j.agreed)) return true
        if (j.tour) return !matchesTour(morning.season!, row, j)
        return row.agreed !== j.agreed || row.premium !== j.premium || (row.holiday ?? 0) !== (j.holiday ?? 0) ||
          JSON.stringify(row.terms) !== JSON.stringify(j.terms)
      }))) return false
  if (recovery && (!count(recovery.stops, 4) || !count(recovery.total, 21600))) return false
  if (!count(shift.savedJobs ?? -1, paidWork(day))) delete shift.savedJobs
  if (service && (!['collect', 'return', 'fitting', 'ready'].includes(service.stage) ||
      (service.stage === 'fitting' && !Number.isFinite(service.since)))) return false
  if (alarm && (!Number.isFinite(alarm.time) || typeof alarm.clock !== 'string')) return false
  const winter = shift.winter
  if (winter !== undefined && (!winter || !final || !['stay', 'north'].includes(winter.choice) ||
      (winter.arrived !== undefined && winter.arrived !== true))) delete shift.winter
  if (shift.winterReplies !== undefined && (!final || !count(shift.winterReplies, shift.winter ? 4 : 1))) delete shift.winterReplies
  if (final && (morning.number !== seasonLength || !validSeason(final, seasonLength + Number(!!final.owned)) ||
      final.receipt?.day !== seasonLength || !validSummerPlan(final))) return false
  const earned = day.jobs.reduce((sum, j) => sum + (j.paid ? j.received ?? 0 : 0), 0)
    + b.receipts.reduce((sum, r) => sum + r.cents, 0) + (recovery?.total ?? 0)
  return count(earned) && earned === day.earnings
}
