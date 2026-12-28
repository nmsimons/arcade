import { readFile } from 'node:fs/promises'
import { test, expect } from './helpers/test.mjs'
import { followLevelLink, openLevelLink, useLevelFixtures, unlockJumpingLevels } from './helpers/jumpingLevels.mjs'
import { FIRST_LEVEL, CAMPAIGN } from '../helpers/jumping-fixtures.mjs'
import { REPULSOR_BOT_SIZE } from '../../src/games/jumping/repulsorBotRig.ts'

test('slow worker loading does not consume the level geometry budget', async ({ page, context }) => {
  test.setTimeout(25000)
  await useLevelFixtures(page, [FIRST_LEVEL])
  let delayed = false
  await context.route('**/*ropeLayout.worker*', async route => {
    if (!delayed) {
      delayed = true
      await new Promise(resolve => setTimeout(resolve, 6000))
    }
    await route.continue()
  })
  await openLevelLink(page)
  await expect(page.getByRole('dialog', { name: 'Preparing level' })).toBeVisible()
  await expect(page.getByRole('img', { name: `${FIRST_LEVEL.name}: reach the exit`, exact: true })).toBeFocused({ timeout: 15000 })
  expect(delayed).toBe(true)
  await expect(page.locator('.jumping-route-notice')).toHaveCount(0)
})

test('the level worker sends a playable room before its two navigation graphs', async ({ page }) => {
  const level = JSON.parse(await readFile(new URL('../fixtures/jumping/quarantine-ii-rbot-water.json', import.meta.url), 'utf8'))
  await useLevelFixtures(page, [level])
  await page.addInitScript(() => {
    window.preparation = []
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', ({ data }) => {
          if (data?.result?.run) window.preparation.push(data.result.level.id)
          if (data?.graphs) window.preparation.push(data.graphs.filter(graph => graph.nodes.length && graph.edges.some(edges => edges.length))
            .map(graph => graph.size).sort())
        })
      }
    }
  })
  await openLevelLink(page)
  await expect(page.getByRole('img', { name: `${level.name}: reach the exit`, exact: true })).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.preparation)).toEqual([level.id, [1, REPULSOR_BOT_SIZE]])
})

test('different prepared levels can be opened repeatedly in one session', async ({ page }) => {
  test.setTimeout(60000)
  const escapade = JSON.parse(await readFile(new URL('../../public/levels/jumping/escapade.jump-level.json', import.meta.url), 'utf8'))
  const levels = [FIRST_LEVEL, CAMPAIGN[1], escapade]
  await useLevelFixtures(page, levels)
  await unlockJumpingLevels(page, levels)
  await openLevelLink(page)
  // Each level opens from its link inside the running game, paused before the next one.
  for (let repeat = 0; repeat < 2; repeat++) for (const [index, level] of levels.entries()) {
    if (repeat || index) await followLevelLink(page, `0${index}-fixture.json`)
    await expect(page.getByRole('img', { name: `${level.name}: reach the exit`, exact: true })).toBeFocused()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Game paused', exact: true })).toBeVisible()
  }
})
