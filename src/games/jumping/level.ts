import { gradeTimes } from './grading.ts'
import type { TimeTargets } from './grading.ts'
import { objectReference } from './objectLabels.ts'
import type { NamedObject } from './objectNames.ts'
import { createPlayer } from './model.ts'
import type { Checkpoint, LevelRules, Platform } from './model.ts'
import type { ClimbableWorld } from './climbables.ts'
import { groundAt, platformSurfaces } from './terrain.ts'
import { canGrip } from './friction.ts'
import { polygonIntersects } from './geometry.ts'
import { chargingBayBounds, entranceFits, goalBounds, goalDoor, goalPoleX, ROBOT_BAY_WIDTH_SCALE } from './goal.ts'
import { hatchClimbSeconds } from './hatch.ts'
import type { PlateBehavior, PowerMode, SwitchSettings, WallWiringSettings } from './switchPower.ts'
import type { Entrance, Goal } from './goal.ts'
import { gradeGateBounds, hubDoorFits } from './hub.ts'
import type { Bulkhead, CourseDoor, EvaluationBoard, GradeGate } from './hub.ts'
import { WALL_TIMER_WIDTH, WALL_TIMER_HEIGHT } from './wallTimer.ts'
import type { WallTimer } from './wallTimer.ts'
import type { WallText } from './wallText.ts'
import { wallDoorBounds } from './wallDoor.ts'
import type { WallDoor } from './wallDoor.ts'
import type { WallPipe } from './wallPipes.ts'
import type { WallStripes } from './hazardStripes.ts'
import { wallTextBounds } from './wallText.ts'
import { pickupBounds } from './pickups.ts'
import type { Pickup } from './pickups.ts'
import { coinSwitchBounds } from './coins.ts'
import type { CoinSwitchOrientation } from './coins.ts'
import type { TerrainMaterial } from './terrainMaterials.ts'
import type { WallFinish } from './wallFinish.ts'
import { type StainSetting } from './wallWear.ts'
import { loosePanelRect, panelledAt } from './wallLoosePanels.ts'
import type { LoosePanel } from './wallLoosePanels.ts'
import { lightingProblems } from './lightingDefinition.ts'
import type { LightingDefinition } from './lightingDefinition.ts'
import type { PressurePlateMount } from './pressurePlateMount.ts'
import { wallLightBounds } from './wallLight.ts'
import type { WallLight } from './wallLight.ts'
import { logicRelayBounds } from './logicRelay.ts'
import type { LogicRelay } from './logicRelay.ts'
import { floatSwitchBounds } from './floatSwitch.ts'
import type { FloatSwitch } from './floatSwitch.ts'
import { LEVEL_GAUGE_TOLERANCE, isTwoMarkGauge, levelGaugeFits, levelGaugePool, markInPool } from './levelGauge.ts'
import type { LevelGauge } from './levelGauge.ts'
import type { GravityPlate } from './gravity.ts'
import { waterSurfaceY } from './waterLevel.ts'
import type { ForceField } from './forceField.ts'
import type { PropWeight } from './propWeight.ts'
import type { EditorGroup } from './editorGroupSchema.ts'
import type { ToggleGroup } from './toggleGroups.ts'
import { parseEnvironment } from './environment.ts'
import { BUS_ROAD } from './busRoad.ts'
import type { LevelEnvironment } from './environment.ts'
import { levelHeight, levelTerrain, newLevelId } from './levelBasics.ts'
export { copyLevel, levelHeight, levelTerrain, newLevelId, ropeTerrain, LEVEL_GRID_SIZE } from './levelBasics.ts'
export { prepareLevelRopes, levelPlayer } from './levelWorld.ts'
export { parseLevel } from './levelSchema.ts'

export interface PropDefinition extends NamedObject { kind: 'box' | 'ball'; x: number; y: number; size: number; weight?: PropWeight; branded?: boolean; gadget?: 'emp' | 'repulsor' | 'tractor' }
export interface Mechanism extends NamedObject, SwitchSettings { id: string; kind: 'lift' | 'gate'; x: number; y: number; w: number; h: number; travel: number; orientation?: 'horizontal'; flipX?: boolean; power?: PowerMode
  /** A gate's shut contact: on while the powered gate sits exactly at its closed position (switchPower.ts). */
  shutTargets?: string[] }
