import { basis } from './aircraft.ts'
import { shaftContact } from './chimney.ts'
import { feed, integrate, type Cord } from './cord.ts'
import type { Flight, Point } from './flight.ts'
import { ease } from './gait.ts'
import { canyonSide } from './mineDoor.ts'
import { crossingTime } from './pilot.ts'
import { fairlead, hold, lineEnd, pilotStation, stepHoist, type Rappel } from './rappel.ts'
import { feedTime, fitTime, lineClip, lineTension, overShaft, winchLead, type RescueWinch } from './rescueWinch.ts'

const span = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// With both ends held, restoring the exact lengths of the slack links
// can put a final bow back through the rock. Let the drum accommodate
// that bend, keeping the sample velocities as the line slides over it.
function bearOnRock(rope: Cord) {
  let touched = false
  for (let i = 1; i < rope.n; i++) {
    const p = rope.p[i], old = rope.old[i]
    const x = p[0], y = p[1]
    shaftContact(p)
    if (p[0] === x && p[1] === y) continue
    old[0] += p[0] - x
    old[1] += p[1] - y
    touched = true
  }
  if (!touched) return
  rope.straight = 0
  for (let i = 1; i <= rope.n; i++) rope.at[i] = rope.at[i - 1] + span(rope.p[i - 1], rope.p[i])
  rope.length = rope.at[rope.n]
}

// Changing from a rappel to a lift changes the lower constraint on
// the rope. Its anchor, material samples and velocities stay in place.
function haul(f: Flight, r: Rappel, h: RescueWinch | undefined, dt: number, wind: number) {
  const rope = r.tail!
  const body = basis(f.yaw, f.pitch, f.roll)
  const world = (point: Point): Point => {
    const [x, y, z] = body(...point)
    return [f.x + x, f.y + y, f.z + 1.45 + z]
  }
  const clock = crossingTime - f.pilot.clock
  const lead = h ? winchLead(h) : fairlead(r.side, ease((clock - .35) / .62))
  const head = world(lead)
  const shaft = h?.site.shaft
  const wash = .19 * wind + .53 * Math.sin(f.time * 2.36) + .264 * Math.sin(f.time * 4.59)
  let end: Point | undefined, slack = 0, free = 0
  if (!h) {
    // At the front step the upper hand keeps hold of the same snap
    // until both boots are on the aircraft. Stow it with the boom.
    const [x, y, z] = hold(0, -r.side, r.side)
    const glove = world([pilotStation.along + r.side * y, r.side * (pilotStation.across - x), z - 1.45])
    const grip = ease((clock - 1.25) / .62)
    end = [mix(head[0], glove[0], grip), mix(head[1], glove[1], grip), mix(head[2], glove[2], grip)]
    if (r.docked && r.docked !== 'glove') {
      const pass = ease(f.pilot.clock / .46)
      for (let i = 0; i < 3; i++) end[i] = mix(r.docked[i], end[i], pass)
    }
  } else if (fitTime(h) <= 0 && h.trim) {
    // The loose end never goes all the way back to the ship. Clear
    // the lip first, cross the opening and feed out the remaining run.
    h.caught = undefined
    const clear = mix(lineEnd(r) + .1, h.trim.clear, ease(h.rig / .52))
    const bottom = mix(clear, h.site.z + .11, ease((h.rig - overShaft(h)) / feedTime))
    free = head[2] - bottom
  } else {
    // Reach with the nearer hand so the free end never has to cross
    // through the pair. Keep that side if they reverse the move.
    if (!h.caught) {
      const tip = rope.p[rope.n]
      const p = f.mine.inside ? canyonSide(f).pilot : f.pilot
      const y = (tip[1] - p.y) * Math.cos(p.yaw) - (tip[0] - p.x) * Math.sin(p.yaw)
      h.caught = { point: [...tip], side: y < 0 ? -1 : 1, slack: Math.max(0, rope.length - span(rope.p[0], tip)) }
    }
    const eye = lineClip(f, h)
    const take = ease(fitTime(h) / .94)
    const start = h.caught.point
    const arc = .13 * h.caught.side * Math.sin(take * Math.PI)
    end = [mix(start[0], eye[0], take) - arc * Math.sin(f.pilot.yaw),
      mix(start[1], eye[1], take) + arc * Math.cos(f.pilot.yaw), mix(start[2], eye[2], take)]
    // Preserve the bow of a loose, windblown line as the glove meets it.
    slack = mix(h.caught.slack, Math.min(.115, span(head, end) * .039), take) * (1 - lineTension(h))
  }
  const length = Math.max(.018, end ? span(head, end) + slack : free)
  feed(rope, head, length)
  const load = end && { x: end[0], y: end[1], z: end[2], length }
  if (!load) rope.held = 0
  const onRim = h?.trim && h.rig < overShaft(h)
  const floor = onRim ? lineEnd(r) : h?.site.z
  integrate(rope, load, dt, point => {
    if (shaft && !onRim) shaftContact(point)
    if (floor !== undefined) point[2] = Math.max(point[2], floor + .067)
  }, wash)
  if (shaft && end) bearOnRock(rope)
  r.guides = { path: [lead], tip: lead[2] - rope.length, free: rope.length }
}

export function stepAircraftLines(f: Flight, dt: number, wind: number) {
  const line = f.mine.hoist ?? f.pilot.rappel
  if (!line) return
  const h = f.carry?.winch
  if (h) h.wind = wind
  if (line.tail && (line.docked || (h && h.phase !== 'approach'))) {
    haul(f, line, h, dt, wind)
    return
  }
  stepHoist(f, dt, wind, f.mine.inside ? canyonSide(f).pilot : f.pilot)
}
