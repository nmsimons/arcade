import { createControllerReader, stickAxis, triggerPressure } from '../hardVacuum/controllerInput.ts'
import type { ControllerPad } from '../hardVacuum/controllerInput.ts'
import { TUNING } from './model.ts'

export function keyboardMovement(keys: ReadonlySet<string>) {
  const direction = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
  return direction * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? TUNING.walkSpeed / TUNING.runSpeed : 1)
}
/** Directions, walk and crouch: the held keys that carry into play from a menu, a pause or a restart. */
const CARRIED_KEYS = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyS', 'ArrowDown'])
/**
 * The keys held in play. Those pressed on another screen, or before a restart, count only toward walking and
 * crouching, so the robot sets off at once when play begins. Everything else still needs a fresh press: a held Up
 * would go back through the door the robot has just come out of, a held Down would let go of a ledge, and a held
 * Jump would jump.
 */
export function createPlayKeys() {
  const down = new Set<string>(), pressed = new Set<string>(), carried = new Set<string>()
  return {
    /** A key went down or came up, on any screen. */
    track(code: string, isDown: boolean) { if (isDown) down.add(code); else { down.delete(code); carried.delete(code) } },
    /** A key pressed in play. */
    press(code: string) { pressed.add(code); carried.delete(code) },
    release(code: string) { pressed.delete(code); carried.delete(code) },
    /** Play begins: held directions, walk and crouch carry in. */
    begin() {
      pressed.clear(); carried.clear()
      for (const code of down) if (CARRIED_KEYS.has(code)) carried.add(code)
    },
    /** Play stops; the keys may still be held. */
    clear() { pressed.clear(); carried.clear() },
    /** What is held is no longer known, though play goes on with the keys pressed in it. */
    forgetHeld() { down.clear() },
    /** The window lost the keyboard, so no key is known to be held any longer. */
    forget() { down.clear(); pressed.clear(); carried.clear() },
    has: (code: string) => pressed.has(code),
    get movement() { return keyboardMovement(carried.size ? new Set([...pressed, ...carried]) : pressed) },
    get crouch() { return ['KeyS', 'ArrowDown'].some(code => pressed.has(code) || carried.has(code)) },
  }
}

export function createJumpController() {
  const reader = createControllerReader(), axes = reader.layout.axes
  // The reader asks for the stick to be centered whenever the screen changes. On a pad that was there before play
  // began, a direction or crouch already held carries in, as a key does. Up, Down and every action still wait:
  // the stick's up and down until it has come back level, the buttons for a release.
  let carry = false, level = false, entering = true, watched: string | undefined
  return {
    get device() { return reader.device },
    reset() { reader.reset(); entering = true },
    sample(pads: readonly (ControllerPad | null)[], screen: string, now: number, focused = true, dialog?: string) {
      const sample = reader.sample(pads, screen === 'playing' ? 'jumping' : `menu:jumping-${dialog ?? screen}`, now, focused, dialog ? 'spatial' : undefined)
      const held = (button: number) => sample.held.includes(button)
      const playing = screen === 'playing' && !dialog, device = focused ? reader.device : undefined
      if (!playing || !device || device !== watched) carry = false
      else if (entering) { carry = true; level = false }
      entering = !playing; watched = device
      const zooming = playing && held(6)
      const pad = carry || zooming ? pads.find(pad => pad?.connected && `${pad.index}:${pad.id}` === device) : undefined
      let stick = sample.direction, aim = sample.stickDirection, side = Number(held(15)) - Number(held(14)), crouch = held(13)
      if (carry && pad) {
        const x = stickAxis(pad.axes[axes.menuX]), y = stickAxis(pad.axes[axes.menuY]), down = (button: number) => !!pad.buttons[button]?.pressed
        level ||= Math.abs(y) <= .5
        crouch ||= down(13) || y > .65; side = Number(down(15)) - Number(down(14))
        if (!stick.x && !stick.y) stick = { x, y: level ? y : 0 }
        if (!aim.x && !aim.y) aim = { x: x && pad.axes[axes.menuX], y: level && y ? pad.axes[axes.menuY] : 0 }
      }
      return { ...sample, move: side || stick.x,
        zoom: zooming ? triggerPressure(pad?.buttons[6]?.value) : 0,
        swimVertical: Number(held(13)) - Number(held(12)) || stick.y,
        // Y picks up or drops, the right trigger fires the held tool, X shoves.
        interact: held(3), use: held(7), shove: held(2),
        aimX: side || aim.x,
        aimY: Number(held(13)) - Number(held(12)) || aim.y,
        jump: held(0), climb: held(12) || stick.y < -.5, drop: held(1) || held(13) || stick.y > .65,
        descend: held(13) || stick.y > .65, detach: held(1),
        crouch: crouch || stick.y > .65, reach: false,
        pause: sample.pressed.includes(9) }
    },
  }
}
