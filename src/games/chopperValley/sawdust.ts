import type { Cell } from './geometry.ts'
import type { Booking, Day } from './daybook.ts'
import { draw } from './summerCalendar.ts'
import { heaps } from './lumber.ts'

// Two sawdust heaps stand north of the log rows, even on a quiet day.
// The fire watch, the drawing and the pilot's footing use the same tops.
export { heaps }
const radius = 3.35, crown = .67, height = 1.65, aspect = .83

export function smokeSource(day: Day) {
  return heaps[draw(day.morning.season!.seed, day.morning.number, 74, heaps.length)]
}

export function millWatch(day: Day) {
  return day.shift && day.morning.season && (day.morning.number === 7 || day.morning.number === 54)
    ? day.jobs.find(j => j.terms?.pass === 'smoke') : undefined
}

// A successful mark opens the valve. A restored, completed job from
// before the response was timed has already put out the fire.
export function watchTime(job: Booking, now: number) {
  return !job.visits ? 0 : job.smokeMarked === undefined ? Infinity : Math.max(0, now - job.smokeMarked)
}

export const waterTravel = .75
export const waterOn = .64
export const waterOff = 8.7
export const sweep = (time: number) => .68 * Math.sin(time * 1.74)

export function savedTin(day: Day) {
  const stage = day.shift?.cabin?.stage
  return stage === 'offered' || stage === 'key' || stage === 'home'
}

export function watchStation(day: Day, id: string) {
  if ((id !== 'ray' && id !== 'ruth') || (id === 'ruth' && day.morning.number !== 54) || !millWatch(day)) return
  const east = smokeSource(day) === heaps[0]
  return id === 'ray' ? east ? 'eastHose' : 'westHose' : east ? 'eastValve' : 'westValve'
}

export function sawdustHeight(x: number, y: number) {
  const p = heaps[x > -27 ? 0 : 1]
  const r = Math.hypot(x - p.x, (y - p.y) / aspect)
  return height * Math.min(1, Math.max(0, (radius - r) / (radius - crown)))
}

export function sawdust(cell: Cell) {
  for (const { x, y } of heaps) {
    const m = cell(x, y)
    m.material = 8
    m.cone(x, y, -.02, radius + .05, 2.4, .6, 0xae7040, 12, aspect)
    m.cone(x, y, .58, 2.4, crown, height - .58, 0xe9a556, 12, aspect)
    // Shavings have spilled off the bottom of each heap.
    for (let i = 0; i < 21; i++) {
      const angle = i * 2.4, r = radius + .58 * Math.sin(i * 1.39) ** 2
      m.sheet(x + Math.cos(angle) * r - .11, y + Math.sin(angle) * r * aspect, .021, .22, .11, i % 2 ? 0xe4a151 : 0xbd7941)
    }
  }
}
