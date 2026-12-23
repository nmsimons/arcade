import { test, expect } from './helpers/test.mjs'
import { advanceSimulation } from './helpers/simulation.mjs'
import { resolutionKey } from '../../src/games/urbanFire/crossing/resolution.ts'

const saveKey = 'urban-fire:crossing:v1'
const button = (page, name) => page.getByRole('button', { name, exact: true })

test('The Crossing renders the region, drives to the hospital, pauses on the map and resumes a checkpoint', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 800, height: 500 })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  // The virtual clock hides slow software rendering from Auto. Use the
  // smaller 3D buffer and keep the HUD at its native resolution.
  await page.addInitScript((key) => localStorage.setItem(key, 'Performance'), resolutionKey)
  await page.addInitScript(() => {
    window.terrainDraws = 0
    const draw = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      window.terrainDraws++
      return draw.apply(this, args)
    }
  })
  await page.goto('/urban-fire')
  await button(page, 'The Crossing').click()
  await expect(button(page, 'Start operation')).toBeFocused()
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.keyboard.press('Enter')
  await page.clock.runFor(80)
  expect(await page.evaluate(() => window.terrainDraws)).toBeGreaterThan(2)
  // The player mesh lives in WebGL. With no damage or shots, the center
  // of the transparent effects layer is free of sights and aim markers.
  const centerClear = await page.getByRole('img', { name: 'The Crossing battlefield' }).evaluate((c) => {
    const pixels = c.getContext('2d').getImageData(c.width / 2 - 35, c.height / 2 - 35, 70, 90).data
    return pixels.every((value) => value === 0)
  })
  expect(centerClear).toBe(true)
  await page.keyboard.down('w')
  await advanceSimulation(page, 1500)
  await page.keyboard.press('m')
  const map = page.getByRole('img', { name: 'South River tactical map' })
  await expect(map).toBeVisible()
  const count = await page.evaluate(() => window.terrainDraws)
  const before = await map.evaluate((c) => c.toDataURL())
  await map.click({ position: { x: 270, y: 295 } })
  await page.clock.runFor(8000)
  expect(await map.evaluate((c) => c.toDataURL())).not.toBe(before)
  expect(await page.evaluate(() => window.terrainDraws)).toBe(count)
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey)
  expect((await saved()).stage).toBe('brief')
  await page.keyboard.up('w')
  await page.keyboard.press('m')
  await page.keyboard.down('ArrowUp')
  await page.keyboard.down('Space')
  await advanceSimulation(page, 6000)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.up('Space')
  const hospital = await saved()
  expect(hospital.stage).toBe('cross')
  expect(hospital.points).toBeGreaterThanOrEqual(500)
  expect(hospital.defeated).toContain(15)
  await page.keyboard.press('p')
  await button(page, 'Urban Fire menu').click()
  await button(page, 'The Crossing').click()
  await button(page, 'Restart operation').click()
  await expect(button(page, 'Cancel')).toBeFocused()
  await page.keyboard.press('Escape')
  await button(page, 'Continue · Civic Hospital').click()
  await page.clock.runFor(80)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Retry · Civic Hospital')).toBeVisible()
})

test('WebGL context loss pauses the operation and restoration rebuilds terrain', async ({ page }) => {
  // Pin the drawing-buffer size across recovery. Auto has a separate test.
  await page.addInitScript((key) => localStorage.setItem(key, 'Full'), resolutionKey)
  await page.goto('/urban-fire?mission=crossing')
  await button(page, 'Start operation').click()
  await page.evaluate(() => {
    const gl = document.querySelector('canvas[aria-hidden="true"]').getContext('webgl2')
    window.contextControl = gl.getExtension('WEBGL_lose_context')
    window.contextControl.loseContext()
  })
  await expect(page.getByRole('heading', { name: 'Graphics interrupted' })).toBeVisible()
  await page.evaluate(() => window.contextControl.restoreContext())
  await expect(button(page, 'Resume')).toBeVisible()
  await button(page, 'Resume').click()
  await page.setViewportSize({ width: 1024, height: 640 })
  await expect
    .poll(() =>
      page.evaluate(() => {
        const gl = document.querySelector('canvas[aria-hidden="true"]').getContext('webgl2')
        return [gl.drawingBufferWidth, gl.drawingBufferHeight, gl.getError()]
      }),
    )
    .toEqual([512, 320, 0])
  await expect(page.getByRole('img', { name: 'The Crossing battlefield' })).toBeVisible()
  await page.keyboard.press('m')
  await expect(page.getByRole('img', { name: 'South River tactical map' })).toBeVisible()
})

