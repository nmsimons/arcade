import { buildings, type BuildingId } from './inventory.ts'

// How far a drawn gable or hip roof runs out past its walls.
export const eaves = 0.49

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
