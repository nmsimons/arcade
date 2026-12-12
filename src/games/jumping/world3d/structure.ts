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
import { faceValue, materialFaces } from './palette3d.ts'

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

/** The structure's faces through the room's depth, as mesh vertices. */
export function buildStructure(level: JumpLevel, builder = new MeshBuilder()) {
  builder.reset()
  for (const { edge: [a, b], shape } of exposedEdges(structureShapes(level))) {
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy)
    if (length < 1e-6) continue
    // polygonPoints winds with the interior on the left: outward is to the right.
    const nx = dy / length, ny = -dx / length
    const color = faceValue(materialFaces(shape.material), nx, ny)
    builder.quad([a[0], a[1], CUT_Z], [b[0], b[1], CUT_Z], [b[0], b[1], WALL_Z], [a[0], a[1], WALL_Z], [nx, ny, 0], color)
  }
  return builder.copy()
}
