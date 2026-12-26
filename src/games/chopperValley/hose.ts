import { cabinClearing } from './district.ts'
import { utilityShip } from './aircraft.ts'
import type { Flight, Point } from './flight.ts'
import type { SolidVisitor } from './region.ts'
import { ease } from './gait.ts'

// Both home aprons use the same tank. The reel faces the landing pad.
export const fuelTank = { x: -12, y: -7, w: 2.3, d: 1.2, h: 2.6 }
export const cabinTank = { ...fuelTank, x: cabinClearing.x - 10.7, y: cabinClearing.y - 4, h: cabinClearing.z + fuelTank.h }
// The flight envelope includes the vent and the entire concrete plinth.
// Use the actual cylinder, pump and reel footprints when walking past or
// landing on the tank. The plinth extends beyond all three.
const fuelParts = [
  { ...fuelTank, h: 0.18 },
  { x: fuelTank.x - 0.19, y: fuelTank.y, w: 1.75, d: 0.86, h: 2.11, round: true },
  { x: fuelTank.x + 1.89, y: fuelTank.y, w: 0.34, d: 0.48, h: 1.96 },
  { x: fuelTank.x + 1.82, y: fuelTank.y + 0.715, w: 0.335, d: 0.235, h: 1.36 },
]
function partHeight(b: (typeof fuelParts)[number], y: number) {
  return b.round ? 1.25 + Math.sqrt(Math.max(0.14, b.d ** 2 - (y - b.y) ** 2)) : b.h
}
const hillParts = fuelParts.map(b => ({ ...b,
  x: b.x + cabinTank.x - fuelTank.x, y: b.y + cabinTank.y - fuelTank.y,
}))
export function fuelDeck(x: number, y: number, margin: number, hill = false) {
  let height = 0
  for (const b of hill ? hillParts : fuelParts)
    if (Math.abs(x - b.x) <= b.w + margin && Math.abs(y - b.y) <= b.d + margin)
      height = Math.max(height, partHeight(b, y) + (hill ? cabinClearing.z : 0))
  return height
}
export function fuelSolids(y: number, visit: SolidVisitor, hill = false) {
  for (const b of hill ? hillParts : fuelParts)
    visit(b.x, b.y, b.w, b.d, partHeight(b, y) + (hill ? cabinClearing.z : 0))
}

export const reelOutlet: Point = [2.25, 0.755, 0.785]
export const pump = { x: fuelTank.x + 2.95, y: fuelTank.y, yaw: Math.PI }
export const cabinPump = { x: cabinTank.x + 2.95, y: cabinTank.y, yaw: Math.PI }
export function pumpAt(f: Flight, p: { x: number; y: number } = f.pilot) {
  return f.parking.upgrades.helipad && Math.hypot(p.x - cabinPump.x, p.y - cabinPump.y) < 40 ? cabinPump : pump
}
export const pumpHeight = (station: typeof pump) => station === cabinPump ? cabinClearing.z : 0
export const reach = 20
export const fillerX = utilityShip.filler
export const handlingTime = 0.65
type Action = 'take' | 'connect' | 'disconnect' | 'return'
type Mark = typeof pump
type Transfer = { action: Action; mark: Mark; elapsed: number; time: number }

export function fuelHose() {
  return {
    place: 'pump' as 'pump' | 'hands' | 'connected',
    transfer: null as Transfer | null,
    flowTime: 0,
    returning: false,
    line: [] as { point: Point; last: Point }[],
  }
}

export const fromPump = (x: number, y: number, station = pump) => Math.hypot(x - station.x, y - station.y)

// The filler stays on the left rear quarter, regardless of heading.
export function filler(f: Flight): Mark {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const fillerX = f.aircraft.filler
  return {
    x: f.x + fillerX * c + 1.72 * s,
    y: f.y + fillerX * s - 1.72 * c,
    yaw: f.yaw + Math.PI / 2,
  }
}

