import { app, BrowserWindow, ipcMain, Menu, net, powerMonitor, protocol, session, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { APP_URL, assetPath, isAppUrl } from './assets.mjs'
import { fileStorage } from './save-store.mjs'
import { connectSteam, dayKey, saveDirectory, schoolKey, steamAppId } from './steam.mjs'

const directory = dirname(fileURLToPath(import.meta.url))
const chopper = app.isPackaged ? existsSync(join(directory, 'renderer-chopper-valley/release.json')) : process.env.ARCADE_PRODUCT === 'chopper-valley'
const root = join(directory, chopper ? 'renderer-chopper-valley' : 'renderer')
app.setName(chopper ? 'Chopper Valley' : 'Dream Large Arcade')
if (process.env.ARCADE_USER_DATA || chopper) {
  const data = process.env.ARCADE_USER_DATA ? resolve(process.env.ARCADE_USER_DATA)
    : join(app.getPath('appData'), 'Chopper Valley')
  mkdirSync(data, { recursive: true, mode: 0o700 })
  app.setPath('userData', data)
  // Keep portable game saves and the single-instance lock in one place.
  // Retain the original preview's preferences when it becomes the default.
  // The stable fallback continues to use the original Chromium profile.
  if (chopper && process.versions.electron.includes('-')) {
    const preview = join(data, 'Preview')
    mkdirSync(preview, { recursive: true, mode: 0o700 })
    app.setPath('sessionData', preview)
  }
}
protocol.registerSchemesAsPrivileged([{ scheme: 'arcade', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
const primary = app.requestSingleInstanceLock()
if (!primary) app.quit()
else app.whenReady().then(async () => {
  if (!existsSync(join(root, 'index.html'))) throw new Error('Build the renderer first with npm run build:' + (chopper ? 'chopper' : 'desktop'))
  const product = JSON.parse(readFileSync(join(root, 'release.json'), 'utf8'))
  let window
  let sleeping = false, overlay = false, minimized = false
  const interrupted = () => sleeping || overlay || minimized
  const signal = () => {
    if (window && !window.isDestroyed()) window.webContents.send('arcade:interrupted', interrupted())
  }
  const steam = chopper && connectSteam({
    appId: steamAppId(product.steamAppId),
    launchId: process.env.SteamAppId,
    onOverlay(active) { overlay = active; signal() },
    load() {
      const sdk = app.isPackaged ? join(process.resourcesPath, 'steam') : process.env.STEAMWORKS_SDK
      if (!sdk) throw Error('Steamworks SDK path missing')
      const module = app.isPackaged ? join(sdk, 'node_modules/steamworks-ffi-node') : 'steamworks-ffi-node'
      const client = createRequire(import.meta.url)(module).SteamworksSDK.getInstance()
      client.setSdkPath(resolve(sdk))
      return client
    },
  })
  if (steam) app.once('will-quit', steam.close)
  const startUrl = new URL(product.startPath, APP_URL).href
  if (!isAppUrl(startUrl) || !assetPath(root, startUrl)) throw new Error('Invalid desktop starting route.')
  const saves = fileStorage(saveDirectory({
    platform: process.platform, userData: app.getPath('userData'), home: app.getPath('home'),
    env: process.env, standalone: chopper, steamId: steam?.steamId,
  }))
  if (steam) for (const key of [dayKey, schoolKey]) {
    try { void steam.reconcile(key, saves.getItem(key)) }
    catch { /* The game reports unreadable files and offers recovery. */ }
  }
  protocol.handle('arcade', async request => {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 })
      const target = assetPath(root, request.url)
      if (!target) return new Response('Not found', { status: 404 })
      const response = await net.fetch(pathToFileURL(target).href)
      const headers = new Headers(response.headers)
      headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
      headers.set('X-Content-Type-Options', 'nosniff')
      return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers })
    } catch { return new Response('Not found', { status: 404 }) }
  })
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  // macOS supplies Command-Q and text editing shortcuts through menu roles.
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
  window = new BrowserWindow({
    title: product.name, width: 1280, height: 800, useContentSize: chopper, minWidth: 640, minHeight: 400,
    icon: chopper ? join(root, 'icon.png') : undefined,
    backgroundColor: '#080e12', show: false,
    webPreferences: {
      preload: join(directory, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
      additionalArguments: steam ? ['--valley-steam'] : chopper && product.steamAppId ? ['--valley-local'] : [],
    },
  })
  const allowed = event => event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && isAppUrl(event.senderFrame.url)
  ipcMain.on('arcade:storage', (event, message) => {
    try {
      if (!allowed(event) || !message || !['getItem', 'setItem', 'removeItem'].includes(message.method)) throw new Error('Local saves are unavailable.')
      if (chopper && ![dayKey, schoolKey, dayKey + ':recovery'].includes(message.key)) throw Error('Unknown save slot.')
      event.returnValue = { ok: true, value: saves[message.method](message.key, message.value) }
      if (steam && message.method === 'setItem') setImmediate(() => void steam.reconcile(message.key, message.value))
    } catch (error) { event.returnValue = { ok: false, error: error.message } }
  })
  ipcMain.handle('arcade:steam-panel', (event, panel) => !!steam && allowed(event) && steam.show(panel))
  const toggleFullscreen = () => {
    // Stay on the current Space for the standalone game. The arcade keeps
    // native Spaces except when macOS would reject an inactive window's
    // request. Always exit through the same API that entered fullscreen.
    if (process.platform === 'darwin' && !window.isFullScreen() &&
        (chopper || window.isSimpleFullScreen() || !window.isFocused())) {
      window.setSimpleFullScreen(!window.isSimpleFullScreen())
    } else window.setFullScreen(!window.isFullScreen())
  }
  ipcMain.handle('arcade:fullscreen', event => { if (!allowed(event)) throw new Error('Invalid window request.'); toggleFullscreen() })
  ipcMain.handle('arcade:quit', event => { if (!allowed(event)) throw new Error('Invalid window request.'); app.quit() })
  const external = value => {
    try { if (new URL(value).protocol === 'https:') void shell.openExternal(value) }
    catch { /* Invalid links cannot open another application. */ }
  }
  window.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' } })
  window.webContents.on('will-navigate', (event, url) => { if (!isAppUrl(url)) { event.preventDefault(); external(url) } })
  window.webContents.on('before-input-event', (event, input) => {
    if (interrupted()) { event.preventDefault(); return }
    if (input.type === 'keyDown' && input.key === 'F11') { event.preventDefault(); if (!input.isAutoRepeat) toggleFullscreen() }
  })
  // Let the renderer run its blur handlers without giving focus to another
  // application. On wake the player can use the controller to resume.
  powerMonitor.on('suspend', () => { sleeping = true; signal() })
  powerMonitor.on('resume', () => { sleeping = false; signal() })
  // A minimized Mac window can retain both focus and page visibility.
  // Compose interruptions so restoring it cannot unpause an active overlay.
  window.on('minimize', () => { minimized = true; signal() })
  window.on('restore', () => { minimized = false; signal() })
  window.webContents.on('did-finish-load', signal)
  window.once('ready-to-show', () => window.show())
  app.on('second-instance', () => { if (window.isMinimized()) window.restore(); window.focus() })
  app.on('window-all-closed', () => app.quit())
  await window.loadURL(startUrl)
}).catch(error => { console.error(error); app.exit(1) })
