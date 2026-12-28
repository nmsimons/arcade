import { moveBearing, type footCamera } from './view.ts'
import { sprintButton } from './buttons.ts'
import { ease } from './gait.ts'
import { walkSpeed, jogSpeed, runSpeed } from './pilot.ts'
import { triggerPressure } from '../hardVacuum/controllerInput.ts'
import { approach, clamp, neutral } from './flight.ts'
import type { Controls, Flight } from './flight.ts'
type Pad = Pick<Gamepad, 'axes' | 'buttons'>

function curve(x: number) {
  const t = clamp((Math.abs(x) - 0.13) / 0.87, 0, 1)
  return Math.sign(x) * t * (0.44 + 0.56 * t)
}

// Match both slopes at half travel so small corrections around hover feel
// the same in either direction. The first part of the squeeze spans zero to
// approach power. Cabin load changes lift, never the lever position.
export function collectivePosition(pressure: number) {
  const t = triggerPressure(pressure)
  const middle = triggerPressure(0.5)
  if (t === 0) return 0
  if (t <= middle) {
    const gap = 1 - t / middle
    return 0.54 - 0.18 * gap - 0.36 * gap ** 4
  }
  const travel = (t - middle) / (1 - middle)
  return 0.54 + 0.2 * travel + 0.26 * travel ** 5
}

function lookHeld(pad: Pad | undefined, held = false) {
  const button = pad?.buttons[6]
  return !!button && (button.pressed || button.value > (held ? 0.074 : 0.14))
}

export function padControls(pad?: Pad, looking = lookHeld(pad)): Controls {
  if (!pad) return neutral()
  const x = pad.axes[0] || 0,
    y = pad.axes[1] || 0
  const r = Math.hypot(x, y),
    gain = r ? curve(r) / r : 0
  return {
    lever: 0,
    forward: -y * gain,
    right: x * gain,
    pedal: looking ? 0 : curve(pad.axes[2] || 0),
  }
}

// A press belongs to the screen or the seat it began in. Ignore a button
// still down from there until it comes up. Everything else works at once.
export function carriedPresses(pad: Pad, trigger = true) {
  const held = new Set<number>()
  pad.buttons.forEach((b, i) => { if (down(b) && (trigger || i !== 7)) held.add(i) })
  return held
}
const down = (b?: GamepadButton) => !!b && (b.pressed || b.value > .05)
const up = { pressed: false, touched: false, value: 0 }
export function freshInput<T extends Pad>(pad: T, held: Set<number>): Pad {
  for (const i of held) if (!down(pad.buttons[i])) held.delete(i)
  return held.size ? { axes: pad.axes, buttons: pad.buttons.map((b, i) => held.has(i) ? up : b) } : pad
}
export function createInput() {
  const k = neutral()
  let captured = false
  let waitForRelease = false
  let looking = false
  let waitForCentre = false
  return function sample(keys: Set<string>, current: number, pad?: Pad, seated = true) {
    const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
    const lever = axis('KeyW', 'KeyS')
    k.lever = lever ? approach(k.lever * lever < 0 ? 0 : k.lever, lever, 4) : 0
    const yaw = axis('KeyD', 'KeyA')
    k.pedal = approach(k.pedal, yaw, yaw ? 6 : 16)
    // Match half stick on demand without taking full cyclic away at cruise.
    const cyclic = keys.has('ShiftLeft') || keys.has('ShiftRight') ? .5 : 1
    k.forward = approach(k.forward, cyclic * axis('ArrowUp', 'ArrowDown'), 3.8)
    k.right = approach(k.right, cyclic * axis('ArrowRight', 'ArrowLeft'), 3.8)
    const x = pad?.axes[2] || 0,
      y = pad?.axes[3] || 0
    looking = lookHeld(pad, looking)
    // The camera and the aircraft share a stick. Returning from a
    // pan with the stick still over must not kick the tail around.
    waitForCentre = looking || (waitForCentre && Math.abs(x) > 0.13)
    const pan = seated ? axis('Period', 'Comma') : 0
    const cameraTilt = clamp(curve(y) + .65 * axis('BracketRight', 'BracketLeft'), -1, 1)
    const look = looking ? { orbit: curve(x), tilt: cameraTilt } :
      pan ? { orbit: pan * .72, tilt: 0, panOnly: true } : undefined
    const input = padControls(pad, waitForCentre)
    for (const name of Object.keys(k) as (keyof typeof k)[]) input[name] = clamp(input[name] + k[name], -1, 1)
    // After a pause or keyboard adjustment, pick up the current lever position
    // on the way up. An idle or stale trigger must never dump collective.
    if (pad) {
      const pressure = pad.buttons[7]?.value ?? 0
      const pulled = triggerPressure(pressure) > 0
      const target = collectivePosition(pressure)
      if (lever) {
        captured = false
        waitForRelease = pulled
      } else if (waitForRelease) {
        waitForRelease = pulled
      } else if (captured || (pulled && target >= current - 0.005)) {
        captured = true
        input.collectiveTarget = target
      }
    }
    return { ...input, waitForRelease, look, cameraTilt }
  }
}

