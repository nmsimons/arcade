import { DISPLAY_PIXEL_SIZES, type DisplayPixelSize } from '../artPixels.ts'

const key = 'jumping:art-pixel-size'

/** Absent or unrecognised preferences use the same Auto setting as Chopper Valley. */
export function storedArtPixelSize(): DisplayPixelSize {
  try {
    const stored = localStorage.getItem(key)
    return DISPLAY_PIXEL_SIZES.find(size => String(size) === stored) ?? 0
  } catch { return 0 }
}

export function storeArtPixelSize(size: DisplayPixelSize) {
  try { localStorage.setItem(key, String(size)) } catch { /* Keep the choice for this visit. */ }
}