/** Both legacy mode values accept the player and props; retained for file compatibility. */
export type TriggerConnection = { targets: string[]; target?: never } | { target: string; targets?: never }
export type Trigger = NamedObject & WallWiringSettings & { x: number; y: number; w: number } & TriggerConnection
  & ({ mode: 'weight' | 'touch'; behavior?: PlateBehavior; startsOn?: boolean; toggleGroup?: string; mount?: PressurePlateMount; ceiling?: boolean
    /** A plate on a vertical face, pointing this way (wallPlates.ts): `x` is the face, `y` its top and `w` its length down the face. */
    facing?: 'left' | 'right' } | { mode: 'coins'; threshold: number; count?: 'levels' } & CoinSwitchOrientation)
/** Legacy single connections remain readable without rewriting existing files. */
export const triggerTargets = (trigger: Trigger): readonly string[] => trigger.targets ?? (trigger.target ? [trigger.target] : [])
export interface Pusher extends NamedObject { x: number; y: number; left: number; right: number; headlight?: boolean; kind?: 'repulsor'; mode?: 'emp'; chargingBay?: boolean }
export interface JumpLevel {
  version: 1 | 2; id: string; name: string; width: number; height?: number
  editorGroups?: EditorGroup[]
  toggleGroups?: ToggleGroup[]
  lighting?: LightingDefinition
  environment?: LevelEnvironment
  entrance: Entrance; checkpoints: Checkpoint[]; platforms: Platform[]
  /** Where re-entering this level from the facility starts: an ordinary doorway, usually near its exit. */
  timing?: 'untimed'
  climbables: { ladders: ClimbableWorld['ladders'][number][]; ropes: ClimbableWorld['ropes'][number][] }
  floor?: number; goal?: Goal
  floorMaterial?: TerrainMaterial
  /** The course wall's finish (wallFinish.ts); omitted for the ordinary course wall. Artwork only. */
  wallFinish?: Exclude<WallFinish, 'course'>
  /** How much water has stained the room (wallWear.ts); omitted for Heavy. Artwork only. */
  stains?: StainSetting
  /** The song it plays (songChoice.ts): a file in public/music/songs, or `"none"`; omitted for the game's song. */
  music?: string
  times?: TimeTargets
  props?: PropDefinition[]; mechanisms?: Mechanism[]; triggers?: Trigger[]; robots?: Pusher[]
  timers?: WallTimer[]
  wallLights?: WallLight[]
  logicRelays?: LogicRelay[]
  floatSwitches?: FloatSwitch[]
  /** Exact waterline sensors (levelGauge.ts). */
  levelGauges?: LevelGauge[]
  gravityPlates?: GravityPlate[]
  forceFields?: ForceField[]
  texts?: WallText[]
  /** Blocked and broken doors painted into the back wall. */
  wallDoors?: WallDoor[]
  /** Pipework run along the back wall (wallPipes.ts). */
  pipes?: WallPipe[]
  /** Hazard stripes painted on the back wall (hazardStripes.ts). */
  stripes?: WallStripes[]
  /** Panels hanging loose from the back wall, showing the services behind them (wallLoosePanels.ts). */
  loosePanels?: LoosePanel[]
  /**
   * Charging pods that stand empty, drawn where they are: a facility area's own pod once the robot arrives
   * by a door, and the pods of robots that have left them (see `arrivalLevel`). Set as the robot arrives,
   * never read from a level file. Presentation only.
   */
  vacantPods?: { x: number; y: number; robot?: boolean }[]
  pickups?: Pickup[]
  kind?: 'hub'; courseDoors?: CourseDoor[]; bulkheads?: Bulkhead[]; evaluationBoards?: EvaluationBoard[]
  /** A facility area whose courses are an optional wing: outside the evaluation's required courses (docs/jumping-facility.md). */
  optional?: true
  /** Studio-only nodes that switch on an average of this area's level door grades. */
  gradeGates?: GradeGate[]
}
export interface PuzzleLevel extends JumpLevel {
  height: number; floor: number; goal: Goal; times: TimeTargets
  props: PropDefinition[]; mechanisms: Mechanism[]; triggers: Trigger[]; robots: Pusher[]
}
export const isPuzzleLevel = (level: JumpLevel): level is PuzzleLevel => level.goal !== undefined && level.floor !== undefined && level.times !== undefined
/** A facility wing or concourse: untimed, with no exit, left only through its doors. */
export interface HubLevel extends JumpLevel {
  kind: 'hub'; timing: 'untimed'; height: number; floor: number; goal?: never; times?: never
  props: PropDefinition[]; mechanisms: Mechanism[]; triggers: Trigger[]; robots: Pusher[]
  courseDoors: CourseDoor[]; bulkheads: Bulkhead[]; evaluationBoards: EvaluationBoard[]
}
export const isHubLevel = (level: JumpLevel): level is HubLevel => level.kind === 'hub'
/** Levels that run as a complete world, with props, mechanisms and robots. */
export type RunLevel = PuzzleLevel | HubLevel
export const isRunLevel = (level: JumpLevel): level is RunLevel => isPuzzleLevel(level) || isHubLevel(level)
export function newLevel(): JumpLevel {
  return { version: 1, id: newLevelId(), name: 'Untitled level', width: 3200, height: 1000, entrance: { x: 200, y: 1000 }, checkpoints: [],
    platforms: [], climbables: { ladders: [], ropes: [] } }
}
export function levelRules(level: JumpLevel): LevelRules {
  return { checkpoints: level.checkpoints, fallY: levelHeight(level) + 100 }
}
export function snapToGround(level: JumpLevel, x: number, y: number): Checkpoint {
  const surfaces = levelTerrain(level).filter(b => x >= b.x + 3 && x <= b.x + b.w - 3).flatMap(b => platformSurfaces(b, x)).filter(s => canGrip(s.angle) && s.y >= 62 && s.y <= levelHeight(level))
  surfaces.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))
  return { x, y: surfaces[0]?.y ?? y }
}
export function spawnProblem(level: JumpLevel): string | null {
  if (!entranceFits(level.entrance, levelTerrain(level), level.width, levelHeight(level)))
    return `Place ${objectReference(level, 'entrance')} on a continuous flat surface, with a clear doorway inside the level.`
  // The robot climbs up out of a floor hatch with the ladder's pull-up, which needs a deck to stand on.
  if (level.entrance.kind === 'hatch' && hatchClimbSeconds(createPlayer(level.entrance), level.entrance, levelTerrain(level)) === null)
    return `Place ${objectReference(level, 'entrance')} where the robot can climb up out of the floor and stand.`
  return null
}
const loosePanelReference = (level: JumpLevel, i: number) => objectReference(level, 'loose-panel', i)
/**
 * A loose panel must lie on a panelled wall inside the level, on a panel of its own, and leave the wall's
 * displays something to hang on: a clock, coin switch or wall light on a loose panel is moved off it.
 */
