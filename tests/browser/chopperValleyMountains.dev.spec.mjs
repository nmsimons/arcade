import { test, expect } from './helpers/test.mjs'

// Horizon views draw the full valley on the hosted software renderer.
test.describe.configure({ timeout: 90_000 })

test('the foreground ridge covers the frame without hiding the aircraft during an orbit', async ({ page }) => {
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
    // Lost Timber's ridge closes the gap on the first pass. Check the sky
    // from higher above the same point, looking across the lower saddle.
    const passes = [[663, 272, 102, 37], [1064, 56, 90, 47], [663, 272, 145, 28]]
    for (const [x, y, z, bearing] of passes) {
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
        rows.push({ x, bearing, degrees, black, sky })
      }
    }
    renderer.dispose()
    return rows
  })
  for (const row of result) expect(row.black, JSON.stringify(row)).toBe(0)
  const saddle = result.find(row => row.bearing === 28 && row.degrees === 14)
  expect(saddle.sky, JSON.stringify(saddle)).toBeGreaterThan(1000)
})

test('a low bank beside a clear cabin keeps its tree and ground prop solid even at 5°', async ({ page }) => {
  await page.route('**/near-bank', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="800" height="450"></canvas>' }),
  )
  await page.goto('/near-bank')
  const frames = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { Mesh } = await import('/src/games/chopperValley/geometry.ts')
    const { airfield } = await import('/src/games/chopperValley/airfield.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    // The bank passes below the line to the cabin. Neither of the
    // silhouettes on it crosses the aircraft, even near the lens.
    const region = {
      ...airfield,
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
  for (const frame of frames) {
    expect(frame.tree).toBeGreaterThan(80)
    expect(frame.prop).toBeGreaterThan(80)
  }
})

test('looking under a steep bank clears the pines rooted on its hidden side', async ({ page }) => {
  // Keep the original trees in frame at the closer cruise zoom.
  await page.route('**/steep-bank', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="1200" height="450"></canvas>' }),
  )
  await page.goto('/steep-bank')
  const pines = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { airfield } = await import('/src/games/chopperValley/airfield.ts')
    const { Mesh } = await import('/src/games/chopperValley/geometry.ts')
    // Keep the trees and camera fixed and turn just the bank toward or
    // away from the eye. Both trunks sit off the helicopter's sightline.
    const trees = [{ x: -35, y: -2, z: 21, h: 6.5, kind: 1 }, { x: -45, y: -21, z: 5, h: 6.5, kind: 1 }]
    let steep = false
    const region = {
      ...airfield, ground: () => 0,
      terrainHeight: (x, y) => steep ? 1.5 * y - .8 * x : 0,
      grove: (i, j) => i === -1 && j === -1 ? trees : [],
      tileSize: 100, tile: () => new Mesh(),
    }
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, region)
    const f = Object.assign(initialFlight(region), {
      x: 0, y: 0, z: 14, grounded: false, yaw: -Math.PI / 2, vy: -30, pitch: 0.49,
    })
    const look = { rotation: 0, tilt: 0, elevation: 5 * Math.PI / 180 }
    const v = framing(f, 1.4, gl.canvas.width, gl.canvas.height, false, false, 0, 0, 0, undefined, look)
    const pixels = new Uint8Array(11 * 11 * 4)
    function sample() {
      renderer.draw(f, v)
      return trees.map(({x, y, z}) => {
        const p = v.project(x, y, z + 4)
        if (p.x < 6 || p.x > v.w - 6 || p.y < 6 || p.y > v.h - 6) throw Error('Pine sample outside the view')
        gl.readPixels(Math.round(p.x) - 5, v.h - Math.round(p.y) - 5, 11, 11, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let green = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 1] > pixels[i + 2] + 10) green++
        return green
      })
    }
    const visible = sample()
    steep = true
    const hidden = sample()
    renderer.dispose()
    return { visible, hidden }
  })
  for (const count of pines.visible) expect(count).toBeGreaterThan(0)
  expect(pines.hidden).toEqual([0, 0])
})

test('the collision tree beside the Box Canyon landing never flickers as the skids settle', async ({ page }) => {
  await page.route('**/canyon-hazard', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="920" height="640"></canvas>' }))
  await page.goto('/canyon-hazard')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { ground, trees } = await import('/src/games/chopperValley/valley.ts')
    const tree = trees.find(t => Math.hypot(t.x - 986.68, t.y + 49.1) < 0.1)
    const result = []
    for (const antialias of [true, false]) {
      const canvas = document.createElement('canvas')
      canvas.width = 920
      canvas.height = 640
      const gl = canvas.getContext('webgl2', { alpha: false, antialias })
      const renderer = createRenderer(gl)
      const f = Object.assign(initialFlight(), { x: 990.1, z: ground(990.1, -56.3), yaw: -Math.PI / 2, rpm: 1 })
      const pixels = new Uint8Array(48 * 36 * 4)
      const reds = []
      // The old 7 m test switched the whole crown on and off over 4 cm.
      for (const y of [-55.88, -56.08, -56.12, -56.25, -56.12, -56.08, -56.15, -56, -56.3]) {
        f.y = y
        f.time += 0.1
        f.phase = f.time * 38
        const v = framing(f, 0, 1380, 960, false, false, 0, 0)
        renderer.draw(f, v, 0, !antialias)
        const p = v.project(tree.x, tree.y, tree.z + tree.h * .675)
        gl.readPixels(Math.round(p.x / 1.5) - 24, 640 - Math.round(p.y / 1.5) - 18,
          48, 36, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let red = 0
        for (let i = 0; i < pixels.length; i += 4) red += pixels[i]
        reds.push(red / (48 * 36))
        await new Promise(requestAnimationFrame)
      }
      renderer.dispose()
      result.push(reds)
    }
    return result
  })
  for (const reds of samples) {
    expect(Math.max(...reds)).toBeLessThan(120)
    expect(Math.min(...reds)).toBeGreaterThan(85)
    expect(Math.max(...reds) - Math.min(...reds)).toBeLessThan(5)
  }
})

