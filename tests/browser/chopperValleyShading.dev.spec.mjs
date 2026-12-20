import { test, expect } from './helpers/test.mjs'

test('the rear slider stays evenly lit under its rail as the rotor turns', async ({ page }) => {
  await page.route('**/slider-light', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="1140" height="680"></canvas>' }),
  )
  await page.goto('/slider-light')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = initialFlight()
    Object.assign(f.pilot, { x: 2, y: -2, yaw: Math.PI, mode: 'walking', focus: 1 })
    stand(f.pilot)
    const v = framing(f, 0, 1140, 680, false, false, 1.54)
    // Sample a strip of ivory just below the rear windows, clear of the
    // handle. Allow a blade to cross it but no persistent grey rectangle.
    const p = v.project(1.014, 1.11, 1.29)
    const pixels = new Uint8Array(32 * 4 * 4)
    const samples = []
    for (let i = 0; i < 12; i++) {
      f.phase = (i * Math.PI) / 24
      renderer.draw(f, v)
      gl.readPixels(Math.round(p.x) - 16, 680 - Math.round(p.y) - 2, 32, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let red = 0
      for (let j = 0; j < pixels.length; j += 4) red += pixels[j]
      samples.push(red / 128)
    }
    renderer.dispose()
    return samples
  })
  expect(samples.filter((red) => red > 165).length).toBeGreaterThanOrEqual(9)
})

test('the cowling casts a clean edge while the parked blade still shades the roof', async ({ page }) => {
  await page.route('**/roof-light', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="840" height="410"></canvas>' }),
  )
  await page.goto('/roof-light')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = initialFlight(undefined, 0, true)
    // Angle the aircraft across the shadow grid. Magnify the roof without
    // changing the landscape shadow footprint between samples.
    f.yaw = 1.95
    f.phase = 0.03
    const v = framing(f, 0, 840, 410, false, false, Math.PI + 0.53)
    Object.assign(v, {
      centerX: -0.83 * Math.cos(f.yaw) - 0.42 * Math.sin(f.yaw),
      centerY: -0.83 * Math.sin(f.yaw) + 0.42 * Math.cos(f.yaw),
      centerZ: 2.27, zoom: 287, sin: Math.sin(0.58), cos: Math.cos(0.58),
    })
    let passes = 0
    const clear = gl.clear.bind(gl)
    gl.clear = mask => {
      if (mask === gl.DEPTH_BUFFER_BIT) passes++
      clear(mask)
    }
    function render(reduced) {
      passes = 0
      renderer.draw(f, v, 0, reduced)
      return passes
    }
    const close = render(false)
    const pixels = new Uint8Array(840 * 410 * 4)
    gl.readPixels(0, 0, 840, 410, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    const red = (x, y) => pixels[4 * ((409 - y) * 840 + x)]
    // A strip just below the diagonal lip should stay sunlit along its
    // full length. The much wider blade shadow crosses the top of the housing.
    let dark = 0
    for (let x = 275; x < 505; x++) if (red(x, Math.round(402 - 0.442 * x)) < 245) dark++
    const blade = red(235, 72)
    const reduced = render(true)
    const zoom = v.zoom
    v.zoom = 6
    const distant = render(false)
    // Reduced mode released the target. Simulate a device unable to
    // allocate it again and check that the original map keeps working.
    v.zoom = zoom
    let attempts = 0
    gl.createFramebuffer = () => {
      attempts++
      return null
    }
    const fallback = [render(false), render(false)]
    renderer.dispose()
    return { close, reduced, distant, dark, blade, attempts, fallback, error: gl.getError() }
  })
  expect(result).toMatchObject({ close: 2, reduced: 1, distant: 1, error: 0 })
  expect(result.attempts).toBe(1)
  expect(result.fallback).toEqual([1, 1])
  expect(result.dark).toBeLessThan(10)
  expect(result.blade).toBeLessThan(180)
})
