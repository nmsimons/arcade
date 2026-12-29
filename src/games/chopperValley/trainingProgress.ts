import { valleyProgress } from './progress.ts'
// The title needs the pilot's logbook before the airfield or its course markers load.
export const lessons = [
  { id: 'start', name: 'Cold start', brief: 'Start the turbine and engage the governor.' },
  { id: 'hover', name: 'Light on the skids', brief: 'Hold steady over Alpha for two seconds.' },
  { id: 'taxi', name: 'Hover taxi', brief: 'Follow the yellow line low and slow to Bravo.' },
  { id: 'turn', name: 'Side step', brief: 'Slide across to Charlie, turn east and land.' },
  { id: 'circuit', name: 'Around the field', brief: 'Fly a timed lap through four markers.' },
  { id: 'check', name: 'Check ride', brief: 'Land on the high deck, return and shut down.' },
] as const
export const gymDrills = {
  tower: { id: 'start-line', brief: 'Vault the wagon and climb the rescue tower.', name: 'Start line' },
  wall: { id: 'wall', brief: 'Take any line of holds to the top.', name: 'Climbing wall' },
  ropes: { id: 'ropes', brief: 'Catch both ropes and land on the far deck.', name: 'Swing course' },
  ridge: { id: 'ridge', brief: 'Sprint up the steep side to the crest.', name: 'Scramble ridge' },
}
export const drills = Object.values(gymDrills)
export const free = {
  id: 'free',
  name: 'Free practice',
  brief: 'Fly or explore the airfield without coaching.',
}
export const activities = [...lessons, ...drills, free]
export type RecordBook = {
  completed: string[]
  current: string
  leg: number
  records: Record<string, number>
}
export type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>
export const logbookKey = 'chopper-valley:flight-school:v1'
export function qualified(book: RecordBook) {
  return lessons.every((l) => book.completed.includes(l.id))
}

export function readLogbook(storage?: StorageAccess): RecordBook {
  try {
    const b = JSON.parse((storage ?? valleyProgress()).getItem(logbookKey) ?? 'null')
    if (Array.isArray(b?.completed) && lessons.some((l) => l.id === b.current)) {
      const records: Record<string, number> = {}
      for (const { id } of [lessons[4], ...drills]) {
        const time = b.records?.[id]
        if (Number.isFinite(time) && time > 0) records[id] = time
      }
      return {
        completed: activities.filter((l) => l !== free && b.completed.includes(l.id)).map((l) => l.id),
        current: b.current,
        leg: Number.isInteger(b.leg) && b.leg >= 0 ? b.leg : 0,
        records,
      }
    }
  } catch {
    /* The course also works with storage disabled. */
  }
  return { completed: [], current: 'start', leg: 0, records: {} }
}
