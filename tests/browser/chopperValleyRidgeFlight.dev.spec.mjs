import { test, expect } from './helpers/test.mjs'

test('the east peaks occlude the forest at wide cruise zoom', async ({ page }) => {
  await page.route('**/wide-ridge', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="570" height="340"></canvas>' }),
  )
  await page.goto('/wide-ridge')
  const coverage = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, neutral, step } = await import('/src/games/chopperValley/flight.ts')
    const { behind, framing, groundFollow, nextZoom } = await import('/src/games/chopperValley/view.ts')
    const { inverseFocal, localScale } = await import('/src/games/chopperValley/visibility.ts')
    const { terrainHeight } = await import('/src/games/chopperValley/relief.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = Object.assign(initialFlight(), {
      x: 663,
      y: 272,
      z: 102,
      yaw: -Math.PI,
      grounded: false,
      vx: -35,
      pitch: 0.49,
      lever: 1,
    })
    const ground = groundFollow()
    let zoom = nextZoom(f, 0, 6)
    const coverage = []
    const pixels = new Uint8Array(13 * 13 * 4)
    for (let i = 0; i <= 24; i++) {
      const v = framing(f, zoom, 1140, 680, true, false, behind(f.yaw), 0, 0, ground)
      if (i % 6 === 0) {
        renderer.draw(f, v)
        // Track two surveyed patches of blue-grey rock. The old depth
        // override let green trees show through them with no blank pixels.
        for (const [x, y] of [
          [776, 320],
          [776, 304],
        ]) {
          const z = terrainHeight(x, y)
          const p = v.project(x, y, z)
          // Sample the terrain vertex where the foreground correction
          // actually draws it. At cruise the bare projection can hit
          // visible forest *above* the ridge or even leave the canvas.
          const approach = 1 - 1 / localScale(v, x, y, z)
          const t = Math.min(1, Math.max(0, (approach - 0.38) / 0.35))
          const bottom = v.h * 0.48 + (0.25 * v.zoom) / inverseFocal(v)
          p.y += t * t * (3 - 2 * t) * Math.max(0, bottom - p.y)
          if (p.x < 13 || p.x > v.w - 13 || p.y < 13 || p.y > v.h - 13)
            throw Error('Ridge sample left the frame')
          gl.readPixels(
            Math.round(p.x / 2) - 6,
            340 - Math.round(p.y / 2) - 6,
            13,
            13,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
          )
          let rock = 0
          for (let k = 0; k < pixels.length; k += 4)
            if (pixels[k + 2] > 60 && pixels[k + 2] >= pixels[k + 1]) rock++
          coverage.push(rock / (13 * 13))
        }
      }
      step(f, { ...neutral(), forward: 1, collectiveTarget: 1 })
      zoom = nextZoom(f, zoom, 1 / 60)
    }
    renderer.dispose()
    return coverage
  })
  expect(Math.min(...coverage)).toBeGreaterThan(0.8)
})

test('steep Wattle slopes cover the view through oblique turns at low clearance', async ({ page }) => {
  // All 684 pixel reads are intentional. On software GL each forces a
  // complete draw, so give this sweep its own budget on the browser workers.
  test.setTimeout(600_000)
  await page.route('**/wattle-ridge', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<canvas width="640" height="360"></canvas>',
    }),
  )
  await page.goto('/wattle-ridge')
  const faults = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing, groundFollow } = await import('/src/games/chopperValley/view.ts')
    const { survey, tileSize, grove } = await import('/src/games/chopperValley/wattle/survey.ts')
    const { tile } = await import('/src/games/chopperValley/wattle/scenery.ts')
    const region = { ...survey, tileSize, grove, tile }
    const canvas = document.querySelector('canvas')
    const { width, height } = canvas
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, region)
    const pixels = new Uint8Array(width * height * 4)
    const issues = []
    // The first ridge used to lose the bottom of the frame. The second
    // only opened on a diagonal while the chase camera was catching up.
    for (const [x, y, start, rate = 8, direction = 1] of [
      [-4200, 4080, 0],
      [-3984, 4080, -Math.PI / 4],
      // A pine across the ridge can hide the cabin for just three frames
      // between the coarse samples. Sweep past it at play speed both ways.
      [-3984, 4080, -Math.PI / 4, 60],
      [-3984, 4080, -Math.PI / 4, 60, -1],
      [-3552, 3360, 0],
      [4440, 3072, 0],
    ]) {
      const f = initialFlight(region)
      const ground = groundFollow()
      Object.assign(f, { x, y, z: survey.ground(x, y) + 14, grounded: false, phase: 0.92, pitch: 0.49 })
      const frames = 4.5 * rate
      for (let i = 0; i < frames; i++) {
        const angle = start + (direction * i * 2 * Math.PI) / frames
        Object.assign(f, {
          time: i / rate,
          vx: -30 * Math.sin(angle),
          vy: -30 * Math.cos(angle),
          yaw: -angle - Math.PI / 2,
        })
        const v = framing(f, 1.4, width, height, false, false, angle, 0, 0, ground)
        renderer.draw(f, v)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        const p = v.project(x, y, f.z + 1.6)
        let blank = 0,
          aircraft = 0
        for (let k = 0; k < pixels.length; k += 4) {
          const r = pixels[k],
            g = pixels[k + 1],
            b = pixels[k + 2]
          if (!r && !g && !b) blank++
          if (
            r > 150 &&
            r > 1.5 * g &&
            g > 1.3 * b &&
            Math.abs(((k / 4) % width) - p.x) < 3 * v.zoom &&
            Math.abs(height - Math.floor(k / 4 / width) - p.y) < 3 * v.zoom
          )
            aircraft++
        }
        if (blank || aircraft === 0) issues.push({ x, y, rate, direction, i, blank, aircraft })
      }
    }
    renderer.dispose()
    return issues
  })
  expect(faults).toEqual([])
})
