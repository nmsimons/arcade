import type { Story } from './schema.ts'
import { dayMissions } from './schema.ts'
import { afterWork, requestFor, type Memories } from './runtime.ts'

export function receipts(book: Story, day: number, paid: string[]) {
  let memory: Memories = {}
  for (const job of paid) memory = afterWork(memory, day, book.missions[job].client, job)
  return memory
}

// Dispatch only simulates jobs. A personal visit still has to happen
// in the valley, so never assume one when comparing two schedules.
export function laterChanges(book: Story, day: number, paid: string[]) {
  const changes = []
  const memories = receipts(book, day, paid)
  for (let i = day; i < book.days.length; i++) {
    for (const target of dayMissions(book.days[i])) {
      const mission = book.missions[target]
      const match = mission.briefs?.slice().reverse().find(b => !b.visit && paid.includes(b.after))
      if (!match) continue
      const job = match.after
      const without = receipts(book, day, paid.filter(k => k !== job))
      const line = requestFor(book, i + 1, target, memories)
      const prior = requestFor(book, i + 1, target, without)
      if (line !== prior)
        changes.push({ id: target + '-' + (i + 1), day: i + 1, target, job, memories, without, line, prior })
    }
  }
  return changes
}
