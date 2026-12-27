export const seasonLength = 60

// Draw once for each part of a morning. A different order of visits, a
// crash, or looking at tomorrow's notice cannot advance a random stream.
export function draw(seed: number, date: number, salt: number, count: number) {
  let v = seed ^ Math.imul(date, 0x9e3779b9) ^ Math.imul(salt, 0x85ebca6b)
  v = Math.imul(v ^ v >>> 16, 0x7feb352d)
  v = Math.imul(v ^ v >>> 15, 0x846ca68b)
  return ((v ^ v >>> 16) >>> 0) % count
}

// The pairings deliberately share roads and destinations. Keep only one
// consignment on a sheet, leave Sal free on rescue days and give anyone
// already at an isolated site a guaranteed ride back.
export const rounds = {
  'mail': ['registered', 'two-rolls'],
  'rush': ['tour', 'shears'],
  'camp': ['filters', 'carbon-copy', 'hiking'],
  'dam': ['survey', 'relay', 'spare-seat'],
  'rope': ['bolts', 'postcards'],
  'watch': ['watch', 'shears', 'smoke-test'],
  'relief': ['relief', 'filters', 'carbon-copy'],
  'rations': ['provisions', 'survey'],
  'print': ['postcards', 'filters', 'carbon-copy'],
  'picnic': ['picnic', 'relay'],
  'walk': ['north-traverse', 'shears'],
  'power': ['generator', 'two-rolls'],
  'freight': ['registered', 'generator'],
  'clinic': ['rounds', 'four-beds'],
  'home': ['clinic', 'hiking', 'field-glasses'],
  'launch': ['boat-out', 'tour'],
  'jetty': ['boat-home', 'relay'],
  'climb': ['crag', 'registered'],
  'collect': ['return', 'shears', 'two-rolls'],
  'trail': ['shore', 'provisions'],
  'survey': ['survey', 'postcards'],
  'dam-home': ['gauge-home', 'filters', 'carbon-copy'],
  'lights': ['smoke-test', 'relay', 'spare-seat'],
  'late': ['shore', 'generator'],
  'last': ['last-watch'],
  'patrol': ['gauge-home', 'line-patrol'],
  'paint': ['boat-out', 'watercolours'],
  'roof': ['boat-out', 'reflections'],
  'film': ['boat-home', 'film-case'],
  'sound': ['watch', 'echoes', 'smoke-test'],
  'camera': ['relief', 'negatives'],
  'pitch': ['crag'],
  'run': ['footing'],
  'switchbacks': ['switchbacks'],
  'descent': ['return', 'two-rolls'],
  'pools': ['banks'],
  'linen': ['four-beds'],
  'boots': ['wet-boots'],
  'bus': ['first-bus', 'two-rolls'],
  'letters': ['old-route', 'generator'],
  'birds': ['kestrels', 'shears'],
  'storm': ['gauge-home'],
  'marker': ['missing-marker'],
  'spare-key': ['bell-cabin'],
  'race': ['watch', 'bell-home', 'photo-finish'],
  'caves': ['watch', 'bell-home', 'cave-mouth'],
  'repair': ['paddle-kit', 'gate'],
  'rocks': ['stone-lines'],
  'wedding': ['wedding-party', 'relay'],
  'crossing': ['wedding-boat'],
  'bags': ['honeymoon'],
  'photographer': ['long-lens'],
  'botany': ['boots', 'fern-book'],
  'maps': ['park-sisters', 'first-map'],
  'bridges': ['park-sisters', 'new-map'],
  'kayak': ['crag', 'quiet-water'],
  'river': ['paddle-back'],
  'stars': ['star-party', 'hot-connection'],
  'telescope': ['star-home', 'last-step'],
  'whistle': ['old-mill'],
  'concert': ['gig', 'two-rolls'],
  'music': ['watch', 'last-song'],
}
export type Round = keyof typeof rounds
type Slot = number | Round | Round[] | 'rest' | 'parts' | 'gate-night' | 'pier-night' | 'cove-night'

