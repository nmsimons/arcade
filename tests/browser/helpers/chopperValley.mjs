import { expect } from '@playwright/test'
import { advanceSimulation } from './simulation.mjs'

// Pause at a known instant. WebGL startup on a software renderer can take
// longer than the interval between sampling Date.now and scheduling a pause.
export async function installFlightClock(page) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.addInitScript(() => { window.flightRendering = { paused: false } })
}

export async function installFlightPad(page, id = 'pilot') {
  await page.addInitScript(id => {
    window.testPad = {
      index: 0, id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] })
  }, id)
}

export async function menuStick(page, x, y, scroll = 0, ms = 64) {
  await page.evaluate(axes => { window.testPad.axes = axes }, [x, y, 0, scroll])
  await page.clock.runFor(ms)
  await page.evaluate(() => window.testPad.axes.fill(0))
  await page.clock.runFor(48)
}

export async function pauseFlight(page) {
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
}

export async function resetFreeFlight(page) {
  await page.keyboard.press('p')
  await page.getByRole('button', { name: /^Reset to / }).click()
}

// Long controller sequences can span several inputs between checkpoints.
// Run every tick, camera update and HUD refresh. Defer only the WebGL draw.
export async function simulateFlight(page, ms) {
  await page.evaluate(() => { window.flightRendering.paused = true })
  await advanceSimulation(page, ms)
}

export async function presentFlight(page) {
  await page.evaluate(() => {
    const frames = window.flightRendering
    frames.paused = false
    const draw = frames.pending
    frames.pending = undefined
    draw?.()
  })
}

export async function advanceFlight(page, ms) {
  try {
    await simulateFlight(page, ms)
  } finally {
    await presentFlight(page)
  }
}

// Follow the same cold start as the player, with a separate governor tap.
export async function startTurbine(page) {
  const hud = page.locator('[data-engine]')
  await expect(hud).toHaveAttribute('data-engine', 'off')
  await page.keyboard.down('i')
  await advanceFlight(page, 1450)
  await page.keyboard.up('i')
  await advanceFlight(page, 1650)
  await expect(hud).toHaveAttribute('data-engine', 'idle')
  await page.keyboard.press('i')
  await advanceFlight(page, 1800)
  await expect(hud).toHaveAttribute('data-engine', 'running')
}
