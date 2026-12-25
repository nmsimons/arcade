import { advanceFlight, installFlightClock, pauseFlight, resetFreeFlight, startTurbine } from './helpers/chopperValley.mjs'
import { advanceSimulation } from './helpers/simulation.mjs'
import { test, expect } from './helpers/test.mjs'

test.describe.configure({ timeout: 60_000 })

test('Chopper Valley flies, pauses, keeps held controls after reconnect and resets', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 800, height: 500 })
  await installFlightClock(page)
  await page.addInitScript(() => {
    window.pad = {
      index: 0,
      id: 'test',
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  })
  await page.goto('/chopper-valley/riverside')
  const hud = page.locator('[data-collective]')
  await expect(hud).toHaveAttribute('data-collective', '0.000', { timeout: 15000 })
  await expect(page.locator('.chopper-valley-intro')).toHaveText('Hold RB / R1 to start the turbine')
  await expect(page.locator('main')).not.toContainText(/Left stick|Right stick/)
  await pauseFlight(page)
  const state = () => hud.evaluate((c) => ({ ...c.dataset }))
  const advance = (ms) => advanceFlight(page, ms)
  await page.keyboard.down('c')
  await advance(50)
  expect((await state()).chart).toBe('valley')
  for (let i = 0; i < 4; i++) await page.keyboard.press('m')
  await advance(50)
  expect((await state()).pad).toBe('Town green')
  await page.keyboard.up('c')
  await page.evaluate(() => {
    window.pad.buttons[2].pressed = true
    window.pad.buttons[3].pressed = true
  })
  await advance(150)
  expect((await state()).chart).toBe('valley')
  expect((await state()).pad).toBe('Dam works')
  await page.evaluate(() => {
    window.pad.buttons[2].pressed = false
    window.pad.buttons[3].pressed = false
  })
  await advance(50)
  expect((await state()).chart).toBe('local')
  await startTurbine(page)
  await page.evaluate(() => {
    window.pad.buttons[7].value = 0.3
  })
  await advance(300)
  expect(Number((await state()).collective)).toBeGreaterThan(0.35)
  await page.evaluate(() => {
    window.pad.buttons[7].value = 0
  })
  await advance(50)
  expect((await state()).collective).toBe('0.000')
  await page.keyboard.down('w')
  await advance(1600)
  await page.keyboard.up('w')
  const lifted = await state()
  await advance(900)
  const held = await state()
  expect(Number(held.elevation)).toBeCloseTo(35 * Math.PI / 180, 3)
  expect(Math.abs(Number(held.rotation))).toBeLessThan(0.05)
  expect(held.collective).toBe(lifted.collective)
  expect(Number(held.clearance)).toBeGreaterThan(0.15)
  await page.evaluate(() => {
    window.pad.buttons[6].value = 0.62
    window.pad.axes[2] = 0.88
    window.pad.axes[3] = 0.76
  })
  await advance(640)
  const looking = await state()
  expect(Number(looking.rotation)).toBeLessThan(-1)
  expect(Number(looking.elevation)).toBeGreaterThan(Number(held.elevation) + 0.25)
  expect(looking.heading).toBe(held.heading)
  expect(looking.collective).toBe(held.collective)
  await page.evaluate(() => (window.pad.buttons[6].value = 0))
  await advance(195)
  const returning = await state()
  expect(Number(returning.rotation)).toBeGreaterThan(Number(looking.rotation))
  expect(Number(returning.rotation)).toBeLessThan(-0.25)
  expect(returning.heading).toBe(held.heading)
  await page.evaluate(() => (window.pad.axes[2] = 0))
  await advance(2000)
  // The horizontal orbit returns home while the stick is still pulled back.
  const ground = await state()
  expect(Number(ground.rotation)).toBeCloseTo(Number(held.rotation), 2)
  expect(Number(ground.elevation)).toBeGreaterThan(Number(held.elevation) + 0.25)
  await page.evaluate(() => (window.pad.axes[3] = -1))
  await advance(900)
  expect(Number((await state()).elevation)).toBeLessThan(Number(held.elevation) - 0.15)
  await advance(450)
  const ahead = await state()
  expect(Number(ahead.elevation)).toBeCloseTo(Math.PI / 36, 3)
  expect(ahead.heading).toBe(held.heading)
  expect(ahead.collective).toBe(held.collective)
  await page.evaluate(() => (window.pad.axes[3] = 0))
  await advance(300)
  expect((await state()).elevation).toBe(ahead.elevation)
  // R3 still locks straight down regardless of stick tilt.
  await page.evaluate(() => (window.pad.buttons[11].pressed = true))
  await advance(220)
  const rising = Number((await state()).elevation)
  expect(rising).toBeGreaterThan(Number(held.elevation))
  expect(rising).toBeLessThan(Math.PI / 2 - 0.2)
  await advance(1440)
  await page.evaluate(() => {
    window.pad.buttons[11].pressed = false
    window.pad.axes[3] = 1
  })
  await advance(200)
  const down = await state()
  expect(Number(down.elevation)).toBeCloseTo(Math.PI / 2, 3)
  expect(down.collective).toBe(held.collective)
  expect(Number(down.heading)).toBeCloseTo(Number(held.heading), 2)
  await page.evaluate(() => (window.pad.axes[3] = 0))
  await page.keyboard.press('o')
  await advance(160)
  const lowering = Number((await state()).elevation)
  expect(lowering).toBeLessThan(Math.PI / 2 - 0.1)
  expect(lowering).toBeGreaterThan(Number(held.elevation) + 0.2)
  await advance(1900)
  expect((await state()).elevation).toBe(ahead.elevation)
  await page.evaluate(() => {
    window.pad.buttons[7].value = 0.75
    window.pad.axes[2] = 0.9
    window.pad.axes[3] = 0.42
    window.pad.axes[1] = -0.7
  })
  await advance(800)
  const turned = await state()
  expect(Number(turned.heading)).toBeGreaterThan(Number(held.heading) + 0.1)
  expect(Number(turned.collective)).toBeGreaterThan(Number(held.collective))
  expect(Number(turned.rotation)).toBeLessThan(-0.05)
  expect(Number(turned.rotation)).toBeGreaterThan(-Math.PI / 2 - Number(turned.heading))
  await page.evaluate(() => {
    window.pad.connected = false
  })
  await advance(100)
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
  await page.getByRole('button', { name: 'Controls' }).click()
  await expect(page.getByRole('button', { name: 'Helicopter' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('row', { name: 'Camera tilt [ / ] Right stick ↕' })).toBeVisible()
  await expect(page.getByRole('row', { name: 'Reset camera tilt \\ L3' })).toBeVisible()
  await expect(page.getByRole('button', { name: /More controls/ })).toBeInViewport()
  await expect(page.getByRole('row', { name: /Look around.*LT . L2.*right stick/ })).toBeVisible()
  await expect(page.getByRole('row', { name: 'Auto-hover H LB / L1' })).toBeVisible()
  await expect(page.getByRole('row', { name: 'Start or shut down Hold I Hold RB / R1' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Controls' })).toBeFocused()
  const frozen = await state()
  await advance(500)
  expect(await state()).toEqual(frozen)
  await page.evaluate(() => {
    window.pad.connected = true
    window.pad.axes[1] = -1
  })
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Camera distance Close' }).click()
  await expect(page.getByRole('button', { name: 'Camera distance Wide' })).toBeFocused()
  await expect(page.getByRole('button', { name: /^Collective|Tilt preset|Ballast/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused()
  await page.keyboard.press('Escape')
  await advance(300)
  // The trigger held through the pause keeps its power and the stick moves
  // the camera straight away. There's nothing to let go of first.
  expect((await state()).collective).toBe(frozen.collective)
  expect(Number((await state()).elevation)).toBeGreaterThan(Number(frozen.elevation))
  await expect(page.locator('main')).not.toContainText(/Release (controls|RT)/)
  await page.evaluate(() => {
    window.pad.axes.fill(0)
    window.pad.buttons[7].value = 0
  })
  await advance(100)
  await page.evaluate(() => {
    window.pad.buttons[7].value = 1
  })
  await advance(300)
  expect(Number((await state()).collective)).toBeGreaterThan(Number(frozen.collective))
  await page.keyboard.press('r')
  await page.keyboard.down('r')
  await advance(100)
  await page.keyboard.up('r')
  expect((await state()).engine).toBe('running')
  expect(Number((await state()).clearance)).toBeGreaterThan(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await resetFreeFlight(page)
  await advance(100)
  expect((await state()).clearance).toBe('0.00')
  expect(Number((await state()).elevation)).toBeCloseTo(35 * Math.PI / 180, 3)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.getByRole('button', { name: 'Resume flight' })).toBeFocused()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Camera distance Wide' }).click()
  await page.keyboard.press('Escape')
  await page.evaluate(() => (window.pad.buttons[7].value = 0))
  await page.getByRole('button', { name: 'Reset to Riverside' }).click()
  await advance(100)
  expect(Number((await state()).rotation)).toBe(0)
  await startTurbine(page)
  await page.evaluate(() => {
    window.pad.buttons[7].value = 1
  })
  await advance(3100)
  expect(Number((await state()).clearance)).toBeGreaterThan(10)
  await page.evaluate(() => {
    window.pad.buttons[7].value = 0
  })
  await advance(3050)
  expect((await state()).flight).toBe('crashing')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await advance(2500)
  expect((await state()).flight).toBe('stopped')
  await expect(page.getByText('Hard landing', { exact: true })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Controller shortcuts' })).toBeInViewport({ ratio: 1 })
  const panel = await page.locator('.chopper-valley-wreck .menu-surface').boundingBox()
  expect(panel.y).toBeGreaterThan(310)
  await expect(page.getByRole('button', { name: 'Reset to Riverside' })).toBeFocused()
  await page.keyboard.press('r')
  await advance(150)
  expect((await state()).flight).toBe('landed')
  await page.keyboard.press('p')
  await page.getByRole('button', { name: 'Main menu' }).click()
  await expect(page.getByRole('link', { name: 'Free flight' })).toBeFocused()
  await page.getByRole('button', { name: 'Back to arcade' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('small timestamp jitter keeps every flight frame evenly spaced at 60, 120 and 240 Hz', async ({ page }) => {
  // Keep every frame at all three refresh rates, even on a software GPU.
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 640, height: 360 })
  await installFlightClock(page)
  await page.addInitScript(() => {
    // Feed all callbacks on a display refresh the same rounded timestamp.
    // Observe the HUD clear, which happens exactly once per presented flight.
    const request = window.requestAnimationFrame.bind(window)
    let previous = -1, tick = 0, refresh = 0
    window.refreshRate = 60
    window.requestAnimationFrame = (callback) =>
      request((now) => {
        if (now !== previous) {
          previous = now
          tick += 240 / window.refreshRate
          refresh++
        }
        const jitter = window.presented ? .15 * Math.sin(refresh * 2.4) : 0
        callback(Math.round((tick * 1000 / 240 + jitter) * 10) / 10)
      })
    const clear = CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.hasAttribute('data-flight')) window.presented?.push(refresh)
      return clear.apply(this, args)
    }
  })
  await page.goto('/chopper-valley/riverside')
  await page.waitForSelector('[data-flight]')
  await pauseFlight(page)
  for (const hz of [60, 120, 240]) {
    await page.evaluate((rate) => {
      window.refreshRate = rate
      window.presented = []
    }, hz)
    await page.clock.runFor(16 * 48)
    const frames = await page.evaluate(() => window.presented)
    expect(frames).toHaveLength(48 * 60 / hz)
    expect(frames.map((n, i) => n - frames[0])).toEqual(frames.map((_, i) => i * hz / 60))
  }
})

// Exercise the same cockpit exit both ways. A fast replay must still present
// the current world, including moving pilot, door and camera, at a checkpoint.
test('a batched cockpit exit matches all flight readings and the rendered frame', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  await installFlightClock(page)
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      if (type === 'webgl2') options = { ...options, preserveDrawingBuffer: true }
      return context.call(this, type, options)
    }
    const clear = WebGL2RenderingContext.prototype.clear
    WebGL2RenderingContext.prototype.clear = function (mask) {
      if (mask & this.COLOR_BUFFER_BIT) window.worldFrames++
      return clear.call(this, mask)
    }
  })
  await page.goto('/chopper-valley/riverside')
  const hud = page.locator('canvas[data-flight]')
  await expect(hud).toHaveAttribute('data-pilot', 'seated', { timeout: 15000 })
  await pauseFlight(page)
  const exit = async (advance) => {
    await resetFreeFlight(page)
    await page.keyboard.press('e')
    await page.evaluate(() => { window.worldFrames = 0 })
    await advance(page, 800)
    return hud.evaluate(canvas => ({
      readings: { ...canvas.dataset },
      draws: window.worldFrames,
      image: document.querySelector('.chopper-valley-world').toDataURL(),
    }))
  }
  const normal = await exit(advanceSimulation)
  const batched = await exit(advanceFlight)
  expect(normal.readings.pilot).not.toBe('seated')
  expect(normal.draws).toBeGreaterThan(1)
  expect(batched.draws).toBe(1)
  expect(batched.readings).toEqual(normal.readings)
  expect(batched.image === normal.image).toBe(true)
})
