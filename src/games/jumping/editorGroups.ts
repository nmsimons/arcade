import type { Selection } from './editor.ts'
import type { JumpLevel } from './level.ts'
import { copyLevel, newLevelId } from './levelBasics.ts'
import { itemDefinition } from './objectLabels.ts'

import { groupMemberKey as key } from './editorGroupSchema.ts'
import type { EditorGroup } from './editorGroupSchema.ts'
export type { EditorGroup } from './editorGroupSchema.ts'
export { parseEditorGroups } from './editorGroupSchema.ts'

export function expandEditorGroups(level: JumpLevel, selections: readonly Selection[]): Selection[] {
  const members = new Map((level.editorGroups ?? []).flatMap(group => group.members.map(s => [key(s), group.members] as const)))
  const unique = new Map<string, Selection>()
  for (const selection of selections) for (const s of members.get(key(selection)) ?? [selection]) unique.set(key(s), s)
  return [...unique.values()]
}

export function selectedEditorGroup(level: JumpLevel, selections: readonly Selection[]): EditorGroup | undefined {
  const selected = new Set(selections.map(key))
  return level.editorGroups?.find(g => g.members.length === selected.size && g.members.every(s => selected.has(key(s))))
}

export function groupSelections(level: JumpLevel, selections: readonly Selection[]): JumpLevel {
  const members = expandEditorGroups(level, selections).filter(s => itemDefinition(level, s))
  if (members.length < 2 || selectedEditorGroup(level, members)) return level
  const next = ungroupSelections(level, members), grouped = next === level ? copyLevel(level) : next
  const groups = grouped.editorGroups ??= []
  groups.push({ id: newLevelId(), members: structuredClone(members) })
  return grouped
}

export function ungroupSelections(level: JumpLevel, selections: readonly Selection[]): JumpLevel {
  const selected = new Set(selections.map(key)), groups = level.editorGroups ?? []
  const kept = groups.filter(g => !g.members.some(s => selected.has(key(s))))
  if (kept.length === groups.length) return level
  const next = copyLevel(level)
  if (kept.length) next.editorGroups = structuredClone(kept); else delete next.editorGroups
  return next
}

/** Keep editor references attached to their objects when collections change. */
export function remapEditorGroups(level: JumpLevel, remap: (member: Selection) => Selection[]) {
  if (!level.editorGroups) return
  level.editorGroups = level.editorGroups.map(g => ({ ...g, members: g.members.flatMap(remap) }))
    .filter(g => g.members.length >= 2)
  if (!level.editorGroups.length) delete level.editorGroups
}

/** Deletions compact an object's collection; retain the identity of later members. */
export function removeEditorGroupMember(level: JumpLevel, removed: Selection) {
  remapEditorGroups(level, s => s.kind !== removed.kind ? [s] : s.index === removed.index ? []
    : [{ ...s, index: s.index > removed.index ? s.index - 1 : s.index }])
}
