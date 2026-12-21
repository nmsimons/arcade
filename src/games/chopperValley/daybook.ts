// Money is kept in cents. The opening balance belongs to the morning,
// while the fuel meter and the receipts belong to this attempt at the day.
export type ParkedAircraft = { x: number; y: number; z: number; yaw: number; fuel: number }
export type Morning = {
  number: number
  balance: number
  aircraft: ParkedAircraft
  pickup?: { x: number; y: number; z: number; c: number; s: number; slope: number; grade: number }
}

export type Booking = {
  id: import('./jobs.ts').JobId
  paid: boolean
  aboard: boolean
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
export const flightRecord = () => ({
  counts: { town: 0, road: 0, noise: 0, night: 0 },
  total: 0,
  lowTicks: 0,
  lastComplaint: null as number | null,
  advisory: '',
})

export type Day = {
  record: ReturnType<typeof flightRecord>
  morning: Morning
  jobs: Booking[]
  selected: number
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

export function openDay(morning: Morning, bookings: Booking['id'][], dream = false): Day {
  return {
    record: flightRecord(),
    morning,
    jobs: bookings.map((id) => ({ id, paid: false, aboard: false, visits: 0, dwell: 0 })),
    selected: 0,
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

export const fuelBill = (day: Day) => Math.round(day.litres * litrePrice)
export const maintenance = (day: Day) => serviceBase + Math.round((day.engineTicks * servicePerMinute) / 3600)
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

export function phaseOfDay(day: Day, now: number) {
  if (day.dusk === null) return day.jobs.some((job) => job.paid) ? 'Afternoon' : 'Morning'
  return sunlightLost(day, now) < 1 ? 'Dusk' : 'Night'
}

export function notify(day: Day, now: number, message: string) {
  day.notice = message
  day.until = now + 5
}

export function settle(day: Day, job: Booking, cents: number, now: number, title: string) {
  if (job.paid) return
  job.paid = true
  day.earnings += cents
  const next = day.jobs.findIndex((j) => !j.paid)
  if (next < 0) day.finished = now
  else day.selected = next
  notify(day, now, title + '  ·  +' + money(cents))
}
