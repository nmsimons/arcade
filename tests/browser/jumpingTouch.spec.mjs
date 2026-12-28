import { installAthleteHeadObserver } from './helpers/athleteHead.mjs'
import { test, expect } from './helpers/test.mjs'
import { blankTrial } from '../../src/games/jumping/level.ts'
import { finishJumpingEntrance, useLevelFixtures, openLevelLink } from './helpers/jumpingLevels.mjs'
import { advanceJumpingSimulation as advance } from './helpers/simulation.mjs'

test.use({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })
async function open(page, level = blankTrial()) {
  await useLevelFixtures(page, [level])
  await installAthleteHeadObserver(page)
  await page.addInitScript(() => {
    window.addEventListener('jumping-athlete-head', ({ detail: { origin } }) => {
      window.touchPlayer = origin
      window.touchMinY = Math.min(window.touchMinY ?? Infinity, origin.y)
    })
  })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await openLevelLink(page, { pauseAt: new Date('2026-01-01T01:00:00Z') }); await finishJumpingEntrance(page)
  await expect(page.getByRole('button', { name: 'Pause game', exact: true })).toBeVisible()
  await advance(page, 100)
  return level
}
const position = page => page.evaluate(() => window.touchPlayer)
async function pointer(page, type, id, x = 700, y = 270) {
  await page.locator('.jumping-game > canvas[role="img"]').evaluate((canvas, p) => canvas.dispatchEvent(new PointerEvent(p.type, {
    pointerType: 'touch', pointerId: p.id, isPrimary: p.id === 1,
    clientX: p.x, clientY: p.y, buttons: p.type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true,
  })), { type, id, x, y })
}
async function flick(page, id, direction) {
  await pointer(page, 'pointerdown', id, 180, 240)
  await page.clock.runFor(32)
  await pointer(page, 'pointermove', id, 180, 240 - direction * 40)
  await page.clock.runFor(32)
  await pointer(page, 'pointerup', id, 180, 240 - direction * 40)
}
async function verticalHold(page, id, direction) {
  await pointer(page, 'pointerdown', id, 180, 240)
  await page.clock.runFor(32)
  await pointer(page, 'pointermove', id, 180, 240 - direction * 40)
  await advance(page, 150)
}

test('a connected controller takes over from held touches until it disconnects', async ({ page }) => {
  test.setTimeout(90000)
  await page.addInitScript(() => {
    window.testPad = { index: 0, id: 'Test controller', connected: false, mapping: 'standard',
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] })
  })
  const level = await open(page)
  const pause = page.getByRole('button', { name: 'Pause game', exact: true })
  const buttons = page.locator('.jumping-gadget-buttons')
  await expect(buttons).toBeVisible()
  await pointer(page, 'pointerdown', 1)
  await advance(page, 440)
  await expect(page.locator('.jumping-touch-contact')).toBeVisible()
  await page.evaluate(() => { window.testPad.connected = true })
  await advance(page, 240)
  await expect(pause).toHaveCount(0)
  await expect(buttons).toHaveCount(0)
  await expect(page.locator('.jumping-touch-feedback')).toHaveCount(0)
  await pointer(page, 'pointerup', 1)
  const rest = await position(page)
  await pointer(page, 'pointerdown', 2)
  await pointer(page, 'pointerup', 2)
  await advance(page, 250)
  expect((await position(page)).y).toBeCloseTo(level.entrance.y, 1)
  expect((await position(page)).x).toBeCloseTo(rest.x, 1)
  await page.evaluate(() => { window.testPad.connected = false })
  await page.clock.runFor(64)
  await expect(page.getByRole('dialog')).toContainText('Controller disconnected')
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await expect(pause).toBeVisible()
  await expect(buttons).toBeVisible()
  await expect(page.locator('.jumping-touch-contact')).toHaveCount(0)
})

test('native tap jumps once; an upward flick gives greater height and gameplay suppresses browser defaults', async ({ page, browserName }) => {
  // Allow for WebKit's software rendering at the iPhone pixel density in CI.
  // WebKit renders in software in CI, at the iPhone's full pixel density since the art draws at the screen's
  // density (1401fea): these took 25 to 37 s before it, and over 60 s after.
  if (browserName === 'webkit') test.setTimeout(150_000)
  const level = await open(page)
  const canvas = page.locator('.jumping-game > canvas[role="img"]')
  const styles = await canvas.evaluate(c => {
    const style = getComputedStyle(c)
    return { action: style.touchAction, select: style.getPropertyValue('-webkit-user-select') || style.userSelect }
  })
  expect(styles).toEqual({ action: 'none', select: 'none' })
  expect(await canvas.evaluate(c => {
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); c.dispatchEvent(e); return e.defaultPrevented
  })).toBe(true)
  await page.touchscreen.tap(426, 240)
  await advance(page, 1300)
  const low = level.entrance.y - await page.evaluate(() => window.touchMinY)
  expect(low).toBeGreaterThan(45); expect(low).toBeLessThan(55)
  expect((await position(page)).y).toBeCloseTo(level.entrance.y, 1)
  await page.evaluate(() => { window.touchMinY = Infinity })
  await flick(page, 1, 1); await advance(page, 1400)
  const high = level.entrance.y - await page.evaluate(() => window.touchMinY)
  expect(high).toBeGreaterThan(190); expect(high).toBeLessThan(225)
  expect((await position(page)).y).toBeCloseTo(level.entrance.y, 1)
  await advance(page, 500)
  await expect(page.locator('.jumping-state')).toHaveText('Ready')
})

