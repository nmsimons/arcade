// node scripts/review-blackwood-service.mjs
// Start in bed. No repositioning, bypassed doors or inventory edits.
import assert from 'node:assert/strict'
import { tick, wait, use, hike } from './blackwood-reference-walk.mjs'
import { clamp } from '../src/games/chopperValley/flight.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'
import { newSummer, seasonLength } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { bagAction } from '../src/games/chopperValley/supplies.ts'
import { truckStep } from '../src/games/chopperValley/pickup.ts'
import { track } from '../src/games/chopperValley/roadSurvey.ts'
import { handToBo } from '../src/games/chopperValley/maintenance.ts'
import { available } from '../src/games/chopperValley/conversation.ts'

function drive(f, route) {
  const d = f.truck
  const door = truckStep(d, -1)
  hike(f, [[door.x, door.y]])
  use(f, 260)
  assert.equal(f.pilot.mode, 'driving')
  assert.ok(!d.shotgun)
  const [endX, endY] = route.at(-1)
  let index = 0
  for (let i = 0; ; i++) {
    const remaining = Math.hypot(endX - d.x, endY - d.y)
    if (remaining < .47 && index === route.length - 1) break
    assert.ok(i < 7300, 'Blocked driving to ' + route[index] + ' near ' + [d.x, d.y])
    // Follow the left lane, looking farther ahead at cruising speed.
    const look = Math.max(3.9, 2 + d.speed * .49)
    while (index + 1 < route.length && Math.hypot(route[index][0] - d.x, route[index][1] - d.y) < look) index++
    const [x, y] = route[index], dx = x - d.x, dy = y - d.y
    const curve = 2 * (dy * d.c - dx * d.s) / (dx * dx + dy * dy)
    const across = clamp(curve / Math.min(.27, 8.4 / Math.max(1, d.speed * d.speed)), -1, 1)
    const top = d.y > 530 || d.y < 34 ? 5.3 : d.y > 513 || d.y < 44 ? 9.2 : 13.5
    const cap = Math.min(top, Math.sqrt(6.2 / Math.max(.002, Math.abs(curve))), Math.sqrt(remaining * 5))
    tick(f, { across, throttle: clamp((cap - d.speed) * .74 + .14, -1, 1) })
  }
  for (let n = 0; n < 48; n++) tick(f, { drop: true })
  use(f, 260)
  assert.equal(f.pilot.mode, 'walking')
}

function service(number) {
  const season = newSummer(7)
  if (number > seasonLength) Object.assign(season, { owing: 0, owned: seasonLength })
  season.plan = summerPlan(season, number)
  const f = startDay({ ...firstMorning(), number, season })
  const { truck: d, kit, day } = f
  const tailgate = () => [d.x - 2.9 * d.c, d.y - 2.9 * d.s]
  const part = day.shift.service
  const bo = f.staff.find(a => a.profile.id === 'bo')
  const highway = Array.from({ length: 129 }, (_, i) => i * 4 + 18)
  wait(f, 165)
  hike(f, [[-27, 23], [-27, 17], [-17, 14], [-9, 9], [3, 8], [6, 6]])
  drive(f, [[17, 8.7], [21, 10], [23, 13], ...highway.map(y => [track(y) - 1.35, y]),
    [30.5, 574], [33, 584], [38, 587], [43, 586], [45, 582]])
  const counter = [[49, 582], [51, 580], [51.93, 574], [51.93, 566], [55.76, 566], [55.76, 569.4]]
  hike(f, counter)
  assert.equal(f.rooms.name, 'Freight depot')
  assert.equal(bagAction(f), 'pick')
  use(f)
  assert.equal(kit.place, 'hands')
  hike(f, [...counter.reverse(), tailgate()])
  assert.equal(bagAction(f), 'pack')
  use(f)
  assert.equal(kit.place, 'truck')
  hike(f, [[d.x - 2.5, d.y + 2.5]])
  drive(f, [[44, 575], [43, 567], [40, 558], [36, 552], ...highway.reverse().map(y => [track(y) + 1.35, y]),
    [25, 14], [22, 10], [17, 8.6], [11, 8.6]])
  hike(f, [[d.x + 2.5, d.y + 2.5], tailgate()])
  assert.equal(bagAction(f), 'take')
  use(f)
  assert.equal(kit.place, 'hands')
  hike(f, [[d.x + 2.5, d.y + 2.6], [7, 10.8], [4, 6], [3.25, 2.5]])
  assert.ok(handToBo(f))
  use(f)
  assert.equal(part.stage, 'fitting')
  assert.equal(available(f, bo), undefined)
  wait(f, 260)
  assert.equal(part.stage, 'ready')
  assert.equal(f.day.engineTicks, 0)
  return { day: number, part: part.part, seconds: Math.round(f.time), fuel: f.engine.fuel }
}

// Three parts runs during the summer and the first in seed 7's owner weeks.
console.table([14, 35, 48, 84].map(service))
