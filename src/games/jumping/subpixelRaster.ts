/**
 * Wall art drawn once into a raster of its own and placed at its exact position, a fraction of a pixel included.
 *
 * Canvas puts text on the pixel grid: a line of lettering's baseline lands on a whole device pixel, so drawn
 * straight into a frame it jumps a pixel at a time while the wall behind it slides smoothly, and it visibly
 * shifts against the wall as the camera moves. Here the camera's fraction of a pixel is left out of the raster,
 * which is drawn on whole pixels as Canvas draws text, and given back when the raster is placed (filtered), so
 * the art moves with everything else. Text keeps the browser's own glyph rendering.
 *
 * The raster is also the same under any clip. Chrome rasterizes small paths (lettering, a dashed border, a clip's
 * cut-outs) differently when a clip cuts them, by up to a fifth of their ink deep inside the clip, and the
 * daylight cache redraws a clipped patch around moving actors over a frame drawn whole
 * (jumpingExposureCorrection.dev.spec); a copied raster is the same in both.
 *
 * A raster is kept per owner and role while the zoom, rotation and its `key` and `art` stay the same, so a moving
 * camera reuses it. Contexts that are not an HTML canvas (the WebGL recorder, unit tests) take the drawing
 * directly; the WebGL renderer places its own text the same way (webgl/sprites.ts).
 */
export interface RasterBox { x: number; y: number; w: number; h: number }
interface Raster { key: string; art: object | null; cpu: boolean; canvas: HTMLCanvasElement }

const rasters = new WeakMap<object, Map<string, Raster>>()
/** Owners named by a string (art rebuilt each frame, such as a door's placard) get a stable stand-in object. */
const named = new Map<string, object>()
const MOST_NAMED = 512
/** Larger areas on screen (in device pixels) are drawn directly. */
const MOST_RASTER_PIXELS = 4_000_000

/**
 * The camera's whole-pixel and fractional offsets: the raster is drawn at the first and placed at the sum.
 * Exported for tests: the fraction is everything the raster leaves out.
 */
export function splitOffset(value: number) { const whole = Math.floor(value); return { whole, fraction: value - whole } }

/**
 * Draws `paint` (in the context's current units, covering `box`) through a cached raster placed at the exact
 * sub-pixel position. `key` and `art` name everything else the drawing depends on: when either changes, the
 * raster is redrawn.
 */
export function drawSubpixelRaster(ctx: CanvasRenderingContext2D, owner: object | string, role: string, box: RasterBox, key: string, art: object | null,
  paint: (target: CanvasRenderingContext2D) => void) {
  // Drawn directly, the art's clips and styles stay inside it, as they do in its own raster.
  const direct = () => { ctx.save(); paint(ctx); ctx.restore() }
  if (typeof HTMLCanvasElement === 'undefined' || !(ctx.canvas instanceof HTMLCanvasElement)) { direct(); return }
  const m = ctx.getTransform(), x = splitOffset(m.e), y = splitOffset(m.f)
  const corners = [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]]
  const xs = corners.map(([u, v]) => m.a * u + m.c * v + x.whole), ys = corners.map(([u, v]) => m.b * u + m.d * v + y.whole)
  // A pixel of margin keeps every edge's antialiasing inside the raster.
  const left = Math.floor(Math.min(...xs)) - 1, top = Math.floor(Math.min(...ys)) - 1
  const w = Math.ceil(Math.max(...xs)) + 1 - left, h = Math.ceil(Math.max(...ys)) + 1 - top
  if (!(w > 0 && h > 0) || w * h > MOST_RASTER_PIXELS) { direct(); return }
  if (typeof owner === 'string') {
    let stand = named.get(owner)
    if (!stand) {
      if (named.size >= MOST_NAMED) named.delete(named.keys().next().value!)
      stand = {}; named.set(owner, stand)
    }
    owner = stand
  }
  let roles = rasters.get(owner)
  if (!roles) { roles = new Map(); rasters.set(owner, roles) }
  // A context read back on the CPU gets a CPU raster, so the copy never crosses between CPU and GPU memory.
  const cpu = !!ctx.getContextAttributes?.().willReadFrequently
  const full = `${m.a}:${m.b}:${m.c}:${m.d}:${x.whole - left}:${y.whole - top}:${w}:${h}:${box.x}:${box.y}:${box.w}:${box.h}:${key}`
  let raster = roles.get(role)
  if (raster?.key !== full || raster.art !== art || raster.cpu !== cpu) {
    // A context keeps the attributes it was first made with, so a mode change needs a new canvas.
    const canvas = raster?.cpu === cpu ? raster.canvas : ctx.canvas.ownerDocument.createElement('canvas')
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    const target = canvas.getContext('2d', { willReadFrequently: cpu })!
    target.save(); target.resetTransform(); target.clearRect(0, 0, w, h)
    target.setTransform(m.a, m.b, m.c, m.d, x.whole - left, y.whole - top)
    paint(target)
    target.restore()
    raster = { key: full, art, cpu, canvas }
    roles.set(role, raster)
  }
  ctx.save(); ctx.resetTransform(); ctx.imageSmoothingEnabled = true
  ctx.drawImage(raster.canvas, 0, 0, w, h, left + x.fraction, top + y.fraction, w, h)
  ctx.restore()
}
