import {
  ART_PIXEL_SIZES,
  artPixelRatio,
  crispPixelRatio,
  forcedPixelRatio,
} from '../artPixels.ts'

export const FLIGHT_PIXEL_SIZES = [...ART_PIXEL_SIZES, 4] as const
type FlightPixelSize = (typeof FLIGHT_PIXEL_SIZES)[number]
const pixelSizeKey = 'chopper-valley:art-pixel-size'
const auto = 0

export function storedPixelSize() {
  try {
    const stored = localStorage.getItem(pixelSizeKey)
    return FLIGHT_PIXEL_SIZES.find(size => String(size) === stored) ?? auto
  } catch {
    return auto
  }
}

export function storePixelSize(size: FlightPixelSize) {
  try {
    localStorage.setItem(pixelSizeKey, String(size))
  } catch {
    // The selection still applies for this session.
  }
}

// Keep the original fill-rate ceiling for both canvases. Only the world uses
// L.A.B.'s art pixels. Camera projection and instruments stay in CSS pixels.
const pixelBudget = 2_400_000

export function flightCanvasSizer(world: HTMLCanvasElement, instruments: CanvasRenderingContext2D) {
  const hud = instruments.canvas
  let lastWidth = 0,
    lastHeight = 0,
    lastDpr = 0,
    lastReduced = false,
    lastSize: FlightPixelSize = auto

  return (
    width: number,
    height: number,
    dpr: number,
    reduced: boolean,
    size: FlightPixelSize = auto,
  ) => {
    if (width === lastWidth && height === lastHeight && dpr === lastDpr && reduced === lastReduced && size === lastSize)
      return false
    lastWidth = width
    lastHeight = height
    lastDpr = dpr
    lastReduced = reduced
    lastSize = size

    const hudScale = Math.min(2, dpr, Math.sqrt(pixelBudget / (width * height)))
    const budget = reduced ? artPixelRatio(width, height, dpr, true) : crispPixelRatio(hudScale, dpr)
    // Aim for two CSS pixels per block. Both budgets already use whole
    // device-pixel steps, so Auto can report the actual step even in reduced mode.
    const autoSize = Math.max(Math.round(2 * dpr), Math.round(dpr / budget))
    const scale = size === auto ? dpr / autoSize : forcedPixelRatio(budget, dpr, size)
    resize(world, width, height, scale)
    resize(hud, width, height, hudScale)
    instruments.setTransform(hud.width / width, 0, 0, hud.height / height, 0, 0)
    return { autoSize }
  }
}

function resize(canvas: HTMLCanvasElement, width: number, height: number, scale: number) {
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
}
