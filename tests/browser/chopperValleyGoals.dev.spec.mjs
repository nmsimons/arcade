import { writeFile } from 'node:fs/promises'
import { test, expect } from './helpers/test.mjs'
import { installFlightClock, pauseFlight, simulateFlight } from './helpers/chopperValley.mjs'

// Read the world before WebGL discards its buffer. The separate chart,
// labels and instruments must not be able to satisfy this check.
async function sample(page, ms) {
  await simulateFlight(page, ms)
  return page.evaluate(() => {
    window.flightRendering.pending()
    const canvas = document.querySelector('.chopper-valley-world')
    const gl = canvas.getContext('webgl2')
    const pixels = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    let light = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const contrast = Math.min(pixels[i + 1], pixels[i + 2]) - pixels[i]
      if (contrast > 42) light += contrast
    }
    return light
  })
}

for (const school of [true, false]) {
  test((school ? 'the hover lesson' : 'the sling pickup') + ' pulses in the world and clears for navigation', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 500 })
    await installFlightClock(page)
    if (school) await page.addInitScript(() => {
      localStorage.setItem('chopper-valley:flight-school:v1', JSON.stringify({ completed: ['start'], current: 'hover', leg: 0 }))
    })
    await page.goto(school ? '/chopper-valley/training?start=helipad' : '/chopper-valley/blackwood?practice=tether')
    const hud = page.locator('canvas[data-flight]')
    await expect(hud).toHaveAttribute('data-pad', school ? 'Alpha' : 'Mill yard', { timeout: 15000 })
    await pauseFlight(page)
    if (!school) await page.keyboard.press('p')
    const pulses = []
    for (let i = 0; i < 4; i++) pulses.push(await sample(page, 480))
    await page.keyboard.down('c')
    const chart = await sample(page, 60)
    await expect(hud).toHaveAttribute('data-chart', 'valley')
    await page.keyboard.up('c')
    const restored = await sample(page, 60)
    await page.keyboard.press('m')
    const manual = await sample(page, 60)
    expect(Math.min(...pulses, restored)).toBeGreaterThan(Math.max(chart, manual) + 5000)
    expect(Math.max(...pulses)).toBeGreaterThan(Math.min(...pulses) * 1.15)
  })
}

test('job outlines trace furniture, parcels, helicopter doors and people at both pixel scales', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/goal-review', route => route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await page.goto('/goal-review')
  const shapes = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { boardGoal, startDay, summerMorning } = await import('/src/games/chopperValley/workingDay.ts')
    const { summerPlan } = await import('/src/games/chopperValley/summerSchedule.ts')
    const { turnoff } = await import('/src/games/chopperValley/district.ts')
    const { refuge } = await import('/src/games/chopperValley/mine.ts')
    const { worldPoint } = await import('/src/games/chopperValley/buildings/axes.ts')
    const { selectJob, jobGoal, jobSite, jobSites } = await import('/src/games/chopperValley/jobs.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const results = []
    for (const scale of [2, 4]) {
      const w = canvas.width = 1280 / scale
      const h = canvas.height = 768 / scale
      function check(name, f, rotation = .32) {
        f.time = 5 // dimmest point of the pulse
        const goal = boardGoal(f) ?? jobGoal(f, jobSites()[jobSite(f)])
        const v = framing(f, 0, 1280, 768, false, false, rotation)
        function draw(mark) {
          renderer.draw(f, v, 0, false, mark)
          const data = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
          return data
        }
        const base = draw(), image = draw(goal)
        // A marker should wrap around the model, leave its middle clear,
        // and stay confined to one subject even in a furnished room.
        let left = w, right = 0, bottom = h, top = 0, count = 0
        for (let i = 0; i < w * h; i++) {
          const j = i * 4
          if (image[j + 1] - base[j + 1] + image[j + 2] - base[j + 2] <= 30) continue
          const x = i % w, y = Math.floor(i / w)
          left = Math.min(left, x)
          right = Math.max(right, x)
          bottom = Math.min(bottom, y)
          top = Math.max(top, y)
          count++
        }
        const width = right - left + 1, height = top - bottom + 1
        results.push({ name, scale, width, height, count, fraction: count / (width * height), error: gl.getError() })
      }
      const f = startDay()
      check('chart table', f)
      function enter(x, y) {
        Object.assign(f.pilot, { x, y, z: 0.075 })
        f.rooms = cottageRooms()
        f.rooms.resume(f, 0)
      }
      enter(-18.4, 5.7)
      check('dispatch board', f)
      selectJob(f, 0)
      enter(f.kit.x, f.kit.y - 1.35)
      check('parcel', f)
      // At the delivery pad the case is inside the cabin. The nearer
      // rear slider should be outlined, even on the cached closed airframe.
      Object.assign(f.kit, { place: 'aboard', shelf: 0 })
      const pad = jobSites()[jobSite(f)]
      Object.assign(f, { x: pad.x, y: pad.y, z: pad.z, yaw: 0 })
      enter(f.x, f.y + 5)
      check('unloading door', f)
      check('passenger', practiceSession('pickup').flight)
      const morning = summerMorning(7)
      morning.number = 10
      morning.season.cabin = { stage: 'search' }
      morning.season.plan = summerPlan(morning.season, morning.number)
      const cabin = startDay(morning)
      Object.assign(cabin.pilot, worldPoint(turnoff, 1.91, -.98), { z: turnoff.z + .075 })
      cabin.rooms.resume(cabin, 0)
      check('photo tin', cabin)
      const mine = practiceSession('mine-trail').flight
      mine.mine.inside = true
      Object.assign(mine.pilot, { x: 1392, y: 28, z: 9, yaw: 0 })
      check('mine turn', mine, -Math.PI / 2)
      Object.assign(mine.pilot, { x: refuge.x, y: refuge.y + 3.55, z: refuge.z, yaw: -Math.PI / 2 })
      check('mine rescue', mine)
    }
    renderer.dispose()
    return results
  })
  for (const shape of shapes) {
    const message = JSON.stringify(shape)
    expect(shape.error, message).toBe(0)
    expect(shape.count, message).toBeGreaterThan(16)
    expect(shape.fraction, message).toBeGreaterThan(0.035)
    expect(shape.fraction, message).toBeLessThan(0.55)
    expect(Math.max(shape.width, shape.height) * shape.scale, message).toBeLessThan(250)
  }
})

