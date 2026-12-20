import { useEffect, useEffectEvent, useState } from 'react'
import { createControllerReader, type ControllerNavigation } from '../hardVacuum/controllerInput'
import { topDialog } from '../hardVacuum/dialogNavigation'
import { controlDialog } from '../hardVacuum/controllerUi'
import type { Command } from './puzzle'

type Action = Extract<Command, string> | 'pause' | 'back' | 'advance'
const keys: Record<string, Action> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Enter: 'select', Space: 'select',
  Tab: 'cycle', KeyR: 'turn', KeyQ: 'turnBack', KeyZ: 'undo', KeyY: 'redo', Escape: 'back', KeyP: 'pause',
}
const buttons: Record<number, Action> = { 0: 'select', 1: 'back', 2: 'turn', 3: 'cycle', 4: 'undo', 5: 'redo', 9: 'pause' }
const pulses = {
  lift: [42, .08, .24], tick: [17, 0, .12], turn: [30, .05, .22],
  china: [52, .09, .38], metal: [77, .33, .29], bump: [68, .18, .54], win: [148, .34, .48],
}
export type Touch = keyof typeof pulses

function pulse(device: Gamepad, touch: Touch) {
  const [duration, strongMagnitude, weakMagnitude] = pulses[touch]
  try {
    void device.vibrationActuator?.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude }).catch(() => {})
  } catch { /* Rumble is optional on standard controllers. */ }
}

function createGrip() {
  return {
    reader: createControllerReader(), device: -1, pressAt: null as number | null, dragged: false,
    direction: null as ControllerNavigation | null, repeatAt: 0, triggers: [false, false],
  }
}
type Grip = ReturnType<typeof createGrip>

// Lock a diagonal to its dominant axis until the player clearly turns or
// releases. Use a shorter repeat delay than a menu for the three-slot racks.
function step(grip: Grip, x: number, y: number, now: number) {
  const horizontal = grip.direction === 'left' || grip.direction === 'right'
  const bias = grip.direction ? horizontal ? .19 : -.19 : 0
  const across = Math.abs(x) + bias > Math.abs(y)
  const axis = across ? x : y
  if (Math.abs(axis) < (grip.direction ? .27 : .49)) {
    grip.direction = null
    return
  }
  const direction = across ? axis < 0 ? 'left' : 'right' : axis < 0 ? 'up' : 'down'
  const fresh = direction !== grip.direction
  if (!fresh && now < grip.repeatAt) return
  grip.direction = direction
  grip.repeatAt = now + (fresh ? 258 : 120)
  return direction
}

export function useControls(screen: string, carrying: boolean, send: (action: Action) => Touch | undefined, pause: () => void) {
  const [pad, setPad] = useState(false)
  const [holding, setHolding] = useState(false)
  const onBlur = useEffectEvent(pause)
  const keyDown = useEffectEvent((grip: Grip, event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return
    const action = event.shiftKey && event.code === 'Tab' ? 'previous' : keys[event.code]
    if (!action || (topDialog() && action !== 'pause')) return
    event.preventDefault()
    if (event.repeat && !['left','right','up','down'].includes(action)) return
    grip.pressAt = null
    if (holding) setHolding(false)
    if (pad) setPad(false)
    send(action)
  })
  const sample = useEffectEvent((grip: Grip, now: number) => {
    let pads: (Gamepad | null)[] = []
    try { pads = [...navigator.getGamepads?.() ?? []] } catch { /* Keyboard remains available. */ }
    const input = grip.reader.sample(pads, 'menu:dishes:' + screen, now, document.hasFocus() && !document.hidden)
    if (input.disconnected) {
      grip.pressAt = null
      grip.device = -1
      setPad(false)
      setHolding(false)
      pause()
      return
    }
    if (!input.connected) return
    const device = pads[grip.device] ?? pads.find(p => p?.connected && p.mapping === 'standard')
    if (!device) return
    if (grip.device !== device.index) {
      grip.device = device.index
      setPad(true)
    }
    const button = buttons[input.pressed.find(i => buttons[i]) ?? -1]
    const dialog = topDialog()
    if (dialog) {
      grip.pressAt = null
      grip.direction = null
      if (holding) setHolding(false)
      if (button === 'back' || button === 'pause') controlDialog(dialog, 'back')
      else if (button === 'select') controlDialog(dialog, 'confirm')
      else if (input.navigation) controlDialog(dialog, input.navigation)
      return
    }
    const down = (i: number) => input.held.includes(i)
    const direction = step(grip, Number(down(15)) - Number(down(14)) || input.direction.x,
      Number(down(13)) - Number(down(12)) || input.direction.y, now)
    let turn: Action | undefined
    for (const i of [0, 1]) {
      const pressure = down(i + 6) ? device.buttons[i + 6].value : 0
      if (pressure < .2) grip.triggers[i] = false
      if (!grip.triggers[i] && pressure > .48) {
        grip.triggers[i] = true
        turn = i ? 'turn' : 'turnBack'
      }
    }

    // A tap latches the dish. Holding A through a move or a turn gives a
    // physical grab and release, without requiring a second press.
    // Only a fresh face-button press with empty hands can advance.
    // Triggers also rotate, but must never leave a solved board.
    let action: Action | undefined = button === 'turn' && !carrying ? 'advance' : button ?? turn ?? direction
    if (grip.pressAt !== null && !down(0) && !turn && !direction) {
      if (carrying && (grip.dragged || now - grip.pressAt >= 270) && !button) action = 'select'
      grip.pressAt = null
    }
    const hold = grip.pressAt !== null && carrying && (grip.dragged || now - grip.pressAt >= 270)
    if (hold !== holding) setHolding(hold)
    if (!action) return
    if (!pad) setPad(true)
    const feedback = send(action)
    if (feedback === 'lift' && button === 'select') {
      grip.pressAt = now
      grip.dragged = false
    } else if (action === 'back' || action === 'pause' || action === 'undo' || action === 'redo') {
      grip.pressAt = null
    } else if (grip.pressAt !== null && feedback) grip.dragged = true
    if (action === 'select' || action === 'cycle' || action === 'back') grip.repeatAt = Infinity
    if (feedback) pulse(device, feedback)
  })
  useEffect(() => {
    const grip = createGrip()
    const onKey = (event: KeyboardEvent) => keyDown(grip, event)
    let frame: number
    const poll = (now: number) => { sample(grip, now); frame = requestAnimationFrame(poll) }
    const blur = () => { grip.reader.reset(); grip.pressAt = null; onBlur() }
    const visibility = () => { if (document.hidden) blur() }
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', visibility)
    frame = requestAnimationFrame(poll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', blur)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  return { pad, holding }
}
