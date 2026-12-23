import { test, expect } from './helpers/test.mjs'

// Each depth query and pixel read waits for a complete frame on software WebGL.
test.describe.configure({ timeout: 5 * 60_000 })

test('the Upper Dam shore stays fixed through the first wet step and a low swim', async ({ page }) => {
  await page.route('**/dam-shore', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="400"></canvas>' }),
  )
  await page.goto('/dam-shore')
  const check = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, neutral, step } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { support } = await import('/src/games/chopperValley/traversal.ts')
    const { framing, groundFollow } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const f = initialFlight(), p = f.pilot
    Object.assign(p, { mode: 'walking', x: -1088, y: -242, z: support(-1088, -242), yaw: Math.PI / 2, focus: 1 })
    stand(p)
    // From the bottom of the frame, follow the continuous dry sand as
    // far as its edge. This excludes the swimmer, ripples and reflection.
    function edge(x) {
      const column = new Uint8Array(180 * 4)
      gl.readPixels(x, 0, 1, 180, gl.RGBA, gl.UNSIGNED_BYTE, column)
      for (let i = 0; i < column.length; i += 4)
        if (column[i] < column[i + 1] + 12 || column[i + 1] < column[i + 2] + 20) return i / 4
      throw Error('No waterline in view')
    }
    const follow = groundFollow(), low = groundFollow(), crossing = []
    let fixed, swimming, lastPitch, maxStep = 0
    for (let i = 0; i <= 88; i++) {
      step(f, { ...neutral(), walk: { x: 0, y: 1 } })
      const v = framing(f, 0, 1280, 800, false, false, Math.PI, 0, 0, follow)
      swimming = framing(f, 0, 1280, 800, false, false, Math.PI, -.6, 0, low)
      const pitch = Math.asin(swimming.sin)
      if (lastPitch !== undefined) maxStep = Math.max(maxStep, Math.abs(pitch - lastPitch))
      lastPitch = pitch
      if (i === 24) fixed = v
      if (i === 35 || i === 36) {
        renderer.draw(f, fixed)
        crossing.push({ wet: !!p.bed, edge: edge(240) })
      }
    }
    // Tilt back down at the bank. The orange pack should be visible
    // without cutting a hole in the sand around the pilot.
    renderer.draw(f, swimming)
    const pack = new Uint8Array(40 * 40 * 4)
    gl.readPixels(300, 155, 40, 40, gl.RGBA, gl.UNSIGNED_BYTE, pack)
    let orange = 0
    for (let i = 0; i < pack.length; i += 4)
      if (pack[i] > 160 && pack[i + 1] < 155 && pack[i + 1] > pack[i + 2] + 40) orange++
    const bend = Math.abs(edge(320) - edge(210))

    // Looking along the dam, a wall and the bank can both pass in
    // front of the lens. The dry sand must still cover the lake bed.
    const bank = initialFlight(), wide = groundFollow()
    bank.time = 42
    Object.assign(bank.pilot, {
      mode: 'walking', x: -1088, y: -238.4, z: support(-1088, -238.4), yaw: -Math.PI / 2, focus: 1,
    })
    stand(bank.pilot)
    for (let k = 29; k <= 55; k++) {
      bank.time += 1 / 60
      renderer.draw(bank, framing(bank, 0, 1280, 800, true, false, k * Math.PI / 72, -.6, 0, wide))
    }
    const sand = new Uint8Array(117 * 45 * 4)
    gl.readPixels(126, 85, 117, 45, gl.RGBA, gl.UNSIGNED_BYTE, sand)
    let drySand = 0
    for (let i = 0; i < sand.length; i += 4)
      if (sand[i] > sand[i + 2] + 50) drySand++
    renderer.dispose()
    return { crossing, orange, bend, drySand, maxStep, mode: p.travel.mode, error: gl.getError() }
  })
  const [dry, wet] = check.crossing
  expect([dry.wet, wet.wet]).toEqual([false, true])
  expect(dry.edge).toBeGreaterThan(60)
  expect(Math.abs(dry.edge - wet.edge)).toBeLessThanOrEqual(1)
  expect(check.mode).toBe('swim')
  expect(check.orange).toBeGreaterThan(32)
  expect(check.bend).toBeLessThan(3)
  expect(check.drySand).toBeGreaterThan(3900)
  expect(check.maxStep).toBeLessThan(Math.PI / 360)
  expect(check.error).toBe(0)
})

