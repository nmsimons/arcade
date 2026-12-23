import { neutralController } from './flightInput.ts'
import { DEFAULT_CONTROLLER_LAYOUT } from './controllerLayouts.ts'
import type { ControllerLayout } from './controllerLayouts'
export { CONTROLLER } from './controllerLayouts.ts'

export type ControllerNavigation = 'up' | 'down' | 'left' | 'right'
export const STICK_DEAD_ZONE = .18
export const TRIGGER_DEAD_ZONE = .05
export interface ControllerPad {
  index: number; id: string; connected: boolean; mapping: string
  axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[]
}
export function stickAxis(value = 0) {
  if (!Number.isFinite(value) || Math.abs(value) <= STICK_DEAD_ZONE) return 0
  return Math.sign(value) * Math.min(1, (Math.abs(value) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE))
}
export function triggerPressure(value = 0) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, (value - TRIGGER_DEAD_ZONE) / (1 - TRIGGER_DEAD_ZONE))) : 0
}

function menuAxis(x: number, y: number, previous: ControllerNavigation | null) {
  if (previous) {
    // A thumb held near 45° can wander across the diagonal every frame.
    // Retain its direction through small changes in angle or pressure so
    // the hold timer, rather than stick noise, determines the next step.
    const along = previous === 'up' ? -y : previous === 'down' ? y : previous === 'left' ? -x : x
    const across = previous === 'up' || previous === 'down' ? x : y
    if (along > .38 && Math.abs(across) < along + .14) return previous
  }
  const vertical = Math.abs(y) >= Math.abs(x), axis = vertical ? y : x
  return Math.abs(axis) > .5 ? vertical ? axis < 0 ? 'up' : 'down' : axis < 0 ? 'left' : 'right' : null
}

/** A shared Haven button performs exactly one action. A nearby interaction
 * wins even while unavailable, so a blocked call never teleports the pilot. */
export function controllerHavenAction(pressed: readonly number[], hasInteraction: boolean, layout: ControllerLayout = DEFAULT_CONTROLLER_LAYOUT): 'interact' | 'teleport' | undefined {
  const {interact,teleport}=layout.buttons
  if (pressed.includes(interact) && (hasInteraction || interact!==teleport)) return 'interact'
  if (pressed.includes(teleport)) return 'teleport'
}

// Most keyboard frames have four empty gamepad slots. They need neither
// button tracking nor new vectors. Keep the shared neutral sample immutable.
const noButtons: readonly number[] = Object.freeze([])
const centered = Object.freeze({ x: 0, y: 0 })
const idle = Object.freeze({
  connected: false, disconnected: false, unsupported: false,
  pressed: noButtons, held: noButtons, navigation: null,
  direction: centered, stickDirection: centered, scroll: 0, flight: Object.freeze(neutralController()),
})