function loosePanelProblems(level: JumpLevel): string[] {
  const issues: string[] = [], seen = new Map<string, number>(), height = levelHeight(level)
  for (const [i, m] of (level.loosePanels ?? []).entries()) {
    if (m.x < 0 || m.y < 0 || m.x > level.width || m.y > height) { issues.push(`Keep ${loosePanelReference(level, i)} inside the level rectangle.`); continue }
    if (!panelledAt(level)) { issues.push(`Put ${loosePanelReference(level, i)} on a panelled back wall.`); continue }
    const hole = loosePanelRect(level.wallFinish, m), key = `${hole.x},${hole.y}`, first = seen.get(key)
    if (first !== undefined) { issues.push(`${loosePanelReference(level, i)} is the same panel as ${loosePanelReference(level, first)}.`); continue }
    seen.set(key, i)
    const over = (b: { x: number; y: number; w: number; h: number }) => b.x < hole.x + hole.w && hole.x < b.x + b.w && b.y < hole.y + hole.h && hole.y < b.y + b.h
    for (const [k, timer] of (level.timers ?? []).entries()) if (over({ x: timer.x, y: timer.y, w: WALL_TIMER_WIDTH, h: WALL_TIMER_HEIGHT }))
      issues.push(`Move ${objectReference(level, 'timer', k)} off ${loosePanelReference(level, i)}.`)
    for (const [k, light] of (level.wallLights ?? []).entries()) if (over(wallLightBounds(light)))
      issues.push(`Move ${objectReference(level, 'wall-light', k)} off ${loosePanelReference(level, i)}.`)
    for (const [k, trigger] of (level.triggers ?? []).entries()) if (trigger.mode === 'coins' && over(coinSwitchBounds(trigger)))
      issues.push(`Move ${objectReference(level, 'trigger', k)} off ${loosePanelReference(level, i)}.`)
  }
  return issues
}
export function levelProblems(level: JumpLevel): string[] {
  const issues: string[] = [], spawn = spawnProblem(level)
  if (level.environment) try { parseEnvironment(level.environment, level.width, levelHeight(level)) } catch (error) { issues.push((error as Error).message) }
  if (!level.name.trim()) issues.push('Give the level a name.')
  if (spawn) issues.push(spawn)
  for (const [i, b] of level.platforms.entries()) if (b.y < 0 || b.x < 0 || b.x + b.w > level.width || b.y + b.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'platform', i)} inside the level rectangle.`)
  for (const [i, t] of (level.texts ?? []).entries()) {
    const b = wallTextBounds(t)
    if (b.x < -.001 || b.y < -.001 || b.x + b.w > level.width + .001 || b.y + b.h > levelHeight(level) + .001) issues.push(`Keep ${objectReference(level, 'text', i)} inside the level rectangle.`)
  }
  for (const [i, door] of (level.wallDoors ?? []).entries()) {
    const b = wallDoorBounds(door)
    if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || door.y > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'wall-door', i)} inside the level rectangle.`)
  }
  for (const [i, pipe] of (level.pipes ?? []).entries()) {
    if (pipe.points.some(([x, y]) => x < 0 || y < 0 || x > level.width || y > levelHeight(level))) issues.push(`Keep ${objectReference(level, 'pipe', i)} inside the level rectangle.`)
  }
  for (const [i, band] of (level.stripes ?? []).entries()) {
    if (band.x < 0 || band.y < 0 || band.x + band.w > level.width || band.y + band.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'wall-stripes', i)} inside the level rectangle.`)
  }
  issues.push(...loosePanelProblems(level))
  for (const [i, light] of (level.wallLights ?? []).entries()) {
    const b = wallLightBounds(light)
    if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'wall-light', i)} inside the level rectangle.`)
  }
  for (const [i, relay] of (level.logicRelays ?? []).entries()) {
    const b = logicRelayBounds(relay)
    if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'logic-relay', i)} inside the level rectangle.`)
  }
  for (const [i, f] of (level.floatSwitches ?? []).entries()) {
    const b = floatSwitchBounds(f)
    if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'float-switch', i)} inside the level rectangle.`)
  }
  for (const [i, gauge] of (level.levelGauges ?? []).entries()) {
    if (!levelGaugeFits(gauge, level.width, levelHeight(level))) issues.push(`Keep ${objectReference(level, 'level-gauge', i)} inside the level rectangle.`)
    else {
      const pool = levelGaugePool(gauge, level.gravityPlates ?? []), name = objectReference(level, 'level-gauge', i), two = isTwoMarkGauge(gauge)
      if (!pool) { issues.push(`Put the ${two ? 'low mark' : 'mark'} of ${name} inside a pool.`); continue }
      if (two && !markInPool({ x: gauge.x, y: gauge.high.y }, pool)) issues.push(`Put the high mark of ${name} in the same pool as its low mark.`)
      // The pool's lowest waterline is its low mark. A mark below it never sees the water reach it:
      // "below" never switches on and "above" never switches off, so a gate wired to it stays put.
      const lowest = waterSurfaceY(pool, pool.waterMinLevel ?? 0), depth = `${Math.round(lowest * 10) / 10}`
      if (two) {
        if (gauge.low.y > lowest + LEVEL_GAUGE_TOLERANCE) issues.push(`The low mark of ${name} is below the lowest its pool drains to (${depth}), so it never switches on. Move it to the pool's low water mark.`)
      } else if (gauge.y > lowest + LEVEL_GAUGE_TOLERANCE) {
        issues.push(gauge.activeWhen === 'below'
          ? `The mark of ${name} is below the lowest its pool drains to (${depth}), so it never switches on. Move the mark to the pool's low water mark.`
          : `The mark of ${name} is below the lowest its pool drains to (${depth}), so it never switches off. Move the mark up into the pool's range.`)
      }
    }
  }
  for (const [i, p] of (level.gravityPlates ?? []).entries()) {
    if (p.x < 0 || p.y < 0 || p.x + p.w > level.width || p.y + p.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'gravity-plate', i)} inside the level rectangle.`)
  }
  for (const [i, field] of (level.forceFields ?? []).entries()) {
    if (field.x < 0 || field.y < 0 || field.x + field.w > level.width || field.y + field.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'force-field', i)} inside the level rectangle.`)
  }
  if (isRunLevel(level)) {
    const terrain = levelTerrain(level)
    if (!isPuzzleLevel(level)) issues.push(...hubProblems(level, terrain))
    else if (level.goal.kind === 'walk-off') {
      const goal = level.goal, bounds = goalBounds(goal)
      const supported = Array.from({ length: 9 }, (_, i) => groundAt(terrain, level.width - 64 + i * 8, goal.y, .15))
      if (goal.x !== level.width || goal.y < 100 || goal.y > levelHeight(level)
        || supported.some(surface => !surface || Math.abs(surface.angle) >= .02)
        || terrain.some(b => polygonIntersects([[bounds.x, bounds.y], [goal.x, bounds.y], [goal.x, goal.y], [bounds.x, goal.y]], b))) {
        issues.push('Give the run-off finish clear headroom and continuous flat ground at the right edge.')
      }
    } else {
      const bounds = goalBounds(level.goal), door = level.goal.kind === 'overlook' ? bounds : goalDoor(level.goal)
      const left = level.goal.kind === 'bus' ? bounds.x : level.goal.kind === 'overlook' ? level.goal.x - 30 : Math.min(goalPoleX(level.goal) - 2, door.x)
      const right = level.goal.kind === 'bus' ? bounds.x + bounds.w : level.goal.kind === 'overlook' ? level.goal.x + 30 : Math.max(goalPoleX(level.goal) + 2, door.x + door.w)
      const flat = (from: number, to: number, y: number) => {
        const count = Math.max(1, Math.ceil((to - from) / 8))
        return Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count).every(x => {
          const support = groundAt(terrain, x, y, .15)
          return support && Math.abs(support.angle) < .02 && Math.abs(support.y - y) < .5
        })
      }
      const kerb = level.goal.x + BUS_ROAD.kerb
      // A bus stop is paved (busRoad.ts): its sidewalk at the stop's ground up to the kerb, then the road, either in a bed
      // cut below it to its far side or flush with the sidewalk under the bus.
      const supported = level.goal.kind === 'bus'
        ? flat(left, kerb - 2, level.goal.y) && (flat(kerb + 2, right, level.goal.y)
          || flat(kerb + 2, Math.min(level.width, level.goal.x + BUS_ROAD.right), level.goal.y + BUS_ROAD.drop))
        : flat(left, right, level.goal.y)
      const clearance = level.goal.kind === 'bus' ? { ...bounds, h: level.goal.y - bounds.y } : door
      const blocked = terrain.some(b => polygonIntersects([[clearance.x, clearance.y], [clearance.x + clearance.w, clearance.y],
        [clearance.x + clearance.w, clearance.y + clearance.h], [clearance.x, clearance.y + clearance.h]], b))
      if (!supported || blocked || bounds.x < 0 || bounds.x + bounds.w > level.width || bounds.y < 0 || level.goal.y > levelHeight(level)) {
        issues.push(level.goal.kind === 'bus' ? `Place the bus stop on continuous flat ground with a clear boarding approach inside the level; a road's bed, if cut, runs ${BUS_ROAD.drop} below the stop from the kerb, ${-BUS_ROAD.kerb} left of the bus, to ${BUS_ROAD.right} right of it.` : `Place the exit and indicator for ${objectReference(level, 'goal')} on a continuous flat surface, with a clear doorway inside the level.`)
      }
    }
    const times = isPuzzleLevel(level) && gradeTimes(level)
    if (times && !(times.a > 0 && times.a < times.b && times.b < times.c && times.c < times.d)) issues.push('Grade times must increase from A to B to C to D.')
    const coins = level.pickups?.filter(p => p.kind === 'coin').length ?? 0
    for (const [i, t] of level.triggers.entries()) {
      if (t.mode !== 'coins') continue
      if (t.count !== 'levels' && t.threshold > coins) issues.push(`Add enough coins for ${objectReference(level, 'trigger', i)} to reach its threshold (${coins} available, ${t.threshold} required).`)
      const b = coinSwitchBounds(t)
      if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'trigger', i)} inside the level rectangle.`)
    }
    for (const [i, r] of level.robots.entries()) if (!groundAt(terrain, r.x, r.y, .2)) issues.push(`Place ${objectReference(level, 'robot', i)} on a terrain surface.`)
    for (const [i, r] of level.robots.entries()) if (r.chargingBay) {
      const b = chargingBayBounds(r, ROBOT_BAY_WIDTH_SCALE)
      if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > level.floor) issues.push(`Keep the charging bay for ${objectReference(level, 'robot', i)} inside the level rectangle.`)
    }
    for (const [i, t] of (level.timers ?? []).entries()) if (t.x < 0 || t.y < 0 || t.x + WALL_TIMER_WIDTH > level.width || t.y + WALL_TIMER_HEIGHT > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'timer', i)} inside the level rectangle.`)
    for (const [i, p] of (level.pickups ?? []).entries()) {
      const b = pickupBounds(p)
      if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > levelHeight(level)) issues.push(`Keep ${objectReference(level, 'pickup', i)} inside the level rectangle.`)
    }
  }
  return [...issues, ...lightingProblems(level)]
}

