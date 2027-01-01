import type { JumpLevel, Mechanism, Trigger } from './level.ts'
import { coursePassed, gradeGateActive } from './hubRules.ts'
import type { FacilityRecords } from './hubRules.ts'
import { objectReference, objectLabel } from './objectLabels.ts'
import type { DoorName } from './objectLabels.ts'
import { waterControlId } from './waterLevel.ts'
import { triggerToggleGroup } from './toggleGroups.ts'
import type { SingleMarkGauge, TwoMarkGauge } from './levelGauge.ts'

export type PowerMode = 'always' | 'switched'
export type PlateBehavior = 'pressure' | 'switch' | 'toggle'
export type SwitchLogic = 'or' | 'and' | 'xor'
/** Water shares the 16-field limit and supplies two pump inputs per reservoir. */
export const MAX_SWITCH_TARGETS = 213
export interface WallWiringSettings { showWires?: boolean; wireHeight?: number; wireTerminal?: { x: number; y: number } }
export interface SwitchSettings extends WallWiringSettings { switchLogic?: SwitchLogic; switchReversed?: boolean; relay?: boolean; targets?: string[] }
export function parseWallWiring(value: { showWires?: unknown; wireHeight?: unknown; wireTerminal?: unknown }, fail: () => never): WallWiringSettings {
  if (value.showWires !== undefined && typeof value.showWires !== 'boolean') return fail()
  if (value.wireHeight !== undefined && (typeof value.wireHeight !== 'number' || !Number.isFinite(value.wireHeight) || value.wireHeight < 0 || value.wireHeight > 6000)) return fail()
  let wireTerminal: WallWiringSettings['wireTerminal']
  if (value.wireTerminal !== undefined) {
    const p = value.wireTerminal as { x?: unknown; y?: unknown } | null
    if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.x !== 'number' || !Number.isFinite(p.x) || p.x < 4 || p.x > 19996
      || typeof p.y !== 'number' || !Number.isFinite(p.y) || p.y < 4 || p.y > 5996) return fail()
    wireTerminal = { x: p.x, y: p.y }
  }
  return { ...(value.showWires ? { showWires: true } : {}), ...(value.wireHeight === undefined ? {} : { wireHeight: value.wireHeight as number }),
    ...(wireTerminal ? { wireTerminal } : {}) }
}
interface SwitchInputs { connected: number; active: number }
export const validSwitchTargetId = (id: unknown): id is string => typeof id === 'string' && !!id
  && (id.length <= 100 || id.length <= 106 && /:(fill|drain)$/.test(id))
interface GravitySwitchItem {
  id: string; kind: 'gravity-plate'; index: number; waterAction?: 'fill' | 'drain'
  definition: SwitchSettings & { id?: string }
}

export function parseSwitchSettings(value: { switchLogic?: unknown; switchReversed?: unknown; relay?: unknown; targets?: unknown; showWires?: unknown; wireHeight?: unknown; wireTerminal?: unknown }, fail: () => never): SwitchSettings {
  const { switchLogic, switchReversed, relay, targets } = value
  if (switchLogic !== undefined && switchLogic !== 'or' && switchLogic !== 'and' && switchLogic !== 'xor') return fail()
  if (switchReversed !== undefined && typeof switchReversed !== 'boolean') return fail()
  if (relay !== undefined && typeof relay !== 'boolean') return fail()
  if (targets !== undefined && (!Array.isArray(targets) || targets.length > MAX_SWITCH_TARGETS
    || targets.some(id => !validSwitchTargetId(id)) || new Set(targets).size !== targets.length)) return fail()
  return { ...parseWallWiring(value, fail), ...(switchLogic === undefined ? {} : { switchLogic }), ...(switchReversed === undefined ? {} : { switchReversed }), ...(relay === undefined ? {} : { relay }),
    ...(targets === undefined ? {} : { targets: [...targets as string[]] }) }
}

const NO_RECORDS: FacilityRecords = { levelsCompleted: 0, grade: () => null, complete: () => false }
export const switchTargets = (source: { targets?: readonly string[]; target?: string }): readonly string[] => source.targets ?? (source.target ? [source.target] : [])