test('the dam, tunnel and canyon stay closed through an orbit without hiding the subject', async ({ page }) => {
  await page.route('**/ridge-orbit', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="640" height="400"></canvas>' }),
  )
  await page.goto('/ridge-orbit')
  const faults = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { support } = await import('/src/games/chopperValley/traversal.ts')
    const { terrainHeight } = await import('/src/games/chopperValley/relief.ts')
    const { framing, groundFollow } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const { width, height } = canvas
    const pixels = new Uint8Array(width * height * 4)
    const faults = []
    function check(v, target, driving, frame, walking = false) {
      const { x, y, z } = target
      const p = v.project(x, y, z + (walking ? 1.52 : driving ? 1.15 : 1.6))
      const radius = v.zoom / 2 * (walking ? .41 : driving ? 1.06 : 1.35)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let sky = 0, paint = 0, grass = 0
      for (let k = 0; k < pixels.length; k += 4) {
        const r = pixels[k], g = pixels[k + 1], b = pixels[k + 2]
        const row = height - 1 - Math.floor(k / 4 / width)
        // Holes through the ground show the horizon clear colour, even
        // with the entire lower half looking steeply into the mountain.
        if (g > r + 5 && g > b + 20) grass++
        if (row > height / 2 && Math.abs(r - 201) + Math.abs(g - 216) + Math.abs(b - 214) < 3) sky++
        if (Math.abs((k / 4) % width - p.x / 2) < radius && Math.abs(row - p.y / 2) < radius * 1.4 &&
          r > 86 && r > g * (driving ? 1.68 : 1.53) && r > b * 1.55) paint++
      }
      if (sky > 4 || paint < (walking ? 4 : driving ? 60 : 15)) faults.push({ x, y, frame, sky, paint })
      return grass
    }
    // On foot, clear the lining without pitching over the mountain.
    // The wide lens can be inside the hillside when looking out.
    for (const [y, wide, frame, tilt] of [
      [631, true, 6, 0], [631, true, 18, -.6], [642, false, 0, -.6], [642, false, 33, -.6],
      [642, true, 0, -.6], [642, true, 0, 1],
      [649, true, 32, -.6], [649, false, 49, -.6], [649, false, 0, 1], [649, false, 72, .42],
    ]) {
      const f = initialFlight(), p = f.pilot
      Object.assign(p, { mode: 'walking', x: 32, y, z: support(32, y), focus: 1, yaw: -Math.PI / 2 })
      stand(p)
      // Swing onto the crest at play speed. The follow camera anticipates
      // the hill, so a still frame here would miss the overhanging trees.
      const follow = y === 631 && frame === 18 ? groundFollow() : undefined
      if (follow) for (let i = 0; i < frame; i++) {
        f.time += 1 / 60
        framing(f, 0, 1280, 800, wide, false, i * Math.PI / 72, tilt, 0, follow)
      }
      f.time += 1 / 60
      const v = framing(f, 0, 1280, 800, wide, false, frame * Math.PI / 72, tilt, 0, follow)
      if (frame === 0 && tilt < 0 && v.sin > .16) faults.push({ y, frame, pitch: Math.asin(v.sin) })
      renderer.draw(f, v)
      const grass = check(v, p, false, frame, true)
      // The trees on the crest should still have solid ground under them.
      if (y === 631 && frame === 18 && grass < 180_000) faults.push({ y, frame, grass })
      // From the side the retaining wall must not replace the far hill.
      // From above, the opening should leave the surrounding grass intact.
      if (y === 642 && frame === 33 && grass < 50_000) faults.push({ y, frame, grass })
      if (y === 642 && tilt === 1 && grass < 130_000) faults.push({ y, frame, grass })
    }
    // One corner inside the rock, a full bank across the lens and a
    // sideways look through the tunnel lining all need different treatment.
    for (const [x, y, pace, frames] of [
      [-694, 26, 0, [90, 110, 113]],
      [32, 632, 2, [113, 118, 122, 125]],
      [32, 642, 3, [35, 36, 62, 82, 110]],
    ]) {
      const f = initialFlight(), z = terrainHeight(x, y), yaw = Math.PI / 2
      Object.assign(f.truck, { x, y, z, c: 0, s: 1, yaw, ready: true, blend: 1, speed: pace, pace, lead: pace })
      Object.assign(f.pilot, { mode: 'driving', x, y, z, focus: 1, yaw })
      for (const frame of frames) {
        f.time = 42 + frame / 60
        const v = framing(f, 0, 1280, 800, true, false, frame * Math.PI / 72, 0)
        renderer.draw(f, v)
        check(v, f.truck, true, frame)
      }
    }
    // Sweep across the pines at play speed, then skim both lower corners
    // of a ridge with a clear cabin sightline.
    for (const [x, y, agl, speed, degrees, start, frames] of [
      [757, -5, 12, 15, 5, -1.24, Array.from({ length: 28 }, (_, i) => 169 + i)],
      [690, -415, 45, 30, 35, 0, [17, 37, 94]],
    ]) {
      const f = initialFlight(), follow = groundFollow()
      const look = { elevation: degrees * Math.PI / 180, rotation: 0, tilt: 0 }
      Object.assign(f, { x, y, z: f.ground(x, y) + agl, grounded: false, pitch: .49, phase: .92, rpm: 1 })
      for (const frame of frames) {
        const a = start + frame * Math.PI / 120
        Object.assign(f, { time: 42 + frame / 60, yaw: -a - Math.PI / 2, vx: -speed * Math.sin(a), vy: -speed * Math.cos(a) })
        const v = framing(f, 1.4, 1280, 800, false, false, a, 0, 0, follow, look)
        renderer.draw(f, v)
        if (frame < 169 || frame >= 181) check(v, f, false, frame)
      }
    }
    renderer.dispose()
    if (gl.getError()) throw Error('WebGL error in ridge orbit')
    return faults
  })
  expect(faults).toEqual([])
})

