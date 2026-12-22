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
          const t = Math.min(1, Math.max(0, (approach - 0.38) / 0.28))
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
  test.setTimeout(720_000)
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
    // Cross the rising face behind Ridge Hut, then the wooded diagonal
    // to the east where the chase camera can pass under tree crowns.
    for (const [x, y, start, rate = 8, direction = 1] of [
      [-2176, 2112, 0],
      [-1984, 2112, -Math.PI / 4],
      // A pine can hide the cabin between coarse samples. Sweep past it
      // at play speed both ways.
      [-1984, 2112, -Math.PI / 4, 60],
      [-1984, 2112, -Math.PI / 4, 60, -1],
      [-1776, 1680, 0],
      [2220, 1536, 0],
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

test('the 5° chase view keeps the river and both banks intact below the canyon bridge', async ({ page }) => {
  await page.route('**/canyon-flight', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="540" height="304"></canvas>' }),
  )
  await page.goto('/canyon-flight')
  const rows = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { behind, framing } = await import('/src/games/chopperValley/view.ts')
    const { channel, riverLevel } = await import('/src/games/chopperValley/canyon.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = Object.assign(initialFlight(), { x: 886, y: -5, z: 21, yaw: -0.12, grounded: false })
    const look = { rotation: 0, tilt: 0, elevation: Math.PI / 36 }
    const pixels = new Uint8Array(540 * 4)
    const rows = []
    for (const wide of [false, true]) {
      const v = framing(f, 0, 1080, 608, wide, false, behind(f.yaw), 0, 0, undefined, look)
      renderer.draw(f, v)
      // Previously the bottom of the river hung above open sky and the
      // foreground road and tree roots floated across the channel.
      // Follow the bend at both zooms. The channel runs right of the
      // helicopter here and its left bank crosses the screen centre.
      for (const east of [904, 911, 918]) {
        const point = v.project(east, channel(east), riverLevel(east))
        const centre = Math.round(point.x / 2)
        const y = 303 - Math.floor(point.y / 2)
        if (y < 0 || y >= 304 || centre < 20 || centre > 520) throw Error('River sample outside the view')
        gl.readPixels(0, y, 540, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let gaps = 0, water = 0
        for (let x = 0; x < 540; x++) {
          const r = pixels[x * 4], g = pixels[x * 4 + 1], b = pixels[x * 4 + 2]
          if (r + g + b === 0 || (g > 205 && b > 205)) gaps++
          if (x >= centre - 20 && x < centre + 20 && g > r + 20 && b > r + 20) water++
        }
        rows.push({ wide, y, gaps, water })
      }
    }
    renderer.dispose()
    return rows
  })
  for (const row of rows) {
    expect(row.gaps, JSON.stringify(row)).toBe(0)
    expect(row.water, JSON.stringify(row)).toBeGreaterThan(32)
  }
})
