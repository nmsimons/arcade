import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight, startOnDayOne } from './helpers/chopperValley.mjs'
import { book } from './helpers/blackwood.mjs'

test('the production board reads the separately served Blackwood story', async ({ page }) => {
  await installFlightClock(page)
  let reads = 0
  const title = 'A recently updated booking'
  const request = 'Please bring the relay before supper.'
  await page.route('**/stories/blackwood.json', async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    reads++
    expect(json.version).toBe(book.version)
    Object.assign(json.missions[json.days[0].jobs[0]], { title, request, weather: 'windy' })
    await route.fulfill({ response, json })
  })
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 20000 })
  await pauseFlight(page)
  await advanceFlight(page, 2100)
  await page.keyboard.press('j')
  await advanceFlight(page, 140)
  const order = page.locator('.valley-order').first()
  await expect(order).toContainText(title)
  await expect(order).toContainText(request)
  await expect(order).toContainText('West wind · 4 m/s')
  await expect(order).toContainText('SUV or helicopter')
  await expect(order).toContainText('$36') // Wind does not add a flight premium on a road route.
  await expect(order).toContainText('Accept job')
  expect(reads).toBe(1)
})
