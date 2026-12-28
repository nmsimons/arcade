import type { Player } from './characterTypes.ts'

/**
 * Thin artwork on the canvas's pixel grid. The world is shown without smoothing at a whole number of device pixels
 * per canvas pixel (lightingBudget.ts `crispPixelRatio`), and the play camera sits on whole canvas pixels
 * (UntitledJumpingGame.tsx), so a few-pixel part drawn at a fractional position reads as an uneven smear: one rung a
 * solid line, the next a soft double one. Parts filled through `fillSnappedRect` are a whole number of pixels (at
 * least one) and start on a pixel, so a row of them keeps an even rhythm. Each is rounded on its own, so it stays
 * within half a pixel of where gameplay puts it; parts that must share an edge (a ladder's rungs and rails, a crate's
 * face and its bevels) are laid out inside one `snapRect` instead. A context turned by a whole quarter turn, or
 * mirrored, snaps too; at any other angle the rectangle is filled as given. Both renderers see the same calls: the
 * WebGL recorder reports the device transform as Canvas does.
 */
export interface PixelGrid {
  /** Upright and unmirrored: the context's x and y run along the device's. */
  aligned: boolean
  /** Upright, or turned by a whole quarter turn or mirrored: either way rectangles stay rectangles of pixels. */
  square: boolean
  /** Device pixels per unit of the context. */
  scale: number
  a: number; b: number; c: number; d: number; e: number; f: number
}
/**
 * How far past a pixel boundary (in pixels) a value is still counted as on it. Chrome reports a context's transform
 * in single precision (a zoom of .7 reads .699999988), which puts a world coordinate of a thousand or two a few
 * hundred-thousandths of a pixel short; the WebGL recorder keeps full precision. Without this margin the two
 * renderers round such a line or part to neighbouring pixels.
 */
export const PIXEL_TOLERANCE = 1e-3
const EPSILON = 1e-9

/** The frame's camera remainder belongs to the drawing alone. Queries for
 * an actor's world position (including contact diagnostics) keep its origin. */
type Origin = { x: number; y: number }
const origins = new WeakMap<Origin, Origin>()
export function setDrawOrigin(body: Origin, origin: Origin | null) {
  if (origin) origins.set(body, origin)
  else origins.delete(body)
}
export const drawOrigin = (body: Origin) => origins.get(body) ?? body

/** Ignore the small velocities of a settled pile. While a crate slides, its
 * pusher shares its fractional horizontal travel. Rounding the body alone
 * makes planted feet slide backwards between one-pixel hops. */
export const crateSliding = (crate: { vx: number }) => Math.abs(crate.vx) > .1
export function pushingSlidingCrate(actor: Player) {
  const push = actor.contacts?.push, prop = push?.collider.prop
  return actor.grounded && !!push?.effort && prop?.kind === 'box' && !prop.gadget && crateSliding(prop)
}

/** The context's device transform, and whether parts drawn in it can sit on whole pixels. */
export function pixelGrid(ctx: CanvasRenderingContext2D): PixelGrid {
  const { a, b, c, d, e, f } = ctx.getTransform()
  const aligned = Math.abs(b) < EPSILON && Math.abs(c) < EPSILON && a > 0 && Math.abs(a - d) < EPSILON
  const square = aligned
    || (Math.abs(b) < EPSILON && Math.abs(c) < EPSILON && Math.abs(Math.abs(a) - Math.abs(d)) < EPSILON && a !== 0)
    || (Math.abs(a) < EPSILON && Math.abs(d) < EPSILON && Math.abs(Math.abs(b) - Math.abs(c)) < EPSILON && b !== 0)
  return { aligned, square, scale: Math.hypot(a, b) || 1, a, b, c, d, e, f }
}

/** Rounds a device span from `low` to `high` onto whole pixels: its size rounded (at least one), its middle kept. */
function snapDeviceSpan(low: number, high: number): [number, number] {
  const pixels = Math.max(1, Math.round(high - low))
  const first = Math.round((low + high) / 2 - pixels / 2 + PIXEL_TOLERANCE)
  return [first, first + pixels]
}

/**
 * The rectangle at `x`, `y`, `w` by `h` in the context's units, moved and sized onto whole device pixels when the
 * grid is square (see the module note), as `[x, y, w, h]` in the same units. Unchanged otherwise.
 */
export function snapRect(grid: PixelGrid, x: number, y: number, w: number, h: number): [number, number, number, number] {
  if (!grid.square) return [x, y, w, h]
  const { a, b, c, d, e, f } = grid
  if (grid.aligned) {
    // Upright, the common case: one scale and offset per axis, so the result is exact to the last bit.
    const [left, right] = snapDeviceSpan(x * a + e, (x + w) * a + e), [top, bottom] = snapDeviceSpan(y * a + f, (y + h) * a + f)
    return [(left - e) / a, (top - f) / a, (right - left) / a, (bottom - top) / a]
  }
  const toDevice = (px: number, py: number) => [a * px + c * py + e, b * px + d * py + f]
  const [x0, y0] = toDevice(x, y), [x1, y1] = toDevice(x + w, y + h)
  const [left, right] = snapDeviceSpan(Math.min(x0, x1), Math.max(x0, x1))
  const [top, bottom] = snapDeviceSpan(Math.min(y0, y1), Math.max(y0, y1))
  const det = a * d - b * c
  const toLocal = (dx: number, dy: number) => [(d * (dx - e) - c * (dy - f)) / det, (a * (dy - f) - b * (dx - e)) / det]
  const [u0, v0] = toLocal(left, top), [u1, v1] = toLocal(right, bottom)
  return [Math.min(u0, u1), Math.min(v0, v1), Math.abs(u1 - u0), Math.abs(v1 - v0)]
}

/** `size` in the context's units rounded to a whole number of device pixels (at least one) on a square grid. */
export function snapLength(grid: PixelGrid, size: number) {
  return grid.square ? Math.max(1, Math.round(size * grid.scale)) / grid.scale : size
}

/** Fills a rectangle on whole device pixels when the grid is square (see the module note). */
export function fillSnappedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, grid = pixelGrid(ctx)) {
  ctx.fillRect(...snapRect(grid, x, y, w, h))
}

/**
 * Where a one-pixel line at `value` (in the context's units, on the x axis or the y) should be stroked so it lights
 * exactly one row or column of pixels: the centre of the pixel it falls in. Stroked at a fractional position, a
 * hairline straddles two pixels at half strength, so a lattice of them reads as a mix of crisp and faint doubled
 * lines. Unchanged unless the context is upright.
 */
export function pixelCentre(grid: PixelGrid, value: number, axis: 'x' | 'y') {
  if (!grid.aligned) return value
  const offset = axis === 'x' ? grid.e : grid.f
  // A line exactly on a pixel boundary (a zoom that makes the lattice whole pixels) takes the pixel after it,
  // whichever way floating point rounds it: drawn live or retained in a layer, it lights the same pixel.
  return (Math.floor(value * grid.scale + offset + PIXEL_TOLERANCE) + .5 - offset) / grid.scale
}
