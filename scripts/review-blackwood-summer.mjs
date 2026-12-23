// node scripts/review-blackwood-summer.mjs [--fly] [--seeds=20]
// Drive real dispatch and settlement, replacing only handoffs and the
// pilot's controls. --fly uses the measured calm-air reference routes.
import assert from 'node:assert/strict'
import { acceptOffer, checkBoard, fines, settle, updateRadio, money, repairCosts } from '../src/games/chopperValley/daybook.ts'
import { newSummer, purchasePrice, seasonLength, settleSummer, statement } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { firstMorning, startDay, wakeForCall } from '../src/games/chopperValley/workingDay.ts'
import { jobSites, order } from '../src/games/chopperValley/jobs.ts'
import { serviceFor } from '../src/games/chopperValley/story/schema.ts'
import { routeMetres } from '../src/games/chopperValley/story/rates.ts'
import { closeBooking, orderPrice } from '../src/games/chopperValley/extraWork.ts'
import { referenceFlight } from './blackwood-reference-flight.mjs'

const count = Number(process.argv.find(a => a.startsWith('--seeds='))?.split('=')[1] ?? 3)
const measured = process.argv.includes('--fly')
const pads = jobSites()
const site = name => pads.find(s => s.name === name)
const routes = new Map()
function fly(names) {
  const key = names.join(' → ')
  if (routes.has(key)) return routes.get(key)
  const seconds = 62 + routeMetres(names.map(site)) / 16.5 + 10 * (names.length - 2)
  if (process.argv.includes('--routes')) console.log(key)
  const result = measured ? referenceFlight(names, true) : { ticks: Math.round(seconds * 60), litres: seconds * 11.06 / 60 }
  routes.set(key, result)
  return result
}

function simulate(seed, rack, stress, essentials) {
  let season = newSummer(seed), balance = firstMorning().balance
  let stops = 0, litres = 0, minutes = 0, paid = 0, shares = 0, lowest = balance, calls = 0
  for (let number = 1; number <= seasonLength; number++) {
    const plan = summerPlan(season, number)
    const f = startDay({ ...firstMorning(), number, balance, season: { ...season, plan } })
    const { day } = f
    checkBoard(day, 3)
    updateRadio(day, 200)
    if (day.shift.service) day.shift.service.stage = 'ready'
    let from = 'Riverside'
    function travel(to, via = []) {
      if (from === to && !via.length) return
      const result = fly([from, ...via, to])
      day.engineTicks += result.ticks
      day.litres += result.litres
      stops++
      from = to
    }
    for (const j of day.jobs) {
      if (j.closed) continue
      if (j.overnight) {
        travel('Riverside')
        assert.ok(wakeForCall(f, {}))
      }
      if (j.priority === 'outing' && (essentials || j.call)) {
        assert.ok(closeBooking(day, j, 300, 'declined'))
        continue
      }
      assert.ok(acceptOffer(day, j, 600), 'Day ' + number + ' · ' + j.id)
      const t = order(j)
      if (serviceFor(j.terms) !== 'local') {
        travel(t.from)
        travel(t.to, t.sights)
        if (t.call || t.kind === 'sling') {
          day.litres += 20.04
          day.engineTicks += 7200
        }
      }
      if (j.priority === 'rescue') calls++
      settle(day, j, t.fare, 1200, t.title)
    }
    travel('Riverside')
    assert.ok(day.finished !== null)
    if (rack && number % 6 === 0 && !plan.off) day.earnings += orderPrice.rack
    if (stress) {
      day.litres *= 1.1
      day.engineTicks *= 1.1
      if (number % 12 === 2) day.record.total = fines.road.cents
      if (number % 12 === 7) day.repairs = { total: repairCosts['Hard landing'] }
    }
    minutes += day.engineTicks / 3600
    litres += day.litres
    const payment = statement(day).suggested
    season = settleSummer(day, { payment, advance: true })
    const r = season.receipt
    balance = r.cash
    paid += r.payment
    shares += r.share
    lowest = Math.min(lowest, balance - r.tab - r.invoices)
    assert.equal(paid + shares + r.owing, purchasePrice)
    assert.equal(balance - r.tab - r.invoices + paid, firstMorning().balance + season.income - season.costs)
    if (process.argv.includes('--daily') && rack && !stress && seed === 0)
      console.log([number, plan.title, money(r.earned - r.spent), money(r.owing), money(balance)].join(' · '))
  }
  return { seed, work: essentials ? 'essentials' : stress ? 'detours & damage' : rack ? 'occasional mill' : 'regular', calls, stops,
    min: Math.round(minutes), fuel: Math.ceil(litres), net: money(season.income - season.costs),
    title: season.owned ?? '—', balance: money(season.owing), cash: money(balance), low: money(lowest) }
}
const results = []
for (let i = 0; i < count; i++) {
  for (const args of [[false, false, false], [true, false, false], [true, true, false], [false, false, true]])
    results.push(simulate(i, ...args))
}
console.log(routes.size, measured ? 'measured routes' : 'estimated routes')
console.table(results)
