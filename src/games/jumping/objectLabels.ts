import type { JumpLevel } from './level.ts'
import type { Selection } from './editor.ts'
import type { NamedObject } from './objectNames.ts'
import { mechanismLabel } from './mechanisms.ts'
import { pickupLabel } from './pickups.ts'
import { WALL_DOOR_LABELS } from './wallDoorDefinition.ts'
import type { Bulkhead, CourseDoor } from './hub.ts'

/** Resolve authored data rather than the bounds derived for editor handles. */
export function itemDefinition(level: JumpLevel, selection: Selection): NamedObject | CourseDoor | Bulkhead | undefined {
  if (selection.kind === 'entrance') return level.entrance
  if (selection.kind === 'goal') return level.goal
  const collections = {
    platform: level.platforms, 'back-wall': level.environment?.walls, rope: level.climbables.ropes, ladder: level.climbables.ladders,
    checkpoint: level.checkpoints, prop: level.props, robot: level.robots, mechanism: level.mechanisms,
    trigger: level.triggers, timer: level.timers, text: level.texts, pickup: level.pickups, light: level.lighting?.lights, 'wall-light': level.wallLights, 'logic-relay': level.logicRelays, 'float-switch': level.floatSwitches, 'level-gauge': level.levelGauges, 'gravity-plate': level.gravityPlates, 'force-field': level.forceFields,
    'course-door': level.courseDoors, bulkhead: level.bulkheads, 'evaluation-board': level.evaluationBoards, 'wall-door': level.wallDoors, 'grade-gate': level.gradeGates, pipe: level.pipes, 'wall-stripes': level.stripes, 'loose-panel': level.loosePanels,
  }
  return collections[selection.kind]?.[selection.index]
}

/** An object's own saved name. Level doors and bulkheads have none: they go by where they lead. */
export function itemName(level: JumpLevel, selection: Selection): string | undefined {
  if (selection.kind === 'course-door' || selection.kind === 'bulkhead') return undefined
  return (itemDefinition(level, selection) as NamedObject | undefined)?.name
}

export function defaultObjectLabel(level: JumpLevel, s: Selection): string {
  if (s.kind === 'goal' && level.goal?.kind === 'walk-off') return 'Run-off finish'
  if (s.kind === 'back-wall') return `Back wall ${s.index + 1}`
  if (s.kind === 'course-door') return `Level door ${s.index + 1}`
  if (s.kind === 'evaluation-board') return `Evaluation board ${s.index + 1}`
  if (s.kind === 'pipe') return `Pipe ${s.index + 1}`
  if (s.kind === 'wall-stripes') return `Hazard stripes ${s.index + 1}`
  if (s.kind === 'loose-panel') return `Loose panel ${s.index + 1}`
  if (s.kind === 'wall-door') {
    const door = level.wallDoors?.[s.index]
    return `${door ? WALL_DOOR_LABELS[door.condition] : 'Blocked'} ${door?.frame === 'bulkhead' ? 'bulkhead' : 'door'} ${s.index + 1}`
  }
  if (s.kind === 'robot' && level.robots?.[s.index].kind === 'repulsor') return `Repulsorbot ${s.index + 1}`
  if (s.kind === 'robot' && level.robots?.[s.index].mode === 'emp') return `EMP shovebot ${s.index + 1}`
  if (s.kind === 'trigger') {
    const trigger = level.triggers?.[s.index]
    return `${trigger?.mode !== 'coins' ? 'Pressure plate' : trigger.count === 'levels' ? 'Level switch' : 'Coin switch'} ${s.index + 1}`
  }
  if (s.kind === 'float-switch') return `Float switch ${s.index + 1}`
  if (s.kind === 'level-gauge') return `Level gauge ${s.index + 1}`
  if (s.kind === 'rope' && level.climbables.ropes[s.index]?.end) return `Tied rope ${s.index + 1}`
  if (s.kind === 'logic-relay') return `Logic relay ${s.index + 1}`
  if (s.kind === 'grade-gate') return `Grade average ${s.index + 1}`
  if (s.kind === 'force-field' && level.forceFields?.[s.index].mode === 'objects') return `Red ${level.forceFields[s.index].orientation} force field ${s.index + 1}`
  if (s.kind === 'prop') {
    const prop = level.props?.[s.index], weight = prop?.weight === 'heavy' ? 'Heavy ' : ''
    if (prop?.gadget) return `${prop.gadget === 'emp' ? 'Carried EMP' : prop.gadget === 'tractor' ? 'Tractor gun' : 'Repulsor rifle'} ${s.index + 1}`
    return `${weight}${prop?.kind === 'ball' ? 'Ball' : prop?.branded ? 'L.A.B. crate' : 'Box'} ${s.index + 1}`
  }
  if (s.kind === 'text' && level.texts?.[s.index]?.style === 'terminal') return `Message screen ${s.index + 1}`
  if (s.kind === 'text' && level.texts?.[s.index]?.style === 'lab-stamp') return `L.A.B. wall stamp ${s.index + 1}`
  const name = s.kind === 'entrance' ? level.entrance.kind === 'charging-bay' ? 'Charging bay' : level.entrance.kind === 'hatch' ? 'Floor hatch' : 'Entrance door' : s.kind === 'goal' ? 'Exit door'
    : s.kind === 'pickup' ? pickupLabel(level.pickups![s.index].kind) : s.kind === 'light' ? 'Spotlight' : s.kind === 'force-field' ? level.forceFields![s.index].orientation === 'horizontal' ? 'Horizontal force field' : 'Vertical force field' : s.kind === 'gravity-plate' ? level.gravityPlates?.[s.index]?.effect === 'water' ? 'Water' : 'Gravity plate' : s.kind === 'wall-light' ? 'Wall light' : s.kind === 'timer' ? 'Wall timer' : s.kind === 'text' ? 'Wall text' : s.kind === 'robot' ? 'Shovebot' : s.kind === 'mechanism' ? mechanismLabel(level.mechanisms![s.index]) : s.kind === 'platform' ? 'Terrain' : s.kind[0].toUpperCase() + s.kind.slice(1)
  return `${name}${s.kind === 'entrance' || s.kind === 'goal' ? '' : ` ${s.index + 1}`}`
}

/**
 * What the facility shows on a level door or bulkhead: the name of the level or
 * area it leads to, or Exit for the dispatch door. The studio supplies it,
 * since it needs the collection.
 */
export type DoorName = (door: CourseDoor | Bulkhead) => string | undefined
/** Keep the type and number visible to distinguish duplicate or missing names. */
export function objectLabel(level: JumpLevel, selection: Selection, doorName?: DoorName): string {
  const fallback = defaultObjectLabel(level, selection), definition = itemDefinition(level, selection)
  const door = selection.kind === 'course-door' || selection.kind === 'bulkhead'
  const name = (door ? definition && doorName?.(definition as CourseDoor | Bulkhead) : itemName(level, selection))?.trim()
  return name ? `${name} · ${fallback}` : fallback
}

export const objectReference = (level: JumpLevel, kind: Selection['kind'], index = 0) => `“${objectLabel(level, { kind, index })}”`