/**
 * Hubs are the building between courses: untimed areas left only through
 * their doors. Timing equipment (coins, coin switches, clocks and time
 * pickups) stays in the courses; tools and EMP charges may appear in either.
 */
function hubProblems(level: HubLevel, terrain: Platform[]): string[] {
  const issues: string[] = [], height = levelHeight(level)
  for (const [i, door] of level.courseDoors.entries()) if (!hubDoorFits(door, terrain, level.width, height)) issues.push(`Place ${objectReference(level, 'course-door', i)} on a continuous flat surface, with a clear doorway inside the level.`)
  for (const [i, door] of level.bulkheads.entries()) if (!hubDoorFits(door, terrain, level.width, height)) issues.push(`Place ${objectReference(level, 'bulkhead', i)} on a continuous flat surface, with a clear doorway inside the level.`)
  const courses = new Set<string>()
  for (const [i, door] of level.courseDoors.entries()) {
    if (!door.course) issues.push(`Choose the level that ${objectReference(level, 'course-door', i)} leads to.`)
    else if (courses.has(door.course)) issues.push(`Two level doors lead to “${door.course}”. Give each level one door.`)
    courses.add(door.course)
  }
  for (const [i, door] of level.bulkheads.entries()) if (!door.to) issues.push(`Choose where ${objectReference(level, 'bulkhead', i)} leads.`)
  // The robot comes back out of another door or bulkhead in this area.
  const doorIds = new Set([...level.courseDoors, ...level.bulkheads].map(door => door.id))
  for (const [i, door] of level.courseDoors.entries()) if (door.returnsTo !== undefined && !doorIds.has(door.returnsTo))
    issues.push(`Choose where the robot comes back out after ${objectReference(level, 'course-door', i)}: the door it names is no longer in this area.`)
  const dispatch = level.courseDoors.filter(door => door.dispatch).length
  if (dispatch > 1) issues.push(`This area has ${dispatch} dispatch doors. Mark one.`)
  for (const [i, gate] of (level.gradeGates ?? []).entries()) {
    const b = gradeGateBounds(gate)
    if (b.x < 0 || b.y < 0 || b.x + b.w > level.width || b.y + b.h > height) issues.push(`Keep ${objectReference(level, 'grade-gate', i)} inside the level rectangle.`)
    if (!gate.doors.length) issues.push(`Choose the level doors that ${objectReference(level, 'grade-gate', i)} averages.`)
  }
  const equipment = [
    level.pickups?.some(p => p.kind === 'coin') && 'coins',
    level.triggers.some(t => t.mode === 'coins' && t.count !== 'levels') && 'coin switches',
    level.timers?.length && 'wall clocks',
    level.pickups?.some(p => p.kind !== 'coin' && p.kind !== 'emp') && 'time pickups',
  ].filter(Boolean)
  if (equipment.length) issues.push(`Remove the ${equipment.length > 1 ? `${equipment.slice(0, -1).join(', ')} and ${equipment.at(-1)}` : equipment[0]}. Timing equipment stays in the courses.`)
  return issues
}

/** An empty editor document; all authored maps are external JSON assets. */
export function blankTrial(): PuzzleLevel {
  return { version: 1, id: newLevelId(), name: 'Untitled level', width: 1800, height: 920, floor: 920,
    entrance: { x: 160, y: 920 }, goal: { x: 1620, y: 920 }, platforms: [], checkpoints: [],
    climbables: { ropes: [], ladders: [] }, props: [], robots: [], triggers: [], mechanisms: [], timers: [], texts: [], pickups: [], times: { a: 10, b: 20, c: 40, d: 60 } }
}
