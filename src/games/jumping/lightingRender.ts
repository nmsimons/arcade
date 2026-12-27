import { ScreenLayer } from './screenLayer.ts'
import { GpuLightingField } from './lightingGpuField.ts'
import { wallLettering } from './wallDoor.ts'
import { nightModeEnabled } from './ambientLight.ts'
import { DAY_AMBIENT_EXPOSURE, daylightShadowPolygons } from './daylight.ts'
import { doorChevrons, drawPuzzleWorld, drawWaterBackdrop } from './challengeRender.ts'
import { awakeningProgress, chargingBayOpening, drawChargingBayCover, drawDoorway, entranceDoor, entranceOpening, entranceVisibility, goalBounds, doorwayEntrance } from './goal.ts'
import { airBoostStrength } from './model.ts'
import { drawAthlete, drawCheckpointMarkers, drawClimbables, drawLevelBackdrop, drawMovementEffects, drawTerrain } from './render.ts'
import { levelHeight, levelTerrain } from './level.ts'
import { beamHazeStrength, drawLightFixtures, drawLightHaze } from './lightFixture.ts'
import { polygonPoints } from './geometry.ts'
import { bezierKey } from './terrainCurves.ts'
import { terrainFill } from './terrainMaterials.ts'
import type { Vec } from './geometry.ts'
import { isExitEdge } from './lightingBoundary.ts'
import { MechanismLighting } from './lightingStructures.ts'
import { RestingCasters } from './lightingCache.ts'
import { drawWallTexts } from './wallText.ts'
import { wallWear } from './wallWear.ts'
import { drawHubDoors } from './hub.ts'
import { drawLandscape, hasRegionLighting } from './environment.ts'
import { EnvironmentLighting, environmentBufferBytes } from './environmentLighting.ts'
import { drawWallWiring, hasWallWiring } from './wallWiring.ts'
import { ambientPaint, ambientSurfacePaint, emissionPaint, paintNormally } from './worldPaint.ts'
import type { WorldLayer, WorldPaint } from './worldPaint.ts'
import { ambientExposure, angularFalloff, betweenLightAndView, dynamicCasters, lightReachesView, LightingState, shadowQuad, sourceCovered, SPOT_EDGE_WIDTH, staticCasters } from './lightingModel.ts'
import type { CasterGroup, LightSource, LightingDefinition, LightingWorld } from './lightingModel.ts'
import { ENVIRONMENT_CANVAS_FIELD_PIXELS, LIGHTING_BUFFER_BUDGET as BUFFER_BUDGET, gpuLightingBufferBytes } from './lightingBudget.ts'
import { NIGHT_PLAYER_COLOR, athleteLightBounds, drawAthleteLights } from './athleteDraw.ts'
import { awakeningPose, withAthletePose } from './athletePose.ts'
import { powerOut } from './power.ts'
import { layerSkipped } from './measureLayers.ts'
import { WebGLWorldLayers, layerCrop } from './worldLayers.ts'
import type { WorldLayerFrame } from './worldLayers.ts'
import { reportWall } from './debugFrames.ts'
export { lightingPixelRatio } from './lightingBudget.ts'

export interface LightingView { width: number; height: number; x: number; y: number; zoom: number }
export type LightingShadows = 'full' | 'structural'
const gray = (value: number) => { const c = Math.round(value * 255); return `rgb(${c},${c},${c})` }
const surface = (willReadFrequently = false) => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently })!
  return { canvas, ctx }
}
type Surface = ReturnType<typeof surface>
type PaintCoverage = { ambientReadable: boolean }
const sameView = (a: LightingView, b: LightingView) => a.x === b.x && a.y === b.y && a.zoom === b.zoom && a.width === b.width && a.height === b.height
function clear(buffer: Surface, width: number, height: number) {
  if (buffer.canvas.width !== width || buffer.canvas.height !== height) { buffer.canvas.width = width; buffer.canvas.height = height }
  buffer.ctx.resetTransform(); buffer.ctx.globalCompositeOperation = 'source-over'; buffer.ctx.globalAlpha = 1
  buffer.ctx.clearRect(0, 0, width, height)
}
function transform(ctx: CanvasRenderingContext2D, view: LightingView) { ctx.setTransform(view.zoom, 0, 0, view.zoom, -view.x * view.zoom, -view.y * view.zoom) }
function polygonPath(ctx: CanvasRenderingContext2D, points: readonly Vec[]) {
  // All subpaths wind the same way: overlapping shadow wedges form a union.
  const area = points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0)
  const path = area < 0 ? [...points].reverse() : points
  ctx.moveTo(path[0][0], path[0][1])
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i][0], path[i][1])
  ctx.closePath()
}
function dayActorPatch(run: LightingWorld, view: LightingView) {
  const { width, height } = view
  // The exit's bounds hold its door; open facility doors animate their chevrons too.
  const bounds = [...dynamicCasters(run, true).flat(), ...run.level.goal ? [goalBounds(run.level.goal)] : [], ...'hub' in run ? doorChevrons(run).walls : []]
  if (!powerOut(run)) for (const robot of run.robots) if (robot.phase === 'recover') {
    bounds.push({ x: robot.x + 46 * Math.sin(robot.angle) - 11,
      y: robot.y - 9 - 46 * Math.cos(robot.angle) - 11, w: 22, h: 22 })
  }
  if (run.player.sliding) {
    const s = run.player.sliding
    bounds.push({ x: s.x - 35, y: s.y - 35, w: 70, h: 70 })
  }
  let left = width, top = height, right = 0, bottom = 0
  for (const shape of bounds) {
    const l = (shape.x - view.x) * view.zoom - 4, t = (shape.y - view.y) * view.zoom - 4
    const r = (shape.x + shape.w - view.x) * view.zoom + 4, b = (shape.y + shape.h - view.y) * view.zoom + 4
    if (r <= 0 || b <= 0 || l >= width || t >= height) continue
    left = Math.min(left, l); top = Math.min(top, t); right = Math.max(right, r); bottom = Math.max(bottom, b)
  }
  const x = Math.max(0, Math.floor(left)), y = Math.max(0, Math.floor(top))
  return { x, y, w: Math.max(0, Math.min(width, Math.ceil(right)) - x), h: Math.max(0, Math.min(height, Math.ceil(bottom)) - y) }
}

/** Shared lighting/composition entry point. GPU light fields are opt-in for the
 * live game; Canvas remains available for previews and compatibility fallback.
 * Neither backend reads pixels or allocates a framebuffer per object. */
/** A number per level object. Cached artwork keyed by it is redrawn after any edit (the studio replaces the level
 * on every change: pipes, stripes, doors and trim included), and kept for the whole of a run. */
const levelSerials = new WeakMap<object, number>()
let nextLevelSerial = 1
function levelSerial(level: object) {
  let serial = levelSerials.get(level)
  if (serial === undefined) { serial = nextLevelSerial++; levelSerials.set(level, serial) }
  return serial
}

