import type { Flight } from './flight.ts'
import { millFor } from './millStation.ts'

export const rumbleLevels = ['Off', 'Low', 'Normal'] as const
export type RumbleLevel = typeof rumbleLevels[number]

type Motor = GamepadHapticActuator & { effects?: readonly string[] }
function motor(pad?: Gamepad) {
  try {
    const device: Motor | undefined = pad?.connected ? pad.vibrationActuator : undefined
    if (device?.playEffect && (!device.effects || device.effects.includes('dual-rumble'))) return device
  } catch { /* A device may disappear between polling and playback. */ }
}

async function play(device: Motor, duration: number, strongMagnitude: number, weakMagnitude: number) {
  try {
    return await device.playEffect('dual-rumble', { duration, startDelay: 0, strongMagnitude, weakMagnitude })
  } catch {
    // Some browsers report a motor even when the driver rejects output.
    return 'unavailable'
  }
}

function sample(f: Flight) {
  const d = f.truck
  const crane = millFor(f)
  return {
    crane: crane?.operating ? crane.stage : undefined,
    flight: f, stage: f.engine.stage, touchdown: f.touchdown, bouncing: f.bouncing,
    driving: f.pilot.mode === 'driving' && !d.shotgun && d.ready,
    impact: d.bumpTime, slope: d.slope, grade: d.grade, warp: d.axleWarp,
    joint: Math.floor(d.distance * .5),
  }
}

// Sample contacts once per presented frame. All effects have short, bounded
// lifetimes. No timers can continue to play after leaving a flight.
export function createRumble() {
  let previous: ReturnType<typeof sample> | undefined
  let actuator: Motor | undefined
  let rolling = false, until = 0, nextBump = 0, nextGravel = 0, nextSkid = 0

  function silence() {
    try { void actuator?.reset?.()?.catch(() => {}) } catch { /* Already disconnected. */ }
    rolling = false
  }
  function stop() {
    silence()
    previous = actuator = undefined
    until = nextBump = nextGravel = nextSkid = 0
  }

  // A completed request only confirms the browser accepted the command.
  // Use a fixed, unmistakable pulse independent of the gameplay mix.
  async function test(pad?: Gamepad) {
    stop()
    if (!pad?.connected) return 'Press a controller button to connect.'
    actuator = motor(pad)
    if (!actuator) return 'No rumble support for this controller in this browser.'
    const result = await play(actuator, 440, .82, .85)
    if (result === 'preempted') return 'Test interrupted.'
    if (result !== 'complete') return 'The browser couldn’t play the test pulse.'
    return 'Pulse sent. If silent on Mac, try Bluetooth.'
  }

  function update(f: Flight, pad: Gamepad | undefined, level: RumbleLevel) {
    const device = level === 'Off' || f.stopped ? undefined : motor(pad)
    if (!device) {
      if (actuator) stop()
      return
    }
    if (actuator !== device || previous?.flight !== f) stop()
    const last = previous
    previous = sample(f)
    actuator = device
    if (!last) return // A new pad, save or resume starts with the current contacts.

    const now = f.time
    const strength = level === 'Low' ? .55 : 1
    const pulse = (duration: number, strong: number, weak: number, road = false) => {
      until = now + duration / 1000
      rolling = road
      void play(device, duration, strong * strength, weak * strength)
    }

    if (f.pilot.mode === 'seated') {
      if (f.touchdown > last.touchdown && !last.bouncing) {
        const rate = Math.min(6, Math.max(0, f.landingRate, f.landingSpeed * .35))
        return pulse(Math.round(24 + 15 * rate), .015 + rate * .081, .05 + rate * .043)
      }
      if (last.stage === 'starting' && f.engine.stage === 'ignition') return pulse(105, .13, .18)
    }
    if (last.crane === 'hook' && previous.crane === 'rig') return pulse(42, .035, .21)
    if (last.crane === 'lower' && previous.crane === 'strap') return pulse(78, .24, .095)
    if (!previous.driving || !last.driving) {
      if (rolling) silence()
      return
    }

    // A crash takes priority over the wheel and suspension cues. Let that
    // pulse finish even if the tyres start sliding on the same contact.
    const d = f.truck
    if (d.bumpTime > last.impact) {
      nextBump = now + .22
      return pulse(Math.round(55 + d.bump * 65), .15 + .48 * d.bump, (d.metal ? .5 : .32) * d.bump)
    }
    if (!rolling && now < until) return
    const speed = Math.hypot(d.speed, d.slide)
    const tread = Math.min(1, speed / 14) ** .74
    const jolt = Math.max(Math.abs(d.axleWarp - last.warp), Math.abs(d.grade - last.grade), Math.abs(d.slope - last.slope))
    if (now >= nextBump && speed > 2 && (jolt > .022 || (d.deck && previous.joint !== last.joint))) {
      nextBump = now + .14
      return pulse(44, (.08 + Math.min(.18, 3 * jolt)) * tread, .17 * tread)
    }
    const slip = d.tracks.skid
    if (slip > .02) {
      if (now < nextSkid) return
      nextSkid = now + .05
      return pulse(52, .13 * slip, .31 * slip, true)
    }
    const gravel = d.paved || d.deck || d.depth ? 0 : (1 - d.grass) * tread
    if (gravel > .1) {
      if (now < nextGravel) return
      const variation = Math.sin(d.distance * 3.73)
      nextGravel = now + .15 - .045 * tread + .035 * variation
      return pulse(32, .018 * gravel, (.098 + .023 * variation) * gravel, true)
    }
    if (rolling) silence()
  }
  return { update, stop, test }
}
