import { chimney, chimneyClearance, chimneyFoot, chimneyHold, inChimney, nearestRim, onChimney, overChimney, rappelEdge, rimTargets } from './chimney.ts'
import { mineClear, mineFloor, mineHeight, mineLadder } from './mine.ts'
import { crossChimney } from './mineDoor.ts'
import { overCargo } from './tether.ts'
import { falling, untilLanding, fallDistance, maxFall } from './fall.ts'
import { descend, fromRim, fromSlope, type Descent, type Lifeline } from './abseil.ts'
import { atHolds } from './gym.ts'
import { scaleFace, trunk, facade, type Ascent } from './ascent.ts'
import { ropeArc, wallArc, type RopeArc } from './ropeArc.ts'
import { braceFeet, wallWalk, type WallWalk } from './ropeSupport.ts'
import { intercept, type Anchor, type Cord } from './cord.ts'
import { inReach, swing, type Swing } from './swing.ts'
import { pushOff, type Release } from './ledgeRelease.ts'
import { scramble, type Scramble } from './scramble.ts'
import { swimBlocked, swimDepth, standDepth, dockReach, paddle, waterline, type Ripple } from './swim.ts'
import { brink, channel, plungePool } from './canyon.ts'
import { waterLevel, west } from './lake.ts'
import { haulSpeed, lowerSpeed, ropeEdge, ropeLimit, ropeStep } from './ropeClimb.ts'
import { plantWall, driveUp, wallLimit, wallSpeed, type WallStep } from './wallStep.ts'
import { takeHold, wallBelow, type Hold } from './suspension.ts'
import { climbEdge, hangBack, hangDepth, lowerTime } from './ledge.ts'
import { shimmy, slide, type Shift } from './shimmy.ts'
import { capturePose } from './poseTransfer.ts'
import { outdoorPose } from './traversalPose.ts'
import { edgeProgress, ladderEnd, ladderTurn, overEdge, rung, setback, stepOver } from './ladder.ts'
import { staffAt } from './staff.ts'
import { insideTruck } from './pickup.ts'
import type { Flight } from './flight.ts'
import type { FootInput } from './pilot.ts'
import { carryRadius, clearSolids, holdingPatient, narrowDrop, pilotRadius, walkingFloor } from './pilotClearance.ts'
import { lines, schoolLines, type Line } from './access.ts'
import {
  deckHeight,
  creekDepth,
  pierAt,
  underBridge,
  boundary,
  east,
  nearbyTrees,
  soilUnder,
  streamBed,
  timberFooting,
  walkingHeight,
  coverHeight,
  coverAt,
  eavesAbove,
  type passage,
  displayDepth,
  inTown,
} from './valley.ts'
import { cattleHeight } from './wildlife.ts'
import { ease } from './gait.ts'
import { hillPace, ledgeStep, landingTurn, runSpeed as sprintSpeed, stand, touchdown } from './footwork.ts'

type Pilot = Flight['pilot']
type Motion =
  | 'hoist'
  | 'rappel'
  | 'ground'
  | 'air'
  | 'wall'
  | 'hang'
  | 'lower'
  | 'mantle'
  | 'vault'
  | 'abseil'
  | 'climb'
  | 'tree'
  | 'swing'
  | 'rope'
  | 'ladder'
  | 'swim'
type Position = { x: number; y: number; z: number }
const vaultHeight = 3.15
const jumpImpulse = 6.7
// On level ground this reaches two metres on the fixed 60 Hz step.
const fullJump = 8.8654
// Leave the same space for a shoulder on landing as on the approach.
export const trunkClearance = 0.617
const origin = () => ({ x: 0, y: 0, z: 0 })
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export const traversal = () => ({
  mode: 'ground' as Motion,
  edge: false,
  lipAngle: null as number | null,
  lowerFloor: 0,
  scramble: null as Scramble | null,
  scrambleJump: false,
  shift: null as Shift | null,
  hold: null as Hold | null,
  wallFacing: 0,
  wallDistance: 0,
  wallGrace: 0,
  passage: undefined as ReturnType<typeof passage>,
  stop: null as (Position & { side: number; yaw: number; press: boolean; time: number }) | null,
  driveStep: null as WallStep | null,
  brace: 0,
  kickTurn: false,
  letGo: null as Line | null,
  dismount: null as 'jump' | 'drop' | null,
  strideSpeed: 0,
  launchSpeed: 0,
  takeoff: 0,
  airGap: 0,
  airSlope: 0,
  waterEntry: 0,
  spin: 0,
  transfer: null as ReturnType<typeof capturePose> | null,
  release: null as Release | null,
  vz: 0,
  time: 0,
  held: false,
  dropping: false,
  freeFall: false,
  releaseClimb: null as 'up' | 'down' | null,
  buffer: 0,
  lift: 0,
  jumpCut: 0,
  lock: 0,
  rise: 0,
  launchRise: 0,
  crouch: 0,
  landing: 0,
  impact: 0,
  start: origin(),
  end: origin(),
  grip: origin() as Position & { palms?: [number, number] },
  line: null as Line | null,
  descent: null as Descent | null,
  lifeline: null as Lifeline | null,
  ascent: null as Ascent | null,
  branch: undefined as Ascent['tree'],
  pendulum: null as Swing | null,
  reaching: 0,
  crossLine: 0,
  cords: [] as Cord[],
  released: null as Anchor | null,
  swing: 0,
  swingSpeed: 0,
  catchDepth: 0,
  support: null as WallWalk | null,
  ride: null as RopeArc | null,
  lineSlope: 0,
  hauling: 0,
  climbRest: 0,
  restZ: 0,
  cycle: 0,
  kick: 0,
  waterZ: -1,
  immersion: 0,
  stroke: 0,
  ripples: [] as Ripple[],
  wetBoots: 0,
  facing: 0,
  front: -1,
  span: 0,
  crest: 0.5,
  catchWeight: 0,
  setback: 0,
  stepUp: false,
  stepPlant: null as ReturnType<typeof ledgeStep> | null,
  fromAir: false,
  carry: 0,
  incomingVz: 0,
  launchZ: 0,
  apex: undefined as number | undefined,
  incomingTime: 0,
  split: 0.5,
  boost: 0,
  ascending: false,
  ladderApproach: null as { x: number; y: number } | null,
  coyote: 0,
})

export function support(x: number, y: number, parking?: Flight['parking']) {
  return walkingHeight(x, y, 0, parking, 0.42)
}

function bottom(f: Flight, x: number, y: number, z: number) {
  if (z > waterLevel(x, y, f.region) + 0.001) return z
  return Math.min(z, (f.region?.terrainHeight ?? streamBed)(x, y))
}

// Short movement probes follow the pilot’s current layer. Keep the
// ridge survey intact for the aircraft and everyone still outside.
function pilotGround(f: Flight) {
  return f.mine.inside ? mineFloor : f.ground
}

// A missing surface is a solid exclusion, never a ledge or a landing.
export function surface(
  f: Flight,
  x: number,
  y: number,
  ignore?: Flight['staff'][number],
  height = f.pilot.z,
  trunk?: Ascent['tree'],
) {
  if (f.mine.inside) {
    const z = mineHeight(x, y)
    if (z === undefined || !mineClear(x, y, holdingPatient(f) ? carryRadius : pilotRadius) ||
        staffAt(f, x, y, z, .53, ignore)) return
    return z
  }
  const limit = f.region?.boundary ?? boundary
  if (x < (f.region ? -limit : west) + 0.5 || x > (f.region ? limit : east) - 0.5 || Math.abs(y) > limit - 0.5) return
  const dx = x - f.x,
    dy = y - f.y,
    c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  const along = dx * c + dy * s,
    across = Math.abs(dy * c - dx * s)
  if (
    !f.pilot.rappel && height > f.z - 2 &&
    along > f.aircraft.tail - 0.64 && along < f.aircraft.nose + 0.29 && across < (along < f.aircraft.aft - 0.23 ? 0.78 : 1.29)
  ) return
  if (!f.region && Math.abs(f.truck.speed) > 0.15 && insideTruck(f.truck, x, y, 0.28)) return
  const load = f.cargo ?? f.stagedCargo
  if (load && f.pilot.mode !== 'seated' && overCargo(load, x, y, 0.24) && height < load.z + 1.55 && height + 1.8 > load.z) return
  const floor = f.rooms?.surface(x, y)
  if (floor !== undefined) return floor === null || staffAt(f,x,y,floor,0.53,ignore) ? undefined : floor
  const z = walkingFloor(f, x, y, height, 0.42)
  if (staffAt(f, x, y, z, 0.53, ignore)) return
  if (cattleHeight(f.wildlife, x, y, 0.24) > Math.max(0, z + 0.28)) return
  for (const tree of (f.region?.nearbyTrees ?? nearbyTrees)(x, y)) {
    if (tree === trunk) continue
    const r2 = (x - tree.x) ** 2 + (y - tree.y) ** 2
    const walker = ignore ?? f.pilot
    if (r2 < trunkClearance ** 2 && r2 <= (walker.x - tree.x) ** 2 + (walker.y - tree.y) ** 2) return
  }
  for (const car of f.traffic) {
    const a = x - car.x,
      b = y - car.y
    if (
      Math.abs(a * car.c + b * car.s) < car.length * 0.5 + 0.35 &&
      Math.abs(a * car.s - b * car.c) < 1.5 &&
      Math.abs(car.z - z) < 2
    )
      return
  }
  return bottom(f, x, y, z)
}

// An unmarked slope has to support both boots. Measure the whole face,
// not just the rise along one axis, or a diagonal can scale a cliff.
// Training slabs and authored ledges have their own climbing routes.
const scrambleLimit = Math.tan(55 * Math.PI / 180)
function steepFace(f: Flight, x: number, y: number, z: number, r = .22) {
  const h = f.terrain
  if (f.training || f.mine.inside || f.rooms?.cut || Math.abs(z - h(x, y)) > .04) return false
  if (Math.hypot(h(x + r, y) - h(x - r, y), h(x, y + r) - h(x, y - r)) <= 2 * r * scrambleLimit) return false
  // At a top-out the walkable lip can bridge the last few centimetres
  // of a steep triangle. Use the same support as a planted boot.
  const floor = (u: number, v: number) => walkingFloor(f, u, v, z, .42)
  return Math.hypot(floor(x + r, y) - floor(x - r, y), floor(x, y + r) - floor(x, y - r)) > 2 * r * scrambleLimit
}

export function footing(f: Flight, x: number, y: number, fromZ: number, ignore?: Flight['staff'][number]) {
  const z = surface(f, x, y, ignore, fromZ)
  if (z === undefined || Math.abs(z - fromZ) > 0.27) return
  // Leave a downhill escape for an old save or a landing above the limit.
  if (z > fromZ + 1e-6 && steepFace(f, x, y, z)) {
    // At a crease the back of the boot can still be on the cliff.
    // Check the receiving triangle in both axes before refusing a
    // shallow step away. Never ratchet diagonally up a steep face.
    const p = f.pilot
    const step = Math.hypot(x - p.x, y - p.y)
    if (ignore || p.mode !== 'walking' || p.travel.mode !== 'ground' || fromZ !== p.z ||
        !step || step > .2 || z - fromZ > step * scrambleLimit || steepFace(f, x, y, z, step * .25)) return
    const aheadX = x + .22 * (x - p.x) / step, aheadY = y + .22 * (y - p.y) / step
    if (steepFace(f, aheadX, aheadY, f.terrain(aheadX, aheadY))) return
  }
  if (blocked(f, x, y, z, 0.25)) {
    // A short drop can leave a boot beside the bumper. Allow the pilot
    // to walk clear of that margin, never through the solid itself.
    const p = f.pilot
    if (p.mode !== 'walking' || !blocked(f, p.x, p.y, p.z, 0.25) || blocked(f, x, y, z, 0)) return
  }
  return z
}

// Only probe for a trapped walker when pausing. A narrow crease may
// allow a few centimetres of movement without a single way out.
export function firmGround(f: Flight) {
  const p = f.pilot
  if (f.region || f.mine.inside || f.rooms?.cut || f.crash || f.fall || p.mode !== 'walking' ||
      p.travel.mode !== 'ground' || p.travel.lifeline || p.travel.line || p.travel.ascent ||
      f.hose.place === 'hands' || f.kit.transfer || f.carry?.move || f.carry?.winch ||
      Math.abs(p.z - f.terrain(p.x, p.y)) > .04) return
  function wayOut(x: number, y: number, z: number, steps: number) {
    for (let i = 0; i < 16; i++) {
      const dx = .125 * Math.cos(i * Math.PI / 8), dy = .125 * Math.sin(i * Math.PI / 8)
      let h = z
      for (let j = 1; j <= steps; j++) {
        const next = footing(f, x + j * dx, y + j * dy, h)
        if (next === undefined) break
        if (j === steps) return true
        h = next
      }
    }
    return false
  }
  if (wayOut(p.x, p.y, p.z, 12)) return
  // Leave buildings, fences and authored climbing puzzles alone.
  let cliff = false
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8
    if (f.terrain(p.x + Math.cos(angle), p.y + Math.sin(angle)) > p.z + scrambleLimit) cliff = true
  }
  if (!cliff) return
  // Prefer a nearby shelf at roughly the same height. In a deep bowl
  // that may not exist, so also search the surrounding hillside.
  let best: Position | undefined, score = Infinity
  for (let distance = .5; distance <= 64 && distance < score; distance += distance < 12 ? .5 : 1) {
    for (let i = 0; i < 32; i++) {
      const x = p.x + distance * Math.cos(i * Math.PI / 16), y = p.y + distance * Math.sin(i * Math.PI / 16)
      const z = f.terrain(x, y)
      const cost = distance + Math.abs(z - p.z)
      if (cost >= score || z < waterLevel(x, y) || steepFace(f, x, y, z) ||
          footing(f, x, y, z) !== z || !wayOut(x, y, z, 24)) continue
      score = cost
      best = { x, y, z }
    }
  }
  return best
}

export function returnToFirmGround(f: Flight) {
  const target = firmGround(f)
  if (!target) return false
  Object.assign(f.pilot, target, { travel: traversal() })
  stand(f.pilot, true)
  return true
}

function barrier(f: Flight, x: number, y: number, margin: number, sweep: true | 'body' = true) {
  if (f.mine.inside) return mineClear(x, y, margin) ? 0 : 32
  const top = f.region ? (f.region.walkingBarrier ?? f.region.obstruction)(x, y, margin) : deckHeight(x, y, margin, sweep, f.parking)
  // The generator's lifting bridle leaves no clear deck. Retain the same
  // exclusion as surface() when approaching its cover from above.
  const load = f.cargo ?? f.stagedCargo
  return load?.grounded && f.pilot.mode !== 'seated' && overCargo(load, x, y, Math.max(0.24, margin))
    ? Math.max(top, load.z + 1.55)
    : top
}

function blocked(f: Flight, x: number, y: number, z: number, margin: number) {
  if (f.rooms?.surface(x, y) === z) return false
  return barrier(f, x, y, margin, 'body') > Math.max(0, z + 0.28)
}

