import { test, expect } from './helpers/test.mjs'

test('Chopper Valley opens from the arcade and offers a separate scale review', async ({ page }) => {
  await page.goto('/')
  const game = page.getByRole('link', { name: 'Chopper Valley' })
  await expect(game).toHaveAttribute('href', '/chopper-valley')
  await game.click()
  await expect(page).toHaveURL(/\/chopper-valley$/)
  await page.getByRole('link', { name: 'Start flight' }).click()
  await expect(page.getByLabel('Chopper Valley free flight')).toHaveAttribute('data-flight', 'landed')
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
  await page.clock.install()
  await page.goto('/dev/chopper-valley/?inside#chalet')
  const status = page.locator('#status')
  await expect(status).toHaveAttribute('data-location', 'Outside')
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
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
