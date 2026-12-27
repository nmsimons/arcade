import { subjects, type Exposure } from './aerial.ts'
import { rearPosition, riderFor } from './boarding.ts'
import type { Booking } from './daybook.ts'
import type { Flight } from './flight.ts'

// The first passenger through a slider normally takes the opposite
// window. Ask for the actual seat, including after changing vehicles.
export type WindowPrint = Exposure & { x: number; y: number; z: number; yaw: number; tilt: number }
function windowSide(f: Flight) {
  const r = riderFor(f, 'sylvie')
  return (r?.seat || r?.side || 1) > 0 ? 1 : -1
}

// At low altitude the south shoulder and the two gate towers can cut
// across the spillway. Ignore the rail on the crest itself. Only trace
// this short ray while a passenger can actually take the picture.
function hiddenSpillway(f: Flight, side: number) {
  const { x, y } = rearPosition(f, side, 1.15)
  const dam = subjects.dam
  const dx = dam.x - x, dy = dam.y - y, distance = Math.hypot(dx, dy)
  const z = f.z + 1.45
  for (let i = 6; i < distance; i += 2) {
    const t = i / distance
    if (f.ground(dam.x - t * dx, dam.y - t * dy) > dam.z + (z - dam.z) * t) return true
  }
  return false
}

export function viewFloor(job: Booking, sight: string) {
  // The summit is at 138 m and lift starts falling off at 150 m.
  // Leave room for an ordinary pass with Ada as well as Beck's photo.
  if (sight === 'Granite crown') return 7
  return job.terms?.pass === 'birthday' && sight === 'Dam works' ? 40 : 18
}

export function windowHint(f: Flight, job: Booking, sight: string, range: number) {
  if (job.terms?.pass === 'ridge') {
    if (range < 26) return 'Frame the ridge from at least 26 m away'
    if (Math.hypot(f.vx, f.vy) > 9 || Math.abs(f.vz) > 2.5) return 'Steady the camera · Under 9 m/s'
    return ''
  }
  if (job.terms?.pass !== 'birthday' || sight !== 'Dam works') return
  const side = windowSide(f)
  const dx = subjects.dam.x - f.x, dy = subjects.dam.y - f.y
  const angle = Math.atan2(dy, dx) - f.yaw - side * Math.PI / 2
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  const seat = side > 0 ? 'right' : 'left'
  if (Math.hypot(dx, dy) < 28) return 'Back up to frame the spillway'
  if (Math.abs(turn) > .94) return 'Turn ' + (turn > 0 ? 'right' : 'left') +
    ' for the ' + seat + ' window · ' + Math.round(Math.abs(turn) * 180 / Math.PI) + '°'
  if (Math.hypot(f.vx, f.vy) > 16 || Math.abs(f.vz) > 4) return 'Slow to 16 m/s for the picture'
  if (hiddenSpillway(f, side)) return 'Spillway hidden · Climb or move east'
  return ''
}

// Freeze the passenger's eye at the shutter tick. A slow frame or
// reloading a just-taken photograph must not pick a new composition.
export function takeBirthdayPhoto(f: Flight): WindowPrint {
  const side = windowSide(f)
  const { x, y } = rearPosition(f, side, 1.15)
  const z = f.z + 1.45
  const dx = subjects.dam.x - x, dy = subjects.dam.y - y
  const yaw = Math.atan2(dy, dx)
  const turn = yaw - f.yaw - side * Math.PI / 2
  return { x, y, z, yaw: yaw - .16 * Math.sin(turn), tilt: Math.atan2(z - subjects.dam.z, Math.hypot(dx, dy)),
    at: f.time, id: 'dam', score: Math.round(100 * Math.cos(turn)) }
}

// Which way to turn to bring a sight round to a window with someone in
// it. With passengers on both sides either window will do.
function windowTurn(f: Flight, party: string[], spot: { x: number; y: number }) {
  const angle = Math.atan2(spot.y - f.y, spot.x - f.x) - f.yaw
  let best = Infinity
  for (const id of party) {
    const r = riderFor(f, id)
    if (!r) continue
    const turn = angle - Math.sign(r.seat || r.side || 1) * Math.PI / 2
    const error = Math.atan2(Math.sin(turn), Math.cos(turn))
    if (Math.abs(error) < Math.abs(best)) best = error
  }
  return Number.isFinite(best) ? best : 0
}

export function outTheWindow(f: Flight, party: string[], spot: { x: number; y: number }) {
  return Math.hypot(spot.x - f.x, spot.y - f.y) <= 14 || Math.abs(windowTurn(f, party, spot)) < 1.05
}

// A helicopter can fly sideways, or turn away briefly to climb. Judge
// sustained progress by the ground track, not which way the nose points.
// The request belongs to this visit, including across a mid-flight save.
export function followSight(f: Flight, job: Booking, spot: { x: number; y: number }, approaching: boolean, dt: number) {
  if (job.viewCall?.visit !== job.visits) {
    job.viewCall = { visit: job.visits, until: 0, drift: 0 }
  }
  const call = job.viewCall
  const dx = spot.x - f.x, dy = spot.y - f.y
  const speed = Math.hypot(f.vx, f.vy)
  const closing = (dx * f.vx + dy * f.vy) / Math.max(1, Math.hypot(dx, dy))
  if (!approaching || closing > .15 * speed) {
    call.drift = 0
    call.until = 0
    return
  }
  if (speed < 3 || f.autoHover || f.day?.shift?.firstWeek?.turn) return
  const before = call.drift
  call.drift += dt * (closing < -2 ? 1 : .4)
  if (!call.side && before < 6 && call.drift >= 6) {
    const bearing = Math.atan2(dy, dx) - f.yaw
    const forward = Math.cos(bearing)
    call.side = forward < -.75 ? 'behind' : forward > .88 ? 'ahead' : Math.sin(bearing) > 0 ? 'right' : 'left'
    call.until = f.time + 3.8
  }
}

export function passengerCue(f: Flight, party: string[], spot: { x: number; y: number; z: number; name: string },
  state: string, floor: number, progress: number, close: boolean, call?: Booking['viewCall']) {
  const { name } = spot
  const range = Math.hypot(spot.x - f.x, spot.y - f.y)
  if (state === 'higher') return 'Climb · At least ' + floor + ' m above ' + name
  if (state === 'lower') return 'Descend · Below 100 m above ' + name
  if (state === 'slower') return 'Slow down · Under 21 m/s'
  if (state === 'approach') {
    if (call?.side && call.until > f.time) {
      const side = call.side
      return name + ' · ' + (side === 'behind' ? 'Behind you' : side === 'ahead' ? 'Straight ahead' : 'On your ' + side)
    }
    const height = f.z - spot.z
    const fits = range > 350 || (height >= floor && height <= 100)
    return 'Fly over ' + name + (fits ? '' : ' · Pass ' + floor + '–100 m above it')
  }
  const seen = ' · ' + Math.floor(100 * progress) + '%'
  // A pair sitting across the aisle can use either side. Naming a turn
  // here used to flip the instruction every time the nose crossed the sight.
  if (!close && range > 14 && !outTheWindow(f, party, spot)) {
    const sides = party.map(id => {
      const rider = riderFor(f, id)
      return Math.sign(rider?.seat || rider?.side || 1)
    })
    const seat = sides.includes(1) && sides.includes(-1) ? 'either' : sides[0] === 1 ? 'right' : 'left'
    return 'Side view · ' + seat + ' window' + seen
  }
  return 'Hold steady · ' + name + seen
}
