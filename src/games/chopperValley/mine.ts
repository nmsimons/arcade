import { chimney, chimneyFoot, chimneyHold, inChimney, rappelEdge } from './chimney.ts'
export { chimney, chimneyRim, inChimney, onChimney, overChimney } from './chimney.ts'
import type { LineUp } from './carry.ts'
import type { Line } from './access.ts'
import type { Controls, Flight } from './flight.ts'

// The chimney is the only connection between the canyon and the mine.
export const eastShelf = { name: 'East shelf', x: 1287, y: 2, z: 8, surface: 'grass' } as const
export const chimneyHover = { name: 'Chimney', x: chimney.x, y: chimney.y + 2.5, z: chimney.z + 12, surface: 'grass' } as const
export const mineSign = { x: 1055.8, y: 39, w: 1.41, d: .13, h: 8.19 }
export const mineClimb = { x: 1292, y: 15, z: 8 }
export const upperPitch = { x: 1296, y: 21, z: 19 }
export const mineLadder: Line = { x: 1389, y: 17.32, dx: 0, dy: -1, ladder: true, top: 13, base: 9 }
export const falls = { x: 1398, y: 22, z: 9 }
export const refuge = { x: 1402.65, y: 28.36, z: 9, yaw: 3.05 }
export const gateX = 1376
export const wheel = { x: gateX - 3, y: 24.92, z: 9 }
export const brokenWheel = { ...wheel, x: 2 * gateX - wheel.x }
const wheelAngle = .59
const nx = Math.cos(wheelAngle), ny = Math.sin(wheelAngle)
export const wheelMark = { x: wheel.x + .18 + nx * .69, y: wheel.y + ny * .69, yaw: wheelAngle - Math.PI }
export function wheelPoint(angle: number, radius: number, depth = 0): [number, number, number] {
  const across = radius * Math.cos(angle)
  return [wheel.x + .18 + nx * depth + ny * across, wheel.y + ny * depth - nx * across,
    wheel.z + 1.23 + radius * Math.sin(angle)]
}
const fullLift = 4 * Math.PI
export const gateStrokes = 12
export const crankAngle = (raised: number) => fullLift * raised - .35

type Crank = {
  reach: number
  target: number
  releasing: boolean
  last?: number
  sweep: number
  peak: number
}
type Mine = {
  inside: boolean
  headlamp?: number
  raised: number
  lifting: boolean
  approach: number
  crank?: Crank
  hoist?: NonNullable<Flight['pilot']['rappel']>
}
export const oldWorkings = (): Mine => ({ inside: false, raised: 0, lifting: false, approach: 0 })
type XY = { x: number; y: number }
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

// The old watercourse winds around a limestone fin. Each row is the
// west and east edge of one metre of the hollow, starting at the shaft.
// Its last bend opens into the west end of the lower working.
const hollow = [
  [1351, 1358], [1351, 1358], [1350, 1360], [1350, 1363],
  [1350, 1365], [1351, 1365], [1351, 1366], [1351, 1366],
  [1352, 1365], [1353, 1367], [1354, 1370], [1356, 1370], [1363, 1370],
]
export const inHollow = (x: number, y: number) => x < 1370 && y >= 14 && y < 27
function hollowCell(x: number, y: number) {
  const [left, right] = hollow[y - 14]
  return x >= left && x < right && !(x >= 1355 && x < 1358 && y >= 20 && y < (x === 1357 ? 22 : 23))
}

// The rock levels off at both mouths. A slight crossfall and uneven
// bedding keep the descent easy on the boots without a staircase.
export function limestone(x: number, y: number) {
  const t = (.58 * (x - 1358) + .86 * (y - 14)) / 12.5
  if (t <= 0 || y <= 14) return 13
  if (t >= 1 || y >= 27) return 9
  const relief = .13 * Math.sin(.85 * x + .43 * y) + .07 * Math.cos(y * 1.63 - x)
  return 13 - 4 * t * t * (3 - 2 * t) + relief * Math.sin(t * Math.PI)
}

