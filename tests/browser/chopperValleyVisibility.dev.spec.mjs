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
    for (const [x, y] of [
      [360, 111.4],
      [325, 131.4],
      [-12, -2.15],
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