test('Both modes explain the WebGL requirement and Arcade can retry', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' && !window.allowGraphics ? null : get.call(this, type, ...args)
    }
  })
  await page.goto('/urban-fire?mission=crossing')
  await expect(page.getByRole('heading', { name: 'WebGL 2 required' })).toBeVisible()
  await button(page, 'Urban Fire menu').click()
  await expect(page.getByRole('heading', { name: 'WebGL 2 required' })).toBeVisible()
  await expect(button(page, 'Back')).toBeVisible()
  await button(page, 'Retry').click()
  await expect(button(page, 'Deploy')).toHaveCount(0)
  await page.evaluate(() => {
    window.allowGraphics = true
  })
  await button(page, 'Retry').click()
  await button(page, 'Deploy').click()
  await expect(page.getByRole('img', { name: 'Urban Fire battlefield' })).toBeVisible()
})

test.describe('Retina graphics', () => {
  test.use({ deviceScaleFactor: 2 })

  test('Performance scales only the 3D layer and survives a reload without changing a checkpoint', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/urban-fire?mission=crossing')
    await expect(page.locator('.game-hud')).toHaveCSS('image-rendering', 'pixelated')
    const sizes = () =>
      page.locator('canvas').evaluateAll((cs) => cs.map((c) => [c.width, c.height, c.clientWidth, c.clientHeight]))
    const full = [1280, 800, 1280, 800],
      low = [853, 533, 1280, 800]
    await button(page, 'Graphics · Auto').click()
    await expect.poll(sizes).toEqual([low, full])
    await button(page, 'Start operation').click()
    await page.keyboard.press('p')
    const before = await page.evaluate((key) => localStorage.getItem(key), saveKey)
    await button(page, 'Graphics · Performance').click()
    await expect.poll(sizes).toEqual([full, full])
    await button(page, 'Graphics · Full').click()
    await button(page, 'Graphics · Auto').click()
    await page.reload()
    await expect(button(page, 'Graphics · Performance')).toBeVisible()
    await expect.poll(sizes).toEqual([low, full])
    expect(await page.evaluate((key) => localStorage.getItem(key), saveKey)).toBe(before)
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.keyboard.press('m')
    await expect(page.getByRole('img', { name: 'South River tactical map' })).toBeVisible()
    await expect.poll(sizes).toEqual([low, full])
    expect(
      await page
        .locator('canvas')
        .first()
        .evaluate((c) => c.getContext('webgl2').getError()),
    ).toBe(0)
  })

  test('Auto reduces sustained slow gameplay without resizing the map', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window)
      let last = 0
      window.requestAnimationFrame = (cb) =>
        raf((time) => {
          last = Math.max(time, last + 50)
          cb(last)
        })
    })
    await page.goto('/urban-fire?mission=crossing')
    await button(page, 'Start operation').click()
    await expect
      .poll(
        () =>
          page
            .locator('canvas')
            .first()
            .evaluate((c) => c.width),
        { timeout: 15000 },
      )
      .toBe(853)
    await page.keyboard.press('p')
    await expect(button(page, 'Graphics · Auto (reduced)')).toBeVisible()
    await expect(page.getByRole('img', { name: 'The Crossing battlefield' })).toHaveAttribute('width', '1280')
  })
})

