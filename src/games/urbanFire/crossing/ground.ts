import type { TerrainData } from './region'
import { craterHeight, lip, stretch } from './craters.ts'
import { intersects, clamp } from '../navigation.ts'
import { createWallIndex } from '../spatial.ts'
import type { Vector2, Wall } from '../types'
import { coast, sidewalk, streetDistance } from './streets.ts'
import plan from './the-crossing.json' with { type: 'json' }

const flat = { height: 0, roughness: 0 }
const smooth = (x: number) => x * x * (3 - 2 * x)
const [ox, oy] = plan.cityOrigin
// The same hardstand rectangles go into the landscape mesh.
export const hardstands = [
  [ox, oy, 1600, 1100, 0x596553],
  [5330, 3560, coast - 5330, 2480, 0x767566],
  [3710, 820, 945, 600, 0x7b765c],
]
const inside = (x: number, y: number, [u, v, w, h]: number[]) => x >= u && x <= u + w && y >= v && y <= v + h

function soil({ x, y }: Vector2) {
  if (hardstands.some((r) => inside(x, y, r))) return flat
  const rows = plan.orchards.some((r) => inside(x, y, r))
  // Anchor the field corrugations to the row phase in the fragment shader.
  const swell = 1.45 * Math.sin(0.093 * x + 0.072 * y) + 1.1 * Math.sin(0.128 * y - 0.048 * x)
  const grain = 0.48 * Math.sin(0.24 * x - 0.18 * y)
  return { height: swell + grain + (rows ? 1.55 * Math.sin(x * 0.36) : 0), roughness: rows ? 0.34 : 0.23 }
}

export const rubbleHeight = (radius: number) => 4.8 * (1 - smooth(clamp(radius, 0, 1)))
// Low ridges and scattered ruts. Sampling world coordinates keeps the
// surface under the tires fixed while the camera and wheels move.
export function roughHeight(x: number, y: number, r: number) {
  return (
    (2.7 + 1.35 * Math.sin(x * 0.13 + y * 0.07) + 1.2 * Math.sin(y * 0.19 - x * 0.11)) *
    smooth(clamp((1 - r) * 4, 0, 1))
  )
}

export function createGround(lines: number[][], cuts: Wall[], terrain: TerrainData, dirtLines?: Set<number[]>) {
  const patches = createWallIndex(
    (['shells', 'rubble', 'rough'] as const).flatMap((kind) =>
      terrain[kind].map(([x, y, w, h = w * stretch]) => ({
        x: x - w,
        y: y - h,
        width: w * 2,
        height: h * 2,
        kind,
      })),
    ),
  )
  const distance = streetDistance(lines, dirtLines)
  const access = createWallIndex(cuts)
  function base(p: Vector2) {
    const { asphalt: d, dirt } = distance(p)
    if (d <= 0 || (p.y >= plan.river.north && p.y <= plan.river.south) || access(p, 0).some((w) => intersects(p, p, w)))
      return flat
    if (dirt <= 0) {
      // The compacted wheel paths are smoother than fields. Blend the
      // shoulder into the verge without the raised lip of a paved street.
      const t = smooth(Math.min(1, -dirt / 6))
      const weight = smooth(Math.min(1, d / 17))
      const { x, y } = p
      const ruts = 0.56 * Math.sin(0.16 * x + 0.09 * y) + 0.35 * Math.sin(0.17 * y - 0.08 * x)
      if (t === 1) return { height: weight * ruts, roughness: weight * 0.095, loose: true }
      const verge = soil(p)
      return {
        height: weight * (ruts * t + verge.height * (1 - t)),
        loose: true,
        roughness: weight * (0.095 * t + verge.roughness * (1 - t)),
      }
    }
    if (d >= sidewalk) return soil(p)
    // Climb the narrow chamfer, traverse the slab, then ease onto the verge.
    const top = 3.65 * smooth(Math.min(1, d / 3)) * smooth(Math.min(1, dirt / 6))
    if (d <= 7) return { height: top, roughness: 0.18 }
    const t = smooth((d - 7) / (sidewalk - 7))
    const verge = soil(p)
    return { height: top + (verge.height - top) * t, roughness: 0.18 + (verge.roughness - 0.18) * t }
  }
  function sample(p: Vector2) {
    const surface = base(p)
    let height = surface.height,
      roughness = surface.roughness,
      coverage = 0
    for (const b of patches(p, 0)) {
      const x = (2 * (p.x - b.x)) / b.width - 1,
        y = (2 * (p.y - b.y)) / b.height - 1
      const r = Math.hypot(x, y)
      if (r >= 1) continue
      const weight = smooth(Math.min(1, (1 - r) * 3))
      if (b.kind === 'rough') {
        if (!coverage) {
          height = Math.max(height, roughHeight(p.x, p.y, r) + surface.height * (1 - weight))
          roughness = Math.max(roughness, surface.roughness + (0.46 - surface.roughness) * weight)
        }
        continue
      }
      if (weight <= coverage) continue
      coverage = weight
      // The blast removes the old curb or hillside. Blend it back only beyond the lip.
      const grit = 0.68 * Math.sin(0.4 * p.x + 0.3 * p.y)
      height =
        b.kind === 'shells'
          ? craterHeight(r, Math.atan2(y, x)) + surface.height * smooth(Math.max(0, (r - lip) / (1 - lip)))
          : surface.height + (rubbleHeight(r) + grit) * weight
      roughness = surface.roughness + ((b.kind === 'shells' ? 0.64 : 0.56) - surface.roughness) * weight
    }
    return height === surface.height && roughness === surface.roughness ? surface : { ...surface, height, roughness }
  }
  return {
    sample,
    paved: (p: Vector2) => base(p) === flat,
    jeepScale: 1.13,
  }
}
