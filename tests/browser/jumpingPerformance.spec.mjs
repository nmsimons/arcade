import { test, expect } from './helpers/test.mjs'
import { useLevelFixtures, openLevelLink } from './helpers/jumpingLevels.mjs'
import { FIRST_LEVEL } from '../helpers/jumping-fixtures.mjs'

test('the title and pause menus hold the world, repaint on resize and resume drawing on play', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto('/lab')
  const canvas = page.locator('.jumping-game > canvas[role="img"]')
  const start = page.getByRole('dialog', { name: 'Game start', exact: true })
  await expect(start).toBeVisible()
  // The game sets the world transform before either Canvas or WebGL draws.
  await canvas.evaluate(async node => {
    await document.fonts.ready
    const ctx = node.getContext('2d'), set = ctx.setTransform.bind(ctx)
    window.worldTransforms = 0
    ctx.setTransform = (...args) => { window.worldTransforms++; return set(...args) }
  })
  const draws = () => page.evaluate(() => window.worldTransforms)
  const held = async () => {
    const before = await page.evaluate(async () => {
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      await frame(); await frame()
      const count = window.worldTransforms
      for (let i = 0; i < 6; i++) await frame()
      return count
    })
    expect(await draws()).toBe(before)
  }
  await held()
  const beforeRestore = await draws()
  await canvas.dispatchEvent('contextrestored', { bubbles: false })
  await expect.poll(draws).toBeGreaterThan(beforeRestore)
  await held()
  await start.getByRole('button', { name: /^Start/ }).click()
  await expect(canvas).toBeFocused()
  await expect.poll(draws).toBeGreaterThan(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Resume/ }).first()).toBeVisible()
  await held()
  const beforeResize = await draws()
  await page.setViewportSize({ width: 740, height: 400 })
  await expect.poll(draws).toBeGreaterThan(beforeResize)
  await held()
  const beforeResume = await draws()
  await page.keyboard.press('Escape')
  await expect.poll(draws).toBeGreaterThan(beforeResume)
})

test('the title repaints after a WebGL context loss and then holds the recovered 3D frame', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto('/lab')
  await expect(page.getByRole('dialog', { name: 'Game start', exact: true })).toBeVisible()
  const canvas = page.locator('.jumping-webgl-canvas')
  const ready = await page.evaluate(() => {
    if (!window.jumpingWorld3D) return false
    window.loss = document.querySelector('.jumping-webgl-canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    return !!window.loss
  })
  test.skip(!ready, 'This test needs hardware WebGL and WEBGL_lose_context')
  await expect(canvas).toBeVisible()
  const frames = () => page.evaluate(() => window.jumpingWorld3D.frames)
  const before = await frames()
  await page.evaluate(() => window.loss.loseContext())
  await expect(canvas).toBeHidden()
  await page.evaluate(() => window.loss.restoreContext())
  await expect(canvas).toBeVisible()
  await expect.poll(frames).toBeGreaterThan(before)
  const restored = await frames()
  await page.evaluate(async () => {
    for (let i = 0; i < 8; i++) await new Promise(resolve => requestAnimationFrame(resolve))
  })
  expect(await frames()).toBe(restored)

  // A failed target uses Canvas's smaller pixel budget. The first 3D frame
  // that succeeds still has that size, so the next must restore the 1× grid.
  const world = page.locator('.jumping-game > canvas[role="img"]')
  await page.evaluate(() => {
    const gl = WebGL2RenderingContext.prototype
    window.statusBeforeFailure = gl.checkFramebufferStatus
    gl.checkFramebufferStatus = function () { return this.FRAMEBUFFER_INCOMPLETE_ATTACHMENT }
  })
  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect(canvas).toBeHidden()
  await expect(world).toHaveJSProperty('width', 960)
  await page.evaluate(() => { WebGL2RenderingContext.prototype.checkFramebufferStatus = window.statusBeforeFailure })
  await expect.poll(frames, { timeout: 20_000 }).toBeGreaterThan(restored)
  await expect(world).toHaveJSProperty('width', 1920)
})