test('the port crane hides only the part of the jeep underneath it', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const [{ createRegion }, { startOperation }, { createLandscape }, { camera }, { createVehicleVisuals }] =
      await Promise.all([
        import('/src/games/urbanFire/crossing/region.ts'),
        import('/src/games/urbanFire/crossing/operation.ts'),
        import('/src/games/urbanFire/crossing/webgl.ts'),
        import('/src/games/urbanFire/crossing/camera.ts'),
        import('/src/games/urbanFire/appearance.ts'),
      ])
    const region = createRegion()
    const crane = region.blocks.find((b) => b.kind === 'crane')
    const state = startOperation(region)
    // Drive the hood under the counterweight, clear of the solid crane base.
    state.jeep.pos = { x: crane.x - 14, y: crane.y + crane.height / 2 }
    state.jeep.angle = 0
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const gl = canvas.getContext('webgl2', { alpha: false })
    const world = createLandscape(gl, region, 1024)
    const view = camera(state.jeep.pos, 256, 256, 4)
    const visuals = createVehicleVisuals()
    function sample(x) {
      const pixels = new Uint8Array(12 * 12 * 4)
      gl.readPixels(128 + x * 4 - 6, 122, 12, 12, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    world.draw(view, state, visuals)
    const hood = sample(6),
      rear = sample(-6)
    state.jeep.state = 'exploding'
    world.draw(view, state, visuals)
    const cover = sample(6),
      road = sample(-6)
    world.dispose()
    return {
      covered: hood.every((value, i) => value === cover[i]),
      exposed: rear.some((value, i) => value !== road[i]),
    }
  })
  expect(result).toEqual({ covered: true, exposed: true })
})

test('town guide connects the school with its rooftop court and inspects a tactical pin without advancing the operation', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 1180, height: 740 })
  await page.goto('/urban-fire?mission=crossing')
  await button(page, 'Town guide').click()
  const guide = page.getByRole('dialog', { name: 'South River town guide' })
  await expect(guide.getByRole('heading')).toHaveText('Civic Hospital')
  await button(page, 'Next entry').click()
  await expect(guide.getByRole('heading')).toHaveText('Larch Street School')
  // The assembly hall is just east of the classrooms.
  await page.mouse.click(395 + 205, 370)
  await expect(guide.getByRole('heading')).toHaveText('Larch Assembly Hall')
  await guide.getByRole('button', { name: /Next door/ }).click()
  await expect(guide.getByRole('heading')).toHaveText('Larch Street School')
  await page.keyboard.press('Escape')
  await button(page, 'Start operation').click()
  await page.keyboard.press('m')
  const saved = () => page.evaluate((key) => localStorage.getItem(key), saveKey)
  const checkpoint = await saved()
  const { mapFrame } = await import('../../src/games/urbanFire/crossing/map.ts')
  const { left, top, scale } = mapFrame(1180, 740)
  await page.mouse.click(left + 1377 * scale, top + 2176 * scale)
  await page.keyboard.press('t')
  await expect(guide.getByRole('heading')).toHaveText('Fork Road Fuel')
  await button(page, 'Back').click()
  await expect(page.getByRole('img', { name: 'South River tactical map' })).toBeVisible()
  expect(await saved()).toEqual(checkpoint)
  await page.keyboard.press('Escape')
  await page.keyboard.press('p')
  await expect(button(page, 'Resume')).toBeVisible()
})

test('the portrait town guide keeps the hospital roof and marker in the same paused frame', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/urban-fire?mission=crossing')
  await button(page, 'Town guide').click()
  await expect(page.getByRole('heading', { name: 'Civic Hospital' })).toBeVisible()
  // The hospital emblem should still be red after the WebGL buffer has been presented.
  const redCross = () =>
    page.getByRole('img', { name: 'The Crossing battlefield' }).evaluate((canvas) => {
      const [red, green, blue, alpha] = canvas.getContext('2d').getImageData(195, 202, 1, 1).data
      return red > green * 1.5 && red > blue * 1.5 && alpha === 255
    })
  await expect.poll(redCross).toBe(true)
  await button(page, 'Back').click()
  // The guide returns to its invoking action, so a second press cannot start a mission.
  await expect(button(page, 'Town guide')).toBeFocused()
})

