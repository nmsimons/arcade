import { test as base, expect } from './test.mjs'

// SwiftShader rasterizes on the same CPUs that run the controller and game.
// For flight behaviour, use a short desktop viewport (no duplicate touch
// controls) and single-sample WebGL. Keep real draw calls, stencil and depth.
// Camera, graphics and pixel tests use the unmodified browser fixture.
export const test = base.extend({
  viewport: { width: 1024, height: 480 },
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, options, ...rest) {
        if (type === 'webgl2' && this.dataset.vacuumScene) {
          options = { ...options, antialias: false }
        }
        return getContext.call(this, type, options, ...rest)
      }
    })
    await use(page)
  },
})
export { expect }
