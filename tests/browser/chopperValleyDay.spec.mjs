import { book } from './helpers/blackwood.mjs'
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
  const task = page.locator('.valley-task')
  await expect(task).toHaveText('Check the job board · J')
  await page.keyboard.press('j')
  await advanceFlight(page, 120)
  const first = book.missions[book.days[0].jobs[0]]
  const order = page.locator('.valley-order').first()
  await expect(order).toContainText(first.title)
  await expect(order).toHaveAttribute('aria-pressed', 'false')
  await expect(order).toHaveText(/Accept job/)
  await expect(order).toBeFocused()
  await expect(order).toContainText(first.request)
  await expect(order).toContainText(first.to)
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
  await expect(task).toHaveText('Check the job board · J')
  await page.keyboard.press('e')
  await advanceFlight(page, 150)
  await expect(page.getByRole('dialog')).toContainText('Sleeping gives up the remaining fares')
  await page.getByRole('button', { name: 'Sleep until morning' }).click()
  await advanceFlight(page, 3240)
  await expect(hud).toHaveAttribute('data-day', '2')
  await expect(task).toHaveText('Check the job board · J')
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

test('a grounded pilot can preview, cancel and book overnight recovery without refuelling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 670, height: 390 })
  await installFlightClock(page)
  await page.addInitScript(() => {
    const key = 'chopper-valley:blackwood:day:1'
    if (!localStorage.getItem(key)) {
      const aircraft = { x: 990, y: -59, z: 5, yaw: -Math.PI / 2, fuel: 0 }
      localStorage.setItem(key, JSON.stringify({ morning: { number: 2, balance: 42000, aircraft } }))
    }
  })
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '2', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2670)
  const recovery = page.getByRole('button', { name: /Recover helicopter/ })
  const ledger = page.locator('.valley-ledger')
  const bed = async () => {
    await page.keyboard.press('e')
    await advanceFlight(page, 160)
    await expect(recovery).toHaveAttribute('aria-pressed', 'false')
    await expect(ledger).toContainText('$348.00')
  }
  await bed()
  const sleep = page.getByRole('button', { name: 'Sleep until morning' })
  const before = await sleep.boundingBox()
  await recovery.click()
  await expect(ledger).toContainText('−$120.00')
  await expect(ledger).toContainText('$228.00')
  expect(await sleep.boundingBox()).toEqual(before)
  await page.getByRole('button', { name: 'Stay up' }).click()
  await advanceFlight(page, 350)
  await bed()
  await page.setViewportSize({ width: 360, height: 720 })
  await advanceFlight(page, 120)
  await recovery.click()
  await expect(recovery).toHaveAttribute('aria-pressed', 'true')
  expect(
    await page.locator('.valley-book section').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThan(2)
  await sleep.click()
  await advanceFlight(page, 3250)
  await expect(hud).toHaveAttribute('data-day', '3')
  await expect(hud).toHaveAttribute('data-cash', '22800')
  await expect(hud).toHaveAttribute('data-fuel', '0.000')
  await page.clock.resume()
  await page.reload()
  await expect(hud).toHaveAttribute('data-day', '3', { timeout: 15000 })
  await expect(hud).toHaveAttribute('data-cash', '22800')
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('chopper-valley:blackwood:day:1')).morning.aircraft,
    ),
  ).toEqual({ x: 0, y: 0, z: 0, yaw: -Math.PI / 2, fuel: 0 })
})