// A rail, post or tree can stop a stride but cannot support a landing.
// Find the closest open side, preferring the direction of travel on a tie.
// Check the destination against other solids too, e.g. at a fence corner.
function openSide(f: Flight, height: number, obstacle = Infinity) {
  const p = f.pilot
  const heading = Math.hypot(p.vx, p.vy) > 0.1 ? Math.atan2(p.vy, p.vx) : p.yaw
  for (let i = 1; i <= 30; i++) {
    const distance = i * 0.08
    let water
    for (let j = 0; j < 16; j++) {
      const angle = heading + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * Math.PI / 8
      const x = p.x + distance * Math.cos(angle), y = p.y + distance * Math.sin(angle)
      // Skip points still on the same rail before surveying the terrain.
      const top = barrier(f, x, y, pilotRadius, 'body')
      if (top >= obstacle) continue
      const z = surface(f, x, y, undefined, height)
      if (z === undefined || z > height + 0.27 || top > Math.max(0, z + 0.28)) continue
      if (z > waterLevel(x, y, f.region)) return { x, y, z }
      water ??= { x, y, z }
    }
    if (water) return water
  }
}

// Older checkpoints could leave a grounded pilot under a newly walkable
// deck. Keep valid indoor floors and intentional overhangs intact.
export function recoverFooting(f: Flight, restoring = false) {
  const p = f.pilot
  if (p.mode !== 'walking' || p.travel.mode !== 'ground') return
  if (f.rooms?.cut) {
    // Room collision starts in the yard. An old jump can have stopped just
    // inside the jamb's margin. Only recover on the outside of that floor,
    // never through the wall or down from a stair or upper storey.
    if (f.rooms.level || f.rooms.name || f.rooms.surface(p.x, p.y) !== null) return
    const clear = openSide(f, p.z)
    if (clear && Math.abs(clear.z - p.z) <= .27) {
      Object.assign(p, clear)
      stand(p, true)
    }
    return
  }
  // A regraded hillside can leave an old save below the ground. Match
  // the walkable surface too, so tunnels and underpasses stay usable.
  if (restoring) {
    const soil = f.mine.inside ? mineFloor(p.x, p.y) : f.terrain(p.x, p.y)
    if (soil > p.z + .02 && walkingFloor(f, p.x, p.y, p.z) === soil) {
      p.z = soil
      stand(p, true)
    }
  }
  const top = barrier(f, p.x, p.y, 0)
  const embedded = top > Math.max(0, p.z + 0.28)
  // A wall could also have pushed the saved position into a bystander.
  // Check the restored occupants once, after the room has been resumed.
  const occupied = restoring && staffAt(f, p.x, p.y, p.z, 0.53)
  // A pitched awning may extend under a low roof. Older vaults could
  // finish on that overlap where the next stride sees only the roof.
  const underEave = restoring && !f.region && inTown(p.x, p.y) && p.z > 0.27 &&
    Math.abs(coverHeight(p.x, p.y, f.training, f.parking) - p.z) <= 0.27 && walkingFloor(f, p.x, p.y, p.z) > p.z + 0.27
  if ((!embedded && !occupied && !underEave) || f.rooms?.surface(p.x, p.y) !== undefined) return
  const z = walkingFloor(f, p.x, p.y, p.z)
  const logs = !f.region && p.z === 0 && timberFooting(p.x, p.y, f.parking)
  const target = logs || (embedded && z + 0.28 >= top && !staffAt(f, p.x, p.y, z, 0.53)
    ? { x: p.x, y: p.y, z }
    : openSide(f, p.z))
  if (!target) return
  Object.assign(p, target)
  stand(p, true)
}

// Look a single stride ahead. Deck margins catch even a narrow rail,
// while a height discontinuity also finds the edge of a building. Skip
// continuous slopes, where the next kick-off can be well above the toes.
export function strideRoom(f: Flight, dx: number, dy: number, stopping = 0) {
  const p = f.pilot
  if (f.rooms?.cut) return Infinity
  const floor = pilotGround(f)
  const rise = p.gradeX * dx + p.gradeY * dy
  let before = p.z
  const roof = !p.terrain && p.z > 2.3
  const street = dy !== 0 && !f.region && p.z < 2.6 && inTown(p.x, p.y)
  const spacing = 0.238
  // A sprint needs more than one walking stride to brake. Only extend
  // the probe along axes actually carrying that speed.
  const count = Math.max(4, Math.ceil((stopping + 0.46) / spacing)) + (street ? 2 : 0)
  for (let i = 1; i <= count; i++) {
    const d = i * spacing,
      x = p.x + dx * d,
      y = p.y + dy * d
    const z = bottom(f, x, y, roof && !f.region ? walkingFloor(f, x, y, p.z) : floor(x, y, p.z))
    const deck = barrier(f, x, y, 0.108)
    const high = Math.max(0, p.z + d * rise + 0.32)
    // A terrain crease can gain more than a step between probes. Only a
    // separate surface above the terrain presents a vertical riser.
    if (
      deck > high ||
      (z > high && z - before > 0.42 && (f.mine.inside || z > f.terrain(x, y) + 0.04))
    ) {
      let lo = d - spacing,
        hi = d
      for (let n = 0; n < 6; n++) {
        const mid = (lo + hi) / 2
        const a = p.x + mid * dx,
          b = p.y + mid * dy
        if (deck > high ? barrier(f, a, b, 0.108) > high : floor(a, b, p.z) > high) hi = mid
        else lo = mid
      }
      return lo + (deck > high ? 0.108 : 0)
    }
    before = z
  }
  return Infinity
}

// For the first-day cue, use the same approach and low rail limit as
// vaulting. A wall, a slope or an occupied landing is no invitation to jump.
export function walkingAhead(f: Flight) {
  const p = f.pilot, dx = Math.cos(p.yaw), dy = Math.sin(p.yaw)
  const d = strideRoom(f, dx, dy, Math.max(1.55, p.speed * .36))
  if (!Number.isFinite(d)) return 'open'
  const x = p.x + dx * (d + .06), y = p.y + dy * (d + .06)
  const floor = surface(f, x, y)
  if (floor === undefined) return
  const rise = Math.max(floor, barrier(f, x, y, .06)) - p.z
  if (rise > .32 && rise <= 1.23) return 'low'
}

// Put the leading palm against a solid face to check a running
// stop. A fence, a corner and an empty space below a roof cannot
// support a glove. This never takes control away from a new push.
export function checkStride(f: Flight, room: number, c: number, s: number, dt: number) {
  const p = f.pilot,
    t = p.travel
  if (t.scramble || t.crouch > 0.12 || p.mode !== 'walking' || f.kit.place === 'hands' || f.kit.transfer) {
    t.stop = null
    return
  }
  const hand = t.stop
  // Move along a long wall by rechecking the next section without
  // restarting the push each time a shoulder passes the last handhold.
  let age = dt
  if (hand) {
    hand.time = Math.min(0.4, hand.time + dt)
    const dx = hand.x - p.x,
      dy = hand.y - p.y
    const across = dy * Math.cos(hand.yaw) - dx * Math.sin(hand.yaw) - 0.252 * hand.side
    const into = dx * Math.cos(hand.yaw) + dy * Math.sin(hand.yaw)
    if (
      into >= 0.32 &&
      Math.abs(across) <= 0.91 &&
      Math.hypot(dx, dy) <= 1.07 &&
      Math.cos(p.yaw - hand.yaw) > -0.61
    )
      return
    if (hand.time > 0.27 && c * Math.cos(hand.yaw) + s * Math.sin(hand.yaw) > 0.99) age = hand.time
    t.stop = null
  }
  if (room > 1.24) return
  const yaw = Math.atan2(s, c)
  const toward = Math.sin(yaw - p.yaw)
  const press = p.vx * c + p.vy * s > 2.9 && !p.turn && Math.abs(toward) < 0.53
  const side = Math.sign(Math.abs(toward) > 0.16 ? toward : p.arms.swing - 0.42 * p.arms.follow) || 1
  const x = p.x + c * room - s * side * 0.252,
    y = p.y + s * room + c * side * 0.252
  const pane = s && !f.region && p.z < 2.6 ? displayDepth(x, y, 0.061) : 0
  if (room - pane > 0.89) return
  const front = surface(f, x - 0.118 * c, y - 0.118 * s),
    back = surface(f, x + 0.048 * c, y + 0.048 * s)
  if (front === undefined || back === undefined || front > p.z + 0.32 || back < p.z + 1.55) return
  const wall = wallBelow(f, { x, y, z: back })
  if (!wall) return
  t.stop = {
    x: x + c * wall.inset,
    y: y + s * (wall.inset - pane),
    z: p.z + 1.288,
    side,
    yaw,
    press,
    time: age,
  }
}

// Walk straight through a drop, with a short window for the rear boot
// to push off. Only an explicit lowering action takes the rim.
export function stepOff(f: Flight, x: number, y: number) {
  const p = f.pilot
  if (p.travel.mode !== 'ground' || p.mode !== 'walking') return false
  const z = surface(f, x, y)
  if (z === undefined || p.z - z <= 0.27 || blocked(f, x, y, p.z, 0)) return false
  if (p.z <= p.travel.waterZ + 0.07 && z <= p.travel.waterZ - swimDepth) {
    // Walk off the submerged foot of a rock directly into a stroke.
    beginSwim(f)
    return true
  }
  if (narrowDrop(f, x, y, z)) return false
  launch(p, 0, true)
  p.travel.coyote = 0.105
  p.travel.airGap = p.z - z
  return true
}

// Pick up a moving strand at the actual height of the approaching
// glove. The bracket is still the reference for a step off the roof.
type Approach = Position & { floor?: Pilot['floor']; travel?: Pilot['travel']; parking?: Pilot['parking'] }
function linePoint(p: Approach, l: Line) {
  if (l.ladder || p.z > l.top - 0.3 || !p.travel?.cords.length || p.travel.line === l) return l
  const r = p.travel.cords.find((r) => r.line === l)
  if (!r) return l
  return intercept(r, p.x, p.y, Math.min(l.top - 0.24, p.z + 1.52))
}

export function nearLine(p: Approach, rooms?: Flight['rooms']) {
  const available = p.parking?.training ? schoolLines : lines
  function reachable(l: Line) {
    if (p.z < (l.base??0) - 1.8 || p.z >= l.top + 0.2 || Math.abs(l.x - p.x) > l.top + 1 || Math.abs(l.y - p.y) > l.top + 1) return false
    // Below the landing, reaching through a ladder would pull the pilot
    // through the rungs. From the deck, back over the lip as usual.
    if (l.ladder && p.z < l.top - 0.22 && (p.x - l.x) * l.dx + (p.y - l.y) * l.dy > 0) return false
    const hit = linePoint(p, l)
    return hit && (hit.x - p.x) ** 2 + (hit.y - p.y) ** 2 < (p.z > l.top - 0.3 ? 1.35 : 0.86) ** 2
  }
  // A cutaway can stay open at an exterior ladder (e.g. the lookout).
  if (p.floor === mineFloor) return reachable(mineLadder) ? mineLadder : undefined
  return rooms?.cut?.ladders?.find(reachable) ?? available.find(reachable)
}

function moveTo(p: Pilot, mode: Motion) {
  const t = p.travel
  t.letGo = null
  t.dismount = null
  t.wallGrace = 0
  // A buffered bound can leave on the very first frame of a landing.
  // Carry the actual arms through it, not the underlying running swing.
  const rebound = mode === 'air' && t.mode === 'ground' && t.transfer && t.time < t.transfer.duration
  const leaving =
    rebound ||
    (!!t.stop?.press && t.stop.time < 0.394) ||
    !!t.scramble ||
    !!t.pendulum ||
    !!t.ascent ||
    !!t.descent ||
    t.mode === 'wall' ||
    (mode === 'ground' && (t.mode === 'rope' || t.mode === 'ladder')) ||
    (mode === 'air' && (t.mode === 'air' || t.mode === 'hang' || t.mode === 'ladder' || t.mode === 'rope'))
  t.transfer =
    leaving ||
    mode === 'swim' ||
    t.mode === 'swim' ||
    mode === 'swing' ||
    mode === 'abseil' ||
    mode === 'climb' ||
    mode === 'tree' ||
    mode === 'rope' ||
    (mode === 'hang' && t.mode !== 'lower') ||
    mode === 'lower'
      ? capturePose(outdoorPose(p), leaving ? 0.13 : 0.18)
      : null
  t.kickTurn = false
  t.spin = 0
  t.release = null
  if (rebound && t.transfer) t.transfer.support = 'step'
  t.branch = mode === 'air' ? t.ascent?.tree : undefined
  if (mode === 'air' && (t.ascent || t.descent) && t.transfer) t.transfer.duration = 0.237
  t.descent = null
  t.ascent = null
  t.pendulum = null
  if (mode !== 'mantle') {
    t.ride = null
    t.support = null
  }
  t.reaching = 0
  if (mode === 'ground') t.released = null
  t.driveStep = null
  t.stepPlant = null
  t.stop = null
  t.brace = 0
  t.catchWeight = t.setback = 0
  t.scrambleJump = mode === 'air' && (t.scramble?.weight ?? 0) > 0.45
  t.scramble = null
  t.ascending = mode === 'hang' && t.mode === 'swim'
  t.ladderApproach = null
  t.edge = mode === 'mantle' && t.mode === 'hang'
  if (!t.edge) t.shift = null
  if (!t.edge && mode !== 'hang') t.hold = null
  t.fromAir = t.mode === 'air' || t.mode === 'wall'
  t.incomingTime = t.fromAir ? t.time : 0
  t.incomingVz = t.fromAir ? t.vz : 0
  if (mode === 'air') t.airSlope = p.gradeX * Math.cos(p.yaw) + p.gradeY * Math.sin(p.yaw)
  t.waterEntry = 0
  if (mode === 'swim') {
    t.lock = 0
    t.kick = t.immersion = t.stroke = t.cycle = t.vz = 0
    t.carry = p.speed
    if (t.transfer) t.transfer.duration = t.fromAir ? 0.234 : 0.26
  }
  t.mode = mode
  t.time = 0
  t.start = { x: p.x, y: p.y, z: p.z }
  t.facing = p.yaw
  t.buffer = t.lift = 0
  p.turn = null
}

function land(p: Pilot, z: number) {
  const t = p.travel
  p.z = z
  const buffer = t.buffer
  const stride = t.mode === 'air' ? t.strideSpeed : t.mode === 'vault' ? t.carry : p.speed
  const landing =
    t.mode === 'air' || t.mode === 'vault' || t.mode === 'mantle'
      ? capturePose(outdoorPose(p), 0.162 - 0.045 * p.blend + 0.034 * ease(Math.abs(t.spin) / 6))
      : null
  const edge = t.edge
  const step = t.stepPlant
  const placed = step?.weight ?? 0
  const turn = t.mode === 'air' && !step && !edge ? landingTurn(p, t.spin) : 0
  moveTo(p, 'ground')
  touchdown(p, t.front, stride, edge, step, turn)
  if (p.terrain && Math.hypot(p.gradeX, p.gradeY) > 1.13) scramble(p, 1)
  if (landing) {
    landing.support = placed > 0 ? 'step' : 'landing'
    t.transfer = landing
  }
  t.buffer = buffer
  t.landing = 1
  t.carry = 0
  t.impact = clamp(-t.vz * 0.024, 0.061, 0.218) * (1 - placed)
  t.vz = 0
  t.line = null
}

