// node scripts/review-blackwood-camera.mjs
// Fly identical routes at each pace, accepting from the pad or on arrival.
// Include a cold start and safe return after both the pair and the third shot.
import assert from 'node:assert/strict'
import { referenceLeg } from './blackwood-reference-flight.mjs'
import { hoverBlocker, neutral } from '../src/games/chopperValley/flight.ts'
import { firstMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'
import { newSummer } from '../src/games/chopperValley/season.ts'
import { checkBoard, fuelBill, money, service, serviceBase } from '../src/games/chopperValley/daybook.ts'
import { closing, patience, startOrder } from '../src/games/chopperValley/extraWork.ts'
import { selectJob } from '../src/games/chopperValley/jobs.ts'
import { briefs, cameraDrop, subjects, timberBrief } from '../src/games/chopperValley/aerial.ts'

function flight(index, steady, count, acceptAt) {
  const number = index === timberBrief ? 40 : index === 0 ? 3 : 10
  const f = startDay({ ...firstMorning(), number, season: newSummer(7) })
  f.time = 4
  const { day } = f
  const book = day.shift.orders
  const waiting = number === 3 ? day.jobs[0] : undefined
  if (waiting || index === timberBrief) assert.equal(book.camera.brief, index)
  else book.camera.brief = index
  const { shots, title } = briefs[index]
  checkBoard(day, f.time)
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  f.rooms.resume(f, 0)
  if (waiting) {
    assert.equal(waiting.id, 'tour')
    assert.ok(selectJob(f, 0))
  }
  const departure = f.time
  function accept() {
    assert.equal(f.grounded, acceptAt !== 'subject')
    assert.equal(book.ticks, 0)
    assert.ok(startOrder(f, 'photos', true))
    if (waiting) assert.equal(day.slot, 'B')
    return f.time
  }
  let accepted = acceptAt === 'pad' ? accept() : undefined

  function hold(ticks, input) {
    for (let i = 0; i < ticks; i++) stepDay(f, { ...neutral(), ...input }, 0)
  }
  hold(88, { power: true })
  hold(99)
  hold(6, { power: true })
  hold(110)
  assert.equal(f.engine.stage, 'running', title)
  if (acceptAt === 'running') accepted = accept()

  function to(mark, camera) {
    const dam = subjects.dam
    if ((f.x < dam.x - 30 && mark.x > dam.x + 30) || (mark.x < dam.x - 30 && f.x > dam.x + 30))
      referenceLeg(f, dam, true, steady, dam.z + dam.height)
    referenceLeg(f, mark, camera, steady, camera ? mark.z + mark.height + cameraDrop : undefined)
  }

  let approach, pair, third
  for (const [i, id] of shots.slice(0, count).entries()) {
    const start = f.time
    if (i === 2) assert.ok(startOrder(f, 'angle', true))
    const target = subjects[id]
    to(target, true)
    if (!i) {
      approach = f.time - departure
      if (acceptAt === 'subject') accepted = accept()
    }
    assert.ok(!hoverBlocker(f), id + ' · ' + hoverBlocker(f))
    hold(1, { toggleHover: true })
    hold(1, { camera: true })
    hold(45, { forward: -1 })
    hold(146)
    assert.equal(book.prints[i]?.id, id)
    // Count through each actual exposure. The book stops at closing,
    // even though the pilot can finish a shot after the window ends.
    if (i === 1) pair = book.prints[i].at - accepted
    if (i === 2) third = pair + book.prints[i].at - start
    hold(1, { toggleHover: true })
  }
  const duration = third ?? pair
  assert.equal(book.ticks, Math.min(closing * 60, Math.round(duration * 60)))
  const discount = waiting?.discount ?? 0
  if (waiting) {
    assert.equal(day.selected, 0)
    assert.equal(day.slot, 'A')
    assert.equal(discount, book.ticks >= patience * 60 ? 4800 : 0)
  }
  to({ ...day.morning.aircraft, name: 'Riverside' }, false)
  hold(80, { collectiveTarget: 0 })
  hold(420, { power: true })
  hold(3)
  assert.ok(f.softLanding && f.grounded && !f.crash)
  assert.equal(book.prints.length, count)
  assert.equal(book.receipts.length, count - 1)
  assert.ok(!day.record.total && !day.repairs?.total)
  // The pump only charges at refuelling time. Price a full replacement
  // fill so the margin includes the return leg on every itinerary.
  const used = day.morning.aircraft.fuel - f.engine.fuel
  assert.ok(used > 0 && f.engine.fuel > 0)
  const net = day.earnings - fuelBill({ ...day, litres: used }) - service(day) + serviceBase
  return { route: title, flight: steady ? 'steady' : 'quick', acceptAt, approach: Math.ceil(approach),
    pair: Math.ceil(pair), third: third ? Math.ceil(third) : '—', scores: book.prints.map(p => p.score).join(' · '),
    costs: money(day.earnings - net), discount: money(discount), gain: money(net - discount) }
}
const results = []
for (let i = 0; i < briefs.length; i++) {
  for (const steady of [true, false]) {
    try {
      for (const count of [2, 3]) {
        const base = flight(i, steady, count, 'pad')
        const near = flight(i, steady, count, 'subject')
        results.push(base, near)
        assert.equal(near.costs, base.costs)
        assert.equal(near.scores, base.scores)
        assert.ok(Math.abs(base.pair - near.pair - base.approach) <= 1)
        if (!i && count === 3) {
          assert.equal(base.discount, money(4800))
          assert.equal(near.discount, money(0))
        }
      }
      if (!i && !steady) results.push(flight(i, steady, 3, 'running'))
    } catch (error) {
      console.error(briefs[i].title, { steady }, error.message)
      process.exitCode = 1
    }
  }
}
console.table(results)
