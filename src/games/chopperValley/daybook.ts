import dialogue from './gameDialogue.ts'
import { movedIn } from './home.ts'
import type { Call, StoryDay } from './story/schema.ts'
import { acknowledgement } from './summerDispatch.ts'
import { ease } from './gait.ts'
import { liveryBonus } from './livery.ts'

// Money is kept in cents. The opening balance belongs to the morning,
// while the fuel meter and the receipts belong to this attempt at the day.
export type ParkedAircraft = { x: number; y: number; z: number; yaw: number; fuel: number }
export type Morning = {
  number: number
  balance: number
  season?: import('./season.ts').Summer
  memories?: import('./conversation.ts').Memories
  aircraft: ParkedAircraft
  pickup?: { x: number; y: number; z: number; c: number; s: number; slope: number; grade: number }
  // Where the evening before day 1 picks up, and what the pilot already
  // showed they could do in it.
  arriving?: 'road' | 'flight'
  learned?: Day['firstSteps']
}

export type Booking = {
  id: import('./jobs.ts').JobId
  // Only unaccepted work has an offer. Older saves already have live
  // bookings and must keep their passengers, freight and progress.
  offer?: 'board' | 'standby' | 'radio'
  call?: Call
  priority?: 'outing' | 'duty' | 'rescue'
  holiday?: number
  // The visitor fee is posted with the fare, but other bonuses use the
  // original quote. Locally funded trips never charge a passenger.
  premium?: number
  referral?: 'card' | 'breakfast'
  community?: 'timber' | 'market' | 'return'
  tour?: 'alternative' | 'private' | 'map' | 'breakfast'
  overnight?: boolean
  closed?: 'declined' | 'cancelled' | 'unneeded'
  discount?: number
  agreed?: number
  // Only retained on a live shift when its route, client or gear changed.
  terms?: import('./story/schema.ts').Mission
  // Saved names also used by the story triggers. "paid" means the job is
  // complete and "received" is the fare on tonight’s statement.
  paid: boolean
  received?: number
  // How the pilot found the way: with the route drawn, or by landmarks
  // for every leg in the air. The customer's tip is part of received.
  guide?: 'route' | 'landmarks'
  clue?: { place: string; until: number }
  viewCall?: { visit: number; until: number; drift: number; side?: 'left' | 'right' | 'behind' | 'ahead' }
  tip?: number
  // What a freshly painted machine added to the fare, also in received.
  polish?: number
  // What visitors added for a smooth ride, also in received, and whether
  // Pepper came along for it.
  thanks?: number
  pepper?: true
  aboard: boolean
  transport?: import('./story/schema.ts').Transport
  visits: number
  firstPier?: -1 | 1
  smokeMarked?: number
  breakfastBank?: 'north' | 'south'
  dwell: number
  rescue?: import('./rescue.ts').Rescue
}

export const fines = {
  town: { title: 'Town landing', cents: 8500 },
  road: { title: 'Road blocked', cents: 6500 },
}
export type Violation = keyof typeof fines
export const cleanDayBonus = 1500
export const workShare = 7_500
export const firstFlightFee = 10_000
export const contactBreak = 1.5
export const flightRecord = () => ({
  counts: { town: 0, road: 0 },
  total: 0,
  homeTicks: undefined as Record<string, number> | undefined,
  landingContact: undefined as number | undefined,
  roadSince: undefined as number | undefined,
  advisory: '',
})

export const repairCosts = {
  'Hard landing': 2000,
  'Rotor strike': 6500,
  'Tail strike': 4500,
  'Tree contact': 3000,
  'Obstacle strike': 3000,
  'Vehicle strike': 3000,
  'Edge strike': 3000,
  'Water contact': 3500,
}
export type Damage = keyof typeof repairCosts

