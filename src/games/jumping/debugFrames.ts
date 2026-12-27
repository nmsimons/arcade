/**
 * Test builds watch what a frame drew through these events, instead of patching
 * Canvas 2D calls that a WebGL renderer would never make. Every renderer reports
 * the same moments with the same transforms. Off unless localStorage
 * `jumping:debug-frames` is '1', which only browser tests set; read once at load.
 */
const enabled = typeof window !== 'undefined' && (() => {
  try { return window.localStorage.getItem('jumping:debug-frames') === '1' } catch { return false }
})()

/**
 * Whether reports are on. A presented WebGL frame cannot be read back, so with
 * reports on the game also copies each WebGL frame onto its 2D canvas as it is
 * drawn (worldRenderer.ts), where tests read pixels whichever renderer drew.
 */
export const framesReported = enabled

/**
 * The 3D renderer records a frame on a plain size, not a canvas: handing its recording a real canvas would turn on
 * the cached rasters some artwork draws through on Canvas (subpixelRaster.ts) and change what it draws. Its frames
 * are still the game canvas's, so it says which canvas its recording stands for, and every report names that one.
 */
const stoodFor = new WeakMap<object, HTMLCanvasElement>()
const named = <T extends object>(canvas: T) => (stoodFor.get(canvas) ?? canvas) as T

/** From now on a report made on `recording` names `canvas`. Nothing unless reports are on. */
export function reportAs(recording: object | null, canvas: HTMLCanvasElement | null | undefined) {
  if (enabled && recording && canvas) stoodFor.set(recording, canvas)
}

/** Detail of `jumping-wall`: the course wall was drawn, with the world's transform (the camera, in device pixels). */
export interface WallReport { canvas: HTMLCanvasElement | OffscreenCanvas; transform: DOMMatrix }
/** Use the full-precision world origin for contacts and the drawn body transform for pixel checks. */
export interface HeadReport {
  canvas: HTMLCanvasElement | OffscreenCanvas
  origin: { x: number; y: number }
  body: DOMMatrix
  head: [number, number]
  alpha: number
  ink: string
}

/** Once per drawn world: the course wall fills the level, so its transform is the camera.
 * A recording for the WebGL renderer has no canvas and reports nothing; that
 * renderer reports each frame it draws instead. */
export function reportWall(canvas: WallReport['canvas'] | null, transform: () => DOMMatrix) {
  if (enabled && canvas) window.dispatchEvent(new CustomEvent<WallReport>('jumping-wall', { detail: { canvas: named(canvas), transform: transform() } }))
}

/** A robot or the player's head, where the browser tests locate the drawn figure. */
export function reportHead(canvas: HeadReport['canvas'], body: () => DOMMatrix, head: readonly [number, number], alpha: number, ink: string, actor: HeadReport['origin']) {
  if (!enabled) return
  const origin = { x: actor.x, y: actor.y }
  window.dispatchEvent(new CustomEvent<HeadReport>('jumping-head', {
    detail: { canvas: named(canvas), origin, body: body(), head: [head[0], head[1]], alpha, ink },
  }))
}

/** Detail of `jumping-display`: a digital display was drawn, `transform` at its corner, `color` that of its lit face. */
export interface DisplayReport { canvas: HTMLCanvasElement | OffscreenCanvas; transform: DOMMatrix; value: string; color: string }

/** A display's reading, as drawn: tests read clocks and counters from this rather than decoding segments. */
export function reportDisplay(canvas: DisplayReport['canvas'], transform: () => DOMMatrix, value: string, color: string) {
  if (enabled) window.dispatchEvent(new CustomEvent<DisplayReport>('jumping-display', { detail: { canvas: named(canvas), transform: transform(), value, color } }))
}
