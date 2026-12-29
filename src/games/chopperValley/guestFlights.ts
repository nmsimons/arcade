import type { Assignment, Booking, Day } from './daybook.ts'
import { opened } from './community.ts'
import { jobSites } from './jobs.ts'
import { referralFee, reputation, visitorOuting } from './reputation.ts'
import { price } from './story/rates.ts'
import type { Mission } from './story/schema.ts'
import type { Summer } from './season.ts'

type Offer = Exclude<Assignment, string>

// Lock both figures in the morning, including for a late call. A spare
// seat or a ride back from the woods isn't an opportunity to charge more.
export function recommend(job: Offer, score: number): Offer {
  if (score < 8 || !visitorOuting(job)) return job
  const premium = referralFee(job.holiday!, score)
  return { ...job, referral: score >= 25 ? 'breakfast' : 'card',
    ...(premium && { premium, agreed: job.agreed! + premium }) }
}

export const scenery = ['Fire lookout', 'Fox ridge', 'Lake shore', 'Dam works', 'South cove', 'Box Canyon', 'North bank', 'Mill yard']
export type Tour = NonNullable<Booking['tour']>
export type TourRequest = { tour: Tour; sights?: string[] }

// Keep the party, meeting, drop-off, wind and any promised ride home.
// Never rewrite a wedding flight, special view or a linked story journey.
const flexibleTrips = new Set(['tour', 'watercolours', 'reflections', 'echoes', 'banks', 'footing', 'switchbacks',
  'kestrels', 'photo-finish', 'cave-mouth', 'stone-lines', 'quiet-water', 'last-song', 'north-traverse'])
export function availableTours(s: Summer, job: Offer) {
  const t = job.terms
  if (!job.referral || !visitorOuting(job) || !flexibleTrips.has(job.id) || job.offer !== 'board' ||
      job.call || !t || t.pass || t.stopover || t.eitherBank || t.briefs?.length ||
      job.id === 'quiet-water' && s.keepsakes?.survey) return []
  const score = reputation(s)
  const list: Tour[] = []
  if (opened(s, 'maps')) list.push('map')
  if (t.from === 'Town green' && opened(s, 'oven')) list.push('breakfast')
  if (score >= 50) list.push('alternative')
  if (score >= 75) list.push('private')
  return list
}

export const tourNames = {
  map: 'Follow the red line',
  breakfast: 'Breakfast above the lake',
  alternative: 'The ridge route',
  private: 'Pilot’s choice',
}

export function tourTerms(t: Mission, req: TourRequest): Mission | undefined {
  const { tour } = req
  let sights: string[], request: string
  if (tour === 'private') {
    if (!Array.isArray(req.sights) || req.sights.length !== 2 || req.sights[0] === req.sights[1] ||
        !req.sights.every(name => scenery.includes(name) && name !== t.from && name !== t.to)) return
    sights = [...req.sights]
    request = '“You know this place better than we do. Where would you take a friend?”'
  } else if (tour === 'map') {
    sights = t.to === 'North bank' ? ['Dam works', 'Box Canyon'] :
      t.sights?.join() === 'Box Canyon,North bank' ? ['North bank', 'Box Canyon'] : ['Box Canyon', 'North bank']
    request = 'They’ve unfolded Martin’s waterproof map. Follow the pencil line around the bend.'
  } else if (tour === 'breakfast') {
    sights = ['Dam works', 'South cove']
    request = 'June packed a basket for the early flight. Take the lakeside route.'
  } else if (tour === 'alternative') {
    sights = ['Fire lookout', 'Fox ridge', 'Spruce hollow', 'Granite crown']
      .filter(name => name !== t.from && name !== t.to && !t.sights?.includes(name)).slice(0, 2)
    request = 'Val suggested the high country. The guests would love a look along the ridge.'
  } else return
  return { ...t, type: 'tour', title: tourNames[tour], sights,
    request: request + ' From ' + t.from + ', slow down over ' + sights.join(' and ') + ', then land at ' + t.to + '.' }
}

// A different booking object also gives the chosen trip its own cached
// order. The untouched morning sheet stays available for an explicit restart.
export function offerTour(day: Day, job: Booking, req: TourRequest): Booking | undefined {
  const s = day.morning.season
  if (!s || !availableTours(s, job).includes(req.tour) || job.closed || job.paid || job.tour ||
      job.discount || job.aboard || job.transport || day.shift?.orders.risking === job.id) return
  const terms = tourTerms(job.terms!, req)
  if (!terms) return
  const q = price(terms, jobSites(), false, job.id)
  const premium = referralFee(q.holiday, reputation(s))
  return { ...job, terms, tour: req.tour, holiday: q.holiday, premium, agreed: q.fare + premium }
}

// Validate the route against the original offer, never today's pricing.
export function matchesTour(s: Summer, row: Offer, j: Booking) {
  if (!j.tour || !row.terms || !j.terms || !availableTours(s, row).includes(j.tour) ||
      j.offer && !j.closed || !j.agreed || j.agreed < (j.premium ?? 0) + (j.holiday ?? 0)) return false
  const tour = tourTerms(row.terms, { tour: j.tour, sights: j.terms.sights })
  return !!tour && tour.type === j.terms.type && tour.client === j.terms.client && tour.from === j.terms.from &&
    tour.to === j.terms.to && JSON.stringify(tour.sights) === JSON.stringify(j.terms.sights) &&
    JSON.stringify(tour.companions) === JSON.stringify(j.terms.companions) &&
    !j.terms.pass && !j.terms.stopover && !j.terms.line && !j.terms.hitch
}
