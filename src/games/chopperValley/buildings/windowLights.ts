import { paneGlass } from '../finishes.ts'
import { sill } from './rooms.ts'
import { buildings, type Lot } from './inventory.ts'

// Fractional facade materials 1–5 are glowing window panes. Group 6
// receives indoor light through an opening while retaining its own paint.
export const indoorLight = 6 / 8

// The three high fractional bits are the colour group. The next seven
// identify a floor so its lamps can switch without rebuilding the mesh.
export const lightCapacity = 128
export const lightScale = 8 * lightCapacity
export const buildingUse = (lot: Lot) => lot.envelope?.use ?? lot.id
export function upstairsAt(lot: Lot) {
  const b = lot.envelope ?? buildings[lot.id]
  const floors = b.floors ?? buildings[lot.id].floors
  // Split between the ceiling below and the floorboards above.
  return lot.z + (floors > 1 ? b.eaves / floors + sill - .007 : b.eaves + 1)
}

const transoms = new Set([0x52717a, 0x668b97, 0x54737a, 0x587682])

// Classify the glass before any door moves. Lighting belongs to the
// original pane even when it swings across a neighbouring window bay.
export function lightWindows(d: number[], lot: Lot, circuit: number, first = 0, end = d.length / 5) {
  const use = buildingUse(lot)
  const split = upstairsAt(lot)
  for (let k = first * 5; k < end * 5; k += 15) {
    if (Math.trunc(d[k + 4]) !== paneGlass) continue
    const top = transoms.has(d[k + 3])
    const x = (Math.min(d[k], d[k + 5], d[k + 10]) + Math.max(d[k], d[k + 5], d[k + 10])) / 2
    const y = (Math.min(d[k + 1], d[k + 6], d[k + 11]) + Math.max(d[k + 1], d[k + 6], d[k + 11])) / 2
    const upper = (d[k + 2] + d[k + 7] + d[k + 12]) / 3 >= split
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
    const light = group / 8 + (circuit + Number(upper)) / lightScale
    for (let t = k; t < k + 15; t += 5) d[t + 4] = paneGlass + light
  }
}
