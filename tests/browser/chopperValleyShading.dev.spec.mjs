import { test, expect } from './helpers/test.mjs'

// The hosted renderer synchronously draws each sampled view on the CPU.
test.describe.configure({ timeout: 3 * 60_000 })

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
    const left = Math.round(p.x) - 16, bottom = gl.drawingBufferHeight - Math.round(p.y) - 2
    // Keep the full camera, pixel grid and both shadow maps. Only the
    // final colour pass can be clipped to the strip read at each angle.
    const bind = gl.bindFramebuffer.bind(gl)
    gl.bindFramebuffer = (target, buffer) => {
      bind(target, buffer)
      if (target === gl.READ_FRAMEBUFFER) return
      if (buffer) gl.disable(gl.SCISSOR_TEST)
      else {
        gl.scissor(left, bottom, 32, 4)
        gl.enable(gl.SCISSOR_TEST)
      }
    }
    const pixels = new Uint8Array(32 * 4 * 4)
    const samples = []
    for (let i = 0; i < 12; i++) {
      f.phase = (i * Math.PI) / 24
      renderer.draw(f, v)
      gl.readPixels(left, bottom, 32, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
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

test('a rejected 4K framebuffer leaves both 2K and 1K shadows working', async ({ page }) => {
  await page.route('**/limited-light', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="920" height="492"></canvas>' }),
  )
  await page.goto('/limited-light')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const status = gl.checkFramebufferStatus.bind(gl), clear = gl.clear.bind(gl)
    const passes = []
    let attempts = 0
    gl.checkFramebufferStatus = target => ++attempts === 1 ? gl.FRAMEBUFFER_UNSUPPORTED : status(target)
    gl.clear = mask => {
      if (mask === gl.DEPTH_BUFFER_BIT) passes.push(gl.getParameter(gl.VIEWPORT)[2])
      clear(mask)
    }
    const renderer = createRenderer(gl)
    const f = initialFlight(undefined, 0, true)
    const v = framing(f, 0, 920, 492, false, false, 0)
    renderer.draw(f, v)
    renderer.draw(f, v)
    renderer.dispose()
    return { attempts, passes, error: gl.getError() }
  })
  expect(result).toEqual({ attempts: 3, passes: [2048, 1024, 2048, 1024], error: 0 })
})

test('night stars stay bright single pixels at the same bearings from 1× to 4×', async ({ page }) => {
  await page.route('**/night-sky', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }),
  )
  await page.goto('/night-sky')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { eyeView } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, true)
    const f = initialFlight()
    Object.assign(f.pilot, { x: 8, y: 13, z: f.ground(8, 13), mode: 'walking', focus: 1 })
    const v = eyeView(f, { rotation: .28, tilt: -1.47, blend: 1 }, 1280, 800)
    function sample(step) {
      canvas.width = v.w / step
      canvas.height = v.h / step
      renderer.draw(f, v)
      // The central half of this view looks straight up, clear of clouds.
      const w = canvas.width / 2, h = canvas.height / 2
      const sky = new Uint8Array(w * h * 4)
      gl.readPixels(w / 2, h / 2, w, h, gl.RGBA, gl.UNSIGNED_BYTE, sky)
      const stars = new Set()
      let count = 0, bright = 0, adjacent = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4 + 1
        if (sky[i] < 64) continue
        count++
        if (sky[i] > 220) bright++
        if ((x && sky[i - 4] >= 64) || (y && sky[i - w * 4] >= 64)) adjacent++
        // Compare both buffers on the coarser grid.
        stars.add(Math.floor(x * step / 4) + ',' + Math.floor(y * step / 4))
      }
      return { stars, count, bright, adjacent }
    }
    const fine = sample(1), coarse = sample(4)
    renderer.dispose()
    const matched = [...fine.stars].filter(id => coarse.stars.has(id)).length
    return {
      bright: Math.min(fine.bright, coarse.bright), adjacent: fine.adjacent + coarse.adjacent,
      matched, total: Math.max(fine.count, coarse.count),
    }
  })
  expect(result.bright).toBeGreaterThan(20)
  expect(result.adjacent).toBe(0)
  expect(result.matched).toBeGreaterThan(result.total * .98)
})

