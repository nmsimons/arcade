import { _electron as electron, test, expect } from '@playwright/test'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { desktopRuntime, desktopTarget } from '../../desktop/packaging.mjs'
import { dayKey } from '../../desktop/steam.mjs'
import { fileStorage } from '../../desktop/save-store.mjs'
import { summerMorning } from '../../src/games/chopperValley/workingDay.ts'
import { installFlightClock, installFlightPad, pauseFlight } from '../browser/helpers/chopperValley.mjs'

const root = resolve(import.meta.dirname, '../..')
const stable = process.env.ARCADE_TEST_STABLE === '1'
const runtime = desktopRuntime('chopper-valley', stable)
const softwareGL = process.platform === 'linux' && process.env.GITHUB_ACTIONS === 'true'
// SwiftShader draws each profile change and the full refresh-rate sequence
// on the CPU. Keep the frame counts and individual interaction limits intact.
const graphicsTimeout = softwareGL ? 450000 : 150000
const packaged = stable || process.env.ARCADE_TEST_PACKAGED === '1' || !!process.env.ARCADE_TEST_EXECUTABLE
const target = desktopTarget(JSON.parse(readFileSync(join(root, 'release/products/chopper-valley.json'))))
const executablePath = process.env.ARCADE_TEST_EXECUTABLE || (packaged
  ? join(root, 'desktop/out', runtime.subdirectory, target.directory, target.executable)
  : createRequire(join(root, 'desktop/package.json'))(runtime.dependency))

async function start(dir) {
  const args = packaged ? [] : [join(root, 'desktop')]
  if (softwareGL) args.unshift('--use-gl=angle', '--use-angle=swiftshader')
  const env = { ...process.env, ARCADE_PRODUCT: 'chopper-valley', ARCADE_USER_DATA: dir }
  for (const key of ['ELECTRON_RUN_AS_NODE', 'SteamAppId', 'SteamGameId']) delete env[key]
  return electron.launch({ executablePath, chromiumSandbox: true, args, env })
}

// Follow the real renderer's ticks, including in software GL on Linux.
async function button(page, id) {
  await page.evaluate(async id => {
    // Screen changes latch buttons until a neutral poll. In particular, A
    // held when a Steam panel closes must not immediately resume play.
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
    for (const pressed of [true, false]) {
      window.testPad.buttons[id] = { pressed, value: Number(pressed) }
      // A slow profile redraw can take longer than the D-pad repeat
      // delay. Keep each directional tap down for exactly one menu poll.
      const frames = pressed && id >= 12 && id <= 15 ? 1 : 4
      for (let i = 0; i < frames; i++) await new Promise(requestAnimationFrame)
    }
  }, id)
}

async function downTo(page, control) {
  for (let i = 0; i < 10; i++) {
    if (await control.evaluate(el => el === document.activeElement)) return
    await button(page, 13)
  }
  await expect(control).toBeFocused()
}

async function connectPad(page, app) {
  await installFlightPad(page)
  // Electron can expose a loaded document before the native window opens.
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(true)
  await page.reload()
  // The title takes keyboard focus before the first neutral gamepad poll.
  // A press during connection is intentionally ignored as a held button.
  await expect(page.locator('.valley-title [aria-label="Controller shortcuts"]')).toBeAttached()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus())
  await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true)
  await expect(page.locator('.valley-title a[href="/chopper-valley/blackwood"]')).toBeFocused()
}

