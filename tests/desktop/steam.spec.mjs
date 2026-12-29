import { _electron as electron, test, expect } from '@playwright/test'
import { createRequire } from 'node:module'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { dayKey, schoolKey } from '../../desktop/steam.mjs'
import { desktopRuntime } from '../../desktop/packaging.mjs'
import { advanceFlight, installFlightClock, installFlightPad, pauseFlight } from '../browser/helpers/chopperValley.mjs'

// Exercise the real main process, sandboxed preload, title and file store
// together. The only installed Steam module in this temporary app is a stub.
// No native SDK, external Steam process or developer credentials are used.
const desktop = resolve(import.meta.dirname, '../../desktop')
const runtime = desktopRuntime('chopper-valley')
function fixture(root) {
  const app = join(root, 'app')
  const modules = join(app, 'node_modules/steamworks-ffi-node')
  mkdirSync(modules, { recursive: true })
  for (const name of ['main.mjs', 'assets.mjs', 'preload.cjs', 'save-store.mjs', 'steam.mjs', 'renderer-chopper-valley']) {
    // Exercise the procedural fallback for an incomplete terrain cache.
    cpSync(join(desktop, name), join(app, name), { recursive: true, filter: file => !file.endsWith('vertices.gz') })
  }
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'offline-test', main: 'main.mjs' }))
  const file = join(app, 'renderer-chopper-valley/release.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file)), steamAppId: 100 }))
  writeFileSync(join(modules, 'index.js'), `
    globalThis.calls = []
    exports.SteamworksSDK = {
      getInstance: () => ({
        setSdkPath() {},
        init: () => true,
        shutdown() {},
        runCallbacks() {},
        getStatus: () => ({ steamId: process.env.TEST_PLAYER }),
        utils: { getAppID: () => 100, isOverlayEnabled: () => true },
        input: {
          init: () => true, getConnectedControllers: () => [9n],
          showBindingPanel() { calls.push('bindings'); return true },
        },
        overlay: {
          onGameOverlayActivated(fn) { globalThis.overlay = fn; return () => {} },
          activateGameOverlay(name) { calls.push(name); overlay({ active: true }) },
        },
        achievements: {
          isAchievementUnlocked: async () => false,
          async unlockAchievement(name) { calls.push(name); return true },
        },
      })
    }
  `)
  return app
}