export type Day = {
  record: ReturnType<typeof flightRecord>
  shift?: import('./season.ts').Shift
  arrival?: import('./arrivalGuide.ts').Arrival
  firstSteps?: { walked: number; outdoors: number; ran: boolean; jumped: boolean; airborne?: number }
  repairs?: {
    counts: Partial<Record<Damage, number>>
    total: number
    lastContact: number
    lastKind: Damage
    notice: string
    until: number
  }
  morning: Morning
  jobs: Booking[]
  selected: number
  // Keep the previous live booking when focusing a third. As with
  // selected, -1 points to an active extra order or road manifest.
  alternate?: number
  // Once two bookings are pinned, the surviving booking keeps its
  // letter when the other is replaced, delivered or interrupted.
  slot?: 'A' | 'B'
  updates?: MissionUpdate[]
  // A passenger can accept before the pilot has parked within walking range.
  invitation?: { id: string; retry: number }
  // Day one keeps Bo off the radio until Ken has driven out of the bay.
  hydroDeparture?: number | 'blocked'
  radioAt?: number
  checkedIn?: number
  transmission?: string
  earnings: number
  litres: number
  engineTicks: number
  finished: number | null
  // A pre-dawn call holds the night until the patient reaches Sal.
  // Keep dusk free for the normal end of this working day.
  dawn?: number | null
  dusk: number | null
  dream: boolean
  notice: string
  until: number
}

export const rent = 4200
export const cabinRent = (day: Day) => movedIn(day) ? 0 : rent
export const food = 1800
export const litrePrice = 180
export const serviceBase = 1200
export const servicePerMinute = 600
export const recoveryFee = 12000
const dawnDuration = 40
export const duskDuration = 26
// Slow enough to fly home into, down in the last of the light.
export const firstDusk = 170
export const lightLevel = 0.32
export const wakeTime = 2.15

export type Assignment = Booking['id'] | Pick<Booking,'id'|'terms'|'offer'|'call'|'agreed'|'priority'|'holiday'|'overnight'|'premium'|'referral'|'community'>

export const standbyMessage = 'Kit · ' + dialogue.incidental.kitStandby
export const pending = (job: Booking) => !job.paid && !job.closed
export function tracking(day: Day, index: number) {
  if (index === -1) return !!day.shift?.orders.active || (day.shift?.recovery?.stops ?? 4) < 4
  const job = day.jobs[index]
  return !!job && !job.offer && pending(job)
}

export function otherBooking(day: Day) {
  const { selected, alternate } = day
  if (alternate !== undefined && alternate !== selected && tracking(day, alternate)) return alternate
  // Also supports days saved before a second slot was recorded.
  const next = day.jobs.findIndex((job, i) => i !== selected && !job.offer && pending(job))
  if (next >= 0) return next
  if (selected !== -1 && tracking(day, -1)) return -1
}

export function pins(day: Day) {
  const { selected } = day
  if (!tracking(day, selected)) return
  const other = otherBooking(day)
  if (other === undefined) return
  const first = day.slot ? day.slot === 'A' : other === -1 || (selected !== -1 && selected < other)
  return first ? [selected, other] : [other, selected]
}

export function focusJob(day: Day, index: number) {
  if (day.selected === index) return
  if (tracking(day, day.selected)) day.alternate = day.selected
  const prior = day.slot
  day.selected = index
  if (day.alternate === index) delete day.alternate
  if (!tracking(day, index)) delete day.slot
  else if (prior) day.slot = prior === 'A' ? 'B' : 'A'
  else {
    const pair = pins(day)
    if (pair) day.slot = pair[0] === index ? 'A' : 'B'
  }
}

export function resumeJob(day: Day) {
  if (!tracking(day, day.selected)) focusJob(day, otherBooking(day) ?? -1)
  if (!tracking(day, day.selected)) delete day.slot
}

export const activeCall = (day: Day) =>
  day.shift && day.jobs.find(j => j.priority === 'rescue' && pending(j) && j.offer !== 'standby')
export const dayClear = (day: Day) => day.jobs.every(j => !pending(j) || (j.overnight && j.offer === 'standby'))
export const offDuty = (day: Day) => day.dusk !== null && (!day.shift || day.finished != null)
export const quote = (job: Booking, full: number) => full - (job.discount ?? 0)

export function assignments({ jobs, calls = [] }: StoryDay): Assignment[] {
  return [
    ...jobs.map(id => ({ id, offer: 'board' as const })),
    ...calls.map(call => ({ id: call.id, call, offer: 'standby' as const })),
  ]
}