// A buffered jump pushes off the leg that just caught the landing.
// Once the next stride is underway the gait decides which knee drives.
function leadingKnee(p: Pilot, runningJump = false) {
  if (p.travel.landing > 0 && p.travel.mode === 'ground') return -p.travel.front
  const [left, right] = p.feet
  // A long stride can have both soles airborne. Follow the forward leg
  // through that flight, favouring the rising knee as the boots pass.
  if (runningJump && p.speed > 1.45) {
    const ahead = (right.x - left.x) * Math.cos(p.yaw) + (right.y - left.y) * Math.sin(p.yaw)
    if (Math.abs(ahead) > 0.035 + 0.72 * Math.abs(right.lift - left.lift)) return Math.sign(ahead)
  }
  // A descending boot can be just short of planting when the button
  // arrives. Finish that step and send the other knee through.
  if (p.speed > 0.14 && Math.abs(left.lift - right.lift) > 0.018) return left.lift < right.lift ? 1 : -1
  return Math.cos((p.phase + 0.245) * Math.PI) > 0 ? -1 : 1
}

function launch(p: Pilot, kick = 0, drop = false, edge?: Release) {
  const t = p.travel
  if (!t.line) t.swingSpeed = 0
  const wall = t.mode === 'wall' || t.wallGrace > 0
  if (kick) {
    const face = wall ? t.wallFacing : p.yaw
    const c = edge?.x ?? Math.cos(face),
      s = edge?.y ?? Math.sin(face)
    if (wall) t.swingSpeed = p.vy * c - p.vx * s
    const drift = edge?.speed ?? t.swingSpeed
    p.vx = -c * kick - s * drift
    p.vy = -s * kick + c * drift
  }
  const groundPush = !kick && !drop && t.mode === 'ground' && !t.scramble
  const lead = leadingKnee(p, groundPush)
  // Keep the character's original footing through the push. Stick
  // acceleration in flight should never restart a standing jump.
  t.takeoff = groundPush ? (1 - ease(Math.max(p.speed, 0.83 * Math.hypot(p.vx, p.vy)) / 4.2)) * (1 - t.landing) : 0
  // A buffered spring can leave before the arms extend. The higher
  // start has already spent part of the rise available from the grip.
  const raised = edge ? Math.max(0, p.z - Math.max(t.hold?.floor ?? p.z, t.grip.z - hangDepth)) : 0
  moveTo(p, 'air')
  if (edge && t.transfer) {
    t.release = edge
    t.transfer.duration = drop ? 0.253 : 0.234
  }
  t.front = edge?.plant && !drop ? -edge.plant : lead
  t.launchSpeed = t.strideSpeed = Math.hypot(p.vx, p.vy)
  t.carry = kick ? 0 : p.speed
  t.coyote = 0
  t.launchRise = t.rise
  t.launchZ = p.z
  t.apex = undefined
  t.vz = drop ? 0 : edge ? Math.sqrt(Math.max(9, 5.92 ** 2 - 36 * raised)) : kick ? jumpImpulse : fullJump
  t.freeFall = drop
  t.jumpCut = kick || edge || drop ? 32 : 0
  t.lift = drop ? 0 : 0.22
  t.kickTurn = !!kick && !drop
  t.letGo = t.line
  t.lock = wall ? 0.12 : kick ? 0.32 : 0
  t.line = null
  t.landing = 0
}

type Crossing = {
  lip: number
  landing: number
  floorZ: number
  gripZ: number
  onto: boolean
  approach: number
  drive: number
}

// Put the lead foot a running step beyond the hand, provided the deck
// continues. Choose a landing on a physics tick so the last frame is a
// complete stride too. A close wall converts some approach into lift
// before the lip, never into a pause at the top.
function crossObstacle(f: Flight, dx: number, dy: number, dt: number, crossing: Crossing) {
  const p = f.pilot,
    t = p.travel
  const { lip, landing, floorZ, gripZ, onto, approach, drive } = crossing
  const speed = Math.max(1.9, approach, drive)
  const run = ease((speed - 1.35) / 1.6)
  const rise = Math.max(0, gripZ - p.z)
  // A late running jump can bound across the top. With no run-up
  // take the first step near the edge and stand up on that boot.
  const close = onto && t.mode === 'ground' ? ease((1.23 - lip) / 0.42) : 0
  const short = close * ease((rise - 1.46) / 0.386)
  const placed = close * ease((rise - 0.51) / 0.44) * (1 - ease(p.speed / 1.46))
  const step = speed * dt
  let distance = landing,
    height = floorZ
  const late = run * ease((1.45 - lip) / 1.15)
  const reach =
    lip +
    mix(0.52, onto ? 1.03 : 1.23, run) +
    Math.max(0, speed - 3.75) * 0.12 +
    (onto ? -0.758 * placed : late * 0.31)
  for (let i = Math.ceil(landing / step); i * step <= reach; i++) {
    const x = p.x + dx * i * step,
      y = p.y + dy * i * step
    const floor = footing(f, x, y, floorZ)
    // On a pitched landing the last stride can rise into an overhang.
    // Check the boot's actual height before extending the vault.
    if (floor === undefined || (floor !== floorZ && footing(f, x, y, floor) === undefined)) break
    distance = i * step
    height = floor
  }
  const grip = lip + (onto ? 0.04 : 0.09)
  // A close takeoff puts the hips beyond the planted palm while the
  // boots are still tucked. Keep the hand on the actual edge.
  const contact = clamp(grip + (onto ? 0.18 : 0) * run + late * (onto ? 0.155 : 0.31), 0.13, distance * 0.82)
  // A short run-up to a high face needs time for an actual pull.
  // Keep an open approach at full speed all the way over the lip.
  const haul = t.mode === 'ground' ? ease((rise - 2.1) / 0.84) * ease((2.1 - lip) / 1.05) : 0
  // A close high step needs a knee drive against the face. Keep the
  // hands in front on the way up so letting go can become a catch.
  const plant = Math.max(
    (0.308 + 0.116 * ease((rise - 1.09) / 0.56)) * placed,
    Math.min(0.455, contact / 1.94) * short,
  )
  const minRise = onto ? 0.056 + rise * (0.104 - 0.017 * late) + 0.13 * haul : 0.071 + rise * 0.069
  // A cut can leave the pilot pushing across the run. Build back to
  // stick speed over the takeoff, without extending the initial reach.
  const takeoff = (Math.max(1.9, approach) + speed) * 0.5
  const pull = placed * ease((rise - 2.08) / 0.84)
  // A last-step takeoff against a waist-high obstacle needs enough
  // time to load the front foot and draw the trailing knee up.
  const tuck = onto && t.mode === 'ground' ? ease((rise - 0.38) / 0.56) * 0.262 : 0
  const catchTime =
    onto && t.mode === 'air' ? (0.094 + rise * 0.172) * ease(-t.vz / 4.7) * ease((rise - 0.54) / 0.61) : 0
  const before = Math.max(minRise, catchTime, plant, tuck, contact / takeoff) + 0.2 * pull
  const pushTime = onto ? 0.142 + 0.059 * haul + 0.084 * Math.max(short, placed) : 0.2
  const after = Math.max(pushTime, (distance - contact) / speed)
  const duration = Math.round((before + after) / dt) * dt
  if (t.mode === 'ground') {
    t.front = leadingKnee(p)
    t.launchSpeed = Math.max(0, p.vx * dx + p.vy * dy)
    t.takeoff = 0.68 * placed
    t.launchZ = p.z
  }
  // A late catch can interrupt another change of support (for
  // example a jump off a truck bed). Carry the pose that was actually
  // on screen through the first part of the reach.
  const airborne = t.mode === 'air'
  if (airborne) t.time = Math.max(0, t.time - dt)
  const from = airborne
    ? capturePose(outdoorPose(p), 0.099)
    : placed
      ? capturePose(outdoorPose(p), 0.082 * placed)
      : null
  // Let the arms finish braking through a standing push. The legs
  // start taking weight immediately on the original support boot.
  if (from && !airborne) from.support = 'landing'
  moveTo(p, 'vault')
  // The glove can still be pressing a wall as the running step begins.
  // Let that release finish even if the standing plant weight is tiny.
  if (from) {
    const weight = Math.max(from.limbs[0].weight, from.limbs[1].weight)
    from.duration = Math.max(from.duration, 0.128 * Math.sqrt(weight))
    t.transfer = from
  }
  t.lipAngle = null
  t.stepUp = onto
  t.span = duration
  t.crest = before / (before + after)
  t.split = contact / distance
  t.carry = speed - placed * Math.max(0, speed - 3.86)
  p.speed = t.carry
  p.vx = dx * t.carry
  p.vy = dy * t.carry
  t.end = { x: p.x + dx * distance, y: p.y + dy * distance, z: height }
  if (placed) t.stepPlant = ledgeStep(p, { ...t.end, yaw: Math.atan2(dy, dx) }, t.front, t.carry, placed)
  t.grip = { x: p.x + dx * grip, y: p.y + dy * grip, z: gripZ }
  if (onto) alignGrip(f, dx, dy)
  // Consume the input tick as motion, including an in-flight catch.
  t.time = dt
  crossingStep(p, dt)
  return true
}

function crossingStep(p: Pilot, dt: number) {
  const t = p.travel
  const u = clamp(t.time / t.span, 0, 1)
  const lift = Math.min(1, u / t.crest),
    out = Math.max(0, (u - t.crest) / (1 - t.crest))
  // Match the speed on each side of the contact. For an ordinary run
  // split === crest and the whole arc has constant horizontal velocity.
  const a = t.split / t.crest,
    b = (1 - t.split) / (1 - t.crest)
  const speed = (2 * a * b) / (a + b)
  const pace = Math.hypot(t.end.x - t.start.x, t.end.y - t.start.y) / t.span
  // A late jump after braking starts with the actual approach speed.
  // Build back to the running stride through extension off the toes.
  const gather = t.fromAir
    ? t.stepUp
      ? Math.max(0, Math.min(a - 1.58 / pace, 0.65 * (b - a)))
      : 0
    : 0.86 * Math.max(0, a - Math.max(0.68, t.launchSpeed) / pace) * ease((4.8 - t.launchSpeed) / 2.15)
  const path =
    lift * t.split +
    (1 - t.split) * out -
    gather * t.crest * lift * (1 - lift) ** 2 +
    (speed - a) * t.crest * lift ** 2 * (lift - 1) +
    (speed - b) * (1 - t.crest) * out * (1 - out) ** 2
  p.x = mix(t.start.x, t.end.x, path)
  p.y = mix(t.start.y, t.end.y, path)
  const heading = Math.atan2(t.end.y - t.start.y, t.end.x - t.start.x)
  const facing = t.facing + wrap(heading - t.facing) * ease(u / 0.38)
  p.yaw += clamp(wrap(facing - p.yaw), -dt * 12, dt * 12)
  // At hand contact the boots are tucked. Keep the pelvis travelling
  // upward as the lead foot clears the edge, then settle into the step.
  const peak = t.stepUp ? Math.max(t.start.z, t.end.z - 0.19) : t.grip.z - 0.165
  // Drive a longer approach with the same initial impulse as a free
  // jump. Blend an airborne catch through the crest without hovering.
  const delta = peak - t.start.z
  const ascent = t.span * t.crest
  const entry = t.fromAir
    ? clamp(t.incomingVz * ascent, -0.32, Math.max(1.45, 2 * delta))
    : clamp(jumpImpulse * ascent, (t.stepUp ? 1.08 : 1.49) * delta, 2 * delta)
  const pushOff = t.fromAir
    ? 1
    : 1 - 0.74 * ease((4.74 - t.launchSpeed) / 3.18) * ease((0.164 - t.time) / 0.148)
  const release = t.stepUp
    ? ease(out) + 0.43 * Math.sin(Math.PI * out) * out * (1 - (t.stepPlant?.weight ?? 0))
    : out * out
  // Approach a distant rail on a shallow descending arc, bringing the
  // shoulder within reach of the top bar before pushing through.
  const arch =
    !t.stepUp && t.fromAir ? 0.215 * ease((ascent - 0.27) / 0.35) * Math.sin(Math.PI * lift) ** 2 : 0
  // Arrive below the palms, then drive the hips over the sill.
  const catchHeight = t.stepUp ? ease((delta - 0.94) / 0.78) * 0.23 * Math.sin(Math.PI * lift) ** 2 : 0
  const z =
    mix(t.start.z, peak, ease(lift)) +
    entry * pushOff * lift * (1 - lift) ** 2 +
    (t.end.z - peak) * release +
    arch -
    catchHeight
  const base = t.fromAir ? t.launchZ : t.start.z
  const gap = (t.grip.x - p.x) * Math.cos(heading) + (t.grip.y - p.y) * Math.sin(heading)
  // On a close takeoff the hands lead the climb. Keep the shoulders
  // clear until the arms press down, without interrupting the stride.
  const heightAbove = t.grip.z - base
  const high = ease((heightAbove - 1.1) / 0.65)
  const space =
    0.504 -
    0.502 * ease((lift - 0.701) / 0.428) -
    1.26 * out -
    0.117 * (1 - high) * ease((lift - 0.27) / 0.59)
  t.setback = t.stepUp
    ? ease((heightAbove - 0.5) / 0.53) *
      ease(t.time / (0.086 + 0.077 * high)) *
      ease((1 - out) / 0.87) *
      Math.max(0, space - gap)
    : 0
  const distance = gap + t.setback
  // Stay below the wrists until both palms have taken the load.
  const load = t.stepUp
    ? ease((heightAbove - 1.85) / 0.78) *
      ease((2.45 - distance) / 1.7) *
      ease((distance + 0.68) / 1.01) *
      ease(t.time / 0.228) *
      ease((1.08 - lift) / 0.53)
    : 0
  const moving = z - 0.378 * load
  // Letting go of the stick spends the last of the jump reaching
  // for the rim. A late release still carries more height into the swing.
  const stop = Math.max(0, moving - (t.grip.z - 1.49 + 0.13 * (distance - hangBack)))
  const height = moving - Math.min(0.92, stop) * ease(t.catchWeight) * ease((distance + 0.045) / 0.51)
  t.vz = (height - p.z) / dt
  p.z = height
  // Continue from the original launch height. Resetting the camera to
  // the catch height mid-jump looks like a second takeoff.
  t.rise = Math.max(0, height - mix(base, t.end.z, ease(u)))
}

