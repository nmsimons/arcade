import type { Booking, Day } from './daybook.ts'
import type { Summer } from './season.ts'
import { party } from './story/schema.ts'
import { checkout, guestId } from './visitors.ts'

export const ranks = [
  { at: 0, name: 'New arrival', percent: 0, benefit: 'Smooth rides can earn guest reviews.' },
  { at: 8, name: 'Known', percent: 0, benefit: 'Val recommends you at the Switchback.' },
  { at: 25, name: 'Recommended', percent: 10, benefit: 'Hotel breakfasts and 10% more on the holiday fee.' },
  { at: 50, name: 'In demand', percent: 20, benefit: 'Offer a second route and earn 20% more on the holiday fee.' },
  { at: 75, name: 'First call', percent: 30, benefit: 'Plan private tours and earn 30% more on the holiday fee.' },
]
export const standing = (score: number) => ranks.reduce((best, rank) => score >= rank.at ? rank : best)

export const gifts = {
  mug: { name: 'Enamel mug', from: 'Sal', note: 'Everybody on the night shift has one. That includes you.' },
  lamp: { name: 'Porch lamp', from: 'Kit', note: 'I slept in my own bed last night. Let me know if you need a hand with the wiring.' },
  portrait: { name: 'Pepper’s portrait', from: 'Val', note: 'Had to put a biscuit on top of the camera. I kept a copy for the desk.' },
}
export type Gift = keyof typeof gifts
export const giftIds = Object.keys(gifts) as Gift[]

// Kept as facts so an old summer can count everything we can prove. Cash,
// an installed upgrade and a preview of tomorrow's order never share a counter.
export function reputationLines(s: Summer) {
  const c = s.cabin, t = s.town, w = t?.work, e = s.extras
  const touches = Number(!!c?.swing) + (w?.displayed?.length ?? 0)
  return {
    'Clean flying': t?.clean ?? 0,
    'Rescues': 2 * s.rescued,
    'Roof repaired': c?.roof === 'fixed' ? 2 : 0,
    'Stove repaired': c?.stove === 'fixed' ? 2 : 0,
    'Kit’s home again': c?.stage === 'home' ? 3 : 0,
    'Making a home': 2 * Math.min(3, touches),
    'Gym': e?.gym ? 1 : 0,
    'Home helipad': e?.helipad ? 1 : 0,
    'SUV restored': e?.truck ? 2 : 0,
    'Helicopter restored': e?.helicopter ? 2 : 0,
    'Pepper’s scarf': e?.scarf ? 1 : 0,
    'Jo’s bread route': s.keepsakes?.bread ? 3 : 0,
    'Martin’s correction': w?.map === 'corrected' ? 3 : 0,
    'June’s early batch': w?.rolls === 'delivered' ? 3 : 0,
    'Leon’s trial rack': w?.sample ? 3 : 0,
  }
}
export const reputation = (s: Summer) => Object.values(reputationLines(s)).reduce((sum, n) => sum + n, 0)
export function cleanFlying(day: Day) {
  return !day.record.total && !day.repairs?.total && !day.shift?.roughFlight &&
    day.jobs.some(j => j.paid && !j.community && (j.transport === 'helicopter' || j.terms?.type === 'sling'))
}

