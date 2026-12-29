import { test, expect } from './helpers/test.mjs'
import { installFlightClock, pauseFlight, presentFlight, simulateFlight } from './helpers/chopperValley.mjs'

for (const [name, day, area] of [['two-whistles', 5, 'North woods'], ['orange-cross', 26, 'North woods'], ['two-flashes', 57, 'Southeast woods']]) {
  test(name + ' starts airborne outside the search area', async ({page}, info) => {
    test.setTimeout(90000)
    await installFlightClock(page, { deferFirstDraw: true })
    await page.goto('/chopper-valley/blackwood?practice=' + name)
    const hud = page.locator('canvas[data-day]')
    await expect(hud).toHaveAttribute('data-day', String(day), {timeout: 45000})
    await pauseFlight(page)
    if (await page.getByRole('button', { name: /^Resume/ }).isVisible()) await page.keyboard.press('p')
    await simulateFlight(page, 600)
    await expect(hud).toHaveAttribute('data-pilot', 'seated')
    await expect(hud).toHaveAttribute('data-pad', area)
    if (day === 5 || day === 57) {
      await expect(hud).toHaveAttribute('data-phase', 'Night')
      await expect(hud).toHaveAttribute('data-light', 'off')
      await page.keyboard.press('l')
      await simulateFlight(page, 250)
      await expect(hud).toHaveAttribute('data-light', 'on')
    }
    await presentFlight(page)
    await page.screenshot({path: info.outputPath(name + '.png')})
  })
}
