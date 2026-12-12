/**
 * Structure as solids (docs/jumping-3d-renderer.md, section 5): every terrain piece is its side-view outline pushed
 * straight through the room, from the cut to the back wall. Faces come from the exposed boundary of the union of
 * touching pieces, never from the seams between an author's rectangles: each exposed edge becomes a quad through
 * the depth, a top, an end or an underside by the way it faces, in its material's value for that face. The front at
 * the cut is the terrain's own artwork, drawn on the cut plane, so it is not part of this mesh.
 */
import { polygonPoints } from '../geometry.ts'
import { exposedBoundary } from '../lightingBoundary.ts'
import type { TerrainEdge } from '../lightingBoundary.ts'
import { levelHeight } from '../level.ts'
import type { JumpLevel } from '../level.ts'
import type { Platform } from '../model.ts'
import { CUT_Z, WALL_Z } from './space.ts'
import { MeshBuilder } from './meshes.ts'
import { dayFaces, faceValue, materialFaces } from './palette3d.ts'
import { bezierKey } from '../terrainCurves.ts'
import { groundCoverTone } from '../terrainGroundCover.ts'

/** Far enough past the room that the mass around it fills any view, as the lighting's own casters reach. */
const MARGIN = 1200

/** The room's solids: its authored pieces and the enclosing floor, ceiling and side walls, finite. */
export function structureShapes(level: JumpLevel): Platform[] {
  const width = level.width, height = levelHeight(level)
  return [...level.platforms,
    { x: -MARGIN, y: height, w: width + MARGIN * 2, h: MARGIN, ...(level.floorMaterial ? { material: level.floorMaterial } : {}) },
    { x: -MARGIN, y: -MARGIN, w: width + MARGIN * 2, h: MARGIN },
    { x: -MARGIN, y: 0, w: MARGIN, h: height },
    level.goal?.kind === 'walk-off' ? { x: width, y: level.goal.y, w: MARGIN, h: MARGIN } : { x: width, y: 0, w: MARGIN, h: height }]
}

/** Each piece's exposed edges, with the piece they belong to. */
export function exposedEdges(shapes: readonly Platform[]) {
  const out: { edge: TerrainEdge; shape: Platform }[] = []
  shapes.forEach((shape, i) => {
    const points = polygonPoints(shape)
    const edges = points.map((p, j): TerrainEdge => [p, points[(j + 1) % points.length]])
    const others = shapes.filter((other, j) => i !== j && shape.x <= other.x + other.w && shape.x + shape.w >= other.x
      && shape.y <= other.y + other.h && shape.y + shape.h >= other.y)
    for (const edge of exposedBoundary(edges, others)) out.push({ edge, shape })
  })
  return out
}

/** Today's glaze over frictionless terrain (slickTerrain.ts), `rgba(120, 196, 232, .8)`. */
const SLICK_COAT = [120, 196, 232] as const, SLICK_ALPHA = .8
/**
 * What a face is made of at its surface, through its depth, where today's side view draws a treatment along the
 * piece's edge: a frictionless piece's glaze on every exposed face (its top is what is slick), and a ground cover on
 * the piece's tops. Today's art on the front at the cut is kept as it is.
 */
function surfaceColor(shape: Platform, face: string, ny: number) {
  if (shape.frictionless) {
    const n = parseInt(face.slice(1, 7), 16), rgb = [n >> 16 & 255, n >> 8 & 255, n & 255]
    return '#' + rgb.map((c, i) => Math.round(c + (SLICK_COAT[i] - c) * SLICK_ALPHA).toString(16).padStart(2, '0')).join('')
  }
  if (shape.groundCover && shape.groundCover !== 'none' && ny < -.2) return groundCoverTone(shape.groundCover)
  return face
}

/**
 * The structure's faces through the room's depth, as mesh vertices: the authored pieces first, then the room's
 * enclosure (floor mass, ceiling and side walls), so the sun's map can take the authored ones alone.
 */
export function buildStructure(level: JumpLevel, day: boolean, builder = new MeshBuilder()) {
  builder.reset()
  const shapes = structureShapes(level), authored = new Set<Platform>(level.platforms)
  const edges = exposedEdges(shapes)
  let authoredCount = 0
  for (const pass of [true, false]) {
    for (const { edge: [a, b], shape } of edges) {
      if (authored.has(shape) !== pass) continue
      const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy)
      if (length < 1e-6) continue
      // polygonPoints winds with the interior on the left: outward is to the right.
      const nx = dy / length, ny = -dx / length
      const color = surfaceColor(shape, faceValue(day ? dayFaces(shape.material) : materialFaces(shape.material), nx, ny), ny)
      builder.quad([a[0], a[1], CUT_Z], [b[0], b[1], CUT_Z], [b[0], b[1], WALL_Z], [a[0], a[1], WALL_Z], [nx, ny, 0], color)
    }
    if (pass) authoredCount = builder.count
  }
  return { vertices: builder.copy(), authoredCount }
}

/** The thickest slab that still reads as a deck, and the bay its front is divided into, as near as a whole number allows. */
const DECK_THICKNESS = 45, BAY = 90, JOINT = 2
/**
 * The joints dividing each deck's front into its bays: a thin, plain, free-standing rectangle (touching no other
 * piece) of up to 45 units, split into equal bays of about 90. Each joint is a 2 unit fill one step darker than the
 * front (its end value), the full height of the front, and nothing else.
 */
export function deckJoints(platforms: readonly Platform[]) {
  const joints: { x: number; y: number; w: number; h: number; color: string }[] = []
  for (const b of platforms) {
    if (b.h > DECK_THICKNESS || b.profile || bezierKey(b)) continue
    // A rectangle saved as a polygon is still a plain deck.
    if (b.polygon && !polygonPoints(b).every(([x, y]) => (x === b.x || x === b.x + b.w) && (y === b.y || y === b.y + b.h))) continue
    if (platforms.some(o => o !== b && b.x <= o.x + o.w && b.x + b.w >= o.x && b.y <= o.y + o.h && b.y + b.h >= o.y)) continue
    const bays = Math.max(1, Math.round(b.w / BAY)), color = materialFaces(b.material).end
    for (let k = 1; k < bays; k++) joints.push({ x: Math.round(b.x + b.w * k / bays) - JOINT / 2, y: b.y, w: JOINT, h: b.h, color })
  }
  return joints
}
