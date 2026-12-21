import { expect } from '@playwright/test'
import { advanceSimulation } from './simulation.mjs'

// Pause at a known instant. WebGL startup on a software renderer can take
// longer than the interval between sampling Date.now and scheduling a pause.
export async function installFlightClock(page) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.addInitScript(() => { window.flightRendering = { paused: false } })
}

export async function pauseFlight(page) {
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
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
