import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { connectSteam, dayKey, saveDirectory, schoolKey, earned, steamAppId } from '../desktop/steam.mjs'
import { stageSteam } from '../scripts/steam-resources.mjs'
import { stageDepots } from '../scripts/chopper-valley/steam.mjs'
import { desktopRuntime, desktopTarget } from '../desktop/packaging.mjs'
import { saveKey } from '../src/games/chopperValley/savedDay.ts'
import { lessons, logbookKey } from '../src/games/chopperValley/trainingProgress.ts'
import { fileStorage } from '../desktop/save-store.mjs'

const product = { id: 'chopper-valley', name: 'Chopper Valley', executable: 'chopper-valley' }
const day = JSON.stringify({ morning: { number: 2, season: { owing: 1 } } })
const book = JSON.stringify({ completed: lessons.map(l => l.id) })
const steamId = '76561198000000001'

test('Auto-Cloud paths work with Linux data roots, local profiles, the arcade and test overrides', () => {
  const home = resolve('demo'), userData = join(home, 'appdata/Chopper Valley')
  const options = { home, userData, standalone: true, env: {}, platform: 'linux', steamId }
  assert.equal(saveDirectory(options), join(home, '.local/share/Chopper Valley/saves', steamId))
  assert.equal(saveDirectory({ ...options, env: { XDG_DATA_HOME: join(home, 'custom') } }),
    join(home, 'custom/Chopper Valley/saves', steamId))
  assert.equal(saveDirectory({ ...options, env: { ARCADE_USER_DATA: userData } }), join(userData, 'saves', steamId))
  assert.equal(saveDirectory({ ...options, standalone: false, steamId: undefined }), join(userData, 'saves/local'))
  for (const platform of ['darwin', 'win32']) {
    assert.equal(saveDirectory({ ...options, platform }), join(userData, 'saves', steamId))
  }
})

function client() {
  const actions = []
  return {
    init: ({ appId }) => appId === 100,
    getStatus: () => ({ steamId }),
    utils: { getAppID: () => 100, isOverlayEnabled: () => true },
    input: {
      init: manual => !manual, getConnectedControllers: () => [9n],
      showBindingPanel(id) { actions.push(id); return true },
    },
    overlay: {
      onGameOverlayActivated(fn) { this.event = fn; return () => actions.push('detach') },
      activateGameOverlay: name => actions.push(name),
    },
    achievements: {
      isAchievementUnlocked: async () => false,
      async unlockAchievement(id) { actions.push(id); return true },
    },
    actions, runCallbacks() {}, shutdown: () => actions.push('shutdown'),
  }
}
function session(sdk, overrides) {
  return connectSteam({ appId: 100, launchId: '100', load: () => sdk, warn() {}, ...overrides })
}

test('only the matching Steam launch can request Steam identity, invalid identity falls back to local', () => {
  assert.equal(steamAppId('1234'), 1234)
  assert.equal(steamAppId(undefined), undefined)
  for (const bad of [0, '1.2', '-1', '4294967296', '../1']) assert.throws(() => steamAppId(bad))
  let loaded = false
  for (const launchId of [undefined, '101']) assert.equal(session(null, { launchId, load() { loaded = true } }), undefined)
  assert.equal(loaded, false)
  assert.equal(session(null, { load() { throw Error('offline') } }), undefined)
  for (const steamId of ['0', '1234', '../local', '']) {
    const sdk = client()
    sdk.getStatus = () => ({ steamId })
    assert.equal(session(sdk), undefined)
    assert.deepEqual(sdk.actions, ['shutdown'])
  }
  const sdk = client()
  sdk.utils.getAppID = () => 42
  assert.equal(session(sdk), undefined)
})

test('controller panel and overlay events, offline award retries and shutdown', async () => {
  const sdk = client()
  const overlay = []
  const api = session(sdk, { onOverlay: active => overlay.push(active) })
  try {
    assert.equal(api.steamId, steamId)
    sdk.overlay.event({ active: true })
    sdk.overlay.event({ active: false })
    assert.deepEqual(overlay, [true, false])
    assert.equal(api.show('bindings'), true)
    assert.equal(api.show('achievements'), true)
    assert.equal(api.show('other'), false)
    sdk.utils.isOverlayEnabled = () => false
    assert.equal(api.show('bindings'), false)
    await api.reconcile(schoolKey, book)
    await api.reconcile(schoolKey, book)
    const unlock = sdk.achievements.unlockAchievement
    sdk.achievements.unlockAchievement = async () => false
    await api.reconcile(dayKey, day)
    sdk.achievements.unlockAchievement = unlock
    await Promise.all([api.reconcile(dayKey, day), api.reconcile(dayKey, day)])
    assert.deepEqual(sdk.actions, [9n, 'Achievements', 'CV_COLD_START', 'CV_WINGS', 'CV_FIRST_DAY'])
  } finally { api.close(); api.close() }
  assert.deepEqual(sdk.actions.slice(-2), ['detach','shutdown'])
  assert.equal(api.show('achievements'), false)
})