/** Count each connected signal once; members of a toggle group share one input. */
export function collectSwitchInputs(triggers: readonly Trigger[] = [], states: readonly { active: boolean }[] = []) {
  const inputs = new Map<string, SwitchInputs>()
  const groups = new Map<string, Set<string>>()
  for (const [index, trigger] of triggers.entries()) {
    for (const id of switchTargets(trigger)) {
      const group = triggerToggleGroup(trigger)
      if (group) {
        const seen = groups.get(id) ?? new Set<string>()
        if (seen.has(group)) continue
        seen.add(group); groups.set(id, seen)
      }
      const counts = inputs.get(id) ?? { connected: 0, active: 0 }
      counts.connected++
      if (states[index]?.active) counts.active++
      inputs.set(id, counts)
    }
  }
  return inputs
}

/** No connections means off before reversal. XOR means exactly one active input. */
export function switchTargetActive(target: SwitchSettings & { id?: string }, inputs: ReadonlyMap<string, SwitchInputs>) {
  const counts = inputs.get(target.id ?? '')
  const active = !!counts?.connected && (target.switchLogic === 'and' ? counts.active === counts.connected
    : target.switchLogic === 'xor' ? counts.active === 1 : counts.active > 0)
  return target.switchReversed ? !active : active
}

/** A shared target list keeps wiring, validation and the inspector in agreement. */
export function switchedItems(level: JumpLevel) {
  return [
    ...(level.logicRelays ?? []).map((definition, index) => ({ id: definition.id, kind: 'logic-relay' as const, index, definition })),
    ...(level.mechanisms ?? []).flatMap((m, index) => m.power === 'always' ? [] : [{ id: m.id, kind: 'mechanism' as const, index, definition: m }]),
    ...(level.lighting?.lights ?? []).flatMap((l, index) => l.power === 'switched' ? [{ id: l.id, kind: 'light' as const, index, definition: l }] : []),
    ...(level.gravityPlates ?? []).flatMap<GravitySwitchItem>((definition, index) => definition.effect === 'water'
      ? (['fill', 'drain'] as const).map(waterAction => ({ id: waterControlId(definition.id, waterAction), kind: 'gravity-plate' as const, index, waterAction, definition: definition[waterAction] ?? {} }))
      : definition.power === 'always' ? [] : [{ id: definition.id, kind: 'gravity-plate' as const, index, definition }]),
    ...(level.forceFields ?? []).flatMap((definition, index) => definition.power === 'switched' ? [{ id: definition.id, kind: 'force-field' as const, index, definition }] : []),
    ...(level.wallLights ?? []).map((definition, index) => ({ id: definition.id, kind: 'wall-light' as const, index, definition })),
    ...(level.goal?.power === 'switched' && level.goal.id ? [{ id: level.goal.id, kind: 'goal' as const, index: 0, definition: level.goal }] : []),
    // A tied rope wired to let go of one anchor.
    ...level.climbables.ropes.flatMap((rope, index) => rope.end && rope.release ? [{ id: rope.release.id, kind: 'rope' as const, index, definition: rope.release as SwitchSettings & { id: string } }] : []),
    // Switched doors and bulkheads open while their wiring is on.
    ...(level.courseDoors ?? []).flatMap((definition, index) => definition.power === 'switched' ? [{ id: definition.id, kind: 'course-door' as const, index, definition: definition as SwitchSettings & { id: string } }] : []),
    ...(level.bulkheads ?? []).flatMap((definition, index) => definition.power === 'switched' ? [{ id: definition.id, kind: 'bulkhead' as const, index, definition: definition as SwitchSettings & { id: string } }] : []),
  ]
}

export function switchItemLabel(level: JumpLevel, item: ReturnType<typeof switchedItems>[number], doorName?: DoorName) {
  const label = objectLabel(level, item, doorName)
  return 'waterAction' in item ? `${label} · ${item.waterAction === 'fill' ? 'Fill' : 'Drain'}` : label
}

/** Logic nodes always relay; physical items opt in. */
export const isSwitchRelay = (item: { kind: string; definition: SwitchSettings }) => item.kind === 'logic-relay' || !!item.definition.relay

/**
 * A gate's shut contact as a switch source. Its outputs are the gate's `shutTargets` (an empty
 * list is saved by omission); it shows wires with the gate's own wall-wiring settings.
 */