test('offline Steam fixture isolates players and forwards panels and saved achievements', async ({}, info) => {
  test.setTimeout(130000)
  const dir = mkdtempSync(join(tmpdir(), 'steam-controller-'))
  const data = join(dir, 'profile')
  let app
  try {
    const source = fixture(dir)
    mkdirSync(data)
    async function launch(player) {
      if (app) await app.close()
      const args = [source]
      if (process.platform === 'linux' && process.env.GITHUB_ACTIONS === 'true') args.unshift('--use-gl=angle', '--use-angle=swiftshader')
      const env = { ...process.env, ARCADE_PRODUCT: 'chopper-valley', ARCADE_USER_DATA: data, STEAMWORKS_SDK: dir }
      for (const key of ['ELECTRON_RUN_AS_NODE', 'SteamAppId', 'SteamGameId', 'TEST_PLAYER']) delete env[key]
      if (player) Object.assign(env, { SteamAppId: '100', TEST_PLAYER: player })
      app = await electron.launch({
        args, env, chromiumSandbox: true, executablePath: createRequire(join(desktop, 'package.json'))(runtime.dependency),
      })
      expect(await app.evaluate(() => process.versions.electron)).toBe(runtime.version)
      const page = await app.firstWindow()
      await expect(page.locator('.valley-title')).toBeVisible({ timeout: 30000 })
      return page
    }
    const calls = () => app.evaluate(() => globalThis.calls)
    const first = '76561198000000001'
    const other = '76561198000000002'
    const page = await launch(first)
    await installFlightClock(page)
    await installFlightPad(page)
    await page.reload()
    await page.getByRole('button', { name: 'Steam', exact: true }).click()
    await page.getByRole('button', { name: 'Controller layout' }).click()
    await expect.poll(calls).toEqual(['bindings'])
    await page.getByRole('button', { name: 'Achievements' }).click()
    await expect.poll(calls).toEqual(['bindings', 'Achievements'])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Achievements' })).toBeVisible()
    await app.evaluate(() => globalThis.overlay({ active: false }))
    await page.keyboard.press('Escape')
    await expect(page.getByRole('link', { name: 'Start day 1' })).toBeVisible()
    await page.getByRole('link', { name: 'Start day 1' }).click()
    await expect(page.locator('[data-flight]')).toHaveAttribute('data-day', '1', { timeout: 30000 })
    await expect(page.locator('[data-flight]')).toHaveAttribute('data-scenery', 'generated')
    await app.evaluate(() => globalThis.overlay({ active: true }))
    await expect(page.locator('[data-slot="resume"]')).toBeVisible()
    await app.evaluate(() => globalThis.overlay({ active: false }))
    await expect(page.locator('[data-slot="resume"]')).toBeVisible()
    // Earn the award with the first lesson. This also exercises the real
    // logbook writer and the identity that Steam Auto-Cloud would use.
    await page.locator('[data-slot="home"]').click()
    await page.getByRole('link', { name: 'Training' }).click()
    const hud = page.locator('[data-flight]')
    await expect(hud).toHaveAttribute('data-lesson', 'start', { timeout: 30000 })
    // Hold through ignition, then tap the governor. Use flight time so
    // software rendering cannot turn a tap into a fuel cutoff.
    await pauseFlight(page)
    const starter = async (pressed, ms) => {
      await page.evaluate(pressed => {
        window.testPad.buttons[5] = { pressed, value: Number(pressed) }
      }, pressed)
      await advanceFlight(page, ms)
    }
    await starter(false, 100)
    await starter(true, 3200)
    await expect(hud).toHaveAttribute('data-engine', 'idle')
    await starter(false, 100)
    await starter(true, 100)
    await starter(false, 1800)
    await expect(hud).toHaveAttribute('data-lesson', 'hover')
    await page.clock.resume()
    await expect.poll(calls).toContain('CV_COLD_START')
    expect(await page.evaluate(key => localStorage.getItem(key), schoolKey)).toBeNull()
    expect(await page.evaluate(key => JSON.parse(window.arcadeDesktop.storage.getItem(key)).completed, schoolKey)).toEqual(['start'])
    const second = await launch(other)
    await expect(second.getByRole('link', { name: 'Start day 1' })).toBeVisible()
    expect(await second.evaluate(key => window.arcadeDesktop.storage.getItem(key), dayKey)).toBeNull()
    expect(await second.evaluate(key => window.arcadeDesktop.storage.getItem(key), schoolKey)).toBeNull()
    expect(await calls()).toEqual([])
    const local = await launch()
    await expect(local.locator('.valley-title')).toContainText('separate local save')
    await local.screenshot({ path: info.outputPath('local.png'), scale: 'css' })
    await expect(local.getByRole('link', { name: 'Start day 1' })).toBeVisible()
    expect(await local.evaluate(key => window.arcadeDesktop.storage.getItem(key), schoolKey)).toBeNull()
    const returning = await launch(first)
    await expect(returning.getByRole('link', { name: 'Continue day 1' })).toBeVisible()
    await expect.poll(calls).toEqual(['CV_COLD_START'])
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 800))
    await returning.screenshot({ path: info.outputPath('steam.png'), scale: 'css' })
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(640, 400))
    const panel = returning.getByRole('button', { name: 'Steam', exact: true })
    await panel.focus()
    await expect(panel).toBeInViewport({ ratio: 1 })
    await returning.screenshot({ path: info.outputPath('compact-steam.png'), scale: 'css' })
    expect(await returning.locator('.valley-title').evaluate(e => e.scrollWidth <= e.clientWidth)).toBeTruthy()
  } finally {
    try { await app?.close() } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})
