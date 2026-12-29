// node scripts/review-blackwood-summer.mjs [--fly] [--seeds=20] [--extra-minutes=3] [--json] [--check-flight] [--community]
// Simulate dispatch and settlement with simplified handoffs. --fly uses
// calm-air reference routes and flies the actual line work with Ken.
import assert from 'node:assert/strict'
import { acceptOffer, checkBoard, fines, regularWork, settle, updateRadio, money, repairCosts, workShare } from '../src/games/chopperValley/daybook.ts'
import { extras, newSummer, operatingReserve, purchasePrice, seasonLength, settleSummer, statement } from '../src/games/chopperValley/season.ts'
import { projectOptions } from '../src/games/chopperValley/community.ts'
import { openErrands } from '../src/games/chopperValley/neighbors.ts'
import { ranks, reputation } from '../src/games/chopperValley/reputation.ts'
import { touristRate } from '../src/games/chopperValley/tourists.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { firstMorning, startDay, wakeForCall } from '../src/games/chopperValley/workingDay.ts'
import { jobSites, order } from '../src/games/chopperValley/jobs.ts'
import { serviceFor } from '../src/games/chopperValley/story/schema.ts'
import { routeMetres } from '../src/games/chopperValley/story/rates.ts'
import { closeBooking, orderPrice } from '../src/games/chopperValley/extraWork.ts'
import { flightPath } from '../src/games/chopperValley/timberRoute.ts'
import { referenceFlight } from './blackwood-reference-flight.mjs'
import { lineRoute } from './blackwood-reference-line.mjs'

const count = Number(process.argv.find(a => a.startsWith('--seeds='))?.split('=')[1] ?? 3)
const measured = process.argv.includes('--fly')
const community = process.argv.includes('--community')
const json = process.argv.includes('--json')
const flyFirst = process.argv.includes('--check-flight')
const extra = Number(process.argv.find(a => a.startsWith('--extra-minutes='))?.split('=')[1] ?? 0)
assert.ok(Number.isFinite(extra) && extra >= 0)
assert.ok(Number.isSafeInteger(count) && count > 0)
const pads = jobSites()
const site = name => pads.find(s => s.name === name)
const routes = new Map()
function fly(names) {
  const key = names.join(' → ')
  if (routes.has(key)) return routes.get(key)
  const seconds = 62 + routeMetres(flightPath(names.map(site))) / 16.5 + 10 * (names.length - 2)
  if (process.argv.includes('--routes') && !json) console.log(key)
  const result = measured ? referenceFlight(names, true) : { ticks: Math.round(seconds * 60), litres: seconds * 11.06 / 60 }
  routes.set(key, result)
  return result
}

// Compare approaches to the same posted work. Grant the unpaid favors
// on the first workday available. The van handles purchased deliveries.
function helpNeighbors(day) {
  const work = day.shift.favors = {}
  for (const id of openErrands(day)) {
    if (id === 'proof') work.map = 'corrected'
    if (id === 'batch') work.rolls = 'delivered'
    if (id === 'rack') work.sample = true
  }
}

