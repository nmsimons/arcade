import { book } from './helpers/blackwood.mjs'
import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight, startOnDayOne } from './helpers/chopperValley.mjs'
import { firstMorning } from '../../src/games/chopperValley/workingDay.ts'

const saveKey = 'chopper-valley:blackwood:day:2'

test('a late save error stays visible alongside the job until the next autosave succeeds', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await installFlightClock(page)
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 8100)
  const last = await page.evaluate(key => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, value) {
      if (k !== key) return write.call(this, k, value)
      Storage.prototype.setItem = write
      throw new DOMException('Temporary failure', 'QuotaExceededError')
    }
    return localStorage.getItem(key)
  }, saveKey)
  await advanceFlight(page, 7400)
  const warning = page.getByRole('alert')
  await expect(warning).toContainText('Autosave unavailable')
  await expect(warning).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.valley-task')).toHaveText('Check the job board · J')
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe(last)
  await advanceFlight(page, 4000)
  await expect(warning).toHaveCount(0)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.time, saveKey)).toBeGreaterThan(17)
})

test('another tab pauses the day and only an explicit choice can replace its save', async ({ page, context }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await installFlightClock(page)
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 8500)
  const other = await context.newPage()
  await other.route('**/second-tab', route => route.fulfill({ contentType: 'text/html', body: '<title>Second tab</title>' }))
  await other.goto('/second-tab')
  const saveDay = number => other.evaluate(({ key, number }) => {
    const { morning } = JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify({ morning: { ...morning, number } }))
  }, { key: saveKey, number })
  const storedDay = () => other.evaluate(key => JSON.parse(localStorage.getItem(key)).morning.number, saveKey)
  await saveDay(2)
  await page.bringToFront()
  const conflict = page.getByRole('alertdialog', { name: 'Save conflict' })
  await expect(conflict).toHaveText(/Another tab saved/)
  await expect(conflict.getByRole('button', { name: 'Stay paused' })).toBeFocused()
  for (const button of await conflict.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await advanceFlight(page, 8000)
  expect(await storedDay()).toBe(2)
  await page.keyboard.press('p')
  await expect(conflict).toBeVisible()
  await saveDay(3)
  const keep = conflict.getByRole('button', { name: /Keep this session/ })
  await keep.click()
  expect(await storedDay()).toBe(3)
  await expect(conflict).toHaveText(/saved again/)
  await conflict.getByRole('button', { name: /Load other save/ }).click()
  await advanceFlight(page, 150)
  await expect(hud).toHaveAttribute('data-day', '3')
  await page.keyboard.press('p')
  await advanceFlight(page, 3000)
  await saveDay(4)
  await expect(conflict).toBeVisible()
  await keep.click()
  expect(await storedDay()).toBe(3)
  await page.keyboard.press('p')
  await advanceFlight(page, 7100)
  await expect(conflict).toHaveCount(0)
  expect(await other.evaluate(key => JSON.parse(localStorage.getItem(key)).state.time, saveKey)).toBeGreaterThan(8)
})

test('a pre-season save can still wake, read the board, skip work and resume the next morning', async ({ page }) => {
  await page.setViewportSize({ width: 940, height: 578 })
  await installFlightClock(page)
  await page.addInitScript(([key, morning]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ morning }))
  }, [saveKey, firstMorning()])
  await startOnDayOne(page)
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
  await expect(page.getByRole('dialog')).toContainText('Turn in now and you’ll miss the remaining fares')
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
    const key = 'chopper-valley:blackwood:day:2'
    if (!localStorage.getItem(key)) {
      const aircraft = { x: 990, y: -59, z: 5, yaw: -Math.PI / 2, fuel: 0 }
      localStorage.setItem(key, JSON.stringify({ morning: { number: 2, balance: 42000, aircraft } }))
    }
  })
  await startOnDayOne(page)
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
      () => JSON.parse(localStorage.getItem('chopper-valley:blackwood:day:2')).morning.aircraft,
    ),
  ).toEqual({ x: 0, y: 0, z: 0, yaw: -Math.PI / 2, fuel: 0 })
})

test('a save that crashes as it opens goes back to this morning without a click', async ({ page }) => {
  await installFlightClock(page)
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 8500)
  await page.clock.resume()
  await page.goto('/chopper-valley')
  const broken = await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key))
    save.state.pilot.feet[1] = null
    localStorage.setItem(key, JSON.stringify(save))
    return localStorage.getItem(key)
  }, saveKey)
  await page.getByRole('link', { name: /Continue day 1/ }).click()
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await advanceFlight(page, 9000)
  await expect(page.getByRole('dialog', { name: 'Flight interrupted' })).toHaveCount(0)
  await expect(hud).toHaveAttribute('data-flight', 'landed')
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key + ':recovery'), saveKey)).toBe(broken)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.pilot.feet.length, saveKey)).toBe(2)
})

test('later trouble offers this morning again, and keeps the summer', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await installFlightClock(page)
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 9000)
  const seed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).morning.season.seed, saveKey)
  await page.evaluate(() => {
    const { clearRect } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.clearRect = () => {
      CanvasRenderingContext2D.prototype.clearRect = clearRect
      throw new Error('Test failure')
    }
  })
  await advanceFlight(page, 200)
  await page.clock.resume()
  const screen = page.getByRole('dialog', { name: 'Flight interrupted' })
  await expect(screen.getByRole('alert')).toContainText('Your summer is safe')
  await expect(screen.getByRole('button', { name: 'Reload last save' })).toBeFocused()
  await expect(screen.getByRole('button', { name: 'Return to last safe stop' })).toHaveCount(0)
  const morning = screen.getByRole('button', { name: 'Restart this morning' })
  await morning.scrollIntoViewIfNeeded()
  await expect(morning).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('interrupted.png') })
  await morning.click()
  await expect(screen).toHaveCount(0)
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await advanceFlight(page, 7000)
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey)
  expect(await page.evaluate(key => localStorage.getItem(key + ':recovery'), saveKey)).toBeTruthy()
  expect(saved.morning.season.seed).toBe(seed)
  expect(saved.state.time).toBeLessThan(9)
})
