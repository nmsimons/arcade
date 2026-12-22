import { readFileSync } from 'node:fs'

import { expect } from './test.mjs'

// Briefs and conditions can change independently of presentation.
export const book = JSON.parse(
  readFileSync(new URL('../../../public/stories/blackwood.json', import.meta.url), 'utf8'),
)

export async function greetInPractice(game, person, mood) {
  const hud = game.locator('canvas[data-day]')
  await expect(game.locator('.chopper-valley-tip')).toContainText('Greet', { timeout: 25000 })
  await expect(hud).toHaveAttribute('data-greeting', '')
  await game.keyboard.press('e')
  await expect(hud).toHaveAttribute('data-greeting', person)
  await expect(hud).toHaveAttribute('data-mood', mood)
  await expect(game.locator('.valley-talk')).toHaveCount(0)
}
