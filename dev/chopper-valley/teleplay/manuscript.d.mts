export type Scene = {
  id: string
  day: string
  title: string
  mission: string
  beats: { source?: string; original?: { cue: string } }[]
}
export function manuscript(main: string[], other: string): { scenes: Map<string, Scene> }
export function speaker(cue: string): string
export function dayLabel(day: string): string
