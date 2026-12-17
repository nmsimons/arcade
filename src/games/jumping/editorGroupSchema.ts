import type { Selection } from './editor.ts'
import type { JumpLevel } from './level.ts'
import { itemDefinition } from './objectLabels.ts'

/** Flat, editor-only groups. Object references follow their collection indices. */
export interface EditorGroup { id: string; members: Selection[] }
export const groupMemberKey = (s: Selection) => `${s.kind}:${s.index}`
const kinds = new Set<Selection['kind']>(['back-wall', 'platform', 'rope', 'ladder', 'entrance', 'checkpoint', 'goal', 'prop', 'robot',
  'mechanism', 'trigger', 'timer', 'text', 'pickup', 'light', 'wall-light', 'logic-relay', 'float-switch', 'level-gauge', 'gravity-plate', 'force-field'])

export function parseEditorGroups(value: unknown, level: JumpLevel): EditorGroup[] {
  const fail = (): never => { throw new Error('Invalid editor groups. Each group needs at least two existing objects, and an object can belong to only one group.') }
  if (!Array.isArray(value) || value.length > 512) return fail()
  const ids = new Set<string>(), used = new Set<string>()
  return value.map(raw => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.trim() || raw.id.length > 100
      || ids.has(raw.id) || !Array.isArray(raw.members) || raw.members.length < 2 || raw.members.length > 1000) return fail()
    ids.add(raw.id)
    const members = raw.members.map((s: unknown): Selection => {
      if (!s || typeof s !== 'object' || !('kind' in s) || !('index' in s) || !kinds.has(s.kind as Selection['kind'])
        || !Number.isInteger(s.index) || (s.index as number) < 0) return fail()
      const member = { kind: s.kind, index: s.index } as Selection
      if (((member.kind === 'entrance' || member.kind === 'goal') && member.index !== 0)
        || !itemDefinition(level, member) || used.has(groupMemberKey(member))) return fail()
      used.add(groupMemberKey(member)); return member
    })
    return { id: raw.id, members }
  })
}
