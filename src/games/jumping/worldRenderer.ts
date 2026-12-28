/**
 * The game's world renderer: each frame goes to WebGL (worldFrame.ts) when it
 * covers that frame, and to Canvas (lightingRender.ts) otherwise. The lighting
 * state advances exactly once per frame, before the choice, so lamp fades and a
 * failed run's power-down run on whichever draws. WebGL draws on its own canvas,
 * placed over the Canvas one when WebGL starts and shown only while it draws.
 *
 * WebGL budgets artwork independently (artPixels.ts `artPixelRatio`) from its light
 * field; Canvas, which keeps several full-size lighting buffers, stays within the lighting budget. The game asks
 * `drawsWebGL` which applies before it sizes the canvas. A frame WebGL turns down at a size beyond Canvas's budget is
 * drawn by Canvas at a whole fraction of it and scaled up, for the frame until the game sizes the canvas again.
 */
import { LightingRenderer } from './lightingRender.ts'
import { nightModeEnabled } from './ambientLight.ts'
import type { LightingShadows, LightingView } from './lightingRender.ts'
import { WebGLWorldFrame } from './worldFrame.ts'
import { framesReported } from './debugFrames.ts'
import type { WorldFrameStats } from './worldFrame.ts'
import type { LightingDefinition, LightingWorld } from './lightingModel.ts'
import type { JumpLevel } from './level.ts'
import { LIGHTING_PIXEL_BUDGET } from './lightingBudget.ts'
import { drawPowerDownBorder, powerDownWarning } from './powerDownWarning.ts'
import { paintNormally } from './worldPaint.ts'
import { World3DFrame } from './world3d/frame3d.ts'
import { showing3d, world3dOn } from './world3d/compare.ts'

/** The most pixels Canvas's lighting draws a frame at (it refuses a little more than its ordinary budget). */
const CANVAS_PIXELS = LIGHTING_PIXEL_BUDGET.ordinary

export type WorldRendererSetting = 'off' | 'hardware' | 'software'
export type WorldStats = ReturnType<LightingRenderer['render']> | WorldFrameStats

/**
 * WebGL draws when the GPU runs it, unless `?renderer=canvas` or localStorage
 * `jumping:renderer` = `canvas` asks for Canvas alone. `webgl-software` also
 * accepts a software WebGL driver, for headless browser tests; without it a
 * software driver leaves every frame to Canvas, which is faster there.
 */
export function worldRendererSetting(): WorldRendererSetting {
  if (typeof window === 'undefined') return 'off'
  let value: string | null = null
  try { value = new URLSearchParams(window.location.search).get('renderer') ?? window.localStorage.getItem('jumping:renderer') } catch { /* The default. */ }
  return value === 'canvas' ? 'off' : value === 'webgl-software' ? 'software' : 'hardware'
}

/** The power-down warning over a frame Canvas drew: it is its own light, so it goes on after the room's. WebGL's frames draw their own. */
function drawWarning(ctx: CanvasRenderingContext2D, world: LightingWorld, view: LightingView) {
  const warning = 'elapsed' in world ? powerDownWarning(world) : null
  if (!warning) return
  ctx.save(); ctx.setTransform(view.zoom, 0, 0, view.zoom, -view.x * view.zoom, -view.y * view.zoom)
  drawPowerDownBorder(ctx, { x: view.x, y: view.y, w: view.width / view.zoom, h: view.height / view.zoom }, warning, paintNormally)
  ctx.restore()
}

export class WorldRenderer {
  readonly lighting: LightingRenderer
  readonly webgl: WebGLWorldFrame | null
  /** The 3D world renderer (world3d/frame3d.ts), unless another renderer is asked for by name (world3d/compare.ts); it shares WebGL's canvas. */
  readonly world3d: World3DFrame | null = null
  private readonly canvas: HTMLCanvasElement | null
  private readonly glCanvas: HTMLCanvasElement | null
  private shown = false
  private failed3d: JumpLevel | null = null
  private failedWebGL: JumpLevel | null = null
  /** A level whose frames WebGL has turned down: it stays with Canvas (and Canvas's budget) until another level. */
  private declinedLevel: JumpLevel | null = null
  /** Where Canvas draws a frame too large for its budget, before it is scaled up. */
  private reduced?: HTMLCanvasElement
  private readonly listening = new AbortController()

  /**
   * `canvas` is the one Canvas draws on. WebGL's canvas goes after it, only
   * when WebGL starts; without WebGL, or with the setting off, every frame is Canvas's.
   */
  constructor(lighting: LightingRenderer, canvas: HTMLCanvasElement | null, setting: WorldRendererSetting) {
    this.canvas = canvas
    this.lighting = lighting
    let webgl: WebGLWorldFrame | null = null, glCanvas: HTMLCanvasElement | null = null
    if (canvas && setting !== 'off') {
      glCanvas = canvas.ownerDocument.createElement('canvas')
      glCanvas.className = 'jumping-webgl-canvas'; glCanvas.setAttribute('aria-hidden', 'true')
      // Its frames stand for the game's canvas, which the browser tests' frame reports name.
      webgl = new WebGLWorldFrame(glCanvas, setting === 'software', canvas)
      if (webgl.available) canvas.after(glCanvas)
      else { webgl.dispose(); webgl = null; glCanvas = null }
    }
    this.webgl = webgl; this.glCanvas = glCanvas
    // Frames turned down while the context was lost are no reason to keep the level on Canvas's budget once it is back.
    glCanvas?.addEventListener('webglcontextrestored', () => { this.declinedLevel = this.failed3d = this.failedWebGL = null }, { signal: this.listening.signal })
    if (glCanvas && world3dOn) {
      const world3d = new World3DFrame(glCanvas, setting === 'software', canvas ?? undefined)
      if (world3d.available) this.world3d = world3d
      else world3d.dispose()
    }
  }

