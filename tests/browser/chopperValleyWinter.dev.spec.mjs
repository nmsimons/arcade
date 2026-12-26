import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'
import { saveKey } from '../../src/games/chopperValley/savedDay.ts'

for (const practice of ['winter', 'winter-hired', 'bread']) {
  test(`Jason’s ${practice} rehearsal leaves the real summer alone`, async ({ page }, info) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 720, height: 420 })
    await page.addInitScript(key => localStorage.setItem(key, 'current summer'), saveKey)
    await installFlightClock(page)
    await page.goto('/chopper-valley/blackwood?practice=' + practice)
    const button = name => page.getByRole('button', { name })
    if (practice === 'bread') {
      await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '43', { timeout: 20_000 })
      await pauseFlight(page)
      await advanceFlight(page, 3200)
      await page.keyboard.press('j')
      await advanceFlight(page, 120)
      await button('I can take the bread').click()
      await advanceFlight(page, 300)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.keyboard.press('j')
      await advanceFlight(page, 120)
      await expect(button(/Resume · Pick up the trays/)).toBeVisible()
    } else {
      await expect(button('Kit’s winter roster')).toBeVisible({ timeout: 20_000 })
      await pauseFlight(page)
      await button('Kit’s winter roster').click()
      await expect(page.getByRole('dialog')).toContainText(practice === 'winter' ? 'rent-free' : 'Kit’s Cabin')
      await expect(button(/Put me down/)).toBeInViewport({ ratio: 1 })
      await expect(button(/I told Eddie/)).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath(practice + '-compact.png') })
      await button(/I told Eddie/).click()
      await button('Call Eddie · Go north').click()
      await advanceFlight(page, 1200)
      await expect(button('Drive to the tunnel')).toBeVisible()
      await expect(button('New summer')).toHaveCount(0)
    }
    expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe('current summer')
  })
}
