export const seasonLength = 90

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
}
export type Round = keyof typeof rounds
type Slot = number | Round | Round[] | 'rest' | 'parts' | 'gate-night' | 'pier-night' | 'cove-night' | 'gate-day'

// The booked summer has nine ten-day stretches. Anchors preserve each
// outward/return pair. Between them Kit can substitute compatible routes.
const calendar: Slot[][] = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 'rest'],
  [11, ['dam', 'rations'], 'dam-home', 'parts', 'launch', 'jetty', 'gate-night', 'watch', 'relief', 'rest'],
  ['climb', ['rush', 'trail'], 'collect', 10, ['camp', 'print'], 'clinic', 'home', 'mail', 'freight', 'rest'],
  ['walk', 12, 'dam-home', 'rush', 'parts', 'watch', 'relief', ['rope', 'print'], 'trail', 'rest'],
  ['picnic', 'pier-night', 'launch', 'jetty', ['mail', 'power'], 'clinic', 'home', ['lights', 'print'], 'rush', 5],
  ['rest', 'climb', 'camp', 'collect', 'rations', 'parts', 'dam-home', 'gate-day', ['print', 'freight'], 'rest'],
  ['launch', 'jetty', 'watch', 'relief', 'walk', 'power', 10, ['rations', 'dam'], 'dam-home', 'rest'],
  ['clinic', 'home', ['freight', 'print'], 'lights', 'trail', 'cove-night', 'parts', 'survey', 'dam-home', 'rest'],
  ['climb', 'rush', ['print', 'camp'], 'trail', 11, 'lights', 'launch', 'jetty', 'watch', 'last'],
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

export function roster(seed: number, date: number): Exclude<Slot, Round[]> {
  const after = date - seasonLength - 1
  const slot = after < 0 ? calendar[Math.floor((date - 1) / 10)][(date - 1) % 10] :
    ownerSlot(seed, after)
  return Array.isArray(slot) ? slot[draw(seed, date, 10, slot.length)] : slot
}

export function nextBreak(seed: number, date: number) {
  for (let i = date + 1; i <= Math.min(date + 12, date > seasonLength ? Infinity : seasonLength); i++)
    if (roster(seed, i) === 'rest') return i
}

// The balance guide only budgets credits on rostered working days.
export function workingDaysAfter(day: number) {
  return Math.max(0, seasonLength - day - restDates.filter(date => date > day).length)
}
