import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { getPlatform } from './platform/runtime'
import { createControllerReader } from './games/hardVacuum/controllerInput'
import { topDialog } from './games/hardVacuum/dialogNavigation'
import { controlDialog, dialogControllers, scrollDialog } from './games/hardVacuum/controllerUi'
import { createKeyboardGate } from './games/hardVacuum/keyboardGate'
import { ControlHintsContext } from './games/hardVacuum/controlHints'

/** Arcade and standalone games share the same pad reader, hints and held-key gate. */
export function MenuControls({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [controller] = useState(createControllerReader)
  const [keyboard] = useState(createKeyboardGate)
  const [controllerDevice, setControllerDevice] = useState<string>()

  const pollMenuController = useEffectEvent((now: number, dialogs: HTMLCollectionOf<Element>) => {
    // Each game handles its own menus. The live collection lets us skip the
    // second layout read, but a held key must still see screen transitions.
    const gameOwnsMenu = dialogs.length === 1 && !dialogs[0].hasAttribute('data-global-menu')
    if (!keyboard.hasHeldKeys && (!dialogs.length || gameOwnsMenu)) {
      controller.reset()
      return
    }
    const dialog = dialogs.length ? topDialog() : undefined
    keyboard.enter(`${pathname}:${dialog?.dataset.dialogScreen ?? 'game'}`)
    if (!dialog?.dataset.globalMenu) { controller.reset(); return }
    let pads: (Gamepad | null)[] = []
    try { pads = [...navigator.getGamepads?.() ?? []] } catch { /* Keyboard remains available. */ }
    const control = dialogControllers.get(dialog)
    const focused = document.hasFocus() && document.visibilityState !== 'hidden'
    const input = controller.sample(pads, `menu:${dialog.dataset.dialogScreen}`, now, focused, control ? 'spatial' : undefined)
    if (controller.device !== controllerDevice) setControllerDevice(controller.device)
    if (control) return control(input, now)
    if (input.pressed.includes(controller.layout.buttons.back)) controlDialog(dialog, 'back')
    else if (input.pressed.includes(controller.layout.buttons.confirm)) controlDialog(dialog, 'confirm')
    else if (input.navigation) controlDialog(dialog, input.navigation)
    scrollDialog(dialog, input.scroll * 8)
  })
  useEffect(() => {
    controller.reset()
    let frame: number
    const dialogs = document.getElementsByClassName('game-dialog')
    const platform = getPlatform()
    let suspended = false
    const poll = (now: number) => {
      if (platform.interrupted?.()) { suspended = true; return }
      pollMenuController(now, dialogs)
      frame = requestAnimationFrame(poll)
    }
    const unsubscribe = platform.onResume?.(() => {
      if (!suspended) return
      suspended = false
      frame = requestAnimationFrame(poll)
    })
    const reset = () => { controller.reset(); keyboard.reset() }
    const keyDown = (event: KeyboardEvent) => {
      // Controller-generated Escape events have no keyup and are not physical keys.
      if (!event.isTrusted || event.altKey || event.ctrlKey || event.metaKey) return
      const screen = `${window.location.pathname}:${topDialog()?.dataset.dialogScreen ?? 'game'}`
      if (!keyboard.press(event.code || event.key, screen, event.repeat)) {
        event.preventDefault(); event.stopImmediatePropagation()
      }
    }
    const keyUp = (event: KeyboardEvent) => { if (event.isTrusted) keyboard.release(event.code || event.key) }
    window.addEventListener('keydown', keyDown, true); window.addEventListener('keyup', keyUp, true)
    window.addEventListener('blur', reset); window.addEventListener('focus', reset)
    document.addEventListener('visibilitychange', reset)
    frame = requestAnimationFrame(poll)
    return () => {
      unsubscribe?.()
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', reset); window.removeEventListener('focus', reset)
      document.removeEventListener('visibilitychange', reset)
      window.removeEventListener('keydown', keyDown, true); window.removeEventListener('keyup', keyUp, true)
    }
  }, [controller, keyboard])

  return (
    <ControlHintsContext.Provider value={{ connected: !!controllerDevice, device: controllerDevice, layout: controller.layout }}>
      {children}
    </ControlHintsContext.Provider>
  )
}
