import { isAbsolute, join } from 'node:path'

// Steam Auto-Cloud has a portable LinuxXdgDataHome root. Chromium's
// userData uses XDG_CONFIG_HOME, which can point somewhere else.
export function saveDirectory({ platform, userData, home, env, standalone, steamId }) {
  const linux = standalone && platform === 'linux' && !env.ARCADE_USER_DATA
  const dataHome = env.XDG_DATA_HOME && isAbsolute(env.XDG_DATA_HOME) ? env.XDG_DATA_HOME : join(home, '.local/share')
  const root = linux ? join(dataHome, 'Chopper Valley') : userData
  return join(root, 'saves', steamId ?? 'local')
}

// Main process only. A direct launch is always local, including on a machine
// with Steam installed. Steam Offline Mode can still supply an account ID.
export function steamAppId(value) {
  if (value === undefined || value === '') return undefined
  if (!/^[1-9]\d{0,9}$/.test(String(value)) || Number(value) > 0xffffffff) throw Error('Invalid Steam App ID.')
  return Number(value)
}

export const dayKey = 'chopper-valley:blackwood:day:2'
export const schoolKey = 'chopper-valley:flight-school:v1'

export function earned(key, data) {
  if (key !== dayKey && key !== schoolKey || !data) return []
  let saved
  try { saved = JSON.parse(data) } catch { return [] }
  const awards = []
  if (key === schoolKey) {
    const passed = saved?.completed
    if (!Array.isArray(passed)) return []
    if (passed.includes('start')) awards.push('CV_COLD_START')
    if (['start', 'hover', 'taxi', 'turn', 'circuit', 'check'].every(id => passed.includes(id))) awards.push('CV_WINGS')
  } else {
    const morning = saved?.morning
    if (!Number.isSafeInteger(morning?.number) || !morning.season || morning.number < 1) return []
    if (morning.number >= 2) awards.push('CV_FIRST_DAY')
    if (morning.season.owing === 0 && morning.season.owned > 0) awards.push('CV_OWNER')
  }
  return awards
}

export function connectSteam({ appId, launchId, load, onOverlay, warn = console.warn }) {
  if (!appId || String(appId) !== launchId) return
  let sdk, unsubscribe, timer
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    clearInterval(timer)
    try { unsubscribe?.() } catch { warn('Could not detach Steam overlay.') }
    try { sdk?.shutdown() } catch { warn('Could not close Steam cleanly.') }
  }
  try {
    sdk = load()
    if (!sdk.init({ appId })) throw Error('Steam initialization failed.')
    const { steamId } = sdk.getStatus()
    if (!/^[1-9]\d{16}$/.test(steamId) || sdk.utils.getAppID() !== appId) throw Error('Unexpected Steam identity.')

    // Steam's Gamepad template supplies the standard axes and buttons to
    // Chromium. Use the native API for the binding panel, not a second poller.
    let input = false
    try { input = sdk.input.init(false) } catch { warn('Steam Input unavailable. Using standard controllers.') }
    try { unsubscribe = sdk.overlay.onGameOverlayActivated(({ active }) => onOverlay(active)) }
    catch { warn('Steam overlay notifications unavailable.') }
    timer = setInterval(() => {
      try { sdk.runCallbacks() }
      catch {
        clearInterval(timer)
        onOverlay(false)
        warn('Steam callbacks stopped. Your local game is still available.')
      }
    }, 1000 / 30)
    timer.unref()

    // Retry failed awards on the next save and recheck progress on launch.
    // The Steam API itself queues successful offline awards.
    const done = new Set(), pending = new Set()
    async function reconcile(key, data) {
      for (const id of earned(key, data)) {
        if (closed || done.has(id) || pending.has(id)) continue
        pending.add(id)
        try {
          if (await sdk.achievements.isAchievementUnlocked(id) || (!closed && await sdk.achievements.unlockAchievement(id))) done.add(id)
        } catch { warn('Steam achievement deferred.') }
        finally { pending.delete(id) }
      }
    }
    function show(panel) {
      try {
        if (closed || !sdk.utils.isOverlayEnabled()) return false
        if (panel === 'achievements') {
          sdk.overlay.activateGameOverlay('Achievements')
          return true
        }
        if (input && panel === 'bindings') {
          const [pad] = sdk.input.getConnectedControllers()
          return !!pad && sdk.input.showBindingPanel(pad)
        }
      } catch { warn('Steam panel unavailable.') }
      return false
    }
    return { steamId, close, show, reconcile }
  } catch {
    close()
    warn('Steam unavailable. Playing with a separate local save.')
  }
}
