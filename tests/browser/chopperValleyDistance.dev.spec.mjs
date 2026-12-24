import { test, expect } from './helpers/test.mjs'

// Give each subject its own browser checkpoint. Each pullback still reads
// all 13 zoom levels at six camera positions, with and without the subject.
for (const subject of ['worker', 'bird', 'cow', 'car']) {
  test(`the ${subject} leaves visible pixels throughout a pullback`, async ({ page }) => {
    await checkPullback(page, subject)
  })
}

async function checkPullback(page, subject) {
  test.setTimeout(6 * 60_000)
  await page.route('**/distance-review', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="36" height="340"></canvas>' }),
  )
  await page.goto('/distance-review')
  const evidence = await page.evaluate(async (name) => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = initialFlight()
    Object.assign(f, { x: 82, y: 0, z: 154, grounded: false })
    // Bring Kit out of Dispatch and stand on the empty apron for this shot.
    const worker = f.staff.find((a) => a.profile.id === 'kit')
    Object.assign(worker, { trip: undefined, z: 0 })
    const { createTraffic } = await import('/src/games/chopperValley/traffic.ts')
    const [car] = createTraffic([{ lane: 'east', kind: 'car', start: 0, speed: 7 }])
    const flock = f.wildlife.flocks[0]
    const herd = f.wildlife.herds[0]
    const bird = flock.birds[0],
      cow = herd.cows[0]
    f.staff = [worker]
    f.traffic = [car]
    f.wildlife.flocks = [flock]
    f.wildlife.herds = [herd]
    flock.birds = [bird]
    herd.cows = [cow]
    // One actor at a time over a clear patch. Compare the same light,
    // ground, camera and simulation clock with only that actor removed.
    const subjects = { worker, bird, cow, car }
    for (const a of Object.values(subjects)) Object.assign(a, { x: 400, y: 0 })
    const results = []
    const a = subjects[name]
    const z = a.z ?? 0
    for (const zoom of [16, 10.1, 9.9, 8.1, 7.9, 5.1, 4.9, 3, 2, 1.4, 1, .65, .45]) {
      let weakest = Infinity
      for (let j = 0; j < 6; j++) {
        const v = framing(f, 0, 1140, 680, true, false, j * 0.84)
        Object.assign(v, {
          // Keep the camera height, lens and pixel density. Only render
          // the central strip around the 24 × 24 sample on software GL.
          w: 2 * gl.drawingBufferWidth,
          centerX: j * 0.13,
          centerY: -j * 0.27,
          centerZ: z + 0.7,
          zoom,
          radius: 800 / zoom + 4,
        })
        if (j % 2) Object.assign(v, { sin: 1, cos: 0 })
        const sample = (x) => {
          a.x = x
          renderer.draw(f, v)
          const pixels = new Uint8Array(24 * 24 * 4)
          gl.readPixels(gl.drawingBufferWidth / 2 - 12, 165, 24, 24, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          return pixels
        }
        const shown = sample(0),
          empty = sample(400)
        let strongest = 0
        for (let i = 0; i < shown.length; i += 4)
          strongest = Math.max(
            strongest,
            Math.abs(shown[i] - empty[i]) +
              Math.abs(shown[i + 1] - empty[i + 1]) +
              Math.abs(shown[i + 2] - empty[i + 2]),
          )
        weakest = Math.min(weakest, strongest)
      }
      results.push({ name, zoom, weakest })
    }
    renderer.dispose()
    return results
  }, subject)
  expect(evidence.filter(({ weakest }) => weakest < 24)).toEqual([])
}
