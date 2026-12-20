import type { View } from './view.ts'
import { ease } from './gait.ts'

// Use the simulation time of each depth sample. Pauses, frame rate and
// delayed GPU results must not change how long an obstruction has lasted.
export function occlusionFade() {
  let hiddenSince = Infinity, previous = 0, phase = 0
  return (time: number, hidden: boolean) => {
    if (!hidden && hiddenSince !== Infinity) {
      previous = time
      hiddenSince = Infinity
    }
    if (hidden && hiddenSince === Infinity) hiddenSince = time
    // A glimpse resets the delay. Finish fading out even if another
    // obstruction starts before the foreground is fully solid again.
    const entering = Math.min(1, (time - hiddenSince - 2) / 0.9)
    phase = Math.max(0, entering, phase - (time - previous) / 0.3)
    previous = time
    return ease(phase)
  }
}

// Vertical field of view. Keep the focus plane at the old pixel scale.
// In camera space a point at depth d has homogeneous weight 1 + d/f.
export const verticalFov = 22
// Stream beyond the sky blend so a patch never appears at full contrast.
export const eyeRange = 420
const halfAngle = Math.tan((verticalFov * Math.PI) / 360)
// The pitch spring already eases and preserves velocity on reversal.
// Scale convergence with that same blend, keeping the focus plane fixed.
export const inverseFocal = (v: Pick<View, 'zoom' | 'h' | 'overhead'> & { firstPerson?: boolean }) =>
  v.firstPerson ? 1 : (2 * halfAngle * (1 - v.overhead) * v.zoom) / v.h

// Use the object's actual projected scale for distant silhouettes and LOD.
export function localScale(v: View, x: number, y: number, z: number) {
  const front = (x - v.centerX) * v.s + (y - v.centerY) * v.c
  const depth = front * v.cos + (z - v.centerZ) * v.sin
  return 1 / Math.max(0.15, 1 - depth * inverseFocal(v))
}

// Test the same expanding frustum as the colour pass. The margin covers
// both the silhouette and the extra depth of its most distant vertex.
export function inFrame(v: View, x: number, y: number, z: number, margin: number) {
  const dx = x - v.centerX,
    dy = y - v.centerY,
    dz = z - v.centerZ
  const front = dx * v.s + dy * v.c
  const span = (1 + (margin - front * v.cos - dz * v.sin) * inverseFocal(v)) / v.zoom
  return (
    Math.abs(dx * v.c - dy * v.s) <= v.w * 0.5 * span + margin &&
    Math.abs(front * v.sin - dz * v.cos) <= v.h * 0.52 * span + margin
  )
}
