import { test, expect } from './helpers/test.mjs'

test('the pilot stays visible through a vehicle or wall before the surrounding foreground fades', async ({
  page,
}) => {
  await page.route('**/visibility-review', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="570" height="340"></canvas>' }),
  )
  await page.goto('/visibility-review')
  const checks = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { bays } = await import('/src/games/chopperValley/motorPool.ts')
    const { mainStreet } = await import('/src/games/chopperValley/district.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const frames = []
    function sample(f, v) {
      renderer.draw(f, v)
      const a = new Uint8Array(96 * 96 * 4)
      gl.readPixels(237, 128, 96, 96, gl.RGBA, gl.UNSIGNED_BYTE, a)
      return a
    }
    function difference(visible, empty) {
      let body = 0,
        contrast = 0,
        surroundings = 0
      for (let i = 0; i < visible.length; i += 4) {
        const col = (i / 4) % 96,
          row = Math.floor(i / 384)
        const delta =
          Math.abs(visible[i] - empty[i]) +
          Math.abs(visible[i + 1] - empty[i + 1]) +
          Math.abs(visible[i + 2] - empty[i + 2])
        if (delta <= 30) continue
        if (Math.abs(col - 48) < 14 && Math.abs(row - 48) < 29) {
          body++
          contrast += delta
        } else if (Math.abs(col - 48) > 24) surroundings++
      }
      return { body, contrast, surroundings }
    }
    const engine = bays.find(b => b.id === 'engine')
    const service = bays.find(b => b.id === 'service')
    const { hotel } = mainStreet
    for (const [x, y] of [
      [engine.x, engine.y - engine.width - 0.37],
      [hotel.x, hotel.y - hotel.d / 2 - 1.1],
      [service.x, service.y - service.width - 0.4],
    ]) {
      const f = initialFlight(), p = f.pilot
      Object.assign(p, { x, y, z: 0, yaw: 0.45, mode: 'walking', focus: 1 })
      stand(p)
      const v = framing(f, 0, 1140, 680, false, false, 0, -0.13)
      const times = [0, 0.4, 0.5]
      const shots = []
      for (const time of times) {
        f.time = time
        sample(f, v)
        // Allow the asynchronous depth query to resolve before the next draw.
        await new Promise(requestAnimationFrame)
        shots.push(sample(f, v))
      }
      // Return the pilot to the offscreen cockpit for the reference shot.
      // Keep the focus coordinates fixed so the nearby shadow map stays put.
      p.mode = 'seated'
      frames.push(times.map((time, i) => difference(shots[i], sample({ ...f, time }, v))))
    }
    renderer.dispose()
    return frames
  })
  for (const [start, , full] of checks.slice(0, 2)) {
    // The first frame already shows the body. Full cover then fades
    // the foreground around the pilot so the next step is visible.
    expect(start.body).toBeGreaterThan(110)
    expect(start.surroundings).toBeLessThan(24)
    expect(full.surroundings).toBeGreaterThan(400)
    expect(full.contrast).toBeGreaterThan(start.contrast)
  }
  // A partly exposed pilot needs only the silhouette-sized reveal.
  for (const shot of checks[2]) {
    expect(shot.body).toBeGreaterThan(110)
    expect(shot.surroundings).toBeLessThan(24)
  }
})