test('the cabin stays visible through successive trees on takeoff from the south clearing', async ({ page }) => {
  test.setTimeout(150_000)
  await page.route('**/clearing-takeoff', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="360"></canvas>' }))
  await page.goto('/clearing-takeoff')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, neutral, step, dt } = await import('/src/games/chopperValley/flight.ts')
    const { behind, followRotation, framing, groundFollow, nextZoom } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = Object.assign(initialFlight(), { x: 1064, y: 56, z: 6, yaw: Math.PI / 2 })
    const follow = groundFollow()
    let rotation = behind(f.yaw), zoom = 0
    const look = { rotation: 0, tilt: 0, elevation: Math.PI / 36 }
    const pixels = new Uint8Array(26 * 26 * 4)
    const samples = []
    for (let i = 0; i <= 80; i++) {
      const pedal = Math.min(1, (Math.PI + .253 - f.yaw) * 2.25 - f.yawRate * .26)
      const collectiveTarget = Math.min(.954, .59 + (8 - f.vz) * .093)
      step(f, { ...neutral(), pedal, collectiveTarget }, 0, 1)
      rotation = followRotation(rotation, f.yaw, dt)
      zoom = nextZoom(f, zoom, dt)
      const v = framing(f, zoom, 1280, 720, false, false, rotation, 0, 0, follow, look)
      if (i % 2) continue
      renderer.draw(f, v)
      const p = v.project(f.x, f.y, f.z + 1.63)
      gl.readPixels(Math.round(p.x / 2) - 13, 360 - Math.round(p.y / 2) - 13, 26, 26, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      // Count the actual orange cabin through the handoff between
      // crowns. Allow the initial fade from a cold camera start.
      if (i >= 22) {
        let paint = 0
        for (let k = 0; k < pixels.length; k += 4)
          if (pixels[k] > 125 && pixels[k] - pixels[k+1] > 44 && pixels[k] - pixels[k+2] > 85) paint++
        samples.push({ i, paint })
      }
      await new Promise(requestAnimationFrame)
    }
    renderer.dispose()
    return samples
  })
  expect(samples).toHaveLength(30)
  expect(samples.filter(s => s.paint < 60)).toEqual([])
})

test('the right wall stays solid during a climbing turn out of Box Canyon', async ({ page }) => {
  await page.route('**/canyon-departure', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="360"></canvas>' }))
  await page.goto('/canyon-departure')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, neutral, step, dt } = await import('/src/games/chopperValley/flight.ts')
    const { behind, followRotation, framing, groundFollow, nextZoom } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = Object.assign(initialFlight(), { x: 990, y: -59, z: 5, yaw: -Math.PI / 2 })
    const follow = groundFollow()
    let rotation = behind(f.yaw), zoom = 0
    const samples = []
    // Follow the same painted planes of the right wall at both zooms.
    // A false terrain cut let the distant valley show between samples.
    const checks = [[150, 22, 600, 140], [225, 5, 520, 120], [360, 15, 580, 40], [450, 5, 460, 160]]
    const pixels = new Uint8Array(20 * 20 * 4)
    for (let i = 0; i <= 450; i++) {
      const turn = Math.PI - .425 - f.yaw
      const pedal = Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn)) * 2.25 - f.yawRate * .26))
      const forward = Math.max(0, Math.min(.58, (f.z - 20) * .12))
      const collectiveTarget = Math.min(.954, .59 + forward ** 2 * .51 + (8 - f.vz) * .093)
      step(f, { ...neutral(), forward, pedal, collectiveTarget }, 0, 1)
      rotation = followRotation(rotation, f.yaw, dt)
      zoom = nextZoom(f, zoom, dt)
      const check = checks.find(([frame]) => i === frame)
      const [, degrees, x, y] = check ?? [0, 5]
      const look = { rotation: 0, tilt: 0, elevation: degrees * Math.PI / 180 }
      const v = framing(f, zoom, 1280, 720, i === 450, false, rotation, 0, 0, follow, look)
      if (!check) continue
      renderer.draw(f, v)
      gl.readPixels(x, 360 - y - 20, 20, 20, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let seams = 0
      for (let j = 4; j < pixels.length; j += 4)
        if (j % 80 && Math.abs(pixels[j] - pixels[j - 4]) > 4) seams++
      samples.push({ i, seams, red: pixels[0] })
    }
    if (f.crash || f.z < 30) throw Error('Did not clear the canyon')
    renderer.dispose()
    return samples
  })
  expect(samples).toHaveLength(4)
  for (const s of samples) {
    expect(s.seams, JSON.stringify(s)).toBeLessThan(45)
    expect(s.red).toBeGreaterThan(40)
  }
})
