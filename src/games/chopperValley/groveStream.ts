import type { Region, Tree } from './region.ts'
import type { View } from './view.ts'
import { inverseFocal } from './visibility.ts'

// A high, shallow view can span thousands of patches. Evicting by insertion
// order would discard the beginning of the view before the next frame.
export function groveStream(load: Region['grove']) {
  const cache = new Map<number, { trees: Tree[]; seen: number }>()
  let frame = 0
  return (v: View) => {
    frame++
    // Allow a second to pan back. Under pressure keep the last whole view
    // even if that alone exceeds the allowance for recently seen patches.
    if (frame % 15 === 0 || cache.size > 8192) {
      for (const [key, patch] of cache) {
        if (patch.seen < frame - 60 || (cache.size > 8192 && patch.seen < frame - 1)) cache.delete(key)
      }
    }

    // Bound inFrame over a whole 48 m square before generating its trees.
    // The half-diagonal is 34 m. Allow another 15 m for the widest crown
    // test (3 + .66 * 18), from the riverbed to above Wattle's tree line.
    const margin = 34 + 15
    const low = -8 - v.centerZ, high = 420 - v.centerZ
    const lens = inverseFocal(v)
    const depth = margin - Math.min(low * v.sin, high * v.sin)
    return (i: number, j: number) => {
      const dx = i * 48 + 24 - v.centerX, dy = j * 48 + 24 - v.centerY
      const front = dx * v.s + dy * v.c
      const span = (1 + (depth - front * v.cos) * lens) / v.zoom
      if (Math.abs(dx * v.c - dy * v.s) > v.w * .5 * span + margin) return
      const half = v.h * .52 * span + margin
      if (front * v.sin - high * v.cos > half || front * v.sin - low * v.cos < -half) return

      const key = i * 2048 + j
      let patch = cache.get(key)
      if (!patch) {
        patch = { trees: load(i, j), seen: frame }
        cache.set(key, patch)
      }
      patch.seen = frame
      return patch.trees
    }
  }
}
