import { test, expect } from './helpers/test.mjs'

test('mountains behind the road leave the pickup visible at either zoom', async ({ page }) => {
  test.setTimeout(90000)
  await page.route('**/road-view', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="570" height="340"></canvas>' }),
  )
  await page.goto('/road-view')
  const failures = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const { width, height } = canvas
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const pixels = new Uint8Array(width * height * 4)
    const failures = []
    // Check the ridgeline from the approach to the lookout and muster
    // yard. The ends of these roads sit behind a tree and shed.
    for (const [x, y, rotation, foreground] of [
      [-689, 57, 4.909],
      [-644, 56, 4.909],
      [625.72, 57.51, 1.374],
      [-93.5, -89.6, 4.32],
      [46.3, 492.7, 0.393],
      [-99, -89, 4.32, 'tree'],
      [49, 502, 0.393, 'shed'],
      [624, -41, 2.356],
    ]) {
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
      for (const wide of [false, true]) {
        // The cab locks the camera. Compare all the projection inputs,
        // then run the expensive readback and occlusion sequence once.
        let projection
        for (const tilt of [0, -0.3, 0.5]) {
          const v = framing(f, 0, width, height, wide, false, rotation, tilt)
          if (Math.abs(Math.asin(v.sin) - Math.PI / 36) > 1e-9) throw Error('Driving tilt changed')
          if (projection) {
            for (const key of Object.keys(v))
              if (typeof v[key] !== 'function' && v[key] !== projection[key])
                throw Error(`Driving ${key} changed at ${x}, ${y} with tilt ${tilt}`)
            continue
          }
          projection = v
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
              r > 1.75 * g &&
              r > 1.6 * b
            )
              paint++
          }
          const minimum = 0.14 * v.zoom * v.zoom
          if (clear || (!foreground && paint < minimum)) failures.push({ x, y, wide, tilt, clear, paint })
          const hidden = foreground === 'shed'
          // Compare to an empty view since the visible part can be just
          // a glint of the roof or wheel.
          if (foreground && !hidden) {
            const partial = pixels.slice()
            renderer.draw({ ...scene, truck: { ...scene.truck, x: x + 100 } }, v)
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
            let exposed = false
            for (let i = 0; i < pixels.length; i += 4) {
              const dx = (i / 4) % width - center.x
              const dy = height - Math.floor(i / 4 / width) - center.y
              if (Math.abs(dx) > v.zoom * 3 || Math.abs(dy) > v.zoom * 3) continue
              if (pixels[i] !== partial[i] || pixels[i + 1] !== partial[i + 1]) exposed = true
            }
            if (!exposed) failures.push({ x, y, wide, tilt, exposed })
          }
          // Check the delayed translucent silhouette against the original roof.
          if (hidden) {
            const roof = pixels.slice()
            // Drain any pending queries from the previous camera before
            // advancing the two seconds of continuous obstruction.
            for (const time of [0, 0, 2, 3, 3.1, 3.2]) {
              await new Promise(requestAnimationFrame)
              scene.time = time
              renderer.draw(scene, v)
              gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
            }
            let revealed = 0
            for (let i = 0; i < pixels.length; i += 4) {
              const dx = (i / 4) % width - center.x
              const dy = height - Math.floor(i / 4 / width) - center.y
              if (Math.abs(dx) > v.zoom || Math.abs(dy) > v.zoom * 1.7) continue
              if (Math.abs(pixels[i] - roof[i]) + Math.abs(pixels[i + 1] - roof[i + 1]) > 36) revealed++
            }
            if (paint || revealed < minimum) failures.push({ x, y, wide, tilt, paint, revealed })
          }
        }
      }
    }
    renderer.dispose()
    return failures
  })
  expect(failures).toEqual([])
})