test('standalone controller launch, rendering profiles, sleep, offline saves and quit', async ({}, info) => {
  test.setTimeout(graphicsTimeout)
  const root = mkdtempSync(join(tmpdir(), 'cv-desktop-'))
  const directory = join(root, 'new-player')
  const errors = []
  let app
  try {
    app = await start(directory)
    let page = await app.firstWindow()
    page.on('pageerror', error => errors.push(error.message))
    const home = page.locator('.valley-title')
    await expect(home).toBeVisible({ timeout: 30000 })
    await expect(page).toHaveTitle('Chopper Valley')
    const version = await app.evaluate(() => process.versions.electron)
    if (!process.env.ARCADE_TEST_EXECUTABLE) expect(version).toBe(runtime.version)
    expect(await app.evaluate(({ app }) => app.getPath('sessionData'))).toBe(
      version.includes('-') ? join(directory, 'Preview') : directory)
    expect(await app.evaluate(({ app }) => app.getName())).toBe('Chopper Valley')
    expect(await app.evaluate(({ app }) => app.commandLine.hasSwitch('no-sandbox'))).toBe(false)
    expect(await page.evaluate(() => typeof window.require)).toBe('undefined')
    await expect(page.locator('.arcade-home')).toHaveCount(0)
    await expect(home).not.toContainText('Back to arcade')
    await expect(home).toContainText('Start day 1')
    expect(await page.evaluate(async () => {
      const missing = await fetch('/levels/jumping/index.json')
      return [missing.status, await window.arcadeDesktop.steamPanel('achievements')]
    })).toEqual([404, false])
    await connectPad(page, app)
    await button(page, 13)
    await expect(home.getByRole('link', { name: 'Training' })).toBeFocused()
    await button(page, 12)
    await expect(home.getByRole('link', { name: 'Start day 1' })).toBeFocused()
    await page.screenshot({ path: info.outputPath('title.png'), scale: 'css' })
    await button(page, 0)
    const hud = page.locator('[data-flight]')
    await expect(hud).toHaveAttribute('data-day', '1', { timeout: 30000 })
    await expect(hud).toHaveAttribute('data-scenery', 'installed')
    await expect(hud).toHaveAttribute('data-graphics', 'Quality')
    await expect.poll(() => page.evaluate(() => document.hasFocus())).toBeTruthy()
    const slot = join(directory, 'saves/local', Buffer.from(dayKey).toString('base64url') + '.json')
    await expect.poll(() => JSON.parse(readFileSync(slot)).morning.number).toBe(1)
    expect(await page.evaluate(key => localStorage.getItem(key), dayKey)).toBeNull()
    await app.evaluate(({ powerMonitor }) => { powerMonitor.emit('suspend') })
    const resume = page.locator('[data-slot="resume"]')
    await expect(resume).toBeVisible()
    await button(page, 0)
    await expect(resume).toBeVisible()
    await page.evaluate(() => {
      for (const i of [0, 9]) window.testPad.buttons[i] = { pressed: true, value: 1 }
    })
    await app.evaluate(({ powerMonitor }) => { powerMonitor.emit('resume') })
    await expect.poll(() => page.evaluate(() => document.hasFocus())).toBeTruthy()
    await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
      for (const i of [0, 9]) window.testPad.buttons[i] = { pressed: false, value: 0 }
    })
    await expect(resume).toBeFocused()
    await button(page, 0)
    await expect(resume).toBeHidden()
    await button(page, 9)
    await expect(resume).toBeVisible()
    await downTo(page, page.locator('[data-slot="settings"]'))
    await button(page, 0)
    const graphics = page.locator('[data-menu-id="graphics"]')
    await downTo(page, graphics)
    await button(page, 15)
    await expect(graphics).toHaveText(/Balanced/)
    await button(page, 0)
    await expect(graphics).toHaveText(/Handheld/)
    await expect(graphics).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: info.outputPath('settings.png'), scale: 'css' })
    await button(page, 1)
    await expect(resume).toBeVisible()
    await button(page, 1)
    await expect(resume).toBeHidden()
    await expect(hud).toHaveAttribute('data-reduced', 'true')
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('arcade:interrupted', true)
    })
    await expect(resume).toBeVisible()
    await button(page, 1)
    await expect(resume).toBeVisible()
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('arcade:interrupted', false)
    })
    await button(page, 1)
    await expect(resume).toBeHidden()
    // Xvfb has no window manager. Exercise the actual minimize elsewhere.
    if (process.platform !== 'linux') {
      await page.evaluate(() => {
        const stop = window.arcadeDesktop.onInterruption(blocked => {
          if (!blocked) { window.restoreComplete = true; stop() }
        })
      })
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
      await expect(resume).toBeVisible()
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized())).toBe(true)
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0]
        win.restore()
        win.focus()
      })
      // macOS can leave document.hasFocus() true during the entire animation.
      // Wait for Electron's restore event to actually reach the game.
      await page.waitForFunction(() => window.restoreComplete && document.hasFocus())
      await expect(resume).toBeFocused()
      await button(page, 0)
      await expect(resume).toBeHidden()
    }
    await page.goto('arcade://game/chopper-valley/riverside')
    await expect(hud).toHaveAttribute('data-graphics', 'Handheld', { timeout: 30000 })
    await expect(hud).toHaveAttribute('data-engine', 'off')
    await page.screenshot({ path: info.outputPath('handheld.png'), scale: 'css' })
    for (const profile of ['Quality', 'Balanced']) {
      await button(page, 9)
      await downTo(page, page.locator('[data-slot="settings"]'))
      await button(page, 0)
      await downTo(page, graphics)
      await button(page, 15)
      await expect(graphics).toHaveText(new RegExp(profile))
      await button(page, 1)
      await button(page, 1)
      await expect(resume).toBeHidden()
      await expect(hud).toHaveAttribute('data-graphics', profile)
      await page.screenshot({ path: info.outputPath(profile.toLowerCase() + '.png'), scale: 'css' })
    }
    await app.close()
    app = await start(directory)
    page = await app.firstWindow()
    await expect(page.getByRole('link', { name: 'Continue day 1' })).toBeVisible({ timeout: 30000 })
    await connectPad(page, app)
    await button(page, 1)
    await expect(page.getByRole('button', { name: 'Keep playing' })).toBeFocused()
    await button(page, 1)
    await expect(page.locator('.valley-title')).toBeVisible()
    await button(page, 1)
    await expect(page.getByRole('button', { name: 'Keep playing' })).toBeFocused()
    const quit = page.getByRole('button', { name: 'Quit game', exact: true })
    await downTo(page, quit)
    const child = app.process()
    await Promise.all([app.waitForEvent('close'), button(page, 0).catch(error => {
      if (!error.message.includes('Target page, context or browser has been closed')) throw error
    })])
    expect(child.exitCode).toBe(0)
    app = undefined
    expect(errors).toEqual([])
  } finally {
    try { await app?.close() } finally { rmSync(root, { recursive: true, force: true }) }
  }
})