test('at night the searchlight reveals the field and headlights pick out the bend ahead', async ({ page }) => {
  await page.route('**/night-light', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="384"></canvas>' }),
  )
  await page.goto('/night-light')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { firstMorning } = await import('/src/games/chopperValley/workingDay.ts')
    const { openDay, duskDuration } = await import('/src/games/chopperValley/daybook.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const f = initialFlight()
    f.day = openDay(firstMorning(), [])
    const pixels = new Uint8Array(5 * 3 * 4)
    function sample(points) {
      const v = framing(f, 0, canvas.width, canvas.height, false, false, 0)
      renderer.draw(f, v)
      return points.map(([x, y]) => {
        const p = v.project(x, y, f.ground(x, y))
        gl.readPixels(Math.floor(p.x) - 2, canvas.height - Math.floor(p.y) - 2, 5, 3, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let sum = 0
        for (let i = 0; i < pixels.length; i += 4)
          sum += .23 * pixels[i] + .62 * pixels[i + 1] + .15 * pixels[i + 2]
        return sum / 15
      })
    }
    // Hover over East Field. The second patch of grass is outside the cone.
    Object.assign(f, { x: 93, y: 38, z: 24, grounded: false, time: duskDuration })
    const grass = [[91, 25], [82, 25]]
    const [day] = sample(grass)
    f.day.dusk = 0
    const field = sample(grass)
    f.searchlight = true
    const search = sample(grass)
    // The snow beside the summit trail should still have headroom for detail.
    Object.assign(f, { x: 990, y: -104, z: 149 })
    const [snow] = sample([[990.8, -111]])
    f.day.dusk = null
    f.searchlight = false
    // Keep texture in the snow at full sun too.
    const [noon] = sample([[990.8, -111]])
    f.day.dusk = 0
    Object.assign(f, { x: 0, y: 0, z: 0, grounded: true, searchlight: false })
    // Look over the cab at the asphalt 30 and 45 metres up the road.
    const x = 15.14, y = 275
    Object.assign(f.truck, { x, y, c: 0, s: -1, pace: 14, lead: 12, blend: 1 })
    Object.assign(f.pilot, { mode: 'driving', x, y, focus: 1 })
    const asphalt = [[x, y - 30], [x, y - 45]]
    const road = sample(asphalt)
    f.truck.headlights = true
    const headlights = sample(asphalt)
    renderer.dispose()
    return { day, field, search, snow, noon, road, headlights }
  })
  const { day, field, search, snow, noon, road, headlights } = result
  expect(field[0]).toBeGreaterThan(25)
  expect(field[0]).toBeLessThan(day * .55)
  expect(search[0]).toBeGreaterThan(field[0] * 2.5)
  expect(Math.abs(search[1] - field[1])).toBeLessThan(2)
  expect(snow).toBeGreaterThan(180)
  expect(snow).toBeLessThan(245)
  expect(noon).toBeGreaterThan(215)
  expect(noon).toBeLessThan(250)
  expect(headlights[0]).toBeGreaterThan(road[0] * 2.5)
  expect(headlights[1]).toBeGreaterThan(road[1] + 15)
})