test('two fingers walk, run, jump and crouch without switching ownership or jumping on movement release', async ({ page, browserName }, info) => {
  // This longer sequence also needs time for WebKit software rendering at iPhone DPR.
  // WebKit renders in software in CI, at the iPhone's full pixel density since the art draws at the screen's
  // density (1401fea): these took 25 to 37 s before it, and over 60 s after.
  if (browserName === 'webkit') test.setTimeout(150_000)
  const level = await open(page)
  await pointer(page, 'pointerdown', 1)
  await advance(page, 120)
  expect((await position(page)).x).toBeCloseTo(level.entrance.x, 1)
  await advance(page, 500)
  await expect(page.locator('.jumping-touch-contact')).toHaveText('Walk →')
  const walked = await position(page)
  expect(walked.x).toBeGreaterThan(level.entrance.x + 40)
  expect(walked.y).toBeCloseTo(level.entrance.y, 1)
  await pointer(page, 'pointermove', 1, 740, 270); await advance(page, 450)
  await expect(page.locator('.jumping-touch-contact')).toHaveText('Run →')
  const running = await position(page)
  expect(running.x).toBeGreaterThan(walked.x + 130)
  await pointer(page, 'pointerdown', 2, 180, 240); await page.clock.runFor(32)
  await pointer(page, 'pointerup', 2, 180, 240); await advance(page, 1200)
  expect((await position(page)).x).toBeGreaterThan(running.x + 350)
  await expect(page.locator('.jumping-touch-contact')).toHaveText('Run →')
  await verticalHold(page, 2, -1); await advance(page, 350)
  await expect(page.locator('.jumping-state')).toHaveText('Crouching')
  await page.screenshot({ path: info.outputPath('touch-crouch-walk.png') })
  await pointer(page, 'pointerup', 2, 180, 280)
  await pointer(page, 'pointermove', 1, 700, 270); await advance(page, 400)
  await expect(page.locator('.jumping-touch-contact')).toHaveText('Run ←')
  await pointer(page, 'pointerup', 1, 700, 270); await advance(page, 500)
  const stopped = await position(page)
  await advance(page, 300); expect(await position(page)).toEqual(stopped)
  expect(stopped.y).toBeCloseTo(level.entrance.y, 1)
})

test('cancellation, lost capture, pause and rotation clear held movement and queued actions', async ({ page, browserName }, info) => {
  // Match the other long touch sequences at iPhone DPR in software WebKit.
  // WebKit renders in software in CI, at the iPhone's full pixel density since the art draws at the screen's
  // density (1401fea): these took 25 to 37 s before it, and over 60 s after.
  if (browserName === 'webkit') test.setTimeout(150_000)
  const level = await open(page)
  for (const cancel of ['pointercancel', 'lostpointercapture']) {
    await pointer(page, 'pointerdown', 1); await pointer(page, 'pointermove', 1, 740, 270)
    await advance(page, 250)
    await pointer(page, 'pointerdown', 2, 180, 240); await pointer(page, 'pointerup', 2, 180, 240)
    await pointer(page, cancel, 1, 740, 270)
    await advance(page, 400)
    expect((await position(page)).y).toBeCloseTo(level.entrance.y, 1)
    const stopped = await position(page)
    await advance(page, 200); expect(await position(page)).toEqual(stopped)
  }
  await pointer(page, 'pointerdown', 1); await advance(page, 300)
  await page.getByRole('button', { name: 'Pause game', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible()
  expect(await page.locator('.jumping-game > canvas[role="img"]').evaluate(c => getComputedStyle(c).touchAction)).toBe('auto')
  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  const instructions = page.getByRole('region', { name: 'How to play' })
  await expect(instructions).toContainText('Jump higherFlick up')
  await expect(instructions).toContainText('Best with a controller.')
  await expect(instructions).toContainText('Shove button')
  await expect(instructions, 'touch players are not told keyboard keys').not.toContainText('Space')
  await expect(page.getByRole('heading', { name: 'Controls.', exact: true })).toBeInViewport()
  await expect(instructions.getByText('Run', { exact: true }), 'Controls opens on the first row').toBeInViewport()
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeInViewport()
  await page.screenshot({ path: info.outputPath('touch-controls.png') })
  await page.getByText('Let go', { exact: true }).scrollIntoViewIfNeeded()
  await expect(page.getByText('Let go', { exact: true })).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeInViewport()
  const tools = instructions.getByText('Shove things and bots', { exact: true })
  await tools.scrollIntoViewIfNeeded()
  await expect(tools).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeInViewport()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Resume/ }).click()
  await pointer(page, 'pointerup', 1); await advance(page, 500)
  const resumed = await position(page)
  await advance(page, 300); expect(await position(page)).toEqual(resumed)
  expect(resumed.y).toBeCloseTo(level.entrance.y, 1)
  await pointer(page, 'pointerdown', 1); await advance(page, 200)
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')))
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toContainText('orientation changed')
})

