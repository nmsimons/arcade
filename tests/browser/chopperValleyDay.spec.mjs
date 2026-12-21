import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'

test('wake, read the board, sleep, and resume the same morning from the browser save', async ({ page }) => {
  await page.setViewportSize({ width: 940, height: 578 })
  await installFlightClock(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2670)
  await expect(hud).toHaveAttribute('data-room', 'Pilot’s Cabin')
  await page.keyboard.press('j')
  await advanceFlight(page, 120)
  const order = page.getByRole('button', { name: /The spare relay/ })
  await expect(order).toHaveAttribute('aria-pressed', 'true')
  await expect(order).toContainText('Riverside Dispatch')
  await expect(order).toContainText('Blackwood Hydro')
  for (const [width, height] of [
    [670, 390],
    [390, 760],
  ]) {
    await page.setViewportSize({ width, height })
    await advanceFlight(page, 90)
    const section = page.locator('.valley-book section')
    expect(await section.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    await expect(order).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await advanceFlight(page, 350)
  await page.keyboard.press('e')
  await advanceFlight(page, 150)
  await expect(page.getByRole('dialog')).toContainText('Sleeping gives up the remaining fares')
  await page.getByRole('button', { name: 'Sleep until morning' }).click()
  await advanceFlight(page, 3240)
  await expect(hud).toHaveAttribute('data-day', '2')
  await expect(hud).toHaveAttribute('data-cash', '34800')
  await expect(hud).toHaveAttribute('data-fuel', '180.000')
  await page.clock.resume()
  await page.reload()
  await expect(hud).toHaveAttribute('data-day', '2', { timeout: 15000 })
  await expect(hud).toHaveAttribute('data-cash', '34800')
  await page.keyboard.press('j')
  await expect(page.getByRole('dialog')).toContainText('Doug North')
  await expect(page.getByRole('dialog')).toContainText('Otter')
})