test('only saved progress earns awards, local and Steam players have separate slots', () => {
  assert.equal(dayKey, saveKey)
  assert.equal(schoolKey, logbookKey)
  assert.deepEqual(earned(dayKey, 'garbage'), [])
  assert.deepEqual(earned(dayKey + ':recovery', day), [])
  assert.deepEqual(earned(dayKey, JSON.stringify({ morning: { number: 1, season: {} } })), [])
  assert.deepEqual(earned(dayKey, JSON.stringify({ morning: { number: 58, season: { owned: 57, owing: 0 } } })), ['CV_FIRST_DAY', 'CV_OWNER'])
  const directory = mkdtempSync(join(tmpdir(), 'valley-players-'))
  try {
    for (const id of ['local', steamId, '76561198000000002']) {
      const store = fileStorage(join(directory, id))
      assert.equal(store.getItem(dayKey), null)
      store.setItem(dayKey, id)
    }
    assert.equal(fileStorage(join(directory, steamId)).getItem(dayKey), steamId)
  } finally { rmSync(directory, { recursive: true, force: true }) }
})

test('Chopper Valley defaults to the tested beta and isolates its stable fallback from both products', () => {
  const arcade = desktopRuntime('arcade')
  const game = desktopRuntime('chopper-valley')
  const fallback = desktopRuntime('chopper-valley', true)
  assert.equal(game.dependency, 'electron-chopper')
  assert.equal(game.version, '46.0.0-beta.7')
  assert.equal(game.subdirectory, '')
  assert.equal(arcade.dependency, 'electron')
  assert.equal(arcade.subdirectory, '')
  assert.equal(fallback.version, arcade.version)
  assert.equal(fallback.dependency, arcade.dependency)
  assert.equal(fallback.subdirectory, 'stable')
  assert.equal(new Set([arcade.bundleId, game.bundleId, fallback.bundleId]).size, 3)
  assert.throws(() => desktopRuntime('arcade', true), /already uses stable/)
})

test('independent product names and executable paths across release targets', () => {
  for (const os of ['darwin', 'linux', 'win32']) {
    const target = desktopTarget(product, os, os === 'darwin' ? 'arm64' : 'x64')
    assert.match(target.directory, /^chopper[ -]valley-/i)
    assert.match(target.download, /^chopper-valley-/)
    assert.equal(target.executable, os === 'darwin' ? join('Chopper Valley.app', 'Contents/MacOS/Chopper Valley')
      : os === 'win32' ? 'chopper-valley.exe' : 'chopper-valley')
  }
})

test('Steam build stages the selected redistributable and loads the adapter from outside the app archive', {
  skip: !existsSync('desktop/node_modules/steamworks-ffi-node'),
}, () => {
  const output = mkdtempSync(join(tmpdir(), 'valley-resources-'))
  try {
    const target = desktopTarget(product)
    const sdk = join(output, 'sdk')
    const modules = resolve('desktop/node_modules')
    assert.throws(() => stageSteam({ target, modules, output }), /STEAMWORKS_SDK/)
    assert.throws(() => stageSteam({ sdk, target, modules, output }), /Missing Steamworks/)
    const files = { linux: 'linux64/libsteam_api.so', win32: 'win64/steam_api64.dll', darwin: 'osx/libsteam_api.dylib' }
    for (const path of Object.values(files)) {
      const dir = join(sdk, 'redistributable_bin', path.split('/')[0])
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(sdk, 'redistributable_bin', path), 'placeholder, never initialized')
    }
    writeFileSync(join(sdk, 'steam_appid.txt'), '100')
    const staged = stageSteam({ sdk, target, modules, output })
    assert.equal(existsSync(join(staged, 'steam_appid.txt')), false)
    for (const [platform, path] of Object.entries(files))
      assert.equal(existsSync(join(staged, 'redistributable_bin', path)), platform === target.platform)
    // Windows locks koffi.node until its loader exits. Run the adapter check
    // in the staged directory and let the child exit before removing it.
    execFileSync(process.execPath, ['--input-type=commonjs', '-e', `
      const assert = require('node:assert/strict')
      const { SteamworksSDK } = require('./node_modules/steamworks-ffi-node')
      const offline = SteamworksSDK.getInstance()
      assert.equal(offline.getStatus().initialized, false)
      for (const method of [offline.utils.getAppID, offline.input.init, offline.input.showBindingPanel,
        offline.overlay.onGameOverlayActivated, offline.achievements.unlockAchievement]) assert.equal(typeof method, 'function')
    `], { cwd: staged })
  } finally { rmSync(output, { recursive: true, force: true }) }
})

