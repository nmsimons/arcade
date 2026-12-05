import { backWallPath, regionLighting } from './environment.ts'
import { polygonPoints, polygonArea, pointInside } from './geometry.ts'
import { exposedBoundary, isExitEdge, terrainBoundary, terrainShadowsPoint } from './lightingBoundary.ts'
import type { TerrainEdge } from './lightingBoundary.ts'
import { mechanismShape } from './mechanisms.ts'
import { shadowQuad } from './lightingModel.ts'
import type { LightingWorld } from './lightingModel.ts'
import type { LightingView } from './lightingRender.ts'
import type { JumpLevel } from './level.ts'
import { terrainRegionLighting } from './terrainRegionLighting.ts'
import { terrainDrawOrder } from './terrainOrder.ts'
import { androidDaylightMaterials } from './androidArtwork.ts'
import type { AndroidMaterials } from './androidArtwork.ts'
import { ENVIRONMENT_FIELD_MARGIN as FIELD_MARGIN, ENVIRONMENT_NOISE_SIZE as NOISE_SIZE, environmentFieldScale } from './lightingBudget.ts'
export { environmentBufferBytes } from './lightingBudget.ts'

const DARK = .35, DAY = .95, REACH = 600
/**
 * Rock casts sharp shadows in the daylight through an opening, as it does in a lamp's cone: one shadow from the
 * opening's middle, in an air field at the lamps' light-field resolution. Drawn into a small field and stretched to
 * the screen, the same hard wedge read as a staircase of blocks beside the lamps' exact cones; sixteen softened
 * samples hid the blocks but blurred every shadow (December 3 to 4, 2026).
 *
 * Each shadow also covers the solids that cast it, so the shadow and the rock join without a seam. Terrain is
 * painted over the air, but the air under a rock's edge pixels still shows through its antialiasing and the field's
 * stretch, so rock cells then take the brightest air within two cells (`ROCK_FILL_OFFSETS`): a lit face reads lit on
 * both sides, and a shadowed face, or a face hidden behind other rock, dark on both.
 */
const ROCK_FILL_OFFSETS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]
type Box = { x: number; y: number; w: number; h: number }
const gray = (n: number) => { const v = Math.round(n * 255); return `rgb(${v},${v},${v})` }
const buffer = (software = true) => { const canvas = document.createElement('canvas'); return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: software })! } }
type Surface = ReturnType<typeof buffer>
type Portal = { x: number; y: number; a: readonly [number, number]; b: readonly [number, number] }
type Appearance = { terrain: ReadonlyMap<JumpLevel['platforms'][number], number>; frame: number }
type Scene = { level: JumpLevel; mechanisms: string; portals: Portal[]; edges: TerrainEdge[]; appearance: Appearance; platforms: JumpLevel['platforms']; solids: JumpLevel['platforms'] }
type TerrainBatch = { exposure: number; path: Path2D; joins: TerrainEdge[] }

/** Bright-region ambient enters through actual gaps in the rock, rather than
 * stopping at a back-wall polygon. It works with either background. */
export function daylightPortals(level: JumpLevel): Portal[] {
  if (!level.environment) return []
  const portals: Portal[] = []
  for (const [index, wall] of level.environment.walls.entries()) {
    const points = polygonPoints(wall), edges = points.map((p, i): TerrainEdge => [p, points[(i + 1) % points.length]])
    const covers = [...level.platforms, ...level.environment.walls.slice(index + 1)]
    for (const [a, b] of exposedBoundary(edges, covers)) {
      if (a[0] === b[0] && (a[0] === 0 || a[0] === level.width) || a[1] === b[1] && (a[1] === 0 || a[1] === (level.floor ?? level.height))) continue
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.min(4, Math.ceil(length / 80))
      for (let i = 0; i < count; i++) {
        const t = (i + .5) / count, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t
        const nx = (b[1] - a[1]) / length * 2, ny = -(b[0] - a[0]) / length * 2
        const sign = regionLighting(level.environment, x + nx, y + ny) === 'day' ? 1 : -1
        const outside = { x: x + nx * sign, y: y + ny * sign }, inside = { x: x - nx * sign, y: y - ny * sign }
        if (regionLighting(level.environment, outside.x, outside.y) !== 'day' || regionLighting(level.environment, inside.x, inside.y) !== 'night'
          || level.platforms.some(p => pointInside(p, outside.x, outside.y) || pointInside(p, inside.x, inside.y))) continue
        portals.push({ ...outside,
          a: [a[0] + (b[0] - a[0]) * i / count + nx * sign, a[1] + (b[1] - a[1]) * i / count + ny * sign],
          b: [a[0] + (b[0] - a[0]) * (i + 1) / count + nx * sign, a[1] + (b[1] - a[1]) * (i + 1) / count + ny * sign] })
      }
    }
  }
  return portals
}

