import { test, expect } from './helpers/test.mjs'
import { finishJumpingEntrance, openLevelLink, useLevelFixtures } from './helpers/jumpingLevels.mjs'
import { blankTrial } from '../../src/games/jumping/level.ts'

// A direction held through a pause or a restart carries on (input.ts): the player should not have to let go of it.
const level = { ...blankTrial(), name: 'Long room', width: 4000 }
const last = page => page.evaluate(() => window.jumpingMotion.read().recent.at(-1))
const canvas = page => page.locator('canvas:not(.jumping-webgl-canvas)')
async function open(page, controller) {
  if (controller) await page.addInitScript(() => {
    window.testPad = { index: 0, id: 'Held stick', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.testPad] })
  })
  await useLevelFixtures(page, [level])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await openLevelLink(page, { query: '?motionDebug=1&renderControl=1', pauseAt: new Date('2026-01-01T01:00:00Z') })
}
const button = async (page, index) => {
  await page.evaluate(i => { window.testPad.buttons[i] = { pressed: true, value: 1 } }, index); await page.clock.runFor(48)
  await page.evaluate(i => { window.testPad.buttons[i] = { pressed: false, value: 0 } }, index); await page.clock.runFor(48)
}

for (const device of ['keyboard', 'controller']) test(`${device}: a direction held through course start, Resume and Restart moves the robot at once`, async ({ page }) => {
  const pad = device === 'controller', paused = page.getByRole('dialog', { name: 'Game paused' })
  await open(page, pad)
  const hold = on => pad ? page.evaluate(x => { window.testPad.axes[0] = x }, on ? 1 : 0) : on ? page.keyboard.down('d') : page.keyboard.up('d')
  const pause = () => pad ? button(page, 9) : page.keyboard.press('Escape')
  // Held from before the course opens and through its entrance.
  if (pad) await page.clock.runFor(48)
  await hold(true)
  await finishJumpingEntrance(page); await page.clock.runFor(160)
  const started = await last(page)
  expect(started.vx, 'course start').toBeGreaterThan(50)
  await pause(); await expect(paused).toBeVisible(); await page.clock.runFor(200)
  await pause(); await expect(paused).toHaveCount(0); await expect(canvas(page)).toBeFocused()
  await page.clock.runFor(160)
  const resumed = await last(page)
  expect(resumed.vx, 'Resume').toBeGreaterThan(50); expect(resumed.x).toBeGreaterThan(started.x)
  await pause(); await expect(paused).toBeVisible()
  await page.getByRole('button', { name: 'Restart level', exact: true }).click()
  await expect(canvas(page)).toBeFocused()
  await finishJumpingEntrance(page); await page.clock.runFor(160)
  const restarted = await last(page)
  expect(restarted.vx, 'Restart').toBeGreaterThan(50); expect(restarted.x).toBeLessThan(resumed.x)
  // Letting go stops it, as ever.
  await hold(false); await page.clock.runFor(800)
  expect((await last(page)).vx).toBeCloseTo(0)
  // Let go of while paused, it does not carry on.
  await hold(true); await page.clock.runFor(160); await pause(); await expect(paused).toBeVisible()
  await hold(false); await page.clock.runFor(100)
  await pause(); await expect(paused).toHaveCount(0); await page.clock.runFor(800)
  expect((await last(page)).vx).toBeCloseTo(0)
})

test('a held Jump and Up wait for a fresh press after a pause', async ({ page }) => {
  await open(page, false); await finishJumpingEntrance(page); await page.clock.runFor(48)
  const paused = page.getByRole('dialog', { name: 'Game paused' })
  await page.keyboard.down('d'); await page.keyboard.down('w'); await page.keyboard.down('Space')
  // Down again, from the jump before the pause.
  await page.clock.runFor(1500); expect((await last(page)).signals.grounded).toBe(true)
  await page.keyboard.press('Escape'); await expect(paused).toBeVisible(); await page.clock.runFor(100)
  await page.keyboard.press('Escape'); await expect(paused).toHaveCount(0)
  await page.clock.runFor(300)
  const frames = await page.evaluate(() => window.jumpingMotion.read().recent)
  expect(frames.every(frame => !frame.input.jump && !frame.input.climb && frame.signals.grounded)).toBe(true)
  expect(frames.at(-1).vx).toBeGreaterThan(50)
})