// Comfortable cruising speed on foot, below the fast jog used for traversal.
export const relaxedJogSpeed = 3.2

// One radial dead zone preserves stick angle and equal speeds on diagonals.
// Half travel is a walk. Hold the right bumper for the full sprint curve.
export function onFoot(
  keys: Set<string>,
  view: number | ReturnType<typeof footCamera>,
  pad?: Pad,
  mode: Flight['pilot']['travel']['mode'] = 'ground',
) {
  const onLine = mode === 'rope' || mode === 'swing' || mode === 'abseil' || mode === 'rappel'
  const key = (letter: string, arrow: string) => Number(keys.has(letter) || keys.has(arrow))
  const x = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft')
  const y = key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp')
  const orbitKey = Number(keys.has('Period')) - Number(keys.has('Comma'))
  const tiltKey = Number(keys.has('BracketRight')) - Number(keys.has('BracketLeft'))
  const pan = keys.has('KeyB') && mode === 'ground' ? .56 : 0
  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : walkSpeed / runSpeed
  const stride = speed / Math.max(1, Math.hypot(x, y))
  const a = pad?.axes[0] || 0,
    b = pad?.axes[1] || 0
  const radius = Math.hypot(a, b)
  const tilt = clamp((radius - 0.13) / 0.87, 0, 1)
  const axis = radius ? tilt / radius : 0
  // Keep full stick authority in the water, on ropes and on climbing holds.
  // A running jump uses the same speed control as its approach.
  const striding = mode === 'ground' || mode === 'air' || mode === 'vault' || mode === 'wall'
  let pace = Math.min(tilt * 3.75, relaxedJogSpeed)
  if (!striding || pad?.buttons[sprintButton.index]?.pressed) {
    const jog = tilt * (3.75 + (jogSpeed - 3.75) * ease((tilt - 0.45) / 0.55))
    pace = jog + (runSpeed - jog) * ease((tilt - 0.6) / 0.37)
  }
  const gain = radius ? pace / (radius * runSpeed) : 0
  const right = x * stride + a * gain,
    down = y * stride + b * gain
  const rotation = typeof view === 'number' ? view : moveBearing(view, right, down)
  const c = Math.cos(rotation),
    s = Math.sin(rotation)
  return {
    x: right * c + down * s,
    y: down * c - right * s,
    jump: keys.has('Space'),
    push: onLine ? triggerPressure(pad?.buttons[7]?.value) || Number(!!pad?.buttons[7]?.pressed) : 0,
    drop: keys.has('KeyQ') || !!pad?.buttons[1]?.pressed,
    across: clamp(x + a * axis, -1, 1),
    climb: clamp(-y - b * axis, -1, 1),
    ropeBearing: mode === 'rappel' ? rotation : undefined,
    orbit: clamp(curve(pad?.axes[2] || 0) + pan * x + .72 * orbitKey, -1, 1),
    tilt: clamp(curve(pad?.axes[3] || 0) + pan * y + .65 * tiltKey, -1, 1),
  }
}

export function truckSteer(keys: Set<string>, pad?: Pad) {
  const right = Number(keys.has('KeyD') || keys.has('ArrowRight'))
  const left = Number(keys.has('KeyA') || keys.has('ArrowLeft'))
  return clamp(right - left + curve(pad?.axes[0] || 0), -1, 1)
}

export function truckThrottle(keys: Set<string>, pad?: Pad) {
  const forward = Number(keys.has('KeyW') || keys.has('ArrowUp'))
  const reverse = Number(keys.has('KeyS') || keys.has('ArrowDown'))
  return clamp(
    forward - reverse + triggerPressure(pad?.buttons[7]?.value) - triggerPressure(pad?.buttons[6]?.value),
    -1,
    1,
  )
}