export function gateShutContact(gate: Mechanism): SwitchSettings & { id: string } {
  return {
    get id() { return gate.id },
    get targets() { return gate.shutTargets },
    set targets(targets: string[] | undefined) { if (targets?.length) gate.shutTargets = [...targets]; else delete gate.shutTargets },
    get showWires() { return gate.showWires }, get wireHeight() { return gate.wireHeight }, get wireTerminal() { return gate.wireTerminal },
  }
}
/**
 * A mark of a two-mark level gauge as a switch source: its outputs are the mark's `targets`, and
 * it shows wires with the gauge's own wall-wiring settings.
 */
export function gaugeMarkContact(gauge: TwoMarkGauge, mark: 'low' | 'high'): SwitchSettings & { id: string } {
  return {
    get id() { return gauge.id },
    get targets() { return gauge[mark].targets },
    set targets(targets: string[] | undefined) { gauge[mark].targets = [...targets ?? []] },
    get showWires() { return gauge.showWires }, get wireHeight() { return gauge.wireHeight }, get wireTerminal() { return gauge.wireTerminal },
  }
}
type GaugeSource = { kind: 'level-gauge'; index: number; definition: SingleMarkGauge }
  | { kind: 'level-gauge-low'; index: number; definition: SwitchSettings & { id: string } }
  | { kind: 'level-gauge-high'; index: number; definition: SwitchSettings & { id: string } }
/** A one-mark gauge is one source; a two-mark gauge is two, one per mark. */
function gaugeSources(level: JumpLevel): GaugeSource[] {
  return (level.levelGauges ?? []).flatMap((definition, index): GaugeSource[] => definition.low === undefined ? [{ kind: 'level-gauge', index, definition }]
    : [{ kind: 'level-gauge-low', index, definition: gaugeMarkContact(definition, 'low') }, { kind: 'level-gauge-high', index, definition: gaugeMarkContact(definition, 'high') }])
}
/** Whether any gate in the level has a wired shut contact. */
export const hasGateShutContacts = (level: Pick<JumpLevel, 'mechanisms'>) => !!level.mechanisms?.some(m => m.kind === 'gate' && m.shutTargets?.length)
/** A source's reference in messages: a gate's shut contact and a gauge's marks are named after their item. */
export function switchSourceReference(level: JumpLevel, source: { kind: SwitchSourceKind; index: number }) {
  if (source.kind === 'gate-shut') return `the shut contact of ${objectReference(level, 'mechanism', source.index)}`
  if (source.kind === 'level-gauge-low' || source.kind === 'level-gauge-high')
    return `the ${source.kind === 'level-gauge-low' ? 'low' : 'high'} mark of ${objectReference(level, 'level-gauge', source.index)}`
  return objectReference(level, source.kind, source.index)
}
export type SwitchSourceKind = ReturnType<typeof switchSources>[number]['kind']

/** Both wiring directions in the inspector edit these same source definitions. */
export function switchSources(level: JumpLevel) {
  return [...(level.triggers ?? []).map((definition, index) => ({ kind: 'trigger' as const, index, definition })),
    ...(level.floatSwitches ?? []).map((definition, index) => ({ kind: 'float-switch' as const, index, definition })),
    ...gaugeSources(level),
    ...(level.gradeGates ?? []).map((definition, index) => ({ kind: 'grade-gate' as const, index, definition })),
    // A level door switches its targets once its course is passed; a bulkhead, once the area beyond is complete.
    ...(level.courseDoors ?? []).map((definition, index) => ({ kind: 'course-door' as const, index, definition })),
    ...(level.bulkheads ?? []).map((definition, index) => ({ kind: 'bulkhead' as const, index, definition })),
    // Every gate has a shut contact, wired or not, so either end of a connection can wire it.
    ...(level.mechanisms ?? []).flatMap((gate, index) => gate.kind === 'gate' ? [{ kind: 'gate-shut' as const, index, definition: gateShutContact(gate) }] : []),
    ...switchedItems(level).filter(isSwitchRelay)]
}

