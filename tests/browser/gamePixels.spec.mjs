import { advanceSimulation, pauseSimulation } from './helpers/simulation.mjs'
import { test, expect } from './helpers/test.mjs'

for (const [game, path, start] of [
  ['Urban Fire', '/urban-fire', 'Deploy'],
  ['The Crossing', '/urban-fire?mission=crossing', 'Start operation'],
  ['Bumper Ball', '/bumper-ball', 'Quick game'],
]) {
  test(game + ' keeps the HUD fixed when display density changes during pause', async ({ page }) => {
    await page.setViewportSize({ width: 901, height: 541 })
    await page.goto(path)
    await page.getByRole('button', { name: start, exact: true }).click()
    await page.keyboard.press('p')
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible()

    const world = page.locator('canvas.game-world')
    const hud = page.locator('canvas:not(.game-world)')
    await expect(world).toHaveCSS('image-rendering', 'pixelated')
    for (const [density, width, height] of [[1, 451, 271], [1.5, 676, 406], [2, 901, 541]]) {
      // Simulate moving between displays without changing the window's CSS dimensions.
      await page.evaluate(value => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value }), density)
      await expect(world).toHaveJSProperty('width', width)
      await expect(world).toHaveJSProperty('height', height)
      await expect(hud).toHaveJSProperty('width', 901)
      await expect(hud).toHaveJSProperty('height', 541)
      expect(await world.boundingBox()).toEqual(await hud.boundingBox())
    }
  })
}

test.describe('Retina arena', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 1280, height: 800 } })

  test('Bumper Ball reduces a slow match without shrinking the scoreboard', async ({ page }) => {
    await page.clock.install()
    await page.goto('/bumper-ball')
    const start = page.getByRole('button', { name: 'Quick game', exact: true })
    await expect(start).toBeVisible()
    await pauseSimulation(page)
    await start.click()
    const world = page.getByLabel('Bumper Ball arena')
    const hud = page.locator('canvas.game-hud')
    await expect(world).toHaveJSProperty('width', 1280)
    await advanceSimulation(page, 2300)
    await expect(world).toHaveJSProperty('width', 853)
    await expect(world).toHaveJSProperty('height', 533)
    await expect(hud).toHaveJSProperty('width', 1280)
    await expect(hud).toHaveCSS('image-rendering', 'pixelated')
  })
})