test('the sloping dam and spillway stay free of shadow bands at both survey scales', async ({ page }) => {
  await page.route('**/dam-light', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="920" height="492"></canvas>' }),
  )
  await page.goto('/dam-light')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { dam } = await import('/src/games/chopperValley/valley.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = initialFlight(undefined, 0, true)
    Object.assign(f, { x: dam.x + 80, y: dam.y + 90, z: 42 })
    // Magnify the face while keeping the coarse shadow footprint of a wide flight view.
    const v = framing(f, 0, 920, 492, false, false, Math.PI / 2 - 0.07)
    Object.assign(v, {
      centerX: dam.x + 5, centerY: dam.y, centerZ: 14, zoom: 13,
      sin: Math.sin(0.217), cos: Math.cos(0.217), radius: 640,
    })
    const pixels = new Uint8Array(920 * 492 * 4)
    const green = (x, y) => pixels[4 * ((491 - y) * 920 + x) + 1]
    // Individual foam streaks change brightness. A shadow band changes a whole row.
    function maxJump(left, right, top) {
      let last, jump = 0
      for (let y = top; y < 356; y++) {
        let row = 0
        for (let x = left; x < right; x++) row += green(x, y)
        if (last !== undefined) jump = Math.max(jump, Math.abs(row - last))
        last = row
      }
      return jump / (right - left)
    }
    function sample(radius, reduced) {
      v.shadowRadius = radius
      renderer.draw(f, v, 0, reduced)
      gl.readPixels(0, 0, 920, 492, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return {
        // The near bank reaches x=289 at the bottom of the sample.
        // Stay on the concrete, between the rock and the spillway rib.
        concrete: maxJump(290, 315, 162),
        // The metal lip casts a real shadow down to row 168 at 4K.
        // Check for bands below it and for shade under the gate itself.
        water: maxJump(345, 574, 175),
        gateShadow: green(430, 185) - green(430, 135),
        // Sample inside the hoist tower's shadow, clear of its sharper edge.
        towerShadow: green(280, 225) - green(280, 110),
      }
    }
    const result = [false, true].flatMap(reduced => [255, 540].map(radius => sample(radius, reduced)))
    renderer.dispose()
    return result
  })
  for (const { concrete, water, gateShadow, towerShadow } of samples) {
    expect(concrete).toBeLessThan(2)
    expect(water).toBeLessThan(2)
    expect(gateShadow).toBeGreaterThan(15)
    expect(towerShadow).toBeGreaterThan(6)
  }
})

test('outdoor shadows stay smooth on pine crowns, jetty posts and rock ledges', async ({ page }) => {
  await page.route('**/outdoor-light', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="920" height="492"></canvas>' }),
  )
  await page.goto('/outdoor-light')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const { airport } = await import('/src/games/chopperValley/airport.ts')
    const renderer = createRenderer(gl)
    const f = initialFlight(undefined, 0, true)
    function draw(x, y, z, rotation, tilt, zoom, shadowRadius, scene = renderer, flight = f) {
      const view = framing(flight, 0, 920, 492, false, false, rotation)
      Object.assign(view, {
        centerX: x, centerY: y, centerZ: z, zoom, radius: 110, shadowRadius,
        sin: Math.sin(tilt), cos: Math.cos(tilt),
      })
      scene.draw(flight, view)
    }
    function greens(x, y, w, h) {
      const data = new Uint8Array(4 * w * h)
      gl.readPixels(x, 492 - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return data.filter((_, i) => i % 4 === 1)
    }
    // Magnify a crown south of Riverside while retaining a flight-sized shadow grid.
    draw(-48.29737, 196.19619, 5, 1.931, 0.31, 42, 250)
    const pine = greens(692, 227, 13, 74)
    const sunlit = Math.max(...pine)
    const lower = greens(667, 336, 30, 17)
    // The post facing the skiff used to acquire a dark band just above the boards.
    draw(2.18, -19.4, 0, 3.502, 0.64, 270, 39)
    const post = greens(450, 145, 20, 54)
    // In a low hover the edge of the summit buttress used to cast a
    // staircase across the steep terrain just right of the climbing holds.
    Object.assign(f, { x: 998, y: -54, z: 54.4, yaw: -Math.PI / 2 + 0.1, grounded: false })
    const cliff = [140, 170, 200].map(radius => {
      draw(993, -78, 34, -0.1, 0.295, 10.25, radius)
      const wall = greens(540, 164, 13, 11)
      const ledge = greens(460, 258, 19, 12)
      return {
        wallRange: Math.max(...wall) - Math.min(...wall),
        ledgeRange: Math.max(...ledge) - Math.min(...ledge),
      }
    })
    renderer.dispose()
    // Follow the diagonal lip of the tallest gym rock. The shadow should
    // fade down the face without alternating bright and dark teeth along it.
    const field = createRenderer(gl, airport)
    draw(10.04, 18.99, 2.97, 2.33, 0.595, 310, 12, field, initialFlight(airport, 0, true))
    const rock = greens(430, 190, 73, 110)
    field.dispose()
    const strip = (depth) => Array.from({ length: 73 }, (_, i) => {
      const y = Math.round(194 + 0.21 * i) + depth
      return rock[(299 - y) * 73 + i]
    })
    const mean = (row) => row.reduce((sum, g) => sum + g, 0) / row.length
    const edge = strip(45)
    return {
      cliff,
      crownRange: sunlit - Math.min(...pine),
      shaded: lower.filter((g) => g < sunlit - 20).length / lower.length,
      postRange: Math.max(...post) - Math.min(...post),
      edgeVariation: edge.slice(1).reduce((sum, g, i) => sum + Math.abs(g - edge[i]), 0),
      ledgeShadow: mean(strip(86)) - mean(strip(10)),
    }
  })
  expect(result.crownRange).toBeLessThan(3)
  expect(result.shaded).toBeGreaterThan(0.55)
  expect(result.postRange).toBeLessThan(3)
  expect(result.edgeVariation).toBeLessThan(35)
  expect(result.ledgeShadow).toBeGreaterThan(12)
  for (const { wallRange, ledgeRange } of result.cliff) {
    expect(wallRange).toBeLessThan(10)
    expect(ledgeRange).toBeGreaterThan(16)
  }
})

