import { buildings, type BuildingId } from './inventory.ts'

// How far a drawn gable or hip roof runs out past its walls.
export const eaves = 0.49

// The cabin's eaves are low enough to jump into. Its roof carries on down
// past the side walls, and a jump has to catch the outer edge, or the body
// rises through it. Everything here is in the cabin's own frame.
const cabin = buildings.cabin
export const cabinDrip = cabin.eaves - 2 * cabin.rise * eaves / cabin.width
export function cabinRoof(x: number) {
  return cabin.eaves + cabin.rise * (1 - 2 * Math.abs(x) / cabin.width)
}
export function underCabinEaves(x: number, y: number, margin = 0) {
  const past = Math.abs(x) - cabin.width / 2
  return past > 0 && past <= eaves + margin && Math.abs(y) <= cabin.depth / 2 + eaves + margin
}
// The underside, within a shoulder's width of the edge.
export function cabinOverhead(x: number, y: number) {
  return underCabinEaves(x, y, 0.25) ? cabinDrip - 0.14 : undefined
}

// The side wings in models.ts have their own gable, below the main roof.
export function wingHeight(x: number, centre: number, farmhouse = false) {
  const half = farmhouse ? 2.75 : 2.8
  return (farmhouse ? 3.25 : 3.42) + 1.75 * Math.max(0, 1 - Math.abs(x - centre) / half)
}

// Houses in the two surveys face due north or south, so their roof
// footprints and pitches can be sampled in the same world axes.
export function roofHeight(lots: { id: BuildingId; x: number; y: number; z: number }[], x: number, y: number) {
  for (const l of lots) {
    const u = Math.abs(x - l.x),
      v = Math.abs(y - l.y)
    if (u > 17 || v > 16) continue
    const b = buildings[l.id]
    if (l.id === 'cabin' && underCabinEaves(u, v)) return l.z + cabinRoof(u)
    if (u > b.width / 2 + 0.25 || v > b.depth / 2 + 0.25) continue
    const pitch =
      b.roof === 'long'
        ? (2 * v) / b.depth
        : b.roof === 'hip'
          ? Math.max(1 - (b.width / 2 - u) / Math.min(b.depth / 2, b.width * 0.375), (2 * v) / b.depth)
          : (2 * u) / b.width
    return l.z + b.eaves + (b.roof === 'flat' ? 0 : b.rise * Math.max(0, 1 - pitch))
  }
}
