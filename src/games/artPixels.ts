// Shared world rendering policy. See docs/game-resolution.md.
export const REDUCED_PIXEL_BUDGET = 1_000_000

/**
 * The backing scale to draw at, given the largest the budgets allow: the screen's own density when it fits, and
 * otherwise the largest that covers a whole number of device pixels per canvas pixel (half of it, a third...). The
 * canvas is shown with nearest-neighbour scaling, so a world drawn below the screen's density reads as
 * crisp, even pixels rather than a bilinear smear. A fractional scale such as 1.2 on a DPR 2 screen would stretch
 * alternate pixels unevenly; it costs more pixels than 1 and looks no sharper.
 */
export function crispPixelRatio(maximum: number, dpr = 1) {
  if (maximum >= dpr - 1e-6) return dpr
  return dpr / Math.ceil(dpr / Math.max(1e-3, maximum) - 1e-6)
}

/**
 * Allow a 4K frame at native density. Budget lighting and shadows separately.
 */
export const ART_PIXEL_BUDGET = 8_400_000

/**
 * The backing scale for world art: the screen's own density when the art budget allows, and otherwise a
 * whole fraction of it (`crispPixelRatio`). With reduced quality use at most one sample per CSS pixel.
 */
export function artPixelRatio(width: number, height: number, dpr = 1, reduced = false) {
  const budget = reduced ? REDUCED_PIXEL_BUDGET : ART_PIXEL_BUDGET
  const maximum = Math.sqrt(budget / Math.max(1, width * height))
  return crispPixelRatio(Math.min(reduced ? 1 : dpr, maximum), dpr)
}

/** Device pixels per art pixel: 0 (Auto) follows the budgets (and Performance mode) alone. */
export const ART_PIXEL_SIZES = [0, 1, 2, 3] as const
export type ArtPixelSize = typeof ART_PIXEL_SIZES[number]
/**
 * The game's look: each art pixel two device pixels wide, so thin parts read as bold, even blocks rather than
 * hairlines (on a Retina screen, one art pixel per point). Developer overrides are local to each game.
 */
export const DEFAULT_ART_PIXEL_SIZE: ArtPixelSize = 2
/** Parse a game’s saved developer setting, falling back to the suite default. */
export const parseArtPixelSize = (stored: string | null): ArtPixelSize =>
  ART_PIXEL_SIZES.find(size => String(size) === stored) ?? DEFAULT_ART_PIXEL_SIZE

/**
 * The backing scale with `size` device pixels to each art pixel: never sharper than the
 * budgets (`budgeted`, already a crisp ratio) allow, so a forced size cannot cost more than Auto. Each candidate is a
 * whole fraction of `dpr`, so the smaller of the two is too.
 */
export function forcedPixelRatio(budgeted: number, dpr: number, size: ArtPixelSize | 4) {
  return size > 0 ? Math.min(budgeted, dpr / size) : budgeted
}

/** Chopper Valley and L.A.B. share Auto and the same whole-device-pixel overrides. */
export const DISPLAY_PIXEL_SIZES = [...ART_PIXEL_SIZES, 4] as const
export type DisplayPixelSize = typeof DISPLAY_PIXEL_SIZES[number]
/** Aim for about 800 art pixels across a wide room, or 400 high in a short window.
 * Limit the target to 1–2 CSS pixels per block and keep at least two device pixels
 * for the art style. Only the viewport can change the target during a game.
 * Both renderers supply a budget already rounded to a whole device-pixel step. */
export function displayPixelSize(budget: number, dpr: number, width: number, height: number, size: DisplayPixelSize = 0) {
  const css = Math.max(1, Math.min(2, width / 800, height / 400))
  const auto = Math.max(2, Math.round(css * dpr))
  return Math.max(size || auto, Math.round(dpr / budget))
}

export function worldSize(width: number, height: number, dpr: number, reduced: boolean, size: ArtPixelSize = DEFAULT_ART_PIXEL_SIZE) {
  const ratio = forcedPixelRatio(artPixelRatio(width, height, dpr, reduced), dpr, size)
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  }
}

/** Snap only the view used for drawing. Keep input, simulation and camera tracking continuous. */
export function snapCamera(value: number, pixelsPerUnit: number) {
  return Math.round(value * pixelsPerUnit) / pixelsPerUnit
}
