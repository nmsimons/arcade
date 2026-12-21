import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'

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
  await page.keyboard.press('v')
  await page.clock.runFor(32)
  await expect(page.locator('.chopper-valley output')).toHaveText('Pixel size · 3×')
  await expect(world).toHaveAttribute('width', '300')
  await page.keyboard.press('v')
  await page.clock.runFor(32)
  await expect(page.locator('.chopper-valley output')).toHaveText('Pixel size · 4×')
  await expect(world).toHaveJSProperty('width', 225)
  await expect(world).toHaveJSProperty('height', 135)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('p')
  await expect(button).toHaveAccessibleName('Pixel size · 4×')
  const frozen = await hud.getAttribute('data-collective')
  await button.click()
  for (const [label, width] of [
    ['Auto', 900],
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
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.setViewportSize({ width: 901, height: 541 })
  await expect(world).toHaveAttribute('width', '451')
  await expect(world).toHaveAttribute('height', '271')
  await expect(hud).toHaveAttribute('width', '901')
  expect(await world.boundingBox()).toEqual(await hud.boundingBox())

  const button = page.getByRole('button', { name: /Pixel size/ })
  await button.click()
  await button.click()
  await expect(button).toHaveAccessibleName('Pixel size · 4×')
  for (const [density, width, height] of [[1, 225, 135], [1.5, 338, 203], [2, 451, 271]]) {
    await page.evaluate(value => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value }), density)
    await expect(world).toHaveJSProperty('width', width)
    await expect(world).toHaveJSProperty('height', height)
    await expect(hud).toHaveJSProperty('width', Math.round(901 * density))
    await expect(hud).toHaveJSProperty('height', Math.round(541 * density))
    expect(await world.boundingBox()).toEqual(await hud.boundingBox())
  }
})

test.describe('Retina flight', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 1280, height: 800 } })

  test('sustained slow frames lower world resolution until the next flight', async ({ page }) => {
    // Count actual depth passes, independent of the world's buffer size.
    await page.addInitScript(() => {
      let passes = 0
      const clear = WebGL2RenderingContext.prototype.clear
      WebGL2RenderingContext.prototype.clear = function (mask) {
        if (mask === this.DEPTH_BUFFER_BIT) passes++
        if (mask & this.COLOR_BUFFER_BIT) {
          window.shadowPasses = passes
          passes = 0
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
    await page.keyboard.press('r')
    await advanceFlight(page, 1100)
    await expect(world).toHaveAttribute('width', '1280')
    expect(await shadowPasses()).toBe(2)
    const hudWidth = await hud.getAttribute('width')
    await advanceFlight(page, 1200)
    await expect(world).toHaveAttribute('width', '853')
    expect(await shadowPasses()).toBe(1)
    await expect(world).toHaveAttribute('height', '533')
    await expect(hud).toHaveAttribute('width', hudWidth)
    await page.keyboard.press('p')
    await page.clock.fastForward(5000)
    await page.keyboard.press('p')
    await page.clock.runFor(100)
    await expect(world).toHaveAttribute('width', '853')
    expect(await shadowPasses()).toBe(1)
    await page.keyboard.press('r')
    await page.clock.runFor(50)
    await expect(world).toHaveAttribute('width', '1280')
    expect(await shadowPasses()).toBe(2)
    await expect(hud).toHaveAttribute('width', hudWidth)
  })
})
