import { fillSnappedRect, pixelCentre, pixelGrid, snapLength, snapRect } from './pixelGrid.ts'
import type { Platform, Player } from './model.ts'
import { airBoostStrength } from './model.ts'
import { LEVEL_GRID_SIZE, levelHeight } from './level.ts'
import type { JumpLevel } from './level.ts'
import { ROPE_BREAK_SECONDS, ropeEnds, ropePath } from './climbables.ts'
import type { ClimbableWorld, Point } from './climbables.ts'
import { polygonPoints } from './geometry.ts'
import { drawWallTexts } from './wallText.ts'
import { terrainFill, terrainMaterial } from './terrainMaterials.ts'
import { terrainDrawOrder } from './terrainOrder.ts'
import { terrainUnderlaps } from './terrainJoins.ts'
import { drawFootBoosters } from './airBoosters.ts'
import { paintNormally } from './worldPaint.ts'
import type { WorldPaint } from './worldPaint.ts'
import { drawTerrainEdges, drawWallPanels } from './surfaceDepth.ts'
import { drawWallFinish } from './wallFinish.ts'
import { wallWear } from './wallWear.ts'
import { drawLoosePanels } from './wallLoosePanels.ts'
import { nightModeEnabled } from './ambientLight.ts'
import { drawWallWiring } from './wallWiring.ts'
import { drawWallDoors, wallLettering } from './wallDoor.ts'
import { drawTerrainTrim, drawWallStripes } from './hazardStripes.ts'
import { drawSlickTerrain } from './slickTerrain.ts'
import { drawWallPipeRust, drawWallPipes } from './wallPipes.ts'
import { drawChargingBay, ROBOT_BAY_WIDTH_SCALE } from './goal.ts'
import { drawCeilingHatch, HATCH_RISE, HATCH_WIDTH, SHAFT_COLOR, visibleLadder } from './hatch.ts'
import { backWallPath, drawLandscape } from './environment.ts'
import { drawTerrainGroundCover, drawTerrainGroundCoverSurface } from './terrainGroundCover.ts'
import { drawCaveWall } from './caveWall.ts'
import { drawPaintedWall } from './paintedWall.ts'
import { layerSkipped } from './measureLayers.ts'
import { reportWall } from './debugFrames.ts'
export { drawAthlete } from './athleteDraw.ts'

const ACCENT = '#df633f'

export function drawClimbables(ctx: CanvasRenderingContext2D, p: Player, world: ClimbableWorld) {
  drawLadders(ctx, world); drawRopes(ctx, p, world)
}
/** Ladders are fixed to the wall, behind props and actors. */
/** Ladders, and the hatch in the ceiling at the top of any that has one, open by `hatchOpening` of the ladder's index. */
export function drawLadders(ctx: CanvasRenderingContext2D, world: Pick<ClimbableWorld, 'ladders'>,
  hatchOpening: (index: number) => number = () => 0, paint: WorldPaint = paintNormally) {
  for (const [i, ladder] of world.ladders.entries()) {
    // Rails and rungs on whole pixels (pixelGrid.ts), so the rungs keep an even rhythm under the pixel look. The
    // ladder's outer edges are snapped once and both rails and every rung fit inside them, so no rung end pokes past
    // a rail when the two would round to different pixels.
    const grid = pixelGrid(ctx), visible = visibleLadder(ladder)
    if (ladder.hatch) paint(ctx, .65, () => {
      ctx.fillStyle = SHAFT_COLOR
      ctx.fillRect(ladder.x - HATCH_WIDTH / 2, visible.top, HATCH_WIDTH, HATCH_RISE)
    })
    const [left, top, width, height] = snapRect(grid, ladder.x - 8, visible.top, 16, ladder.bottom - visible.top)
    const rail = snapLength(grid, 2.5)
    ctx.fillStyle = '#87958b'
    ctx.fillRect(left, top, rail, height)
    ctx.fillRect(left + width - rail, top, rail, height)
    // The top rung sits on the rails' snapped top: snapped alone, each part keeps its own middle, so a long rail and a
    // short rung can round to different rows and the rails poke a pixel above the top rung.
    ctx.fillRect(left, top, width, snapLength(grid, 2))
    for (let y = visible.top + 14; y <= ladder.bottom; y += 14) fillSnappedRect(ctx, left, y, width, 2, grid)
    if (ladder.hatch) paint(ctx, .65, () => drawCeilingHatch(ctx, ladder, hatchOpening(i)))
  }
}
/**
 * Ropes hang in the world and drape over the props they touch. A run's live rope
 * carries its own definition: once a tied rope lets go of an anchor, it hangs from
 * the other, so neither the authored anchor nor a line to it is drawn.
 */
