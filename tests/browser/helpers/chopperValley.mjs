import { expect } from '@playwright/test'
import { advanceSimulation } from './simulation.mjs'

// Follow the same cold start as the player, with a separate governor tap.
export async function startTurbine(page) {
  const hud = page.locator('[data-engine]')
  await expect(hud).toHaveAttribute('data-engine', 'off')
  await page.keyboard.down('i')
  await advanceSimulation(page, 1450)
  await page.keyboard.up('i')
  await advanceSimulation(page, 1650)
  await expect(hud).toHaveAttribute('data-engine', 'idle')
  await page.keyboard.press('i')
  await advanceSimulation(page, 1800)
  await expect(hud).toHaveAttribute('data-engine', 'running')
}