// Sample the actual two triangles in the floor, including under each
// individual foot. The diagonal runs from the NW to the SE corner.
function hollowHeight(x: number, y: number, i: number, j: number) {
  const a = x - i, b = y - j
  const z = limestone(i, j), far = limestone(i + 1, j + 1)
  return a > b
    ? z * (1 - a) + limestone(i + 1, j) * (a - b) + far * b
    : z * (1 - b) + limestone(i, j + 1) * (b - a) + far * a
}

// A metre grid supplies both the mesh edges and the continuous walking
// surface. Missing cells are rock, including the island behind the falls.
export const mineBounds = { left: 1350, right: 1416, top: 2, bottom: 38 }
function survey(x: number, y: number) {
  if (x < 1350 || x >= 1416 || y < 2 || y >= 38) return
  if (x < 1382) {
    if (inHollow(x, y)) return hollowCell(x, y) ? limestone(x, y) : undefined
    if (x >= 1365 && y >= 24 && y < 30) return 9
    if (x < 1380 && y >= 8 && y < 14) return x >= 1364 && x < 1368 ? 11.3 : 13
    if (x >= 1373 && x < 1379 && y >= 14 && y < 18) return 13
    return
  }
  // The upper siding ends at a rockfall. The ladder at the falls
  // serves a separate stretch of undisturbed cave.
  if (x < 1395 && y >= 6 && y < 17) return 13
  // A high quartz lip behind the curtain of water. Hang and traverse
  // east into the slot, or reach the same gallery via the lower steps.
  if (x >= 1395 && x < 1402 && y >= (x < 1399 ? 16 : 12) && y < 17) return 12.1
  if (x < 1405 && y >= 17 && y < 35) {
    if (x < 1385 && (y < 20 || y >= 32)) return
    if (x < 1387 && y >= 20 && y < 22 || x < 1386 && y === 22) return
    if (x < 1388 && y >= 31 && y < 33 || x < 1387 && y >= 33) return
    if (x >= 1403 && y >= 23 && y < 26 || x >= 1404 && y === 26) return
    if (x >= 1404 && y >= 31 || x >= 1403 && y >= 32) return
    if (x >= 1402 && y < 20) return
    if (x >= 1400 && y >= 33) return
    if (x >= 1397 && x < 1401 && y >= 20 && y < 24) return
    return 9
  }
  if (x >= 1389 && x < 1397 && y >= 35) return 9
  // Loop behind the water, up three shelves and back to the ladder head.
  if (x >= 1405 && x < 1413 && y >= 24 && y < 32) return 9
  if (x >= 1407 && x < 1414 && y >= 7 && y < 24) return y >= 18 ? 9 : y >= 12 ? 10.3 : 11.65
  if (x >= 1395 && x < 1407 && y >= 7 && y < 12) return x < 1402 ? 13 : 11.65
  if (x >= 1397 && x < 1401 && y >= 3 && y < 7) return 13
}
export function mineHeight(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y)
  if (inHollow(x, y)) return hollowCell(i, j) ? hollowHeight(x, y, i, j) : undefined
  return survey(i, j)
}
export const mineFloor = (x: number, y: number) => mineHeight(x, y) ?? 32
export const belowRidge = (a: XY & { z: number }) =>
  a.z < 18 && a.x >= mineBounds.left && a.x < mineBounds.right && a.y >= mineBounds.top && a.y < mineBounds.bottom

export function mineClear(f: Flight, x: number, y: number, radius: number) {
  if (x > 1379 - radius && x < 1380 && y < 14) return false
  if (Math.abs(x - 1376) < radius + 1.38 && Math.abs(y - 16) < radius + .84) return false
  const drive = x < gateX ? wheel : brokenWheel
  if (Math.abs(x - drive.x) < radius + .32 && y < drive.y + radius && y > 24) return false
  if (f.mine.raised < 1 && Math.abs(x - gateX) < radius + .15 && y >= 24 && y <= 30) return false
  for (let u = Math.floor(x - radius); u <= x + radius; u++)
    for (let v = Math.floor(y - radius); v <= y + radius; v++)
      if (survey(u, v) === undefined) return false
  return true
}

