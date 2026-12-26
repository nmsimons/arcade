import { saveKey, workingSession } from '../../src/games/chopperValley/autosave.ts'
import { recordDamage } from '../../src/games/chopperValley/daybook.ts'
import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight, startOnDayOne } from './helpers/chopperValley.mjs'

async function resume(page, setup) {
  let data = null
  const session = workingSession({ getItem: () => data, setItem: (_, value) => { data = value } })
  setup(session.flight)
  session.save()
  await installFlightClock(page)
  await page.addInitScript(([key, value]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value)
  }, [saveKey, data])
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 30_000 })
  await pauseFlight(page)
  const ledger = page.locator('.valley-ledger')
  const amount = (label) => ledger.getByText(label, { exact: true }).locator('+ dd')
  return { hud, amount }
}

test('a low night pass leaves cash alone and the board describes where to land', async ({ page }, info) => {
  const { hud, amount } = await resume(page, f => {
    Object.assign(f, { time: 105, x: -1136, y: -282, z: 56, lever: .54, grounded: false, rpm: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    f.day.dusk = 1
  })
  await page.keyboard.press('p')
  await advanceFlight(page, 1500)
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await expect(hud).toHaveAttribute('data-cash', '42000')
  await expect(page.locator('.valley-task')).not.toContainText(/above homes|complaint|Fine/)
  await page.keyboard.press('j')
  await advanceFlight(page, 120)
  await expect(amount('Opening balance')).toHaveText('$420.00')
  await page.getByRole('button', { name: 'Flying rules' }).click()
  const rules = page.locator('.valley-flight-rules')
  await expect(rules).toContainText('In town, stick to the green just north of Main Street')
  await expect(rules).toContainText('Blocking a road for 5 seconds incurs a fine.')
  await expect(rules).toContainText('Open fields and designated landing areas are best.')
  await expect(rules).not.toContainText(/SUV|pay|immediate|bedtime|25 m|40 m/)
  for (const [width, height] of [[1280, 720], [670, 390], [360, 720]]) {
    await page.setViewportSize({ width, height })
    await advanceFlight(page, 100)
    expect(await rules.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('rules-' + width + '.png') })
  }
})

test('a hard highway landing shows the fine and itemises the repair once under maintenance', async ({ page }, info) => {
  // Resume just before touchdown. The flight model and the accounts run
  // in the browser, including the bounce and the settled landing.
  const { hud, amount } = await resume(page, f => {
    Object.assign(f, { time: 12, x: 31, y: 70, z: 0.4, vz: -4, grounded: false, rpm: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
  })
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await page.keyboard.press('p')
  await advanceFlight(page, 1500)
  await expect(hud).toHaveAttribute('data-flight', 'landed')
  await expect(hud).toHaveAttribute('data-cash', '42000')
  const task = page.locator('.valley-task')
  await expect(task).toContainText('Clear the road')
  await expect(task).not.toContainText('Road blocked · $65 fine')
  await expect(task).toContainText('Hard landing · Repairs needed · $20')
  await expect(page.locator('.chopper-valley-tip')).toContainText('Descend below 1 m/s')
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('impact.png') })
  await advanceFlight(page, 4500)
  await expect(task).toContainText('Road blocked · $65 fine')
  await page.keyboard.press('j')
  await advanceFlight(page, 120)
  const ticks = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.day.engineTicks, saveKey)
  const routine = 1200 + Math.round(ticks / 6)
  await expect(amount('Opening balance')).toHaveText('$420.00')
  await expect(amount('Road blocked')).toHaveText('−$65.00')
  await expect(amount('Routine service')).toHaveText('$' + (routine / 100).toFixed(2))
  await expect(amount('Hard landing')).toHaveText('$20.00')
  await expect(amount('Maintenance')).toHaveText('−$' + ((routine + 2000) / 100).toFixed(2))
  await expect(amount('Estimated after bills')).toHaveText('$' + ((35500 - 6000 - routine - 2000) / 100).toFixed(2))
  for (const [width, height] of [[1280, 800], [670, 390], [360, 720]]) {
    await page.setViewportSize({ width, height })
    await advanceFlight(page, 100)
    const section = page.locator('.valley-book section')
    expect(await section.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    if (width >= 575) await expect(page.getByRole('button', { name: 'Back to the valley' })).toBeInViewport()
    await amount('Hard landing').scrollIntoViewIfNeeded()
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('ledger-' + width + '.png') })
  }
})

test('sleep pays for separate incidents once and opens a fresh maintenance bill', async ({ page }, info) => {
  // The reload creates a second WebGL context and recompiles the shaders.
  test.setTimeout(90_000)
  const { hud, amount } = await resume(page, f => {
    f.time = 100
    f.day.engineTicks = 3600
    recordDamage(f.day, 15, 'Hard landing')
    recordDamage(f.day, 30, 'Rotor strike')
    recordDamage(f.day, 45, 'Hard landing')
  })
  await advanceFlight(page, 300)
  await page.keyboard.press('e')
  await advanceFlight(page, 150)
  await expect(amount('Opening balance')).toHaveText('$420.00')
  await expect(amount('Routine service')).toHaveText('$18.00')
  await expect(amount('Hard landing × 2')).toHaveText('$40.00')
  await expect(amount('Rotor strike')).toHaveText('$65.00')
  await expect(amount('Maintenance')).toHaveText('−$123.00')
  await expect(amount('After bills')).toHaveText('$237.00')
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('bedtime.png') })
  await page.getByRole('button', { name: 'Sleep until morning' }).click()
  await advanceFlight(page, 3240)
  await expect(hud).toHaveAttribute('data-cash', '23700')
  await page.clock.resume()
  await page.reload()
  await expect(hud).toHaveAttribute('data-day', '2', { timeout: 30_000 })
  await page.keyboard.press('j')
  await expect(amount('Opening balance')).toHaveText('$237.00')
  await expect(amount('Maintenance')).toHaveText('−$12.00')
  await expect(page.locator('.valley-service')).toHaveCount(0)
})
