import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight, resetFreeFlight } from './helpers/chopperValley.mjs'

test.describe.configure({ timeout: 60_000 })

test('live pixel cycling and the pause menu share a saved choice without changing the HUD', async ({ page }) => {
  await installFlightClock(page)
  await page.setViewportSize({ width: 900, height: 540 })
  await page.goto('/chopper-valley/riverside')
  const world = page.locator('.chopper-valley-world')
  const hud = page.locator('canvas[data-flight]')
  const button = page.getByRole('button', { name: /Pixel size/ })
  await expect(hud).toBeVisible({ timeout: 15000 })
  const labKey = 'jumping:art-pixel-size'
  const labSize = await page.evaluate((key) => localStorage.getItem(key), labKey)
  await expect(world).toHaveAttribute('width', '450', { timeout: 15000 })
  await pauseFlight(page)
  for (const [label, width] of [['1×', 900], ['2×', 450], ['3×', 300]]) {
    await page.keyboard.press('v')
    await page.clock.runFor(32)
    await expect(page.locator('.chopper-valley output')).toHaveText('Pixel size · ' + label)
    await expect(world).toHaveJSProperty('width', width)
  }
  await page.keyboard.press('v')
  await page.clock.runFor(32)
  await expect(page.locator('.chopper-valley output')).toHaveText('Pixel size · 4×')
  await expect(world).toHaveJSProperty('width', 225)
  await expect(world).toHaveJSProperty('height', 135)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('p')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(button).toHaveAccessibleName('Pixel size · 4×')
  const frozen = await hud.getAttribute('data-collective')
  await button.click()
  for (const [label, width] of [
    ['Auto (2×)', 450],
    ['1×', 900],
    ['2×', 450],
    ['3×', 300],
    ['4×', 225],
  ]) {
    await page.clock.runFor(32)
    await expect(button).toHaveAccessibleName('Pixel size · ' + label)
    await expect(button).toBeFocused()
    await expect(world).toHaveAttribute('width', String(width))
    await expect(hud).toHaveAttribute('width', '900')
    await expect(hud).toHaveAttribute('data-collective', frozen)
    if (label !== '4×') await page.keyboard.press('Enter')
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.clock.resume()
  await page.reload()
  await expect(hud).toBeVisible({ timeout: 15000 })
  await expect(world).toHaveJSProperty('width', 225)
  await expect(world).toHaveJSProperty('height', 135)
  await expect(world).toHaveCSS('image-rendering', 'pixelated')
  await expect(hud).toHaveJSProperty('width', 900)
  await expect(hud).toHaveJSProperty('height', 540)
  expect(await page.evaluate((key) => localStorage.getItem(key), labKey)).toBe(labSize)
})

test('the world scales in whole device pixels and the instruments retain their own resolution', async ({ page }) => {
  await installFlightClock(page)
  await page.setViewportSize({ width: 1140, height: 680 })
  await page.goto('/chopper-valley/riverside')
  const world = page.locator('.chopper-valley-world')
  const hud = page.locator('canvas[data-flight]')
  await expect(hud).toBeVisible({ timeout: 15000 })
  await expect(world).toHaveCSS('image-rendering', 'pixelated')
  await expect(world).toHaveAttribute('width', '570')
  await expect(world).toHaveAttribute('height', '340')
  await expect(hud).toHaveAttribute('width', '1140')
  await expect(hud).toHaveAttribute('height', '680')
  await page.keyboard.press('p')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.setViewportSize({ width: 901, height: 541 })
  await expect(world).toHaveAttribute('width', '451')
  await expect(world).toHaveAttribute('height', '271')
  await expect(hud).toHaveAttribute('width', '901')
  expect(await world.boundingBox()).toEqual(await hud.boundingBox())

  const button = page.getByRole('button', { name: /Pixel size/ })
  // A narrow window keeps the two-device-pixel minimum through these densities.
  for (const [density, size] of [[1, 2], [1.25, 2], [1.5, 2], [1.75, 2], [2, 2], [2.5, 3], [2, 2]]) {
    await page.evaluate(value => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value }), density)
    await expect(button).toHaveAccessibleName(`Pixel size · Auto (${size}×)`)
    await expect(world).toHaveJSProperty('width', Math.round(901 * density / size))
    await expect(world).toHaveJSProperty('height', Math.round(541 * density / size))
    await expect(hud).toHaveJSProperty('width', Math.round(901 * Math.min(2, density)))
    expect(await world.boundingBox()).toEqual(await hud.boundingBox())
  }

  // Resizing alone changes Auto. The HUD still draws at its own density.
  for (const [width, height, step] of [[1180, 820, 3], [1536, 864, 4], [901, 541, 2]]) {
    await page.setViewportSize({ width, height })
    await expect(button).toHaveAccessibleName(`Pixel size · Auto (${step}×)`)
    await expect(world).toHaveJSProperty('width', Math.round(width * 2 / step))
    await expect(world).toHaveJSProperty('height', Math.round(height * 2 / step))
    expect(await world.boundingBox()).toEqual(await hud.boundingBox())
  }

  for (let i = 0; i < 4; i++) await button.click()
  await expect(button).toHaveAccessibleName('Pixel size · 4×')
  for (const [density, width, height] of [[1, 225, 135], [1.5, 338, 203], [2, 451, 271]]) {
    await page.evaluate(value => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value }), density)
    await expect(world).toHaveJSProperty('width', width)
    await expect(world).toHaveJSProperty('height', height)
    await expect(hud).toHaveJSProperty('width', Math.round(901 * Math.min(2, density)))
    await expect(hud).toHaveJSProperty('height', Math.round(541 * density))
    expect(await world.boundingBox()).toEqual(await hud.boundingBox())
  }
  // Hold the short-lived notice while a software renderer presents the frame.
  await pauseFlight(page)
  await page.keyboard.press('p')
  await page.keyboard.press('v')
  await page.clock.runFor(32)
  await expect(page.locator('.chopper-valley output')).toHaveText('Pixel size · Auto (2×)')
})