export function inReach(f: Flight) {
  const station = pumpAt(f, f)
  if (!f.grounded || f.crash || f.wet || f.bouncing || Math.abs(f.z - pumpHeight(station)) > 0.3) return false
  if (f.hose.place !== 'pump' && pumpAt(f) !== station) return false
  const port = filler(f)
  return fromPump(port.x, port.y, station) < reach - 0.5
}

export function interlock(f: Flight) {
  if (f.engine.stage !== 'off' && f.engine.stage !== 'stopping') return 'Shut down the engine first'
  if (f.rpm !== 0 || f.engine.stage !== 'off') return 'Wait for the rotors to stop'
  if (!inReach(f)) return 'Park within hose reach'
  return ''
}

export function hoseAction(f: Flight): Action | undefined {
  const p = f.pilot, h = f.hose, station = pumpAt(f)
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || p.rappel || f.carry || h.transfer ||
      f.kit.transfer || f.kit.place === 'hands' || Math.abs(p.z - pumpHeight(station)) > 0.3) return
  if (h.place === 'connected') return 'disconnect'
  if (fromPump(p.x, p.y, station) < 1.55 && p.x > station.x - 0.65) return h.place === 'hands' ? 'return' : 'take'
  if (h.place === 'hands') {
    const mark = filler(f)
    if (Math.hypot(p.x - mark.x, p.y - mark.y) < 1.6) return 'connect'
  }
}

// Interlock at the coupler and again on every fuel tick. Stopping the
// turbine alone does not unlock the nozzle while the rotor coasts.
export function canPump(f: Flight) {
  const h = f.hose, p = f.pilot
  if (h.place !== 'connected' || h.transfer || p.mode !== 'walking' || interlock(f)) return false
  const mark = filler(f)
  return Math.hypot(p.x - mark.x, p.y - mark.y) < 0.5
}

export function handleHose(
  f: Flight,
  interact: boolean,
  dt: number,
  lineUp: (f: Flight, mark: Mark, dt: number) => boolean,
) {
  const h = f.hose, p = f.pilot
  const action = interact && hoseAction(f)
  if (action) {
    const mark = action === 'take' || action === 'return' ? pumpAt(f) : filler(f)
    h.transfer = { action, mark, elapsed: 0, time: 0 }
    p.feedback = ''
  }
  const t = h.transfer
  if (!t) return h.place === 'connected'
  if (t.action === 'connect' && interlock(f)) {
    h.transfer = null
    return true
  }
  t.elapsed += dt
  if (!t.time && !lineUp(f, t.mark, dt)) {
    if (t.elapsed > 2.25) {
      h.transfer = null
      p.feedback = 'Step closer to the nozzle'
      p.messageUntil = f.time + 1.5
    }
    return true
  }
  t.time += dt
  if (t.time >= handlingTime) {
    h.place = t.action === 'connect' ? 'connected' : t.action === 'return' ? 'pump' : 'hands'
    h.returning = t.action === 'disconnect'
    h.transfer = null
  }
  return true
}

// The two sockets share a reach motion. Keep the nozzle in the socket
// until the glove closes, and reverse the motion to put it back.
export function nozzle(f: Flight, station = pumpAt(f)) {
  const p = f.pilot, h = f.hose, t = h.transfer
  const taking = t?.action === 'take' || t?.action === 'disconnect'
  const time = t ? (taking ? t.time : handlingTime - t.time) : 0
  const carry = t ? ease((time - 0.22) / 0.43) : Number(h.place === 'hands')
  const grip = h.place === 'connected' || t?.action === 'connect' ? 1 : t ? ease(time / 0.22) : carry
  const socket = t?.mark ?? (h.place === 'connected' ? filler(f) : station)
  const sx = socket.x + 0.43 * Math.cos(socket.yaw)
  const sy = socket.y + 0.43 * Math.sin(socket.yaw)
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const x = sx + (p.x + 0.31 * c - 0.29 * s - sx) * carry
  const y = sy + (p.y + 0.31 * s + 0.29 * c - sy) * carry
  const base = pumpHeight(station)
  const z = base + 1.18 + (p.z - base - 0.18 + 0.018 * Math.sin(p.phase * 2) * p.blend) * carry
  const turn = p.yaw - socket.yaw
  const yaw = socket.yaw + carry * Math.atan2(Math.sin(turn), Math.cos(turn))
  return { x, y, z, yaw, grip }
}

