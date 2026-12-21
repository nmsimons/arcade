import { test, expect } from './helpers/test.mjs'
import { installFlightClock, pauseFlight, simulateFlight } from './helpers/chopperValley.mjs'

// Read the world before WebGL discards its buffer. The separate chart,
// labels and instruments must not be able to satisfy this check.
async function sample(page, ms) {
  await simulateFlight(page, ms)
  return page.evaluate(() => {
    window.flightRendering.pending()
    const canvas = document.querySelector('.chopper-valley-world')
    const gl = canvas.getContext('webgl2')
    const pixels = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    let light = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const contrast = Math.min(pixels[i + 1], pixels[i + 2]) - pixels[i]
      if (contrast > 42) light += contrast
    }
    return light
  })
}

for (const school of [true, false]) {
  test((school ? 'the hover lesson' : 'the sling pickup') + ' pulses in the world and clears for navigation', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 500 })
    await installFlightClock(page)
    if (school) await page.addInitScript(() => {
      localStorage.setItem('chopper-valley:flight-school:v1', JSON.stringify({ completed: ['start'], current: 'hover', leg: 0 }))
    })
    await page.goto(school ? '/chopper-valley/training?start=helipad' : '/chopper-valley/blackwood?practice=tether')
    const hud = page.locator('canvas[data-flight]')
    await expect(hud).toHaveAttribute('data-pad', school ? 'Alpha' : 'Mill yard', { timeout: 15000 })
    await pauseFlight(page)
    if (!school) await page.keyboard.press('p')
    const pulses = []
    for (let i = 0; i < 4; i++) pulses.push(await sample(page, 480))
    await page.keyboard.down('c')
    const chart = await sample(page, 60)
    await expect(hud).toHaveAttribute('data-chart', 'valley')
    await page.keyboard.up('c')
    const restored = await sample(page, 60)
    await page.keyboard.press('m')
    const manual = await sample(page, 60)
    expect(Math.min(...pulses, restored)).toBeGreaterThan(Math.max(chart, manual) + 5000)
    expect(Math.max(...pulses)).toBeGreaterThan(Math.min(...pulses) * 1.15)
  })
}
