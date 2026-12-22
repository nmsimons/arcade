import { installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'
import { test, expect } from './helpers/test.mjs'

test('Chopper Valley opens by direct link and offers a separate scale review', async ({ page }) => {
  test.setTimeout(60000)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Bring a Controller', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chopper Valley', exact: true })).toBeVisible()
  await expect(page.getByText(/Dish Jam/i)).toHaveCount(0)
  await expect(page.locator('a[href^="/dish-jam"]')).toHaveCount(0)
  await page.goto('/chopper-valley')
  await expect(page).toHaveURL(/\/chopper-valley$/)
  await page.getByRole('link', { name: 'Free flight' }).click()
  await page.getByRole('link', { name: 'Start flight' }).click()
  await expect(page.getByLabel('Chopper Valley free flight')).toHaveAttribute('data-flight', 'landed', { timeout: 15000 })
  await page.goto('/dev/chopper-valley/#hangar')
  await expect(page.locator('h1')).toHaveText('Riverside hangar')
  await expect(page.locator('footer')).toContainText('Helicopter')
  await expect(page.locator('dl')).toContainText('14 × 5 m')
  await page.getByRole('button', { name: 'Front', exact: true }).click()
  await page.getByLabel('Keep scale').check()
  const scale = await page.locator('#ruler').evaluate((el) => el.style.width)
  await page.getByRole('searchbox').fill('stock barn')
  await page.locator('nav button').click()
  await expect(page.locator('footer')).toContainText('Cow')
  expect(await page.locator('#ruler').evaluate((el) => el.style.width)).toBe(scale)
  await page.getByRole('combobox').selectOption('Pilot')
  await expect(page.locator('footer')).toContainText('Pilot')
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await expect(page.locator('#plan')).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/dev/chopper-valley/#depot')
  await expect(page.locator('h1')).toHaveText('Coach depot')
})

test('walk through the chalet, climb to a bedroom and let the crew enter independently', async ({ page }) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 820, height: 520 })
  await installFlightClock(page)
  await page.goto('/dev/chopper-valley/?inside#chalet')
  const status = page.locator('#status')
  await expect(status).toHaveAttribute('data-location', 'Outside', { timeout: 15000 })
  await pauseFlight(page)
  const walk = async (steps) => {
    for (let i = 0; i < steps; i++) await page.clock.fastForward(75)
  }
  await page.keyboard.down('w')
  await walk(15)
  await page.keyboard.up('w')
  await expect(status).toHaveAttribute('data-location', 'Hallway')
  await page.locator('#names').check()
  await expect(page.locator('#labels button')).toHaveCount(3)
  await page.locator('#tour').click()
  await page.locator('#goal').selectOption({ label: '2 · Main bedroom' })
  await walk(185)
  await expect(status).toHaveAttribute('data-level', '1')
  await expect(status).toHaveAttribute('data-location', 'Main bedroom')
  await expect(status).not.toHaveAttribute('data-crew', 'Outside')
  await page.locator('#goal').selectOption({ label: '1 · Front exit' })
  await walk(185)
  await expect(status).toHaveAttribute('data-location', 'Outside')
  await page.locator('#cut').uncheck()
  await page.locator('#inside').click()
  await expect(status).toBeHidden()
  await expect(page.locator('#inside')).toHaveText('Interior')
})

