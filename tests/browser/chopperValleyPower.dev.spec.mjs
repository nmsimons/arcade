import { test, expect } from './helpers/test.mjs'

test('the three wires stay visible against the forest and town in daylight and moonlight', async ({ page }) => {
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
      for (const [site, x, y, z, yaw, follow, zoom, start] of [
        ['Western flats', -420, 530, 86, 2.75, 2.57, .98, -505],
        ['Main Street', 318, 130, 13, -Math.PI / 2, 0, 0, 306],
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
          // Hold the world and simulation clock still. Remove just this
          // span to measure its contrast against the actual background.
          const shown = frame()
          spans.splice(index, 1)
          const empty = frame()
          spans.splice(index, 0, span)
          for (const wire of span.wires) {
            let visible = 0
            for (let i = 1; i <= 40; i++) {
              const t = (wire.length - 1) * i / 41, k = Math.floor(t)
              const p = v.project(...wire[k].map((a, j) => a + (wire[k + 1][j] - a) * (t - k)))
              let contrast = 0
              for (let u = -1; u <= 1; u++) for (let l = -1; l <= 1; l++) {
                const n = 4 * ((h - 1 - Math.floor(p.y / step) + l) * w + Math.floor(p.x / step) + u)
                contrast = Math.max(contrast, Math.abs(shown[n] - empty[n]) +
                  Math.abs(shown[n + 1] - empty[n + 1]) + Math.abs(shown[n + 2] - empty[n + 2]))
              }
              if (contrast > 36) visible++
            }
            evidence.push({ site, night, step, visible })
          }
        }
      }
      renderer.dispose()
    }
    return evidence
  })
  expect(results.filter(r => r.visible < 34)).toEqual([])
})
