import type { NamedObject } from './objectNames.ts'

/**
 * A door painted into the back wall that never opens: art for sealed, jammed,
 * boarded-up and caved-in passages. It has no collision and is never entered.
 */
export type WallDoorCondition = 'sealed' | 'jammed' | 'boarded' | 'caved-in'
export const WALL_DOOR_CONDITIONS: readonly WallDoorCondition[] = ['sealed', 'jammed', 'boarded', 'caved-in']
export const WALL_DOOR_LABELS: Record<WallDoorCondition, string> = { sealed: 'Sealed', jammed: 'Jammed', boarded: 'Boarded up', 'caved-in': 'Caved in' }
export interface WallDoor extends NamedObject { x: number; y: number; condition: WallDoorCondition; frame?: 'bulkhead'; flipX?: boolean }
export const MAX_WALL_DOORS = 40
