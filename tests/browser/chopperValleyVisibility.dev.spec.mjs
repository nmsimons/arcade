import { test, expect } from './helpers/test.mjs'

test('only sustained full cover reveals the pilot behind a vehicle or wall', async ({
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
      const times = [0, 2, 2.45, 2.95]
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
  for (const [start, waiting, halfway, full] of checks.slice(0, 2)) {
    expect(start.body).toBe(0)
    expect(waiting.body).toBe(0)
    expect(halfway.contrast / full.contrast).toBeGreaterThan(0.3)
    expect(halfway.contrast / full.contrast).toBeLessThan(0.7)
    expect(full.body).toBeGreaterThan(110)
    expect(full.surroundings).toBeLessThan(24)
  }
  // The pilot is partly visible in the last shot, so no extra silhouette appears.
  const partial = checks[2]
  expect(partial[0].body).toBeGreaterThan(0)
  expect(partial.at(-1).body).toBeLessThan(partial[0].body * 1.5)
  expect(partial.at(-1).surroundings).toBeLessThan(24)
})

test('the walking camera waits for full cover and distinguishes a blocked view from a nearby wall', async ({ page }) => {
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
      for (const time of [0, 2, 2.45, 3.2]) {
        f.time = time
        // The broad test is queued only after the original silhouette
        // query confirms full cover. Drain both on the same game tick.
        for (let i = 0; i < 3; i++) {
          renderer.draw(f, v)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sync)
          await new Promise(requestAnimationFrame)
        }
        renderer.draw(f, v)
        const a = new Uint8Array(180 * 80 * 4)
        gl.readPixels(195, 130, 180, 80, gl.RGBA, gl.UNSIGNED_BYTE, a)
        frames.push(a)
      }
      checks.push(frames.slice(1).map((frame) => {
        let pilot = 0, sides = 0
        for (let i = 0; i < frame.length; i += 4) {
          const dx = Math.abs((i / 4) % 180 - 90)
          const delta = Math.abs(frame[i + 1] - frames[0][i + 1])
          // Below the helmet, so natural idle motion in the open sliver
          // does not count as the hidden body becoming visible.
          if (dx < 14 && Math.floor(i / 720) < 60 && delta > 12) pilot++
          if (dx > 40) sides += delta
        }
        return { pilot, sides }
      }))
    }
    renderer.dispose()
    return checks
  })
  const [blocked, beside, post, glimpse] = samples
  for (const [waiting] of samples) expect(waiting).toEqual({ pilot: 0, sides: 0 })
  expect(blocked[2].sides).toBeGreaterThan(100000)
  expect(blocked[2].pilot).toBeGreaterThan(100)
  expect(blocked[1].sides / blocked[2].sides).toBeGreaterThan(0.35)
  expect(blocked[1].sides / blocked[2].sides).toBeLessThan(0.65)
  for (const [, , full] of [beside, post]) {
    expect(full.pilot).toBeGreaterThan(100)
    expect(full.sides).toBe(0)
  }
  for (const shot of glimpse) expect(shot).toEqual({ pilot: 0, sides: 0 })
})
