import type { Flight, Point } from './flight.ts'
import { ease } from './gait.ts'
import { chimney, mineFloor, inChimney } from './mine.ts'

type Pilot = Flight['pilot']
type XY = { x: number; y: number }

// Leave the aircraft hoist on the surface. Its pickup point stays fixed
// under auto-hover and is independent of the pilot's own climbing rope.
function changeLayer(f: Flight, entering: boolean) {
  const { pilot, mine } = f
  mine.inside = entering
  if (entering && pilot.rappel) {
    // Only the pilot changes survey. Keep the same world-space
    // particles and velocities on the helicopter side of the opening.
    mine.hoist = pilot.rappel
    pilot.rappel = null
  } else if (!entering && mine.hoist) {
    if (f.autoHover) pilot.rappel = mine.hoist
    delete mine.hoist
  }
}

// Switch below the daylight at the lip. Run on the flight clock so a
// paused descent still finishes opening the lamp and a reversal simply
// folds it back from where it was, across both camera passes.
export function stepHeadlamp(f: Flight, dt: number) {
  const { pilot: p, mine } = f
  const on = mine.inside || (p.z < chimney.z - 5.8 && inChimney(p))
  const travel = mine.headlamp ?? (mine.inside ? 1 : 0)
  if (on) mine.headlamp = Math.min(1, travel + dt / .54)
  else if (travel) mine.headlamp = Math.max(0, travel - dt / .45)
}

export function mineExposure(f: Flight) {
  const p = f.pilot
  if (!f.mine.inside) return inChimney(p) ? ease((chimney.z - p.z - 2.55) / 1.26) : 0
  return 1
}

// Keep the belay in canyon coordinates all the way to the bottom, so
// pulling back over the edge never changes layers. The underground
// camera sees this translation while the rappel is still in progress.
function shaftPilot(p: Pilot, entering = true): Pilot {
  const sign = entering ? 1 : -1
  const dx = (chimney.inside.x - chimney.x) * sign, dy = (chimney.inside.y - chimney.y) * sign
  const shift = <T extends XY>(a: T) => ({ ...a, x: a.x + dx, y: a.y + dy })
  const point = ([x, y, z]: Point): Point => [x + dx, y + dy, z]
  const t = p.travel, line = t.lifeline
  const lifeline = line && {
    ...line, path: line.path.map(point),
    rope: { ...line.rope, line: shift(line.rope.line), p: line.rope.p.map(point), old: line.rope.old.map(point) },
  }
  return { ...shift(p), floor: entering ? mineFloor : undefined, travel: { ...t, start: shift(t.start), end: shift(t.end), grip: shift(t.grip), lifeline,
    releasedCanopy: t.releasedCanopy && shift(t.releasedCanopy) },
    feet: p.feet.map(foot => ({ ...shift(foot), start: foot.start && shift(foot.start), landing: foot.landing && shift(foot.landing) })) }
}

export function crossChimney(f: Flight, entering: boolean) {
  const p = f.pilot, travel = p.travel
  const mapped = shaftPilot(p, entering)
  Object.assign(travel, mapped.travel)
  Object.assign(p, mapped, { travel })
  changeLayer(f, entering)
  p.feedback = entering ? 'Upper workings · Headlamp on' : ''
  p.messageUntil = f.time + 1.45
}

export function gallerySide(f: Flight): Flight {
  return { ...f, pilot: shaftPilot(f.pilot), mine: { ...f.mine, inside: true, headlamp: f.mine.headlamp ?? 0 } }
}

export function canyonSide(f: Flight): Flight {
  const pilot = shaftPilot(f.pilot, false)
  pilot.rappel = f.mine.hoist ?? pilot.rappel
  return { ...f, pilot, mine: { ...f.mine, inside: false } }
}