export function portalExposure(distance: number) {
  const t = Math.max(0, Math.min(1, distance / REACH))
  return DARK + (DAY - DARK) * (1 - t * t * (3 - 2 * t)) ** 2
}
const portalDistance = (light: Portal, x: number, y: number) => {
  const dx = light.b[0] - light.a[0], dy = light.b[1] - light.a[1]
  const t = Math.max(0, Math.min(1, ((x - light.a[0]) * dx + (y - light.a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - light.a[0] - dx * t, y - light.a[1] - dy * t)
}
function airExposure(level: JumpLevel, portals: Portal[], edges: TerrainEdge[], x: number, y: number) {
  if (!level.environment || regionLighting(level.environment, x, y) === 'day') return DAY
  return portals.reduce((value, light) => {
    const distance = portalDistance(light, x, y)
    return distance < REACH && !terrainShadowsPoint(light, edges, x, y) ? Math.max(value, portalExposure(distance)) : value
  }, DARK)
}

/** A strip plus round end caps is one distance field for the whole opening.
 * Neighboring pieces agree exactly, instead of overlapping circular spotlights.
 * Every opening's strip and caps are the same gradients, made once, placed by the transform. Each cap fills only
 * the half beyond its end (and a little of the strip): the strip is at least as bright as a cap within it. */
let portalGradients: { strip: CanvasGradient; cap: CanvasGradient } | undefined
function drawPortalField(ctx: CanvasRenderingContext2D, light: Portal) {
  const dx = light.b[0] - light.a[0], dy = light.b[1] - light.a[1], length = Math.hypot(dx, dy)
  if (!portalGradients) {
    const strip = ctx.createLinearGradient(0, -REACH, 0, REACH), cap = ctx.createRadialGradient(0, 0, 0, 0, 0, REACH)
    for (let i = 0; i <= 48; i++) strip.addColorStop(i / 48, gray(portalExposure(Math.abs(i / 24 - 1) * REACH)))
    for (let i = 0; i <= 24; i++) cap.addColorStop(i / 24, gray(portalExposure(REACH * i / 24)))
    portalGradients = { strip, cap }
  }
  ctx.save(); ctx.translate(light.a[0], light.a[1]); ctx.rotate(Math.atan2(dy, dx)); ctx.globalCompositeOperation = 'lighten'
  ctx.fillStyle = portalGradients.strip; ctx.fillRect(0, -REACH, length, REACH * 2)
  // The caps overlap the strip's ends a little, so the end of one opening's piece is not an antialiased seam.
  ctx.fillStyle = portalGradients.cap; ctx.fillRect(-REACH, -REACH, REACH + 4, REACH * 2)
  ctx.translate(length, 0); ctx.fillRect(-4, -REACH, REACH + 4, REACH * 2)
  ctx.restore()
}

export class EnvironmentLighting {
  private geometry?: Scene
  private fields?: { ambient: Surface; readable: Surface }
  private terrainPaths?: { level: JumpLevel; batches: TerrainBatch[] }
  private shadowPaths?: { scene: Scene; solids: Path2D; shades: Path2D[] }
  /** Each opening's shadow, kept until a door or lift within its reach moves. Built for every opening from every
   * edge in the level, the shadows cost about 160 ms on Exit II, again on every frame its tower door moved. */
  private portalShades?: { level: JumpLevel; shades: { key: string; path: Path2D }[] }
  /** A view-sized scratch: each opening's light and shadow before it joins the others, and the rock fill, then the
   * GPU backend's resolve, which follows the build. */
  private native?: Surface
  private air?: { level: JumpLevel; scene: Scene; shades: Path2D[]; zoom: number; width: number; height: number; ox: number; oy: number }
  private readableCrop!: Box
  private software = false
  /** Counts the rebuilds of the fields `render` returns, so a renderer copying them knows when they changed. */
  revision = 0
  private playerAppearance?: { scene: Scene; x: number; y: number; materials: AndroidMaterials }
  /** Each door, gate and lift position's whole-piece shade, as terrain's (`mechanismShade`). */
  private mechanismShades?: { level: JumpLevel; shades: Map<string, number> }
  private boundedAmbient?: Surface
  private noise?: { canvas: HTMLCanvasElement; pattern: CanvasPattern; transform: DOMMatrix }
  private key = ''
  /** The fades step by one grey value every few world units, and stretched to the view they read as bands. Add
   * 0..2 grey values of a world-anchored grain, then subtract one: unlike a translucent noise overlay, this does not
   * pull the fade toward middle grey, and the night ambient remains a floor. Only each opening's own light takes it,
   * where the field is painted: daylight regions and shadows stay even. */
  private dither(ctx: CanvasRenderingContext2D, ox: number, oy: number, x: number, y: number, w: number, h: number) {
    if (!this.noise) {
      const tile = buffer(false), pixels = tile.ctx.createImageData(NOISE_SIZE, NOISE_SIZE)
      tile.canvas.width = tile.canvas.height = NOISE_SIZE
      for (let i = 0; i < NOISE_SIZE * NOISE_SIZE; i++) {
        let n = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); n = Math.imul(n ^ n >>> 16, 0xc2b2ae35); n ^= n >>> 16
        const value = n & 255, p = i * 4
        pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = value; pixels.data[p + 3] = 255
      }
      tile.ctx.putImageData(pixels, 0, 0)
      this.noise = { canvas: tile.canvas, pattern: ctx.createPattern(tile.canvas, 'repeat')!, transform: new DOMMatrix() }
    }
    this.noise.transform.e = -ox; this.noise.transform.f = -oy
    this.noise.pattern.setTransform(this.noise.transform)
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 2 / 255
    ctx.fillStyle = this.noise.pattern; ctx.fillRect(x, y, w, h)
    ctx.globalCompositeOperation = 'difference'; ctx.globalAlpha = 1
    ctx.fillStyle = '#010101'; ctx.fillRect(x, y, w, h)
    ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = gray(DARK); ctx.fillRect(x, y, w, h)
    ctx.globalCompositeOperation = 'source-over'
  }
  private scene(run: LightingWorld) {
    const portals = this.geometry?.level === run.level ? this.geometry.portals : daylightPortals(run.level)
    // A blocker outside every opening's bounded reach cannot intersect a ray
    // contributing to this field. Its motion must not invalidate cave daylight.
    const blockers = run.mechanisms.map(mechanismShape).filter(shape => portals.some(light =>
      shape.x <= Math.max(light.a[0], light.b[0]) + REACH && shape.x + shape.w >= Math.min(light.a[0], light.b[0]) - REACH
      && shape.y <= Math.max(light.a[1], light.b[1]) + REACH && shape.y + shape.h >= Math.min(light.a[1], light.b[1]) - REACH))
    const mechanisms = blockers.map(m => `${m.x},${m.y},${m.w},${m.h}`).join(';')
    if (this.geometry?.level !== run.level || this.geometry.mechanisms !== mechanisms) {
      const edges = terrainBoundary([...run.level.platforms, ...blockers])
      const environment = run.level.environment
      const appearance = this.geometry?.level === run.level ? this.geometry.appearance : {
        terrain: new Map(run.level.platforms.map(platform => [platform,
          environment && terrainRegionLighting(environment, platform) === 'night' ? DARK : DAY])),
        frame: environment && terrainRegionLighting(environment, { x: 0, y: 0, w: run.level.width, h: run.level.floor ?? run.level.height ?? 1020 }) === 'night' ? DARK : DAY,
      }
      this.geometry = { level: run.level, mechanisms, portals, appearance, edges,
        platforms: terrainDrawOrder(run.level.platforms).map(index => run.level.platforms[index]).reverse(), solids: [...run.level.platforms, ...blockers] }
      this.key = ''
    }
    return this.geometry
  }
  /**
   * One opening's shadow, cast from its middle as `exposureAt` judges it. An opening lights only what lies within
   * REACH of it, and any ray from its middle to such a point stays within that reach, so only terrain near the
   * opening can shadow its light: the rest of the level is left out, and the path is rebuilt only when a door or
   * lift near it moves.
   */
  private portalShadow(scene: Scene, index: number) {
    if (this.portalShades?.level !== scene.level) this.portalShades = { level: scene.level, shades: [] }
    const light = scene.portals[index]
    const x0 = Math.min(light.a[0], light.b[0]) - REACH, x1 = Math.max(light.a[0], light.b[0]) + REACH
    const y0 = Math.min(light.a[1], light.b[1]) - REACH, y1 = Math.max(light.a[1], light.b[1]) + REACH
    const near = (box: Box) => box.x <= x1 && box.x + box.w >= x0 && box.y <= y1 && box.y + box.h >= y0
    // The solids after the level's own platforms are its doors and lifts, where they stand now.
    const key = scene.solids.slice(scene.level.platforms.length).filter(near).map(m => `${m.x},${m.y},${m.w},${m.h}`).join(';')
    const saved = this.portalShades.shades[index]
    if (saved?.key === key) return saved.path
    const edges = scene.edges.filter(([a, b]) => Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1)
    // Every face's shadow, and the solids casting them, are one path: neighbouring shadows join without
    // antialiased seams, and each shadow joins its rock.
    const path = new Path2D()
    for (const shape of scene.solids) if (near(shape)) {
      polygonPoints(shape).forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y)); path.closePath()
    }
    for (const [a, b] of edges) if (isExitEdge(light, [a, b])) {
      const points = shadowQuad(light, a, b, REACH * 3)
      if (polygonArea(points) < 0) points.reverse()
      points.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y)); path.closePath()
    }
    this.portalShades.shades[index] = { key, path }
    return path
  }
  exposureAt(run: LightingWorld, x: number, y: number) {
    const { portals, edges } = this.scene(run)
    return airExposure(run.level, portals, edges, x, y)
  }
  private terrainValue(scene: Scene, x: number, y: number) {
    const host = scene.platforms.find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h && pointInside(p, x, y))
    if (!host) return null
    return scene.appearance.terrain.get(host) ?? DARK
  }
  /** A door, gate or lift's shade where it stands: dark if any of it is in a Night region (terrainRegionLighting). */
  private mechanismShade(level: JumpLevel, shape: Box) {
    if (this.mechanismShades?.level !== level) this.mechanismShades = { level, shades: new Map() }
    const key = `${shape.x},${shape.y},${shape.w},${shape.h}`, shades = this.mechanismShades.shades
    let shade = shades.get(key)
    if (shade === undefined) {
      if (shades.size > 512) shades.clear()
      shade = level.environment && terrainRegionLighting(level.environment, shape) === 'night' ? DARK : DAY
      shades.set(key, shade)
    }
    return shade
  }
  terrainExposureAt(run: LightingWorld, x: number, y: number) { return this.terrainValue(this.scene(run), x, y) }
  frameExposureAt(run: LightingWorld) { return this.scene(run).appearance.frame }
  playerMaterials(run: LightingWorld) {
    const scene = this.scene(run), x = run.player.x, y = run.player.y - (run.player.inverted ? -31 : 31)
    const saved = this.playerAppearance
    if (saved?.scene === scene && saved.x === x && saved.y === y) return saved.materials
    const exposure = airExposure(run.level, scene.portals, scene.edges, x, y)
    const materials = androidDaylightMaterials((exposure - DARK) / (DAY - DARK))
    this.playerAppearance = { scene, x, y, materials }
    return materials
  }
  /** `fieldPixels` bounds the air field: the light field's by default, less in a Canvas renderer's frame. */
  render(run: LightingWorld, view: LightingView, software = false, fieldPixels?: number) {
    if (this.software !== software) { this.release(); this.software = software }
    const scene = this.scene(run)
    // Doors, gates and lifts are painted into the field at their own shade, so it changes when they move.
    const key = `${view.x}:${view.y}:${view.zoom}:${view.width}:${view.height}:${run.mechanisms.map(m => `${m.x},${m.y}`).join(';')}`
    const fields = this.fields ??= { ambient: buffer(software), readable: buffer(software) }
    if (this.key === key) return { ...fields, ambient: this.boundedAmbient!, readableCrop: this.readableCrop }
    if (this.shadowPaths?.scene !== scene) {
      const solids = new Path2D()
      for (const shape of scene.solids) {
        polygonPoints(shape).forEach(([x, y], i) => i ? solids.lineTo(x, y) : solids.moveTo(x, y)); solids.closePath()
      }
      this.shadowPaths = { scene, solids, shades: scene.portals.map((_, index) => this.portalShadow(scene, index)) }
    }
    const { shades, solids } = this.shadowPaths
    // The air field is at the lamps' light-field resolution, so its shadows read as sharp as theirs. It is kept as
    // the camera moves: within its margin it is only cropped differently, and past it, it scrolls and paints only
    // the strip it uncovers. A door or lift paints only the reach of the openings whose shadows it changes.
    // Its zoom steps by an eighth of an octave, at most the light field's, so an entrance's easing zoom rebuilds it
    // a few times rather than on every frame; the crop stretches it to the view.
    const zoom = 2 ** (Math.floor(Math.log2(view.zoom * environmentFieldScale(view.width, view.height, fieldPixels)) * 8 + 1e-9) / 8)
    const width = Math.max(1, Math.ceil(view.width / view.zoom * zoom)), height = Math.max(1, Math.ceil(view.height / view.zoom * zoom))
    const fieldWidth = width + FIELD_MARGIN * 2, fieldHeight = height + FIELD_MARGIN * 2, border = 2
    const left = view.x * zoom, top = view.y * zoom
    const field = fields.ambient, scratch = this.native ??= buffer(software)
    const fits = (surface: Surface) => {
      if (surface.canvas.width < fieldWidth || surface.canvas.height < fieldHeight) {
        surface.canvas.width = Math.max(surface.canvas.width, fieldWidth); surface.canvas.height = Math.max(surface.canvas.height, fieldHeight)
      }
    }
    const old = this.air
    const reuse = old?.level === run.level && old.zoom === zoom && old.width === fieldWidth && old.height === fieldHeight
    const inside = reuse && left >= old.ox + border && top >= old.oy + border
      && left + width <= old.ox + fieldWidth - border && top + height <= old.oy + fieldHeight - border
    const air = this.air = inside ? { ...old, scene, shades } : { level: run.level, scene, shades, zoom, width: fieldWidth, height: fieldHeight,
      ox: Math.floor(left) - FIELD_MARGIN, oy: Math.floor(top) - FIELD_MARGIN }
    const levelHeight = run.level.floor ?? run.level.height ?? 1020
    /** Paints the field's pixels in a rectangle: the walls' regions, then each opening that reaches it. */
    const paint = (x: number, y: number, w: number, h: number) => {
      const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(fieldWidth, x + w), y1 = Math.min(fieldHeight, y + h)
      if (x1 <= x0 || y1 <= y0) return
      const ctx = field.ctx
      ctx.save(); ctx.resetTransform(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip()
      ctx.fillStyle = gray(DARK); ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      ctx.save()
      // A coarse antialiased room clip can leave a partly lit texel where the
      // back wall ends on the same edge. Keep those texels at night ambient;
      // the sky's own full-resolution artwork supplies its exact silhouette.
      const roomLeft = Math.ceil(-air.ox), roomTop = Math.ceil(-air.oy)
      const roomRight = Math.floor(run.level.width * zoom - air.ox), roomBottom = Math.floor(levelHeight * zoom - air.oy)
      ctx.beginPath(); ctx.rect(roomLeft, roomTop, roomRight - roomLeft, roomBottom - roomTop); ctx.clip()
      ctx.setTransform(zoom, 0, 0, zoom, -air.ox, -air.oy)
      ctx.fillStyle = gray(run.level.environment!.baseLighting === 'night' ? DARK : DAY)
      ctx.fillRect((x0 + air.ox) / zoom, (y0 + air.oy) / zoom, (x1 - x0) / zoom, (y1 - y0) / zoom)
      let pending: 'day' | 'night' | null = null
      for (const wall of run.level.environment!.walls) {
        const light = wall.lighting ?? 'night'
        if (light !== pending) {
          if (pending) ctx.fill()
          ctx.beginPath(); ctx.fillStyle = gray(light === 'day' ? DAY : DARK); pending = light
        }
        backWallPath(ctx, wall)
      }
      if (pending) ctx.fill()
      ctx.restore()
      // Each opening's light, less its shadow, joins the field by the brighter of the two.
      let lit = false
      for (const [index, light] of scene.portals.entries()) {
        const px0 = Math.max(x0, Math.floor((Math.min(light.a[0], light.b[0]) - REACH) * zoom - air.ox))
        const py0 = Math.max(y0, Math.floor((Math.min(light.a[1], light.b[1]) - REACH) * zoom - air.oy))
        const px1 = Math.min(x1, Math.ceil((Math.max(light.a[0], light.b[0]) + REACH) * zoom - air.ox))
        const py1 = Math.min(y1, Math.ceil((Math.max(light.a[1], light.b[1]) + REACH) * zoom - air.oy))
        if (px1 <= px0 || py1 <= py0) continue
        lit = true
        const s = scratch.ctx
        s.save(); s.resetTransform(); s.globalAlpha = 1; s.globalCompositeOperation = 'source-over'
        s.beginPath(); s.rect(px0, py0, px1 - px0, py1 - py0); s.clip()
        s.fillStyle = gray(DARK); s.fillRect(px0, py0, px1 - px0, py1 - py0)
        s.setTransform(zoom, 0, 0, zoom, -air.ox, -air.oy)
        drawPortalField(s, light)
        s.resetTransform(); this.dither(s, air.ox, air.oy, px0, py0, px1 - px0, py1 - py0)
        s.setTransform(zoom, 0, 0, zoom, -air.ox, -air.oy)
        // The shadow leaves this opening's light out, so whatever lights the shadowed air otherwise shows through.
        s.globalCompositeOperation = 'destination-out'; s.fill(shades[index])
        s.restore()
        ctx.globalCompositeOperation = 'lighten'; ctx.drawImage(scratch.canvas, px0, py0, px1 - px0, py1 - py0, px0, py0, px1 - px0, py1 - py0)
      }
      if (lit) {
        // Rock cells take the brightest air within two cells (see ROCK_FILL_OFFSETS). The air is read from a copy
        // with the rock at night ambient, so rock filled in an earlier paint, beside this one, passes nothing on.
        const s = scratch.ctx, gx = Math.max(0, x0 - 2), gy = Math.max(0, y0 - 2)
        const gw = Math.min(fieldWidth, x1 + 2) - gx, gh = Math.min(fieldHeight, y1 + 2) - gy
        s.save(); s.resetTransform(); s.globalAlpha = 1; s.beginPath(); s.rect(gx, gy, gw, gh); s.clip()
        s.globalCompositeOperation = 'copy'; s.drawImage(field.canvas, gx, gy, gw, gh, gx, gy, gw, gh)
        s.globalCompositeOperation = 'source-over'; s.setTransform(zoom, 0, 0, zoom, -air.ox, -air.oy); s.fillStyle = gray(DARK); s.fill(solids)
        s.restore()
        ctx.save(); ctx.setTransform(zoom, 0, 0, zoom, -air.ox, -air.oy); ctx.clip(solids); ctx.resetTransform()
        ctx.globalCompositeOperation = 'lighten'
        for (const [dx, dy] of ROCK_FILL_OFFSETS) ctx.drawImage(scratch.canvas, gx, gy, gw, gh, gx + dx, gy + dy, gw, gh)
        ctx.restore()
      }
      ctx.restore()
    }
    const reach = (index: number) => {
      const light = scene.portals[index]
      const x0 = Math.floor((Math.min(light.a[0], light.b[0]) - REACH) * zoom - air.ox), y0 = Math.floor((Math.min(light.a[1], light.b[1]) - REACH) * zoom - air.oy)
      return [x0, y0, Math.ceil((Math.max(light.a[0], light.b[0]) + REACH) * zoom - air.ox) - x0, Math.ceil((Math.max(light.a[1], light.b[1]) + REACH) * zoom - air.oy) - y0] as const
    }
    if (!reuse) {
      fits(field); fits(scratch)
      paint(0, 0, fieldWidth, fieldHeight)
    } else {
      const dx = old.ox - air.ox, dy = old.oy - air.oy
      if (Math.abs(dx) >= fieldWidth || Math.abs(dy) >= fieldHeight) paint(0, 0, fieldWidth, fieldHeight)
      else {
        if (dx || dy) {
          const ctx = field.ctx
          ctx.save(); ctx.resetTransform(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'copy'
          ctx.drawImage(field.canvas, dx, dy); ctx.restore()
          if (dx > 0) paint(0, 0, dx, fieldHeight); else if (dx < 0) paint(fieldWidth + dx, 0, -dx, fieldHeight)
          if (dy > 0) paint(0, 0, fieldWidth, dy); else if (dy < 0) paint(0, fieldHeight + dy, fieldWidth, -dy)
        }
        // A door or lift that moved changes an opening's light only where it stands, stood, or casts its shadow from
        // that opening: paint those areas, within the reach of the openings whose shadows changed.
        const boxes = (solids: Scene['solids'], from: number) => new Map(solids.slice(from).map(m => [`${m.x},${m.y},${m.w},${m.h}`, m]))
        const before = boxes(old.scene.solids, old.scene.level.platforms.length), after = boxes(scene.solids, scene.level.platforms.length)
        const moved = [...[...before].filter(([key]) => !after.has(key)), ...[...after].filter(([key]) => !before.has(key))].map(([, box]) => box)
        let dirty: [number, number, number, number] | null = null
        for (const [index, path] of shades.entries()) if (path !== old.shades[index]) {
          let [x, y, w, h] = reach(index)
          if (moved.length) {
            const light = scene.portals[index], xs: number[] = [], ys: number[] = []
            for (const box of moved) for (const [cx, cy] of [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]]) {
              const far = REACH * 3 / Math.max(1, Math.hypot(cx - light.x, cy - light.y))
              xs.push(cx, light.x + (cx - light.x) * Math.max(1, far)); ys.push(cy, light.y + (cy - light.y) * Math.max(1, far))
            }
            const pad = 4 / zoom
            const sx0 = Math.floor((Math.min(...xs) - pad) * zoom - air.ox), sy0 = Math.floor((Math.min(...ys) - pad) * zoom - air.oy)
            const sx1 = Math.ceil((Math.max(...xs) + pad) * zoom - air.ox), sy1 = Math.ceil((Math.max(...ys) + pad) * zoom - air.oy)
            const x1 = Math.min(x + w, sx1), y1 = Math.min(y + h, sy1)
            x = Math.max(x, sx0); y = Math.max(y, sy0); w = x1 - x; h = y1 - y
            if (w <= 0 || h <= 0) continue
          }
          dirty = dirty ? [Math.min(dirty[0], x), Math.min(dirty[1], y), Math.max(dirty[0] + dirty[2], x + w) - Math.min(dirty[0], x), Math.max(dirty[1] + dirty[3], y + h) - Math.min(dirty[1], y)] : [x, y, w, h]
        }
        if (dirty) paint(...dirty)
      }
    }
    const crop = { x: left - air.ox, y: top - air.oy, w: view.width / view.zoom * zoom, h: view.height / view.zoom * zoom }
    // Terrain shade belongs to each authored piece. Native paths keep its
    // silhouette exact, with no interpolated terrain grid or per-frame queries.
    // Consecutive equal shades share a path while preserving terrain layers.
    if (this.terrainPaths?.level !== run.level) {
      const batches: TerrainBatch[] = []
      for (const index of terrainDrawOrder(run.level.platforms)) {
        const platform = run.level.platforms[index], exposure = scene.appearance.terrain.get(platform)!
        if (batches.at(-1)?.exposure !== exposure) batches.push({ exposure, path: new Path2D(), joins: [] })
        const batch = batches.at(-1)!, points = polygonPoints(platform)
        points.forEach(([x, y], i) => i ? batch.path.lineTo(x, y) : batch.path.moveTo(x, y)); batch.path.closePath()
        for (let i = 0; i < points.length; i++) {
          const a = points[i], b = points[(i + 1) % points.length]
          if (a[0] === b[0] && (a[0] === 0 || a[0] === run.level.width)
            || a[1] === b[1] && (a[1] === 0 || a[1] === (run.level.floor ?? run.level.height ?? 1020))) batch.joins.push([a, b])
        }
      }
      this.terrainPaths = { level: run.level, batches }
    }
    // Only the playable room receives the air field. The enclosing frame uses
    // one constant shade: dark with any Night region, light for all-Day layouts.
    const bounded = this.boundedAmbient ??= buffer(software)
    if (bounded.canvas.width !== view.width || bounded.canvas.height !== view.height) { bounded.canvas.width = view.width; bounded.canvas.height = view.height }
    const target = bounded.ctx
    target.resetTransform(); target.globalCompositeOperation = 'source-over'; target.fillStyle = gray(scene.appearance.frame); target.fillRect(0, 0, view.width, view.height)
    target.save(); target.setTransform(view.zoom, 0, 0, view.zoom, -view.x * view.zoom, -view.y * view.zoom)
    target.beginPath(); target.rect(0, 0, run.level.width, run.level.floor ?? run.level.height ?? 1020); target.clip(); target.resetTransform()
    target.drawImage(field.canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, view.width, view.height)
    target.restore()
    target.save()
    target.setTransform(view.zoom, 0, 0, view.zoom, -view.x * view.zoom, -view.y * view.zoom)
    for (const batch of this.terrainPaths.batches) {
      target.fillStyle = gray(batch.exposure); target.fill(batch.path)
      // Matching solids carry their shade across the boundary by one native
      // pixel. Two independently antialiased edges otherwise expose the air
      // field along a continuous rock/frame join at fractional camera offsets.
      if (batch.exposure === scene.appearance.frame) for (const [a, b] of batch.joins) {
        const bleed = 1 / view.zoom
        if (a[0] === b[0]) target.fillRect(a[0] - bleed, Math.min(a[1], b[1]), bleed * 2, Math.abs(b[1] - a[1]))
        else target.fillRect(Math.min(a[0], b[0]), a[1] - bleed, Math.abs(b[0] - a[0]), bleed * 2)
      }
    }
    // Doors, gates and lifts, drawn in front of terrain, take one shade for the whole piece as terrain does: one
    // standing across a day and a night region is night all over, never lit half and half.
    for (const m of run.mechanisms) {
      const shape = mechanismShape(m)
      target.fillStyle = gray(this.mechanismShade(run.level, shape)); target.beginPath()
      polygonPoints(shape).forEach(([x, y], i) => i ? target.lineTo(x, y) : target.moveTo(x, y)); target.fill()
    }
    target.restore()
    // Both surfaces are GPU-backed, so this downsample does not read pixels
    // back to the CPU and retains the final, accurately clipped silhouette.
    // The readability floor is small: a stretched copy of the view, lifted to 65%.
    const small = Math.min(1, 512 / Math.max(view.width, view.height))
    const readableCrop = { x: 0, y: 0, w: view.width * small, h: view.height * small }
    const readable = fields.readable, readableWidth = Math.ceil(readableCrop.w), readableHeight = Math.ceil(readableCrop.h)
    if (readable.canvas.width !== readableWidth || readable.canvas.height !== readableHeight) { readable.canvas.width = readableWidth; readable.canvas.height = readableHeight }
    readable.ctx.resetTransform(); readable.ctx.globalAlpha = 1; readable.ctx.globalCompositeOperation = 'source-over'
    readable.ctx.fillStyle = gray(DARK); readable.ctx.fillRect(0, 0, readableWidth, readableHeight)
    readable.ctx.drawImage(bounded.canvas, 0, 0, view.width, view.height, 0, 0, readableCrop.w, readableCrop.h)
    readable.ctx.globalCompositeOperation = 'lighten'; readable.ctx.fillStyle = gray(.65); readable.ctx.fillRect(0, 0, readableWidth, readableHeight)
    this.readableCrop = readableCrop
    this.key = key; this.revision++
    return { ...fields, ambient: bounded, readableCrop }
  }
  resolve(view: LightingView, drawField: (ctx: CanvasRenderingContext2D) => void) {
    // The opening scratch, at least the view's size: the frame draws it from its top left at its own size.
    const surface = this.native ??= buffer(this.software)
    if (surface.canvas.width < view.width || surface.canvas.height < view.height) {
      surface.canvas.width = Math.max(surface.canvas.width, view.width); surface.canvas.height = Math.max(surface.canvas.height, view.height)
    }
    surface.ctx.resetTransform(); surface.ctx.globalCompositeOperation = 'source-over'; drawField(surface.ctx)
    surface.ctx.globalCompositeOperation = 'lighten'; surface.ctx.drawImage(this.boundedAmbient!.canvas, 0, 0, view.width, view.height)
    return surface.canvas
  }
  release() {
    if (this.fields) for (const surface of Object.values(this.fields)) surface.canvas.width = surface.canvas.height = 0
    if (this.boundedAmbient) this.boundedAmbient.canvas.width = this.boundedAmbient.canvas.height = 0
    if (this.native) this.native.canvas.width = this.native.canvas.height = 0
    if (this.noise) this.noise.canvas.width = this.noise.canvas.height = 0
    this.noise = undefined
    this.native = undefined
    this.terrainPaths = undefined
    this.shadowPaths = undefined; this.portalShades = undefined
    this.playerAppearance = undefined; this.mechanismShades = undefined
    this.air = undefined
    this.boundedAmbient = undefined
    this.fields = undefined; this.geometry = undefined; this.key = ''
  }
}