test('full cover fades the whole fire engine or hotel while a low truck stays solid', async ({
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
      const a = new Uint8Array(240 * 96 * 4)
      gl.readPixels(165, 128, 240, 96, gl.RGBA, gl.UNSIGNED_BYTE, a)
      return a
    }
    function difference(visible, empty) {
      let body = 0,
        contrast = 0,
        left = 0, right = 0
      for (let i = 0; i < visible.length; i += 4) {
        const col = (i / 4) % 240 - 120,
          row = Math.floor(i / 960)
        const delta =
          Math.abs(visible[i] - empty[i]) +
          Math.abs(visible[i + 1] - empty[i + 1]) +
          Math.abs(visible[i + 2] - empty[i + 2])
        if (delta <= 30) continue
        if (Math.abs(col) < 14 && Math.abs(row - 48) < 29) {
          body++
          contrast += delta
        } else if (col < -65) left++
        else if (col > 65) right++
      }
      return { body, contrast, left, right }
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
    expect(start.body).toBeLessThan(10)
    expect(start.left + start.right).toBeLessThan(24)
    expect(full.body).toBeGreaterThan(110)
    expect(full.contrast).toBeGreaterThan(start.contrast)
    // Both ends of the vehicle, well beyond the width of the pilot.
    expect(full.left).toBeGreaterThan(600)
    expect(full.right).toBeGreaterThan(600)
  }
  for (const shot of checks[2]) {
    expect(shot.body).toBeGreaterThan(20)
    expect(shot.left + shot.right).toBeLessThan(24)
  }
})

