import type { Platform } from './model.ts'
import { bodyIntersects, terrainBoxes } from './geometry.ts'
import { TUNING } from './movementTuning.ts'
import { sizedBodyOutline } from './sizeFrame.ts'

/** Test the standing hull along both dry and underwater routes. A graph samples
 * thousands of positions against the same solids. Reject disjoint boxes before
 * looking up the scaled hull, keeping the exact contact test even at tangency. */
export function botBodyClear(solids: readonly Platform[], x: number, y: number, k: number) {
  const boxes = terrainBoxes(solids), half = TUNING.width / 2 * k, height = TUNING.height * k
  for (let i = 0; i < solids.length; i++) {
    if (boxes && (x + half < boxes[4 * i] || x - half > boxes[4 * i + 1]
      || y < boxes[4 * i + 2] || y - height > boxes[4 * i + 3])) continue
    if (bodyIntersects(x, y, solids[i], height, 1, 0, k === 1 ? undefined : sizedBodyOutline(k))) return false
  }
  return true
}