// Follow the actual approach, including diagonal cuts. For a rail we
// need a clear landing beyond it. A broad top gives the lead leg a place
// to land even if the far side is blocked or out of reach.
function vault(f: Flight, dx: number, dy: number, dt: number, drive = 0, lookAhead = 0) {
  const p = f.pilot,
    t = p.travel
  const approach = Math.max(0, t.carry, p.vx * dx + p.vy * dy)
  const airborne = t.mode === 'air'
  const base = airborne ? t.start.z : p.z
  // From street level the awning is the first catch. A leap from
  // a high vehicle deck can already clear it on the way to the roof.
  const overhead = (!f.region || f.training) && coverHeight(p.x, p.y, f.training, f.parking)
  if (overhead && p.z < overhead - 0.5) return false
  const search = base < 1.32 && !f.region && !overhead ? Infinity : base
  const reach = airborne ? Math.max(1.57, lookAhead) : Math.min(2.25, 0.84 + 0.37 * approach)
  // At speed, spend the jump's full rise plus arm reach on a high
  // catch. It should not require a held button at exactly the apex.
  const maxHeight = Math.max(approach, drive) > 3.1 ? vaultHeight : Math.max(approach, drive) > 2.2 ? 2.48 : 1.72
  const railLimit = base + 1.23
  let previous = airborne ? walkingFloor(f, p.x, p.y, base) : base
  let lip = 0,
    high = base,
    far = 0,
    step = 0,
    top = 0
  for (let i = 1; i <= Math.ceil((reach + 1.8) / 0.09); i++) {
    const d = i * 0.09
    if (!lip && d > reach + 0.09) return false
    const x = p.x + dx * d,
      y = p.y + dy * d
    const z = surface(f, x, y, undefined, search)
    if (z === undefined) break
    const h = Math.max(z, barrier(f, x, y, 0.06))
    if (h > base + maxHeight) break
    // A taller barrier needs a place to land. Looking through it for
    // a higher lip can leave the pilot hanging inside a covered pile.
    if (h > railLimit && z <= base + 0.32 && barrier(f, x, y, 0) > railLimit) break
    // A continuous hillside is not a ledge, even when it climbs a
    // metre or more over the length of the approach.
    const edge = h - previous > 0.27
    previous = z
    if (h > base + 0.32 && (lip || edge)) {
      // A narrow shelf may have no landing before the next rise. Catch
      // the lip of the surface we're climbing onto, above the shelf.
      if (!lip || (!step && h > high + 0.27)) lip = d
      if (
        z > base + 0.32 &&
        d >= lip + 0.27 &&
        (!step || d <= lip + 0.52) &&
        // A boot can fit on a narrow row of logs even though the next
        // row would push the pilot straight back off it on landing.
        !blocked(f, x, y, z, pilotRadius) &&
        footing(f, x, y, z) !== undefined
      ) {
        step = d
        top = z
      }
      high = Math.max(high, h)
      if (d > lip + 1.62) break
    } else if (lip && d > lip + 0.57 && Math.abs(z - base) < 0.25 && footing(f, x, y, base) !== undefined) {
      far = d
      break
    }
  }
  if (!lip) return false
  // A short landing squeezed between two obstacles is a trap. Step
  // onto the first top and use that footfall to launch at the second.
  const short =
    far &&
    step &&
    [0.32, 0.68, 1.02].some((d) => {
      const x = p.x + dx * (far + d),
        y = p.y + dy * (far + d)
      const floor = surface(f, x, y, undefined, search)
      return floor === undefined || Math.max(floor, barrier(f, x, y, 0.06)) > base + 0.32
    })
  const onto = !!step && (!far || !!short || high > railLimit || far - lip > 1.56)
  const d = onto ? step : far
  if (!d || (!onto && high > railLimit)) return false
  const x = p.x + dx * d,
    y = p.y + dy * d
  const z = surface(f, x, y, undefined, search)
  if (z === undefined) return false
  return crossObstacle(f, dx, dy, dt, {
    lip,
    landing: d,
    floorZ: z,
    gripZ: onto ? top : high - 0.12,
    onto,
    approach,
    drive,
  })
}

// A held run looks for the next piece of usable geometry. Flat ground,
// sheer drops, sharp turns and walking never generate another jump.
function runAhead(f: Flight, dx: number, dy: number, speed: number) {
  const p = f.pilot
  const floor = pilotGround(f)
  const terrain = f.terrain
  const reach = Math.min(1.97, 0.47 + speed * 0.277)
  const overhead = (!f.region || f.training) && coverHeight(p.x, p.y, f.training, f.parking)
  if (overhead && p.z < overhead - 0.5) return
  const above = !f.region && (p.z > 2.6 || (p.z < 1.32 && !overhead))
  let previous = p.z
  for (let d = 0.18; d <= reach; d += 0.18) {
    const x = p.x + dx * d,
      y = p.y + dy * d
    const groundZ = above ? coverHeight(x, y, f.training, f.parking) || floor(x, y) : floor(x, y)
    const deck = barrier(f, x, y, 0.065)
    const z = Math.max(groundZ, deck)
    if (z > p.z + 0.32 && z - previous > 0.27 && (deck > 0 || f.mine.inside || groundZ > terrain(x, y) + 0.2)) {
      if (d <= reach && z <= p.z + vaultHeight) return 'vault'
      // Launch for a higher wall when the first boot can meet it
      // while still rising. A slow approach has no running step.
      if (speed >= wallSpeed && d <= 0.42 + speed * 0.19 && z <= p.z + wallLimit) return 'wall'
      return
    }
    if (d <= 0.36 && p.z - z > 0.48) {
      // Commit only at the last stride. Look for a genuine far lip
      // with a boot-sized patch behind it, not just the road below.
      let low = z
      for (let a = d + 0.18; a < speed * 0.7 + 0.31; a += 0.18) {
        const x = p.x + dx * a,
          y = p.y + dy * a
        const z = surface(f, x, y)
        if (z === undefined) return
        if (z > low + 0.29 && z >= p.z - 1.48 && z <= p.z + vaultHeight) {
          if (footing(f, x + 0.38 * dx, y + 0.38 * dy, z) !== undefined) return 'gap'
          return
        }
        low = z
      }
      return
    }
    previous = z
  }
}

function mantle(f: Flight, end: Position) {
  const p = f.pilot
  if (footing(f, end.x, end.y, end.z) === undefined) return false
  p.travel.span = clamp(0.35 + (end.z - p.z) * 0.15 - 0.16 * ease(p.travel.carry / 3), 0.41, 0.65)
  if (p.travel.mode === 'hang') p.travel.span = p.travel.ascending && p.travel.carry > 1.36 ? 0.625 : 0.74
  moveTo(p, 'mantle')
  p.travel.end = end
  p.travel.line = null
  return true
}

// A shallow step can take the palms during a vault. Stopping to
// hang from the same edge needs room for the body below the hands.
function gripRoom(f: Flight, grip: Position, dx: number, dy: number, vault = false) {
  const { x, y, z } = grip
  const u = x - dx * hangBack, v = y - dy * hangBack
  const floor = surface(f, u, v, undefined, z)
  const clearance = z - (vault ? 0.38 : 1.45)
  return floor !== undefined && floor <= clearance && barrier(f, u, v, 0) <= Math.max(0, clearance)
}

function lowEaves(f: Flight, x: number, y: number) {
  return f.region ? f.region.overhead?.(x, y) : eavesAbove(x, y)
}

// A cabin roof climbs more than a step between its edge and the first
// boot. Look for the landing up the pitch, not level with the gloves.
function pastLip(f: Flight, grip: Position, x: number, y: number) {
  const level = footing(f, x, y, grip.z)
  if (level !== undefined || lowEaves(f, grip.x, grip.y) === undefined) return level
  const z = surface(f, x, y, undefined, grip.z)
  return z !== undefined && z > grip.z && z < grip.z + 0.5 ? footing(f, x, y, z) : undefined
}

// Find the face under both gloves once, on contact. Approaching on
// the diagonal should still leave the shoulders parallel to the ledge.
function alignGrip(f: Flight, dx: number, dy: number, approach: 'jump' | 'lower' | 'climb' = 'jump') {
  const lowering = approach === 'lower'
  const t = f.pilot.travel
  const { x, y, z } = t.grip
  const at = (x: number, y: number) => surface(f, x, y, undefined, z)
  function depth(side: number) {
    const high = (d: number) => {
      const h = at(x + dx * d - dy * side, y + dy * d + dx * side)
      // A pitched roof can rise steeply just inside the fascia. The
      // boundary search is for the lip. Test the level under each
      // glove and the actual landing separately below.
      const rise = approach === 'climb' ? Math.max(0, d) * 1.21 : 0
      return h !== undefined && h > z - 0.19 && h < z + 0.19 + rise
    }
    let lo = -0.41,
      hi = 0.41
    if (high(lo) || !high(hi)) return
    for (let i = 0; i < 8; i++) {
      const d = (lo + hi) / 2
      if (high(d)) hi = d
      else lo = d
    }
    return hi
  }
  const left = depth(-0.15),
    right = depth(0.15)
  if (left === undefined || right === undefined) return
  const turn = Math.atan2(dy, dx) - Math.atan2(right - left, 0.3)
  const a = Math.cos(turn),
    b = Math.sin(turn)
  let gx = x + (dx * (left + right)) / 2,
    gy = y + (dy * (left + right)) / 2
  if (lowering) {
    const offset = (t.end.y - gy) * a - (t.end.x - gx) * b
    gx -= b * offset
    gy += a * offset
  }
  const underPalm = (side: number) => at(gx + a * 0.009 - b * side, gy + b * 0.009 + a * side)
  const l = underPalm(-0.237),
    r = underPalm(0.237)
  if (l === undefined || r === undefined || Math.max(Math.abs(l - z), Math.abs(r - z)) > 0.2) return
  const ex = lowering ? t.end.x : gx + 0.44 * a,
    ey = lowering ? t.end.y : gy + 0.44 * b
  const top = pastLip(f, { x, y, z }, ex, ey)
  if (top === undefined || !gripRoom(f, { x: gx, y: gy, z }, a, b, t.mode === 'vault')) return
  // The landing may be several centimetres above the lip of a
  // sloping roof. Place the gloves on the rim itself.
  const rim = at(gx + a * 0.002, gy + b * 0.002) ?? z
  // A gable rises from one hand to the other, or falls on both
  // sides of a ridge. Store each height on the first contact.
  t.grip = { x: gx, y: gy, z: rim, palms: [l - rim, r - rim] }
  if (t.mode === 'vault') t.lipAngle = turn
  else t.end = { x: ex, y: ey, z: top }
  return true
}

function wallContact(f: Flight, speed: number) {
  const p = f.pilot,
    t = p.travel
  if (speed < 3.75 || t.launchSpeed < wallSpeed || !t.held || t.kickTurn || t.dropping || t.time > 0.57)
    return
  const a = Math.cos(t.wallFacing),
    b = Math.sin(t.wallFacing)
  const x = p.x + a * t.wallDistance,
    y = p.y + b * t.wallDistance
  const z = surface(f, x, y)
  if (z === undefined || z < p.z + 1.96 || z > t.launchZ + wallLimit + 0.01) return
  // There is no wall for a boot below the edge of the eaves.
  if (lowEaves(f, x, y)) return
  t.grip = { x, y, z }
  if (!alignGrip(f, a, b)) return
  const face = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x)
  if (Math.abs(wrap(face - t.wallFacing)) > 0.12) return
  plantWall(f, speed)
}

function finishStep(f: Flight, forward: number, dt: number) {
  const p = f.pilot,
    t = p.travel
  const speed = t.driveStep!.speed
  if (!driveUp(p, dt)) return
  moveTo(p, 'hang')
  t.front = -t.front
  t.hold = takeHold(f)
  const transfer = t.transfer
  t.vz = 0
  if (forward > 0.3 && mantle(f, t.end)) {
    t.transfer = transfer
    t.span = 0.625
    t.carry = speed * 0.61
  }
}

// Keep the waterline through the whole catch and climb onto a dock.
function beginSwim(f: Flight) {
  const p = f.pilot
  const wading = p.travel.mode === 'ground'
  p.travel.waterZ = waterLevel(p.x, p.y, f.region)
  moveTo(p, 'swim')
  if (wading && p.z < p.travel.waterZ - standDepth) p.travel.immersion = 1
}

// Predict the depth of the landing, including solid footing on stones.
function afloat(f: Flight, x: number, y: number, z: number) {
  return bottom(f, x, y, z) <= waterLevel(x, y, f.region) - swimDepth
}

function swimmingFloor(f: Flight, x: number, y: number) {
  if (!f.region) {
    if (swimBlocked(f.pilot, x, y)) return
    // A swimmer passes below the road, its guardrails and its traffic.
    // At the banks there is too little headroom to stand under the deck.
    if (underBridge(x, y, 0.52)) return creekDepth(x, y) >= 0.999 ? Math.min(-2.1, streamBed(x, y)) : undefined
  }
  const z = surface(f, x, y)
  const level = waterLevel(x, y, f.region)
  if (z !== undefined && z < level + 0.5 && barrier(f, x, y, 0.2) <= Math.max(0, level + 1.1)) return z
}

function catchFromWater(f: Flight, g: Position, top: Position) {
  const p = f.pilot,
    t = p.travel
  moveTo(p, 'hang')
  t.grip = g
  t.end = top
  t.carry = 0
  t.front = Math.cos(t.cycle) > 0 ? 1 : -1
  t.hold = takeHold(f)
  if (t.transfer) t.transfer.duration = t.hold.settle
  p.vx = p.vy = p.speed = t.vz = 0
  return true
}

// Once the pilot is turning back, test the projected hand positions
// at the edge. Both gloves need a surface at the right height.
function handRoom(f: Flight, edge: Release, x: number, y: number) {
  const h = f.pilot.travel.grip.z
  for (const side of [-0.237, 0.237]) {
    const z = surface(f, x - edge.y * side, y + edge.x * side, undefined, h)
    if (z === undefined || Math.abs(z - h) > 0.26) return false
  }
  return true
}