// The booked summer has six ten-day stretches. Anchors preserve each
// outward/return pair. Between them Kit can substitute compatible routes.
const calendar: Slot[][] = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 'rest'],
  [11, 'rations', 'patrol', 'parts', ['paint', 'roof'], 'film', 'gate-night', 'sound', 'camera', 'rest'],
  ['pitch', ['run', 'switchbacks'], 'descent', 10, 'pools', 'linen', 'boots', 'bus', 'letters', 'rest'],
  ['birds', 12, 'storm', 'marker', 'spare-key', ['race', 'caves'], 'relief', 'repair', 'rocks', 'rest'],
  ['wedding', 'pier-night', 'crossing', 'bags', 'photographer', 10, 'botany', 'parts', ['maps', 'bridges'], 5],
  ['rest', 'kayak', 'river', 'cove-night', 'stars', 'telescope', 'whistle', 'concert', 'music', 'last'],
]
// The forest search on day 50 moves that break to the following morning.
export const restDates = calendar.flat().flatMap((slot, i) => slot === 'rest' ? [i + 1] : [])
const ownerWeeks: Slot[][] = [
  ['watch', 'relief', ['mail', 'picnic', 'power'], ['camp', 'freight'], 'pier-night', ['lights', 'trail'], 'rest'],
  ['launch', 'jetty', ['power', 'mail'], 'clinic', 'home', ['trail', 'rush', 'walk'], 'rest'],
  ['climb', ['rush', 'picnic'], 'collect', ['rations', 'dam'], 'dam-home', 5, 'rest'],
  [['freight', 'print'], 'lights', ['walk', 'trail', 'rush'], ['survey', 'dam'], 'dam-home', ['print', 'camp'], 'rest'],
]

// Rotate through each kind of week before repeating. Adjacent blocks
// end and start with different week types.
function ownerSlot(seed: number, after: number): Slot {
  const week = Math.floor(after / 7)
  const block = Math.floor(week / 4)
  const type = ((week % 4) ^ (draw(seed, block, 871, 2) << 1)) ^ draw(seed, 1, 872, 4)
  const weekday = after % 7
  if (type === 0 && weekday === 4) return draw(seed, block, 873, 2) ? 'gate-night' : 'pier-night'
  if (type === 2 && weekday === 5) return draw(seed, block, 874, 2) ? 10 : 5
  if (type === 3 && weekday === 2) return block % 2 ? 'cove-night' : 'parts'
  return ownerWeeks[type][weekday]
}

// A quiet week before the regular rotation. Keep both possible dates
// for an existing owner booking open, and old continuations intact.
export const supperDay = seasonLength + 3
export const supperTonight = (morning: import('./daybook.ts').Morning) =>
  morning.number === supperDay && morning.season?.winterWeek === true
export const gateRepair = (morning: import('./daybook.ts').Morning) =>
  morning.number === seasonLength + 4 && morning.season?.winterWeek === true
const winterWeek = ['mail', 'rest', 'rest', 'walk', 'rest', 'rest', 'rest'] as const

export function roster(seed: number, date: number, winter = false): Exclude<Slot, Round[]> {
  const after = date - seasonLength - 1
  if (winter && after >= 0 && after < winterWeek.length) return winterWeek[after]
  const slot = after < 0 ? calendar[Math.floor((date - 1) / 10)][(date - 1) % 10] :
    ownerSlot(seed, after)
  return Array.isArray(slot) ? slot[draw(seed, date, 10, slot.length)] : slot
}

// The balance guide only budgets credits on rostered working days.
export function workingDaysAfter(day: number) {
  return Math.max(0, seasonLength - day - restDates.filter(date => date > day).length)
}

// Both crews must be free. Keep rest, service, rescue and the final
// morning intact. A busy day can move the offer down the sheet.
const openings = new Set<Round>([
  'birds', 'rocks', 'crossing', 'bags', 'pitch', 'descent', 'linen', 'botany', 'maps', 'bridges', 'concert', 'music',
  'watch', 'mail', 'trail', 'launch', 'clinic', 'home', 'rush', 'climb', 'collect', 'rations', 'survey', 'walk',
])
export type OwnerJob = 'line-patrol' | 'hot-connection' | 'missing-marker' | 'generator' | 'return-motor'
export type Charter = { booked: number; date: number; id: OwnerJob }
export function charterWindow(seed: number, evening: number, owned: number) {
  const week = evening >= seasonLength ? evening - seasonLength : evening - owned
  if (week < 0 || week % 7) return
  for (let date = evening + 1; date <= evening + 14; date++) {
    const slot = roster(seed, date)
    // Preserve the original charter dates, including an existing reservation
    // to fly on the day Tom starts at the bridge.
    const open = date === 12 ? draw(seed, date, 10, 2) === 1 :
      slot === 'photographer' ? draw(seed, date, 10, 2) === 1 :
      typeof slot === 'string' && openings.has(slot as Round)
    if (!open) continue
    const n = week / 7
    const hydro: OwnerJob = date <= seasonLength ? (n % 2 ? 'missing-marker' : 'line-patrol') :
      (['hot-connection', 'missing-marker', 'line-patrol'] as const)[n % 3]
    const lift: OwnerJob = n % 2 ? 'generator' : 'return-motor'
    return { date, hydro, lift }
  }
}