test('an unattended convoy can end the operation and retry restores the saved buses', async ({ page }) => {
  test.setTimeout(65000)
  await page.setViewportSize({ width: 800, height: 500 })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  const { createRegion } = await import('../../src/games/urbanFire/crossing/region.ts')
  const { startOperation } = await import('../../src/games/urbanFire/crossing/operation.ts')
  // A wounded pair waiting for the bridge, with one scout left at the hospital.
  const checkpoint = {
    ...startOperation(createRegion()).progress,
    stage: 'cross',
    found: ['base', 'hospital', 'west'],
    checkpoint: 'west',
    busHealth: [1, 1],
    defeated: Array.from({ length: 42 }, (_, i) => i).filter((i) => i !== 15),
  }
  await page.addInitScript(
    ({ saveKey, checkpoint, resolutionKey }) => {
      localStorage.setItem(saveKey, JSON.stringify(checkpoint))
      localStorage.setItem(resolutionKey, 'Performance')
    },
    { saveKey, checkpoint, resolutionKey },
  )
  await page.goto('/urban-fire?mission=crossing')
  await expect(button(page, 'Continue · West Locks')).toBeVisible()
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await button(page, 'Continue · West Locks').click()
  await advanceSimulation(page, 5500)
  await expect(page.getByRole('dialog', { name: 'Convoy lost' })).toBeVisible()
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey)).toEqual(checkpoint)
  await button(page, 'Retry · West Locks').click()
  await page.clock.runFor(60)
  await page.keyboard.press('p')
  await expect(page.locator('.urban-report')).toContainText('2 / 2')
  await button(page, 'Tactical map').click()
  await expect(page.getByRole('img', { name: 'South River tactical map' })).toBeVisible()
})

for (const survivors of [1, 2]) {
  test('the ferry sails before the result with ' + survivors + ' surviving buses', async ({ page }, info) => {
    test.setTimeout(60000)
    await page.setViewportSize({ width: 960, height: 600 })
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    const { createRegion } = await import('../../src/games/urbanFire/crossing/region.ts')
    const { startOperation, convoyLimit } = await import('../../src/games/urbanFire/crossing/operation.ts')
    const checkpoint = {
      ...startOperation(createRegion()).progress,
      stage: 'defend',
      found: ['base', 'hospital', 'terminal'],
      checkpoint: 'terminal',
      route: 'central',
      convoy: convoyLimit('central'),
      busHealth: [survivors === 1 ? 0 : 3, 5],
      defeated: [12, 13, 14],
    }
    await page.addInitScript(
      ({ saveKey, checkpoint, resolutionKey }) => {
        localStorage.setItem(saveKey, JSON.stringify(checkpoint))
        localStorage.setItem(resolutionKey, 'Performance')
      },
      { saveKey, checkpoint, resolutionKey },
    )
    await page.goto('/urban-fire?mission=crossing')
    await expect(button(page, 'Continue · Meridian Ferry')).toBeVisible()
    await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
    await button(page, 'Continue · Meridian Ferry').click()
    const report = page.getByRole('dialog', { name: 'Evacuation complete' })
    await advanceSimulation(page, 1800)
    await expect(report).toHaveCount(0)
    const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey)
    const won = await saved()
    expect(won.stage).toBe('complete')
    await advanceSimulation(page, 2000)
    await page.screenshot({ path: info.outputPath('ferry.png') })
    await expect(report).toHaveCount(0)
    await advanceSimulation(page, 1200)
    await expect(report).toBeVisible()
    await expect(report).toContainText(survivors === 1 ? 'One bus made it' : 'Both buses made it')
    expect(await saved()).toEqual(won)
    await page.clock.runFor(600)
    await page.screenshot({ path: info.outputPath('rescue.png') })
    await button(page, 'Play again').click()
    await page.clock.runFor(100)
    expect((await saved()).stage).toBe('brief')
  })
}