function turnFromEdge(
  f: Flight,
  edge: Release,
  m: FootInput,
  toward: number,
  acceleration: number,
  runSpeed: number,
  dt: number,
) {
  const p = f.pilot,
    t = p.travel
  const { x, y } = edge
  // Lead the velocity with the stick. At exactly half a turn, the
  // pushing side decides which shoulder comes around first.
  const square = 0.935 * ease(edge.reach / 0.83)
  const aimX = mix(p.vx + 4.45 * m.x, 7.2 * x, square)
  const aimY = mix(p.vy + 4.45 * m.y, 7.2 * y, square)
  let delta = wrap(Math.atan2(aimY, aimX) - p.yaw)
  if (Math.abs(delta) > 3.095) delta = Math.abs(delta) * edge.turn
  if (Math.hypot(aimX, aimY) < 0.24) delta = 0
  const limit = 9.7 * ease((t.time - 0.029) / 0.19)
  const target = clamp(delta / 0.062, -limit, limit)
  t.spin += clamp(target - t.spin, -dt * 120, dt * 120)
  p.yaw += t.spin * dt

  const gap = (t.grip.x - p.x) * x + (t.grip.y - p.y) * y
  let back = false
  if (toward > 0.54 && t.time > 0.173 && gap > 0.375 && gap < 1.42) {
    // Start reaching only if the body will arrive before the lip is
    // above arm's reach. A late reversal should still leave a clean fall.
    const speed = p.vx * x + p.vy * y
    const distance = Math.max(0, gap - 0.55)
    const accel = acceleration * toward
    const until = Math.max(
      distance / (runSpeed * toward),
      (Math.sqrt(speed * speed + 2 * accel * distance) - speed) / accel,
    )
    const height = t.grip.z - p.z - fallDistance(t.vz,until,t.freeFall)
    const across = (p.vy * x - p.vx * y) * until
    back =
      height < 2.03 &&
      handRoom(f, edge, p.x + x * (gap + 0.07) - y * across, p.y + y * (gap + 0.07) + x * across)
  }
  const facing = ease((Math.cos(p.yaw) * x + Math.sin(p.yaw) * y + 0.416) / 0.81)
  edge.reach = clamp(edge.reach + dt * (back ? 4.92 * facing : -3.85), 0, 1)
}

// Catch the actual lip just ahead of the shoulders. Check the whole
// landing before committing either hand, including roof equipment.
function catchLip(f: Flight, dx: number, dy: number, dt: number, edge?: Release) {
  const p = f.pilot,
    t = p.travel
  const overhead = (!f.region || f.training) && coverHeight(p.x, p.y, f.training, f.parking)
  if (overhead && p.z < overhead - 0.5) return false
  const search = !f.region && !overhead ? Infinity : p.z
  let previous = walkingFloor(f, p.x, p.y, p.z)
  const range = edge && edge.reach > 0.64 && t.grip.z - p.z < 1.73 ? 8 : 7
  for (let i = 1; i <= range; i++) {
    const d = i * 0.08,
      x = p.x + d * dx,
      y = p.y + d * dy
    const z = surface(f, x, y, undefined, search)
    if (z === undefined) return false
    const raised = z - previous > 0.27
    previous = z
    if (z < p.z + 0.32 || !raised) continue
    // The dock has its own, earlier catch between the posts.
    if (!f.region && t.mode === 'swim' && (pierAt(x, y) || underBridge(x,y))) return false
    // Dropping from the upper rungs also releases this roof lip.
    if (t.letGo && !t.kickTurn && !t.buffer && z >= t.letGo.top - 0.2) return false
    if (z > p.z + (t.mode === 'swim' ? 2.5 : 2.01)) return false
    const ex = x + 0.44 * dx,
      ey = y + 0.44 * dy
    const top = pastLip(f, { x, y, z }, ex, ey)
    if (top === undefined) return false
    if (edge && !handRoom(f, edge, x + 0.04 * dx, y + 0.04 * dy)) return false
    // A late catch with forward drive goes straight into the same
    // step-up as an early takeoff. A slower reach still allows a hang.
    const pace = Math.max(t.carry, p.vx * dx + p.vy * dy)
    // A falling catch below takeoff height needs to take the load
    // through both arms before forward input can pull over the edge.
    const falling = (p.z < t.launchZ - 0.12 || z - p.z > 1.64) && t.vz < -2.4
    // The top of a tall wall can come within arm's reach on a held
    // jump. Take its weight through the hands before pulling up, even
    // if the run-up would normally be fast enough for a low vault.
    const highCatch = z > t.launchZ + vaultHeight && z - p.z > 1.15
    if (
      t.mode !== 'swim' &&
      (!edge || z - p.z < 0.85) &&
      (z - p.z < 1.15 || (!highCatch && !falling && pace > 2.2 && t.time < 0.86))
    ) {
      return crossObstacle(f, dx, dy, dt, {
        lip: d,
        landing: d + 0.44,
        floorZ: top,
        gripZ: z,
        onto: true,
        approach: pace,
        drive: 0,
      })
    }
    if (t.mode === 'swim') return catchFromWater(f, { x, y, z }, { x: ex, y: ey, z: top })
    if (!gripRoom(f, { x, y, z }, dx, dy)) return false
    moveTo(p, 'hang')
    t.carry = highCatch && !falling && pace > 2.2 ? 0.61 * pace : 0
    t.grip = { x, y, z }
    t.end = { x: ex, y: ey, z: top }
    alignGrip(f, dx, dy)
    t.hold = takeHold(f)
    t.ascending = !!edge || t.carry > 0
    p.vx = p.vy = p.speed = t.vz = 0
    return true
  }
  return false
}

function lowerOver(f: Flight, x: number, y: number, z: number, dx: number, dy: number, edge?: ReturnType<typeof rappelEdge>) {
  const p = f.pilot, t = p.travel
  moveTo(p, 'lower')
  t.end = { x: p.x, y: p.y, z: p.z }
  t.grip = { x, y, z: p.z }
  if (edge) {
    Object.assign(t, rimTargets(edge))
    t.end.z = f.ground(t.end.x, t.end.y)
  } else alignGrip(f, -dx, -dy, 'lower')
  t.hold = takeHold(f)
  // Make room for two steps if the approach faces out over the drop.
  const face = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x)
  const below = surface(f, t.grip.x - hangBack * Math.cos(face), t.grip.y - hangBack * Math.sin(face)) ?? z
  t.lowerFloor = below < waterLevel(x, y, f.region) + 0.12 ? below - 0.95 : below
  const turn = Math.abs(wrap(face - p.yaw))
  t.span = lowerTime + (turn > 0.6 ? 0.19 + 0.078 * turn : 0)
  p.vx = p.vy = p.speed = 0
}

export function lower(f: Flight, dx: number, dy: number) {
  const p = f.pilot
  const edge = !f.region && rappelEdge(p)
  if (edge && !f.carry && !f.kit.transfer && !f.hose.transfer &&
      f.hose.place === 'pump' && f.kit.place !== 'hands' && f.ball?.place !== 'hand') {
    lowerOver(f, edge.x, edge.y, chimney.floor, -Math.cos(edge.yaw), -Math.sin(edge.yaw), edge)
    return true
  }
  for (let i = 1; i <= 8; i++) {
    const d = 0.08 * i,
      x = p.x + dx * d,
      y = p.y + dy * d
    const z = surface(f, x, y)
    if (z === undefined) return false
    if (z > p.z - 1.5) continue
    // All belays on the chimney use the surveyed edge above.
    if (!f.region && overChimney(x, y)) return false
    if (footing(f, x + hangBack * dx, y + hangBack * dy, z) === undefined) return false
    lowerOver(f, x, y, z, dx, dy)
    return true
  }
  return false
}

// Check both the next handhold and the landing before moving either
// hand. Stop before a corner, a break in the lip or an occupied deck.
function shuffle(f: Flight, across: number, pull: boolean, dt: number) {
  const p = f.pilot,
    t = p.travel
  if (!t.shift && (pull || Math.abs(across) <= 0.15)) return pull
  const g = (t.shift ??= shimmy())
  const a = Math.cos(p.yaw),
    b = Math.sin(p.yaw)
  const move = slide(g, across, pull, dt, (distance) => {
    const dx = -b * distance,
      dy = a * distance
    const side = Math.sign(distance)
    const palm = surface(
      f,
      t.grip.x + dx + a * 0.09 - b * side * 0.24,
      t.grip.y + dy + b * 0.09 + a * side * 0.24,
      undefined,
      t.grip.z,
    )
    const free = surface(f, p.x + dx, p.y + dy)
    return (
      palm !== undefined &&
      Math.abs(palm - t.grip.z) <= 0.06 &&
      free !== undefined &&
      free <= Math.max(-1, p.z + 0.06) &&
      !blocked(f, p.x + dx, p.y + dy, p.z, 0) &&
      footing(f, t.end.x + dx, t.end.y + dy, t.end.z) !== undefined
    )
  })
  t.grip.x -= b * move
  t.grip.y += a * move
  t.end.x -= b * move
  t.end.y += a * move
  p.x -= b * move
  p.y += a * move
  if (!g.speed && !g.hand && g.load < 0.001 && !g.pull) t.shift = null
  return g.pull && !g.speed && !g.hand
}

function lineLanding(line: Line) {
  const side = line.ladder ? 0 : 0.45
  return {
    x: line.x + 0.94 * line.dx + side * line.dy,
    y: line.y + 0.94 * line.dy - side * line.dx,
    z: line.top,
  }
}

// Resolve the wall once at pickup. The fascia is sometimes tens
// of centimetres in front of the surface the boots can stand on.
function ropeWall(f: Flight, l: Line) {
  if (l.ladder) return null
  let low = 0,
    high = 0.94
  const solid = (d: number) =>
    (surface(f, l.x + l.dx * d, l.y + l.dy * d, undefined, Infinity) ?? 0) > l.top - 1
  if (!solid(high)) return null
  for (let i = 0; i < 9; i++) {
    const d = (low + high) / 2
    if (solid(d)) high = d
    else low = d
  }
  const lip = { x: l.x + l.dx * high, y: l.y + l.dy * high, z: l.top }
  const wall = wallBelow(f, lip)
  return wall ? wallWalk(high + wall.inset) : null
}

function catchLine(f: Flight, line: Line, m: FootInput) {
  const p = f.pilot,
    t = p.travel
  const point = linePoint(p, line) ?? line
  moveTo(p, line.ladder ? 'ladder' : 'rope')
  t.line = line
  t.support = ropeWall(f, line)
  t.ride = line.ladder ? null : ropeArc()
  if (t.start.z >= line.top - 0.22) {
    // Finish the turn on the deck. Back over the same point at
    // which a climb finishes, including the step beside a rope.
    const end = lineLanding(line)
    const turn = Math.abs(wrap(Math.atan2(line.dy, line.dx) - t.facing))
    const d = Math.hypot(p.x - end.x, p.y - end.y)
    t.span = t.fromAir || (d < 0.069 && turn < 0.185) ? 0 : 0.18 + 0.058 * turn + 0.254 * d
    t.end = t.span ? end : { ...t.start }
    if (t.transfer && t.span) t.transfer.support = 'step'
  } else {
    t.span = line.ladder && !t.fromAir ? ladderTurn(line, t.facing, t.start) : 0
  }
  t.climbRest = 0
  t.boost = t.fromAir ? clamp(t.vz * 0.54 + t.carry * 0.42, 0, 3.5) : 0
  t.carry = t.fromAir ? p.speed : 0
  t.ascending = t.carry > 1 && m.x * line.dx + m.y * line.dy > 0.45
  const x = point.x - line.x,
    y = point.y - line.y
  const drop = Math.max(0.43, line.top + 0.19 - p.z - 1.52)
  const limit = Math.min(1.35, (line.top + 0.03) * 0.3)
  t.swing = clamp(((y * line.dx - x * line.dy) * (line.top + 0.03)) / drop, -limit, limit)
  t.catchDepth = clamp((x * line.dx + y * line.dy) / drop, -0.34, 0.28)
  t.swingSpeed = line.ladder ? 0 : clamp(p.vy * line.dx - p.vx * line.dy, -1.6, 1.6)
  t.lineSlope = t.catchDepth
  if (t.ride) {
    t.ride.bank = Math.atan(t.swing / (line.top + 0.03))
    t.ride.sideways = t.swingSpeed
    t.ride.held = !!m.push
  }
  p.vx = p.vy = p.speed = t.vz = 0
}

// Approach the face from below or the gap in the handrails on the deck.
// A stride along the wall or across the landing should pass straight by.
function walkingOntoLadder(p: Pilot, line: Line, m: FootInput, length: number) {
  const x = p.x - line.x, y = p.y - line.y
  const along = x * line.dx + y * line.dy
  const across = y * line.dx - x * line.dy
  const toward = m.x * line.dx + m.y * line.dy
  const threshold = Math.max(0.04, 0.6 * length)
  if (Math.abs(across) > (line.bunk ? 0.4 : 0.72)) return false
  if (p.z >= line.top - 0.22)
    return !line.bunk && along >= 0 && along <= 0.76 && toward < -threshold
  return Math.abs(p.z - (line.base ?? 0)) < 0.4 && along >= -0.66 && toward > threshold
}

// Follow can turn all the way around as the pilot steps onto the ladder.
// Track the held direction on the controller, independent of that pan.
function ladderInput(m: FootInput) {
  return m.across || m.climb ? { x: m.across ?? 0, y: m.climb ?? 0 } : { x: m.x, y: -m.y }
}

