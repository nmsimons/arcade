import type { Assignment } from './daybook.ts'
import type { Favors, Town } from './community.ts'
import { builds } from './community.ts'
import { giftIds, type Review } from './reputation.ts'
import { guestId } from './visitors.ts'

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const date = (n: number | undefined): n is number => !!n && count(n)
const place = (s: string) => typeof s === 'string' && s.length > 0 && s.length <= 100
function review(r: Review) {
  return r && date(r.day) && typeof r.guest === 'string' && guestId(r.guest) && place(r.from) && place(r.to) &&
    (r.sight === undefined || place(r.sight)) && (r.detail !== 'window' || r.sight) &&
    (r.wording === undefined || count(r.wording)) &&
    ['scarf', 'pepper', 'photo', 'road', 'pass', 'window', 'map', 'basket', 'pilot'].includes(r.detail)
}

// Keep an unreadable post or a broken lamp from costing a pilot their
// paid orders. Never load arbitrary markup or remote images as reviews.
export function readFavors(w: Favors, gifts?: Town['gifts']): Favors {
  const displayed = Array.isArray(w?.displayed) ? giftIds.filter(id => gifts?.[id] && w.displayed!.includes(id)) : []
  return {
    ...((w?.map === 'proof' || w?.map === 'corrected') && { map: w.map }),
    ...((w?.rolls === 'packed' || w?.rolls === 'delivered') && { rolls: w.rolls }),
    ...(w?.sample === true && { sample: true }),
    ...((w?.boxes === 'loaded' || w?.boxes === 'hotel' || w?.boxes === 'delivered') && { boxes: w.boxes }),
    ...((w?.crate === 'loaded' || w?.crate === 'delivered') && { crate: w.crate }),
    ...(displayed.length && { displayed }),
  }
}

export function readTown(t: Town): Town {
  const number = (n: number) => count(n) ? n : 0
  const town: Town = {
    clean: number(t.clean), referred: number(t.referred), breakfasts: number(t.breakfasts),
    invested: number(t.invested), trips: number(t.trips), gifts: {}, work: {}, builds: {},
    reviews: Array.isArray(t.reviews) ? t.reviews.filter(review).slice(0, 6) : [],
    posted: Object.fromEntries(Object.entries(t.posted ?? {}).filter(([id, last]) => guestId(id) && date(last))),
  }
  if (date(t.crew)) town.crew = t.crew
  if (date(t.lastCrew)) town.lastCrew = t.lastCrew
  if (date(t.lastMarket)) town.lastMarket = t.lastMarket
  if (t.pepper === true) town.pepper = true
  const route = t.market
  if (route && date(route.earliest) && date(route.remaining) && route.remaining <= 4 &&
      (route.shore === 'Lake shore' || route.shore === 'South cove')) town.market = route
  for (const id of giftIds) if (date(t.gifts?.[id])) town.gifts[id] = t.gifts[id]
  town.work = readFavors(t.work, town.gifts)
  for (const id of builds) {
    const b = t.builds?.[id]
    if (b && date(b.ordered)) town.builds[id] = { ordered: b.ordered, ...(date(b.opened) && { opened: b.opened }) }
  }
  return town
}

// No passenger should be able to set off for town with no ride back.
// Match both legs against the prepaid route before staging anyone.
export function fundedTrip(j: Exclude<Assignment, string>, jobs: Assignment[], town?: Town) {
  const t = j.terms
  if (!t || j.agreed !== 0 || j.premium || j.holiday || j.referral || j.overnight) return false
  if (j.community === 'timber') return j.id === 'camp-timber' && t.type === 'sling' && j.priority === 'outing' &&
    t.lift === 'timber' && t.from === 'Mill yard' && t.to === 'Canyon camp' && t.client === 'leon' &&
    !!town?.builds.shelter && !town.builds.shelter.opened && !j.call
  const shore = town?.market?.shore
  if (!shore || j.priority !== 'duty' || t.type !== 'ride' || !t.helicopter || t.client !== 'miho' ||
      t.companions?.length !== 1 || t.companions[0] !== 'ken') return false
  const legs = jobs.filter(row => row && typeof row !== 'string' && (row.community === 'market' || row.community === 'return'))
  if (legs.length !== 2) return false
  return j.community === 'market' ? legs[0] === j && j.id === 'market-day' && j.offer === 'board' && !j.call &&
    t.from === shore && t.to === 'Town green' :
    j.community === 'return' && legs[1] === j && j.id === 'market-home' && j.offer === 'standby' &&
    j.call?.when === 'completed' && j.call.after === 'market-day' && t.from === 'Town green' && t.to === shore
}
