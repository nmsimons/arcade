import { excursions } from '../touristWork.ts'
import { isRescue, consignments, kinds, party, remoteLandings, serviceFor, winds, type Mission, type Story, type StoryDay } from './schema.ts'
import { crossesPass, flightPath } from '../timberRoute.ts'

// All rates are in whole dollars. Round each component once, then convert
// to cents for the same ledger used by dispatch and the evening report.
export const callPremium = 20
const holidays = new Set(['crag', 'tour', 'return', 'two-rolls', 'north-traverse', 'hiking', 'shore', 'postcards', 'picnic', 'boat-home'])
const base = {
  ride: 105,
  tour: 120,
  freight: 115,
  sling: 260,
  medevac: 110,
  sar: 235,
  woods: 185,
  cliff: 156,
  mine: 195,
  pier: 110,
  cove: 110,
}
// The quote is fixed when the job is posted. Flying an ordinary errand
// is the operator's choice and never raises the price the customer pays.
const local = { ride: 16, freight: 18 }
const roadHandling = { relay: 4, filters: 3, bolts: 7, shears: 5 }
const handling = { relay: 10, filters: 6, bolts: 25, shears: 12 }
const assistance = { leg: 28, arm: 20, head: 35 }
type Stop = { name: string; x: number; y: number; z: number }
export function routeMetres(path: Pick<Stop, 'x' | 'y'>[]) {
  return path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0)
}

export function price(m: Mission, sites: Stop[], radio = false, summerId?: string) {
  const stops = [m.from, ...(m.stopover ? [m.stopover] : []), ...(m.sights ?? []), m.to]
    .map(name => sites.find(p => p.name === name)!)
  const metres = routeMetres(flightPath(stops))
  const lines: { label: string; cents: number }[] = []
  function add(label: string, dollars: number) {
    if (dollars) lines.push({ label, cents: dollars * 100 })
  }
  const service = serviceFor(m)
  const road = service === 'local'
  const rate = road ? 2 : 7
  if (road) add('Local ' + kinds[m.type].toLowerCase(), m.type === 'ride' ? local.ride : local.freight)
  else add(service === 'charter' ? 'Private helicopter' : kinds[m.type], base[m.type])
  add(Math.round(metres).toLocaleString('en') + ' m at $' + rate + ' per 100 m', Math.round(metres * rate / 100))
  const extraSeats = party(m).length - 1
  if (extraSeats) add('Extra passenger' + (extraSeats > 1 ? 's' : '') + ' × ' + extraSeats, extraSeats * (road ? 7 : 29))
  if (m.parcel) add(consignments[m.parcel][2], (road ? roadHandling : handling)[m.parcel])
  if (m.sights) add('Slow passes × ' + m.sights.length, m.sights.length * 10)
  // A fixed circuit fee covers time on station. The missing marker's
  // location must never be inferable from the price or a distance quote.
  if (m.line === 'patrol') add('Pylon inspections', 175)
  if (m.line === 'marker') add('Search and replacement', 335)
  if (m.line === 'connection') add('Platform work', 275)
  const leisure = !road && !m.line && (m.type === 'ride' || m.type === 'tour')
    ? Math.round(lines.reduce((sum, line) => sum + line.cents, 0) / 200) * 100 : 0
  if (m.injury) add('Assistance · ' + m.injury.kind + ' injury', assistance[m.injury.kind])
  // A return to the same clearing earns one landing premium. A view
  // from the air is already included in a tour's slow passes.
  for (const stop of new Set([m.from, m.to, ...(m.stopover ? [m.stopover] : [])])) {
    if (Object.hasOwn(remoteLandings, stop))
      add('Remote landing · ' + stop, remoteLandings[stop as keyof typeof remoteLandings])
  }
  // A one-way booking leaves an empty flight across the mountains.
  // A round trip already includes both crossings in the distance.
  if (crossesPass(stops[0], stops.at(-1)!)) add('Empty flight · Snow pass', 60)
  const wind = winds[m.weather ?? 'calm']
  if (wind && !road) add('West wind · ' + wind + ' m/s', wind * 5)
  const regular = lines.reduce((sum, l) => sum + l.cents, 0)
  const extra = radio ? Math.round((regular * callPremium) / 10000) : 0
  add('Short notice · +' + callPremium + '%', extra)
  const holiday = summerId && (holidays.has(summerId) || excursions[summerId]) ? leisure : 0
  if (holiday) lines.push({ label: 'Holiday flight', cents: holiday })
  return { metres, lines, regular, fare: regular + extra * 100 + holiday, leisure, holiday }
}

export function nightRescue(book: Story, n: number, id: string) {
  return book.edition?.nights[n] === id && isRescue(book.missions[id].type)
}

export function storyQuote(book: Story, id: string, sites: Stop[], radio: boolean) {
  return price(book.missions[id], sites, radio, book.edition ? book.edition.originals[id] ?? id : undefined)
}

export function dayQuote(book: Story, day: StoryDay, sites: Stop[]) {
  let booked = 0,
    radio = 0,
    metres = 0
  for (const id of day.jobs) {
    const q = storyQuote(book, id, sites, nightRescue(book, book.days.indexOf(day) + 1, id))
    booked += q.fare
    metres += q.metres
  }
  for (const { id } of day.calls ?? []) {
    const q = storyQuote(book, id, sites, true)
    radio += q.fare
    metres += q.metres
  }
  return { booked, radio, total: booked + radio, metres }
}
