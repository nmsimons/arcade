import { test, expect } from './helpers/test.mjs'
import { installFlightClock, installFlightPad, pauseFlight, presentFlight, simulateFlight } from './helpers/chopperValley.mjs'
import { saveKey } from '../../src/games/chopperValley/autosave.ts'

async function practice(page, name) {
  await installFlightClock(page)
  await installFlightPad(page)
  await page.addInitScript(key => localStorage.setItem(key, 'real summer'), saveKey)
  await page.goto('/chopper-valley/blackwood?practice=' + name)
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeVisible({ timeout: 15000 })
  await pauseFlight(page)
  await page.keyboard.press('p')
  await simulateFlight(page, 480)
  return async (ms, button = -1, x = 0, trigger = 0) => {
    await page.evaluate(({ button, x, trigger }) => {
      window.testPad.axes = [x, 0, 0, 0]
      window.testPad.buttons.forEach((b, i) => {
        b.pressed = i === button
        b.value = i === 7 ? trigger : Number(b.pressed)
      })
    }, { button, x, trigger })
    await simulateFlight(page, ms)
    await presentFlight(page)
  }
}

test('a controller can inspect and leave a span without reporting anything', async ({ page }) => {
  const control = await practice(page, 'missing-marker')
  const hud = page.locator('canvas[data-day]')
  await control(150, 0)
  await expect(hud).toHaveAttribute('data-lens', 'span')
  await control(200, -1, 1)
  await control(170, 14)
  await expect(hud).toHaveAttribute('data-lens', '')
  await expect(hud).toHaveAttribute('data-pad', 'Span 1')
  await expect(page.locator('.valley-task')).toContainText('A / ×')
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe('real summer')
})

test('a manual skid approach can finish the clamp in stationary hover and still needs the flight home', async ({ page }) => {
  const control = await practice(page, 'hot-connection')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-hover', 'off')
  // Pick up the collective, descend, then check the slide with opposite cyclic.
  await control(284, -1, .62, .6)
  await control(1684, -1, .62, .32)
  await control(1534, -1, 0, .32)
  await control(834, -1, -.46, .32)
  await control(234, -1, 0, .36)
  await expect(page.locator('.valley-task')).toContainText('Down')
  await control(984, -1, 0, .69)
  await control(2484, -1, 0, .6)
  await expect(hud).toHaveAttribute('data-hover', 'off')
  await control(160, 4)
  await expect(hud).toHaveAttribute('data-hover', 'on')
  await expect(page.locator('.valley-task')).toContainText('Hold steady')
  // A held stick cannot move the captured hover point.
  await control(4900, -1, 1)
  await expect(page.locator('.valley-task')).toContainText('New clamp')
  await expect(page.locator('.chopper-valley-tip')).toContainText('Release auto-hover')
  await expect(hud).toHaveAttribute('data-pad', 'Dam works')
  await expect(hud).toHaveAttribute('data-jobs', '0')
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe('real summer')
})

test('the inspection optics keep both remaining balls readable on every span in portrait', async ({ page }) => {
  await page.route('**/line-optics', route => route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await page.goto('/line-optics')
  const evidence = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { spanView } = await import('/src/games/chopperValley/view.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { highLine, missingBall } = await import('/src/games/chopperValley/lineSurvey.ts')
    const canvas = document.querySelector('canvas')
    canvas.width = 195
    canvas.height = 380
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, stencil: true })
    const renderer = createRenderer(gl)
    const f = practiceSession('missing-marker').flight
    const seeds = new Map()
    for (let i = 0; i <= 80; i++) {
      f.day.morning.season.seed = i
      seeds.set(missingBall(f.day), i)
    }
    const full = [], gaps = []
    for (const [index, span] of highLine.entries()) {
      const v = spanView(390, 760, index)
      for (const gap of span.balls) {
        f.day.morning.season.seed = seeds.get(gap)
        renderer.draw(f, v, 0, false)
        for (const ball of span.balls) {
          const { x, y } = v.project(...ball)
          const pixels = new Uint8Array(9 * 9 * 4)
          gl.readPixels(Math.round(x / 2) - 4, Math.round(380 - y / 2) - 4, 9, 9, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          let orange = 0
          for (let i = 0; i < pixels.length; i += 4)
            if (pixels[i] > 172 && pixels[i] - pixels[i + 1] > 63 && pixels[i] - pixels[i + 2] > 110) orange++
          if (ball === gap) gaps.push(orange)
          else full.push(orange)
        }
      }
    }
    renderer.dispose()
    return { full, gaps }
  })
  expect(evidence.gaps).toEqual(Array(24).fill(0))
  expect(Math.min(...evidence.full)).toBeGreaterThan(6)
})
