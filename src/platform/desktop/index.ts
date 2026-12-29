import type { DesktopBridge, PlatformServices } from '../contracts.ts'

export function desktopPlatform(bridge: DesktopBridge | undefined, standalone?: PlatformServices['standalone']): PlatformServices {
  if (!bridge) throw new Error('The desktop bridge is unavailable. Launch the game through its desktop executable.')
  let blocked = false
  const resume = new Set<() => void>()
  // Overlay/IME events dispatched directly to the document can bypass
  // Electron's before-input-event. Guard the active dialog as well as flight.
  const guard = (event: Event) => {
    if (!blocked) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  if (standalone) {
    for (const event of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'wheel']) {
      window.addEventListener(event, guard, { capture: true, passive: false })
    }
  }
  bridge.onInterruption?.(next => {
    if (blocked === next) return
    blocked = next
    // Use each game's existing blur handler to save, silence and pause.
    // Resume requires a deliberate press after the overlay closes.
    if (blocked) window.dispatchEvent(new Event('blur'))
    else for (const listener of resume) listener()
  })
  return {
    kind: 'desktop', standalone, accounts: false, storage: () => bridge.storage,
    toggleFullscreen: () => bridge.toggleFullscreen(), quit: () => bridge.quit(),
    interrupted: () => blocked, steam: bridge.steam, steamPanel: panel => bridge.steamPanel(panel),
    onResume(callback) {
      resume.add(callback)
      return () => { resume.delete(callback) }
    },
  }
}