// Stop protecting wall faces beyond the first solid rock between the
// viewer and the pilot. Probe both shoulders too, so a side passage
// running parallel to the sightline can't leave a sliver in the way.
export function firstMineWall(p: XY, s: number, c: number) {
  let distance = 24
  for (const side of [0, -.65, .65]) {
    // A shoulder can start inside a pillar when skirting its corner.
    // Move that probe inwards so it still sees the approaching edge.
    let x = p.x + c * side, y = p.y - s * side
    if (mineHeight(x, y) === undefined) {
      x = p.x + c * side / 2
      y = p.y - s * side / 2
      if (mineHeight(x, y) === undefined) continue
    }
    for (let d = .125; d < distance; d += .125) {
      if (mineHeight(x + s * d, y + c * d) !== undefined) continue
      distance = d
      break
    }
  }
  return distance
}

export const hookSpot = { x: chimney.inside.x, y: chimney.inside.y + 2.5, z: chimney.floor }
export const lowerTrack = { x: 1369, y: 27, z: 9 }
const bend = (x: number, y: number) => ({ x, y, z: mineFloor(x, y) })
export const ford = { x: 1396, y: 29.25, z: 9 }

// Use the same turns for the map and for guidance in either direction.
// An expedition can leave the walking route at either end to explore.
export const haulRoute = [
  hookSpot, bend(1354.34, 15.74), bend(1359.27, 18.66), bend(1362.35, 23.18),
  lowerTrack, { x: 1386, y: 27, z: 9 }, ford, refuge,
]

function alongRoute(point: XY) {
  let best = Infinity, distance = 0
  for (let i = 1; i < haulRoute.length; i++) {
    const a = haulRoute[i - 1], b = haulRoute[i]
    const x = b.x - a.x, y = b.y - a.y
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * x + (point.y - a.y) * y) / (x * x + y * y)))
    const d = Math.hypot(point.x - a.x - x * t, point.y - a.y - y * t)
    if (d < best) {
      best = d
      distance = i - 1 + t
    }
  }
  return distance
}

export function mineTurn(f: Flight, to: XY) {
  const p = f.pilot
  const back = alongRoute(to) < alongRoute(p)
  if (p.x >= 1382 && p.y < 17 && p.z > 11 && to.y >= 17)
    return { ...mineLadder, z: mineLadder.top, label: 'Ladder' }
  if (p.x >= 1359 && p.x < 1382 && (p.y < 14 || p.x >= 1373 && p.y < 18) && (to.y >= 18 || to.x < 1359))
    return { ...hookSpot, label: 'Chimney' }
  if (!back && to.x > gateX && f.mine.raised < 1 && p.x < gateX && p.y >= 23)
    return { ...wheel, label: 'Wheel' }
  const labels = back ? ['', 'Chimney', 'Hollow', 'Hollow', 'Rock slope', 'Rails', 'Shallows']
    : ['', 'Rock slope', 'Hollow', 'Hollow', 'Rails', 'Cavern', 'Shallows']
  const from = alongRoute(p), end = alongRoute(to), step = back ? -1 : 1
  for (let i = back ? Math.ceil(from) - 1 : Math.floor(from) + 1; (end - i) * step > 0; i += step) {
    const point = haulRoute[i]
    if (distance(point, p) > 1.26 && distance(point, to) > 1.26) return { ...point, label: labels[i] }
  }
}

export function wayOut(f: Flight) {
  return mineTurn(f, hookSpot) ?? { ...hookSpot, y: chimney.inside.y + .8, label: 'Climb' }
}

export function atWheel(f: Flight) {
  return f.mine.inside && f.mine.raised < 1 && f.pilot.x < gateX && distance(f.pilot, wheel) < 2.7
}

