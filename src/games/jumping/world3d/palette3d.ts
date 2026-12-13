/**
 * Form before light (docs/jumping-3d-renderer.md, section 5): every face of a solid has a value from the way it
 * faces, before any lamp. Tops are the lightest, fronts the body value (today's colour, unchanged), ends a step
 * darker, anything facing down darkest. The steps are taken in CIE lightness so they look even on every material;
 * no new hues, only the material's own colour lighter or darker.
 */
import { terrainMaterial } from '../terrainMaterials.ts'
import type { TerrainMaterial } from '../terrainMaterials.ts'

export interface FaceValues { top: string; body: string; end: string; under: string }

// CIE L*a*b* (D65) to and from sRGB hex.
const linear = (v: number) => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }
const encode = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)))
const f = (t: number) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116
const fInverse = (t: number) => t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27)
const WHITE = [.95047, 1, 1.08883] as const
function lab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16)))
  const xyz = [.4124 * r + .3576 * g + .1805 * b, .2126 * r + .7152 * g + .0722 * b, .0193 * r + .1192 * g + .9505 * b]
  const [fx, fy, fz] = xyz.map((v, i) => f(v / WHITE[i]))
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}
function hexOf(l: number, a: number, b: number) {
  const fy = (l + 16) / 116, [x, y, z] = [fy + a / 500, fy, fy - b / 200].map((v, i) => fInverse(v) * WHITE[i])
  const rgb = [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z]
  return '#' + rgb.map(v => encode(v).toString(16).padStart(2, '0')).join('')
}
/** `hex` moved `step` units of CIE lightness, its hue kept. */
export function lighten(hex: string, step: number) {
  const [l, a, b] = lab(hex)
  return hexOf(Math.max(0, Math.min(100, l + step)), a, b)
}

/** Lightness steps from the body: the top a clear step up, the end a smaller step down, the underside further. */
export const FORM_STEPS = { top: 12, end: -9, under: -18 } as const

const cache = new Map<string, FaceValues>()
/** The face values of a body colour. */
export function faceValues(body: string): FaceValues {
  let values = cache.get(body)
  if (!values) {
    values = { top: lighten(body, FORM_STEPS.top), body, end: lighten(body, FORM_STEPS.end), under: lighten(body, FORM_STEPS.under) }
    cache.set(body, values)
  }
  return values
}
/**
 * Chalk's top is half the step: chalk is nearly as pale as the day wall, and at the full step its top was the wall's
 * own value (0.1 L* apart in Full Tilt and Spire II), so a ledge had no upper edge and read as a flat bar. At this it
 * sits between its front and the wall behind it.
 */
const TOP_STEPS: Partial<Record<TerrainMaterial, number>> = { chalk: 6 }
const materials = new Map<TerrainMaterial, FaceValues>()
/** A terrain material's face values. */
export function materialFaces(material: TerrainMaterial = 'stone'): FaceValues {
  let values = materials.get(material)
  if (!values) {
    const faces = faceValues(terrainMaterial(material).color), step = TOP_STEPS[material]
    values = step === undefined ? faces : { ...faces, top: lighten(faces.body, step) }
    materials.set(material, values)
  }
  return values
}

/** The value for a face whose outward normal in the side view is (nx, ny): y runs down, so a top faces (0, -1). */
export function faceValue(values: FaceValues, nx: number, ny: number) {
  if (ny < -.5) return values.top
  if (ny > .5) return values.under
  // Slopes between: a mostly upward face is a top, a steep one an end.
  return ny < -.2 ? values.top : Math.abs(nx) > .01 ? values.end : values.body
}

/** By day stone takes a warm pale cap over its cool grey body, as the Codex prototype's tops do (section 2a). */
const DAY_CAPS: Partial<Record<string, string>> = { stone: '#e4dcc9' }
/** A material's face values by day: its own, with a warm pale top where it has one. */
export function dayFaces(material?: TerrainMaterial): FaceValues {
  const values = materialFaces(material), cap = DAY_CAPS[material ?? 'stone']
  return cap ? { ...values, top: cap } : values
}

/**
 * The Codex prototype's facet tone (`ramp` in its lookTargetPalette.ts): `body` moved `step` units of CIE lightness,
 * its chroma eased off in the darks (full at L* 50 and above, never under a quarter).
 */
export function facetTone(body: string, step: number) {
  const [l, a, b] = lab(body), at = Math.max(3, l + step), k = Math.min(1, Math.max(.25, at / 50))
  return hexOf(at, a * k, b * k)
}
/** `hex` with each sRGB channel times `k`, as a shader's `rgb *= k` does. */
export function scaleColor(hex: string, k: number) {
  return '#' + [1, 3, 5].map(i => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')
}