test('the hospital doorway blends the roof and room shadows without a flash at the sill', async ({ page }) => {
  await page.route('**/threshold-review', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="451" height="271"></canvas>' }))
  await page.goto('/threshold-review')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { survey, grove, tileSize } = await import('/src/games/chopperValley/wattle/survey.ts')
    const { tile } = await import('/src/games/chopperValley/wattle/scenery.ts')
    const { rooms } = await import('/src/games/chopperValley/wattle/rooms.ts')
    const { lots } = await import('/src/games/chopperValley/wattle/plan.ts')
    const { walkAt } = await import('/src/games/chopperValley/buildings/walking.ts')
    const { worldPoint, worldVector } = await import('/src/games/chopperValley/buildings/axes.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const region = { ...survey, tileSize, tile, rooms, grove }
    const renderer = createRenderer(gl, region)
    const lot = lots.find(l => l.id === 'hospital')
    const d = walkAt(lot)(0).floor.doors.find(d => d.outside && d.y > 0)
    const dir = worldVector(lot, 0, 1)
    const f = initialFlight(region), p = f.pilot
    function position(distance, dt = 0) {
      Object.assign(p, worldPoint(lot, d.x, d.y + distance), {
        mode: 'walking', focus: 1, yaw: Math.atan2(-dir.y, -dir.x), z: lot.z,
      })
      stand(p)
      f.rooms.update(f, dt)
    }
    position(.002, .3)
    const view = framing(f, 0, 902, 542, false, false, Math.atan2(dir.x, dir.y) + Math.PI + .2)
    function sample() {
      renderer.draw(f, view)
      const pixels = new Uint8Array(451 * 271 * 4)
      gl.readPixels(0, 0, 451, 271, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    // Settle the foreground fade, then freeze the camera and clock.
    for (const delta of [.05, .1, .35, .1]) {
      f.time += delta
      sample()
      await new Promise(requestAnimationFrame)
    }
    const outside = sample()
    position(-.002)
    const inside = sample()
    position(-.275)
    const weight = f.rooms.interior
    const mixed = sample()
    f.rooms.interior = 0
    const street = sample()
    f.rooms.interior = 1
    const room = sample()
    // Re-enter this same frame after the exterior has been completely
    // absent. The roof must already be faded on the first frame back.
    f.rooms.enclosed = 1
    sample()
    f.rooms.enclosed = 0
    f.rooms.interior = weight
    const exiting = sample()
    let step = 0, change = 0, error = 0, reversal = 0
    for (let i = 0; i < mixed.length; i++) {
      step += Math.abs(outside[i] - inside[i])
      change += Math.abs(street[i] - room[i])
      error += Math.abs(mixed[i] - street[i] * (1 - weight) - room[i] * weight)
      reversal += Math.abs(mixed[i] - exiting[i])
    }
    renderer.dispose()
    return { weight, step: step / mixed.length, change: change / mixed.length,
      error: error / mixed.length, reversal: reversal / mixed.length, glError: gl.getError() }
  })
  expect(result.glError).toBe(0)
  expect(result.step).toBeLessThan(1)
  expect(result.weight).toBeCloseTo(.5)
  expect(result.change).toBeGreaterThan(10)
  expect(result.error).toBeLessThan(1)
  expect(result.reversal).toBeLessThan(1)
})

test('Wattle stairs blend the two lit floors once, including after a resize', async ({ page }) => {
  await page.route('**/stairs-review', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="451" height="271"></canvas>' }),
  )
  await page.goto('/stairs-review')
  const frames = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight, step, neutral } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { survey, grove, tileSize } = await import('/src/games/chopperValley/wattle/survey.ts')
    const { tile } = await import('/src/games/chopperValley/wattle/scenery.ts')
    const { rooms } = await import('/src/games/chopperValley/wattle/rooms.ts')
    const { lots } = await import('/src/games/chopperValley/wattle/plan.ts')
    const { floorPlan } = await import('/src/games/chopperValley/buildings/interiors.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const region = { ...survey, tileSize, tile, rooms, grove }
    const renderer = createRenderer(gl, region)
    const lot = lots.findLast((l) => l.id === 'chalet' && !l.turn)
    const { stair } = floorPlan(lot.id)
    const f = initialFlight(region)
    Object.assign(f.pilot, {
      mode: 'walking', focus: 1, yaw: -Math.PI / 2,
      x: lot.x + stair.x, y: lot.y + stair.d / 2 + 0.62, z: lot.z + 0.075,
    })
    stand(f.pilot)
    for (let i = 0; i < 240 && !(f.rooms.cut?.landing?.opacity >= 0.5); i++)
      step(f, { ...neutral(), walk: { x: 0, y: -0.6 } })
    const view = framing(f, 0, 901, 541, false, false, 0.36)
    const { landing } = f.rooms.cut
    const weight = landing.opacity
    function sample(opacity, reduced) {
      landing.opacity = opacity
      renderer.draw(f, view, 0, reduced)
      const pixels = new Uint8Array(canvas.width * canvas.height * 4)
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    const checks = []
    for (const reduced of [false, true]) {
      if (reduced) {
        canvas.width = 301
        canvas.height = 181
      }
      const mixed = sample(weight, reduced)
      const below = sample(0, reduced)
      const above = sample(1, reduced)
      let changed = 0, error = 0
      for (let i = 0; i < mixed.length; i += 4) {
        if (Math.abs(above[i] - below[i]) < 40) continue
        changed++
        error += Math.abs(mixed[i] - (below[i] * (1 - weight) + above[i] * weight))
      }
      checks.push({ changed, mean: error / changed, glError: gl.getError() })
    }
    renderer.dispose()
    return checks
  })
  for (const frame of frames) {
    expect(frame.glError).toBe(0)
    expect(frame.changed).toBeGreaterThan(1000)
    expect(frame.mean).toBeLessThan(2)
  }
})