test('Handheld draws at compatible refresh intervals and reads a short press between two draws', async () => {
  test.setTimeout(graphicsTimeout)
  const dir = mkdtempSync(join(tmpdir(), 'cv-handheld-'))
  let app
  try {
    app = await start(dir)
    const page = await app.firstWindow()
    await page.locator('.valley-title').waitFor()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(640, 400))
    await installFlightClock(page)
    await installFlightPad(page)
    await page.addInitScript(() => {
      localStorage.setItem('chopper-valley:preferences', JSON.stringify({ graphics: 'Handheld', sound: false }))
      const request = window.requestAnimationFrame.bind(window)
      const clear = WebGL2RenderingContext.prototype.clear
      let time = 0, previous = -1, tick = 0
      window.rate = 60
      window.draws = []
      window.requestAnimationFrame = callback => request(now => {
        if (now !== previous) {
          previous = now
          tick++
          time += 1000 / window.rate
          const pressed = tick === window.pressAt
          window.testPad.buttons[13] = { pressed, value: +pressed }
        }
        callback(time)
      })
      WebGL2RenderingContext.prototype.clear = function (mask) {
        if (mask & this.COLOR_BUFFER_BIT && window.draws.at(-1) !== tick) window.draws.push(tick)
        return clear.call(this, mask)
      }
    })
    await page.goto('arcade://game/chopper-valley/blackwood?start=dam-works&night=full')
    const hud = page.locator('[data-flight]')
    await expect(hud).toHaveAttribute('data-graphics', 'Handheld', { timeout: 30000 })
    await pauseFlight(page)
    for (const hz of [60, 80, 90, 144, 120]) {
      await page.evaluate(hz => { window.rate = hz }, hz)
      await page.clock.runFor(16 * 36)
      await page.evaluate(() => { window.draws.length = 0 })
      await page.clock.runFor(16 * 72)
      const target = hz === 80 || hz === 120 ? 40 : 60
      await expect(hud).toHaveAttribute('data-target-hz', String(target))
      const frames = await page.evaluate(() => window.draws)
      expect(frames.length).toBe(72 * target / hz)
      for (let i = 1; i < frames.length; i++)
        expect([Math.floor(hz / target), Math.ceil(hz / target)]).toContain(frames[i] - frames[i-1])
    }
    // A single 120 Hz input poll, one tick after the next 40 Hz draw.
    const before = await hud.getAttribute('data-light')
    await page.evaluate(() => { window.pressAt = window.draws.at(-1) + 4 })
    await page.clock.runFor(16 * 9)
    expect(await page.evaluate(() => window.draws.includes(window.pressAt))).toBe(false)
    await expect(hud).toHaveAttribute('data-light', before === 'on' ? 'off' : 'on')

    const changeProfile = async () => {
      await page.keyboard.press('p')
      await page.locator('[data-slot="settings"]').evaluate(button => button.click())
      await page.locator('[data-menu-id="graphics"]').evaluate(button => button.click())
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await page.clock.runFor(16 * 3)
    }
    await changeProfile()
    await expect(hud).toHaveAttribute('data-graphics', 'Quality')
    await page.evaluate(() => { window.rate = 30 })
    await page.clock.runFor(16 * 75)
    await expect(hud).toHaveAttribute('data-reduced', 'true')
    await page.evaluate(() => { window.rate = 60 })
    await changeProfile()
    await expect(hud).toHaveAttribute('data-graphics', 'Balanced')
    await expect(hud).toHaveAttribute('data-reduced', 'false')
  } finally {
    try { await app?.close() } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})

