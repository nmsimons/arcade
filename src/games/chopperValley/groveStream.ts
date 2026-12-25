import type { Region, Tree } from './region.ts'
import type { View } from './view.ts'
import { inFrame, inverseFocal, panMargin } from './visibility.ts'

// A stand can enter the image by its crown, or by the shadow cast
// towards the camera. Keep the same guard in the coarse and fine tests.
export const crownMargin = (height: number) => 3 + 1.04 * height
// The tree alone, from its middle to the roots or the furthest bough, with
// a metre for the wind and the downwash.
export const treeReach = (height: number) => 1 + .64 * height

// Blackwood has a complete tree survey. Group it once and enclose each
// stand in a sphere, including the full height difference across a ridge.
// Looking up no longer causes a jump to a different set of search rings.
export function forestPatches(trees: Tree[]) {
  const bins = new Map<number, Tree[]>()
  for (const t of trees) {
    const key = Math.floor(t.x / 48) * 256 + Math.floor(t.y / 48)
    const bin = bins.get(key)
    if (bin) bin.push(t)
    else bins.set(key, [t])
  }
  const patches = Array.from(bins.values(), grove => {
    let left = Infinity, top = Infinity, low = Infinity
    let right = -Infinity, bottom = -Infinity, high = -Infinity
    for (const t of grove) {
      const z = t.z + t.h * .5
      left = Math.min(left, t.x)
      right = Math.max(right, t.x)
      top = Math.min(top, t.y)
      bottom = Math.max(bottom, t.y)
      low = Math.min(low, z)
      high = Math.max(high, z)
    }
    const x = (left + right) * .5, y = (top + bottom) * .5, z = (low + high) * .5
    let radius = 0
    for (const t of grove) {
      const distance = Math.hypot(t.x - x, t.y - y, t.z + t.h * .5 - z)
      radius = Math.max(radius, distance + crownMargin(t.h))
    }
    return { x, y, z, radius, grove }
  })
  const visible: Tree[][] = []
  return (v: View, reflected?: View, sun?: { x: number; y: number }) => {
    visible.length = 0
    // Include trees out of frame whose evening shadows fall inside it.
    const reach = sun ? 9 * Math.hypot(sun.x, sun.y) : 0
    for (const p of patches) {
      if (inFrame(v, p.x, p.y, p.z, p.radius, panMargin) ||
          (sun && inFrame(v, p.x - 9 * sun.x, p.y - 9 * sun.y, p.z, p.radius + reach, panMargin)) ||
          (reflected && inFrame(reflected, p.x, p.y, p.z, p.radius, panMargin))) visible.push(p.grove)
    }
    return visible
  }
}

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
    // The half-diagonal is 34 m. Include the tallest tree's shadow.
    const margin = 34 + crownMargin(18)
    const low = -8 - v.centerZ, high = 420 - v.centerZ
    const lens = inverseFocal(v)
    const depth = margin - Math.min(low * v.sin, high * v.sin)
    return (i: number, j: number) => {
      const dx = i * 48 + 24 - v.centerX, dy = j * 48 + 24 - v.centerY
      const front = dx * v.s + dy * v.c
      const span = (1 + (depth - front * v.cos) * lens) / v.zoom
      if (Math.abs(dx * v.c - dy * v.s) > v.w * (.5 + panMargin) * span + margin) return
      const half = v.h * (.52 + panMargin) * span + margin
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

// Generated regions still stream by radius. Keep only the patch list for
// this frame here, and let the stream own generation and eviction.
export function streamedPatches(load: Region['grove']) {
  const stream = groveStream(load)
  const visible: Tree[][] = []
  return (v: View) => {
    visible.length = 0
    const patch = stream(v)
    const uphill = v.skyBlend ? 0 : (Math.max(0, 84 - 2 * v.centerZ) * v.cos) / v.sin
    const reach = Math.ceil((v.radius + uphill + 32) / 48)
    const i = Math.floor(v.centerX / 48), j = Math.floor(v.centerY / 48)
    for (let u = i - reach; u <= i + reach; u++) {
      for (let a = j - reach; a <= j + reach; a++) {
        const grove = patch(u, a)
        if (grove?.length) visible.push(grove)
      }
    }
    return visible
  }
}