// The latest transmission gets first focus. Keep every other unanswered
// call ahead of the morning jobs, without reordering the saved roster.
export function boardJobs(day: Day) {
  const priority = (job: Booking) => job.offer === 'radio' ? (job.id === day.transmission ? 2 : 1) : 0
  return day.jobs.filter(job => job.offer !== 'standby' && job.closed !== 'unneeded').sort((a, b) => priority(b) - priority(a))
}

export function openDay(morning: Morning, bookings: Assignment[], dream = false): Day {
  const jobs: Booking[] = bookings.map(item => ({
    id: typeof item === 'string' ? item : item.id,
    ...(typeof item !== 'string' && item.terms && { terms: item.terms }),
    ...(typeof item !== 'string' && item.offer && { offer: item.offer }),
    ...(typeof item !== 'string' && item.call && { call: item.call }),
    ...(typeof item !== 'string' && item.priority && { priority: item.priority }),
    ...(typeof item !== 'string' && item.holiday && { holiday: item.holiday }),
    ...(typeof item !== 'string' && item.premium && { premium: item.premium }),
    ...(typeof item !== 'string' && item.referral && { referral: item.referral }),
    ...(typeof item !== 'string' && item.community && { community: item.community }),
    ...(typeof item !== 'string' && item.overnight && { overnight: true }),
    ...(typeof item !== 'string' && item.agreed !== undefined && { agreed: item.agreed }),
    paid: false, aboard: false, visits: 0, dwell: 0,
  }))
  return {
    record: flightRecord(),
    ...(morning.number === 1 && { firstSteps: { walked: 0, outdoors: 0, ran: false, jumped: false, ...morning.learned } }),
    morning,
    jobs,
    selected: jobs.findIndex(job => !job.offer),
    earnings: 0,
    litres: 0,
    engineTicks: 0,
    finished: null,
    dusk: null,
    dream,
    notice: '',
    until: 0,
  }
}

// The clock starts once, at the first check of the board. Each call is
// independent, even if several arrive together. A pilot can finish the
// current trip before answering without losing the selected route.
export function checkBoard(day: Day, now: number) {
  day.checkedIn ??= now
  dispatchCalls(day, now)
}

export function acceptOffer(day: Day, job: Booking, now: number) {
  if (!job.offer || !pending(job) || job.offer === 'standby') return false
  delete job.offer
  dispatchCalls(day, now)
  return true
}

export function updateRadio(day: Day, now: number) {
  if (day.radioAt !== undefined && now >= day.radioAt) dispatchCalls(day, now)
}

export function dispatchCalls(day: Day, now: number) {
  let next = Infinity
  for (const job of day.jobs) {
    if (job.offer !== 'standby' || job.overnight || job.closed) continue
    if (job.id === 'spare-seat' && typeof day.hydroDeparture === 'number') continue
    const call = job.call
    let at = Infinity
    if (!call) {
      // A save from the first dispatch board already has a deadline.
      if (day.jobs.some(j => j.paid)) at = now
      else if (day.radioAt !== undefined) at = day.radioAt
      else if (day.checkedIn !== undefined) at = day.checkedIn + (day.jobs.length === 1 ? 0 : 45)
    } else {
      if ('after' in call) {
        const earlier = day.jobs.find(j => j.id === call.after)
        if (earlier && (call.when === 'accepted' ? !earlier.offer : earlier.paid)) at = now
      }
      if (day.checkedIn !== undefined) {
        if (call.when === 'check-in') at = now
        if ('seconds' in call) at = Math.min(at, day.checkedIn + call.seconds)
      }
    }
    if (at <= now) {
      job.offer = 'radio'
      day.transmission = job.id
    } else next = Math.min(next, at)
  }
  day.radioAt = Number.isFinite(next) ? next : undefined
}

