import type { Lot } from './inventory.ts'

// Fractional facade materials 1–5 are glowing window panes. Group 6
// receives indoor light through an opening while retaining its own paint.
export const indoorLight = 6 / 8

// The public areas stay lit. Workshop floors, shops and paddocks go dark.
export const lighted = new Set([
  'cottage',
  'chalet',
  'cabin',
  'farmhouse',
  'hotel',
  'surgery',
  'mess',
  'bunkhouse',
  'pilot',
  'watch',
  'signal',
  'station',
  'hangar',
  'wharf',
])
export const buildingUse = (lot: Lot) => lot.envelope?.use ?? lot.id

const panes = new Set([0x27434d, 0x345264, 0x31515a, 0x2c4649, 0x274453])
const transoms = new Set([0x52717a, 0x668b97, 0x54737a, 0x587682])

// Classify the glass before any door moves. Lighting belongs to the
// original pane even when it swings across a neighbouring window bay.
export function lightWindows(d: number[], lot: Lot, first = 0, end = d.length / 5) {
  const use = buildingUse(lot)
  const flat = use === 'bakery' || use === 'hardware'
  if (!lighted.has(use) && !flat) return
  for (let k = first * 5; k < end * 5; k += 15) {
    const top = transoms.has(d[k + 3])
    if (!top && !panes.has(d[k + 3])) continue
    const x = (Math.min(d[k], d[k + 5], d[k + 10]) + Math.max(d[k], d[k + 5], d[k + 10])) / 2
    const y = (Math.min(d[k + 1], d[k + 6], d[k + 11]) + Math.max(d[k + 1], d[k + 6], d[k + 11])) / 2
    const upper = d[k + 2] - lot.z > 3.1
    // June and Martin live above their shops. Leave the display
    // windows and the street-level transom dark after closing.
    if (flat && !upper) continue
    // Keep a single lit room in a cottage. Guests upstairs at the
    // Switchback leave a mix of bright and curtained rooms.
    const bay = Math.round(x - lot.x) + Math.round(y - lot.y)
    if (
      use === 'hotel'
        ? upper && Math.abs(bay) % 4 < 2
        : use === 'station' || use === 'hangar'
          ? x > lot.x - 1
          : use !== 'surgery' && use !== 'watch' && x > lot.x + 0.08
    )
      continue
    // Keep the daytime paint. The fractional part of the facade
    // material carries a lighting group for the dusk transition.
    const group = use === 'surgery' || use === 'station' ? (top ? 5 : 4) : top ? 3 : upper ? 2 : 1
    for (let t = k; t < k + 15; t += 5) d[t + 4] = 8 + group / 8
  }
}