test.describe('Retina flight', () => {
  // At 4× this scene just exceeds the reduced one-million-pixel budget.
  test.use({ deviceScaleFactor: 2, viewport: { width: 2560, height: 1600 } })

  test('sustained slow frames lower world resolution until the next flight', async ({ page }) => {
    // Inspect the actual shadow viewports independently of world resolution.
    await page.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype
      const { clear, viewport } = proto
      let passes = [], side = 0
      proto.viewport = function (x, y, width, height) {
        side = width
        return viewport.call(this, x, y, width, height)
      }
      proto.clear = function (mask) {
        if (mask === this.DEPTH_BUFFER_BIT) passes.push(side)
        if (mask & this.COLOR_BUFFER_BIT) {
          window.shadowPasses = passes
          passes = []
        }
        return clear.call(this, mask)
      }
    })
    const shadowPasses = () => page.evaluate(() => window.shadowPasses)
    await installFlightClock(page)
    await page.goto('/chopper-valley/riverside')
    const hud = page.locator('canvas[data-flight]')
    const world = page.locator('.chopper-valley-world')
    await expect(hud).toBeVisible({ timeout: 15000 })
    await pauseFlight(page)
    // Keep the full sequence of slow timestamps. Read the real WebGL
    // passes immediately before and after the resolution change.
    await resetFreeFlight(page)
    await advanceFlight(page, 1100)
    await expect(world).toHaveAttribute('width', '1280')
    expect(await shadowPasses()).toEqual([4096, 2048])
    const hudWidth = await hud.getAttribute('width')
    await advanceFlight(page, 1200)
    await expect(world).toHaveAttribute('width', '1024')
    expect(await shadowPasses()).toEqual([2048])
    await expect(world).toHaveAttribute('height', '640')
    await expect(hud).toHaveAttribute('width', hudWidth)
    await page.keyboard.press('p')
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByRole('button', { name: 'Pixel size · Auto (5×)' })).toBeVisible()
    await page.clock.fastForward(5000)
    await page.keyboard.press('p')
    await page.clock.runFor(100)
    await expect(world).toHaveAttribute('width', '1024')
    expect(await shadowPasses()).toEqual([2048])
    await resetFreeFlight(page)
    await page.clock.runFor(50)
    await expect(world).toHaveAttribute('width', '1280')
    expect(await shadowPasses()).toEqual([4096, 2048])
    await expect(hud).toHaveAttribute('width', hudWidth)
  })
})