test('walking fades only the objects blocking the pilot, including overlapping walls', async ({ page }) => {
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
    const { airfield } = await import('/src/games/chopperValley/airfield.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    // Isolate size and depth using the same opaque mesh in every lane.
    // Compare a sliver at the very top of the helmet with a useful
    // view of the head over a wall 20 cm lower. The eye now sits
    // 10.4 m from the walker. Keep the screen 58% along the ray.
    const lanes = [
      [-40, 20, 6, 24],
      [-16, 20, 2.3, 24],
      [8, 0.8, 6, 24],
      [32, 20, 6, 3.42],
      [56, 20, 6, 3.22],
    ]
    const region = {
      ...airfield,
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
        // Resolve the asynchronous depth test on the same game tick.
        for (let i = 0; i < 2; i++) {
          renderer.draw(f, view)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sync)
          await new Promise(requestAnimationFrame)
        }
        renderer.draw(f, view)
        const a = new Uint8Array(180 * 80 * 4)
        gl.readPixels(195, 86, 180, 80, gl.RGBA, gl.UNSIGNED_BYTE, a)
        return a
      }
      for (const time of [0, 0.18, 0.4, 3.2]) frames.push(await sample(v, time))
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
          if (dx > 69) sides += delta
        }
        return { pilot, nearby, sides }
      }))
    }
    renderer.dispose()
    return checks
  })
  const [blocked, beside, post, sliver, head] = samples
  for (const [half, full, later] of [blocked, beside, post, sliver]) {
    expect(full.pilot).toBeGreaterThan(100)
    expect(half.pilot).toBeGreaterThan(0)
    expect(later.sides).toBe(full.sides)
  }
  for (const [half, full] of [blocked, beside, sliver]) {
    expect(full.sides).toBeGreaterThan(100000)
    expect(half.sides / full.sides).toBeGreaterThan(0.35)
    expect(half.sides / full.sides).toBeLessThan(0.65)
  }
  for (const shot of post) expect(shot.sides).toBeLessThan(1500)
  expect(blocked[3].nearby).toBe(0)
  expect(blocked[3].sides).toBe(0)
  for (const shot of head) {
    expect(shot.nearby).toBe(0)
    expect(shot.sides).toBe(0)
  }
})

test('a hidden walker fades the cabin and passenger together, leaving blades and pedestrians solid', async ({ page }) => {
  await page.route('**/cabin-cover', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="720" height="410"></canvas>' }),
  )
  await page.goto('/cabin-cover')
  const checks = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    async function pair(passenger, pedestrian, phase) {
      const f = initialFlight()
      Object.assign(f, { rpm: 0, phase })
      Object.assign(f.pilot, { x: -2, y: 0, z: 0, yaw: 0.45, mode: 'walking', focus: 1 })
      stand(f.pilot)
      const person = f.staff.shift()
      if (passenger) f.rider = { mode: 'riding', truck: false, person, clock: 0, side: 1, ground: 0 }
      if (pedestrian) {
        Object.assign(person, { x: 1.6, y: -1, z: 0, trip: undefined, floor: () => 0, tread: undefined })
        stand(person)
        f.staff.push(person)
      }
      const v = framing(f, 0, 1140, 650, false, false, Math.PI / 2, -0.35)
      const shots = []
      for (const time of [0, 0.4, 0.5, 0.6]) {
        f.time = time
        renderer.draw(f, v)
        const a = new Uint8Array(300 * 180 * 4)
        gl.readPixels(210, 115, 300, 180, gl.RGBA, gl.UNSIGNED_BYTE, a)
        if (time === 0 || time === 0.6) shots.push(a)
        await new Promise(requestAnimationFrame)
      }
      return shots
    }
    const base = await pair(false, false, 0)
    // Isolate each person's contribution by rendering the same view
    // with and without them, before and after the fade has settled.
    function contrast(pair, left, right, bottom, top) {
      return pair.map((pixels, frame) => {
        let total = 0
        for (let y = bottom; y < top; y++) for (let x = left; x < right; x++) {
          const i = (y * 300 + x) * 4
          for (let k = i; k < i + 3; k++) total += Math.abs(pixels[k] - base[frame][k])
        }
        return total
      })
    }
    const rider = contrast(await pair(true, false, 0), 50, 124, 33, 83)
    // Count opaque pixels over the changing background. Their actual
    // colour must stay fixed even when the contrast behind them changes.
    const worker = await pair(false, true, 0)
    let solid = 0
    for (let i = 0; i < worker[0].length; i += 4) {
      if (Math.abs(base[0][i] - base[1][i]) < 40) continue
      if (Math.abs(worker[0][i] - base[0][i]) < 40) continue
      if (Math.abs(worker[0][i] - worker[1][i]) < 3) solid++
    }
    const blades = contrast(await pair(false, false, 0.6), 0, 300, 140, 180)
    renderer.dispose()
    return { rider, solid, blades }
  })
  expect(checks.solid).toBeGreaterThan(70)
  expect(checks.rider[0]).toBeGreaterThan(1000)
  expect(checks.rider[1] / checks.rider[0]).toBeGreaterThan(0.12)
  expect(checks.rider[1] / checks.rider[0]).toBeLessThan(0.28)
  expect(checks.blades[0]).toBeGreaterThan(1000)
  expect(checks.blades[1] / checks.blades[0]).toBeGreaterThan(0.9)
})