for (const { savedPreference, nightMode } of [
  { savedPreference: null, nightMode: true },
  { savedPreference: 'false', nightMode: true },
  { savedPreference: 'true', nightMode: true },
  { savedPreference: null, nightMode: false },
  { savedPreference: 'false', nightMode: false },
  { savedPreference: 'true', nightMode: false },
]) {
  test(`production adapts lighting with preference ${savedPreference ?? 'default'} at ${nightMode ? 'night' : 'day'} and hides developer tools`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 })
    const level = structuredClone(FIRST_LEVEL)
    level.version = 2
    level.lighting = { nightMode, ambient: 25, lights: [] }
    await useLevelFixtures(page, [level])
    await page.addInitScript(value => {
      localStorage.setItem('jumping:performance-monitor', 'true')
      if (value !== null) localStorage.setItem('jumping:lighting-performance-mode', value)
      Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 })
    }, savedPreference)
    await page.clock.install()
    await openLevelLink(page)
    const canvas = page.locator('.jumping-game > canvas[role="img"]')
    await expect(canvas).toBeFocused()
    const fullPixels = await canvas.evaluate(c => c.width * c.height)
    expect(fullPixels).toBeGreaterThan(640 * 360)
    await page.evaluate(() => {
      window.requestAnimationFrame = callback => window.setTimeout(() => callback(performance.now()), 100)
      window.cancelAnimationFrame = id => window.clearTimeout(id)
    })
    await page.clock.runFor(3200)
    await page.keyboard.press('Backquote')
    await expect(page.getByRole('dialog', { name: 'Developer panel' })).toHaveCount(0)
    await page.clock.runFor(600)
    await expect(page.getByRole('complementary', { name: 'Performance monitor' })).toHaveCount(0)
    const adaptive = savedPreference !== 'false'
    const pixels = await canvas.evaluate(c => c.width * c.height)
    if (adaptive) expect(pixels).toBeLessThan(fullPixels)
    else expect(pixels).toBe(fullPixels)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible()
    await expect(page.getByRole('switch', { name: /Performance monitor|Performance mode/ })).toHaveCount(0)
    await expect(page.locator('#jumping-performance-mode-help')).toHaveCount(0)
    await page.keyboard.press('Backquote')
    await expect(page.getByRole('dialog', { name: 'Developer panel' })).toHaveCount(0)
    await expect(page.getByRole('complementary', { name: 'Performance monitor' })).toHaveCount(0)
    expect(await page.evaluate(() => [localStorage.getItem('jumping:performance-monitor'), localStorage.getItem('jumping:lighting-performance-mode')]))
      .toEqual(['true', savedPreference])
    await page.getByRole('button', { name: 'Resume', exact: false }).click()
    await expect(canvas).toBeFocused()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Restart level', exact: true }).click()
    await expect(canvas).toBeFocused()
    await page.clock.runFor(200)
    expect(await canvas.evaluate(c => c.width * c.height)).toBe(fullPixels)
  })
}

test('a controller pause shows the opt-in local frame report after playing Orientation', async ({ page }) => {
  await page.addInitScript(() => {
    window.testPad = { index: 0, id: 'Movement pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.testPad] })
  })
  await page.goto('/lab?hitches=1')
  const start = page.getByRole('dialog', { name: 'Game start', exact: true })
  await start.getByRole('button', { name: /^Start/ }).click()
  await expect(page.getByRole('img', { name: 'Orientation' })).toBeFocused()
  await page.evaluate(async () => {
    window.testPad.axes[0] = 1
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
    window.testPad.buttons[9] = { pressed: true, value: 1 }
  })
  const paused = page.getByRole('dialog', { name: 'Game paused' })
  await expect(paused).toContainText(/frames ≥50 ms.*Worst \d+ ms.*draw \d+, between frames \d+ ms/)
})