test('system sleep and window close checkpoint the current shift, and a replaced file requires a choice', async () => {
  test.setTimeout(120000)
  const dir = mkdtempSync(join(tmpdir(), 'cv-checkpoint-'))
  const store = fileStorage(join(dir, 'saves/local'))
  const slot = seed => {
    const morning = summerMorning(seed)
    delete morning.season.plan
    return JSON.stringify({ morning })
  }
  store.setItem(dayKey, slot(7))
  let app
  const currentTime = () => JSON.parse(store.getItem(dayKey)).state?.time ?? 0
  const play = async () => {
    app = await start(dir)
    const page = await app.firstWindow()
    await page.locator('.valley-title').waitFor()
    await connectPad(page, app)
    await button(page, 0)
    await expect(page.locator('[data-flight]')).toHaveAttribute('data-day', '1', { timeout: 30000 })
    await page.evaluate(async () => {
      for (let i = 0; i < 15; i++) await new Promise(requestAnimationFrame)
    })
    return page
  }
  try {
    const page = await play()
    await app.evaluate(({ powerMonitor }) => { powerMonitor.emit('suspend') })
    const resume = page.locator('[data-slot="resume"]')
    await expect(resume).toBeVisible()
    const asleep = currentTime()
    expect(asleep).toBeGreaterThan(0)
    await app.evaluate(({ powerMonitor }) => { powerMonitor.emit('resume') })
    await button(page, 0)
    await expect(resume).toBeHidden()
    await page.evaluate(async () => {
      for (let i = 0; i < 15; i++) await new Promise(requestAnimationFrame)
    })
    await app.close()
    app = undefined
    expect(currentTime()).toBeGreaterThan(asleep)

    const continued = await play()
    const other = slot(19)
    store.setItem(dayKey, other)
    await button(continued, 9)
    const conflict = continued.getByRole('alertdialog', { name: 'Save conflict' })
    await expect(conflict).toContainText('The save file changed')
    await expect(conflict.getByRole('button', { name: 'Stay paused' })).toBeFocused()
    expect(store.getItem(dayKey)).toBe(other)
    await app.close()
    app = undefined
    expect(store.getItem(dayKey)).toBe(other)
  } finally {
    try { await app?.close() } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})

test('the controller can visit training and free flight, return home and change window mode', async ({}, info) => {
  test.setTimeout(140000)
  const dir = mkdtempSync(join(tmpdir(), 'cv-menus-'))
  let app
  try {
    app = await start(dir)
    const page = await app.firstWindow()
    await expect(page.locator('.valley-title')).toBeVisible({ timeout: 30000 })
    await connectPad(page, app)
    const training = page.getByRole('link', { name: 'Training' })
    const free = page.getByRole('link', { name: 'Free flight' })
    const hud = page.locator('canvas[data-flight]')
    async function returnHome(link) {
      // Retain a reference intentionally. The driver must release an
      // abandoned surface even if the JS garbage collector has not run.
      const previous = await page.locator('.chopper-valley-world').evaluateHandle(canvas => canvas.getContext('webgl2'))
      await button(page, 9)
      await expect(page.locator('[data-slot="resume"]')).toBeVisible()
      expect(await previous.evaluate(gl => gl.isContextLost())).toBe(false)
      await downTo(page, page.locator('[data-slot="home"]'))
      await button(page, 0)
      await expect(link).toBeFocused({ timeout: 20000 })
      await expect.poll(() => previous.evaluate(gl => gl.isContextLost())).toBe(true)
      await previous.dispose()
    }
    await downTo(page, training)
    await button(page, 0)
    await expect(hud).toHaveAttribute('data-lesson', 'start', { timeout: 30000 })
    await expect(hud).toHaveAttribute('data-scenery', 'generated')
    await returnHome(training)
    await downTo(page, free)
    await button(page, 0)
    await expect(page.getByRole('link', { name: 'Start flight' })).toBeFocused({ timeout: 10000 })
    await button(page, 0)
    await expect(hud).toHaveAttribute('data-scenery', 'installed', { timeout: 30000 })
    await expect(hud).toHaveAttribute('data-engine', 'off')
    await returnHome(free)
    const fullscreen = page.getByRole('button', { name: 'Fullscreen' })
    await downTo(page, fullscreen)
    if (process.platform !== 'linux') {
      await fullscreen.evaluate(button => {
        window.toggles = 0
        button.addEventListener('click', () => window.toggles++)
      })
      for (const expected of [true, false]) {
        await expect(fullscreen).toBeFocused()
        await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true)
        await button(page, 0)
        expect(await page.evaluate(() => window.toggles)).toBe(expected ? 1 : 2)
        await expect.poll(() => app.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows()[0]
          return win.isFullScreen() || (process.platform === 'darwin' && win.isSimpleFullScreen())
        }), { timeout: 10000 }).toBe(expected)
        if (process.platform === 'darwin' && expected) {
          const size = await app.evaluate(({ BrowserWindow, screen }) =>
            screen.getDisplayMatching(BrowserWindow.getAllWindows()[0].getBounds()).size)
          await expect.poll(() => page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(size)
        }
      }
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(640, 400))
    await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: info.outputPath('compact-title.png'), scale: 'css' })
  } finally {
    try { await app?.close() } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})
