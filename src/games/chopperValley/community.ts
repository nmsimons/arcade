import type { Day } from './daybook.ts'
import type { Summer } from './season.ts'
import { seasonLength } from './summerCalendar.ts'
import { cleanFlying, newReviews, nextGift, reputation, type Gift, type Review } from './reputation.ts'

export const projects = {
  maps: { name: 'Waterproof maps', partner: 'Martin', price: 90000,
    offer: 'I can cover the paper copies. Preorder a box for your passengers and we can print the whole run on waterproof stock.',
    effect: 'Chart insert and a new sightseeing route. Deliver the boxes or let the van take them.' },
  oven: { name: 'Second oven', partner: 'June', price: 280000,
    offer: 'If you book the breakfasts ahead, I can get the oven. Then nobody has to tell the night crew they’re out of rolls.',
    effect: 'Breakfast flights from Town green. Bring the crate from Receiving or leave it for the van.' },
  shelter: { name: 'Timber for the shelter', partner: 'Leon', price: 240000,
    offer: 'Lucia’s got the site, I’ve got the crew. Order the timber and we can put a roof over that picnic table.',
    effect: 'A dry spot at Canyon camp. If Dispatch has room you can fly the timber in. Otherwise Leon will take it by road.' },
  lodge: { name: 'Winter bunkhouse', partner: 'Lucia', price: 320000,
    offer: 'We could keep the camp open in winter. Book the first beds for the crews and I can finish the walls.',
    effect: 'Overnight crew charters in winter, with a guaranteed flight home.' },
  trip: { name: 'Market day', partner: 'Kit', price: 60000,
    offer: 'Miho and Ken have groceries ready in town. Can you cover a round trip?',
    effect: 'One trip from Lake shore to Town green and back. No passenger fare.' },
  month: { name: 'Four market days', partner: 'Kit', price: 240000,
    offer: 'Nina’s got a list for next week. Want to keep a spot on the schedule?',
    effect: 'Four round trips, at least a week apart. No automatic renewal.' },
} as const
export type Project = keyof typeof projects
export type Build = Exclude<Project, 'trip' | 'month'>
export const builds: Build[] = ['maps', 'oven', 'shelter', 'lodge']
export type Shore = 'Lake shore' | 'South cove'
export type Favor = 'proof' | 'batch' | 'rack' | 'boxes' | 'crate'
export type Favors = {
  map?: 'proof' | 'corrected'
  rolls?: 'packed' | 'delivered'
  sample?: true
  boxes?: 'loaded' | 'hotel' | 'delivered'
  crate?: 'loaded' | 'delivered'
  displayed?: Gift[]
}
export type Town = {
  clean: number
  reviews: Review[]
  posted: Record<string, number>
  pepper?: true
  gifts: Partial<Record<Gift, number>>
  work: Favors
  referred: number
  breakfasts: number
  builds: Partial<Record<Build, { ordered: number; opened?: number }>>
  crew?: number
  lastCrew?: number
  lastMarket?: number
  market?: { shore: Shore; remaining: number; earliest: number }
  trips: number
  invested: number
}

export const favors = (day: Day): Favors => ({ ...day.morning.season?.town?.work, ...day.shift?.favors })
export function opened(s: Summer | undefined, id: Build) {
  return !!s?.town?.builds[id]?.opened
}

export function projectOptions(day: Day): Project[] {
  const s = day.morning.season!, t = s.town, w = favors(day)
  const options: Project[] = []
  if (w.map === 'corrected' && !t?.builds.maps) options.push('maps')
  if (w.rolls === 'delivered' && !t?.builds.oven) options.push('oven')
  if (reputation(s) >= 50 && w.sample && !t?.builds.shelter) options.push('shelter')
  if (opened(s, 'shelter') && !t?.builds.lodge) options.push('lodge')
  if (day.morning.number > seasonLength && !t?.market && builds.some(id => opened(s, id))) {
    options.push('trip')
    if (t?.trips) options.push('month')
  }
  return options
}

export function projectDone(day: Day, id: Build) {
  if (id === 'maps') return favors(day).boxes === 'delivered'
  if (id === 'oven') return favors(day).crate === 'delivered'
  if (id === 'shelter') return day.jobs.some(j => j.community === 'timber' && j.paid)
  return false
}

// Keep the weekly interval when a pilot renews just after the last run.
// The clock starts when the passengers get home, even after a delay.
export function nextMarketDay(day: Day) {
  const { number, season } = day.morning
  return Math.max(seasonLength + 8, number + 1, (season?.town?.lastMarket ?? 0) + 7)
}

// The shift contains only changes made since breakfast. Never mark the
// morning gift unwrapped or debit a deposit during a report preview.
export function settleTown(day: Day, result: Summer, shore?: Shore) {
  const date = day.morning.number
  const before = day.morning.season!.town
  const { posted, reviews } = newReviews(day)
  const project = result.receipt!.project
  const arrived = day.jobs.filter(j => j.paid && j.referral)
  const t: Town = {
    ...before,
    work: favors(day),
    clean: (before?.clean ?? 0) + Number(cleanFlying(day)),
    posted,
    reviews: [...reviews, ...before?.reviews ?? []].slice(0, 6),
    gifts: { ...before?.gifts },
    referred: (before?.referred ?? 0) + arrived.length,
    breakfasts: (before?.breakfasts ?? 0) + arrived.filter(j => j.referral === 'breakfast').length,
    builds: { ...before?.builds },
    trips: before?.trips ?? 0,
    invested: (before?.invested ?? 0) + (project ? projects[project].price : 0),
  }
  if (reviews.some(r => r.detail === 'pepper' || r.detail === 'scarf')) t.pepper = true
  if (project === 'trip' || project === 'month') {
    t.market = { shore: project === 'month' && shore === 'South cove' ? shore : 'Lake shore',
      remaining: project === 'month' ? 4 : 1, earliest: nextMarketDay(day) }
  } else if (project) t.builds[project] = { ordered: date }
  for (const id of builds) {
    const b = t.builds[id]
    if (b && !b.opened && (date - b.ordered >= 2 || projectDone(day, id)))
      t.builds[id] = { ...b, opened: date + 1 }
  }
  if (day.jobs.some(j => j.paid && j.id === 'crew-in')) t.crew = date
  if (day.jobs.some(j => j.paid && j.id === 'crew-out')) {
    delete t.crew
    t.lastCrew = date
  }
  if (t.market && day.jobs.some(j => j.paid && j.community === 'return')) {
    t.trips++
    t.lastMarket = date
    if (t.market.remaining === 1) delete t.market
    else t.market = { ...t.market, remaining: t.market.remaining - 1, earliest: date + 7 }
  }
  const gift = nextGift({ ...result, town: t })
  if (gift) t.gifts[gift] = date + 1
  return t
}
