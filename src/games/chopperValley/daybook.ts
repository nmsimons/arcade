import type { Call, StoryDay } from './story/schema.ts'

// Money is kept in cents. The opening balance belongs to the morning,
// while the fuel meter and the receipts belong to this attempt at the day.
export type ParkedAircraft = { x: number; y: number; z: number; yaw: number; fuel: number }
export type Morning = {
  number: number
  balance: number
  memories?: import('./conversation.ts').Memories
  aircraft: ParkedAircraft
  pickup?: { x: number; y: number; z: number; c: number; s: number; slope: number; grade: number }
}

export type Booking = {
  id: import('./jobs.ts').JobId
  // Only unaccepted work has an offer. Older saves already have live
  // bookings and must keep their passengers, freight and progress.
  offer?: 'board' | 'standby' | 'radio'
  call?: Call
  agreed?: number
  // Only retained on a live shift when its route, client or gear changed.
  terms?: import('./story/schema.ts').Mission
  paid: boolean
  received?: number
  aboard: boolean
  transport?: import('./story/schema.ts').Transport
  visits: number
  dwell: number
  rescue?: import('./rescue.ts').Rescue
}

export const fines = {
  town: { title: 'Town landing', cents: 8500 },
  road: { title: 'Road blocked', cents: 6500 },
  noise: { title: 'Noise complaint', cents: 3500 },
  night: { title: 'Night complaint', cents: 7000 },
}
export type Violation = keyof typeof fines
export const cleanDayBonus = 1500
export const contactBreak = 1.5
export const flightRecord = () => ({
  counts: { town: 0, road: 0, noise: 0, night: 0 },
  total: 0,
  lowTicks: 0,
  homeTicks: undefined as Record<string, number> | undefined,
  lastComplaint: null as number | null,
  landingContact: undefined as number | undefined,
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
  // A passenger can accept before the pilot has parked within walking range.
  invitation?: { id: string; retry: number }
  radioAt?: number
  checkedIn?: number
  transmission?: string
  earnings: number
  litres: number
  engineTicks: number
  finished: number | null
  dusk: number | null
  dream: boolean
  notice: string
  until: number
}

export const rent = 4200
export const food = 1800
export const litrePrice = 180
export const serviceBase = 1200
export const servicePerMinute = 600
export const recoveryFee = 12000
export const duskDuration = 26
export const wakeTime = 2.15

export type Assignment = Booking['id'] | Pick<Booking,'id'|'terms'|'offer'|'call'|'agreed'>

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
  return day.jobs.filter(job => job.offer !== 'standby').sort((a, b) => priority(b) - priority(a))
}

export function openDay(morning: Morning, bookings: Assignment[], dream = false): Day {
  const jobs: Booking[] = bookings.map(item => ({
    id: typeof item === 'string' ? item : item.id,
    ...(typeof item !== 'string' && item.terms && { terms: item.terms }),
    ...(typeof item !== 'string' && item.offer && { offer: item.offer }),
    ...(typeof item !== 'string' && item.call && { call: item.call }),
    ...(typeof item !== 'string' && item.agreed !== undefined && { agreed: item.agreed }),
    paid: false, aboard: false, visits: 0, dwell: 0,
  }))
  return {
    record: flightRecord(),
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
  if (!job.offer || job.paid || job.offer === 'standby') return false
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
    if (job.offer !== 'standby') continue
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
export const costsDue = (day: Day) => rent + food + maintenance(day)
export const balance = (day: Day) => day.morning.balance + day.earnings - fuelBill(day) - day.record.total
export const bonus = (day: Day) => day.finished !== null && !day.record.total ? cleanDayBonus : 0
export const takeHome = (day: Day, recover = false) =>
  balance(day) + bonus(day) - costsDue(day) - (recover ? recoveryFee : 0)

export function money(cents: number, exact = false) {
  return (cents < 0 ? '−$' : '$') + (Math.abs(cents) / 100).toFixed(exact || cents % 100 ? 2 : 0)
}

export function sunlightLost(day: Day, now: number) {
  // Hold late afternoon for the entire trip home. The last receipt and
  // the landing are distinct events, even if the job ends at Riverside.
  const warm = day.finished == null ? 0 : 0.24 * Math.min(1, Math.max(0, (now - day.finished) / 14))
  if (day.dusk === null) return warm
  const t = Math.min(1, Math.max(0, (now - day.dusk) / duskDuration))
  return warm + (1 - warm) * t
}

export function dailyPeriod(day?: Day) {
  if (day && day.dusk !== null) return 'evening'
  return day?.jobs.some(job => job.paid) ? 'afternoon' : 'morning'
}

export function phaseOfDay(day: Day, now: number) {
  if (day.dusk === null) return dailyPeriod(day) === 'afternoon' ? 'Afternoon' : 'Morning'
  return sunlightLost(day, now) < 1 ? 'Dusk' : 'Night'
}

export function notify(day: Day, now: number, message: string) {
  day.notice = message
  day.until = now + 5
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
  const cost = money(repairCosts[kind])
  day.repairs = {
    counts,
    total: total + repairCosts[kind],
    lastKind: kind,
    lastContact: now,
    notice: kind + ' · ' + (continuing ? 'Tonight’s repair is now ' + cost : cost + ' repair due tonight'),
    until: now + 5,
  }
}

export function settle(day: Day, job: Booking, cents: number, now: number, title: string) {
  if (job.paid || job.offer) return
  job.paid = true
  job.received = cents
  day.earnings += cents
  dispatchCalls(day, now)
  if (day.jobs.every(j => j.paid)) day.finished = now
  else if (day.jobs[day.selected] === job) day.selected = day.jobs.findIndex(j => !j.offer && !j.paid)
  notify(day, now, title + '  ·  +' + money(cents))
}
