import { test, expect } from './helpers/test.mjs'

test('a running jump keeps the transformer solid in the close and wide cameras', async ({ page }) => {
  // Rendering both jump sequences with software WebGL can take over 100 seconds in CI.
  test.setTimeout(180_000)
  await page.route('**/transformer', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="600" height="400"></canvas>' }))
  await page.goto('/transformer')
  const changes = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, neutral, step } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { support } = await import('/src/games/chopperValley/traversal.ts')
    const { framing, groundFollow } = await import('/src/games/chopperValley/view.ts')
    const { switchyards } = await import('/src/games/chopperValley/powerGrid.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const yard = switchyards[0], x = yard.x - 1.2 + .82
    const result = []
    function face() {
      const pixels = new Uint8Array(100 * 100 * 4)
      gl.readPixels(275, 145, 100, 100, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    for (const [wide, run, jump, end, tilt] of [[false, 2.4, 17, 23, -.6], [true, 2.25, 8, 27, 0]]) {
      const f = initialFlight(), p = f.pilot, follow = groundFollow()
      const y = yard.y - 2.1 - run
      Object.assign(p, { mode: 'walking', x, y, z: support(x, y, f.parking), yaw: Math.PI / 2, focus: 1, parking: f.parking })
      stand(p)
      let v
      for (let i = 0; i <= end; i++) {
        step(f, { ...neutral(), walk: { x: 0, y: 1, jump: i === jump } })
        if (i < jump - 6) continue
        v = framing(f, 0, 1200, 800, wide, false, Math.PI - .25, tilt, 0, follow)
        renderer.draw(f, v)
      }
      // Redraw this exact pose with no motion history. A false fade
      // exposes the fence through thousands of pixels on the tank.
      const moving = face()
      renderer.draw({ ...f }, v)
      const still = face()
      if (gl.getError() || !still.some((c, i) => i % 4 !== 3 && c)) throw Error('Invalid transformer render')
      result.push(moving.filter((c, i) => Math.abs(c - still[i]) > 12).length)
    }
    renderer.dispose()
    return result
  })
  for (const changed of changes) expect(changed).toBeLessThan(100)
})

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
              // The last tower on the flats is past the left edge in Wide.
              // Keep the same 40 samples across each visible section.
              const fraction = distant ? .8 * i / 41 : span.high ? .25 + .5 * i / 41 : i / 41
              const t = (wire.length - 1) * fraction, k = Math.floor(t)
              const p = v.project(...wire[k].map((a, j) => a + (wire[k + 1][j] - a) * (t - k)))
              if (p.x < step || p.x >= 960 - step || p.y < step || p.y >= 600 - step)
                throw Error(`${site} wire sample ${i} left the frame`)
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