function mineAction(f: Flight) {
  const p = f.pilot
  if (f.region || p.mode !== 'walking' || p.travel.mode !== 'ground' || f.carry?.move ||
      f.kit.transfer || f.hose.place !== 'pump' || f.hose.transfer || f.conversation) return
  if (atWheel(f)) return 'wheel'
}

export function mineHint(f: Flight, action: string, jump = 'Space', chart = 'C') {
  const p = f.pilot
  if (!f.region && p.mode === 'walking' && !f.mine.inside) {
    if (inChimney(p)) {
      if (p.travel.mode === 'climb') return '↑ ↓  Climb    ← →  Traverse    ' + (jump === 'Space' ? 'Q' : 'B / ○') + '  Let go'
      if (chimneyHold(p)) return p.travel.mode === 'air' ? action + '  Catch the wall' :
        '↓  Rappel    ↑  ' + (p.travel.mode === 'rappel' ? 'Hoist' : 'Climb rope') + '    ' + action + '  Grab rock'
      if (p.travel.mode === 'air') return p.travel.parachute ? 'Chimney · On the reserve' : 'Chimney · Free fall'
      if (p.travel.mode === 'rappel') return '↓  Rappel    ↑  Hoist to the chopper'
      if (p.travel.mode === 'abseil')
        return '↓  Rappel    ↑  Climb    Release to hold · ' + Math.max(1, Math.ceil(p.z - chimney.floor)) + ' m to go'
      if (p.travel.mode === 'hang') return '↓  Rappel down the chimney    ↑  Pull up'
      return p.travel.mode === 'lower' ? 'Chimney · Taking the rope' : 'Back to the rim'
    }
    if (p.travel.mode === 'ground' && !f.carry) {
      if (rappelEdge(p)) return f.ball?.place === 'hand' || f.kit.place === 'hands' || f.hose.place !== 'pump'
        ? 'Free your hands to rappel' : (jump === 'Space' ? 'Q' : 'B / ○') + '  Lower over the rim    ↓  Rappel'
      if (p.z > 32.45 && Math.hypot(p.x - chimney.x, p.y - chimney.y) < 9)
        return `Chimney · ${chimney.z - chimney.floor} m drop · Stop at the rim`
      if (Math.abs(p.x - mineClimb.x) < 7 && p.y > 10 && p.y < 21 && p.z < 20) {
        if (p.y >= mineClimb.y && p.z > 17 && p.x < upperPitch.x - 2) return 'Cross the ledge to the next climbing wall'
        return jump + '  Jump to the holds    ↑  Climb'
      }
    }
  }
  if (f.mine.lifting) {
    if (f.mine.raised === 1) return 'Ore gate open'
    if (f.mine.crank?.releasing) return 'Gate secured'
    return action === 'E' ? 'Tap X or E to wind    Q  Let go' : 'Tap ' + action + ' or rotate left stick    B / ○  Let go'
  }
  if (mineAction(f) === 'wheel' && !f.carry)
    return action + (f.mine.raised ? '  Resume winding' : '  Take the wheel')
  if (!f.mine.inside || f.carry) return
  if (p.travel.mode === 'hang' && p.y > 17 && p.y < 18 && p.x >= 1395)
    return 'Shimmy right along the seam · ↑  Pull up'
  if (p.travel.mode !== 'ground') return
  if (chimneyFoot(p)) return action + '  Climb the chimney'
  if (p.z === mineLadder.top && Math.abs(p.x - mineLadder.x) < 1.3 && p.y > mineLadder.y - 2.4)
    return 'Walk into the ladder to descend'
  if (p.y > 23 && p.y < 31 && f.mine.raised < 1 && Math.abs(p.x - gateX) < 5)
    return p.x < gateX ? 'Gate wheel · Beside the north rail' : 'Broken wheel'
  if (p.y < 14 && p.x > 1360 && p.x < 1375) {
    if (p.z < 12) return jump + '  Jump back onto either ledge'
    if ((p.x < 1364) === (Math.cos(p.yaw) > 0)) return jump + '  Running jump at the broken rails'
  }
  if (p.x >= 1395 && p.x < 1402 && p.y >= 17 && p.y < 20)
    return jump + '  Jump for the white seam · Let go of ' + (jump === 'Space' ? 'the keys' : 'the stick') + ' to hang'
  if (p.x >= 1399 && p.x < 1402 && p.y >= 12 && p.y < 17)
    return jump + '  Climb up to the quartz grotto'
  if (p.x >= 1406 && p.y > 12 && p.y < 24) return jump + '  Follow the white seam up the shelves'
  if (p.x > 1396 && p.y < 7) return 'Quartz grotto · Daylight through the fault'
  if (p.x < 1358 || (p.idle > 2 && distance(p, mineLadder) > 2 && distance(p, refuge) > 3))
    return 'Hold ' + chart + '  Mine survey'
}