test('a visible head under rotor wash and a clear upper cabin keep the foreground solid', async ({ page }) => {
  await page.route('**/rotor-view', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="480" height="274"></canvas>' }))
  await page.goto('/rotor-view')
  const views = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    async function changes(x, y, angle, walking = false) {
      const f = initialFlight()
      const yaw = -Math.PI / 2 - angle
      if (walking) {
        Object.assign(f.pilot, { x, y, yaw, mode: 'walking', focus: 1 })
        stand(f.pilot)
      } else Object.assign(f, { x, y, yaw })
      const v = framing(f, 0, 960, 548, false, false, angle, walking ? .2 : 0, 0, undefined,
        walking ? undefined : { rotation: 0, tilt: 0, elevation: Math.PI / 10 })
      const pixels = new Uint8Array(160 * 100 * 4)
      const before = new Uint8Array(pixels.length)
      for (const time of [0, .1, .4, .6]) {
        f.time = time
        renderer.draw(f, v)
        gl.readPixels(160, 87, 160, 100, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        if (!time) before.set(pixels)
        await new Promise(requestAnimationFrame)
      }
      let changed = 0
      for (let i = 0; i < pixels.length; i += 4)
        if (Math.abs(pixels[i] - before[i]) > 25) changed++
      return changed
    }
    // Hold blade phase fixed. Only its transparent sweep crosses the
    // exposed helmet. The orange cabin behind it must stay solid.
    const pilot = await changes(2, 0, 7 * Math.PI / 4, true)
    const silo = await changes(18, 111, 3 * Math.PI / 4)
    // At East field the cabin is almost lost behind the water tower.
    const tower = await changes(93, 22, Math.PI / 8)
    renderer.dispose()
    return { pilot, silo, tower }
  })
  expect(views.pilot, JSON.stringify(views)).toBeLessThan(100)
  expect(views.silo, JSON.stringify(views)).toBeLessThan(100)
  expect(views.tower, JSON.stringify(views)).toBeGreaterThan(500)
})

test('the hospital seen from behind hides its cutaway until the pilot crosses the sill', async ({ page }) => {
  await page.route('**/hospital-sill', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="570" height="340"></canvas>' }))
  await page.goto('/hospital-sill')
  const counts = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { riverside } = await import('/src/games/chopperValley/district.ts')
    const { worldPoint } = await import('/src/games/chopperValley/buildings/axes.ts')
    const { walkAt } = await import('/src/games/chopperValley/buildings/walking.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const lot = riverside.surgery.lot
    const door = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y > 0)
    const f = initialFlight(), p = f.pilot
    f.rooms = cottageRooms()
    const pixels = new Uint8Array(570 * 340 * 4)
    const result = []
    // Look out from behind the building so the whole facade must fade.
    // Paint the prepared room magenta to catch even a partial reveal.
    for (const outside of [.4, .02, -.24, -.8, -.24, .02, .4]) {
      Object.assign(p, worldPoint(lot, door.x, door.y + outside),
        { mode: 'walking', focus: 1, yaw: lot.turn - Math.PI / 2, z: lot.z })
      stand(p)
      f.rooms.update(f, .1)
      const { data } = f.rooms.cut.mesh
      for (let i = 3; i < data.length; i += 5) data[i] = 0xff00ff
      const frames = [.05, .1, .35, .1]
      for (const [index, delta] of frames.entries()) {
        f.time += delta
        const v = framing(f, 0, 1140, 680, false, false, Math.PI - lot.turn, -.13)
        renderer.draw(f, v)
        if (index === frames.length - 1) gl.readPixels(0, 0, 570, 340, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        await new Promise(requestAnimationFrame)
      }
      let count = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 85 && pixels[i + 2] > 85 && pixels[i + 1] < 48) count++
      }
      result.push(count)
    }
    renderer.dispose()
    return result
  })
  for (const i of [0, 1, 5, 6]) expect(counts[i], JSON.stringify(counts)).toBe(0)
  expect(counts[3]).toBeGreaterThan(5000)
  for (const i of [2, 4]) expect(counts[i]).toBeLessThan(counts[3])
})