function climb(f: Flight, m: FootInput, dt: number, use = false) {
  const p = f.pilot,
    t = p.travel,
    l = t.line!,
    ride = t.ride
  // Keep the incoming stick direction through a running catch, even
  // with a side-on camera. Letting go restores normal vertical controls.
  const into = m.x * l.dx + m.y * l.dy
  if (into < 0.3) t.ascending = false
  let up = t.ascending ? into : (m.climb ?? into)
  const descending = t.start.z >= l.top - 0.22
  if (t.ladderApproach) {
    const held = t.ladderApproach
    const { x, y } = ladderInput(m)
    const strength = Math.hypot(x, y)
    if (strength < 0.04 || x * held.x + y * held.y < 0.65 * strength * Math.hypot(held.x, held.y))
      t.ladderApproach = null
    else up = (descending ? -1 : 1) * Math.min(1, strength)
  }
  const across = t.ascending ? 0 : (m.across ?? m.y * l.dx - m.x * l.dy)
  // A release while stepping backwards off a roof needs to carry
  // outside the lip first. Remember even a one-tick tap.
  if (t.buffer) t.dismount = 'jump'
  if (m.drop) t.dismount = 'drop'
  const clear = !descending || (p.x - l.x) * l.dx + (p.y - l.y) * l.dy < -0.12
  // In the bunk room there is no jump clearance. Back down the
  // rungs to the room floor on release, keeping the roof cut away.
  if (l.bunk && t.dismount) up = -1
  else if (t.dismount && t.time > 0.14 && clear) {
    const drop = t.dismount === 'drop'
    launch(p, drop ? 0.48 : 2.9, drop)
    if (ride) {
      p.vx -= l.dx * ride.outward
      p.vy -= l.dy * ride.outward
      t.launchSpeed = t.strideSpeed = Math.hypot(p.vx, p.vy)
      t.vz += clamp(ride.lift, -3.5, 3.5)
    }
    return
  }
  const turn = descending ? 0 : t.span
  const entry = descending
    ? t.span + (l.ladder ? stepOver : ropeStep)
    : t.fromAir
      ? 0.15
      : l.ladder
        ? 0.26 + turn
        : 0.22
  const limit = l.ladder ? ladderEnd(l) : ropeLimit(l)
  const face = wrap(Math.atan2(l.dy, l.dx) - t.facing)
  p.yaw = t.facing + face * ease(t.time / (descending && t.span ? t.span : 0.226 + 0.78 * turn))
  if (descending && t.time < entry) {
    if (t.time < t.span) {
      const q = ease(t.time / t.span)
      p.x = mix(t.start.x, t.end.x, q)
      p.y = mix(t.start.y, t.end.y, q)
      p.z = mix(t.start.z, t.end.z, q)
    } else if (l.ladder) overEdge(p, l, t.end, 1 - edgeProgress(t.time - t.span))
    else ropeEdge(p, l)
    return
  }
  // Climbing pays in line. Swing height cannot turn into free rope on the next tick.
  if (ride) p.z -= ride.rise
  const foot = l.base ?? 0
  if (l.bunk && p.z >= limit && up > 0) up = 0
  const height = clamp(t.start.z, foot+0.04, limit)
  const pull = t.fromAir ? ease((t.time / entry - 0.5) * 2) : t.time < entry ? 0 : 1
  const pace = l.ladder
    ? 1.71 * (1 - 0.14 * Math.cos((2 * Math.PI * (p.z - foot)) / rung))
    : up > 0
      ? haulSpeed
      : lowerSpeed
  const stopping = Math.abs(up) < 0.03 && t.boost < 0.1 && t.time >= entry
  if (!t.climbRest) t.restZ = p.z
  t.climbRest = clamp(t.climbRest + (stopping ? 3.6 : l.ladder ? -7.2 : -5.8) * dt, 0, 1)
  const restart = 1 - ease(t.climbRest / (l.ladder ? 0.76 : 0.92))
  const rise = (pull * up * (pace + (l.ladder ? 0.48 : 0) * ease(t.carry / 3)) * restart + t.boost) * dt
  t.boost *= Math.exp(-dt / 0.125)
  if (t.time > entry && up <= 0) t.carry *= Math.exp(-dt / 0.19)
  if (t.time < entry && (!t.fromAir || t.start.z > limit)) p.z = mix(t.start.z, height, ease(t.time / entry))
  else p.z = clamp(p.z + rise, foot, limit)
  const base = p.z
  if (ride) {
    t.catchDepth *= Math.exp(-dt * 9.4)
    const length = l.top + 0.19 - base - 1.58
    const nearTop = ease((base - limit + 0.52) / 0.52) * ease(up / 0.4)
    const brace = ease(t.support?.weight ?? 0)
    wallArc(ride, length, across, use ? 1 : (m.push ?? 0), brace, dt, nearTop)
    t.swingSpeed = ride.across
    t.swing = (ride.lateral * (l.top + 0.03)) / (length - ride.rise)
    t.lineSlope = t.catchDepth - ride.away / (length - ride.rise)
    p.z += ride.rise
  }
  const offset = ride?.lateral ?? 0
  const q = Math.min(1, t.time / entry)
  const back = l.ladder ? setback : 0.335 - t.lineSlope * (l.top + 0.19 - p.z - 1.58)
  const x = l.x - l.dx * back - l.dy * offset,
    y = l.y - l.dy * back + l.dx * offset
  const tangent =
    t.fromAir && q < 1
      ? clamp((t.carry * entry) / Math.max(0.1, Math.hypot(x - t.start.x, y - t.start.y)), 0, 1.6)
      : 0
  const u = ease(q) + tangent * q * (1 - q) ** 2
  p.x = mix(t.start.x, x, u)
  p.y = mix(t.start.y, y, u)
  if (t.support) {
    const lateral = (p.y - l.y) * l.dx - (p.x - l.x) * l.dy
    const top = surface(
      f,
      l.x + l.dx * 0.66 - l.dy * lateral,
      l.y + l.dy * 0.66 + l.dx * lateral,
      undefined,
      Infinity,
    )
    const sideSpeed = t.swingSpeed
    const stable = 1 - ease((Math.abs(across) - 0.13) / 0.46)
    const reach =
      top !== undefined && top > p.z + 1.04 && Math.abs(t.catchDepth) < 0.09 && (ride?.away ?? 0) < 0.31
    const load = reach
      ? stable * (1 - ease((Math.abs(sideSpeed) - 0.39) / 1.71)) * ease((p.z - 0.055) / 0.487) * ease(q)
      : 0
    braceFeet(t.support, p.z, lateral, load, 1 - ease(t.climbRest), dt)
  }
  t.grip = { x: p.x + l.dx * back, y: p.y + l.dy * back, z: p.z + 1.81 }
  if (t.time < entry) return
  if (base <= foot+0.001 && p.z < foot+0.055 && up < -0.08) {
    land(p, l.bunk ? foot : pilotGround(f)(p.x, p.y))
    // The approach may still be held as the camera swings behind us.
    if (l.ladder && into > 0.04) t.letGo = l
    return
  }
  if (!l.bunk && base >= limit - 0.001 && up > 0.08) {
    // Step beside the rope bracket. Transfer both hands to the roof lip.
    const { x, y } = lineLanding(l)
    const z = walkingFloor(f, x, y, l.top, 0.42)
    if (Math.abs(z - l.top) < 0.2 && mantle(f, { x, y, z })) {
      t.line = l
      t.span = l.ladder ? stepOver : ropeStep - 0.13 * ease(t.carry / 3)
    }
  }
}

// A bare wall needs a sustained press. Exposed holds can take
// the pilot's weight as soon as the lead glove reaches them.
function startAscent(f: Flight, a: Ascent, m: FootInput) {
  const p = f.pilot,
    t = p.travel
  const velocity = t.vz
  moveTo(p, a.tree ? 'tree' : 'climb')
  t.ascent = a
  t.ascending = m.x * Math.cos(a.yaw) + m.y * Math.sin(a.yaw) > 0.21
  a.speed = clamp(velocity, -0.82, 1.78)
  if (t.transfer) t.transfer.duration = a.catching
  p.vx = p.vy = p.speed = t.vz = t.carry = 0
}

export function highFace(f: Flight, dx: number, dy: number, m: FootInput) {
  const p = f.pilot,
    t = p.travel
  if ((!f.region || f.training) && coverHeight(p.x, p.y, f.training, f.parking) > p.z + 0.5) return false
  const distance = 0.766
  const x = p.x + dx * distance,
    y = p.y + dy * distance
  const top = surface(f, x, y, undefined, Infinity)
  if (top === undefined || top < p.z + 2.02) return false
  // An ordinary slope still belongs to the scramble solver.
  const near = surface(f, x - dx * 0.47, y - dy * 0.47, undefined, Infinity)
  if (near !== undefined && top - near < 1.71 && near < p.z + 1.1) return false
  let lo = 0,
    hi = distance
  for (let i = 0; i < 7; i++) {
    const d = (hi + lo) * 0.5
    const h = surface(f, p.x + d * dx, p.y + d * dy, undefined, Infinity)
    if (h !== undefined && Math.abs(h - top) < 0.29) hi = d
    else lo = d
  }
  const gx = p.x + dx * hi,
    gy = p.y + dy * hi
  t.grip = { x: gx, y: gy, z: surface(f, gx, gy, undefined, Infinity) ?? top }
  if (!alignGrip(f, dx, dy, 'climb')) return false
  const wall = wallBelow(f)
  if (!wall || ((!f.region || f.training) && coverAt(t.grip.x, t.grip.y, f.training, f.parking))) return false
  const d = hangBack - wall.inset
  const floor = surface(f, t.grip.x - d * dx, t.grip.y - d * dy)
  if (floor === undefined || floor > p.z + 0.29 || t.grip.z - floor < 2.25) return false
  const face = facade(f, floor, wall.inset)
  if (!face) return false
  startAscent(f, face, m)
  return true
}

export function climbChimney(f: Flight, m: FootInput, use: boolean) {
  const p = f.pilot, t = p.travel
  if (f.region || f.carry || f.ball?.place === 'hand' || m.drop) return false
  let rim
  if (f.mine.inside) {
    if (!chimneyFoot(p) || (t.mode !== 'ground' && t.mode !== 'air') ||
        !(use || (m.jump && m.y < -.18)) || (t.mode === 'air' && t.lock)) return false
    rim = nearestRim({ x: chimney.x + clamp(p.x - chimney.inside.x, -1.44, 1.44), y: chimney.y }, .1)
    if (!rim) return false
    crossChimney(f, false)
  } else {
    // Touching the side during an accidental fall is not a catch.
    if (!use) return false
    rim = chimneyHold(p)
    if (!rim) return false
  }
  Object.assign(t, rimTargets(rim))
  startAscent(f, {
    yaw: rim.yaw, chimney: rim.distance, offset: 0, bottom: chimney.floor, top: chimney.z - hangDepth,
    speed: 0, still: 0, leanX: 0, leanY: 0, catching: .28,
  }, m)
  return true
}

function continueAscent(f: Flight, a: Ascent, m: FootInput, dt: number, drop: boolean) {
  const p = f.pilot,
    t = p.travel
  if (drop && a.route?.flightVelocity) {
    // Letting go in a gap cancels the catch, preserving the actual arc.
    const v = a.route.flightVelocity
    launch(p, 0, true)
    p.vx = v.x
    p.vy = v.y
    t.vz = v.z
    t.lock = 0.24
    return
  }
  if (drop || (t.buffer && !a.route)) {
    launch(p, drop ? 0.46 : 4.07, drop)
    return
  }
  const finish = scaleFace(p, a, m, dt, (x, y) => {
    const h = surface(f, x, y, undefined, p.z, a.tree)
    return h !== undefined && h <= p.z + 0.215
  })
  if (finish === 'drop') {
    // Below the last hold the wall opens into the gallery.
    launch(p, 0, true)
  } else if (finish === 'leave') {
    const across = a.route?.jump?.across ?? 0
    launch(p, 4.07, false)
    p.vx -= 3.44 * across * Math.sin(a.yaw)
    p.vy += 3.44 * across * Math.cos(a.yaw)
  } else if (finish === 'ground') {
    if (a.chimney !== undefined) crossChimney(f, true)
    land(p, a.bottom)
    t.lock = 0.19
    t.releaseClimb = 'down'
  } else if (finish === 'rim') {
    const forward = t.ascending
    if (a.chimney !== undefined) t.end.z = f.ground(t.end.x, t.end.y)
    moveTo(p, 'hang')
    t.hold = takeHold(f)
    t.hold.fromClimb = true
    if (t.transfer) t.transfer.duration = 0.176
    t.ascending = forward
  }
}

// Offer the clip-in only where the same press finds a face to descend.
export function canClipIn(f: Flight) {
  const t = f.pilot.travel
  return t.mode === 'ground' && (t.scramble?.weight ?? 0) > 0.47 && !!fromSlope(f.pilot, (x, y) => surface(f, x, y))
}

function clip(p: Pilot, descent: Descent) {
  const t = p.travel
  moveTo(p, 'abseil')
  t.descent = descent
  t.climbRest = 0
  t.restZ = descent.length
  p.vx = p.vy = p.speed = t.vz = t.carry = 0
  if (t.transfer) t.transfer.duration = 0.383
}

function payOut(p: Pilot, r: Descent, m: FootInput, dt: number, release: boolean, f: Flight) {
  const t = p.travel
  const belayed = onChimney(p)
  if (belayed) t.buffer = 0
  if (!belayed && (release || t.buffer)) {
    const speed = t.vz
    launch(p, release ? 0.59 : 4.01, release)
    if (release) t.vz = Math.min(0, speed)
    return
  }
  const result = descend(p, r, m.climb ?? m.x * r.c + m.y * r.s, dt)
  if (result === 'rim') {
    moveTo(p, 'hang')
    t.hold = takeHold(f)
    t.hold.fromClimb = true
    if (t.transfer) t.transfer.duration = 0.227
    t.hold.settle = 0.286
  } else if (result) {
    if (belayed) crossChimney(f, true)
    land(p, p.z)
    t.releaseClimb = result === 'ground' ? 'down' : null
    t.lock = 0.254
  }
}

// Tip towards the open side of the landing. A wall or a second
// drop may be immediately beside a narrow strip of solid ground.
function longFall(f: Flight, water: boolean) {
  const p = f.pilot
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  function sideHeight(side: number) {
    if (water) return 0
    const x = p.x - s * side, y = p.y + c * side
    return Math.max(walkingFloor(f, x, y, p.z), barrier(f, x, y, .15)) - p.z
  }
  const left = sideHeight(-1), right = sideHeight(1)
  const side = Math.abs(left) < Math.abs(right) ? -1 : 1
  const slope = side * (side < 0 ? left : right)
  f.fall = { start: f.time, side, slope: Math.abs(slope) < .6 ? slope : 0 }
  p.vx = p.vy = p.speed = 0
}