test('Day 1 lights the exit, available vehicles and the Hydro porch on approach', async ({ page }, info) => {
  test.setTimeout(90_000)
  await page.route('**/relay-review', route => route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await page.goto('/relay-review')
  const frames = await page.evaluate(async review => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { startDay } = await import('/src/games/chopperValley/workingDay.ts')
    const { selectJob, jobGoal, jobSite, jobSites } = await import('/src/games/chopperValley/jobs.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { instruments } = await import('/src/games/chopperValley/hud.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const canvas = document.querySelector('canvas')
    const w = canvas.width = 640, h = canvas.height = 384
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const f = startDay()
    f.time = 6
    selectJob(f, 0)
    function pose(x, y, z, yaw) {
      Object.assign(f.pilot, { x, y, z, yaw })
      stand(f.pilot)
      f.rooms = cottageRooms()
      f.rooms.resume(f, 0)
    }
    const results = []
    function sample(name, rotation) {
      const view = framing(f, 0, 1280, 768, false, false, rotation)
      const goal = jobGoal(f, jobSites()[jobSite(f)])
      function draw(mark) {
        renderer.draw(f, view, 0, false, mark)
        const pixels = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        return pixels
      }
      const base = draw(), lit = draw(goal)
      const counts = [0, 0]
      for (let i = 0; i < lit.length; i += 4) {
        if (lit[i + 1] - base[i + 1] + lit[i + 2] - base[i + 2] > 60) counts[Number(i / 4 % w >= w / 2)]++
      }
      results.push({ name, counts, error: gl.getError(), image: review && canvas.toDataURL() })
    }
    sample('cabin', 0)
    pose(f.kit.x, f.kit.y - .65, .075, Math.PI / 2)
    f.kit.place = 'hands'
    sample('dispatch', 0)
    pose(5, 16, 0, -Math.PI / 2)
    sample('both', 0)
    f.kit.place = 'truck'
    sample('truck', 0)
    f.kit.place = 'aboard'
    sample('helicopter', 0)
    f.kit.place = 'truck'
    f.pilot.mode = 'driving'
    Object.assign(f.truck, { ready: true, blend: 1, yaw: Math.PI, c: -1, s: 0 })
    const hud = document.createElement('canvas').getContext('2d')
    hud.canvas.width = 1280
    hud.canvas.height = 768
    const labels = []
    const drawText = hud.fillText.bind(hud)
    hud.fillText = (label, x, y, width) => {
      labels.push({ label, fits: hud.measureText(label).width <= width })
      drawText(label, x, y, width)
    }
    instruments(hud, f, framing(f, 0, 1280, 768, false, false, 0), 0, '', jobSite(f))
    Object.assign(f.truck, { x: -653.5, y: 59.8 })
    Object.assign(f.pilot, { x: f.truck.x, y: f.truck.y, z: 0 })
    sample('porch', Math.PI / 2)
    renderer.dispose()
    return { results, labels }
  }, !!process.env.CHOPPER_VALLEY_REVIEW)
  expect(frames.labels).toContainEqual({ label: 'Dam works', fits: true })
  expect(frames.labels.some(({ label }) => /^\d+ m$/.test(label))).toBe(true)
  const counts = {}
  for (const { name, image, error, counts: light } of frames.results) {
    if (image) await writeFile(info.outputPath(name + '.png'), Buffer.from(image.split(',')[1], 'base64'))
    expect(error).toBe(0)
    counts[name] = light
  }
  for (const name of ['cabin', 'dispatch']) expect(counts[name][0] + counts[name][1], name).toBeGreaterThan(15)
  expect(counts.both[0]).toBeGreaterThan(100)
  expect(counts.both[1]).toBeGreaterThan(100)
  expect(counts.truck[0]).toBe(0)
  expect(counts.truck[1]).toBeGreaterThan(100)
  expect(counts.helicopter[0]).toBeGreaterThan(100)
  expect(counts.helicopter[1]).toBe(0)
  expect(counts.porch[0] + counts.porch[1]).toBeGreaterThan(4)
})