/** Pure frame sampler: no browser, storage, game-state or audio dependencies. */
export function createControllerReader(layout: ControllerLayout = DEFAULT_CONTROLLER_LAYOUT) {
  const CONTROLLER = layout.buttons
  let active: string | undefined, context: string | undefined
  let previous = new Set<number>(), blocked = new Set<number>(), axisBlocked = false, scrollBlocked = false
  let menuDirection: ControllerNavigation | null = null, repeatAt = 0
  return {
    layout,
    get device() { return active },
    reset() { context = undefined },
    sample(pads: readonly (ControllerPad | null)[], screen: string, now: number, focused = true, menu?: 'spatial') {
      let pad: ControllerPad | undefined, next: string | undefined, unsupported = false
      for (const candidate of pads) {
        if (!candidate?.connected) continue
        if (candidate.mapping !== 'standard') { unsupported = true; continue }
        const key = `${candidate.index}:${candidate.id}`
        if (!pad || key === active) { pad = candidate; next = key }
        if (key === active) break
      }
      const disconnected = active !== undefined && next !== active
      if (next !== active) { active = next; context = undefined; previous.clear() }
      // Report a lost controller once. Reconnection enters a fresh context
      // so buttons already down cannot act until released.
      if (!pad) return disconnected || unsupported ? { ...idle, disconnected, unsupported } : idle
      const down = new Set<number>()
      const thrust = triggerPressure(pad.buttons[CONTROLLER.thrust]?.value)
      const reverse = triggerPressure(pad.buttons[CONTROLLER.reverse]?.value)
      pad.buttons.forEach((button, index) => {
        // Both flight triggers are analog. Block even a partial pull across
        // screens until released, without a digital activation threshold.
        const pressed = index === CONTROLLER.thrust ? thrust > 0
          : index === CONTROLLER.reverse ? reverse > 0
          : button.pressed || button.value >= .55
        if (pressed) down.add(index)
      })
      const axes = pad.axes
      const x = stickAxis(axes[screen === 'flight' ? layout.axes.turn : layout.axes.menuX]), y = stickAxis(axes[layout.axes.menuY])
      const rawAxis = (index: number) => Number.isFinite(axes[index]) ? Math.max(-1, Math.min(1, axes[index])) : 0
      const rawX = rawAxis(layout.axes.menuX), rawY = rawAxis(layout.axes.menuY)
      const axisActive = screen === 'flight' ? x !== 0 : Math.hypot(rawX, rawY) > STICK_DEAD_ZONE
      const scrollAxis = stickAxis(axes[layout.axes.scroll])
      const isMap = screen === 'map' || screen.startsWith('map:')
      const token = focused ? screen : 'unfocused'
      if (context !== token) {
        context = token; blocked = new Set(down)
        axisBlocked = axisActive
        scrollBlocked = scrollAxis !== 0
        menuDirection = null; repeatAt = 0
      }
      for (const button of blocked) if (!down.has(button)) blocked.delete(button)
      if (!axisActive) axisBlocked = false
      if (scrollAxis === 0) scrollBlocked = false
      const held = (button: number) => focused && down.has(button) && !blocked.has(button)
      const pressed: number[] = [], heldButtons: number[] = []
      for (const button of down) {
        if (!held(button)) continue
        heldButtons.push(button)
        if (!previous.has(button)) pressed.push(button)
      }
      previous = down
      const direction = {
        x: focused && !axisBlocked ? x : 0,
        y: focused && !axisBlocked ? y : 0,
      }
      let navigation: ControllerNavigation | null = null
      if (screen.startsWith('menu:') || isMap) {
        const dx = Number(held(15)) - Number(held(14)), dy = Number(held(13)) - Number(held(12))
        const spatial = menu === 'spatial'
        const desired = isMap || (spatial && (dx || dy)) ? menuAxis(dx, dy, null)
          : menuAxis(dx || direction.x, dy || direction.y, spatial ? menuDirection : null)
        if (desired && (desired !== menuDirection || now >= repeatAt)) {
          navigation = desired; repeatAt = now + (desired !== menuDirection ? 350 : 120)
        }
        menuDirection = desired
      } else menuDirection = null
      return {
        connected: true, disconnected, unsupported: false,
        pressed, held: heldButtons, navigation, direction,
        // Preserve the stick's angle before consumers choose direction sectors.
        // Movement/menu axes keep their existing per-axis response curve.
        stickDirection: focused && !axisBlocked && Math.hypot(rawX, rawY) > STICK_DEAD_ZONE
          ? { x: rawX, y: rawY } : { x: 0, y: 0 },
        scroll: focused && !scrollBlocked && screen.startsWith('menu:') ? scrollAxis : 0,
        flight: screen === 'flight' && focused && !disconnected
          ? { turn: axisBlocked ? 0 : x, thrust: held(CONTROLLER.thrust) ? thrust : 0, reverse: held(CONTROLLER.reverse) ? reverse : 0,
            strafe: Number(held(CONTROLLER.strafeRight))-Number(held(CONTROLLER.strafeLeft)), laser: held(CONTROLLER.laser) }
          : neutralController(),
      }
    },
  }
}
