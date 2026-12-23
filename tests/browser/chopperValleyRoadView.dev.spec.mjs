import { test, expect } from './helpers/test.mjs'

// Keep the approaches and the delayed occlusion sequence independent.
// WebGL readbacks block on the software renderer used by the Linux runner.
const approaches = [
  [-689, 57, 4.955],
  [-644, 56, 4.909],
  [625.72, 57.51, 1.374],
  [-93.5, -89.6, 4.32],
  [-99, -89, 4.32],
  [624, -41, 2.356],
]
const obstructions = [
  [-99, -89, 4.78, 'tree'],
  [49, 502, 0.393, 'shed'],
]

for (const wide of [false, true]) {
  const zoom = wide ? 'wide' : 'close'
  test(`mountains behind the road leave the pickup visible at ${zoom} zoom`, async ({ page }) => {
    await checkViews(page, approaches, wide)
  })
  test(`the shed and trees fade to reveal the pickup at ${zoom} zoom`, async ({ page }) => {
    await checkViews(page, obstructions, wide)
  })
  test(`the dam pine and outer shed are between the two camera positions at ${zoom} zoom`, async ({ page }) => {
    // Close sits in front of these obstructions. Only Wide needs to fade them.
    await checkViews(page, [
      [-689, 57, 4.88, wide && 'tree'],
      [46.3, 492.7, 0.393, wide && 'shed'],
    ], wide)
  })
}

async function checkViews(page, positions, wide) {
  test.setTimeout(6 * 60_000)
  await page.route('**/road-view', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="570" height="340"></canvas>' }),
  )
  await page.goto('/road-view')
  const failures = await page.evaluate(async ({ positions, wide }) => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const { width, height } = canvas
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const pixels = new Uint8Array(width * height * 4)
    const failures = []
    for (const [x, y, rotation, foreground] of positions) {
      const yaw = -Math.PI / 2 - rotation
      const f = initialFlight()
      Object.assign(f.truck, {
        x,
        y,
        c: Math.cos(yaw),
        s: Math.sin(yaw),
        ready: true,
        blend: 1,
        speed: 12,
        pace: 12,
        lead: 12,
      })
      Object.assign(f.pilot, { mode: 'driving', x, y, z: f.truck.z, focus: 1, yaw })
      const v = framing(f, 0, width, height, wide, false, rotation, 0)
      if (Math.abs(Math.asin(v.sin) - Math.PI / 36) > 1e-9) throw Error('Driving tilt changed')
      // A locked camera must give the same projection for both stick directions.
      for (const tilt of [-0.3, 0.5]) {
        const other = framing(f, 0, width, height, wide, false, rotation, tilt)
        for (const key of Object.keys(v))
          if (typeof v[key] !== 'function' && other[key] !== v[key])
            throw Error(`Driving ${key} changed at ${x}, ${y} with tilt ${tilt}`)
      }
      const scene = { ...f }
      renderer.draw(scene, v)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const center = v.project(x, y, 1)
      let clear = 0,
        paint = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2]
        if (r + g + b === 0) clear++
        if (
          Math.abs(((i / 4) % width) - center.x) < v.zoom &&
          Math.abs(height - Math.floor(i / 4 / width) - center.y) < v.zoom * 1.7 &&
          r > 86 &&
          // The sunlit red siding is less saturated than the cab.
          r > 2 * g &&
          r > 1.6 * b
        )
          paint++
      }
      const minimum = 0.14 * v.zoom * v.zoom
      if (clear || (!foreground && paint < minimum)) failures.push({ x, y, wide, clear, paint })
      // The low chase view used to cut a strip through the canopy and
      // the shed before testing visibility. Both now start fully solid.
      if (foreground) {
        const roof = pixels.slice()
        const frames = [0, 0, 0.35, 0.4, 0.45]
        for (const [index, time] of frames.entries()) {
          await new Promise(requestAnimationFrame)
          scene.time = time
          renderer.draw(scene, v)
          if (index === frames.length - 1) gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        }
        let revealed = 0, red = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const dx = (i / 4) % width - center.x
          const dy = height - Math.floor(i / 4 / width) - center.y
          if (Math.abs(dx) > v.zoom || Math.abs(dy) > v.zoom * 1.7) continue
          if (pixels[i] > 86 && pixels[i] > 1.5 * pixels[i + 1] && pixels[i] > 1.5 * pixels[i + 2]) red++
          if (Math.abs(pixels[i] - roof[i]) + Math.abs(pixels[i + 1] - roof[i + 1]) > 36) revealed++
        }
        if (paint || revealed < minimum || red < minimum) failures.push({ x, y, wide, paint, revealed, red })
      }
    }
    renderer.dispose()
    return failures
  }, { positions, wide })
  expect(failures).toEqual([])
}
