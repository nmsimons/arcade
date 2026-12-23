import { test, expect } from './helpers/test.mjs'

// The hosted renderer synchronously draws each sampled view on the CPU.
test.describe.configure({ timeout: 60_000 })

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
    return { day, field, search, snow, road, headlights }
  })
  const { day, field, search, snow, road, headlights } = result
  expect(field[0]).toBeGreaterThan(25)
  expect(field[0]).toBeLessThan(day * .55)
  expect(search[0]).toBeGreaterThan(field[0] * 2.5)
  expect(Math.abs(search[1] - field[1])).toBeLessThan(2)
  expect(snow).toBeGreaterThan(180)
  expect(snow).toBeLessThan(245)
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
    const pine = greens(747, 185, 9, 123)
    const sunlit = Math.max(...pine)
    const lower = greens(680, 339, 34, 26)
    // The post facing the skiff used to acquire a dark band just above the boards.
    draw(2.18, -19.4, 0, 3.502, 0.64, 270, 39)
    const post = greens(450, 150, 20, 62)
    // In a low hover the edge of the summit buttress used to cast a
    // staircase across the steep terrain just right of the climbing holds.
    Object.assign(f, { x: 998, y: -54, z: 54.4, yaw: -Math.PI / 2 + 0.1, grounded: false })
    const cliff = [140, 170, 200].map(radius => {
      draw(993, -78, 34, -0.1, 0.295, 10.25, radius)
      const wall = greens(550, 162, 13, 11)
      const ledge = greens(540, 207, 19, 12)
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

test('the low walking camera keeps the canyon trail in place and the downhill bank intact', async ({ page }) => {
  test.setTimeout(90_000)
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
    for (const x of [1050, 1051, 1052]) {
      const v = walk(x, 41, -1.57)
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
    for (let i = 0; i < row.length; i += 4) if (row[i + 1] > 205 && row[i + 2] > 205) sky++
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
