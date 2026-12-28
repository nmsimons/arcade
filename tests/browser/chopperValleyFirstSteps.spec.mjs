import { workingSession, saveKey } from '../../src/games/chopperValley/autosave.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, installFlightPad, pauseFlight, simulateFlight, startOnDayOne } from './helpers/chopperValley.mjs'

test.describe.configure({ timeout: 60_000 })

async function open(page) {
  await page.setViewportSize({ width: 640, height: 360 })
  await installFlightClock(page)
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await simulateFlight(page, 3300)
  return { hud, help: page.locator('.valley-first-step') }
}

async function walkOutside(page, hud, help) {
  await page.keyboard.down('w')
  await simulateFlight(page, 510)
  await expect(help).toBeVisible()
  await page.keyboard.down('a')
  await simulateFlight(page, 780)
  await page.keyboard.up('a')
  await simulateFlight(page, 1500)
  await expect(help).toHaveCount(0)
  await advanceFlight(page, 4400)
  await expect(hud).toHaveAttribute('data-room', '')
}

test('movement waits for real steps, remains separate from Jobs and teaches running outside', async ({ page }) => {
  const { hud, help } = await open(page)
  await simulateFlight(page, 15000)
  await expect(help).toHaveText('Move WASD or arrows')
  await expect(help).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.valley-task')).toHaveText('Check the job board · J')
  await page.keyboard.press('j')
  await simulateFlight(page, 100)
  await expect(help).toHaveCount(0)
  await page.locator('.valley-order').first().click()
  await simulateFlight(page, 300)
  if (await page.locator('.valley-book').isVisible()) await page.keyboard.press('Escape')
  await simulateFlight(page, 200)
  await expect(help).toBeVisible()
  await expect(hud).toHaveAttribute('data-pad', 'Riverside')
  await page.keyboard.down('c')
  await simulateFlight(page, 120)
  await expect(help).toHaveCount(0)
  await page.keyboard.up('c')
  await walkOutside(page, hud, help)
  await expect(help).toHaveText('Sprint Hold Shift')
  await page.keyboard.down('Shift')
  await simulateFlight(page, 240)
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  await simulateFlight(page, 340)
  await expect(help).toHaveCount(0)
  await page.keyboard.press('p')
  const progress = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.day.firstSteps, saveKey)
  expect(progress.walked).toBeGreaterThan(2)
  expect(progress.ran).toBe(true)
})

test('first steps follow the last movement device, ignoring a centred stick and minor drift', async ({ page }) => {
  await page.addInitScript(() => {
    window.pad = {
      index: 0, id: 'stick', mapping: 'standard', connected: true, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  })
  const { help } = await open(page)
  await expect(help).toHaveText('Move Left stick')
  await page.keyboard.down('ArrowUp')
  await simulateFlight(page, 160)
  await page.keyboard.up('ArrowUp')
  await page.evaluate(() => { window.pad.axes[1] = -.07 })
  await simulateFlight(page, 800)
  await expect(help).toHaveText('Move WASD or arrows')
  await page.evaluate(() => { window.pad.axes[1] = -.5 })
  await simulateFlight(page, 100)
  await expect(help).toHaveText('Move Left stick')
  await simulateFlight(page, 1100)
  await expect(help).toHaveCount(0)
})

test('jogging leaves the sprint hint up until the pilot holds RB', async ({ page }) => {
  await installFlightPad(page)
  const { hud, help } = await open(page)
  await walkOutside(page, hud, help)
  await page.keyboard.up('w')
  await page.evaluate(() => { window.testPad.axes[1] = -1 })
  await simulateFlight(page, 450)
  await expect(help).toHaveText('Sprint Hold RB / R1')
  await expect(help).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => { window.testPad.buttons[5] = { pressed: true, value: 1 } })
  await simulateFlight(page, 240)
  await expect(help).toHaveCount(0)
})

test('a low fence prompts one vault, and a successful jump stays learned on reload', async ({ page }) => {
  let data = null
  const session = workingSession({ getItem: () => data, setItem: (_, value) => { data = value } })
  const f = session.flight
  f.time = 10
  Object.assign(f.day.firstSteps, { walked: 22, outdoors: 15, ran: true })
  Object.assign(f.pilot, { x: -20, y: -5.15, z: 0, yaw: Math.PI / 2 })
  stand(f.pilot, true)
  f.rooms.resume(f, 0)
  session.save()
  await page.addInitScript(([key, saved]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, saved)
  }, [saveKey, data])
  const { hud, help } = await open(page)
  await expect(help).toHaveText('Jump Space')
  await page.keyboard.down('w')
  await page.keyboard.down('Space')
  await advanceFlight(page, 190)
  await expect(hud).toHaveAttribute('data-motion', 'vault')
  await expect(help).toHaveCount(0)
  await page.keyboard.up('Space')
  await page.keyboard.up('w')
  await simulateFlight(page, 1450)
  await page.keyboard.press('p')
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.day.firstSteps.jumped, saveKey)).toBe(true)
  await page.clock.resume()
  await page.reload()
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await expect(help).toHaveCount(0)
})
