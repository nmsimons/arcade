import { test, expect } from './helpers/test.mjs'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { advanceFlight, installFlightClock, pauseFlight, simulateFlight } from './helpers/chopperValley.mjs'

test.describe.configure({ timeout: 60_000 })

test('a new summer drives out of the tunnel, keeps the evening on reload and can skip to day 1', async ({ page }, info) => {
  await page.setViewportSize({ width: 900, height: 560 })
  await installFlightClock(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2600)
  await expect(page.getByText('First evening')).toBeVisible()
  await expect(page.getByRole('button', { name: /^(Jobs|Radio)/ })).toHaveCount(0)
  await expect(page.locator('.valley-first-step')).toHaveText('Drive WASD or arrows')
  const start = Number(await hud.getAttribute('data-truck-y'))
  await page.keyboard.down('w')
  await simulateFlight(page, 5000)
  await page.keyboard.up('w')
  await advanceFlight(page, 100)
  await page.screenshot({ path: info.outputPath('arrival.png') })
  await expect(page.locator('body')).toContainText('Kit · ' + dialogue.arrival.welcome.replace('{pilot}', 'Jason'))
  // North is down the map.
  expect(Number(await hud.getAttribute('data-truck-y'))).toBeLessThan(start - 30)
  await page.keyboard.press('Escape')
  await advanceFlight(page, 200)
  await expect(page.getByRole('button', { name: 'Restart day' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Skip to day 1' }).click()
  await advanceFlight(page, 3600)
  await expect(hud).toHaveAttribute('data-room', 'Kit’s Cabin')
  await expect(page.getByText('First evening')).toHaveCount(0)
  await expect(page.locator('.valley-task')).toHaveText('Check the job board · J')
})
