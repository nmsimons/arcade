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

test('a tree and a ground prop fade with the near bank and return with it', async ({ page }) => {
  await page.route('**/near-bank', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="800" height="450"></canvas>' }),
  )
  await page.goto('/near-bank')
  const frames = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { Mesh } = await import('/src/games/chopperValley/geometry.ts')
    const { survey } = await import('/src/games/chopperValley/wattle/survey.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    // A low bank just below the eye. The ground clears the lens completely
    // even though the ridge only partly obstructs the line to the cabin.
    const region = {
      ...survey,
      ground: () => 0,
      terrainHeight: (_, y) => y >= 46 && y <= 51 ? 11 : 0,
      grove: (i, j) => !i && j === 1 ? [{ x: 4, y: 48, z: 11, h: 7.5, kind: 1 }] : [],
      tileSize: 100,
      tile(i, j) {
        const m = new Mesh()
        if (!i && !j) {
          m.material = 11
          m.sheet(-40, 46, 11, 80, 5, 0x97b468)
          m.material = 0
          m.box(-5, 48, 11, 2, 1, 5, 0xff00ff)
        }
        return m
      },
    }
    const renderer = createRenderer(gl, region)
    const f = Object.assign(initialFlight(region), { x: 0, z: 8, grounded: false, yaw: -Math.PI / 2 })
    const look = { rotation: 0, tilt: 0, elevation: 5 * Math.PI / 180 }
    const pixels = new Uint8Array(13 * 13 * 4)
    function sample(y) {
      f.y = y
      const v = framing(f, 0, 800, 450, false, false, 0, 0, 0, undefined, look)
      renderer.draw(f, v)
      // Both objects stand against a pale sky, away from the aircraft.
      function silhouette(x) {
        const p = v.project(x, 48, 15)
        gl.readPixels(Math.round(p.x) - 6, 450 - Math.round(p.y) - 6, 13, 13, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let count = 0
        for (let i = 1; i < pixels.length; i += 4) if (pixels[i] < 190) count++
        return count
      }
      return { tree: silhouette(4), prop: silhouette(-4) }
    }
    const frames = [sample(0), sample(48)]
    renderer.dispose()
    return frames
  })
  expect(frames[0]).toEqual({ tree: 0, prop: 0 })
  expect(frames[1].tree).toBeGreaterThan(80)
  expect(frames[1].prop).toBeGreaterThan(80)
})

test('looking under the steep bank beside Ridge Hut clears its pines too', async ({ page }) => {
  await page.route('**/ridge-hut', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="800" height="450"></canvas>' }),
  )
  await page.goto('/ridge-hut')
  const pines = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { survey, tileSize, grove } = await import('/src/games/chopperValley/wattle/survey.ts')
    const { tile } = await import('/src/games/chopperValley/wattle/scenery.ts')
    const region = { ...survey, tileSize, grove, tile }
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, region)
    const x = -2176, y = 2112
    const f = Object.assign(initialFlight(region), {
      x, y, z: survey.ground(x, y) + 14, grounded: false, yaw: -Math.PI / 2, vy: -30, pitch: 0.49,
    })
    const look = { rotation: 0, tilt: 0, elevation: 5 * Math.PI / 180 }
    const v = framing(f, 1.4, 800, 450, false, false, 0, 0, 0, undefined, look)
    renderer.draw(f, v)
    // Two unsupported crowns used to hang over the distant blue hillside.
    const pixels = new Uint8Array(11 * 11 * 4)
    const counts = [[-2210.58, 2109.71], [-2221.26, 2091.21]].map(([x, y]) => {
      const p = v.project(x, y, survey.terrainHeight(x, y) + 4)
      gl.readPixels(Math.round(p.x) - 5, 450 - Math.round(p.y) - 5, 11, 11, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let green = 0
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 1] > pixels[i + 2] + 10) green++
      return green
    })
    renderer.dispose()
    return counts
  })
  expect(pines).toEqual([0, 0])
})
