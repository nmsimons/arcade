import { test, expect } from './helpers/test.mjs'
import { installFlightClock, installFlightPad, pauseFlight } from './helpers/chopperValley.mjs'
import { tap } from './helpers/controller.mjs'

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 852, height: 393 } })
  test('a blocked controller start can unlock sound with a tap during flight', async ({ page }) => {
    await checkSound(page, 'Tap to enable sound', 'tap')
  })
})

test('a blocked controller start can unlock sound with a click on desktop', async ({ page }) => {
  await checkSound(page, 'Click to enable sound', 'click')
})

async function checkSound(page, label, gesture) {
  await installFlightClock(page, { deferFirstDraw: true })
  await installFlightPad(page)
  await page.addInitScript(() => {
    // Keep the real audio graph. Simulate a browser that leaves resume()
    // pending outside a gesture, then rejects the first retry.
    let clicking = false
    window.addEventListener('click', e => { clicking = e.isTrusted }, true)
    window.addEventListener('click', () => { clicking = false })
    window.AudioContext = class extends AudioContext {
      playback = 'suspended'
      attempts = 0
      get state() { return this.playback }
      change(state) {
        this.playback = state
        this.dispatchEvent(new Event('statechange'))
      }
      resume() {
        window.flightAudio = this
        if (!clicking) return new Promise(() => {})
        if (++this.attempts === 1) return Promise.reject(new DOMException('Blocked', 'NotAllowedError'))
        this.change('running')
        return Promise.resolve()
      }
    }
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/chopper-valley/riverside')
  const hud = page.locator('canvas[data-flight]')
  const prompt = page.getByRole('button', { name: label, exact: true })
  await expect(hud).toBeVisible({ timeout: 15000 })
  await pauseFlight(page)
  await page.clock.runFor(500)
  await expect(prompt).toHaveCount(0)
  await tap(page, 5)
  await expect(prompt).toHaveCount(0)
  await page.clock.runFor(500)
  await expect(prompt).toBeInViewport({ ratio: 1 })
  await prompt[gesture]()
  await expect(prompt).toBeVisible()
  await prompt[gesture]()
  await expect(prompt).toHaveCount(0)
  await expect(hud).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => window.flightAudio.state)).toBe('running')

  await page.evaluate(() => window.flightAudio.change('interrupted'))
  await page.clock.runFor(500)
  await expect(prompt).toBeVisible()
  await page.keyboard.press('p')
  await expect(prompt).toHaveCount(0)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Sound On' }).click()
  await page.keyboard.press('p')
  await page.clock.runFor(500)
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(prompt).toHaveCount(0)
  expect(errors).toEqual([])
}
