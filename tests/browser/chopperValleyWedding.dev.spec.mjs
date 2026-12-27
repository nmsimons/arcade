import { test, expect } from './helpers/test.mjs'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { advanceFlight, installFlightClock, pauseFlight, simulateFlight } from './helpers/chopperValley.mjs'

test('Jason walks into the wedding photo without changing the real summer', async ({ page }, info) => {
  test.setTimeout(75_000)
  const key = 'chopper-valley:blackwood:day:2'
  await page.addInitScript(key => localStorage.setItem(key, 'real shift'), key)
  // Compare the actual film, before the paper frame and HUD are drawn.
  await page.addInitScript(() => {
    const encode = HTMLCanvasElement.prototype.toDataURL
    window.weddingPrints = []
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      if (args[0] === 'image/jpeg' && this.width === 288 && this.height === 192) {
        const pixels = this.getContext('2d').getImageData(0, 0, 288, 192).data
        const color = (x, y) => Array.from(pixels.slice((y * 288 + x) * 4, (y * 288 + x) * 4 + 3))
        window.weddingPrints.push({ aisle: color(144, 165), gap: color(183, 117) })
      }
      return encode.apply(this, args)
    }
  })
  await installFlightClock(page)
  await page.goto('/chopper-valley/blackwood?practice=wedding')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '42', { timeout: 15_000 })
  await pauseFlight(page)
  await advanceFlight(page, 1200)
  await page.screenshot({ path: info.outputPath('aisle.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 1100)
  await page.screenshot({ path: info.outputPath('vows.png') })
  await expect(page.locator('body')).toContainText(dialogue.wedding.firstNight)
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press('e')
    await simulateFlight(page, 920)
  }
  await advanceFlight(page, 120)
  await expect(page.locator('body')).toContainText(dialogue.wedding.switchback)
  await page.screenshot({ path: info.outputPath('camera.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 350)
  await page.clock.runFor(40)
  await advanceFlight(page, 420)
  await page.screenshot({ path: info.outputPath('first.png') })
  await expect(page.locator('body')).toContainText(dialogue.wedding.gap)
  for (const [key, ms] of [['w', 5450], ['d', 665]]) {
    await page.keyboard.down(key)
    await simulateFlight(page, ms)
    await page.keyboard.up(key)
    await advanceFlight(page, 400)
  }
  await page.keyboard.press('e')
  await advanceFlight(page, 350)
  await page.clock.runFor(40)
  await advanceFlight(page, 420)
  await page.screenshot({ path: info.outputPath('group.png') })
  await expect(page.locator('body')).toContainText(dialogue.wedding.everybody)
  await advanceFlight(page, 7300)
  await page.screenshot({ path: info.outputPath('mingling.png') })
  const photos = await page.evaluate(() => window.weddingPrints)
  expect(photos).toHaveLength(2)
  // Val's own camera mustn't block the light-colored aisle. Jason's
  // brown jacket should take the place of grass in the second shot.
  for (const photo of photos) expect(photo.aisle[0]).toBeGreaterThan(140)
  expect(photos[0].gap[1]).toBeGreaterThan(photos[1].gap[1])
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('real shift')
})
