// Ground controls shared by the depot drive and after-hours rescues.
import assert from 'node:assert/strict'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { stepDay } from '../src/games/chopperValley/workingDay.ts'

export function tick(f, walk = {}, interact = false, input = {}) {
  stepDay(f, { ...neutral(), walk: { x: 0, y: 0, ...walk }, interact, ...input }, 0)
}

export function wait(f, ticks) {
  for (let i = 0; i < ticks; i++) tick(f)
}

export function use(f, ticks = 190) {
  tick(f, {}, true)
  wait(f, ticks)
}

export function hike(f, route, pace = .92) {
  const p = f.pilot
  for (const [x, y] of route) {
    for (let i = 0; ; i++) {
      const dx = x - p.x, dy = y - p.y, distance = Math.hypot(dx, dy)
      if (distance < .24) break
      assert.ok(i < (f.carry ? 2000 : 1100), 'Blocked walking to ' + [x, y] + ' from ' + [p.x, p.y])
      const scale = Math.min(pace, distance * 1.6) / distance
      tick(f, { x: dx * scale, y: dy * scale })
    }
  }
}
