import { rearBench, rearPosition, slider, transferDistance } from './boarding.ts'
import type { LineUp } from './carry.ts'
import { basis, type Point } from './aircraft.ts'
import { aboveChimney, chimney, chimneyClearance, shaftLine } from './chimney.ts'
import type { Controls, Flight } from './flight.ts'
import { stand } from './footwork.ts'
import { ease } from './gait.ts'
import { hookSpot, mineTurn } from './mine.ts'
import { crossChimney } from './mineDoor.ts'
import { atLine, fairlead, harnessSwing, hold, lineEnd, lineLength, pilotStation, winchSpeed } from './rappel.ts'

type Site = { x: number; y: number; z: number; yaw: number; side: number; shaft: boolean }
export type RescueWinch = {
  site: Site
  phase: 'approach' | 'clip' | 'ride' | 'board' | 'unclip'
  time: number
  rig: number
  // When the line was left on the rim, bring that end over the hole.
  trim?: { x: number; y: number; dx: number; dy: number; duration: number; clear: number }
  speed: number
  swing?: { x: number; y: number; vx: number; vy: number }
  wind?: number
  caught?: { point: Point; side: number; slack: number }
  returning?: true
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const loadDelay = 1.02
const clipTime = 2.48
export const feedTime = 2.23
export const overShaft = (h: RescueWinch) => h.trim ? .72 + h.trim.duration : 0
export const fitTime = (h: RescueWinch) => h.rig - (h.trim ? overShaft(h) + feedTime : 0)

// First turn the patient upright. Close the padded collar beneath the
// arms, take the slack out and only then allow the winch to lift.
export function embrace(h: RescueWinch) {
  const t = h.phase === 'board' ? 1 - (h.time - .29) / .73 : (fitTime(h) - .06) / 1.08
  return Math.min(1, Math.max(0, t))
}

export function collarFit(h: RescueWinch) {
  return h.phase === 'board' ? 1 - ease((h.time - .25) / .46) : ease((fitTime(h) - .59) / .74)
}

export function lineTension(h: RescueWinch) {
  return ease((fitTime(h) - 1.72) / (clipTime - 1.72))
}

// The same fairlead extends a little over the skid for two people.
// Once the patient is aboard it folds back to the regular pilot position.
export function winchLead(h: RescueWinch): Point {
  const head = fairlead(h.site.side)
  const arm = h.phase === 'board' ? 1 - ease((h.time - loadDelay - .98) / .83) : lineTension(h)
  head[1] += h.site.side * .413 * arm
  return head
}

export function cableHead(f: Flight, h: RescueWinch): Point {
  const [x, y, z] = basis(f.yaw, f.pitch, f.roll)(...winchLead(h))
  return [f.x + x, f.y + y, f.z + 1.45 + z]
}

// Catch the rising snap beside the shoulder. Guide it above the two
// helmets before loading it, then back into the glove at the sill.
export function liftEye(h: RescueWinch): Point {
  const home = h.phase === 'board' ? ease((h.time - loadDelay - 1.38) / .58) : 0
  const hand = hold(0, -h.site.side, h.site.side)
  const side = h.caught?.side ?? -1
  const raise = ease((fitTime(h) - 1.06) / .64)
  const centre = ease((fitTime(h) - 1.56) / .37)
  return [mix(mix(.285, .216, raise), hand[0], home), mix(mix(side * .448, -.035, centre), hand[1], home),
    mix(mix(1.155, 1.914, raise) + .134 * lineTension(h), hand[2], home)]
}

export function lineClip(f: Flight, h: RescueWinch): Point {
  const p = f.pilot, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const [x, y, z] = liftEye(h)
  return [p.x + (f.mine.inside ? chimney.x - chimney.inside.x : 0) + x * c - y * s,
    p.y + (f.mine.inside ? chimney.y - chimney.inside.y : 0) + x * s + y * c, p.z + z]
}

export function winchSite(f: Flight, line = f.mine.inside ? f.mine.hoist : f.pilot.rappel): Site | undefined {
  if (!f.autoHover || !f.hoverAnchor || f.grounded || f.bouncing || f.crash || f.wet ||
      !f.aircraft.rearSeats || f.cargo?.line || f.linePlatform) return
  if (!line || !rearBench(f.riders, line.side)) return
  const { side, yaw } = line
  if (f.mine.inside) {
    if (!aboveChimney(f) || f.z - chimney.floor > lineLength) return
    if (!shaftLine(line)) return { ...hookSpot, yaw, side, shaft: true }
    // Use the pilot's own landing patch. Leave shoulder room for two
    // people on approaches aimed right against a wall of the shaft.
    const safe = { x: line.x, y: line.y, vx: 0, vy: 0 }
    chimneyClearance(safe, chimney.floor, 1.08)
    return { x: safe.x + chimney.inside.x - chimney.x, y: safe.y + chimney.inside.y - chimney.y,
      z: chimney.floor, yaw, side, shaft: true }
  }
  if (shaftLine(line) || line.floor < 0 || lineEnd(line) > line.floor) return
  return { x: line.x, y: line.y, z: line.floor, yaw, side, shaft: false }
}

export function atWinch(f: Flight) {
  const p = f.pilot, site = winchSite(f)
  if (site && p.mode === 'walking' && p.travel.mode === 'ground' && !f.rooms?.cut &&
      Math.abs(p.z - site.z) < .32 && (Math.hypot(p.x - site.x, p.y - site.y) < 1.85 || atLine(f))) return site
}

// Lead a loaded pilot back to the hook through the same bends.
export function winchGoal(f: Flight) {
  const site = winchSite(f)
  if (!site || f.carry?.winch) return
  const hook = { x: site.x, y: site.y, z: site.z, label: 'Hoist' }
  return site.shaft ? mineTurn(f, site) ?? hook : hook
}

// The line is already hanging at the pickup on a direct descent. If the
// pilot went on foot from the rim, lift just the end clear of the rock,
// shift the hover, then pay the rest of that same line down the shaft.
function align(f: Flight, h: RescueWinch) {
  const line = f.mine.hoist
  if (!h.site.shaft || !line || shaftLine(line) || !f.hoverAnchor) return
  const { x, y } = f.hoverAnchor
  const station = rearPosition(f, h.site.side, pilotStation.across, pilotStation.along)
  const dx = chimney.x - x - (station.x - f.x)
  const dy = chimney.y + 2.5 - y - (station.y - f.y)
  const duration = 1.59 * Math.sqrt(Math.hypot(dx, dy))
  h.trim = { x, y, dx, dy, duration, clear: Math.max(chimney.z, lineEnd(line)) + .86 }
}

function trimHover(f: Flight, h: RescueWinch) {
  if (!h.trim || !f.hoverAnchor) return
  const { x, y, dx, dy, duration } = h.trim
  const t = ease((h.rig - .52) / duration)
  f.hoverAnchor.x = x + t * dx
  f.hoverAnchor.y = y + t * dy
}

export function winchHint(f: Flight, h: RescueWinch, name: string, drop: string) {
  const cancel = '    ' + drop + '  Cancel'
  switch (h.phase) {
    case 'approach': return 'Bring ' + name + ' to the line'
    case 'clip': {
      if (h.rig < overShaft(h)) return 'Moving the line over the chimney' + cancel
      if (fitTime(h) < 0) {
        const rope = f.mine.hoist?.tail
        const height = rope ? Math.max(0, Math.ceil(rope.p[rope.n][2] - h.site.z)) : 0
        return 'Lowering the line · ' + height + ' m' + cancel
      }
      if (fitTime(h) < 1.72) return 'Fitting ' + name + '’s rescue collar' + cancel
      return 'Taking up slack' + cancel
    }
    case 'unclip': return fitTime(h) < 0 ? 'Returning the line to the rim' : 'Unclipping on the ground'
    case 'board': return 'Helping ' + name + ' aboard'
    case 'ride': {
      if (h.returning) return 'Hover lost · Lowering together'
      if (f.pilot.z <= h.site.z + .01) return '↑  Hoist together    ' + drop + '  Unclip'
      return '↑  Hoist    ↓  Lower    Release to hold · ' + Math.ceil(f.z - f.pilot.z) + ' m'
    }
  }
}

function stop(f: Flight, h: RescueWinch) {
  const p = f.pilot
  if (h.site.shaft && !f.mine.inside) crossChimney(f, true)
  p.travel.mode = 'ground'
  // The landing grip belongs to the descent. Restarting its clock
  // would snap the returning end back through both gloves.
  p.travel.transfer = null
  p.travel.vz = p.travel.time = 0
  p.travel.releaseClimb = 'down'
  p.vx = p.vy = p.speed = 0
  stand(p, true)
  delete f.carry!.winch
  p.feedback = ''
}

export function winchStandOff(h: RescueWinch) {
  if (h.phase !== 'board') return transferDistance
  // Move the pair toward the tread as the knee lifts. Reaching it
  // from full suspension would pull the pilot's hips below the belt.
  const plant = ease(h.time / .34) * (1 - ease((h.time - .56) / .66))
  return mix(transferDistance - .113 * plant, pilotStation.across, ease((h.time - loadDelay - .43) / .8))
}

// Travel vertically past the lip. Only once the boots have cleared it
// does the winch draw the pair across to the rear slider.
function suspend(f: Flight, h: RescueWinch, dt: number) {
  const p = f.pilot, a = h.site
  // As the passenger clears the sill the pilot braces against the
  // tread, then shifts forward to the front step without unhooking.
  const forward = h.phase === 'board' ? ease((h.time - loadDelay - 1.14) / .71) : 0
  const seat = rearPosition(f, a.side, winchStandOff(h),
    mix(-.95, pilotStation.along, forward))
  const lift = ease((p.z - a.z) / 1.47)
  const dock = 1 - ease((f.z - p.z) / 1.96)
  const turn = f.yaw - a.side * Math.PI / 2 - a.yaw
  p.yaw = a.yaw + lift * Math.atan2(Math.sin(turn), Math.cos(turn))
  const [x, y, z] = cableHead(f, h)
  const [u, v, height] = liftEye(h)
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const length = Math.max(.58, z - p.z - height)
  const swing = h.swing ??= { x: p.x, y: p.y, vx: 0, vy: 0 }
  // A loaded pendulum follows the moving jib, not the aircraft's
  // centre. Shortening the fall increases the restoring acceleration.
  // The ground and the skid take over gently at the ends of travel.
  const gravity = 9.81 / length
  const exposure = a.shaft ? ease((p.z - chimney.z + 2.5) / 5) : 1
  const gust = .058 * (h.wind ?? 0) * exposure
  const drag = Math.exp(-dt * (.59 + dock * 4))
  swing.vx = drag * (swing.vx + dt * (gravity * (x - u * c + v * s - swing.x) + gust))
  swing.vy = drag * (swing.vy + dt * gravity * (y - u * s - v * c - swing.y))
  swing.x += swing.vx * dt
  swing.y += swing.vy * dt
  if (a.shaft && p.z < chimney.z) chimneyClearance(swing, p.z, 1.12)
  const footX = a.x + (a.shaft ? chimney.x - chimney.inside.x : 0)
  const footY = a.y + (a.shaft ? chimney.y - chimney.inside.y : 0)
  p.x = mix(mix(footX, swing.x, lift), seat.x, dock)
  p.y = mix(mix(footY, swing.y, lift), seat.y, dock)
  harnessSwing(p.travel, h.speed - p.travel.vz, dt)
  p.travel.vz = h.speed
  p.travel.time += dt
}

// The carry remains the sole owner of the patient until the normal
// door transfer finishes. True means the slider is ready for that move.
export function runWinch(f: Flight, h: RescueWinch, input: Controls, dt: number, lineUp: LineUp) {
  const p = f.pilot, site = h.site
  const change = (phase: RescueWinch['phase']) => {
    h.phase = phase
    h.time = 0
  }
  h.time += dt
  const cancel = input.walk?.drop
  if (!f.autoHover || !f.hoverAnchor || f.crash || f.grounded || f.wet) h.returning = true
  if (h.phase === 'approach') {
    if (h.returning || cancel || h.time > 3.75) {
      delete f.carry!.winch
      if (h.time > 3.75) {
        p.feedback = 'Move closer to the line on clear ground'
        p.messageUntil = f.time + 1.5
      }
    } else if (lineUp(f, site, dt)) {
      stand(p, true)
      align(f, h)
      change('clip')
    }
    return false
  }
  if (h.phase === 'clip') {
    h.rig = Math.min(overShaft(h) + (h.trim ? feedTime : 0) + clipTime, h.rig + dt)
    trimHover(f, h)
    if (h.returning || cancel) change('unclip')
    else if (fitTime(h) >= clipTime - 1e-6) {
      if (site.shaft) crossChimney(f, false)
      p.travel.mode = 'hoist'
      p.travel.swing = p.travel.swingSpeed = 0
      p.travel.time = p.travel.vz = 0
      p.feedback = ''
      change('ride')
    }
    return false
  }
  if (h.phase === 'unclip') {
    h.rig = Math.max(0, h.rig - dt * (fitTime(h) > 0 ? 1.18 : 1))
    trimHover(f, h)
    if (!h.rig) stop(f, h)
    return false
  }
  const door = slider(f, site.side)
  if (h.returning) {
    door.open = false
    if (h.phase === 'board') {
      delete f.carry!.move
      change('ride')
    }
  }
  if (h.phase === 'ride') {
    const axis = input.walk?.climb ?? -(input.walk?.y ?? 0)
    const command = h.returning ? -1 : Math.abs(axis) < .13 ? 0 : axis
    const remaining = command >= 0 ? f.z - p.z : p.z - site.z
    h.speed = winchSpeed(h.speed, command, remaining, dt, true)
    const z = p.z + h.speed * dt
    p.z = Math.max(site.z, h.returning ? z : Math.min(f.z, z))
    if (p.z === site.z || p.z === f.z) h.speed = 0
    if (p.z === site.z && (cancel || h.returning || command < 0)) {
      door.open = false
      change('unclip')
    } else if (!h.returning) {
      // Make room only as the load approaches the skid. Checking the
      // prompt or cancelling the collar on the ground leaves seats alone.
      const opening = f.z - p.z < 2.8
      if (opening && !door.open) rearBench(f.riders, site.side)?.()
      door.open = opening
      if (p.z === f.z && door.phase === 1) change('board')
    }
  }
  suspend(f, h, dt)
  return h.phase === 'board'
}

// The patient is seated. Keep the original spool, line and free end
// in the pilot's glove while crossing back through the front door.
export function reboard(f: Flight, h: RescueWinch) {
  const p = f.pilot
  slider(f, h.site.side).open = false
  p.side = h.site.side
  Object.assign(p.rappel!, { x: p.x, y: p.y, top: f.z, floor: f.z - .25, yaw: p.yaw, docked: 'glove' })
  p.travel.mode = 'rappel'
  p.travel.time = p.travel.vz = 0
  p.mode = 'entering'
  p.clock = 0
}
