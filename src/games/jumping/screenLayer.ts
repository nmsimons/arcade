import { dotRuns, dotTextLeft, drawDotText } from './dotText.ts'
import type { PaintBounds } from './worldPaint.ts'

export interface ScreenLine {
  text: string; x: number; top: number; dot: number; align: CanvasTextAlign; color: string
}

// Only the synchronous play frame has a separate backing for the glass.
// The studio, thumbnails and standalone renders use the same layout inline.
export function drawScreenLines(ctx: CanvasRenderingContext2D, glass: PaintBounds, lines: ScreenLine[]) {
  if (ScreenLayer.current) return ScreenLayer.current.glass(ctx, glass, lines)
  ctx.save(); ctx.beginPath(); ctx.rect(glass.x, glass.y, glass.w, glass.h); ctx.clip()
  for (const line of lines) {
    ctx.fillStyle = line.color
    drawDotText(ctx, line.text, line.x, line.top, line.dot, line.align)
  }
  ctx.restore()
}

const svg = 'http://www.w3.org/2000/svg'
function set(element: SVGElement, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value)
}

/** Keep the 5×7 shapes at display resolution behind transparent glass. The
 * world clears each opening in draw order, so foreground artwork, including
 * the 3D depth test, still occludes the lettering. */
export class ScreenLayer {
  static current?: ScreenLayer
  private width = 0
  private height = 0
  private readonly ink: SVGSVGElement
  private target?: CanvasRenderingContext2D
  private mask?: CanvasRenderingContext2D
  private count = 0
  private readonly paths: { text: string; path: SVGPathElement }[] = []

  constructor(ink: SVGSVGElement) { this.ink = ink }

  frame<T>(width: number, height: number, draw: () => T) {
    // Keep the unrounded extent so an odd viewport never stretches a letter
    // when the world buffer rounds up or down to the next whole art pixel.
    this.count = 0
    this.width = width
    this.height = height
    const previous = ScreenLayer.current
    ScreenLayer.current = this
    try { return draw() } finally {
      ScreenLayer.current = previous
      this.target = undefined
      while (this.paths.length > this.count) this.paths.pop()!.path.remove()
    }
  }

  // A declined WebGL frame may start again on another renderer.
  begin(target: CanvasRenderingContext2D, night: boolean) {
    this.target = target
    this.count = 0
    // A WebGL fallback can render at a whole fraction of the requested size.
    const divisor = Math.max(1, Math.round(this.width / target.canvas.width))
    set(this.ink, 'viewBox', `0 0 ${this.width / divisor} ${this.height / divisor}`)
    set(this.ink, 'fill-opacity', night ? '.65' : '.95')
  }

  glass(ctx: CanvasRenderingContext2D, { x, y, w, h }: PaintBounds, lines: ScreenLine[]) {
    // Lighting replays the artwork on scratch surfaces. Only the colour
    // pass should open a window or put lettering on the backing.
    if (ctx !== this.target) return
    const { a, b, c, d, e, f } = ctx.getTransform()
    const cx = a * (x + w / 2) + c * (y + h / 2) + e, cy = b * (x + w / 2) + d * (y + h / 2) + f
    const rx = (Math.abs(a) * w + Math.abs(c) * h) / 2, ry = (Math.abs(b) * w + Math.abs(d) * h) / 2
    if (cx + rx < 0 || cy + ry < 0 || cx - rx > ctx.canvas.width || cy - ry > ctx.canvas.height) return
    ctx.clearRect(x, y, w, h)
    for (const { text, x, top, dot, align, color } of lines) {
      const left = dotTextLeft(text, x, dot, align)
      const slot = this.paths[this.count++] ?? this.addPath()
      if (text !== slot.text) {
        let path = ''
        dotRuns(text, (x, y, w) => { path += `M${x} ${y}h${w}v1h-${w}Z` })
        slot.path.setAttribute('d', path)
        slot.text = text
      }
      set(slot.path, 'fill', color)
      set(slot.path, 'transform', `matrix(${a} ${b} ${c} ${d} ${e} ${f}) translate(${left} ${top}) scale(${dot})`)
    }
  }

  private addPath() {
    const slot = { text: '', path: document.createElementNS(svg, 'path') }
    this.ink.append(slot.path)
    this.paths.push(slot)
    return slot
  }

  // Canvas multiplies the finished scene by an opaque light field. Keep
  // the original coverage through that pass. WebGL lights as it draws.
  keepCoverage(ctx: CanvasRenderingContext2D) {
    if (!this.count) return
    const mask = this.mask ??= document.createElement('canvas').getContext('2d')!
    if (mask.canvas.width !== ctx.canvas.width) mask.canvas.width = ctx.canvas.width
    if (mask.canvas.height !== ctx.canvas.height) mask.canvas.height = ctx.canvas.height
    mask.globalCompositeOperation = 'copy'
    mask.drawImage(ctx.canvas, 0, 0)
  }

  restoreCoverage(ctx: CanvasRenderingContext2D) {
    if (!this.count || !this.mask) return
    ctx.save(); ctx.resetTransform(); ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(this.mask.canvas, 0, 0); ctx.restore()
  }
}
