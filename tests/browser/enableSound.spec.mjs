import { test, expect } from './helpers/test.mjs'
import { tap } from './helpers/controller.mjs'
import { blockSound } from './helpers/blockedSound.mjs'

// Chopper Valley covers its own prewarmed context and Sound Off setting.
for (const [game, path, start, canvas, touch] of [
  ['L.A.B.', '/lab', 'Start', '.jumping-playing > canvas[role=img]', true],
  ['Hard Vacuum', '/hard-vacuum', 'Launch expedition', '[data-vacuum-scene]', false],
  ['Bumper Ball', '/bumper-ball', 'Quick game', 'canvas[aria-label="Bumper Ball arena"]', true],
  ['Urban Fire', '/urban-fire', 'Deploy', 'canvas[aria-label="Urban Fire battlefield"]', false],
]) test.describe(game, () => {
  test.use({ hasTouch: touch, viewport: { width: 1180, height: 820 } })

  test('controller launch offers sound only when blocked and retries the same context', async ({ page }) => {
    await blockSound(page)
    await page.addInitScript(() => {
      window.testPad = { index: 0, id: 'Test controller', connected: true, mapping: 'standard',
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
      Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] })
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.clock.install({ time: new Date('2026-02-05T00:00:00Z') })
    await page.goto(path)
    const prompt = page.getByRole('button', { name: touch ? 'Tap to enable sound' : 'Click to enable sound', exact: true })
    const retry = () => touch ? prompt.tap() : prompt.click()
    await expect(page.getByRole('button', { name: start, exact: true })).toBeVisible({ timeout: 20000 })
    await page.clock.pauseAt(new Date('2026-02-05T00:10:00Z'))
    await page.clock.runFor(100)
    await expect(prompt).toHaveCount(0)
    await tap(page, 0)
    await expect(prompt).toHaveCount(0)
    await page.clock.runFor(550)
    await expect(prompt).toBeInViewport({ ratio: 1 })
    await retry()
    await expect(prompt).toBeVisible()
    await retry()
    await expect(prompt).toHaveCount(0)
    await expect(page.locator(canvas)).toBeFocused()
    expect(await page.evaluate(() => [window.blockedAudio.state, window.blockedAudio.attempts])).toEqual(['running', 2])
    await page.evaluate(() => window.blockedAudio.change('interrupted'))
    await page.clock.runFor(500)
    await expect(prompt).toBeVisible()
    await tap(page, 9)
    await expect(prompt).toHaveCount(0)
    expect(errors).toEqual([])
  })
})