test('awnings on opposite sides of the street fade with their buildings on both sides of the sill', async ({ page }) => {
  await page.route('**/awning-review', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="480" height="288"></canvas>' }))
  await page.goto('/awning-review')
  const results = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { cottageRooms, lots } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { walkAt } = await import('/src/games/chopperValley/buildings/walking.ts')
    const { worldPoint, worldVector } = await import('/src/games/chopperValley/buildings/axes.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { airport } = await import('/src/games/chopperValley/airport.ts')
    const { readyRoom } = await import('/src/games/chopperValley/airfield.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const pixels = new Uint8Array(480 * 288 * 4)
    const cases = []
    for (const [region, lot, side] of [
      [undefined, lots.find(l => l.id === 'cottage' && !l.turn), 1],
      [undefined, lots.find(l => l.id === 'hotel'), 1],
      [airport, readyRoom, 1],
    ]) {
      const renderer = createRenderer(gl, region)
      const f = initialFlight(region), p = f.pilot
      f.rooms ??= cottageRooms()
      const d = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y * side > 0)
      const dir = worldVector(lot, 0, side)
      const rotation = Math.atan2(dir.x, dir.y) + Math.PI + .2
      const counts = []
      function sample(view) {
        renderer.draw(f, view)
        gl.readPixels(0, 0, 480, 288, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let solid = 0
        for (let i = 0; i < pixels.length; i += 4) {
          if (Math.min(pixels[i], pixels[i + 2]) - pixels[i + 1] > 70) solid++
        }
        counts.push(solid)
      }
      for (const outside of [.1, -.18, .1]) {
        Object.assign(p, worldPoint(lot, d.x, d.y + side * outside), {
          mode: 'walking', focus: 1, yaw: Math.atan2(-dir.y, -dir.x), z: lot.z,
        })
        stand(p)
        f.rooms.update(f, .1)
        // From behind, the roof blocks the pilot but the awning itself
        // misses both sightlines. Mark it to detect any solid remnant.
        const { canopies, mesh } = f.rooms.openings.get(lot).entrance
        const cover = side > 0 ? canopies.front : canopies.rear
        for (let i = cover.first * 5 + 3; i < cover.end * 5; i += 5) mesh.data[i] = 0xff00ff
        // A tall roof can completely hide its rear cover. Check the
        // marker from the street before looking through the building.
        if (!counts.length) sample(framing(f, 0, 960, 576, false, false, rotation - Math.PI, -.3))
        const view = framing(f, 0, 960, 576, false, false, rotation)
        for (const delta of [.05, .1, .35, .1]) {
          f.time += delta
          sample(view)
          await new Promise(requestAnimationFrame)
        }
      }
      cases.push({ id: lot.id, counts, error: gl.getError() })
      renderer.dispose()
    }
    return cases
  })
  for (const { id, counts, error } of results) {
    expect(error, id).toBe(0)
    expect(counts[0], id).toBeGreaterThan(100)
    for (const faded of counts.slice(4)) expect(faded, id + ' ' + counts).toBeLessThan(20)
  }
})

test('night lighting follows the last worker through the mill windows, doorway, cutaway and Look', async ({ page }) => {
  await page.route('**/mill-lighting', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="400" height="250"></canvas>' }))
  await page.goto('/mill-lighting')
  const readings = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { startFreeNight } = await import('/src/games/chopperValley/dailyLife.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { millDoor, operatorSpot } = await import('/src/games/chopperValley/millStation.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { eyeView, framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false })
    const renderer = createRenderer(gl, undefined, true)
    const f = initialFlight(), p = f.pilot
    const leon = f.staff.find(a => a.profile.id === 'leon')
    const work = leon.trip
    startFreeNight(f)
    const home = leon.trip
    f.rooms = cottageRooms()
    const pixels = new Uint8Array(400 * 250 * 4)
    // Change only the scheduled occupant. Reuse the same buffers and
    // view so a cached building leaving its lights on will fail too.
    function compare(look) {
      const view = look ? eyeView(f, { rotation: 0, tilt: .16, blend: 1 }, 400, 250)
        : framing(f, 0, 400, 250, false, false, 0)
      return [home, work, home].map(trip => {
        leon.trip = trip
        renderer.draw(f, { ...view, radius: 48 }, 0, true)
        gl.readPixels(0, 0, 400, 250, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let warm = 0
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] > 68 && pixels[i] > pixels[i + 2] + 25) warm++
        return warm
      })
    }
    Object.assign(p, millDoor, { mode: 'walking', focus: 1, y: millDoor.y + 11, yaw: -Math.PI / 2 })
    stand(p)
    f.rooms.resume(f, 0)
    const street = compare(false)
    p.y = millDoor.y + .42
    stand(p)
    p.vy = -1.6
    for (let i = 0; i < 65; i++) f.rooms.update(f, 1 / 60)
    if (!f.rooms.open) throw Error('Mill door did not open')
    const doorway = compare(true)
    Object.assign(p, operatorSpot, { z: millDoor.z + .075 })
    stand(p)
    f.rooms.resume(f, 0)
    const cutaway = compare(false), look = compare(true)
    renderer.dispose()
    return { street, doorway, cutaway, look }
  })
  for (const [view, [empty, working, closed]] of Object.entries(readings)) {
    expect(working, view).toBeGreaterThan(empty + 500)
    expect(closed, view).toBeLessThan(empty + 50)
  }
})