/** Include inactive and disconnected devices so wall positions survive power edits. */
export function wallWiringItems(level: JumpLevel) {
  return [
    ...(level.triggers ?? []).map((definition, index) => ({ kind: 'trigger' as const, index, definition })),
    ...(level.floatSwitches ?? []).map((definition, index) => ({ kind: 'float-switch' as const, index, definition })),
    ...(level.levelGauges ?? []).map((definition, index) => ({ kind: 'level-gauge' as const, index, definition })),
    ...(level.mechanisms ?? []).map((definition, index) => ({ kind: 'mechanism' as const, index, definition })),
    ...(level.lighting?.lights ?? []).map((definition, index) => ({ kind: 'light' as const, index, definition })),
    ...(level.wallLights ?? []).map((definition, index) => ({ kind: 'wall-light' as const, index, definition })),
    ...(level.logicRelays ?? []).map((definition, index) => ({ kind: 'logic-relay' as const, index, definition })),
    ...(level.gravityPlates ?? []).map((definition, index) => ({ kind: 'gravity-plate' as const, index, definition })),
    ...(level.forceFields ?? []).map((definition, index) => ({ kind: 'force-field' as const, index, definition })),
    ...(level.goal ? [{ kind: 'goal' as const, index: 0, definition: level.goal }] : []),
  ]
}

/**
 * Settle a whole relay chain before mechanisms, exit and lights read the result.
 * In a facility area, `records` supply the save: a level door is on once its
 * course is passed, a bulkhead once the area beyond is complete, and grade
 * averages read the best grades. Without records, all of them are off.
 * `floats` and `gauges` are the float switch and level gauge contacts, by index (a two-mark
 * gauge's low contact is `active`, its high contact `highActive`); `shut` holds
 * gate shut contacts by mechanism index. All are physical sensors read before switches resolve,
 * so a gate's shut contact may feed logic that commands the same gate.
 */
export function resolveSwitchStates(level: JumpLevel, triggers: readonly { active: boolean }[], floats: readonly { active: boolean }[] = [], records: FacilityRecords = NO_RECORDS,
  gauges: readonly { active: boolean; highActive?: boolean }[] = [], shut: readonly { active: boolean }[] = []) {
  const grade = records.grade
  const items = switchedItems(level), byId = new Map(items.map(item => [item.id, item]))
  const inputs = collectSwitchInputs(level.triggers, triggers)
  const feed = (targets: readonly string[], active: boolean) => {
    for (const id of targets) {
      const counts = inputs.get(id) ?? { connected: 0, active: 0 }
      counts.connected++; if (active) counts.active++
      inputs.set(id, counts)
    }
  }
  for (const [i, source] of (level.floatSwitches ?? []).entries()) feed(source.targets, !!floats[i]?.active)
  for (const [i, source] of (level.levelGauges ?? []).entries()) {
    if (source.low === undefined) feed(source.targets, !!gauges[i]?.active)
    else { feed(source.low.targets, !!gauges[i]?.active); feed(source.high.targets, !!gauges[i]?.highActive) }
  }
  for (const [i, gate] of (level.mechanisms ?? []).entries()) if (gate.kind === 'gate' && gate.shutTargets) feed(gate.shutTargets, !!shut[i]?.active)
  for (const door of level.courseDoors ?? []) feed(door.targets ?? [], coursePassed(grade(door.course)))
  for (const bulkhead of level.bulkheads ?? []) feed(bulkhead.targets ?? [], !!bulkhead.to && records.complete(bulkhead.to))
  for (const gate of level.gradeGates ?? []) feed(gate.targets ?? [], gradeGateActive(gate, level.courseDoors ?? [], grade))
  const pending = new Map(items.map(item => [item.id, 0]))
  for (const item of items) if (isSwitchRelay(item)) for (const id of item.definition.targets ?? []) {
    if (byId.has(id)) pending.set(id, pending.get(id)! + 1)
  }
  const ready = items.filter(item => pending.get(item.id) === 0), states = new Map<string, boolean>()
  for (let index = 0; index < ready.length; index++) {
    const item = ready[index], active = switchTargetActive({ ...item.definition, id: item.id }, inputs)
    states.set(item.id, active)
    if (!isSwitchRelay(item)) continue
    for (const id of item.definition.targets ?? []) {
      if (!byId.has(id)) continue
      const counts = inputs.get(id) ?? { connected: 0, active: 0 }
      counts.connected++; if (active) counts.active++
      inputs.set(id, counts)
      const remaining = pending.get(id)! - 1
      pending.set(id, remaining)
      if (remaining === 0) ready.push(byId.get(id)!)
    }
  }
  // Invalid wiring remains editable in previews. Validation blocks saving/play;
  // nodes in a feedback loop and their dependents stay off until it is repaired.
  return states
}

