import { havenPosition, havenReady } from './campaign.ts'
import { havenDockStencilVisible } from './campaignFloor.ts'
import type { Expedition, ExpeditionRuntime } from './expedition'
import { DOCK_SPEED, dockingReadiness } from './expeditionPhysics.ts'
import { RECOVERY_GRIP, RECOVERY_HAUL, RECOVERY_RADIUS, RECOVERY_SEAL, RECOVERY_SPEED } from './havenRecovery.ts'
import { PICKUPS } from './stationDefinitions.ts'
import { survivalPod } from './survivalPods.ts'
import type { Harpoon, Ship, TetherBody } from './types'
import { laserCapacityMs } from './upgrades.ts'

// Round normally near rest, but never round an overspeed down to the limit.
const displaySpeed = (speed: number, limit: number) => speed > limit ? Math.ceil(speed) : Math.round(speed)

function cargoName(id: string) {
  if (id === 'core') return 'Ignition core'
  return survivalPod(id)?.label ?? PICKUPS.find(item => item.id === id)?.label ?? 'Salvage'
}

function loadName(body: TetherBody) {
  if (body.cargoId) return cargoName(body.cargoId)
  if (body.sourceId) return 'Power cell'
  if (body.botId) return 'Station bot'
  if (body.kind === 'red') return 'Volatile ore'
  if (body.kind === 'blue') return 'Blue ore'
  return 'Asteroid'
}

export interface LoadReading {
  name: string
  phase: string
  fast?: boolean
  progress?: number
}

function loadReading(state: Expedition, runtime: ExpeditionRuntime, hook: Harpoon): LoadReading | undefined {
  const transfer = runtime.recovery
  if (transfer) {
    const phase = transfer.secured ? 'Secured' : transfer.time < RECOVERY_GRIP ? 'Capture'
      : transfer.time < RECOVERY_HAUL ? 'Hauling' : 'Sealing'
    return { name: cargoName(transfer.id), phase, progress: Math.min(1, transfer.time / RECOVERY_SEAL) }
  }
  if (hook.state === 'deployed') return { name: 'No contact', phase: 'Hook out' }
  if (hook.state !== 'attached' || hook.rock.terminalId || hook.rock.identity?.type === 'haven-link') return
  const body = hook.rock, haven = havenPosition(state)
  const approaching = body.cargoId && body.cargoId !== 'core' && !body.anchored &&
    havenReady(state) &&
    Math.hypot(body.pos.x - haven.x, body.pos.y - haven.y) < RECOVERY_RADIUS * 2
  const speed = Math.hypot(body.vel.x, body.vel.y)
  if (approaching) return { name: loadName(body), phase: `Load ${displaySpeed(speed, RECOVERY_SPEED)} / ${RECOVERY_SPEED}`, fast: speed > RECOVERY_SPEED }
  return { name: loadName(body), phase: body.anchored ? 'Anchored' : 'On tow' }
}

/** Read live instruments at HUD publication time. No telemetry goes into a save. */
export function flightTelemetry(state: Expedition, runtime: ExpeditionRuntime, ship: Ship, hook: Harpoon,
  laser: { energyMs: number; cooldownMs: number }) {
  const haven = havenPosition(state)
  const distance = Math.hypot(ship.pos.x - haven.x, ship.pos.y - haven.y)
  const speed = Math.hypot(ship.vel.x, ship.vel.y)
  const approach = distance <= 240 && havenDockStencilVisible(state, runtime)
  const dock = approach ? dockingReadiness(ship, haven) : undefined
  return {
    // Same world orientation as the flight view. Suppress the course marker
    // when the speed readout is zero, where tiny solver impulses can flip it.
    heading: ship.angle * 180 / Math.PI,
    course: speed < .5 ? undefined : Math.atan2(ship.vel.y, ship.vel.x) * 180 / Math.PI,
    speed: displaySpeed(speed, DOCK_SPEED), fast: approach && speed > DOCK_SPEED, dock,
    laser: Math.round(100 * laser.energyMs / laserCapacityMs(state)),
    cooling: laser.cooldownMs > 0,
    load: loadReading(state, runtime, hook),
  }
}
export type FlightTelemetry = ReturnType<typeof flightTelemetry>
