import { test, expect } from './helpers/test.mjs'

test('the foreground ridge covers the frame without hiding the aircraft during an orbit', async ({ page }) => {
  test.setTimeout(90000)
  await page.route('**/ridge-test', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="960" height="540"></canvas>' }),
  )
  await page.goto('/ridge-test')
  const failures = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, step, neutral } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const { width, height } = canvas
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const pixels = new Uint8Array(width * height * 4)
    const failures = []
    const f = { ...initialFlight(), grounded: false, x: 640, y: 210, z: 25, yaw: Math.PI / 2, lever: 0.55 }
    function check(rotation, zoom, tilt) {
      const v = framing(f, zoom, width, height, false, false, rotation, tilt)
      renderer.draw(f, v)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const p = v.project(f.x, f.y, f.z + 1.6)
      let clear = 0,
        orange = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2]
        if (r + g + b === 0) clear++
        if (
          r > 137 &&
          r > 1.5 * g &&
          g > 1.3 * b &&
          Math.abs(((i / 4) % width) - p.x) < 3 * v.zoom &&
          Math.abs(height - Math.floor(i / 4 / width) - p.y) < 3 * v.zoom
        )
          orange++
      }
      if (clear || !orange) failures.push({ rotation, clear, orange, x: f.x, y: f.y })
    }
    // Accelerate parallel to the east wall using the normal flight step.
    for (let i = 0; i < 420; i++) {
      step(f, { ...neutral(), forward: 1, collectiveTarget: 1 })
      if (i % 60 === 0) check(1.4, 0.6, -0.15)
    }
    if (f.crash || f.y < 275) throw Error('Flight did not reach the east ridge')
    Object.assign(f, { x: 683, y: 272, z: 62 })
    // The original bend opened the upper right corner between 340 and 365 degrees.
    for (let i = 0; i < 24; i++) check((Math.PI * i) / 12, 0.3, -0.14)
    renderer.dispose()
    return failures
  })
  expect(failures).toEqual([])
})

test('the skyline stays lit at altitude as the camera tilts below the horizon', async ({ page }) => {
  await page.route('**/high-ridge', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="680" height="410"></canvas>' }),
  )
  await page.goto('/high-ridge')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const strip = new Uint8Array(canvas.width * 32 * 4)
    const rows = []
    for (const [x, y, z, bearing] of [[663, 272, 102, 37], [1064, 56, 90, 47]]) {
      const rotation = bearing * 2 * Math.PI / 64
      const f = Object.assign(initialFlight(), {
        x, y, z, grounded: false, yaw: -rotation - Math.PI / 2,
        vx: -15.84 * Math.sin(rotation), vy: -15.84 * Math.cos(rotation),
      })
      // The top ray can hit the valley floor in theory, yet run out
      // of map first. Previously the clear colour appeared above the rim.
      for (const degrees of [5, 12, 13, 14, 15, 18, 26, 35]) {
        const look = { rotation: 0, tilt: 0, elevation: degrees * Math.PI / 180 }
        const v = framing(f, .72, 1360, 820, true, false, rotation, 0, 0, undefined, look)
        renderer.draw(f, v)
        gl.readPixels(0, canvas.height - 32, canvas.width, 32, gl.RGBA, gl.UNSIGNED_BYTE, strip)
        let black = 0, sky = 0
        for (let i = 0; i < strip.length; i += 4) {
          if (strip[i] + strip[i + 1] + strip[i + 2] === 0) black++
          if (strip[i] > 170 && strip[i + 1] > 203 && strip[i + 2] > 200) sky++
        }
        rows.push({ x, degrees, black, sky })
      }
    }
    renderer.dispose()
    return rows
  })
  for (const row of result) expect(row.black, JSON.stringify(row)).toBe(0)
  expect(result.find(row => row.x === 663 && row.degrees === 14).sky).toBeGreaterThan(1000)
})
