import { test, expect } from './helpers/test.mjs'
import { installFlightClock, pauseFlight, presentFlight, simulateFlight } from './helpers/chopperValley.mjs'

test('a controller can rig, lift and release the generator in an isolated practice flight', async ({ page }) => {
  test.setTimeout(90_000)
  const save = 'chopper-valley:blackwood:day:2'
  await installFlightClock(page)
  await page.addInitScript((save) => {
    localStorage.setItem(save, 'regular shift')
    window.pad = {
      index: 0, id: 'Pilot', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  }, save)
  await page.goto('/chopper-valley/blackwood?practice=tether')
  const hud = page.locator('[data-day]')
  const prompt = page.locator('.chopper-valley-tip')
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeVisible({ timeout: 15000 })
  await pauseFlight(page)
  await page.keyboard.press('p')
  async function control(ms, button = -1, y = 0) {
    await page.evaluate(([button, y]) => {
      window.pad.axes[1] = y
      window.pad.buttons.forEach((b, i) => {
        b.pressed = i === button
        b.value = Number(b.pressed)
      })
    }, [button, y])
    await simulateFlight(page, ms)
  }
  await control(550)
  await control(500, 4)
  await control(3000, 3)
  await control(3250, -1, 1)
  await presentFlight(page)
  await expect(prompt).toContainText('X / □  Attach tether')
  await control(400, 2)
  await presentFlight(page)
  await expect(hud).toHaveAttribute('data-chart', 'local')
  await expect(page.locator('.valley-task')).toContainText('Tether attached')
  await control(600, 3)
  await control(10800, -1, -1)
  await presentFlight(page)
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-pad', 'Logging camp')
  await control(250)
  await control(200, 4)
  await control(250)
  await control(3100, 7)
  await presentFlight(page)
  await expect(prompt).toContainText('m clear')
  // Short of the clearing, a press keeps the load. Dropping it takes a hold.
  await control(160, 0)
  await control(100)
  await presentFlight(page)
  await expect(prompt).toContainText('m clear')
  await expect(page.locator('.valley-task')).toContainText('Carry the generator')
  await control(750, 0)
  await control(60)
  await presentFlight(page)
  await expect(page.locator('.valley-task')).toContainText('Tether released')
  await expect(hud).toHaveAttribute('data-jobs', '0')
  expect(await page.evaluate((key) => localStorage.getItem(key), save)).toBe('regular shift')
})
