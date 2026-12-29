// Both maps cover the same ground at either resolution. Snap the light to
// the grid we actually allocated, independently of the world art pixels.
export const standardSize = 2048
export const highSize = 4096

export function shadowLimit(gl: WebGL2RenderingContext) {
  const viewport: Int32Array = gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  return Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), viewport[0], viewport[1])
}

export function shadowMaps<T extends { dispose(): void }>(
  maximum: number,
  allocate: (size: number, close: boolean) => T | null,
  promote?: (map: T) => void,
  startHigh = true,
) {
  const large = startHigh && maximum >= highSize ? allocate(highSize, false) : null
  const first = large ?? allocate(standardSize, false)
  if (!first) throw Error('Depth buffer unavailable')
  let landscape: T = first
  let size = large ? highSize : standardSize
  // Never keep probing an allocation the device has already refused.
  let preferred = !startHigh && maximum >= highSize ? highSize : size
  let requested = size
  let near: T | null | undefined
  function resize(next: number) {
    requested = next
    if (size === next) return
    // At 4K the close map is already 2K. Reuse it during a slowdown
    // instead of allocating another texture under memory pressure.
    const reuse = next === standardSize && size === highSize && near
    const map = reuse || allocate(next, false)
    if (!map) {
      if (next === highSize) preferred = requested = standardSize
      return
    }
    if (reuse) promote?.(map)
    else near?.dispose()
    near = undefined
    landscape.dispose()
    landscape = map
    size = next
  }
  return {
    get landscape() { return landscape },
    get near() { return near },
    prepare(close: boolean, reduced: boolean, high = true) {
      const next = high && !reduced ? preferred : standardSize
      if (requested !== next) resize(next)
      if (reduced && near) {
        near.dispose()
        near = undefined
      }
      // Zooming out only suspends the close pass. Reduced quality releases it.
      if (close && !reduced && near === undefined) near = allocate(size / 2, true)
      return { size, close: !!near }
    },
    dispose() {
      landscape.dispose()
      near?.dispose()
    },
  }
}