test('a flat road shoulder casts no contact shadow while the guidepost still does', async ({ page }) => {
  await page.route('**/road-shoulder', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/road-shoulder')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { eyeView } = await import('/src/games/chopperValley/view.ts')
    const f = initialFlight()
    Object.assign(f.pilot, { mode: 'walking', x: 11, y: 285, z: f.ground(11, 285), yaw: -Math.PI / 2, focus: 1 })
    stand(f.pilot)
    const v = eyeView(f, { rotation: 0, tilt: .3, blend: 1 }, 1280, 800)
    // The contact pass requires packed depth/stencil. Keep both sunlight
    // maps and the gravel texture identical in the reference frame.
    function frame(stencil) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 400 })
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, stencil })
      const renderer = createRenderer(gl)
      renderer.draw(f, v)
      const pixels = new Uint8Array(640 * 400 * 4)
      gl.readPixels(0, 0, 640, 400, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      renderer.dispose()
      return pixels
    }
    const direct = frame(false), shaded = frame(true)
    function darkened(x, y, w, h) {
      let count = 0
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        const k = 4 * ((399 - j) * 640 + i)
        if (direct[k] - shaded[k] > 3) count++
      }
      return count
    }
    // Follow the shoulder across the farm entrance, then sample the
    // white-topped post just beyond it on the left.
    return { shoulder: darkened(235, 184, 117, 145), post: darkened(248, 96, 38, 49) }
  })
  expect(result.shoulder).toBeLessThan(10)
  expect(result.post).toBeGreaterThan(3)
})