export function takeWheel(f: Flight) {
  if (mineAction(f) !== 'wheel' || f.kit.place === 'hands' || f.ball?.place === 'hand') return false
  if (f.carry) {
    f.pilot.feedback = 'Set ' + f.carry.person.profile.name.split(' ')[0] + ' down to turn the wheel'
    f.pilot.messageUntil = f.time + 1.7
    return true
  }
  f.mine.lifting = true
  f.mine.crank = { reach: 0, target: f.mine.raised, releasing: false, sweep: 0, peak: 0 }
  f.pilot.feedback = ''
  return true
}

// One continuous sweep can be clockwise or anticlockwise. Only an
// increase in its extent winds the ratchet. Rocking the stick back
// and forth, passing through centre and holding it still do no work.
function wind(crank: Crank, input: Controls) {
  const x = input.walk?.across ?? 0, y = -(input.walk?.climb ?? 0)
  let pull = input.action || input.interact ? 1 / gateStrokes : 0
  if (Math.hypot(x, y) < .43) {
    delete crank.last
    crank.sweep = crank.peak = 0
  } else {
    const angle = Math.atan2(y, x)
    if (crank.last !== undefined) {
      const d = angle - crank.last
      const arc = Math.atan2(Math.sin(d), Math.cos(d))
      // A flick directly across the diameter has no direction.
      if (Math.abs(arc) < 2.1) crank.sweep += arc
      const extent = Math.abs(crank.sweep)
      if (extent > .18 && extent > crank.peak) {
        pull += (extent - crank.peak) / fullLift
        crank.peak = extent
      }
    }
    crank.last = angle
  }
  crank.target = Math.min(1, crank.target + pull)
  if (crank.target > 1 - 1e-6) crank.target = 1
}

// The hand, handle and gate all use the same shaft angle. Queue real
// strokes during the approach, but don't turn until the grip closes.
export function raiseGate(f: Flight, dt: number, lineUp: LineUp, input: Controls) {
  const mine = f.mine, crank = mine.crank!
  if (input.walk?.drop) crank.releasing = true
  if (crank.releasing) {
    crank.reach = Math.max(0, crank.reach - dt / .22)
    if (!crank.reach) {
      delete mine.crank
      mine.lifting = false
      mine.approach = 0
    }
    return
  }
  if (!input.chart) wind(crank, input)
  if (!crank.reach && !lineUp(f, wheelMark, dt)) {
    mine.approach += dt
    if (mine.approach > 3.5) {
      mine.approach = 0
      crank.releasing = true
      f.pilot.feedback = 'Leave room beside the wheel'
      f.pilot.messageUntil = f.time + 2
    }
    return
  }
  mine.approach = 0
  if (crank.reach < 1) {
    crank.reach = Math.min(1, crank.reach + dt / .27)
    return
  }
  const rate = Math.min(.63, .05 + (crank.target - mine.raised) * 23)
  mine.raised = Math.min(crank.target, mine.raised + rate * dt)
  if (mine.raised === 1) {
    crank.releasing = true
    if (f.day?.shift) f.day.shift.oreGate = true
    f.pilot.feedback = 'Ore gate open'
    f.pilot.messageUntil = f.time + 1.3
  }
}