test('street and follow cameras see the room through open doors on the way in and out', async ({ page }) => {
  await page.route('**/open-entrance', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="480" height="288"></canvas>' }))
  await page.goto('/open-entrance')
  const views = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { mainStreet, riverside } = await import('/src/games/chopperValley/district.ts')
    const { walkAt } = await import('/src/games/chopperValley/buildings/walking.ts')
    const { indoorLight } = await import('/src/games/chopperValley/buildings/windowLights.ts')
    const { worldPoint, worldVector } = await import('/src/games/chopperValley/buildings/axes.ts')
    const { eyeView, framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl)
    const pixels = new Uint8Array(480 * 288 * 4)
    const results = []
    for (const [building, side] of [
      [riverside.surgery, 1], [riverside.surgery, -1], [mainStreet.hotel, 1],
      [mainStreet.station, 1], [mainStreet.bakery, 1],
    ]) {
      const { lot } = building
      const d = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y * side > 0)
      const dir = worldVector(lot, 0, side)
      const rotation = Math.atan2(dir.x, dir.y)
      const f = initialFlight(), p = f.pilot
      f.rooms = cottageRooms()
      function sample(distance, speed, follow = false) {
        Object.assign(p, worldPoint(lot, d.x, d.y + side * distance),
          { mode: 'walking', focus: 1, z: lot.z, yaw: -Math.PI / 2 - rotation })
        stand(p)
        p.vx = speed * dir.x
        p.vy = speed * dir.y
        // The fire hall shutter takes nearly a second to close.
        for (let i = 0; i < 60; i++) f.rooms.update(f, 1 / 60)
        // Make only the room behind the actual wall magenta. A generic
        // inset or a second closed panel must not obscure those pixels.
        const data = f.rooms.openings.get(lot)?.entrance.mesh.data
        if (data) for (let i = 3; i < data.length; i += 5) {
          if (data[i + 1] >= 8 + indoorLight && data[i + 1] < 8 + indoorLight + 1 / 8) data[i] = 0xff00ff
        }
        const eye = follow ? framing(f, 0, 480, 288, false, false, rotation)
          : eyeView(f, { rotation, tilt: .16, blend: 1 }, 480, 288)
        renderer.draw(f, { ...eye, radius: 44 }, 0, true)
        gl.readPixels(0, 0, 480, 288, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let count = 0
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] > 85 && pixels[i + 2] > 85 && pixels[i + 1] < 48) count++
        }
        return count
      }
      const closed = sample(1.2, 0), entering = sample(1.2, -1)
      const approach = sample(1.2, -1, true)
      sample(-.36, -1)
      const exiting = sample(.72, 1), leaving = sample(.72, 1, true), shut = sample(3.6, 1)
      results.push({ name: building.use + ' ' + side, closed, entering, exiting, approach, leaving, shut })
    }
    renderer.dispose()
    return results
  })
  for (const { name, closed, entering, exiting, approach, leaving, shut } of views) {
    expect(closed, name).toBe(0)
    expect(entering, name).toBeGreaterThan(1000)
    expect(exiting, name).toBeGreaterThan(1000)
    expect(approach, name).toBeGreaterThan(40)
    expect(leaving, name).toBeGreaterThan(40)
    expect(shut, name).toBe(0)
  }
})