test('the low walking camera keeps the canyon trail in place and the downhill bank intact', async ({ page }) => {
  await page.route('**/trail-view', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="900" height="510"></canvas>' }),
  )
  await page.goto('/trail-view')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { terrainHeight } = await import('/src/games/chopperValley/valley.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = initialFlight()
    function walk(x, y, angle, speed = 0, fixed) {
      Object.assign(f.pilot, { x, y, z: terrainHeight(x, y), yaw: -Math.PI / 2 - angle, mode: 'walking', focus: 1 })
      stand(f.pilot)
      f.pilot.speed = speed
      const v = fixed ?? framing(f, 0, 900, 510, false, false, angle, speed ? 0 : -0.6)
      renderer.draw(f, v, 0, !!speed)
      return v
    }
    // A fixed patch of ochre dirt just before the junction should move
    // with its world position, even in the bottom quarter of the frame.
    const dirt = []
    const pixels = new Uint8Array(9 * 9 * 4)
    for (const x of [1042, 1043, 1044]) {
      const v = walk(x, 37.5, -1.57)
      const point = v.project(1039.5, 35.57, terrainHeight(1039.5, 35.57))
      gl.readPixels(Math.round(point.x) - 4, 509 - Math.round(point.y) - 4, 9, 9, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let ochre = 0
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > pixels[i + 1] + 10) ochre++
      dirt.push(ochre)
    }
    // A near-plane cut through this grade used to expose sky below the path.
    walk(773, -11, -1.24)
    const row = new Uint8Array(900 * 4)
    gl.readPixels(0, 4, 900, 1, gl.RGBA, gl.UNSIGNED_BYTE, row)
    let sky = 0
    // The wider lens includes the whitewater at lower left. Look for
    // uncovered horizon pixels, distinct from the warm foam or teal river.
    for (let i = 0; i < row.length; i += 4) {
      if (row[i] < 210 && row[i + 1] > 205 && row[i + 2] > 205 && Math.abs(row[i + 1] - row[i + 2]) < 6) sky++
    }
    // Lock the view while the pilot runs six metres down the trail.
    // The cliff on the right used to warp around the moving pilot.
    const angle = -Math.PI / 2 - Math.atan2(-6, 22)
    const fixed = walk(755, -5.91, angle, 10.25)
    const cliff = () => {
      const patch = new Uint8Array(180 * 100 * 4)
      gl.readPixels(720, 100, 180, 100, gl.RGBA, gl.UNSIGNED_BYTE, patch)
      return patch
    }
    const before = cliff()
    walk(761, -7.55, angle, 10.25, fixed)
    const after = cliff()
    let changed = 0
    for (let i = 0; i < before.length; i += 4) if (Math.abs(before[i] - after[i]) > 5) changed++

    // From below the path the bank crosses the lower legs. Check that
    // the blue trousers are still visible through it just above the boots.
    const hollow = walk(757.29, -3.05, 9 * Math.PI / 8)
    const feet = hollow.project(f.pilot.x, f.pilot.y, f.pilot.z)
    const legs = new Uint8Array(34 * 10 * 4)
    gl.readPixels(Math.round(feet.x) - 17, 520 - Math.round(feet.y), 34, 10, gl.RGBA, gl.UNSIGNED_BYTE, legs)
    let blue = 0
    for (let i = 0; i < legs.length; i += 4)
      if (legs[i + 1] > 1.15 * legs[i] && legs[i + 2] > 1.15 * legs[i] && legs[i + 2] > .94 * legs[i + 1]) blue++
    renderer.dispose()
    return { dirt, sky, changed, blue }
  })
  expect(Math.min(...result.dirt)).toBeGreaterThan(65)
  expect(result.sky).toBe(0)
  expect(result.changed).toBeLessThan(100)
  expect(result.blue).toBeGreaterThan(60)
})

test('the noon shadow marks the pad directly below a hovering helicopter', async ({ page }) => {
  await page.route('**/hover-shadow', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="360"></canvas>' }),
  )
  await page.goto('/hover-shadow')
  const readings = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const f = Object.assign(initialFlight(), { grounded: false, z: 11, time: 60 })
    const v = framing(f, 0, 1280, 720, false, false, 0)
    const p = v.project(0, 0, .035)
    function sample(x) {
      f.x = x
      renderer.draw(f, v)
      const pixels = new Uint8Array(12 * 12 * 4)
      gl.readPixels(Math.round(p.x / 2) - 6, 354 - Math.round(p.y / 2), 12, 12, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let total = 0
      for (let i = 0; i < pixels.length; i += 4) total += pixels[i] + pixels[i + 1] + pixels[i + 2]
      return total / (12 * 12 * 3)
    }
    const shade = sample(0), clear = sample(28)
    renderer.dispose()
    return { shade, clear }
  })
  expect(readings.shade).toBeLessThan(readings.clear * .82)
})