const reel: Point = [fuelTank.x + reelOutlet[0], fuelTank.y + reelOutlet[1], reelOutlet[2]]
const segments = 26
// A short U hangs from the guide to the swivel under the docked grip.
// Release the same curve into the simulation as the hand lifts it.
export const stowedLoop = Array.from({ length: segments + 1 }, (_, i): Point => {
  const t = i / segments, drop = 4 * t * (1 - t)
  return [
    reel[0] + (pump.x - 0.32 - reel[0]) * t + 0.17 * drop,
    reel[1] + (pump.y - reel[1]) * ease(t),
    reel[2] + (1.06 - reel[2]) * t - 0.49 * drop,
  ]
})

const cabinLoop = stowedLoop.map(([x, y, z]): Point =>
  [x + cabinTank.x - fuelTank.x, y + cabinTank.y - fuelTank.y, z + cabinClearing.z])
export const hoseLoop = (station: Mark) => station === cabinPump ? cabinLoop : stowedLoop

// A spring reel pays out a little more line than the straight distance.
// Friction holds the bends on the apron as the pilot changes direction.
export function stepHose(f: Flight, dt: number) {
  const h = f.hose, line = h.line
  if (h.place === 'pump' && (h.transfer?.time ?? 0) <= 0.22) {
    line.length = 0
    return
  }
  const station = pumpAt(f)
  const tip = nozzle(f, station)
  const loop = hoseLoop(station)
  const start = loop[0]
  const base = pumpHeight(station)
  const pad = station === cabinPump ? cabinClearing : { x: 0, y: 0 }
  const end: Point = [tip.x - 0.11 * Math.cos(tip.yaw), tip.y - 0.11 * Math.sin(tip.yaw), tip.z - 0.12]
  const n = segments
  if (!line.length) {
    for (const point of loop) line.push({ point: [...point], last: [...point] })
  }
  line[0].point = start
  line[n].point = end
  const span = Math.hypot(end[0] - start[0], end[1] - start[1])
  const length = Math.min(reach + 1, span + 0.62 + 1.42 * ease(span / 5)) / n
  for (let i = 1; i < n; i++) {
    const { point, last } = line[i]
    const damping = point[2] < base + 0.15 ? 0.62 : 0.96
    for (let k = 0; k < 3; k++) {
      const value = point[k]
      point[k] += (value - last[k]) * damping
      last[k] = value
    }
    point[2] -= 9.81 * dt * dt
    // The hose leaves the reel towards the apron, then bends towards
    // the pilot. Keep the first turn clear of the tank's corner post.
    if (i < 4) point[0] = Math.max(point[0], start[0] + Math.min(0.32, i * length * 0.7))
  }
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < n; i++) {
      const a = line[i].point, b = line[i + 1].point
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      if (dist < 0.0001) continue
      const pull = (1 - length / dist) * (i === 0 || i === n - 1 ? 1 : 0.5)
      for (let k = 0; k < 3; k++) {
        const offset = (b[k] - a[k]) * pull
        if (i) a[k] += offset
        if (i < n - 1) b[k] -= offset
      }
      if (i) a[2] = Math.max(a[2], base + ((a[0] - pad.x) ** 2 + (a[1] - pad.y) ** 2 < 6.7 ** 2 ? 0.14 : 0.065))
    }
  }
  // The reel takes up the last bit of slack as the hand releases the grip.
  if (h.transfer?.action === 'return' && h.transfer.time > handlingTime - 0.22) {
    const settle = ease((h.transfer.time - handlingTime + 0.22) / 0.22)
    for (let i = 1; i < n; i++) {
      const { point, last } = line[i]
      for (let k = 0; k < 3; k++) {
        point[k] += (loop[i][k] - point[k]) * settle
        last[k] = point[k]
      }
    }
  }
}