export function traverse(f: Flight, m: FootInput, use: boolean, dt: number, runSpeed: number) {
  const p = f.pilot,
    t = p.travel
  const len = Math.hypot(m.x, m.y)
  t.waterZ = waterLevel(p.x, p.y, f.region)
  p.bed = p.z < t.waterZ + 0.32 && !f.rooms?.cut ? f.region?.terrainHeight ?? streamBed : undefined
  const dx = len ? m.x / len : Math.cos(p.yaw),
    dy = len ? m.y / len : Math.sin(p.yaw)
  const fresh = m.jump && !t.held
  const release = m.drop && !t.dropping
  t.dropping = !!m.drop
  t.held = !!m.jump
  t.buffer = fresh ? (t.mode === 'air' && t.freeFall && t.vz < 0 ? 0.22 : 0.13) : Math.max(0, t.buffer - dt)
  t.time += dt
  if (t.hold && t.mode !== 'lower') t.hold.time += dt
  if (t.mode !== 'air' && t.mode !== 'wall' && t.mode !== 'vault') t.rise *= Math.exp(-dt / 0.12)
  t.lock = Math.max(0, t.lock - dt)
  t.coyote = Math.max(0, t.coyote - dt)
  if (t.mode === 'air' && t.coyote && fresh) launch(p)
  t.landing = Math.max(0, t.landing - dt / (0.256 - 0.052 * p.blend))
  t.crouch += ((m.drop && t.mode === 'ground' ? 1 : 0) - t.crouch) * (1 - Math.exp(-dt / 0.084))
  const line = f.region && !f.training ? undefined : nearLine(p, f.rooms)
  if (t.mode === 'rope' || t.mode === 'ladder') {
    climb(f, m, dt, use)
    return true
  }
  if ((use || m.jump) && climbChimney(f, m, use)) return true
  if (t.descent) {
    payOut(p, t.descent, m, dt, !!release, f)
    return true
  }
  if (t.ascent) {
    continueAscent(f, t.ascent, m, dt, !!release)
    return true
  }
  if (t.pendulum) {
    const q = t.pendulum
    if (release || fresh) {
      t.released = q.line
      const vz = q.vz
      launch(p, 0, !!release)
      t.vz = release ? vz : clamp(4.23 + vz * 0.83, 2.87, 7.4)
      t.lock = 0.19
      return true
    }
    swing(p, q, m, dt, (x, y) => surface(f, x, y), use)
    const h = surface(f, p.x, p.y)
    if (
      h !== undefined &&
      t.time > 0.15 &&
      ((p.z < h - 0.002 && h - p.z < 0.28) || ((m.climb ?? 0) < -0.1 && p.z < h + 0.055 && p.speed < 1.5))
    )
      land(p, h)
    return true
  }
  if (t.mode === 'lower') {
    climbEdge(p)
    if (t.time >= t.span) {
      if (t.lowerFloor >= t.grip.z - hangDepth) land(p, t.lowerFloor)
      else moveTo(p, 'hang')
    }
    return true
  }
  if (t.mode === 'hang') {
    const face = Math.atan2(t.end.y - t.grip.y, t.end.x - t.grip.x)
    const belayed = onChimney(p)
    if (!belayed && (t.buffer || release)) {
      if (t.hold?.fromWater && f.ground(p.x, p.y) <= t.waterZ + 0.001) {
        // The boots are still in the water. A push off the planks
        // gives a strong backwards glide. Dropping just lets go.
        beginSwim(f)
        t.lock = 0.33
        t.immersion = 0.51
        p.speed = release ? 1.27 : 4.4
        p.vx = -p.speed * Math.cos(face)
        p.vy = -p.speed * Math.sin(face)
      } else {
        const across = m.across ?? m.y * Math.cos(face) - m.x * Math.sin(face)
        launch(p, release ? 0.42 : 2.65, !!release, pushOff(p, face, across, !!release))
      }
      return true
    }
    const a = Math.cos(face),
      b = Math.sin(face)
    const wet = t.hold?.fromWater ? t.hold : undefined
    const settle = t.hold?.settle ?? 0.18
    const phase = clamp(t.time / settle, 0, 1)
    const u = wet ? ease(phase) : ease(t.time / 0.185)
    p.yaw = t.facing + wrap(face - t.facing) * (wet ? ease(phase / 0.72) : u)
    // Carry the last stroke into the catch while the legs sink.
    const coast = wet ? Math.max(0, wet.incoming) * 5.4 * wet.settle * phase * (1 - phase) ** 2 : 0
    p.x = mix(t.start.x, t.grip.x - a * hangBack, u) + a * coast
    p.y = mix(t.start.y, t.grip.y - b * hangBack, u) + b * coast
    // Sample below the grip, away from the top plane. Under a
    // projecting eave the pilot's centre may still cross that plane.
    const floor = t.hold?.floor ?? pilotGround(f)(p.x, p.y)
    p.z = mix(t.start.z, Math.max(floor, t.grip.z - hangDepth), ease(phase))
    // A continuous stroke into a dock carries up onto it even in a
    // side view. Release or turn along the edge to hang and shimmy.
    const into = m.x * a + m.y * b
    if (into < 0.2 && t.ascending) {
      t.ascending = false
      t.carry = 0
    }
    const across = t.ascending || belayed ? 0 : (m.across ?? m.y * a - m.x * b)
    const up = t.ascending ? into : (m.climb ?? into)
    const pull = !m.drop && (use || up > Math.max(0.18, Math.abs(across) * 0.8))
    const ready = wet ? settle : Math.max(0.18, settle - 0.048)
    if (t.time > 0.234 && !wet && !m.drop && up < -0.54 && Math.abs(across) < 0.51 && !t.shift) {
      const descent = fromRim(p, (x, y) => surface(f, x, y))
      if (descent) {
        clip(p, descent)
        return true
      }
    }
    if (t.time >= ready && shuffle(f, m.drop ? 0 : across, pull, dt)) {
      if (!mantle(f, t.end) && t.shift) t.shift.pull = false
    }
    return true
  }
  // An early read is provisional. Let a cut or a drop break away
  // while the hand is still too far from the obstacle to take weight.
  if (
    t.mode === 'vault' &&
    t.fromAir &&
    t.time < t.span * t.crest &&
    (m.drop || (len > 0.1 && dx * p.vx + dy * p.vy < 0.65 * p.speed)) &&
    Math.hypot(t.grip.x - p.x, t.grip.y - p.y) > 1.1
  ) {
    t.mode = 'air'
    t.time += t.incomingTime
    t.start.z = t.launchZ
    t.carry = 0
  }
  if (t.mode === 'mantle' || t.mode === 'vault') {
    const over = t.mode === 'vault'
    const u = clamp(t.time / t.span, 0, 1)
    if (over) {
      // Releasing at a high lip is an intentional catch. Continuing to
      // push carries over in one move, without entering the hang state.
      if (
        t.stepUp &&
        t.end.z - (t.fromAir ? t.launchZ : t.start.z) > 1.72 &&
        t.time <= t.span * t.crest + 0.029
      ) {
        // Base the catch on the shoulders, including their clearance
        // on a close approach. Once past the lip, finish the step.
        const gx = t.grip.x - p.x + t.setback * Math.cos(p.yaw)
        const gy = t.grip.y - p.y + t.setback * Math.sin(p.yaw)
        const forward = gx * Math.cos(p.yaw) + gy * Math.sin(p.yaw)
        const face = t.lipAngle ?? p.yaw
        const a = Math.cos(face),
          b = Math.sin(face)
        const stop = (len < 0.1 || m.drop) && forward > 0 && gripRoom(f, t.grip, a, b)
        t.catchWeight = clamp(t.catchWeight + dt * (stop ? 4.24 : -3.87), 0, 1)
        if (stop && t.grip.z - p.z < 1.68 && Math.hypot(gx, gy) < 0.56) {
          t.time -= dt
          moveTo(p, 'hang')
          const x = t.grip.x + 0.44 * a,
            y = t.grip.y + 0.44 * b
          t.end = { x, y, z: surface(f, x, y, undefined, t.grip.z) ?? t.end.z }
          if (t.lipAngle === null) alignGrip(f, a, b)
          t.hold = takeHold(f)
          p.vx = p.vy = p.speed = t.vz = t.carry = 0
          return true
        }
      }
      crossingStep(p, dt)
    } else if (t.edge) {
      climbEdge(p)
    } else if (t.line?.ladder) {
      overEdge(p, t.line, t.end, u)
    } else if (t.line) ropeEdge(p, t.line)
    if (u >= 1 - 1e-8) {
      // The last upward pull should plant the boots on the narrow rim.
      // A held stick must not turn that same pull into a sprint.
      const rim = !over && onChimney(p)
      if (rim || (!over && (!len || m.x * Math.cos(p.yaw) + m.y * Math.sin(p.yaw) < 0.1))) p.vx = p.vy = p.speed = 0
      else {
        // A late stop still needs a short braking step. Keep the
        // incoming stride for the soles, and brake after first contact.
        p.speed = over
          ? Math.min(t.carry, Math.max(2.6, len * runSpeed))
          : Math.min(Math.max(1.55, t.carry), len * runSpeed)
        // Keep the approach heading for the planted foot. Steering
        // on the next tick can now bank or brake into a requested cut.
        p.vx = Math.cos(p.yaw) * p.speed
        p.vy = Math.sin(p.yaw) * p.speed
      }
      land(p, t.end.z)
      if (rim && (m.climb ?? 0) > .05) t.releaseClimb = 'up'
    }
    return true
  }
  // A deliberate wall kick takes precedence over a nearby automatic
  // rope catch, including a stick reversal just before the button press.
  if (t.wallGrace && t.buffer && !use) launch(p, 3.2)
  if (t.driveStep) {
    const forward = m.x * Math.cos(t.wallFacing) + m.y * Math.sin(t.wallFacing)
    if (m.drop || forward < -0.22) {
      // Reversing the stick can lead the jump button by a few ticks.
      launch(p, 0.6, true)
      if (!m.drop) t.wallGrace = 0.085
    } else {
      finishStep(f, forward, dt)
      return true
    }
  }
  const walkingOn = line?.ladder && t.mode === 'ground' && !t.held && !t.buffer &&
    walkingOntoLadder(p, line, m, len)
  if (t.mode === 'ground' && !walkingOn) t.letGo = null
  const takeLadder = walkingOn && !t.letGo
  if (
    line &&
    !t.lock &&
    !m.drop &&
    (use || takeLadder ||
      // Pushing off must not grab the same line again on the way down.
      // A new jump or use is still an explicit request to catch it.
      // A jump consumes the press on takeoff. The catch depends on
      // entering reach in the air, even after a short tap or a turn.
      (!line.ladder &&
        t.mode === 'air' &&
        !t.wallGrace &&
        line !== t.letGo &&
        p.z < line.top - 0.32 &&
        (!t.kickTurn || (line.x - p.x) * p.vx + (line.y - p.y) * p.vy > 0)) ||
      (p.z < line.top - 0.32 &&
        m.x * line.dx + m.y * line.dy >= -0.05 &&
        // At the foot of a ladder, jump in place unless the player aims
        // into the rungs. The action button can take a stationary grip.
        ((t.buffer && (!line.ladder || m.x * line.dx + m.y * line.dy > 0.05)) ||
          (t.mode === 'air' &&
            line !== t.letGo &&
            t.start.z < line.top &&
            len > 0.05 &&
            p.vx * line.dx + p.vy * line.dy > 0))))
  ) {
    catchLine(f, line, m)
    if (takeLadder) t.ladderApproach = ladderInput(m)
    t.time = dt
    climb(f, m, dt)
    return true
  }
  if (fresh && !t.lock) t.released = null
  if (t.reaching > 0) t.reaching = Math.max(0, t.reaching - 5.3 * dt)
  if (!t.lock && !m.drop && (t.mode === 'air' || (t.mode === 'ground' && (use || t.held)))) {
    const q = inReach(f, dx, dy, use, dt)
    if (q) {
      moveTo(p, 'swing')
      t.pendulum = q
      return true
    }
  }
  if (
    (!f.region || f.training) &&
    !t.lock &&
    !m.drop &&
    (t.mode === 'air' || t.mode === 'wall') &&
    t.time > 0.102
  ) {
    const site = atHolds(p.x, p.y, 0.714, f.training)
    if (
      site &&
      p.vy * site.normal >= -0.08 &&
      (len > 0.05 ? dy : Math.sin(p.yaw)) * site.normal > 0.35 &&
      highFace(f, 0, site.normal, m)
    )
      return true
  }
  if (!t.lock && !m.drop && !f.rooms?.cut && (use || (t.held && len > 0.134))) {
    if ((t.mode === 'air' && (use || t.time >= 0.09)) || (t.mode === 'ground' && (use || !t.buffer))) {
      const tree = trunk(f, dx, dy, use)
      if (tree) {
        startAscent(f, tree, m)
        return true
      }
    }
    if (
      t.mode === 'wall' &&
      t.time > 0.36 &&
      t.vz < 0.35 &&
      dx * Math.cos(t.wallFacing) + dy * Math.sin(t.wallFacing) > 0.684
    ) {
      if (highFace(f, Math.cos(t.wallFacing), Math.sin(t.wallFacing), m)) return true
    } else if (
      t.mode === 'ground' &&
      (use || (!t.buffer && !t.landing && p.speed < 0.48)) &&
      highFace(f, dx, dy, m)
    )
      return true
  }
  if (t.mode === 'ground') {
    if (f.rooms?.cut) {
      t.buffer = 0
      return false
    }
    // Give a late press a few ticks of the run-up after the collision
    // margin has stopped the boots. Turning away cancels this allowance.
    t.carry =
      len > 0.5 && dx * Math.cos(p.yaw) + dy * Math.sin(p.yaw) > 0.75
        ? Math.max(0, t.carry - dt * 7, p.vx * dx + p.vy * dy)
        : 0
    const speed = p.vx * dx + p.vy * dy
    const next =
      t.held && !t.buffer && !m.drop && len > 0.49 && speed > 1.63 && !t.scramble
        ? runAhead(f, dx, dy, speed)
        : undefined
    if (t.buffer || next) {
      if (
        (next === 'vault' || t.buffer) &&
        (len > 0.1 || p.speed > 1.4) &&
        vault(f, dx, dy, dt, Math.min(1, len) * runSpeed)
      )
        return true
      if (next === 'vault') return false
      // Push from the planted leg, even when jump and steer arrive together.
      const push = clamp(Math.min(1, len) * 2.6 * hillPace(p, dx, dy) - p.vx * dx - p.vy * dy, 0, 2.6)
      p.vx += push * dx
      p.vy += push * dy
      // A sideways takeoff redirects the sprint without adding speed.
      const pace = Math.hypot(p.vx, p.vy)
      if (pace > sprintSpeed) {
        p.vx *= sprintSpeed / pace
        p.vy *= sprintSpeed / pace
      }
      launch(p)
      // Keep the ground-relative push on an incline. A jump on the
      // way down should not accelerate into a leap across the valley.
      t.vz += clamp(p.vx * p.gradeX + p.vy * p.gradeY, -1.8, 2.15)
      const ceiling = ((!f.region || f.training) && coverAt(p.x, p.y, f.training, f.parking)?.clearance) || lowEaves(f, p.x, p.y)
      if (ceiling && p.z < ceiling - 0.5)
        t.vz = Math.min(t.vz, Math.sqrt(36 * Math.max(0, ceiling - 1.77 - p.z)))
    } else if (m.drop && (len > 0.1 || release)) {
      // At rest the nearest rim can be behind the heels. With a
      // direction held, only reach for the edge the player chose.
      if (lower(f, dx, dy) || (len <= 0.1 && (lower(f, -dx, -dy) || lower(f, dy, -dx) || lower(f, -dy, dx))))
        return true
      if (release && !t.lock) {
        const descent = fromSlope(p, (x, y) => surface(f, x, y))
        if (descent) {
          clip(p, descent)
          return true
        }
      }
      return false
    } else if (p.bed && afloat(f, p.x, p.y, p.z)) beginSwim(f)
    else return false
  }
  if (t.mode === 'swim') {
    paddle(p, dx, dy, Math.min(1, len), dt)
    if (!f.region && p.x >= brink) {
      // The chute runs one way. Carry even a stationary swimmer down
      // with the current, then leave the whole pool open for steering.
      if (p.x < plungePool) {
        p.vx = Math.max(p.vx, Math.sqrt(4 + 6 * (p.x - brink)))
        p.vy = clamp(channel(p.x + 2) - p.y, -4, 4)
      } else if (p.x + p.vx * dt < plungePool) p.vx = 0
      p.speed = Math.hypot(p.vx, p.vy)
    }
    if (len > 0.1 && !m.drop && !t.lock && !f.region) {
      const lip = dockReach(p, dx, dy)
      if (lip) {
        const { x, y, z, a, b } = lip
        const top = { x: x + 0.44 * a, y: y + 0.44 * b, z }
        if (footing(f, top.x, top.y, z) !== undefined) return catchFromWater(f, { x, y, z }, top)
      }
    }
    const x = p.x + p.vx * dt,
      y = p.y + p.vy * dt
    const terrain = f.region?.terrainHeight ?? streamBed
    let z = swimmingFloor(f, x, y)
    if (z !== undefined) {
      p.x = x
      p.y = y
    } else {
      if (!m.drop && !t.lock && len > 0.1 && catchLip(f, dx, dy, dt)) return true
      // Keep the motion along a hull or a bank. Even when pinned the
      // torso should continue to settle into its treading position.
      const along = p.vx ? swimmingFloor(f, x, p.y) : undefined
      const across = p.vy ? swimmingFloor(f, p.x, y) : undefined
      if (along !== undefined && (across === undefined || Math.abs(p.vx) > Math.abs(p.vy))) {
        p.x = x
        z = along
        p.vy = 0
      } else if (across !== undefined) {
        p.y = y
        z = across
        p.vx = 0
      } else {
        z = terrain(p.x, p.y)
        p.vx = p.vy = 0
      }
      p.speed = Math.hypot(p.vx, p.vy)
    }
    const ax = p.x + 0.3 * p.vx,
      ay = p.y + 0.3 * p.vy,
      ahead = terrain(ax, ay)
    const stayLow = !f.region && underBridge(p.x, p.y, 0.52)
    if (!f.region && p.x >= brink) t.waterZ = waterLevel(p.x, p.y)
    waterline(p, z, stayLow ? z : ahead, dt)
    if (z >= t.waterZ - standDepth && t.immersion <= 0.04 && Math.abs(z - p.z) < 0.021) land(p, z)
    return true
  }
  // An impulse, then continuous deceleration. Let go to cut the climb,
  // never add thrust around the apex. Falls use the same firm downbeat.
  if (!m.jump && t.time < t.lift) {
    if (!t.jumpCut && t.vz > 0) {
      const held = ease((t.time - 0.102) / (t.lift - 0.102))
      t.vz *= 0.724 + 0.276 * held
      t.jumpCut = 32 - 10 * held
    }
    t.lift = 0
  }
  // Preserve the controlled jump back to its takeoff level. Past a lip
  // the pilot is in free flight, as on a walk-off or a released grip.
  if (t.vz < 0 && p.z < t.launchZ - 0.05) t.freeFall = true
  // A step off starts at the lip. A jump can rise above it. Measure
  // the actual continuous drop, independent of the jump's timing.
  t.apex = Math.max(t.apex ?? t.launchZ, p.z)
  const shaft = !f.region && inChimney(p)
  const ballistic = t.freeFall
  let fall = 0
  if (ballistic) fall = falling(p, dt)
  else {
    const gravity = t.vz <= 0 ? 24 : !t.lift ? t.jumpCut || 32 : t.time < t.lift ? 18 : 22
    t.vz -= dt * gravity
  }
  // Keep the push for a beat, then progressively hand steering back.
  // Turning in the air follows the new arc, including a neutral kick.
  const counter = ease(-(p.vx * m.x + p.vy * m.y) / 2.4)
  const edge = t.kickTurn ? t.release : null
  const toward = edge ? m.x * edge.x + m.y * edge.y : 0
  const steering = 13.2 + 6.6 * counter + 14 * ease((t.time - 0.155) / 0.173) * ease((toward - 0.12) / 0.75)
  const steerIn = ease((t.time - (edge ? 0.035 : 0.08)) / 0.14)
  let control = t.kickTurn ? mix(1.4, steering, steerIn) : t.lock ? 1.4 : steering
  if (ballistic) {
    // Lean into the air stream. A deliberate wall kick leaves a little
    // more control for reaching back to the lip.
    control = t.kickTurn ? 2.2 : Math.min(1.6, 0.014 * (p.speed * p.speed + t.vz * t.vz))
  }
  const air = dt * control
  if (len > 0.01) {
    const scale = (runSpeed * hillPace(p, dx, dy, true)) / Math.max(1, len)
    const ax = m.x * scale - p.vx,
      ay = m.y * scale - p.vy
    const gain = Math.min(1, air / Math.max(0.001, Math.hypot(ax, ay)))
    p.vx += ax * gain
    p.vy += ay * gain
  }
  p.speed = Math.hypot(p.vx, p.vy)
  // Letting the stick return to centre shortens the landing. Preserve
  // the push off the ground before drawing the legs back underneath.
  if (!ballistic && len <= 0.01 && !t.lock && t.mode === 'air' && p.speed > 0.01) {
    const retain = Math.exp(-dt * 1.85 * ease((t.time - 0.05) / 0.15))
    p.vx *= retain
    p.vy *= retain
    p.speed *= retain
  }
  if (t.mode === 'wall') p.yaw += clamp(wrap(t.wallFacing - p.yaw), -dt * 11, dt * 11)
  else if (t.scrambleJump) {
    // Jump across a face with both hands free for the next holds.
    p.yaw += clamp(wrap(Math.atan2(p.gradeY, p.gradeX) - p.yaw), -dt * 6, dt * 6)
  } else if (edge) {
    turnFromEdge(f, edge, m, toward, steering, runSpeed, dt)
  } else if (t.kickTurn && p.speed > 0.2) {
    const turn = dt * 11 * ease(t.time / 0.13)
    p.yaw += clamp(wrap(Math.atan2(p.vy, p.vx) - p.yaw), -turn, turn)
  } else if (!t.lock) {
    // The stick bends the trajectory immediately. Let the body wind
    // into the turn and come to rest facing the next plant.
    const delta = len > 0.1 ? wrap(Math.atan2(dy, dx) - p.yaw) : 0
    const limit = 6 + 3.9 * ease(Math.abs(delta) / 1.7)
    const target = clamp(delta / 0.048, -limit, limit)
    const turn = dt * 119
    t.spin += clamp(target - t.spin, -turn, turn)
    p.yaw += t.spin * dt
  }
  if (!shaft && !t.lock && !m.drop && (len > 0.1 || p.speed > 1.4)) {
    // Survey the whole running approach once, while the knee is still
    // rising, rather than waiting until a descending boot hits a rail.
    // The same sweep sees roof surfaces that have no fence collider.
    // Let the arms catch the actual edge on a return. A ladder kick
    // can also put the rungs in the vault probe before the roof is in reach.
    const back = edge && toward > 0.54 ? edge : undefined
    const returning = back || (t.letGo?.ladder && dx * t.letGo.dx + dy * t.letGo.dy > 0)
    if (!returning && t.mode === 'air' && t.time > 0.1 && t.time < 0.79 && p.z >= t.start.z) {
      const forward = p.vx * dx + p.vy * dy
      const survey = t.time >= 0.135 && t.time - dt < 0.135 && len > 0.45 && forward > 2.2
      if (survey && vault(f, dx, dy, dt, 0, forward * 0.71)) return true
      if (!survey && forward > 0)
        for (const ahead of [1.48, 0.82]) {
          const h = barrier(f, p.x + dx * ahead, p.y + dy * ahead, 0.14)
          if (h > t.start.z + 0.32 && h <= t.start.z + 2.48 && vault(f, dx, dy, dt)) return true
        }
    }
    if (len > 0.1 && t.time > 0.085 && catchLip(f, back?.x ?? dx, back?.y ?? dy, dt, back)) return true
  }
  // Anticipate a high wall within the next arm swing. Fold the
  // leading knee and bring the gloves up before the shoulders arrive.
  const upper =
    t.mode === 'air' &&
    !t.lock &&
    p.speed > 1.55 &&
    len > 0.2 &&
    pilotGround(f)(p.x + dx * 1.38, p.y + dy * 1.38, p.z) >
      Math.max(p.z + 1.83, t.launchZ + 2.58)
  t.brace = clamp(t.brace + (upper ? 6.9 : -7.25) * dt, 0, 1)
  let next = p.z + (ballistic ? fall : t.vz * dt)
  const overhead = (!f.region || f.training) && coverAt(p.x, p.y, f.training, f.parking)
  const inPassage = overhead && overhead.clearance > p.z + 0.6
  let wall = false,
    impact = 0
  t.wallGrace = Math.max(0, t.wallGrace - dt)
  for (const axis of ['x', 'y'] as const) {
    const x = p.x + (axis === 'x' ? p.vx * dt : 0),
      y = p.y + (axis === 'y' ? p.vy * dt : 0)
    const z = surface(f, x, y)
    // Probe a shoulder width ahead so a braced pilot can keep contact
    // even after the first impact has removed the incoming velocity.
    const sign = Math.sign(axis === 'x' ? p.vx : p.vy)
    const reach = (inPassage ? 0.46 : t.mode === 'wall' ? 0.425 : 0.31) * sign
    const face =
      reach && z !== undefined
        ? surface(f, x + (axis === 'x' ? reach : 0), y + (axis === 'y' ? reach : 0))
        : undefined
    const brace = () => {
      if (!sign || wall || t.lock) return
      wall = true
      impact = Math.abs(axis === 'x' ? p.vx : p.vy)
      t.wallFacing = axis === 'x' ? (sign > 0 ? 0 : Math.PI) : (sign * Math.PI) / 2
      t.wallGrace = 0.085
      // Find the surface once per contact, measured from the last
      // clear position. The incoming stride can cover 9 cm in one tick.
      if (t.mode !== 'wall') {
        let lo = 0,
          hi = inPassage ? 0.47 : 0.44
        for (let i = 0; i < 5; i++) {
          const d = (lo + hi) * 0.5
          const height = surface(f, p.x + (axis === 'x' ? sign * d : 0), p.y + (axis === 'y' ? sign * d : 0))
          if (height !== undefined && height > p.z + 0.5) hi = d
          else lo = d
        }
        t.wallDistance = hi
      }
    }
    if (face !== undefined && face > p.z + 1.9 && len > 0.1) {
      brace()
      if (axis === 'x') p.vx = 0
      else p.vy = 0
    } else if (
      z !== undefined &&
      // Repeated jumps cannot turn the same face into a staircase.
      !(z > t.launchZ && z > f.terrain(p.x, p.y) && steepFace(f, x, y, z)) &&
      (z <= Math.max(p.z, next) + 0.045 ||
        (t.vz < 0 &&
          z <= p.z + 0.27 &&
          Math.abs((f.terrain)(x, y) - z) < 0.01)) &&
      !blocked(f, x, y, Math.max(z, next - 0.18), next < p.z && t.start.z > z + 0.27 ? 0 : 0.18)
    ) {
      p[axis] = axis === 'x' ? x : y
    } else {
      if (z !== undefined && z > p.z + 0.5 && len > 0.1) brace()
      if (axis === 'x') p.vx = 0
      else p.vy = 0
    }
  }
  // Grabbing the rock requires a deliberate catch. The pilot can
  // still drift into the wall without arresting a fall.
  // A jump that clears the opening entirely stays above the rim.
  if (shaft && next < chimney.z) {
    chimneyClearance(p, next, pilotRadius)
    wall = false
  }
  // A midair collision can stop horizontal motion in one tick. The
  // stride folds underneath over the next few ticks, even if the lead
  // boot touches down in the meantime.
  t.strideSpeed = Math.max(p.speed, t.strideSpeed - 24 * dt)
  if (wall !== (t.mode === 'wall')) {
    t.transfer = capturePose(outdoorPose(p), 0.145, t.time)
    t.release = null
  }
  if (
    wall &&
    t.mode === 'air' &&
    len > 0.56 &&
    dx * Math.cos(t.wallFacing) + dy * Math.sin(t.wallFacing) > 0.78
  )
    wallContact(f, impact)
  t.mode = wall ? 'wall' : 'air'
  if (t.driveStep) return true
  // Bracing stops motion into the face, not the vertical arc. Only a
  // deliberate wall step, kick or ledge catch can change that arc.
  if (t.vz < 0) clearSolids(f, next)
  let floor = bottom(f, p.x, p.y, walkingFloor(f, p.x, p.y, Math.max(next, p.z)))
  if (t.vz < 0 && !f.rooms?.cut) {
    const top = barrier(f, p.x, p.y, 0.001, 'body')
    const caught = top > Math.max(0, floor + 0.28, next)
    // The wall correction above can leave the pilot inside a bystander
    // or animal beside a drop. Require the same space as an ordinary step.
    const side = caught ? openSide(f, p.z, top)
      : next <= floor + 1.65 && surface(f, p.x, p.y) === undefined ? openSide(f, floor) : undefined
    if (side) {
      // Slide off at a bounded speed. Keep the feet above the obstruction
      // until clear, then let the usual fall and shoulder contacts resume.
      const dx = side.x - p.x, dy = side.y - p.y
      const distance = Math.hypot(dx, dy)
      const slide = Math.min(1, (4.8 * dt) / distance)
      const into = Math.min(0, (p.vx * dx + p.vy * dy) / (distance * distance))
      p.vx -= into * dx
      p.vy -= into * dy
      p.x += dx * slide
      p.y += dy * slide
      next = Math.min(p.z, caught ? top : Math.max(next, floor + 0.02))
      if (caught) t.vz = Math.max(t.vz, -2.25)
      floor = bottom(f, p.x, p.y, walkingFloor(f, p.x, p.y, p.z))
    }
  }
  p.speed = Math.hypot(p.vx, p.vy)
  // A second push in mid-air continues the same camera arc.
  t.rise = Math.max(0, next - t.start.z + t.launchRise * Math.exp(-t.time / 0.32))
  p.z = next
  // Meet the surface on a dive. A jump into the shallows finishes on
  // the bottom, with the same leg compression as a landing on land.
  const level = waterLevel(p.x, p.y, f.region)
  const wadingEdge = level + 0.062
  const water = floor <= level - swimDepth
  const distance = Math.max(0, next - (water ? level : floor))
  // Crossing the lip of a drop can change the floor several metres
  // in a single tick. Let the legs reopen over the following frames.
  t.airGap = t.time <= dt || t.vz > 0 ? distance : Math.min(distance, t.airGap + dt * 5.7)
  let splash = water
  if (t.vz < 0 && next < level + 2.85 && floor < level + 1.26) {
    const eta = Math.min(0.24, untilLanding(t.vz, Math.max(0, next - wadingEdge), ballistic))
    const cx = p.x + eta * p.vx,
      cy = p.y + eta * p.vy
    splash = afloat(f, cx, cy, walkingFloor(f, cx, cy, next))
  }
  t.waterEntry = clamp(t.waterEntry + (splash && t.vz < 0 ? dt * 6.8 : -dt * 6.8), 0, 1)
  if (t.mode === 'air' && t.vz <= 0 && distance < 2.5) {
    // Open the heels to the slope at the landing, independent of
    // the push-off slope and of the steering force in the air.
    const sample = p.bed ?? p.floor ?? soilUnder(p)
    const a = 0.22 * Math.cos(p.yaw),
      b = 0.22 * Math.sin(p.yaw)
    const slope =
      Math.abs(sample(p.x, p.y) - floor) < 0.04
        ? (sample(p.x + a, p.y + b) - sample(p.x - a, p.y - b)) / 0.44
        : 0
    t.airSlope += clamp(clamp(slope, -1, 1) - t.airSlope, -dt * 5.3, dt * 5.3)
  }
  const contact = water ? level : floor
  if (next <= contact && t.vz <= 0) {
    const fatal = t.apex > contact + maxFall
    if (shaft) crossChimney(f, true)
    if (water) {
      beginSwim(f)
    } else land(p, floor)
    if (fatal) longFall(f, water)
  }
  return true
}