test('walking fades stacked obstructions locally before opening a fully blocked view', async ({ page }) => {
  await page.route('**/camera-cover', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="570" height="340"></canvas>' }),
  )
  await page.goto('/camera-cover')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { Mesh } = await import('/src/games/chopperValley/geometry.ts')
    const { survey } = await import('/src/games/chopperValley/wattle/survey.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    // Isolate size and depth using the same opaque mesh in every lane.
    // In the last lane only a few pixels of the helmet are exposed.
    const lanes = [
      [-40, 20, 15, 24],
      [-16, 20, 2.3, 24],
      [8, 0.8, 15, 24],
      [32, 20, 15, 9.23],
    ]
    const region = {
      ...survey,
      terrainHeight: () => 0,
      ground: () => 0,
      grove: () => [],
      tileSize: 100,
      tile(i, j) {
        const m = new Mesh()
        if (!i && !j) {
          m.sheet(-200, -200, 0, 400, 400, 0x97b468)
          for (const [x, width, d, height] of lanes)
            m.box(x - width / 2, d, -0.1, width, 0.26, height, 0xab6573)
          // A second obstacle behind the first must not conceal the
          // walker when the view opens up.
          m.box(-42, 4.2, 0, 4, 0.3, 6, 0x394b6a)
        }
        return m
      },
    }
    const renderer = createRenderer(gl, region)
    const checks = []
    for (const [x] of lanes) {
      const f = initialFlight(region)
      Object.assign(f.pilot, { x, y: 0, z: 0, mode: 'walking', focus: 1, yaw: 0.25 })
      stand(f.pilot)
      const v = framing(f, 0, 1140, 680, false, false, 0, -0.13)
      const frames = []
      const sync = new Uint8Array(4)
      async function sample(view, time) {
        f.time = time
        // The broad test is queued only after the original silhouette
        // query confirms full cover. Drain both on the same game tick.
        for (let i = 0; i < 3; i++) {
          renderer.draw(f, view)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sync)
          await new Promise(requestAnimationFrame)
        }
        renderer.draw(f, view)
        const a = new Uint8Array(180 * 80 * 4)
        gl.readPixels(195, 130, 180, 80, gl.RGBA, gl.UNSIGNED_BYTE, a)
        return a
      }
      for (const time of [0, 0.18, 0.4, 2, 2.45, 3.2]) frames.push(await sample(v, time))
      if (x === lanes[0][0]) {
        // Turn away from both walls, wait for the fade to clear, then
        // return to the same view before a new fade can begin.
        const away = framing(f, 0, 1140, 680, false, false, Math.PI, -0.13)
        await sample(away, 3.3)
        await sample(away, 3.7)
        frames.push(await sample(v, 3.8))
      }
      checks.push(frames.slice(1).map((frame) => {
        let pilot = 0, nearby = 0, sides = 0
        for (let i = 0; i < frame.length; i += 4) {
          const dx = Math.abs((i / 4) % 180 - 90)
          const delta = Math.abs(frame[i + 1] - frames[0][i + 1])
          // Exclude helmet movement from the central sample.
          if (dx < 14 && Math.floor(i / 720) < 60 && delta > 12) pilot++
          if (dx > 14 && dx < 30) nearby += delta
          if (dx > 75) sides += delta
        }
        return { pilot, nearby, sides }
      }))
    }
    renderer.dispose()
    return checks
  })
  const [blocked, beside, post, glimpse] = samples
  for (const [half, full, waiting] of [blocked, beside, post]) {
    expect(full.pilot).toBeGreaterThan(100)
    expect(full.nearby).toBeGreaterThan(50000)
    expect(half.nearby / full.nearby).toBeGreaterThan(0.35)
    expect(half.nearby / full.nearby).toBeLessThan(0.65)
    expect(waiting.sides).toBeLessThan(1500)
  }
  // Only the wall filling the lens should fade out to the edges.
  expect(blocked[4].sides).toBeGreaterThan(100000)
  expect(blocked[3].sides / blocked[4].sides).toBeGreaterThan(0.35)
  expect(blocked[3].sides / blocked[4].sides).toBeLessThan(0.65)
  expect(blocked[5].nearby).toBe(0)
  expect(blocked[5].sides).toBe(0)
  for (const lane of [beside, post]) expect(lane[4].sides).toBeLessThan(1500)
  for (const shot of glimpse) {
    expect(shot.nearby).toBe(0)
    expect(shot.sides).toBe(0)
  }
})