test('a baker working inside is visible through the closed shopfront', async ({ page }) => {
  await page.route('**/shopfront', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="360"></canvas>' }),
  )
  await page.goto('/shopfront')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { eyeView } = await import('/src/games/chopperValley/view.ts')
    const { mainStreet } = await import('/src/games/chopperValley/district.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { worldPoint, worldVector } = await import('/src/games/chopperValley/buildings/axes.ts')
    const { walkAt } = await import('/src/games/chopperValley/buildings/walking.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const f = Object.assign(initialFlight(), { time: 60, rooms: cottageRooms() })
    const { lot } = mainStreet.bakery
    const door = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y > 0)
    const dir = worldVector(lot, 0, 1)
    const rotation = Math.atan2(dir.x, dir.y) - .17
    const place = worldPoint(lot, door.x + 2.78, door.y + 1.79)
    Object.assign(f.pilot, place, { z: lot.z, mode: 'walking', focus: 1, yaw: -Math.PI / 2 - rotation })
    stand(f.pilot)
    for (let i = 0; i < 30; i++) f.rooms.update(f, 1 / 60)
    const v = eyeView(f, { rotation, tilt: .15, blend: 1 }, 1280, 720)
    function sample() {
      renderer.draw(f, v)
      const pixels = new Uint8Array(640 * 360 * 4)
      gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    sample()
    const working = sample()
    f.staff = f.staff.filter(a => a.trip?.inside !== lot)
    const empty = sample()
    let changed = 0, outside = 0
    for (let i = 0; i < empty.length; i += 4) {
      if (Math.abs(working[i + 1] - empty[i + 1]) < 18) continue
      const x = (i / 4) % 640, y = Math.floor(i / 2560)
      if (x > 160 && x < 365 && y > 162 && y < 308) changed++
      else outside++
    }
    renderer.dispose()
    return { open: f.rooms.openings.has(lot), changed, outside, error: gl.getError() }
  })
  expect(result.open).toBe(false)
  expect(result.changed).toBeGreaterThan(50)
  expect(result.outside).toBeLessThan(12)
  expect(result.error).toBe(0)
})