  /** Whether WebGL will draw `world`'s frames, so the game can size the canvas for it (see the module note). */
  drawsWebGL(world: LightingWorld | null, editor = false) {
    return !!world && !!this.webgl?.available && WebGLWorldFrame.covers(world, editor) && this.declinedLevel !== world.level
  }

  /** A transient graphics failure needs more frames to retry. Check the first
   * renderer still in use for this room. Other renderers can have an old
   * decline, and a lost context wakes the game through its restoration event. */
  retryingFrame(world: LightingWorld | null) {
    if (!world) return false
    if (showing3d() && this.world3d?.available && this.failed3d !== world.level) return !!this.world3d.declined
    return !!this.webgl?.available && this.failedWebGL !== world.level && !!this.webgl.declined
  }

  /** Draw a frame. `view.restZoom` is the zoom the camera settles at, which WebGL builds its retained scenes for. */
  render(ctx: CanvasRenderingContext2D, world: LightingWorld, definition: LightingDefinition, view: LightingView & { restZoom?: number }, dt: number,
    editor = false, shadows: LightingShadows = 'structural'): WorldStats {
    const advanced = this.lighting.advance(definition, world, dt)
    if (this.webgl && WebGLWorldFrame.covers(world, editor)) {
      const casters = this.lighting.casters(world, nightModeEnabled(advanced.lighting), shadows)
      // Scene construction can fail before a renderer reaches its submission guard.
      // Retire only that path for the level. Every fallback reuses the same lighting advance.
      let stats: WorldFrameStats | null = null
      if (showing3d() && this.world3d && this.failed3d !== world.level) {
        try { stats = this.world3d.render(world, view, advanced.lighting, [...casters.fixed, ...casters.moving], advanced.sources, dt) }
        catch (error) { this.failed3d = world.level; console.warn('L.A.B. 3D scene failed', error) }
      }
      if (!stats && this.failedWebGL !== world.level) {
        try { stats = this.webgl.render(world, view, advanced.lighting, casters, advanced.sources) }
        catch (error) { this.failedWebGL = world.level; console.warn('L.A.B. WebGL scene failed', error) }
      }
      if (stats) {
        // The 3D renderer turns a level down only for the machine (a lost context, a failed target), never for its art:
        // drawing it again, it takes the level back from Canvas's budget.
        if ('renderer' in stats && this.declinedLevel === world.level) this.declinedLevel = null
        this.show(true)
        // For browser tests only: the frame on the 2D canvas too, copied before it is presented.
        if (framesReported && this.glCanvas) {
          ctx.save(); ctx.resetTransform(); ctx.globalCompositeOperation = 'copy'; ctx.globalAlpha = 1
          ctx.drawImage(this.glCanvas, 0, 0); ctx.restore()
        }
        return stats
      }
      this.declinedLevel = world.level
    }
    this.show(false)
    if (view.width * view.height <= CANVAS_PIXELS) {
      const stats = this.lighting.render(ctx, world, definition, view, dt, undefined, editor, shadows, false, advanced)
      if (!editor) drawWarning(ctx, world, view)
      return stats
    }
    // Too large for Canvas's lighting: draw at a whole fraction of the size and scale it up, unsmoothed.
    const n = Math.ceil(Math.sqrt(view.width * view.height / CANVAS_PIXELS) - 1e-9)
    const width = Math.ceil(view.width / n), height = Math.ceil(view.height / n)
    const reduced = this.reduced ??= ctx.canvas.ownerDocument.createElement('canvas')
    if (reduced.width !== width || reduced.height !== height) { reduced.width = width; reduced.height = height }
    const small = this.lighting.drawingContext(reduced)
    const stats = this.lighting.render(small, world, definition, { ...view, width, height, zoom: view.zoom / n }, dt, undefined, editor, shadows, false, advanced)
    ctx.save(); ctx.resetTransform(); ctx.globalCompositeOperation = 'copy'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false
    ctx.drawImage(reduced, 0, 0, width * n, height * n); ctx.restore()
    if (!editor) drawWarning(ctx, world, view)
    return stats
  }

  /** Canvas draws whatever comes next by other means (an ending scene): stop showing WebGL's last frame. */
  showCanvas() { this.show(false) }

  private show(webgl: boolean) {
    if (!this.glCanvas || webgl === this.shown) return
    // The inactive Canvas frame must not show through WebGL's glass.
    if (this.canvas) this.canvas.style.opacity = webgl ? '0' : ''
    this.shown = webgl; this.glCanvas.style.visibility = webgl ? 'visible' : 'hidden'
    // Canvas's lighting buffers and layers wait unused while WebGL draws; they come back if Canvas draws again.
    if (webgl) { this.lighting.release(); this.lighting.releaseWorldLayers() }
  }

  dispose() {
    this.show(false)
    this.listening.abort()
    this.world3d?.dispose()
    this.webgl?.dispose()
    if (this.reduced) this.reduced.width = this.reduced.height = 0
    if (!this.glCanvas) return
    // The canvas is this renderer's alone: let its context go now rather than when it is collected.
    this.glCanvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    this.glCanvas.remove()
  }
}