/** How far a straining breakaway anchor shakes, in units, as its strain runs out. */
const BREAKAWAY_SHAKE = 1.6
export function drawRopes(ctx: CanvasRenderingContext2D, p: Player, world: Pick<ClimbableWorld, 'ropes'>, parts: 'all' | 'rope' | 'anchors' = 'all') {
  for (const [i, authored] of world.ropes.entries()) {
    const state = p.ropes?.[i], rope = state?.definition ?? authored
    const path = ropePath(rope, state)
    // A breakaway anchor bearing weight shakes, harder as it nears letting go; the rope's end shakes with it.
    const breakaway = rope.end && rope.release?.weight ? rope.release.anchor : null, strain = state?.strain ?? 0
    const shake: Point = breakaway && strain > 0 ? [Math.sin(strain * 97) * BREAKAWAY_SHAKE * Math.min(1, strain / ROPE_BREAK_SECONDS),
      Math.cos(strain * 131) * BREAKAWAY_SHAKE * .5 * Math.min(1, strain / ROPE_BREAK_SECONDS)] : [0, 0]
    if (shake[0] || shake[1]) {
      const at = breakaway === 'start' ? 0 : path.length - 1
      path[at] = [path[at][0] + shake[0], path[at][1] + shake[1]]
    }
    const [start, ...rest] = path
    if (parts !== 'anchors') {
      ctx.strokeStyle = '#998263'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(start[0], start[1])
      for (const [x, y] of rest) ctx.lineTo(x, y)
      ctx.stroke()
    }
    if (parts === 'rope') continue
    // At rest a breakaway anchor looks like any other: only its strain gives it away.
    ctx.fillStyle = '#697d72'
    for (const [k, anchor] of ropeEnds(rope).entries()) {
      const breaks = breakaway === (k ? 'end' : 'start')
      ctx.beginPath(); ctx.arc(anchor.x + (breaks ? shake[0] : 0), anchor.y + (breaks ? shake[1] : 0), 5, 0, Math.PI * 2); ctx.fill()
    }
  }
}