export function switchWiringProblems(level: JumpLevel, validateTriggers = true): string[] {
  const items = switchedItems(level), byId = new Map(items.map(item => [item.id, item])), issues: string[] = []
  for (const item of wallWiringItems(level)) {
    const p = item.definition.wireTerminal
    if (p && (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 4 || p.x > level.width - 4 || p.y < 4 || p.y > (level.floor ?? level.height ?? 1020) - 4))
      issues.push(`Keep the wall terminal for ${objectReference(level, item.kind, item.index)} inside the level.`)
  }
  for (const source of switchSources(level)) if ((validateTriggers || source.kind !== 'trigger') && switchTargets(source.definition).some(id => !byId.has(id))) {
    issues.push(`Connect ${switchSourceReference(level, source)} only to existing switched items.`)
  }
  const doorIds = new Set((level.courseDoors ?? []).map(door => door.id))
  for (const [i, gate] of (level.gradeGates ?? []).entries()) if (gate.doors.some(id => !doorIds.has(id))) issues.push(`Average only level doors in this area with ${objectReference(level, 'grade-gate', i)}.`)
  const definitions = [...(level.logicRelays ?? []).map((definition, index) => ({ definition, kind: 'logic-relay' as const, index })),
    ...(level.mechanisms ?? []).map((definition, index) => ({ definition, kind: 'mechanism' as const, index })),
    ...(level.lighting?.lights ?? []).map((definition, index) => ({ definition, kind: 'light' as const, index })),
    ...(level.forceFields ?? []).map((definition, index) => ({ definition, kind: 'force-field' as const, index })),
    ...(level.gravityPlates ?? []).flatMap((definition, index) => definition.effect === 'water' ? [] : [{ definition, kind: 'gravity-plate' as const, index }]),
    ...(level.wallLights ?? []).map((definition, index) => ({ definition, kind: 'wall-light' as const, index })),
    ...(level.goal ? [{ definition: level.goal, kind: 'goal' as const, index: 0 }] : [])]
  for (const item of definitions) {
    if (item.definition.relay && !byId.has(item.definition.id ?? '')) issues.push(`Set ${objectReference(level, item.kind, item.index)} to Switched before enabling Relay.`)
    if (item.definition.targets?.length && !isSwitchRelay(item)) issues.push(`Enable Relay on ${objectReference(level, item.kind, item.index)} before connecting its outputs.`)
  }
  const visited = new Set<string>(), visiting = new Set<string>(), path: typeof items = []
  function visit(item: typeof items[number]): string | null {
    if (visiting.has(item.id)) {
      const loop = [...path.slice(path.findIndex(node => node.id === item.id)), item]
      return `Relay wiring loop: ${loop.map(node => objectReference(level, node.kind, node.index)).join(' → ')}. Remove a connection to break the loop.`
    }
    if (visited.has(item.id)) return null
    visiting.add(item.id); path.push(item)
    if (isSwitchRelay(item)) for (const id of item.definition.targets ?? []) {
      const target = byId.get(id), issue = target ? visit(target) : null
      if (issue) return issue
    }
    path.pop(); visiting.delete(item.id); visited.add(item.id)
    return null
  }
  for (const item of items) {
    const issue = visit(item)
    if (issue) { issues.push(issue); break }
  }
  return issues
}

/** Called only on an editor copy, after deleting an item or changing its power. */
export function removeSwitchTarget(level: JumpLevel, id: string) {
  for (const item of [...level.triggers ?? [], ...level.floatSwitches ?? [], ...level.levelGauges ?? [], ...level.logicRelays ?? [], ...level.mechanisms ?? [], ...level.lighting?.lights ?? [], ...level.wallLights ?? [], ...level.gravityPlates ?? [], ...level.forceFields ?? [], ...level.gradeGates ?? [], ...(level.goal ? [level.goal] : [])]) {
    if (item.targets) item.targets = item.targets.filter(target => target !== id)
    else if ('target' in item && item.target === id) item.target = ''
  }
  for (const gauge of level.levelGauges ?? []) if (gauge.low) for (const mark of [gauge.low, gauge.high]) mark.targets = mark.targets.filter(target => target !== id)
  for (const gate of level.mechanisms ?? []) if (gate.shutTargets) {
    gate.shutTargets = gate.shutTargets.filter(target => target !== id)
    if (!gate.shutTargets.length) delete gate.shutTargets
  }
  for (const door of [...level.courseDoors ?? [], ...level.bulkheads ?? []]) if (door.targets) {
    door.targets = door.targets.filter(target => target !== id)
    if (!door.targets.length) delete door.targets
  }
}
