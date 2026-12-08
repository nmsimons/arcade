import type { LightingView } from './lightingRender.ts'

export const LIGHTING_BUFFER_BUDGET = 64 * 1024 * 1024
export const ENVIRONMENT_FIELD_MARGIN = 64
export const ENVIRONMENT_NOISE_SIZE = 64
// Leave room for retained shadow vertices rather than spending the entire
// allowance on pixels. Actual allocations retain the renderer's final guard.
const GEOMETRY_RESERVE = 1024 * 1024

/**
 * The most pixels the regional air field (environmentLighting.ts) has in a Canvas renderer's frame (the studio, the
 * bus endings): beside Canvas's own buffers a field at the light field's full resolution passed the 64 MiB budget
 * (75.8 MiB at 1789 by 1118). The WebGL frame, which plays the game, keeps the light field's full resolution.
 */
export const ENVIRONMENT_CANVAS_FIELD_PIXELS = 500_000
/** The air field's scale for a view, at most `fieldPixels` pixels: the light field's by default. */
export const environmentFieldScale = (width: number, height: number, fieldPixels: number = LIGHTING_PIXEL_BUDGET.ordinary) =>
  Math.min(1, Math.sqrt(fieldPixels / Math.max(1, width * height)))

/** In a Canvas renderer's frame: the retained air field (with its margin), the scratch each opening's daylight is
 * drawn in (and, with GPU lighting, its resolve, so then at least the view's size), the small readable field, native
 * ambient, and the noise tile (environmentLighting.ts). */
export function environmentBufferBytes(view: LightingView, gpu = false) {
  const scale = environmentFieldScale(view.width, view.height, ENVIRONMENT_CANVAS_FIELD_PIXELS), margin = ENVIRONMENT_FIELD_MARGIN * 2
  const field = (Math.ceil(view.width * scale) + margin) * (Math.ceil(view.height * scale) + margin)
  const small = Math.min(1, 512 / Math.max(view.width, view.height))
  return 4 * (field + (gpu ? Math.max(field, view.width * view.height) : field) + Math.ceil(view.width * small) * Math.ceil(view.height * small)
    + view.width * view.height + ENVIRONMENT_NOISE_SIZE * ENVIRONMENT_NOISE_SIZE)
}

/** RGBA atlas, R8 resolve, four-sample R8/stencil, and four Canvas scratch
 * surfaces. Keep this consistent with GpuLightingField's allocation counter. */
export function gpuLightingBufferBytes(view: LightingView, regional = false, vertexBytes = GEOMETRY_RESERVE) {
  return view.width * view.height * (8 + 1 + 4 * 2 + 16) + vertexBytes + (regional ? environmentBufferBytes(view, true) : 0)
}

/** Pixels a frame may have: reduced quality, ordinary, and plain daylight (no
 * Night mode, lamps or region lighting), which needs no lighting buffers. The
 * game does not ask for the plain-daylight budget yet: it is enabled only once
 * a DPR 2 profile shows it costs no frame rate (docs/jumping-look-plan.md, 6.3). */
export const LIGHTING_PIXEL_BUDGET = { reduced: 1_000_000, ordinary: 2_000_000, plainDaylight: 4_000_000 } as const

/**
 * The backing scale to draw at, given the largest the budgets allow: the screen's own density when it fits, and
 * otherwise the largest that covers a whole number of device pixels per canvas pixel (half of it, a third...). The
 * canvas is shown with nearest-neighbour scaling (jumping.css), so a world drawn below the screen's density reads as
 * crisp, even pixels rather than a bilinear smear. A fractional scale such as 1.2 on a DPR 2 screen would stretch
 * alternate pixels unevenly; it costs more pixels than 1 and looks no sharper.
 */
export function crispPixelRatio(maximum: number, dpr = 1) {
  if (maximum >= dpr - 1e-6) return dpr
  return dpr / Math.ceil(dpr / Math.max(1e-3, maximum) - 1e-6)
}

/**
 * The most pixels the WebGL frame draws its artwork at: a 4K screen at 200%. Its lighting does not grow with it: the
 * light field and each lamp's shadow mask stay within the ordinary lighting budget (`lightFieldScale`), and are
 * smoothed up to the frame, so the art keeps the screen's full detail for a fraction of the lighting's cost.
 */
export const ART_PIXEL_BUDGET = 8_400_000

/**
 * The backing scale for a frame WebGL draws: the screen's own density when the art budget allows, and otherwise a
 * whole fraction of it (`crispPixelRatio`). With reduced quality it falls back to the lighting's reduced budget,
 * as Canvas does.
 */
export function artPixelRatio(width: number, height: number, dpr = 1, reduced = false) {
  if (reduced) return crispPixelRatio(lightingPixelRatio(width, height, dpr, true), dpr)
  return crispPixelRatio(Math.min(dpr, Math.sqrt(ART_PIXEL_BUDGET / Math.max(1, width * height))), dpr)
}

/** Device pixels per art pixel: 0 (Auto) follows the budgets (and Performance mode) alone. */
export const ART_PIXEL_SIZES = [0, 1, 2, 3] as const
export type ArtPixelSize = typeof ART_PIXEL_SIZES[number]
/**
 * The game's look: each art pixel two device pixels wide, so thin parts read as bold, even blocks rather than
 * hairlines (on a Retina screen, one art pixel per point). The developer panel can choose another size, kept in
 * `jumping:art-pixel-size`; the browser specs keep Auto, which their pixel probes were written for.
 */
export const DEFAULT_ART_PIXEL_SIZE: ArtPixelSize = 2
/** The size stored in `jumping:art-pixel-size`, or the default. */
export const parseArtPixelSize = (stored: string | null): ArtPixelSize =>
  ART_PIXEL_SIZES.find(size => String(size) === stored) ?? DEFAULT_ART_PIXEL_SIZE

/**
 * The backing scale with `size` device pixels to each art pixel: never sharper than the
 * budgets (`budgeted`, already a crisp ratio) allow, so a forced size cannot cost more than Auto. Each candidate is a
 * whole fraction of `dpr`, so the smaller of the two is too.
 */
export function forcedPixelRatio(budgeted: number, dpr: number, size: ArtPixelSize) {
  return size > 0 ? Math.min(budgeted, dpr / size) : budgeted
}

/** The light field's size as a fraction of a WebGL frame `width` by `height` pixels: within the ordinary lighting budget. */
export function lightFieldScale(width: number, height: number) {
  return Math.min(1, Math.sqrt(LIGHTING_PIXEL_BUDGET.ordinary / Math.max(1, width * height)))
}

/** Choose the largest backing size within the ordinary pixel and GPU budgets.
 * Test rounded dimensions: rounding up each edge can otherwise exceed a cap. */
export function lightingPixelRatio(width: number, height: number, dpr = 1, reduced = false, regionalGpu = false, plainDaylight = false) {
  const budget = reduced ? LIGHTING_PIXEL_BUDGET.reduced : plainDaylight && !regionalGpu ? LIGHTING_PIXEL_BUDGET.plainDaylight : LIGHTING_PIXEL_BUDGET.ordinary
  const maximum = Math.min(dpr, reduced ? 1 : 2, Math.sqrt(budget / Math.max(1, width * height)))
  if (!regionalGpu) return maximum
  const fits = (ratio: number) => gpuLightingBufferBytes({ width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)), x: 0, y: 0, zoom: 1 }, true) <= LIGHTING_BUFFER_BUDGET
  if (fits(maximum)) return maximum
  let low = 0, high = maximum
  for (let i = 0; i < 24; i++) { const middle = (low + high) / 2; if (fits(middle)) low = middle; else high = middle }
  return low
}
