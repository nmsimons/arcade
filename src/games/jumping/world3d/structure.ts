/**
 * Structure as solids (docs/jumping-3d-renderer.md, section 5): every terrain piece is its side-view outline pushed
 * straight through the room, from the cut to the back wall. Faces come from the exposed boundary of the union of
 * touching pieces, never from the seams between an author's rectangles: each exposed edge becomes a quad through
 * the depth, a top, an end or an underside by the way it faces, in its material's value for that face. The front at
 * the cut is the terrain's own artwork, drawn on the cut plane, so it is not part of this mesh.
 */
import { pointInside, polygonPoints } from '../geometry.ts'
import { exposedBoundary } from '../lightingBoundary.ts'
import type { TerrainEdge } from '../lightingBoundary.ts'
import { levelHeight } from '../level.ts'
import type { JumpLevel } from '../level.ts'
import type { Platform } from '../model.ts'
import { CUT_Z, WALL_Z } from './space.ts'
import { MeshBuilder } from './meshes.ts'
import type { Passage } from './ladders3d.ts'
import { dayFaces, faceValue, faceValues, materialFaces } from './palette3d.ts'
import { groundCoverTone } from '../terrainGroundCover.ts'
import { busRoadDrop } from '../busRoad.ts'

/** Far enough past the room that the mass around it fills any view, as the lighting's own casters reach. */
const MARGIN = 1200

/** The room's solids: its authored pieces and the enclosing floor, ceiling and side walls, finite. */
export function structureShapes(level: JumpLevel): Platform[] {
  const width = level.width, height = levelHeight(level)
  return [...level.platforms,
    { x: -MARGIN, y: height, w: width + MARGIN * 2, h: MARGIN, ...(level.floorMaterial ? { material: level.floorMaterial } : {}) },
    { x: -MARGIN, y: -MARGIN, w: width + MARGIN * 2, h: MARGIN },
    { x: -MARGIN, y: 0, w: MARGIN, h: height },
    // An outdoor ending at the right (walking off, or the bus's road away) has no wall there, only the ground going on.
    level.goal?.kind === 'walk-off' ? { x: width, y: level.goal.y, w: MARGIN, h: MARGIN }
      : level.goal?.kind === 'bus' && level.environment?.kind === 'landscape' ? groundGoingOn(level, level.goal.y + busRoadDrop(level.goal, level.platforms))
      : { x: width, y: 0, w: MARGIN, h: height }]
}

/** The ground past the level's right edge, of the stuff of the ground it continues there. */
function groundGoingOn(level: JumpLevel, y: number): Platform {
  const last = level.platforms.find(b => b.x <= level.width && b.x + b.w >= level.width && b.y <= y + 1 && b.y + b.h > y)
  return { x: level.width, y, w: MARGIN, h: MARGIN, ...(last?.material ? { material: last.material } : {}), ...(last?.groundCover ? { groundCover: last.groundCover } : {}) }
}

/** A gate can retract flush with a floor or wall. Leave coincident faces to the terrain
 * so the two surfaces never compete for the same depth. The front art is depth-tested
 * separately, just behind the cut and ahead of the gate's solid front. */
export function gateSolid(mesh: MeshBuilder, shapes: readonly Platform[], gate: Platform, front: number, id: number) {
  const { x, y, w, h } = gate, right = x + w, bottom = y + h
  const covers = shapes.filter(b => b.x <= right && b.x + b.w >= x && b.y <= bottom && b.y + b.h >= y)
  const faces = faceValues('#8f9e98')
  mesh.quad([x, y, front], [right, y, front], [right, bottom, front], [x, bottom, front], [0, 0, -1], faces.body, id)
  const corners: Point[] = [[x, y], [right, y], [right, bottom], [x, bottom]]
  const edges = corners.map((a, i): TerrainEdge => [a, corners[(i + 1) % 4]])
  for (const [a, b] of exposedBoundary(edges, covers, 0)) {
    const nx = Math.sign(b[1] - a[1]), ny = Math.sign(a[0] - b[0])
    mesh.quad([...a, front], [...b, front], [...b, WALL_Z], [...a, WALL_Z], [nx, ny, 0], faceValue(faces, nx, ny), id)
  }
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

type Point = readonly [number, number]
const EPS = .01
/** The part of a closed outline inside a box (Sutherland and Hodgman, one side of the box at a time). */
function clipToBox(points: readonly Point[], { x0, x1, y0, y1 }: Passage): Point[] {
  let out: Point[] = points.slice()
  const sides: [(p: Point) => number][] = [[p => p[0] - x0], [p => x1 - p[0]], [p => p[1] - y0], [p => y1 - p[1]]]
  for (const [inside] of sides) {
    const input = out; out = []
    for (let i = 0; i < input.length; i++) {
      const a = input[i], b = input[(i + 1) % input.length], da = inside(a), db = inside(b)
      if (da >= 0) out.push(a)
      if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
    }
    if (!out.length) break
  }
  return out
}
const signedArea = (points: readonly Point[]) => points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0) / 2
/** Where along a→b (0 to 1) the edge is inside the box, its bounds counted in, or null. */
function insideSpan(a: Point, b: Point, { x0, x1, y0, y1 }: Passage): [number, number] | null {
  let t0 = 0, t1 = 1
  const dx = b[0] - a[0], dy = b[1] - a[1]
  for (const [p, q] of [[-dx, a[0] - (x0 - EPS)], [dx, x1 + EPS - a[0]], [-dy, a[1] - (y0 - EPS)], [dy, y1 + EPS - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue }
    const t = q / p
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t)
    if (t0 > t1) return null
  }
  return t1 - t0 > 1e-6 ? [t0, t1] : null
}