export class LightingRenderer {
  private environmentLighting = new EnvironmentLighting()
  readonly state = new LightingState()
  private structures = new MechanismLighting()
  private resting = new RestingCasters()
  private buffers?: { haze: Surface; shadow: Surface; correction: Surface; emission: Surface }
  private canvasFields?: { field: Surface; lamp: Surface }
  private gpu?: GpuLightingField
  private gpuUnavailable = false
  private softwareCanvas = false
  private preferGpu: boolean
  private allowSoftware: boolean
  private boundedEmissions: boolean
  private skipEmptyNightPasses: boolean
  private reuseAmbientBuffer: boolean
  private reuseExposureCorrection: boolean
  private cacheDayAmbient: boolean
  private cacheDayBackground: boolean
  private reuseAthletePose: boolean
  private reuseTerrainArtwork: boolean
  private reuseObjectArtwork: boolean
  private skipEmptyAmbientPass: boolean
  private terrainArtwork?: { buffer: Surface; view: LightingView }
  private objectArtwork?: { buffer: Surface; view: LightingView }
  private terrainRaster?: { key: string; buffer: Surface }
  /** Phase 1 of the WebGL renderer: daylight backdrop and terrain from retained meshes (worldLayers.ts). */
  private worldLayers?: WebGLWorldLayers
  private layerFrame: WorldLayerFrame | null = null
  // Explicit 'gpu' is for renderer experiments, including software-only CI.
  // Live play uses 'auto' so a CPU WebGL driver falls back to Canvas.
  constructor(options: { backend?: 'canvas' | 'auto' | 'gpu'; boundedEmissions?: boolean; skipEmptyNightPasses?: boolean; reuseAmbientBuffer?: boolean; reuseExposureCorrection?: boolean; cacheDayAmbient?: boolean; cacheDayBackground?: boolean; reuseAthletePose?: boolean; reuseTerrainArtwork?: boolean; reuseObjectArtwork?: boolean; skipEmptyAmbientPass?: boolean; webglLayers?: 'off' | 'hardware' | 'software' } = {}) {
    this.preferGpu = options.backend === 'auto' || options.backend === 'gpu'
    this.allowSoftware = options.backend === 'gpu'
    // The full composition remains available as a pixel/performance reference.
    this.boundedEmissions = options.boundedEmissions !== false
    this.skipEmptyNightPasses = options.skipEmptyNightPasses !== false
    this.reuseAmbientBuffer = options.reuseAmbientBuffer !== false
    this.reuseExposureCorrection = options.reuseExposureCorrection !== false
    this.cacheDayAmbient = options.cacheDayAmbient !== false
    this.cacheDayBackground = options.cacheDayBackground !== false
    this.reuseAthletePose = options.reuseAthletePose !== false
    this.reuseTerrainArtwork = options.reuseTerrainArtwork !== false
    this.reuseObjectArtwork = options.reuseObjectArtwork !== false
    this.skipEmptyAmbientPass = options.skipEmptyAmbientPass !== false
    if (options.webglLayers === 'hardware' || options.webglLayers === 'software') this.worldLayers = new WebGLWorldLayers(options.webglLayers === 'software')
  }
  /** What the WebGL layers drew last, for diagnostics; undefined when they are off or not yet built. */
  get worldLayerStats() { return this.worldLayers?.stats }
  private staticFields = new Map<string, { key: string; groups: readonly CasterGroup[]; resting: readonly CasterGroup[]; buffer: Surface }>()
  private gradients = new Map<string, CanvasGradient>()
  private daylight?: { key: string; groups: readonly CasterGroup[]; edges: number; buffer: Surface }
  private dayAmbient?: { key: string; groups: readonly CasterGroup[]; buffer: Surface; regions: { x: number; y: number; w: number; h: number }[] }
  private dayCorrections?: { key: string; groups: readonly CasterGroup[]; readable: Surface; ambient: Surface }
  private dayBackground?: { key: string; groups: readonly CasterGroup[]; buffer: Surface }
  private dayBackgroundCandidate?: string
  private terrain?: { level: LightingWorld['level']; groups: CasterGroup[] }
  prepare(level: LightingWorld['level'], groups: CasterGroup[]) { this.terrain = { level, groups } }
  private initializeGpu() {
    if (!this.preferGpu || this.gpuUnavailable || this.gpu) return
    this.gpu = GpuLightingField.create(this.allowSoftware, () => { this.softwareCanvas = true }) ?? undefined
    if (!this.gpu) this.gpuUnavailable = true
  }
  private releaseCanvasFields() {
    if (!this.canvasFields && !this.daylight && !this.staticFields.size) return
    for (const surface of Object.values(this.canvasFields ?? {})) surface.canvas.width = surface.canvas.height = 0
    for (const cached of this.staticFields.values()) cached.buffer.canvas.width = cached.buffer.canvas.height = 0
    if (this.daylight) this.daylight.buffer.canvas.width = this.daylight.buffer.canvas.height = 0
    this.canvasFields = undefined; this.staticFields.clear(); this.daylight = undefined; this.dayCorrections = undefined
  }
  drawingContext(canvas: HTMLCanvasElement) {
    this.initializeGpu()
    // On a known CPU graphics driver, accelerated Canvas composites still
    // incur expensive texture transfers. Request its software drawing path.
    // Hardware graphics and explicit GPU experiments retain the normal path.
    return canvas.getContext('2d', { willReadFrequently: this.softwareCanvas })!
  }
  private gradient(key: string, create: () => CanvasGradient) {
    const cached = this.gradients.get(key)
    if (cached) return cached
    if (this.gradients.size >= 24) this.gradients.delete(this.gradients.keys().next().value!)
    const gradient = create(); this.gradients.set(key, gradient)
    return gradient
  }
  private cone(ctx: CanvasRenderingContext2D, light: LightSource, view: LightingView, ambient: number) {
    const x = (light.x - view.x) * view.zoom, y = (light.y - view.y) * view.zoom
    const direction = light.direction * Math.PI / 180, half = light.spread / 720
    const strength = light.fade
    const color = (amount: number) => gray(ambient + (1 - ambient) * strength * amount)
    const key = `${x}:${y}:${direction}:${half}:${view.zoom}:${ambient}:${strength}`
    ctx.save()
    ctx.fillStyle = color(1); ctx.fillRect(0, 0, view.width, view.height)
    // Intersect two softly edged half planes. Opaque RGB blending keeps the
    // overlap at the lesser exposure instead of multiplying translucent masks.
    ctx.globalCompositeOperation = 'darken'
    for (const side of [-1, 1]) {
      ctx.fillStyle = this.gradient(`${key}:${side}`, () => {
        const angle = direction + side * (Math.PI / 2 - half * Math.PI * 2)
        const gradient = ctx.createLinearGradient(x, y,
          x + Math.cos(angle) * SPOT_EDGE_WIDTH * view.zoom, y + Math.sin(angle) * SPOT_EDGE_WIDTH * view.zoom)
        for (let i = 0; i <= 16; i++) {
          const t = i / 16; gradient.addColorStop(t, color(t * t * (3 - 2 * t)))
        }
        return gradient
      })
      ctx.fillRect(0, 0, view.width, view.height)
    }
    // Near the apex preserve the original narrow angular transition and fully
    // lit center. Farther away the two-unit edge dominates; neither fades out.
    ctx.globalCompositeOperation = 'lighten'
    ctx.fillStyle = this.gradient(`${key}:angular`, () => {
      const gradient = ctx.createConicGradient(direction - Math.PI, x, y)
      gradient.addColorStop(0, color(0))
      for (const side of [-1, 1]) for (let i = 0; i <= 16; i++) {
        const fraction = side === -1 ? 1 - .05 * i / 16 : .95 + .05 * i / 16
        const angle = side * half * Math.PI * 2 * fraction
        gradient.addColorStop(.5 + side * half * fraction, color(angularFalloff(light, Math.cos(angle), Math.sin(angle))))
      }
      gradient.addColorStop(1, color(0))
      return gradient
    })
    ctx.fillRect(0, 0, view.width, view.height); ctx.restore()
  }
  private world(ctx: CanvasRenderingContext2D, run: LightingWorld, view: LightingView, nightMode: boolean, paint: WorldPaint = paintNormally, sources: readonly LightSource[] = [], editor = false, layer: WorldLayer = 'all', backdrop = paint === paintNormally, coverage?: PaintCoverage) {
    const ordinary = paint === paintNormally
    const ink = nightMode ? hasRegionLighting(run.level.environment) ? this.environmentLighting.playerMaterials(run) : NIGHT_PLAYER_COLOR : run.level.lighting ? '#303c36' : '#686b6e'
    ctx.save(); transform(ctx, view)
    // The backdrop precedes every emission, so it cannot occlude one.
    if (backdrop && layer !== 'objects' && !layerSkipped('backdrop')) this.paintBackdrop(ctx, run, view, paint === paintNormally)
    if (run.level.environment?.kind === 'landscape' && layer !== 'objects' && !backdrop) paint(ctx, 1, () => {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, run.level.width, levelHeight(run.level)); ctx.clip()
      drawLandscape(ctx, run.level.environment!, { x: view.x, y: view.y, w: view.width / view.zoom, h: view.height / view.zoom }); ctx.restore()
    })
    if (layer === 'all' && 'elapsed' in run && !layerSkipped('water')) drawWaterBackdrop(ctx, run, paint)
    if (coverage) {
      const original = paint
      paint = (target, exposure, draw, receivesLight = true, bounds) => {
        if (exposure === .65 && !receivesLight) coverage.ambientReadable = true
        original(target, exposure, draw, receivesLight, bounds)
      }
    }
    const wiring = hasWallWiring(run.level)
    if (layer !== 'objects') drawWallWiring(ctx, run.level, 'elapsed' in run ? run : undefined, paint, nightMode)
    // Plain text may cover energized wires and must retain that draw order.
    // Message screens need the readable passes too. Replay the whole text order
    // when one is present, so overlapping signs still cover phosphor correctly.
    if (layer !== 'objects' && (backdrop || layer === 'wall' || wiring || run.level.texts?.some(text => text.style === 'terminal'))) {
      if (nightMode && hasRegionLighting(run.level.environment)) for (const text of wallLettering(run.level))
        drawWallTexts(ctx, [text], this.environmentLighting.exposureAt(run, text.x + text.w / 2, text.y + text.h / 2) < .7, paint, wallWear(run.level))
      else drawWallTexts(ctx, wallLettering(run.level), nightMode, paint, wallWear(run.level))
    }
    // The thin figure needs readable hands and feet in shadow at phone scale.
    // Reuse the existing artwork exposure pass; surrounding light is unchanged.
    const playerExposure = nightMode ? .65 : 0
    if ('elapsed' in run) {
      const retained = ordinary && layer === 'all' && this.objectArtwork && sameView(this.objectArtwork.view, view) ? this.objectArtwork : undefined
      drawPuzzleWorld(ctx, run, editor, paint, ink, sources, retained ? 'wall' : layer, playerExposure, target => this.paintTerrain(target, run, view))
      if (retained) { ctx.save(); ctx.resetTransform(); ctx.drawImage(retained.buffer.canvas, 0, 0); ctx.restore() }
    }
    else {
      if (layer !== 'objects') drawLightFixtures(ctx, sources, ambientPaint(paint))
      if (layer !== 'objects' && doorwayEntrance(run.level.entrance) && (editor || run.entrance)) ambientPaint(paint)(ctx, 0, () =>
        drawDoorway(ctx, entranceDoor(run.level.entrance), editor ? 1 : entranceOpening(run.entrance!.elapsed)))
      if (layer !== 'wall') {
        paint(ctx, 0, () => {
          this.paintTerrain(ctx, run, view)
        }, false)
        paint(ctx, 0, () => {
          drawClimbables(ctx, run.player, run.level.climbables)
          drawCheckpointMarkers(ctx, run.player, run.level)
        })
        if (run.entrance && !editor) {
          const entrance = run.entrance, waking = entrance.kind === 'charging-bay'
          ctx.save(); ctx.globalAlpha *= waking ? .45 + .55 * chargingBayOpening(entrance.elapsed) : entranceVisibility(entrance.elapsed)
          const pose = waking ? awakeningPose(entrance.player, awakeningProgress(entrance.elapsed)) : undefined
          paint(ctx, playerExposure, () => drawAthlete(ctx, entrance.player, ink, pose))
          if (playerExposure) paint(ctx, 1, () => drawAthleteLights(ctx, entrance.player, ink, pose), true, athleteLightBounds(entrance.player))
          ctx.restore()
        } else {
          drawMovementEffects(ctx, run.player, paint)
          paint(ctx, playerExposure, () => drawAthlete(ctx, run.player, ink))
          if (playerExposure) paint(ctx, 1, () => drawAthleteLights(ctx, run.player, ink), true, athleteLightBounds(run.player))
        }
        if (run.level.entrance.kind === 'charging-bay')
          drawChargingBayCover(ctx, run.level.entrance, editor ? undefined : run.entrance?.elapsed, paint, nightMode)
      }
    }
    ctx.restore()
  }
  /** The level's backdrop: this frame's WebGL picture where there is one, otherwise Canvas. */
  private paintBackdrop(ctx: CanvasRenderingContext2D, run: LightingWorld, view: LightingView, includeSky: boolean) {
    const picture = this.layerFrame?.backdrop, crop = picture && layerCrop(this.layerFrame!.view, view)
    if (picture && crop) {
      // The wall carries the camera for the browser tests (debugFrames.ts), as Canvas's own wall does.
      reportWall(ctx.canvas, () => ctx.getTransform())
      ctx.save(); ctx.resetTransform(); ctx.drawImage(picture, crop.sx, crop.sy, view.width, view.height, 0, 0, view.width, view.height); ctx.restore()
    } else drawLevelBackdrop(ctx, run.level, { x: view.x, y: view.y, w: view.width / view.zoom, h: view.height / view.zoom }, view.zoom, false, includeSky)
  }
  private paintTerrain(ctx: CanvasRenderingContext2D, run: LightingWorld, view: LightingView) {
    const picture = this.layerFrame?.terrain, crop = picture && layerCrop(this.layerFrame!.view, view)
    if (picture && crop) {
      ctx.save(); ctx.resetTransform(); ctx.drawImage(picture, crop.sx, crop.sy, view.width, view.height, 0, 0, view.width, view.height); ctx.restore()
      return
    }
    const artwork = this.terrainArtwork
    if (artwork && sameView(artwork.view, view)) {
      ctx.save(); ctx.resetTransform(); ctx.drawImage(artwork.buffer.canvas, 0, 0); ctx.restore()
    } else drawTerrain(ctx, 'terrain' in run ? run.terrain : levelTerrain(run.level), run.level.platforms, run.level)
  }
  /**
   * Advance the lighting state by one frame: the room's lighting (a failed run
   * powers it down) and its light sources' fades. Exactly once per frame; pass
   * the result to `render` when the frame was advanced before choosing who draws it.
   */
  advance(definition: LightingDefinition, run: LightingWorld, dt: number) {
    const lighting = this.state.roomLighting(definition, run, dt)
    return { lighting, sources: this.state.sources(lighting, run, dt) }
  }
  /**
   * This frame's shadow casters, as Canvas's lighting takes them: the structures
   * daylight casts from (terrain and resting mechanisms, `fixed`; mechanisms in
   * motion, `moving`), and every group a lamp is blocked by (`all`: those, then
   * props, robots and the rest). Night casts the player's full silhouette only
   * with `full` shadows.
   */
  casters(run: LightingWorld, nightMode = false, shadows: LightingShadows = 'structural') {
    if (this.terrain?.level !== run.level) this.terrain = { level: run.level, groups: staticCasters(run) }
    const dynamic = dynamicCasters(run, nightMode && shadows === 'full')
    const structures = this.structures.update(this.terrain.groups, dynamic.filter(group => group.mechanism))
    return { ...structures, all: [...structures.fixed, ...structures.moving, ...dynamic.filter(group => !group.mechanism)] }
  }
  render(ctx: CanvasRenderingContext2D, run: LightingWorld, definition: LightingDefinition, view: LightingView, dt: number, onlyLight?: string, editor = false, shadows: LightingShadows = 'structural', fullBright = false,
    advanced?: ReturnType<LightingRenderer['advance']>) {
    const lighting = advanced?.lighting ?? this.state.roomLighting(definition, run, dt)
    const render = () => this.renderFrame(ctx, run, lighting, view, dt, onlyLight, editor, shadows, fullBright, advanced?.sources)
    try { return this.reuseAthletePose ? withAthletePose(run.player, render) : render() }
    finally {
      this.terrainArtwork = undefined; this.objectArtwork = undefined
      this.layerFrame?.release(); this.layerFrame = null
    }
  }
  private renderFrame(ctx: CanvasRenderingContext2D, run: LightingWorld, definition: LightingDefinition, view: LightingView, dt: number, onlyLight?: string, editor = false, shadows: LightingShadows = 'structural', fullBright = false,
    advancedSources?: LightSource[]) {
    fullBright ||= layerSkipped('lighting')
    const sources = advancedSources ?? this.state.sources(definition, run, dt)
    // Hidden/resizing canvases have no drawable area; drawImage rejects empty buffers.
    if (view.width < 1 || view.height < 1) {
      this.release()
      return { lights: 0, edges: 0, bufferBytes: 0, backend: 'canvas' as const, sources }
    }
    // Study isolation changes the view, never power state or the saved definition.
    const bounds = { x: view.x, y: view.y, w: view.width / view.zoom, h: view.height / view.zoom }
    const visibleSources = sources.filter(source => (!onlyLight || source.id === onlyLight) && lightReachesView(source, bounds))
    const activeSources = visibleSources.filter(source => source.fade > 0)
    const nightMode = nightModeEnabled(definition)
    const screens = ScreenLayer.current
    screens?.begin(ctx, nightMode)
    const regionLighting = nightMode && hasRegionLighting(run.level.environment)
    if (!regionLighting) this.environmentLighting.release()
    if (this.worldLayers) this.layerFrame = !nightMode && !editor ? this.worldLayers.frame(run.level, 'terrain' in run ? run.terrain : undefined, view) : null
    if (fullBright) {
      if (this.buffers) this.release()
      this.world(ctx, run, view, nightMode, paintNormally, sources, editor)
      return { lights: 0, edges: 0, bufferBytes: 0, backend: 'canvas' as const, sources }
    }
    if (nightMode && this.daylight) {
      this.daylight.buffer.canvas.width = this.daylight.buffer.canvas.height = 0
      this.daylight = undefined
    }
    if (view.width * view.height > 2_100_000) throw new Error('Lighting viewport exceeds its buffer budget.')
    const readback = ctx.getContextAttributes().willReadFrequently
    const buffers = this.buffers ??= { haze: surface(readback), shadow: surface(), correction: surface(), emission: surface() }
    // Match the target's raster path for retained terrain, including software
    // canvases used for readback. Cross-backend antialiasing differs on some
    // hardware drivers even when the geometry and transforms are identical.
    if (buffers.haze.ctx.getContextAttributes().willReadFrequently !== readback) {
      buffers.haze.canvas.width = buffers.haze.canvas.height = 0
      buffers.haze = surface(readback); this.terrainRaster = undefined
    }
    const { haze, shadow, correction, emission } = buffers
    const { width, height } = view
    // Keep resting silhouettes current through a flicker dropout; clearing them
    // would discard otherwise reusable shadow fields every time the lamp cuts out.
    const geometryNeeded = !nightMode || activeSources.length > 0 || visibleSources.some(source => source.flicker)
    if (geometryNeeded && this.terrain?.level !== run.level) this.terrain = { level: run.level, groups: staticCasters(run) }
    const dynamic = geometryNeeded ? dynamicCasters(run, nightMode && shadows === 'full') : []
    const structures = geometryNeeded ? this.structures.update(this.terrain!.groups, dynamic.filter(group => group.mechanism)) : { fixed: [], moving: [] }
    const moving = [...structures.moving, ...dynamic.filter(group => !group.mechanism)]
    const groups = [...structures.fixed, ...moving]
    const ambient = nightMode ? ambientExposure(definition.ambient) : DAY_AMBIENT_EXPOSURE, ambientColor = gray(ambient)
    const cacheDayField = this.cacheDayAmbient && this.reuseAmbientBuffer && !nightMode && !sources.length && !editor
      && width * height <= 2_000_000 && 'elapsed' in run && !run.mechanisms.length
    // Doorway edges and shading change during entry; cache the static world
    // only after they close, so no portal pixels survive into gameplay.
    const cacheAmbientWorld = cacheDayField && !run.level.environment && 'elapsed' in run && !run.entrance && !hasWallWiring(run.level) && !run.pickups.length && !run.triggers.length
      && !run.level.timers?.length && !run.level.wallLights?.length && !run.level.gravityPlates?.length && !run.forceFields.length
      && !run.level.climbables?.ladders?.length && !run.level.climbables?.ropes?.length
      && airBoostStrength(run.player) < .01
    let lighting: { lights: number; edges: number; bufferBytes: number; backend: 'gpu' | 'canvas'; drawField: (target: CanvasRenderingContext2D) => void } | undefined
    // Do not allocate an oversized GPU field and permanently disable GPU
    // rendering because one viewport exceeds its budget. Smaller views recover.
    const gpuFits = gpuLightingBufferBytes(view, regionLighting, Math.max(this.gpu?.shadows.vertexBytes ?? 0, 1024 * 1024)) <= BUFFER_BUDGET
    if (gpuFits) {
      if (this.preferGpu && !this.gpuUnavailable) this.releaseCanvasFields()
      this.initializeGpu()
    }
    else if (this.gpu) { this.gpu.dispose(); this.gpu = undefined }
    if (this.gpu) {
      try {
        const gpu = this.gpu
        const stats = gpu.render(groups, activeSources, view, definition.ambient, run.level.width, levelHeight(run.level), !nightMode)
        const bufferBytes = stats.bufferBytes + width * height * 16 + (regionLighting ? environmentBufferBytes(view, true) : 0)
        if (bufferBytes > BUFFER_BUDGET) throw new Error('GPU lighting exceeds its buffer budget.')
        lighting = { ...stats, bufferBytes, backend: 'gpu', drawField: target => target.drawImage(gpu.canvas, 0, 0, width, height, 0, 0, width, height) }
      } catch {
        // Preserve the complete frame and all shadows on unsupported hardware,
        // context loss, memory limits, or an outline the GPU cannot triangulate.
        this.gpu.dispose(); this.gpu = undefined; this.gpuUnavailable = true
      }
    }
    if (!lighting) {
      const { field, lamp } = this.canvasFields ??= { field: surface(), lamp: surface() }
      const resting = this.resting.update(moving)
      // Small viewports can retain more stationary lights within the same 64 MiB
      // budget. At the maximum render size this still permits only two fields.
      const environmentBytes = regionLighting ? environmentBufferBytes(view) : 0
      const cacheLimit = Math.max(0, Math.floor((BUFFER_BUDGET - environmentBytes) / (width * height * 4)) - 6 - Number(!nightMode))
      const cacheable = new Set(visibleSources.filter(l => (l.fade === 1 || l.flicker) && l.robot === undefined).slice(0, cacheLimit).map(l => l.id))
      for (const [id, cached] of this.staticFields) {
        // Covered lamps may skip rendering, so evict old-size fields now rather
        // than waiting for a cache miss to resize them beyond the current budget.
        if (!cacheable.has(id) || cached.buffer.canvas.width !== width || cached.buffer.canvas.height !== height) {
          cached.buffer.canvas.width = cached.buffer.canvas.height = 0; this.staticFields.delete(id)
        }
      }
      if (nightMode) clear(emission, width, height)
      else if (!cacheAmbientWorld || !this.dayAmbient) clear(haze, width, height)
      if (!cacheDayField) { clear(field, width, height); field.ctx.fillStyle = ambientColor; field.ctx.fillRect(0, 0, width, height) }
      let edges = 0, lights = 0
      if (!nightMode) {
        const castSun = (target: CanvasRenderingContext2D, groups: readonly CasterGroup[]) => {
          const polygons = daylightShadowPolygons(groups.flatMap(group => group.boundary ?? []), bounds, run.level.width, levelHeight(run.level))
          target.save(); transform(target, view); target.fillStyle = ambientColor; target.beginPath()
          for (const polygon of polygons) polygonPath(target, polygon)
          target.fill(); target.restore()
          return polygons.length
        }
        const key = `${view.x}:${view.y}:${view.zoom}:${width}:${height}`
        if (this.daylight?.key !== key || this.daylight.groups !== structures.fixed) {
          const buffer = this.daylight?.buffer ?? surface()
          clear(buffer, width, height); buffer.ctx.fillStyle = '#fff'; buffer.ctx.fillRect(0, 0, width, height)
          this.daylight = { key, groups: structures.fixed, edges: castSun(buffer.ctx, structures.fixed), buffer }
        }
        if (cacheDayField) {
          // With no lamps or moving structures, the daylight field and both
          // exposure corrections are immutable. Retain them in the existing
          // unused lamp/field surfaces instead of rebuilding full-size pixels.
          if (this.dayCorrections?.key !== key || this.dayCorrections.groups !== structures.fixed) {
            clear(lamp, width, height); lamp.ctx.fillStyle = '#fff'; lamp.ctx.fillRect(0, 0, width, height)
            lamp.ctx.globalCompositeOperation = 'difference'; lamp.ctx.drawImage(this.daylight.buffer.canvas, 0, 0)
            clear(field, width, height); field.ctx.drawImage(this.daylight.buffer.canvas, 0, 0)
            field.ctx.globalCompositeOperation = 'difference'; field.ctx.fillStyle = ambientColor; field.ctx.fillRect(0, 0, width, height)
            this.dayCorrections = { key, groups: structures.fixed, readable: lamp, ambient: field }
          }
          edges = this.daylight.edges
        } else {
          field.ctx.drawImage(this.daylight.buffer.canvas, 0, 0)
          edges = this.daylight.edges + castSun(field.ctx, structures.moving)
        }
        lights = 1
      }
      for (const light of activeSources) {
        if (light.fade <= 0 || sourceCovered(light, groups)) continue
        lights++
        const reach = Math.max(...[bounds.x, bounds.x + bounds.w].flatMap(x =>
          [bounds.y, bounds.y + bounds.h].map(y => Math.hypot(x - light.x, y - light.y)))) + 1 / view.zoom
        const cast = (casterGroups: readonly CasterGroup[]) => {
          for (const group of casterGroups) {
            const candidates = group.boundary ? [] : group.filter(shape => betweenLightAndView(shape, light, bounds))
            // Structural boundaries can include long terrain edges beside an
            // offscreen mechanism. Cull by the edges, not by that mechanism's body.
            const boundary = group.boundary?.filter(([a, b]) => isExitEdge(light, [a, b])
              && Math.min(a[0], b[0]) <= Math.max(light.x, bounds.x + bounds.w) && Math.max(a[0], b[0]) >= Math.min(light.x, bounds.x)
              && Math.min(a[1], b[1]) <= Math.max(light.y, bounds.y + bounds.h) && Math.max(a[1], b[1]) >= Math.min(light.y, bounds.y))
            if (!(boundary?.length ?? candidates.length)) continue
            const polygons: Vec[][] = []
            if (boundary) {
              // Terrain may join around an entire room. Cast from exposed exit
              // edges instead of erasing shadows from all connected receivers.
              for (const edge of boundary) {
                polygons.push(shadowQuad(light, edge[0], edge[1], reach))
              }
            } else {
              for (const shape of candidates) {
                const points = polygonPoints(shape)
                for (let i = 0; i < points.length; i++) polygons.push(shadowQuad(light, points[i], points[(i + 1) % points.length], reach))
              }
            }
            // Crop the scratch clear and texture composite to actual projected
            // coverage. Preserve offscreen casters and all antialiased edge pixels.
            let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
            for (const polygon of polygons) for (const [x, y] of polygon) {
              left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y)
            }
            const x = Math.max(0, Math.floor((left - view.x) * view.zoom) - 2)
            const y = Math.max(0, Math.floor((top - view.y) * view.zoom) - 2)
            const w = Math.min(width, Math.ceil((right - view.x) * view.zoom) + 2) - x
            const h = Math.min(height, Math.ceil((bottom - view.y) * view.zoom) + 2) - y
            if (w <= 0 || h <= 0) continue
            if (shadow.canvas.width !== width || shadow.canvas.height !== height) { shadow.canvas.width = width; shadow.canvas.height = height }
            shadow.ctx.resetTransform(); shadow.ctx.globalCompositeOperation = 'source-over'; shadow.ctx.globalAlpha = 1
            shadow.ctx.clearRect(x, y, w, h)
            transform(shadow.ctx, view); shadow.ctx.fillStyle = '#fff'; shadow.ctx.beginPath()
            for (const polygon of polygons) polygonPath(shadow.ctx, polygon)
            shadow.ctx.fill(); edges += polygons.length
            if (!boundary) {
              // A moving object's assembled silhouette receives light as one front.
              shadow.ctx.globalCompositeOperation = 'destination-out'; shadow.ctx.beginPath()
              for (const shape of candidates) polygonPath(shadow.ctx, polygonPoints(shape))
              shadow.ctx.fill()
            }
            lamp.ctx.globalCompositeOperation = 'destination-out'; lamp.ctx.globalAlpha = group.opacity ?? 1
            lamp.ctx.drawImage(shadow.canvas, x, y, w, h, x, y, w, h); lamp.ctx.globalAlpha = 1
          }
        }
        clear(lamp, width, height)
        const key = `${view.x}:${view.y}:${view.zoom}:${width}:${height}:${ambient}:${light.x}:${light.y}:${light.direction}:${light.spread}`
        const cached = this.staticFields.get(light.id)
        if (cached?.key === key && cached.groups === structures.fixed && cached.resting === resting.fixed) {
          lamp.ctx.drawImage(cached.buffer.canvas, 0, 0)
        } else {
          lamp.ctx.save(); transform(lamp.ctx, view)
          lamp.ctx.beginPath(); lamp.ctx.rect(0, 0, run.level.width, levelHeight(run.level)); lamp.ctx.clip()
          // Flicker changes output, not geometry. Cache its full-strength field
          // and modulate below so every stutter can reuse stationary shadows.
          lamp.ctx.resetTransform(); this.cone(lamp.ctx, light.flicker ? { ...light, fade: 1 } : light, view, ambient); lamp.ctx.restore()
          cast(structures.fixed); cast(resting.fixed)
          if (cacheable.has(light.id)) {
            const buffer = cached?.buffer ?? surface()
            clear(buffer, width, height); buffer.ctx.drawImage(lamp.canvas, 0, 0)
            this.staticFields.set(light.id, { key, groups: structures.fixed, resting: resting.fixed, buffer })
          }
        }
        cast(resting.moving)
        if (light.flicker && light.fade < 1) {
          lamp.ctx.globalCompositeOperation = 'source-atop'; lamp.ctx.globalAlpha = 1 - light.fade
          lamp.ctx.fillStyle = ambientColor; lamp.ctx.fillRect(0, 0, width, height); lamp.ctx.globalAlpha = 1
        }
        // Reuse this lamp's actual shadow mask, before its ambient underlay. The
        // short haze must stop at gates and terrain just like the real beam.
        if (nightMode) {
          clear(correction, width, height); transform(correction.ctx, view)
          drawLightHaze(correction.ctx, light, definition.ambient)
          correction.ctx.resetTransform(); correction.ctx.globalCompositeOperation = 'destination-in'; correction.ctx.drawImage(lamp.canvas, 0, 0)
          emission.ctx.drawImage(correction.canvas, 0, 0)
        }
        lamp.ctx.globalCompositeOperation = 'destination-over'; lamp.ctx.fillStyle = ambientColor; lamp.ctx.fillRect(0, 0, width, height)
        field.ctx.globalCompositeOperation = 'lighten'; field.ctx.drawImage(lamp.canvas, 0, 0)
      }

      // Lamp fields are complete. Keep source glow in their now-free scratch
      // canvas while the emission surface handles exposure masks.
      if (nightMode) { clear(lamp, width, height); lamp.ctx.drawImage(emission.canvas, 0, 0) }
      lighting = { lights, edges, bufferBytes: width * height * 4 * (6 + Number(!nightMode) + this.staticFields.size) + environmentBytes, backend: 'canvas',
        drawField: target => target.drawImage(cacheDayField ? this.daylight!.buffer.canvas : field.canvas, 0, 0) }
    }
    const environmentFields = regionLighting ? this.environmentLighting.render(run, view, readback, ENVIRONMENT_CANVAS_FIELD_PIXELS) : undefined
    if (environmentFields) {
      if (lighting.backend === 'canvas') {
        this.canvasFields!.field.ctx.globalCompositeOperation = 'lighten'
        this.canvasFields!.field.ctx.drawImage(environmentFields.ambient.canvas, 0, 0, width, height)
      } else {
        const combined = this.environmentLighting.resolve(view, lighting.drawField)
        lighting = { ...lighting, drawField: target => target.drawImage(combined, 0, 0) }
      }
    }
    const { lights, edges, bufferBytes, backend, drawField } = lighting
    // Night replays the terrain through several exposure and occlusion masks.
    // Retain its translucent relief in an existing surface and replay the same
    // pixels. Source glow uses the emission scratch surface after its other
    // passes finish, leaving this cache intact without adding any buffers.
    if (nightMode && this.reuseTerrainArtwork && ctx.globalAlpha === 1 && ctx.globalCompositeOperation === 'source-over') {
      const terrain = 'terrain' in run ? run.terrain : levelTerrain(run.level)
      const key = `${view.x}:${view.y}:${view.zoom}:${width}:${height}:${run.level.width}:${levelHeight(run.level)}:`
        + terrain.map(b => `${b.x},${b.y},${b.w},${b.h},${b.material},${b.groundCover},${b.zIndex}:${b.polygon?.flat() ?? b.profile?.flat() ?? ''}:${bezierKey(b)}`).join(';')
        + run.level.platforms.map(p => p.groundCover).join(',') + run.level.environment?.kind + JSON.stringify(run.level.environment?.groundCover ?? [])
        + `:${levelSerial(run.level)}`
      if (this.terrainRaster?.key !== key || this.terrainRaster.buffer !== haze) {
        clear(haze, width, height); transform(haze.ctx, view)
        drawTerrain(haze.ctx, terrain, run.level.platforms, run.level)
        this.terrainRaster = { key, buffer: haze }
      }
      this.terrainArtwork = { buffer: haze, view }
    } else this.terrainRaster = undefined
    // Cache only a static daylight terrain mask. Worlds with other ambient
    // artwork or changing light retain the complete composition below.
    // Cached daylight backgrounds are opaque. A lit screen needs fresh
    // coverage as the player crosses the glass.
    const hasGlass = screens && (run.level.courseDoors?.length || run.level.evaluationBoards?.length || run.level.texts?.some(t => t.style === 'terminal'))
    const cacheAmbient = !hasGlass && cacheAmbientWorld && backend === 'canvas'
    const cacheCorrections = cacheDayField && backend === 'canvas'
    if (!cacheAmbient) this.dayAmbient = undefined
    if (!cacheCorrections) this.dayCorrections = undefined
    // Allocate the already-budgeted scratch storage during the cold frame,
    // rather than resizing it when the settled background first becomes useful.
    if (cacheAmbient && this.cacheDayBackground && 'elapsed' in run) {
      if (correction.canvas.width !== width || correction.canvas.height !== height) clear(correction, width, height)
      if (this.dayAmbient?.groups !== structures.fixed) {
        for (const material of new Set(run.terrain.map(shape => shape.material ?? 'stone'))) terrainFill(correction.ctx, material)
      }
    }
    // The level's serial stands for all of its artwork: an edit in the studio makes a new level, while play keeps one.
    const dayKey = `${view.x}:${view.y}:${view.zoom}:${width}:${height}:${ambient}:${run.level.platforms.map(p => p.groundCover).join(',')}:${levelSerial(run.level)}`
    // Hub doors, placards and lettering belong to the cached background; it redraws when a door opens or shuts.
    const hubKey = 'hub' in run && run.hub ? `:${[...run.hub.open].join()}:${[...run.hub.placards].map(([id, lines]) => id + lines.join('/')).join()}:${[...run.hub.signs].join()}` : ''
    const backgroundKey = `${dayKey}:${document.fonts.status}${hubKey}`
    const stableDayView = cacheAmbient && this.dayBackgroundCandidate === backgroundKey
    this.dayBackgroundCandidate = cacheAmbient ? backgroundKey : undefined
    if (!cacheAmbient) this.dayBackground = undefined
    const background = cacheAmbient && ctx.globalAlpha === 1 && ctx.globalCompositeOperation === 'source-over'
      && this.dayBackground?.key === backgroundKey && this.dayBackground.groups === structures.fixed
      ? this.dayBackground.buffer : undefined
    const dayPatch = cacheAmbient ? dayActorPatch(run, view) : undefined
    // A night field without an active light is constant ambient. Both ambient
    // correction masks are exactly black; no beam or source haze is present.
    const emptyNight = this.skipEmptyNightPasses && nightMode && activeSources.length === 0
    const coverage: PaintCoverage = { ambientReadable: false }
    // This existing surface already holds the foreground's exact artwork for
    // airborne-light occlusion. Build it first and reuse its colors in the base
    // frame as well. Water, props, terrain and the player retain their order.
    const objectArtworkReused = this.reuseObjectArtwork && nightMode && !emptyNight && 'elapsed' in run
      && ctx.globalAlpha === 1 && ctx.globalCompositeOperation === 'source-over' && ctx.filter === 'none' && ctx.shadowBlur === 0
      && shadow.ctx.getContextAttributes().willReadFrequently === readback
    if (objectArtworkReused) {
      clear(shadow, width, height)
      this.world(shadow.ctx, run, view, nightMode, paintNormally, sources, editor, 'objects', false, coverage)
      this.objectArtwork = { buffer: shadow, view }
    }
    if (background && dayPatch) {
      ctx.save(); ctx.resetTransform(); ctx.globalCompositeOperation = 'source-over'
      // Clipping through a translucent wall joint can round the last pixel
      // differently. Draw a one-pixel bleed and cover it with the cache below.
      ctx.beginPath(); ctx.rect(dayPatch.x - 1, dayPatch.y - 1, dayPatch.w + 2, dayPatch.h + 2); ctx.clip()
    }
    this.world(ctx, run, view, nightMode, paintNormally, sources, editor, 'all', true, coverage)
    this.objectArtwork = undefined
    screens?.keepCoverage(ctx)
    ctx.save(); ctx.resetTransform(); ctx.globalCompositeOperation = 'multiply'; drawField(ctx)
    // Day's ambient exceeds the 65% readability floor. An unlit movement
    // playground has no full-exposure artwork to restore, either.
    const readableFloors: readonly (1 | .65)[] = nightMode ? [1, .65] : 'elapsed' in run || sources.some(source => source.fade > 0) ? [1] : []
    for (const floor of readableFloors) {
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
      const include: Parameters<typeof emissionPaint>[1] = (target, bounds) => {
        // Unknown artwork is never clipped. Night correction remains shared
        // across the existing readable artwork and the player's silhouette.
        if (!bounds || !this.boundedEmissions || nightMode) {
          left = 0; top = 0; right = width; bottom = height; return
        }
        const transform = target.getTransform()
        let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity
        for (const x of [bounds.x, bounds.x + bounds.w]) for (const y of [bounds.y, bounds.y + bounds.h]) {
          const point = transform.transformPoint({ x, y })
          l = Math.min(l, point.x); t = Math.min(t, point.y)
          r = Math.max(r, point.x); b = Math.max(b, point.y)
        }
        if (r < -2 || b < -2 || l > width + 2 || t > height + 2) return
        left = Math.min(left, l); top = Math.min(top, t)
        right = Math.max(right, r); bottom = Math.max(bottom, b)
      }
      const readableCorrection = cacheCorrections ? this.dayCorrections!.readable : correction
      if (!cacheCorrections) {
        clear(correction, width, height)
        // At full exposure the max(field, 1) is white everywhere. Painting the
        // field first cannot change the correction and needlessly copies it.
        if (!this.reuseExposureCorrection || floor !== 1) drawField(correction.ctx)
        correction.ctx.globalCompositeOperation = 'lighten'; correction.ctx.fillStyle = gray(floor); correction.ctx.fillRect(0, 0, width, height)
        correction.ctx.globalCompositeOperation = 'difference'; drawField(correction.ctx)
      }
      if (nightMode || !this.boundedEmissions) { left = 0; top = 0; right = width; bottom = height }
      else {
        // Find conservative coverage without painting. A small source rectangle
        // on a full-sized GPU canvas can still force a whole-canvas readback.
        // Keep the actual emission buffer small as well as its final composite.
        const coverage: WorldPaint = (target, exposure, _draw, _receivesLight, bounds) => {
          if (exposure === floor) include(target, bounds)
        }
        this.world(emission.ctx, run, view, nightMode, coverage, sources, editor)
      }
      // Outside the emission mask this layer is black and adds nothing. Replay
      // the same artwork into the cropped buffer; unknown artwork retains the
      // whole viewport. Two pixels cover raster edge filtering.
      const x = Math.max(0, Math.floor(left) - 2), y = Math.max(0, Math.floor(top) - 2)
      const w = Math.min(width, Math.ceil(right) + 2) - x, h = Math.min(height, Math.ceil(bottom) + 2) - y
      if (w <= 0 || h <= 0) continue
      // Tiny changes to a contact or its raster edge should not reallocate the
      // texture. Round only its storage, never its view or composite rectangle,
      // and keep that storage inside the existing full-viewport budget.
      const bufferWidth = this.reuseAmbientBuffer && !nightMode ? Math.min(width, Math.ceil(w / 32) * 32) : w
      const bufferHeight = this.reuseAmbientBuffer && !nightMode ? Math.min(height, Math.ceil(h / 32) * 32) : h
      clear(emission, bufferWidth, bufferHeight)
      this.world(emission.ctx, run, { ...view, x: view.x + x / view.zoom, y: view.y + y / view.zoom, width: w, height: h },
        nightMode, emissionPaint(floor), sources, editor)
      emission.ctx.globalCompositeOperation = 'destination-over'; emission.ctx.fillStyle = '#000'; emission.ctx.fillRect(0, 0, w, h)
      emission.ctx.globalCompositeOperation = 'multiply'; emission.ctx.drawImage(readableCorrection.canvas, x, y, w, h, 0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(emission.canvas, 0, 0, w, h, x, y, w, h)
    }
    // Foreground coverage keeps both airborne light effects behind solid art.
    // Draw it once per frame; only alpha is used, including the player's fade.
    if (nightMode && !emptyNight && !objectArtworkReused) {
      clear(shadow, width, height)
      this.world(shadow.ctx, run, view, nightMode, paintNormally, sources, editor, 'objects')
    }
    // Structural solids (and the back wall at night) receive ambient only. Replay the
    // full artwork order to remove direct light from their visible pixels,
    // preserving objects, emissions and translucent silhouettes in front.
    const ambientReadableSkipped = this.skipEmptyAmbientPass && !coverage.ambientReadable
    const ambientFloors: readonly (0 | .65)[] = emptyNight ? [] : nightMode ? ambientReadableSkipped ? [0] : [0, .65] : [0]
    for (const floor of ambientFloors) {
      const ambientCorrection = cacheCorrections ? this.dayCorrections!.ambient : correction
      if (!cacheCorrections && this.reuseExposureCorrection && !nightMode && readableFloors.includes(1)) {
        // Day's field is never below ambient. Reuse the preceding (1-field):
        // (1-ambient)-(1-field) = field-ambient, in the same 8-bit arithmetic.
        correction.ctx.globalCompositeOperation = 'difference'
        correction.ctx.fillStyle = gray((255 - Math.round(ambient * 255)) / 255)
        correction.ctx.fillRect(0, 0, width, height)
      } else if (!cacheCorrections) {
        clear(correction, width, height); drawField(correction.ctx)
        if (floor) { correction.ctx.globalCompositeOperation = 'lighten'; correction.ctx.fillStyle = gray(floor); correction.ctx.fillRect(0, 0, width, height) }
        correction.ctx.globalCompositeOperation = 'difference'
        if (environmentFields) {
          if (floor) {
            const crop = environmentFields.readableCrop
            correction.ctx.drawImage(environmentFields.readable.canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height)
          } else correction.ctx.drawImage(environmentFields.ambient.canvas, 0, 0, width, height)
        }
        else { correction.ctx.fillStyle = gray(Math.max(floor, ambient)); correction.ctx.fillRect(0, 0, width, height) }
      }
      if (cacheAmbient) {
        const key = dayKey
        if (this.dayAmbient?.key !== key || this.dayAmbient.groups !== structures.fixed) {
          const buffer = haze
          clear(buffer, width, height)
          const structural: WorldPaint = (_ctx, exposure, draw, receivesLight = true) => {
            if (!receivesLight && exposure <= .65) draw()
          }
          this.world(buffer.ctx, run, view, false, structural, sources, false)
          buffer.ctx.globalCompositeOperation = 'destination-over'; buffer.ctx.fillStyle = '#000'; buffer.ctx.fillRect(0, 0, width, height)
          buffer.ctx.globalCompositeOperation = 'multiply'; buffer.ctx.drawImage(ambientCorrection.canvas, 0, 0)
          // Disjoint pixel tiles conservatively cover the solid art. Cropping
          // each composite avoids blending black air pixels on a CPU renderer.
          const tile = 128, rows = Math.ceil(height / tile), columns = Math.ceil(width / tile)
          const covered = Array.from({ length: rows }, () => Array<boolean>(columns).fill(false))
          for (const shape of run.terrain) {
            const left = Math.max(0, Math.floor(((shape.x - view.x) * view.zoom - 2) / tile))
            const top = Math.max(0, Math.floor(((shape.y - view.y) * view.zoom - 2) / tile))
            const right = Math.min(columns - 1, Math.floor(((shape.x + shape.w - view.x) * view.zoom + 2) / tile))
            const bottom = Math.min(rows - 1, Math.floor(((shape.y + shape.h - view.y) * view.zoom + 2) / tile))
            for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) covered[y][x] = true
          }
          const regions: { x: number; y: number; w: number; h: number }[] = []
          for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) if (covered[y][x]) {
            let end = x + 1
            while (end < columns && covered[y][end]) end++
            const width = Math.min(view.width, end * tile) - x * tile, height = Math.min(view.height, (y + 1) * tile) - y * tile
            const previous = regions.find(region => region.x === x * tile && region.w === width && region.y + region.h === y * tile)
            if (previous) previous.h += height
            else regions.push({ x: x * tile, y: y * tile, w: width, h: height })
            x = end - 1
          }
          this.dayAmbient = { key, groups: structures.fixed, buffer, regions }
        }
        // Rebuild the complete mask only around actual foreground artwork.
        // The immutable full-size cache needs no per-frame texture upload.
        const { x, y, w, h } = dayPatch!
        if (!background) {
          ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.beginPath(); ctx.rect(0, 0, width, height)
          if (w > 0 && h > 0) ctx.rect(x, y, w, h)
          ctx.clip('evenodd')
          for (const r of this.dayAmbient.regions) ctx.drawImage(this.dayAmbient.buffer.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h)
          ctx.restore()
        }
        if (w > 0 && h > 0) {
          clear(shadow, Math.min(width, Math.ceil(w / 32) * 32), Math.min(height, Math.ceil(h / 32) * 32))
          this.world(shadow.ctx, run, { ...view, x: view.x + x / view.zoom, y: view.y + y / view.zoom, width: w, height: h },
            false, ambientSurfacePaint(0, .65), sources, false)
          shadow.ctx.globalCompositeOperation = 'destination-over'; shadow.ctx.fillStyle = '#000'; shadow.ctx.fillRect(0, 0, w, h)
          shadow.ctx.globalCompositeOperation = 'multiply'; shadow.ctx.drawImage(ambientCorrection.canvas, x, y, w, h, 0, 0, w, h)
          ctx.globalCompositeOperation = 'difference'; ctx.drawImage(shadow.canvas, 0, 0, w, h, x, y, w, h)
        }
        if (!background && this.cacheDayBackground && stableDayView && cacheCorrections && 'elapsed' in run) {
          // Correction is unused while the two immutable correction fields
          // live in lamp/field. Store the final static background there, adding
          // no surface. A moving view uses the ordinary path until it settles.
          clear(correction, width, height); transform(correction.ctx, view)
          this.paintBackdrop(correction.ctx, run, view, true)
          drawWallTexts(correction.ctx, wallLettering(run.level), false, paintNormally, wallWear(run.level))
          drawHubDoors(correction.ctx, run.level, run.hub, false, paintNormally)
          this.paintTerrain(correction.ctx, run, view)
          correction.ctx.resetTransform(); correction.ctx.globalCompositeOperation = 'multiply'; drawField(correction.ctx)
          correction.ctx.globalCompositeOperation = 'difference'; correction.ctx.drawImage(this.dayAmbient.buffer.canvas, 0, 0)
          this.dayBackground = { key: backgroundKey, groups: structures.fixed, buffer: correction }
        }
        continue
      }
      // Daylight has no source haze. Reuse its full-size scratch surface here
      // so the small emission canvas is not resized to the viewport and back
      // every frame. Night keeps its haze intact; no extra buffer is allocated.
      const mask = this.reuseAmbientBuffer && !nightMode ? haze : emission
      clear(mask, width, height)
      this.world(mask.ctx, run, view, nightMode, ambientSurfacePaint(floor, nightMode ? floor : .65), sources, editor, 'all', nightMode && floor === 0)
      mask.ctx.globalCompositeOperation = 'destination-over'; mask.ctx.fillStyle = '#000'; mask.ctx.fillRect(0, 0, width, height)
      mask.ctx.globalCompositeOperation = 'multiply'; mask.ctx.drawImage(ambientCorrection.canvas, 0, 0)
      ctx.globalCompositeOperation = 'difference'; ctx.drawImage(mask.canvas, 0, 0)
    }
    const erase: WorldPaint = (target, _exposure, draw) => { target.save(); target.globalCompositeOperation = 'destination-out'; draw(); target.restore() }
    const beamStrength = nightMode ? beamHazeStrength(definition.ambient) : 0
    if (beamStrength > 0 && lights) {
      // Reuse the resolved max light field: real occlusion, narrow cone edges,
      // power fades and room clipping, without another light pass or buffer.
      clear(correction, width, height); drawField(correction.ctx)
      correction.ctx.globalCompositeOperation = 'difference'
      if (environmentFields) correction.ctx.drawImage(environmentFields.ambient.canvas, 0, 0, width, height)
      else { correction.ctx.fillStyle = ambientColor; correction.ctx.fillRect(0, 0, width, height) }
      correction.ctx.globalCompositeOperation = 'multiply'; correction.ctx.fillStyle = '#f4f2e9'
      correction.ctx.fillRect(0, 0, width, height)
      correction.ctx.globalCompositeOperation = 'destination-out'; correction.ctx.drawImage(shadow.canvas, 0, 0)
      // The beam is airborne scenery behind readable wall art and physical
      // objects. It must not wash out clocks, coins, text or the player's ink.
      this.world(correction.ctx, run, view, nightMode, erase, sources, editor, 'wall')
      ctx.save(); ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha *= beamStrength / (1 - ambient)
      ctx.drawImage(correction.canvas, 0, 0); ctx.restore()
    }
    // Keep the stronger short source glow behind physical objects and fixtures.
    if (nightMode && !emptyNight) {
      // Emissions are complete. Borrow that scratch surface for source
      // glow so the existing haze surface can retain the static terrain art.
      const glow = backend === 'gpu' ? emission : this.canvasFields!.lamp
      if (backend === 'gpu') {
        this.terrainArtwork = undefined
        clear(glow, width, height)
        glow.ctx.drawImage(this.gpu!.canvas, width, 0, width, height, 0, 0, width, height)
      }
      glow.ctx.globalCompositeOperation = 'destination-out'; glow.ctx.drawImage(shadow.canvas, 0, 0)
      glow.ctx.globalCompositeOperation = 'source-over'
      glow.ctx.save(); transform(glow.ctx, view); drawLightFixtures(glow.ctx, sources, erase); glow.ctx.restore()
      ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(glow.canvas, 0, 0)
    }
    ctx.restore()
    if (background && dayPatch) {
      ctx.restore()
      ctx.save(); ctx.resetTransform()
      ctx.beginPath(); ctx.rect(0, 0, width, height)
      ctx.rect(dayPatch.x, dayPatch.y, dayPatch.w, dayPatch.h); ctx.clip('evenodd')
      ctx.drawImage(background.canvas, 0, 0)
      ctx.restore()
    }
    screens?.restoreCoverage(ctx)
    return { lights, edges, bufferBytes, backend, sources, dayAmbientCached: cacheAmbient, dayCorrectionsCached: cacheCorrections,
      dayBackgroundCached: !!background, objectArtworkReused, ambientReadableSkipped }
  }
  release() {
    this.environmentLighting.release()
    this.gpu?.dispose(); this.gpu = undefined
    for (const { canvas } of Object.values(this.canvasFields ?? {})) canvas.width = canvas.height = 0
    this.canvasFields = undefined
    for (const { canvas } of Object.values(this.buffers ?? {})) canvas.width = canvas.height = 0
    for (const { buffer } of this.staticFields.values()) buffer.canvas.width = buffer.canvas.height = 0
    this.staticFields.clear(); this.resting.reset()
    this.buffers = undefined; this.gradients.clear()
    this.terrainArtwork = undefined; this.terrainRaster = undefined; this.objectArtwork = undefined
    this.dayAmbient = undefined; this.dayCorrections = undefined; this.dayBackground = undefined; this.dayBackgroundCandidate = undefined
    if (this.daylight) this.daylight.buffer.canvas.width = this.daylight.buffer.canvas.height = 0
    this.daylight = undefined
  }
  /** Let go of the WebGL layers' GPU memory too; they rebuild if a frame needs them again. */
  releaseWorldLayers() { this.worldLayers?.dispose() }
  dispose() { this.release(); this.terrain = undefined; this.structures.reset(); this.state.reset(); this.worldLayers?.dispose() }
}
