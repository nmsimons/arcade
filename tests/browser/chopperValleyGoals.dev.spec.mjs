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

test('job outlines trace the actual furniture, parcel and passenger at both pixel scales', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/goal-review', route => route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await page.goto('/goal-review')
  const shapes = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { boardGoal, startDay } = await import('/src/games/chopperValley/workingDay.ts')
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
      function check(name, f) {
        f.time = 5 // dimmest point of the pulse
        const goal = boardGoal(f) ?? jobGoal(f, jobSites()[jobSite(f)])
        const v = framing(f, 0, 1280, 768, false, false, 0.32)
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
      check('passenger', practiceSession('pickup').flight)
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