export const fuelBill = (day: Day) => Math.round(day.litres * litrePrice)
export const service = (day: Day) => serviceBase + Math.round((day.engineTicks * servicePerMinute) / 3600)
export const maintenance = (day: Day) => service(day) + (day.repairs?.total ?? 0)
// No cash changes hands until the day closes. Fuel drawn against the
// opening balance still counts towards the pump limit on later visits.
export const balance = (day: Day) => day.shift?.final?.receipt?.cash ?? day.morning.balance
export const fuelBudget = (day: Day) => Math.max(0, day.morning.balance - fuelBill(day))
export const costsDue = (day: Day, recover = false) =>
  cabinRent(day) + food + maintenance(day) + fuelBill(day) + day.record.total + (day.shift?.towing ?? 0) + (recover ? recoveryFee : 0)
const countsForBonus = (j: Booking) => j.community || j.paid || j.closed === 'unneeded' || j.overnight
export const bonus = (day: Day) => day.finished !== null && !day.record.total &&
  (!day.shift || (regularWork(day) && day.jobs.every(countsForBonus))) ? cleanDayBonus : 0

// Show only the money that passing on this booking would rule out.
// A spare seat is a favour. Declining it leaves the clean day intact.
export function declineCost(day: Day, job: Booking) {
  if (job.community) return { share: 0, bonus: 0 }
  const last = day.jobs.every(j => j === job || j.closed || j.community)
  const clean = !job.terms?.hitch && !day.record.total && day.jobs.every(j => pending(j) || countsForBonus(j))
  return { share: last ? workShare : 0, bonus: clean ? cleanDayBonus : 0 }
}

export const regularWork = (day: Day) => day.jobs.some(j => j.paid && !j.community)
// Dispatch pays once per worked day. Only the portion that cannot go
// toward the aircraft is cash, including on the last partial payment.
export function workPay(day: Day) {
  const s = day.morning.season
  return s && regularWork(day) ? Math.max(0, workShare - s.owing) : 0
}
export const checkFlight = (day: Day) => day.morning.season && day.morning.number === 1 &&
  day.jobs.some(j => j.id === 'spare-seat' && j.paid && j.transport === 'helicopter') ? firstFlightFee : 0
export const earnedToday = (day: Day) => day.earnings + bonus(day) + workPay(day) + checkFlight(day)
export const takeHome = (day: Day, recover = false) =>
  day.morning.balance + earnedToday(day) - costsDue(day, recover)

export function money(cents: number, exact = false) {
  const amount = (Math.abs(cents) / 100).toFixed(exact || cents % 100 ? 2 : 0)
  return (cents < 0 ? '−$' : '$') + (amount.length > 3 ? amount.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : amount)
}

export function sunlightLost(day: Day, now: number) {
  // Hold late afternoon for the entire trip home. The last receipt and
  // the landing are distinct events, even if the job ends at Riverside.
  const warm = day.arrival ? 0.24 : day.finished == null ? 0 : 0.24 * Math.min(1, Math.max(0, (now - day.finished) / 14))
  if (day.dawn === null) return 1
  if (day.dawn !== undefined && day.dusk === null) return Math.max(warm, 1 - Math.max(0, now - day.dawn) / dawnDuration)
  if (day.dusk === null) return warm
  const t = Math.min(1, Math.max(0, (now - day.dusk) / (day.arrival ? firstDusk : day.shift ? 90 : duskDuration)))
  return warm + (1 - warm) * t
}

export function afterDark(day: Day, now: number) {
  return ease(sunlightLost(day, now)) > lightLevel
}

export function isNight(f: import('./flight.ts').Flight) {
  return f.day ? afterDark(f.day, f.time) : f.fullMoon
}

export function dailyPeriod(day?: Day) {
  if (day && day.dusk !== null) return 'evening'
  return day?.jobs.some(job => job.paid) ? 'afternoon' : 'morning'
}

export function phaseOfDay(day: Day, now: number) {
  if (day.dawn === null) return 'Night'
  if (day.dawn !== undefined && now - day.dawn < dawnDuration && day.dusk === null) return 'Dawn'
  if (day.dusk === null) return dailyPeriod(day) === 'afternoon' ? 'Afternoon' : 'Morning'
  return sunlightLost(day, now) < 1 ? 'Dusk' : 'Night'
}

export function notify(day: Day, now: number, message: string) {
  day.notice = message
  day.until = now + 5
}

