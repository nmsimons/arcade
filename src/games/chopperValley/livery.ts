import type { Booking, Day } from './daybook.ts'

// Dispatch's helicopter and the pilot's own SUV both start the summer
// looking tired. Bo restores either one in rescue orange. Customers pay a
// little more to be served by a tidy machine, and more again for the pair.
export type Machine = 'helicopter' | 'truck'
export const tidyRate = 0.1
export const matchedRate = 0.15

// Outside the summer there is no workshop, so both machines are fresh.
export const restored = (day: Pick<Day, 'morning'> | undefined, machine: Machine) =>
  !day?.morning.season || !!day.morning.season.extras?.[machine]

export function liveryBonus(day: Pick<Day, 'morning'>, job: Pick<Booking, 'transport'>, cents: number) {
  if (!day.morning.season) return 0
  const matched = restored(day, 'helicopter') && restored(day, 'truck')
  const tidy = restored(day, job.transport === 'truck' ? 'truck' : 'helicopter')
  return Math.round(cents * (matched ? matchedRate : tidy ? tidyRate : 0) / 100) * 100
}