/**
 * The structure's faces through the room's depth, as mesh vertices: the authored pieces first, then the room's
 * enclosure (floor mass, ceiling and side walls), so the sun's map can take the authored ones alone. Each of
 * `passages` (ladders3d.ts) is cut through the back of whatever stands in it: there a face ends at the passage's front,
 * and the passage has walls of the piece's own material from there to the back wall.
 */
export function buildStructure(level: JumpLevel, day: boolean, builder = new MeshBuilder(), passages: readonly Passage[] = []) {
  builder.reset()
  const shapes = structureShapes(level), authored = new Set<Platform>(level.platforms)
  const edges = exposedEdges(shapes)
  // The passages each piece has a share of, by area: a piece only touching one (the floor a ladder stands on) has none.
  // Each is its section through the piece: the part of the piece the passage takes out.
  const cuts = new Map<Platform, { slot: Passage; section: Point[] }[]>()
  for (const shape of shapes) for (const slot of passages) {
    if (shape.x >= slot.x1 || shape.x + shape.w <= slot.x0 || shape.y >= slot.y1 || shape.y + shape.h <= slot.y0) continue
    const middle = (slot.x0 + slot.x1) / 2, core = clipToBox(polygonPoints(shape), { ...slot, x0: middle - slot.core, x1: middle + slot.core })
    if (core.length < 3 || Math.abs(signedArea(core)) <= 1) continue
    cuts.set(shape, [...cuts.get(shape) ?? [], { slot, section: clipToBox(polygonPoints(shape), slot) }])
  }
  const solidAt = (x: number, y: number) => shapes.some(shape => pointInside(shape, x, y))
  let authoredCount = 0
  for (const pass of [true, false]) {
    for (const { edge: [a, b], shape } of edges) {
      if (authored.has(shape) !== pass) continue
      const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy)
      if (length < 1e-6) continue
      // polygonPoints winds with the interior on the left: outward is to the right.
      const nx = dy / length, ny = -dx / length
      const color = surfaceColor(shape, faceValue(day ? dayFaces(shape.material) : materialFaces(shape.material), nx, ny), ny)
      const at = (t: number): Point => [a[0] + dx * t, a[1] + dy * t]
      // Along the edge, the stretches inside a passage end at its front.
      const spans = (cuts.get(shape) ?? []).flatMap(({ slot }) => { const span = insideSpan(a, b, slot); return span ? [{ span, front: slot.front }] : [] })
        .sort((p, q) => p.span[0] - q.span[0])
      let t = 0
      const face = (from: number, to: number, back: number) => {
        if (to - from < 1e-6) return
        const p = at(from), q = at(to)
        builder.quad([p[0], p[1], CUT_Z], [q[0], q[1], CUT_Z], [q[0], q[1], back], [p[0], p[1], back], [nx, ny, 0], color)
      }
      for (const { span: [t0, t1], front } of spans) { face(t, Math.max(t, t0), WALL_Z); face(Math.max(t, t0), t1, front); t = Math.max(t, t1) }
      face(t, 1, WALL_Z)
    }
    // Each passage's walls where the piece goes on past its box. Its own front faces the wall and is never seen.
    for (const [shape, list] of cuts) {
      if (authored.has(shape) !== pass) continue
      const faces = day ? dayFaces(shape.material) : materialFaces(shape.material)
      for (const { slot, section } of list) {
        const ring = signedArea(section) > 0 ? section : section.slice().reverse()
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i], q = ring[(i + 1) % ring.length]
          // Only an edge on the box's own side: x0 faces right into the passage, x1 left, y0 down, y1 up.
          const inward: Point | null = Math.abs(p[0] - slot.x0) < EPS && Math.abs(q[0] - slot.x0) < EPS ? [1, 0]
            : Math.abs(p[0] - slot.x1) < EPS && Math.abs(q[0] - slot.x1) < EPS ? [-1, 0]
            : Math.abs(p[1] - slot.y0) < EPS && Math.abs(q[1] - slot.y0) < EPS ? [0, 1]
            : Math.abs(p[1] - slot.y1) < EPS && Math.abs(q[1] - slot.y1) < EPS ? [0, -1] : null
          if (!inward) continue
          const mid: Point = [(p[0] + q[0]) / 2 - inward[0] * .5, (p[1] + q[1]) / 2 - inward[1] * .5]
          if (!solidAt(mid[0], mid[1])) continue
          // Wound so its outward side (to the right of from→to) is the passage's inside.
          const [from, to] = (q[1] - p[1]) * inward[0] - (q[0] - p[0]) * inward[1] > 0 ? [p, q] : [q, p]
          const color = surfaceColor(shape, faceValue(faces, inward[0], inward[1]), inward[1])
          builder.quad([from[0], from[1], slot.front], [to[0], to[1], slot.front], [to[0], to[1], WALL_Z], [from[0], from[1], WALL_Z], [inward[0], inward[1], 0], color)
        }
      }
    }
    if (pass) authoredCount = builder.count
  }
  return { vertices: builder.copy(), authoredCount }
}

/** The thickest slab that still reads as a deck, and the bay its front is divided into, as near as a whole number allows. */