export type Review = {
  day: number
  guest: string
  from: string
  to: string
  sight?: string
  wording?: number
  detail: 'scarf' | 'pepper' | 'photo' | 'road' | 'pass' | 'window' | 'map' | 'basket' | 'pilot'
}
export function reviewText(r: Review) {
  const say = (...lines: string[]) => lines[(r.wording ?? r.day) % lines.length]
  switch (r.detail) {
    case 'scarf': return say(
      'The dog had an orange scarf. I asked where I could get one. A scarf, I mean.',
      'Came home with eleven pictures of the dog in the orange scarf. There might be one of the valley.',
      'Look for the orange scarf. That’s Pepper, and she’s very good company.',
      'I was a little nervous until I saw how relaxed the dog in the scarf was.',
      'Pepper wore her good scarf. I wish someone had told me we were dressing up.',
      'That orange scarf was the first thing I spotted at ' + r.from + '. Best welcome in Blackwood.')
    case 'pepper': return say(
      'I was a little nervous until I saw how comfortable Pepper was.',
      'Pepper’s coming along next time too, I hope.',
      'I’ll remember the ride to ' + r.to + '. Mostly I’ll remember Pepper.',
      'The dog has done this a few more times than I have. Thanks for the company, Pepper.')
    case 'photo': return 'That’s my dad’s work on the spillway. I finally got the picture I came for.'
    case 'road': return say(
      'Picked me up in the SUV. Even the bumpy bit coming out of ' + r.from + ' was easy.',
      'The road to ' + r.to + ' is worth taking slowly. Very glad I left the driving to someone local.')
    case 'pass': return 'We came through the snow and there was the old railway, right where he said it would be.'
    case 'window': return say(
      'Had time to put the camera down and actually look at ' + r.sight + '. I’d go up again.',
      'If you can only see one place from the air, ask for ' + r.sight + '.',
      'I thought I knew ' + r.sight + '. Then we flew over it.',
      'Worth it for the view of ' + r.sight + ' alone. Our pilot gave us plenty of time to take it in.')
    case 'map': return say(
      'Follow the red pencil line on the little map. You can see the whole bend from the air.',
      'Spotted the clearing at North bank just where it was on the map. I’m keeping my copy.')
    case 'basket': return say(
      'Breakfast from June’s bakery and the valley out the window. Leave room for the second roll.',
      'Ask for the breakfast flight. I was still eating a roll when we got to the dam.')
    case 'pilot': return say(
      'Such a gentle landing at ' + r.to + ' I missed the moment we touched down.',
      'I was sorry to see ' + r.to + ' coming up. Could have stayed up there another hour.',
      'Everything looked so small leaving ' + r.from + '. A lovely, steady ride.',
      'Best part of my stay in Blackwood was the flight out of ' + r.from + '.')
  }
}

// A tip records the entire party's reaction at handoff. Later encounters
// cannot change a review. Keep only current stays and the six latest posts.
export function newReviews(day: Day) {
  const today = day.morning.number, s = day.morning.season!, town = s.town
  const posted = Object.fromEntries(Object.entries(town?.posted ?? {}).filter(([, last]) => last >= today))
  const reviews: Review[] = []
  for (const j of day.jobs) {
    const t = j.terms
    if (!j.paid || !j.thanks || !t || j.priority === 'rescue' || j.community ||
        !party(t).every(id => guestId(id) && !posted[id])) continue
    for (const id of party(t)) posted[id] = checkout(id, today)
    const sight = t.sights?.[0]
    const detail = t.pass === 'birthday' && day.shift?.birthday ? 'photo' :
      j.tour === 'map' ? 'map' : j.tour === 'breakfast' ? 'basket' :
      j.pepper && (!town?.pepper || !sight || today % 2) ? s.extras?.scarf ? 'scarf' : 'pepper' :
      j.transport === 'truck' ? 'road' :
      j.id === 'old-route' ? 'pass' : sight ? 'window' : 'pilot'
    const post: Review = { day: today, guest: t.client, from: t.from, to: t.to, ...(sight && { sight }), detail }
    const seen = [...reviews, ...town?.reviews ?? []].slice(0, 5).map(reviewText)
    for (let i = 1; i <= 5 && seen.includes(reviewText(post)); i++) post.wording = today + i
    reviews.unshift(post)
  }
  return { posted, reviews }
}

export function nextGift(s: Summer): Gift | undefined {
  const score = reputation(s), have = s.town?.gifts
  if (score < 8) return
  if (s.cabin?.stage === 'home' && !have?.lamp) return 'lamp'
  if (s.rescued && !have?.mug) return 'mug'
  if (score >= 25 && s.town?.pepper && !have?.portrait) return 'portrait'
}

// Only price optional visitor parties. A promised trip home can already
// have a holiday line without being eligible for a reputation premium.
export function visitorOuting(j: Pick<Booking, 'terms' | 'priority' | 'holiday'>) {
  const t = j.terms
  return !!(j.holiday && j.priority === 'outing' && t && (t.type === 'ride' || t.type === 'tour') &&
    !t.hitch && !t.line && party(t).every(guestId))
}
export function referralFee(holiday: number, score: number) {
  return Math.round(holiday * standing(score).percent / 10000) * 100
}
