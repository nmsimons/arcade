import { test, expect } from './helpers/test.mjs'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { advanceFlight, installFlightClock, pauseFlight, presentFlight, talkInPerson } from './helpers/chopperValley.mjs'
import { scenes } from '../../src/games/chopperValley/summerDialogue.ts'

test('a retired map link returns to a usable title without running the simulation', async ({ page }) => {
  const loaded = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/src/games/chopperValley/')) loaded.push(path.split('/').pop())
  })
  // A damaged save or obsolete lesson must not prevent a fresh start.
  await page.addInitScript(() => {
    localStorage.setItem('chopper-valley:blackwood:day:2', JSON.stringify({
      morning: { number: 3, balance: 1000, aircraft: { x: 0, y: 0, z: 0, yaw: 0, fuel: 241 } },
    }))
    localStorage.setItem('chopper-valley:flight-school:v1', JSON.stringify({ current: 'unknown', completed: [] }))
  })
  await page.goto('/chopper-valley/wattle?chart')
  await expect(page).toHaveURL(/\/chopper-valley$/)
  await expect(page.getByRole('link', { name: 'Start day 1' })).toBeFocused()
  await expect(page.getByRole('link', { name: 'Training', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New game' })).toHaveCount(0)
  expect(loaded).toContain('MainMenu.tsx')
  for (const file of ['Dispatch.tsx', 'autosave.ts', 'training.ts', 'blackwood.ts', 'valley.ts', 'relief.ts', 'airfield.ts', 'flight.ts']) {
    expect(loaded).not.toContain(file)
  }
})

test('backquote opens local tools from the title, free flight and pause, returning to the same place', async ({ page }) => {
  test.setTimeout(60000)
  await installFlightClock(page)
  await page.goto('/chopper-valley')
  const tools = page.getByRole('dialog', { name: 'Developer panel' })
  await expect(page.getByRole('link', { name: /Start day 1/ })).toBeFocused()
  await expect(page.getByRole('button', { name: 'New game' })).toHaveCount(0)
  await page.keyboard.press('Backquote')
  await expect(tools.getByRole('link', { name: 'Training sites' })).toHaveAttribute('href', '/chopper-valley/training?chart')
  await expect(tools.getByRole('link', { name: 'Story editor' })).toHaveAttribute('href', '/chopper-valley/story')
  await expect(tools.getByRole('link', { name: 'Season one teleplay' })).toHaveAttribute('href', '/dev/chopper-valley/teleplay/')
  await expect(tools.getByRole('button', { name: /Ballast/ })).toHaveCount(0)
  await page.keyboard.press('Backquote')
  await expect(page.getByRole('link', { name: /Start day 1/ })).toBeFocused()
  await page.goto('/chopper-valley/riverside')
  const hud = page.locator('canvas[data-flight]')
  await expect(hud).toHaveAttribute('data-flight', 'landed', { timeout: 15000 })
  await pauseFlight(page)
  await page.keyboard.press('Shift+Backquote')
  await expect(tools).toHaveCount(0)
  await page.keyboard.press('Backquote')
  await expect(tools.getByRole('button', { name: 'View Follow' })).toBeFocused()
  await tools.getByRole('button', { name: 'View Follow' }).click()
  await tools.getByRole('button', { name: 'Tilt preset 35°' }).click()
  await tools.getByRole('button', { name: 'Base wind Calm' }).click()
  await tools.getByRole('button', { name: 'Ballast None' }).click()
  await page.keyboard.down('i')
  await advanceFlight(page, 1400)
  await expect(hud).toHaveAttribute('data-engine', 'off')
  await page.keyboard.press('Backquote')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await advanceFlight(page, 300)
  await page.keyboard.up('i')
  await expect(hud).toHaveAttribute('data-engine', 'off')
  expect(Number(await hud.getAttribute('data-rotation'))).toBeCloseTo(Math.PI / 4, 3)
  expect(Number(await hud.getAttribute('data-elevation'))).toBeCloseTo(Math.PI / 4, 3)
  await expect(page.locator('header')).toContainText('W 4 m/s · Ballast')
  await page.keyboard.press('p')
  await expect(page.getByRole('button', { name: 'New game' })).toHaveCount(0)
  await page.keyboard.press('Backquote')
  await tools.getByRole('button', { name: 'View Fixed' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Resume flight' })).toBeFocused()
  await page.getByRole('button', { name: 'Reset to Riverside' }).click()
  await advanceFlight(page, 100)
  expect(Number(await hud.getAttribute('data-rotation'))).toBe(0)
  expect(Number(await hud.getAttribute('data-elevation'))).toBeCloseTo(35 * Math.PI / 180, 3)
})

test('rehearsing a day offers a restart but cannot replace the real game', async ({ page }) => {
  const key = 'chopper-valley:blackwood:day:2'
  await page.addInitScript(key => localStorage.setItem(key, 'real shift'), key)
  await page.goto('/chopper-valley/blackwood?practice=day-2')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '2', { timeout: 15000 })
  await page.keyboard.press('p')
  await expect(page.getByRole('button', { name: 'Restart day' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New game' })).toHaveCount(0)
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('real shift')
})

test('Mina practice brings Pepper along and leaves the real summer alone', async ({ page }, info) => {
  test.setTimeout(60_000)
  const key = 'chopper-valley:blackwood:day:2'
  const prior = JSON.stringify({ morning: { number: 3, balance: 1000, aircraft: { x: 0, y: 0, z: 0, yaw: 0, fuel: 241 } } })
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [key, prior])
  await installFlightClock(page, { deferFirstDraw: true })
  await page.goto('/chopper-valley/blackwood?practice=mina')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '23', { timeout: 15_000 })
  await pauseFlight(page)
  await advanceFlight(page, 1000)
  for (const scene of ['reunion', 'thisMorning']) {
    await talkInPerson(page, scenes[scene], async line => {
      if (!line.endsWith(dialogue.mina.pocket) && !line.endsWith(dialogue.mina.morning)) return
      await presentFlight(page)
      await page.screenshot({ path: info.outputPath(scene === 'reunion' ? 'pepper.png' : 'mina.png') })
    })
  }
  await expect(page.evaluate(key => localStorage.getItem(key), key)).resolves.toBe(prior)
})

for (const porch of [false, true]) test('Eddie helps Jason ' + (porch ? 'hang the porch swing' : 'rig the motor from a hover'), async ({ page }, info) => {
  // The porch rehearsal plays all five exchanges on a software renderer.
  if (porch) test.setTimeout(90_000)
  const key = 'chopper-valley:blackwood:day:2'
  await page.addInitScript(key => localStorage.setItem(key, 'real shift'), key)
  await installFlightClock(page, { deferFirstDraw: true })
  await page.goto('/chopper-valley/blackwood?practice=' + (porch ? 'eddie-porch' : 'eddie'))
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', porch ? '30' : '29', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 700)
  if (porch) {
    for (const scene of ['sugar', 'swing', 'rooms', 'may', 'offer']) {
      await talkInPerson(page, scenes[scene], async line => {
        if (!line.endsWith(dialogue.eddie.truck)) return
        await presentFlight(page)
        await page.screenshot({ path: info.outputPath('swing.png') })
      })
    }
  } else {
    await page.keyboard.press('p')
    await advanceFlight(page, 500)
    await page.keyboard.press('h')
    await advanceFlight(page, 1400)
    await page.screenshot({ path: info.outputPath('hover.png') })
    await page.keyboard.press('q')
    await advanceFlight(page, 3200)
    await expect(page.locator('body')).toContainText('Wait for my hand')
    await page.screenshot({ path: info.outputPath('hook.png') })
    await advanceFlight(page, 4700)
    await expect(page.locator('body')).toContainText('I’m clear')
    await page.screenshot({ path: info.outputPath('lift.png') })
  }
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('real shift')
})