export const TERRAIN_COLOR = terrainMaterial().color
/** `fineGrid` false leaves out the wall's 20 unit hairline grid (the 3D renderer's wall carries only its panel joints). */
export function drawLevelBackdrop(ctx: CanvasRenderingContext2D, level: JumpLevel, view: { x: number; y: number; w: number; h: number }, zoom = 1, includeWallArt = true, includeSky = true, fineGrid = true) {
  ctx.save()
  if (level.environment && !includeSky) {
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip()
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.rect(0, 0, level.width, levelHeight(level)); ctx.clip('evenodd')
  }
  ctx.fillStyle = TERRAIN_COLOR; ctx.fillRect(view.x, view.y, view.w, view.h); ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, level.width, levelHeight(level)); ctx.clip()
  if (level.environment?.kind === 'landscape') {
    if (includeSky) drawLandscape(ctx, level.environment, view)
    for (const wall of level.environment.walls) {
      ctx.save(); ctx.beginPath(); backWallPath(ctx, wall); ctx.clip()
      if (wall.kind === 'cave') drawCaveWall(ctx, view)
      else {
        // A building standing outside: painted render, not the facility's precast panels. It still fills the
        // level, so it reports the camera as the course wall does.
        reportWall(ctx.canvas, () => ctx.getTransform())
        drawPaintedWall(ctx, view, wallWear(level))
      }
      ctx.restore()
    }
  } else drawCourseWall(ctx, level, view, zoom, fineGrid)
  // Hazard stripes are painted on the wall; pipes are fixed to it, over its paint.
  drawWallStripes(ctx, level.stripes ?? [])
  // Loose panels hang over the wall's paint and stains, pipe rust among them; the hardware fixed to the wall
  // crosses them.
  const loose = !!level.loosePanels?.length
  if (loose) drawWallPipeRust(ctx, level.pipes ?? [], wallWear(level))
  drawLoosePanels(ctx, level, levelHeight(level), nightModeEnabled(level.lighting), zoom, fineGrid)
  if (includeWallArt) drawWallWiring(ctx, level)
  if (level.entrance.kind === 'charging-bay') drawChargingBay(ctx, level.entrance)
  for (const robot of level.robots ?? []) if (robot.kind === 'repulsor' && robot.chargingBay) drawChargingBay(ctx, robot, ROBOT_BAY_WIDTH_SCALE)
  for (const pod of level.vacantPods ?? []) drawChargingBay(ctx, pod, pod.robot ? ROBOT_BAY_WIDTH_SCALE : 1)
  // Blocked doors are painted on the wall, like the pods' housings.
  drawWallDoors(ctx, level.wallDoors ?? [])
  drawWallPipes(ctx, level.pipes ?? [], wallWear(level), !loose)
  ctx.restore()
  if (includeWallArt) drawWallTexts(ctx, wallLettering(level), false, paintNormally, wallWear(level))
}
function drawCourseWall(ctx: CanvasRenderingContext2D, level: JumpLevel, view: { x: number; y: number; w: number; h: number }, zoom: number, fineGrid = true) {
  ctx.fillStyle = '#f1f1ed'; ctx.fillRect(0, 0, level.width, levelHeight(level)); reportWall(ctx.canvas, () => ctx.getTransform())
  const pixels = pixelGrid(ctx)
  if (fineGrid) {
    ctx.lineWidth = 1 / (pixels.aligned ? pixels.scale : zoom); ctx.strokeStyle = '#353f4810'; ctx.beginPath()
    // Zoomed-out views omit minor lines, but every line remains on the same snap lattice. Each hairline is stroked
    // through the middle of the pixel it falls in (pixelGrid.ts), so all of them read as one even pixel.
    const grid = LEVEL_GRID_SIZE * 2 ** Math.max(0, Math.ceil(Math.log2(8 / (LEVEL_GRID_SIZE * zoom))))
    for (let x = Math.max(0, Math.floor(view.x / grid) * grid); x <= Math.min(level.width, view.x + view.w); x += grid) {
      const at = pixelCentre(pixels, x, 'x'); ctx.moveTo(at, view.y); ctx.lineTo(at, view.y + view.h)
    }
    const bottom = levelHeight(level), firstY = bottom - Math.floor((bottom - Math.max(0, view.y)) / grid) * grid
    for (let y = firstY; y <= Math.min(bottom, view.y + view.h); y += grid) {
      const at = pixelCentre(pixels, y, 'y'); ctx.moveTo(view.x, at); ctx.lineTo(view.x + view.w, at)
    }
    ctx.stroke()
  }
  const area = { x: Math.max(0, view.x), y: Math.max(0, view.y),
    w: Math.min(level.width, view.x + view.w) - Math.max(0, view.x),
    h: Math.min(levelHeight(level), view.y + view.h) - Math.max(0, view.y) }
  // A wing's finish is the course wall's own panelling with another module, bond, tint and wear, drawn
  // stronger in a dark level so that it survives the darkening.
  if (level.wallFinish) drawWallFinish(ctx, level.wallFinish, area, nightModeEnabled(level.lighting), wallWear(level))
  else drawWallPanels(ctx, area, wallWear(level))
}
/** `edges` false leaves out the painted relief along terrain edges, for the 3D renderer, whose solids have real faces. */
export function drawTerrain(ctx: CanvasRenderingContext2D, platforms: readonly Platform[], authored: readonly Platform[] = platforms, level?: JumpLevel, edges: boolean | 'wear' = true) {
  if (level && !layerSkipped('ground-cover')) drawTerrainGroundCover(ctx, level)
  // Fill consecutive terrain of the same material as one compound silhouette.
  // Separate antialiased fills leave partial coverage along their shared edges.
  let material: Platform['material'], started = false
  const order = terrainDrawOrder(authored)
  const transform = ctx.getTransform?.(), bottom = level ? levelHeight(level) : 0
  const bleedX = transform ? 1 / Math.hypot(transform.a, transform.b) : 0
  const bleedY = transform ? 1 / Math.hypot(transform.c, transform.d) : 0
  const underlaps = terrainUnderlaps(platforms, order, transform ? Math.min(Math.hypot(transform.a, transform.b), Math.hypot(transform.c, transform.d)) : 1)
  for (let i = 0; i < platforms.length; i++) {
    // Enclosing floor and walls stay above authored terrain, as before.
    const index = i < order.length ? order[i] : i, b = platforms[index]
    const next = b.material ?? 'stone'
    if (!started || next !== material) {
      if (started) ctx.fill()
      ctx.fillStyle = terrainFill(ctx, next); ctx.beginPath()
      material = next; started = true
    }
    const points = polygonPoints(b)
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath()
    for (const patch of underlaps[index]) {
      patch.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath()
    }
    // Carry flush terrain edges one canvas pixel into the enclosing solid.
    // Different material batches cannot share antialias coverage, even when
    // their geometry meets exactly. The enclosing walls still paint on top.
    if (level && i < order.length && (b.x <= 0 || b.y <= 0 || b.x + b.w >= level.width || b.y + b.h >= bottom)) for (let edge = 0; edge < points.length; edge++) {
      const a = points[edge], end = points[(edge + 1) % points.length]
      if (a[0] === end[0] && (a[0] === 0 || a[0] === level.width)) {
        ctx.rect(a[0] === 0 ? -bleedX : level.width, Math.min(a[1], end[1]), bleedX, Math.abs(end[1] - a[1]))
      }
      if (a[1] === end[1] && (a[1] === 0 || a[1] === bottom)) {
        ctx.rect(Math.min(a[0], end[0]), a[1] === 0 ? -bleedY : bottom, Math.abs(end[0] - a[0]), bleedY)
      }
    }
  }
  if (started) ctx.fill()
  if (level && !layerSkipped('ground-cover')) drawTerrainGroundCoverSurface(ctx, level)
  if (level && !layerSkipped('terrain-edges')) drawTerrainTrim(ctx, platforms, level)
  if (level && !layerSkipped('terrain-edges')) drawSlickTerrain(ctx, platforms, level)
  if (level && edges && !layerSkipped('terrain-edges')) drawTerrainEdges(ctx, platforms, level, edges === true)
}
/** `flat`: no gradients, for a renderer that cannot record them (airBoosters.ts drawFootBoosters). */
export function drawMovementEffects(ctx: CanvasRenderingContext2D, p: Player, paint: WorldPaint = paintNormally, flat = false) {
  if (airBoostStrength(p) >= .01) paint(ctx, 1, () => drawFootBoosters(ctx, p, flat))
  if (!p.sliding) return
  const { angle, amount, time, x, y } = p.sliding
  const speed = p.vx * Math.cos(angle) + p.vy * Math.sin(angle), direction = Math.sign(speed) || p.facing
  const intensity = amount * Math.min(1, Math.abs(speed) / 180)
  paint(ctx, 0, () => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = '#777b7e'
    for (let i = 0; i < 7; i++) {
      const age = (time * 3 + i / 7) % 1
      ctx.globalAlpha = intensity * (1 - age) * .5
      ctx.fillRect(-direction * (3 + age * 24), -2 - Math.sin(age * Math.PI) * (3 + i % 3), 1.5 + i % 2, 1.5)
    }
    ctx.restore()
  })
}
export function drawCheckpointMarkers(ctx: CanvasRenderingContext2D, p: Player, level: JumpLevel) {
  for (const [index, point] of level.checkpoints.entries()) {
    ctx.fillStyle = p.checkpoint >= index + 1 ? ACCENT : '#a0a3a4'; ctx.fillRect(point.x - 4, point.y - 2, 8, 2)
  }
}
