import { test, expect } from './helpers/test.mjs'
import { unlockJumpingLevels, useLevelFixtures } from './helpers/jumpingLevels.mjs'
import { blankTrial } from '../../src/games/jumping/level.ts'
import { FIRST_LEVEL } from '../helpers/jumping-fixtures.mjs'

const slow = blankTrial()
slow.id = 'slow-security-fixture'; slow.name = 'Complex rope'
slow.width = 4000; slow.goal.x = 3800
slow.climbables.ropes = [{ x: 1200, y: 100, length: 2000, segments: 250 }]
slow.platforms = Array.from({ length: 12 }, (_, i) => ({ x: 900 + i % 2 * 40, y: 200 + i * 5, w: 600, h: 20 }))

// With `stall`, the first level worker starts but never answers: how long the complex rope really takes depends
// on the machine (a fast Mac finishes it inside LEVEL_PREPARATION_TIMEOUT), so the timeout and cancel paths are
// forced. Later levels prepare normally.
async function trackWorkers(page, { stall = false } = {}) {
  await page.addInitScript(stall => {
    const NativeWorker = Worker
    window.levelWorkers = []
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args)
        // Thumbnails now prepare lighting too; track only playable-level work.
        if (!String(args[0]).includes('ropeLayout.worker')) return
        if (stall && !window.levelWorkers.length) {
          let handler = null
          super.onmessage = event => { if ('ready' in event.data) handler?.call(this, event) }
          Object.defineProperty(this, 'onmessage', { get: () => handler, set: value => { handler = value } })
        }
        const entry = { terminated: false }; window.levelWorkers.push(entry)
        const terminate = this.terminate.bind(this)
        this.terminate = () => { entry.terminated = true; terminate() }
      }
    }
  }, stall)
}

test('complex imported geometry cannot block the picker and preparation can be cancelled', async ({ page }) => {
  await useLevelFixtures(page, [slow, FIRST_LEVEL]); await trackWorkers(page, { stall: true })
  await unlockJumpingLevels(page, [slow, FIRST_LEVEL])
  await page.goto('/lab/library')
  const card = page.getByRole('button', { name: 'Level 1: Complex rope', exact: true })
  await expect(card).toBeVisible()
  await expect.poll(() => card.locator('canvas:not(.jumping-webgl-canvas)').evaluate(canvas => canvas.width)).toBeGreaterThan(1)
  expect(await page.evaluate(() => window.levelWorkers)).toEqual([])
  await card.click()
  await expect(page.getByRole('dialog', { name: 'Preparing level' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(card).toBeVisible()
  expect(await page.evaluate(() => window.levelWorkers.every(worker => worker.terminated))).toBe(true)
  await page.getByRole('button', { name: 'Level 2: First Leap', exact: true }).click()
  await expect(page.getByRole('img', { name: 'First Leap: reach the exit' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Restart level', exact: true }).click()
  await expect(page.getByRole('img', { name: 'First Leap: reach the exit' })).toBeFocused()
})

test('a stalled level times out cleanly and leaves other levels playable', async ({ page }) => {
  await useLevelFixtures(page, [slow, FIRST_LEVEL]); await trackWorkers(page, { stall: true })
  await unlockJumpingLevels(page, [slow, FIRST_LEVEL])
  await page.goto('/lab/library')
  await page.getByRole('button', { name: 'Level 1: Complex rope', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Preparing level' })).toBeVisible()
  await expect(page.locator('.jumping-route-notice')).toContainText('took too long', { timeout: 10_000 })
  expect(await page.evaluate(() => window.levelWorkers.every(worker => worker.terminated))).toBe(true)
  await page.getByRole('button', { name: 'Level 2: First Leap', exact: true }).click()
  await expect(page.getByRole('img', { name: 'First Leap: reach the exit' })).toBeFocused()
})

test('offscreen thumbnails allocate pixels only when scrolled into view', async ({ page }) => {
  const levels = Array.from({ length: 40 }, (_, i) => ({ ...FIRST_LEVEL, id: `level-${i}`, name: `Level ${i}` }))
  await useLevelFixtures(page, levels)
  await unlockJumpingLevels(page, levels)
  await page.goto('/lab/library')
  const thumbnails = page.locator('.jumping-level-browser .jumping-level-card .level-thumbnail'), first = thumbnails.first(), last = thumbnails.last()
  // Drawing a thumbnail's worn wall takes a while under CI's software rendering; what matters here is which
  // thumbnails hold pixels, not how soon they are drawn.
  const drawn = { timeout: 30000 }
  await expect.poll(() => first.evaluate(canvas => canvas.width), drawn).toBeGreaterThan(1)
  await expect.poll(() => last.evaluate(canvas => canvas.width)).toBe(1)
  await last.scrollIntoViewIfNeeded()
  await expect.poll(() => last.evaluate(canvas => canvas.width), drawn).toBeGreaterThan(1)
  await expect.poll(() => first.evaluate(canvas => canvas.width)).toBe(1)
})

test('Back during preparation cancels it and Forward prepares the requested level again', async ({ page }) => {
  await useLevelFixtures(page, [slow]); await trackWorkers(page)
  await page.goto('/lab/library')
  const card = page.getByRole('button', { name: 'Level 1: Complex rope', exact: true })
  await card.click()
  await expect(page.getByRole('dialog', { name: 'Preparing level' })).toBeVisible()
  await page.goBack()
  await expect(card).toBeVisible()
  expect(await page.evaluate(() => window.levelWorkers.every(worker => worker.terminated))).toBe(true)
  await page.goForward()
  await expect(page.getByRole('dialog', { name: 'Preparing level' })).toBeVisible()
  expect(await page.evaluate(() => window.levelWorkers.length)).toBe(2)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(card).toBeVisible()
  expect(await page.evaluate(() => window.levelWorkers.every(worker => worker.terminated))).toBe(true)
})