test('vertical holds climb and descend a ladder; a down flick lets go and a tap jumps away', async ({ page, browserName }, info) => {
  // Match the other long touch sequences at iPhone DPR in software WebKit.
  // WebKit renders in software in CI, at the iPhone's full pixel density since the art draws at the screen's
  // density (1401fea): these took 25 to 37 s before it, and over 60 s after.
  if (browserName === 'webkit') test.setTimeout(150_000)
  const level = blankTrial()
  level.climbables.ladders = [{ x: level.entrance.x, top: 600, bottom: level.entrance.y, platform: -1, side: 1 }]
  await open(page, level)
  await verticalHold(page, 1, 1); await advance(page, 550)
  await expect(page.locator('.jumping-state')).toHaveText('Ladder · ascending')
  const upper = await position(page)
  expect(upper.y).toBeLessThan(level.entrance.y - 30)
  await pointer(page, 'pointerup', 1, 180, 200)
  await verticalHold(page, 1, -1); await advance(page, 200)
  const lower = await position(page)
  expect(lower.y).toBeGreaterThan(upper.y + 12)
  await pointer(page, 'pointerup', 1, 180, 280)
  await flick(page, 1, -1); await page.clock.runFor(32)
  await expect(page.locator('.jumping-touch-contact')).toHaveCount(0)
  await advance(page, 100)
  await expect(page.locator('.jumping-state')).toHaveText('Falling')
  await advance(page, 600)
  await verticalHold(page, 1, 1); await advance(page, 400)
  await pointer(page, 'pointerup', 1, 180, 200)
  const beforeJump = await position(page)
  await page.touchscreen.tap(426, 240); await advance(page, 128)
  expect((await position(page)).y).toBeLessThan(beforeJump.y - 30)
  await expect(page.locator('.jumping-state')).toHaveText('Rising')
  await page.screenshot({ path: info.outputPath('touch-ladder-jump.png') })
})

test('trusted simultaneous contacts retain capture when the action finger lifts', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native multitouch injection requires Chromium CDP; WebKit covers native taps and adapter sequences.')
  const level = await open(page)
  await page.evaluate(() => {
    window.touchNativeIds = []
    document.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') window.touchNativeIds.push(e.pointerId)
    })
  })
  const session = await page.context().newCDPSession(page)
  const mover = { id: 1, x: 700, y: 270 }, action = { id: 2, x: 180, y: 240 }
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [mover] })
  await advance(page, 180)
  mover.x = 740
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [mover] })
  await advance(page, 250)
  await expect(page.locator('.jumping-touch-contact')).toHaveText('Run →')
  expect((await position(page)).x).toBeGreaterThan(level.entrance.x + 50)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [mover, action] })
  await page.clock.runFor(32)
  expect(await page.locator('.jumping-game > canvas[role="img"]').evaluate(c => window.touchNativeIds.map(id => c.hasPointerCapture(id)))).toEqual([true, true])
  // Release the action contact while retaining the captured movement contact.
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [action] })
  await advance(page, 200)
  await expect(page.locator('.jumping-touch-contact')).toHaveText('Run →')
  expect((await position(page)).y).toBeLessThan(level.entrance.y - 30)
  expect(await page.locator('.jumping-game > canvas[role="img"]').evaluate(c => c.hasPointerCapture(window.touchNativeIds[0]))).toBe(true)
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await advance(page, 1000)
  await expect(page.locator('.jumping-touch-contact')).toHaveCount(0)
  const stopped = await position(page)
  await advance(page, 250)
  expect(await position(page)).toEqual(stopped)
  expect(stopped.y).toBeCloseTo(level.entrance.y, 1)
  await session.detach()
})
