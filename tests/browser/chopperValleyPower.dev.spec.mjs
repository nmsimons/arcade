import { test, expect } from './helpers/test.mjs'

test('the three wires stay visible on approach and recede in the distance by day and night', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/power-survey', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await page.goto('/power-survey')
  const results = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { spans } = await import('/src/games/chopperValley/powerGrid.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const f = initialFlight()
    const evidence = []
    for (const night of [false, true]) {
      const renderer = createRenderer(gl, undefined, night)
      for (const [site, x, y, z, yaw, follow, zoom, start, distant] of [
        ['Western flats', -420, 530, 86, 2.75, 2.57, .98, -505, true],
        ['Tower approach', -558, 219, 34, Math.PI, 1.57, .86, -590, false],
        ['Main Street', 318, 130, 13, -Math.PI / 2, 0, 0, 306, false],
      ]) {
        const index = spans.findIndex(s => s.start.x === start)
        const span = spans[index]
        Object.assign(f, { x, y, z, yaw, grounded: false, vx: zoom * 20 * Math.cos(yaw), vy: zoom * 20 * Math.sin(yaw) })
        const v = framing(f, zoom, 960, 600, true, false, follow)
        for (const step of [2, 4]) {
          const w = canvas.width = 960 / step, h = canvas.height = 600 / step
          function frame() {
            renderer.draw(f, v, 0, step === 4)
            const rgba = new Uint8Array(w * h * 4)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
            return rgba
          }
          // Leave the orange markers in both frames. They should never
          // count as evidence that the wires themselves are visible.
          const shown = frame()
          spans[index] = { ...span, wires: [] }
          const empty = frame()
          spans[index] = span
          for (const wire of span.wires) {
            const samples = []
            for (let i = 1; i <= 40; i++) {
              // The close tower view fills the frame with the middle of
              // the span. In the other two views both supports fit.
              const fraction = span.high && !distant ? .25 + .5 * i / 41 : i / 41
              const t = (wire.length - 1) * fraction, k = Math.floor(t)
              const p = v.project(...wire[k].map((a, j) => a + (wire[k + 1][j] - a) * (t - k)))
              let contrast = 0
              for (let u = -1; u <= 1; u++) for (let l = -1; l <= 1; l++) {
                const n = 4 * ((h - 1 - Math.floor(p.y / step) + l) * w + Math.floor(p.x / step) + u)
                contrast = Math.max(contrast, Math.abs(shown[n] - empty[n]) +
                  Math.abs(shown[n + 1] - empty[n + 1]) + Math.abs(shown[n + 2] - empty[n + 2]))
              }
              samples.push(contrast)
            }
            const visible = samples.filter(c => c > 36).length
            samples.sort((a, b) => a - b)
            const median = (samples[19] + samples[20]) / 2
            evidence.push({ site, night, step, distant, visible, median })
          }
        }
      }
      renderer.dispose()
    }
    return evidence
  })
  // Retain the approach visibility floor, but also catch the solid dark
  // bands that used to cut across the landscape on a high flyover.
  expect(results.filter(r => !r.distant && (r.visible < 34 || r.median > 165))).toEqual([])
  expect(results.filter(r => r.distant && (r.median < 12 || r.median > 60))).toEqual([])
})