test('fading the hotel leaves the hardware store and its worker visible across the road', async ({ page }) => {
  await page.route('**/main-street', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="960" height="540"></canvas>' }),
  )
  await page.goto('/main-street')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { mainStreet } = await import('/src/games/chopperValley/district.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const f = initialFlight()
    Object.assign(f.pilot, { x: 332, y: 124, z: 0, yaw: -Math.PI / 2, mode: 'walking', focus: 1 })
    stand(f.pilot)
    const v = framing(f, 0, 1920, 1080, false, false, 0)
    const staff = f.staff.find(a => a.trip?.inside === mainStreet.hardware.lot)
    const head = v.project(staff.x, staff.y, staff.z + 1.4)
    function sample() {
      renderer.draw(f, v)
      const pixels = new Uint8Array(40 * 40 * 4)
      gl.readPixels(head.x / 2 - 20, 540 - head.y / 2 - 20, 40, 40, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    for (let i = 0; i < 7; i++) {
      f.time = 59.3 + i / 10
      sample()
      // Let the depth query from the previous frame reach the renderer.
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    f.time = 60
    const working = sample()
    f.staff = f.staff.filter(a => a !== staff)
    const empty = sample()
    let change = 0
    for (let i = 0; i < empty.length; i += 4) {
      if (Math.abs(working[i] - empty[i]) + Math.abs(working[i + 1] - empty[i + 1]) > 25) change++
    }
    renderer.dispose()
    return { change, error: gl.getError() }
  })
  expect(result.error).toBe(0)
  expect(result.change).toBeGreaterThan(15)
})

test('holding Look inside the bakery keeps the street beyond the panes and the ceiling overhead', async ({ page }) => {
  await page.route('**/inside-shop', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="360"></canvas>' }),
  )
  await page.goto('/inside-shop')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { eyeView } = await import('/src/games/chopperValley/view.ts')
    const { mainStreet } = await import('/src/games/chopperValley/district.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { worldPoint } = await import('/src/games/chopperValley/buildings/axes.ts')
    const { walkAt } = await import('/src/games/chopperValley/buildings/walking.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const f = initialFlight()
    f.rooms = cottageRooms()
    const { lot } = mainStreet.bakery
    const { entry } = walkAt(lot)(0).floor
    Object.assign(f.pilot, worldPoint(lot, entry.x, entry.y - 2.47), { z: lot.z + .075, mode: 'walking', focus: 1 })
    stand(f.pilot)
    f.rooms.resume(f, 0)
    function sample(tilt) {
      const v = eyeView(f, { rotation: Math.PI - lot.turn, tilt, blend: 1 }, 1280, 720)
      renderer.draw(f, v)
      const pixels = new Uint8Array(640 * 360 * 4)
      gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    sample(.08)
    const empty = sample(.08)
    Object.assign(f.truck, worldPoint(lot, entry.x, entry.y + 2.5), { z: lot.z, c: 1, s: 0 })
    const parked = sample(.08)
    const ceiling = sample(-1.4)
    let street = 0, roof = 0
    for (let i = 0; i < parked.length; i += 4) {
      if (Math.abs(parked[i + 1] - empty[i + 1]) > 24) street++
      if (ceiling[i] > 90 && ceiling[i] > ceiling[i + 2]) roof++
    }
    renderer.dispose()
    return { inside: f.rooms.showing?.lot === lot, street, roof, error: gl.getError() }
  })
  expect(result.inside).toBe(true)
  expect(result.street).toBeGreaterThan(1500)
  expect(result.roof).toBeGreaterThan(640 * 360 * .75)
  expect(result.error).toBe(0)
})

test('the jetty sees the reflected helicopter below its shadow', async ({ page }) => {
  await page.route('**/jetty', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="960" height="540"></canvas>' }),
  )
  await page.goto('/jetty')
  const changed = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { eyeView } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const f = initialFlight()
    Object.assign(f.pilot, { x: 1.28, y: -18.96, z: .18, yaw: -Math.PI / 2, mode: 'walking', focus: 1 })
    stand(f.pilot)
    const v = eyeView(f, { rotation: 0, tilt: .174, blend: 1 }, 960, 540)
    Object.assign(f, { x: 1.28, y: -32, z: .68, yaw: .83, grounded: false, rpm: 0, time: 60 })
    // Reflect the cowling across the river at -1 m. This patch of
    // water is between us and the rotor shadow, clear of its blades.
    const { x, y } = v.project(f.x, f.y, -2 - (f.z + 1.5))
    function sample(reduced) {
      renderer.draw(f, v, 0, reduced)
      const pixels = new Uint8Array(108 * 44 * 4)
      gl.readPixels(Math.round(x) - 33, 540 - Math.round(y) - 22, 108, 44, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    const below = sample(false)
    f.x = 180
    const sky = sample(false)
    const plain = sample(true)
    f.x = 1.28
    const simple = sample(true)
    const warmer = (a, b) => {
      let n = 0
      for (let i = 0; i < a.length; i += 4) {
        if (a[i] - b[i] > 12 && a[i + 2] - b[i + 2] < -12) n++
      }
      return n
    }
    renderer.dispose()
    return [warmer(below, sky), warmer(simple, plain), gl.getError()]
  })
  expect(changed[0]).toBeGreaterThan(200)
  expect(changed[1]).toBe(0)
  expect(changed[2]).toBe(0)
})