test('SteamPipe staging verifies the packaged release, SDK files, depot paths and branch without uploading', {
  skip: !existsSync('desktop/node_modules/@electron/asar'),
}, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'valley-depots-'))
  const asar = createRequire(resolve('desktop/package.json'))('@electron/asar')
  const settings = { packages: dir, output: join(dir, 'stage'), appId: '100', windowsDepot: '101', linuxDepot: '102' }
  const options = { product: product.id, executable: product.executable, version: '0.1.0', commit: 'same', steamAppId: 100 }
  async function build(platform, overrides = {}) {
    const target = desktopTarget(product, platform, 'x64')
    const folder = join(dir, target.directory)
    const source = join(dir, 'test-' + platform)
    const steam = join(folder, 'resources/steam')
    const bin = platform === 'win32' ? 'win64/steam_api64.dll' : 'linux64/libsteam_api.so'
    mkdirSync(join(source, 'renderer-chopper-valley'), { recursive: true })
    writeFileSync(join(source, 'renderer-chopper-valley/release.json'), JSON.stringify({ ...options, ...overrides }))
    mkdirSync(join(steam, 'redistributable_bin', bin.split('/')[0]), { recursive: true })
    const modules = join(steam, 'node_modules')
    const native = join(modules, '@koromix/koffi-' + platform + '-x64')
    mkdirSync(join(modules, 'steamworks-ffi-node/dist'), { recursive: true })
    mkdirSync(join(modules, 'koffi/src/koffi'), { recursive: true })
    mkdirSync(join(native, platform + '_x64'), { recursive: true })
    writeFileSync(join(modules, 'steamworks-ffi-node/package.json'), '{}')
    writeFileSync(join(modules, 'steamworks-ffi-node/dist/index.js'), '')
    writeFileSync(join(modules, 'koffi/index.cjs'), '')
    writeFileSync(join(modules, 'koffi/src/koffi/index.cjs'), '')
    writeFileSync(join(native, 'index.js'), '')
    writeFileSync(join(native, platform + '_x64/koffi.node'), 'placeholder')
    writeFileSync(join(steam, 'redistributable_bin', bin), 'fixture')
    writeFileSync(join(folder, target.executable), platform)
    const archive = join(folder, 'resources/app.asar')
    asar.uncache(archive)
    await asar.createPackage(source, archive)
    return folder
  }
  try {
    await build('win32')
    await build('linux', { steamAppId: undefined })
    assert.throws(() => stageDepots(settings), /App ID/)
    await build('linux', { commit: 'different' })
    assert.throws(() => stageDepots(settings), /same commit/)
    const linux = await build('linux')
    assert.throws(() => stageDepots({ ...settings, branch: 'default' }), /named beta/)
    const dev = join(linux, 'steam_appid.txt')
    writeFileSync(dev, '100')
    assert.throws(() => stageDepots(settings), /steam_appid/)
    rmSync(dev)
    const native = join(linux, 'resources/steam/node_modules/@koromix/koffi-linux-x64/linux_x64/koffi.node')
    rmSync(native)
    assert.throws(() => stageDepots(settings), /koffi.node/)
    writeFileSync(native, 'placeholder')
    assert.equal(existsSync(settings.output), false)
    stageDepots(settings)
    assert.equal(readFileSync(join(settings.output, 'content/win32-x64/chopper-valley.exe'), 'utf8'), 'win32')
    assert.equal(readFileSync(join(settings.output, 'content/linux-x64/chopper-valley'), 'utf8'), 'linux')
    assert.match(readFileSync(join(settings.output, 'scripts/app_build.vdf'), 'utf8'), /Chopper Valley desktop build/)
    assert.throws(() => stageDepots(settings), /new staging directory/)
  } finally {
    asar.uncacheAll()
    rmSync(dir, { recursive: true, force: true })
  }
})
