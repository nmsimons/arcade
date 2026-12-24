import { advanceFlight, installFlightClock, pauseFlight, startTurbine } from './helpers/chopperValley.mjs'
import { test, expect } from './helpers/test.mjs'

test('East field departure hits the feeder low and clears it after a higher climb on retry', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1024, height: 640 })
  await installFlightClock(page)
  await page.goto('/chopper-valley/blackwood?start=east-field')
  const hud = page.locator('canvas[data-flight]')
  await expect(hud).toHaveAttribute('data-flight', 'landed', { timeout: 15000 })
  await pauseFlight(page)

  // Hold full collective and tip forward towards the river. Only the
  // time spent climbing vertically changes between the two departures.
  async function depart(climb) {
    await startTurbine(page)
    await page.keyboard.down('w')
    await advanceFlight(page, climb)
    await page.keyboard.down('ArrowUp')
    await advanceFlight(page, 3900)
    await page.keyboard.up('ArrowUp')
    await page.keyboard.up('w')
  }

  await depart(2800)
  await expect(hud).toHaveAttribute('data-flight', 'crashing')
  await advanceFlight(page, 3500)
  await expect(page.getByText('Power line strike', { exact: true })).toBeVisible()
  await page.keyboard.press('r')
  await advanceFlight(page, 150)
  await expect(hud).toHaveAttribute('data-flight', 'landed')
  await depart(4500)
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  expect(Number(await hud.getAttribute('data-clearance'))).toBeGreaterThan(13)
})
