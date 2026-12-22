import { consignments, kinds, offRoad, winds, type Mission, type Story, type StoryDay } from './schema.ts'

// All rates are in whole dollars. Round each component once, then convert
// to cents for the same ledger used by dispatch and the evening report.
export const callPremium = 20
const base = {
  ride: 95,
  tour: 110,
  freight: 100,
  sling: 260,
  medevac: 110,
  woods: 185,
  cliff: 156,
  pier: 110,
  cove: 110,
}
const handling = { relay: 10, filters: 6, bolts: 25, shears: 12 }
const assistance = { leg: 28, arm: 20, head: 35 }
type Stop = { name: string; x: number; y: number; z: number }
export function routeMetres(path: Pick<Stop, 'x' | 'y'>[]) {
  return path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0)
}

export function price(m: Mission, sites: Stop[], radio = false) {
  const path = [m.from, ...(m.sights ?? []), m.to].map((name) => sites.find((p) => p.name === name)!)
  const metres = routeMetres(path)
  const lines: { label: string; cents: number }[] = []
  function add(label: string, dollars: number) {
    if (dollars) lines.push({ label, cents: dollars * 100 })
  }
  add(kinds[m.type], base[m.type])
  add(Math.round(metres).toLocaleString('en') + ' m at $7 per 100 m', Math.round(metres * 0.07))
  if (m.parcel) add(consignments[m.parcel][2], handling[m.parcel])
  if (m.sights) add('Slow passes × ' + m.sights.length, m.sights.length * 10)
  if (m.injury) add('Assistance · ' + m.injury.kind + ' injury', assistance[m.injury.kind])
  for (const stop of new Set([path[0], path[path.length - 1]])) {
    if (offRoad.has(stop.name)) add('Remote landing · ' + stop.name, stop.z > 100 ? 60 : 20)
  }
  const wind = winds[m.weather ?? 'calm']
  if (wind) add('West wind · ' + wind + ' m/s', wind * 5)
  const regular = lines.reduce((sum, l) => sum + l.cents, 0)
  const extra = radio ? Math.round((regular * callPremium) / 10000) : 0
  add('Short notice · +' + callPremium + '%', extra)
  return { metres, lines, regular, fare: regular + extra * 100 }
}

export function dayQuote(book: Story, day: StoryDay, sites: Stop[]) {
  let booked = 0,
    radio = 0,
    metres = 0
  for (const id of day.jobs) {
    const q = price(book.missions[id], sites)
    booked += q.fare
    metres += q.metres
  }
  for (const { id } of day.calls ?? []) {
    const q = price(book.missions[id], sites, true)
    radio += q.fare
    metres += q.metres
  }
  return { booked, radio, total: booked + radio, metres }
}
