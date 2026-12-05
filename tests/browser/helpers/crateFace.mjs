// A crate square to the screen is drawn on whole pixels (challengeRender.ts, pixelGrid.ts, since 1401fea): its face
// is two rectangles in one path, notched a pixel at each corner, rather than one rounded rectangle. Specs that find
// crates by their draw calls install this, and set `window.onCrateFace(ctx, x, y, w, h)`: it is called with the
// face's whole rectangle, in the context's user space, at the moment the face is drawn. A tumbling crate keeps its
// rounded rectangle, so specs keep their `roundRect` hooks for it too.
export const CRATE_FILLS = ['#b3a28d', '#6b777d']

export async function installCrateFaces(page) {
  await page.addInitScript(fills => {
    const proto = CanvasRenderingContext2D.prototype, rect = proto.rect, begin = proto.beginPath
    proto.beginPath = function (...args) { this.__crateRect = null; return begin.apply(this, args) }
    proto.rect = function (...args) {
      const [x, y, w, h] = args, last = this.__crateRect
      this.__crateRect = fills.includes(this.fillStyle) ? { x, y, w, h, style: this.fillStyle } : null
      // The second of the pair: (left, top + p, width, height - 2p) after (left + p, top, width - 2p, height).
      if (last && last.style === this.fillStyle) {
        const p = last.x - x
        if (p > 0 && Math.abs(y - last.y - p) < 1e-6 && Math.abs(w - last.w - 2 * p) < 1e-6 && Math.abs(last.h - h - 2 * p) < 1e-6) {
          this.__crateRect = null
          window.onCrateFace?.(this, x, last.y, w, last.h)
        }
      }
      return rect.apply(this, args)
    }
  }, CRATE_FILLS)
}