function simulate(seed, rack, stress, essentials, payments = 'suggested', pilot) {
  let season = newSummer(seed), balance = firstMorning().balance
  let workshop = 0, premiums = 0
  const reached = {}
  let stops = 0, litres = 0, minutes = 0, paid = 0, shares = 0, lowest = balance, calls = 0
  const ledger = []
  for (let number = 1; number <= seasonLength; number++) {
    const plan = summerPlan(season, number)
    const f = startDay({ ...firstMorning(), number, balance, season: { ...season, plan } })
    const { day } = f
    if (pilot?.home && number === 10) day.shift.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
    checkBoard(day, 3)
    updateRadio(day, 200)
    if (day.shift.service) day.shift.service.stage = 'ready'
    let from = 'Riverside'
    const duties = []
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
      if (j.priority === 'outing' && (essentials || j.call || j.community)) {
        assert.ok(closeBooking(day, j, 300, 'declined'))
        continue
      }
      assert.ok(acceptOffer(day, j, 600), 'Day ' + number + ' · ' + j.id)
      const t = order(j)
      const start = day.engineTicks
      if (serviceFor(j.terms) !== 'local' || (number === 1 && flyFirst)) {
        j.transport = 'helicopter'
        travel(t.from)
        if (j.terms.line) {
          const result = lineRoute(day, j, measured)
          day.engineTicks += result.ticks
          day.litres += result.litres
          stops += j.terms.line === 'marker' && !j.visits ? 2 : 1
        } else {
          if (j.terms.stopover) travel(j.terms.stopover)
          travel(t.to, j.terms.sights)
        }
        if (t.call || t.kind === 'sling') {
          day.litres += 20.04
          day.engineTicks += 7200
        }
      } else j.transport = 'truck'
      if (j.priority === 'rescue') calls++
      if (pilot?.pepper && t.kind === 'passenger' && !t.call) j.pepper = true
      if (pilot?.landmarks && number > 1 && j.transport === 'helicopter' && !t.call &&
          t.kind !== 'sling' && !j.terms.line && !j.terms.pass && !j.terms.eitherBank) j.guide = 'landmarks'
      premiums += j.premium ?? 0
      settle(day, j, t.fare, 1200, t.title, pilot && t.kind === 'passenger' ? touristRate(f, j, t) : 0)
      if (j.priority === 'rescue') assert.ok(!j.premium && !j.thanks)
      duties.push({ id: j.id, minutes: (day.engineTicks - start) / 3600, fare: t.fare })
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
    // Price an optional detour at the same 62% collective as the
    // estimated legs, replacing every litre before settling the day.
    if (day.engineTicks) {
      const detour = extra + (pilot?.detour ?? 0)
      day.engineTicks += Math.round(3600 * detour)
      day.litres += 11.06 * detour
    }
    minutes += day.engineTicks / 3600
    litres += day.litres
    const { suggested, maximum, receipt } = statement(day)
    const available = Math.max(0, Math.min(maximum, receipt.cash - operatingReserve))
    const payment = payments === 'suggested' ? suggested : payments === 'early' || number === seasonLength ? available : 0
    if (pilot?.help && !plan.off && !plan.part) helpNeighbors(day)
    const draft = { payment, advance: true }
    if (pilot?.home) {
      const { canBuy, canFund } = statement(day, draft)
      draft.extra = ['scarf', 'helicopter', 'truck', 'gym', 'helipad'].find(canBuy)
      if (!draft.extra && pilot.help) draft.project = projectOptions(day).find(canFund)
    }
    season = settleSummer(day, draft)
    const r = season.receipt
    if (r.extra) workshop += extras[r.extra].price
    if (r.extra || r.project) assert.ok(r.cash >= operatingReserve && !r.invoices && !r.tab)
    if (pilot) {
      const score = reputation(season)
      for (const { at } of ranks) if (at && score >= at) reached[at] ??= number
    }
    balance = r.cash
    paid += r.payment
    shares += r.share
    lowest = Math.min(lowest, balance - r.tab - r.invoices)
    assert.equal(paid + shares + r.owing, purchasePrice)
    assert.equal(r.share + (r.workPay ?? 0), regularWork(day) ? workShare : 0)
    assert.equal(balance - r.tab - r.invoices + paid + workshop + season.town.invested,
      firstMorning().balance + season.income - season.costs)
    if (json) ledger.push({ ...r, duties, minutes: day.engineTicks / 3600, litres: day.litres })
    if (!json && process.argv.includes('--daily') && rack && !stress && seed === 0)
      console.log([number, plan.title, money(r.earned - r.spent), money(r.owing), money(balance)].join(' · '))
  }
  return { seed, work: payments !== 'suggested' ? payments : essentials ? 'essentials' : stress ? 'detours & damage' : rack ? 'occasional mill' : 'regular', calls, stops,
    ...(json && { ledger }),
    ...(pilot && { work: pilot.name, premiums, workshop, invested: season.town.invested, score: reputation(season), reached }),
    position: balance - season.tab - season.invoices - season.owing,
    min: Math.round(minutes), fuel: Math.ceil(litres), net: money(season.income - season.costs),
    title: season.owned ?? '—', balance: money(season.owing), cash: money(balance), low: money(lowest) }
}
const results = []
const profiles = [
  { name: 'renter' },
  { name: 'workshop', home: true },
  { name: 'local orders', home: true, help: true },
  { name: 'extra 3 min', home: true, help: true, detour: 3 },
  { name: 'occasional mill', home: true, help: true, rack: true },
  { name: 'with Pepper', home: true, help: true, pepper: true },
  { name: 'Pepper and landmarks', home: true, help: true, pepper: true, landmarks: true },
]
for (let i = 0; i < count; i++) {
  if (community) {
    for (const pilot of profiles) results.push(simulate(i, pilot.rack, false, false, 'suggested', pilot))
    continue
  }
  for (const args of [[false, false, false], [true, false, false], [true, true, false], [false, false, true]])
    results.push(simulate(i, ...args))
  // Compare two otherwise identical summers. Early payoff must never
  // forfeit work credit or change the pilot’s net position on day 60.
  const early = simulate(i, false, false, false, 'early')
  const late = simulate(i, false, false, false, 'late')
  assert.equal(early.position, late.position)
  // A late expense can eat into the early payer’s reserve. The same
  // cents stay on the loan for someone who waited until day 60.
  if (!extra) {
    assert.equal(early.cash, late.cash)
    assert.equal(early.balance, late.balance)
  }
  if (json) results.push(early, late)
}
if (json) console.log(JSON.stringify({ routes: routes.size, measured, flyFirst, results }))
else if (community) {
  console.log(routes.size, measured ? 'measured routes plus Hydro flights' : 'estimated routes plus Hydro allowances')
  console.table(profiles.map(({ name }) => {
    const rows = results.filter(r => r.work === name)
    const range = (key, format = String) => {
      const values = rows.map(r => r[key])
      if (!values.every(Number.isFinite)) return '—'
      return [...new Set([Math.min(...values), Math.max(...values)].map(n => format(n)))].join('–')
    }
    return { work: name, title: range('title'), position: range('position', money), premiums: range('premiums', money),
      invested: range('invested', money), score: range('score'), 'rank days (seed 0)': Object.values(rows[0].reached).join(', ') }
  }))
}
else {
  console.log(routes.size, measured ? 'measured routes plus Hydro flights' : 'estimated routes plus Hydro allowances')
  console.table(results)
}