export type MissionUpdate = { slot: 'A' | 'B'; message: string; until: number; paid: boolean }

// Capture the letter before settlement chooses the next route. Two
// parties can finish on the same landing. Preserve both receipts and
// leave the general safety / repair notices alone.
export function missionUpdate(day: Day, index: number, now: number, message: string, paid = false) {
  const pair = pins(day)
  const slot = pair?.[0] === index ? 'A' : pair?.[1] === index ? 'B' : day.selected === index ? day.slot : undefined
  if (!slot) return notify(day, now, message)
  const recent = day.updates?.filter(note => note.until > now && (note.paid || note.slot !== slot)) ?? []
  day.updates = [...recent.slice(-1), { slot, message, until: now + 4, paid }]
}

// A landing can also trigger a fine or complete a booking. Keep both
// messages on the existing strip with their own expiry times.
export function currentNotice(day: Day, now: number) {
  const message = day.until > now ? day.notice : ''
  const bill = day.repairs
  if (!bill || bill.until <= now) return message
  return message ? message + '\n' + bill.notice : bill.notice
}

export function recordDamage(day: Day, now: number, kind: Damage, sameContact = false) {
  // A scrape can move from the skids to the blades and keep triggering
  // contacts every tick. Allow the pickup's recoil to settle as well.
  // Keep only the costliest hit until 1.5 seconds clear of contact.
  const bill = day.repairs
  const continuing = bill && (sameContact || now - bill.lastContact < contactBreak)
  const counts = bill?.counts ?? {}
  let total = bill?.total ?? 0
  if (continuing) {
    bill.lastContact = now
    const previous = bill.lastKind
    if (repairCosts[previous] >= repairCosts[kind]) return
    const count = counts[previous]!
    if (count > 1) counts[previous] = count - 1
    else delete counts[previous]
    total -= repairCosts[previous]
  }
  counts[kind] = (counts[kind] ?? 0) + 1
  day.repairs = {
    counts,
    total: total + repairCosts[kind],
    lastKind: kind,
    lastContact: now,
    notice: kind + ' · Repairs needed' + (kind === 'Hard landing' ? ' · ' + money(repairCosts[kind]) : ''),
    until: now + 5,
  }
}

// Customers notice a pilot who doesn't need the chart. A trip by road
// or one leg with the route drawn is still paid at the ordinary fare.
export const localRate = 0.15
export const localTip = (job: Booking, cents: number) =>
  job.guide === 'landmarks' && job.transport !== 'truck' ? Math.round(cents * localRate / 100) * 100 : 0

export function settle(day: Day, job: Booking, cents: number, now: number, title: string, tipRate = 0) {
  if (!pending(job) || job.offer) return
  cents = job.community ? 0 : quote(job, cents)
  // Every extra works from the fare, so none compounds another.
  const base = Math.max(0, cents - (job.premium ?? 0))
  const tip = localTip(job, base), polish = liveryBonus(day, job, base), thanks = Math.round(base * tipRate / 100) * 100
  if (tip) job.tip = tip
  if (polish) job.polish = polish
  if (thanks) job.thanks = thanks
  cents += tip + polish + thanks
  const thanksLine = acknowledgement(job, day.morning.season && day.morning.number, day.shift?.firstWeek?.seen) ??
    (job.id === 'relay' && typeof day.hydroDeparture === 'number' ? 'Ken · ' + dialogue.incidental.kenRelay : undefined)
  missionUpdate(day, day.jobs.indexOf(job), now, (thanksLine ?? title + ' · Complete') +
    (tip ? ' · Local knowledge +' + money(tip) : '') + (polish ? ' · Fresh paint +' + money(polish) : '') +
    (thanks ? ' · Tip +' + money(thanks) : ''), true)
  if (day.dawn === null && job.id === 'lost') day.dawn = now
  job.paid = true
  job.received = cents
  day.earnings += cents
  dispatchCalls(day, now)
  if (dayClear(day)) {
    day.finished = now
    // A paid order or a manifest can outlast the scheduled work.
    if (!tracking(day, -1)) {
      delete day.slot
      return
    }
  }
  if (day.jobs[day.selected] === job) resumeJob(day)
}
