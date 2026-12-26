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
    if (range < 26) return 'Beck · Back off 26 m so the ridge fits'
    if (Math.hypot(f.vx, f.vy) > 9 || Math.abs(f.vz) > 2.5) return 'Beck · Easy now, under 9 m/s'
    return ''
  }
  if (job.terms?.pass !== 'birthday' || sight !== 'Dam works') return
  const side = windowSide(f)
  const dx = subjects.dam.x - f.x, dy = subjects.dam.y - f.y
  const angle = Math.atan2(dy, dx) - f.yaw - side * Math.PI / 2
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  const seat = side > 0 ? 'right' : 'left'
  if (Math.hypot(dx, dy) < 28) return 'Sylvie · A little further back from the spillway'
  if (Math.abs(turn) > .94) return 'Sylvie · Turn ' + (turn > 0 ? 'right' : 'left') +
    ' ' + Math.round(Math.abs(turn) * 180 / Math.PI) + '° · I’m on the ' + seat
  if (Math.hypot(f.vx, f.vy) > 16 || Math.abs(f.vz) > 4) return 'Sylvie · Slow to 16 m/s for the picture'
  if (hiddenSpillway(f, side)) return 'Sylvie · I can’t see over the top. Climb a little or move east.'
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

// The passenger talks the pilot in. Keep the numbers a new pilot needs
// after the words, and describe the view from where the aircraft is now.
export function passengerCue(f: Flight, who: string, party: string[], spot: { x: number; y: number; z: number; name: string },
  state: string, floor: number, progress: number, close = false) {
  const { name } = spot
  const range = Math.hypot(spot.x - f.x, spot.y - f.y)
  if (state === 'higher') return who + ' · Can you take us up a bit? · At least ' + floor + ' m above ' + name
  if (state === 'lower') return who + ' · I can’t make it out from up here · Below 100 m above ' + name
  if (state === 'slower') return who + ' · Slow down, I want a proper look · Under 21 m/s'
  if (state === 'approach') {
    // Only mention the height on the way in, and only if it needs to change.
    const height = f.z - spot.z
    const fits = range > 350 || (height >= floor && height <= 100)
    const angle = Math.atan2(spot.y - f.y, spot.x - f.x) - f.yaw
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
    const side = turn > 0 ? 'right' : 'left'
    const where = Math.abs(turn) < .4 ? 'straight ahead' : Math.abs(turn) < 1.2 ? 'off to the ' + side :
      Math.abs(turn) < 2.3 ? 'out to the ' + side : 'behind us'
    return who + ' · ' + (range < 260 ? 'There’s ' + name + ', ' + where + '!' : name + ' is ' + where + '.') +
      (fits ? '' : ' · Pass ' + floor + '–100 m above it')
  }
  const seen = ' · ' + Math.floor(100 * progress) + '%'
  if (range <= 14) return who + ' · It’s right underneath us!' + seen
  const turn = windowTurn(f, party, spot)
  if (!close && Math.abs(turn) >= 1.05) return who + ' · There it is!' + seen
  return who + (close ? ' · There it is! Nice and steady' : ' · There it is, right out my window!') + seen
}

export function nextView(who: string, seen: string, another: string | undefined, home: boolean, to: string) {
  if (another) return who + ' · I got a good look at ' + seen + '. ' + another + ' next, please.'
  return who + ' · That was worth the trip. ' + (home ? 'Back to ' : 'You can set us down at ') + to + (home ? ', please.' : '.')
}
