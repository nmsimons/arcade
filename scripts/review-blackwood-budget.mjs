// node scripts/review-blackwood-budget.mjs [--fly]
// Design comparison only. Use the real dispatch, fuel and accounts code,
// simulate the handoffs and estimate engine time. Never open a save.
import assert from 'node:assert/strict'
import {
  acceptOffer, bonus, checkBoard, costsDue, fines, fuelBill, litrePrice, money, recordDamage,
  recoveryFee, repairCosts, service, serviceBase, settle, takeHome, updateRadio,
} from '../src/games/chopperValley/daybook.ts'
import { reserveLitres, tankLitres, updateFuel } from '../src/games/chopperValley/engine.ts'
import { dt } from '../src/games/chopperValley/flight.ts'
import { jobSites, order } from '../src/games/chopperValley/jobs.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { price, routeMetres } from '../src/games/chopperValley/story/rates.ts'
import { remoteLandings, serviceFor, winds } from '../src/games/chopperValley/story/schema.ts'
import { firstMorning, startDay } from '../src/games/chopperValley/workingDay.ts'
import { referenceFlight } from './blackwood-reference-flight.mjs'

const simulate = process.argv.includes('--fly')
const sites = jobSites()
const stop = name => sites.find(s => s.name === name)
const local = job => serviceFor(story.missions[job.id]) === 'local'
const mornings = story.days.map((_, i) => i + 1)
const sum = (items, value) => items.reduce((total, item) => total + value(item), 0)
const opening = firstMorning().balance
const fixed = costsDue(startDay().day)
const limit = 72000, stake = 1800000, credit = 7500, seasonLength = 90
const mill = 7200, extra = 3600, photos = 18000

// Design candidates only. A booking for leisure is explicit. The same
// people also need ordinary lifts, deliveries and medical evacuation.
const holidays = new Set(['crag', 'tour', 'return', 'two-rolls', 'north-traverse', 'hiking', 'shore'])
// A holiday booking can also be someone's only way home. Keep those
// returns, all essential freight and the six rescues in the duty run.
const optional = new Set(['crag', 'tour', 'two-rolls', 'field-notes', 'north-traverse', 'hiking', 'one-star', 'visiting'])
const duty = j => !optional.has(j.id)
const regular = j => !j.call || duty(j)
function holidayPremium(id) {
  if (!holidays.has(id)) return 0
  const m = story.missions[id]
  assert.ok(m.type === 'ride' || m.type === 'tour')
  const landing = sum([...new Set([m.from, m.to])], name => remoteLandings[name] ?? 0)
  const operating = landing + 5 * winds[m.weather ?? 'calm']
  return 100 * Math.round((price(m, sites).regular / 100 - operating) / 2)
}

function project(number, choose, pace) {
  const f = startDay({ ...firstMorning(), number })
  const day = f.day
  checkBoard(day, 0)
  updateRadio(day, 300)
  let from = 'Riverside', legs = 0, lastFill = 0, longest = 0
  const quick = pace === 'quick'
  function burn(seconds, lever, stage = 'running') {
    // Replace every litre at today's price so the starting tank is
    // never counted as income. This is a budget, not a range check.
    f.engine.fuel = tankLitres
    f.engine.stage = stage
    f.engine.turbine = stage === 'idle' ? .62 : 1
    f.lever = lever
    const ticks = Math.round(seconds / dt)
    for (let i = 0; i < ticks; i++) updateFuel(f, dt)
    assert.ok(f.engine.fuel > 0)
    day.litres += tankLitres - f.engine.fuel
  }
  function fly(to, sights = []) {
    if (from === to && !sights.length) return
    if (from === 'Riverside') {
      longest = Math.max(longest, day.litres - lastFill)
      lastFill = day.litres
    }
    const names = [from, ...sights, to]
    if (simulate) {
      const { ticks, litres } = referenceFlight(names, !quick)
      day.litres += litres
      day.engineTicks += ticks
    } else {
      const metres = routeMetres(names.map(stop))
      // Approximate the two measured Dam works flights at 679 m.
      if (quick) burn(39 + metres / 35, .683)
      else burn(62 + metres / 16.5, .62)
      if (sights.length) burn(10 * sights.length, .54)
    }
    if (pace === 'slow') {
      burn(60, .54)
      burn(60, 0, 'idle')
    }
    legs++
    from = to
  }
  for (const [i, job] of day.jobs.entries()) {
    if (!choose(job, i) || job.offer === 'standby') continue
    assert.ok(acceptOffer(day, job, 500))
    const task = order(job)
    if (!local(job)) {
      fly(task.from)
      fly(task.to, task.sights)
      if (task.call || task.kind === 'sling') burn(quick ? 60 : 120, .54)
    }
    settle(day, job, task.fare, 999, task.title)
  }
  if (choose === duty) {
    // Binoculars are requested only when Robin takes the hiking trip.
    assert.deepEqual(day.jobs.filter(j => duty(j) && !j.paid).map(j => j.id), number === 9 ? ['field-glasses'] : [])
  }
  fly('Riverside')
  if (legs && pace === 'slow') {
    recordDamage(day, 100, 'Hard landing')
    if ([4, 8, 11].includes(number)) day.record.total += fines.town.cents
  }
  return {
    away: Math.ceil(Math.max(longest, day.litres - lastFill)),
    leisure: sum(day.jobs.filter(j => j.paid), j => holidayPremium(j.id)),
    scenic: sum(day.jobs.filter(j => j.paid && story.missions[j.id].type === 'tour'), j => holidayPremium(j.id)),
    legs, jobs: day.jobs.filter(j => j.paid).length, minutes: day.engineTicks / 3600,
    gross: day.earnings, extra: bonus(day), fuel: fuelBill(day), service: service(day) - serviceBase,
    incidents: day.record.total + (day.repairs?.total ?? 0), net: takeHome(day) - opening,
  }
}

function repayment(loan, gross, net) {
  return Math.min(loan, Math.floor(gross / 4), Math.max(0, net))
}

// The season has 90 settlements, even after an early payoff. Repeat the
// existing days only as a benchmark. No side order counts as a paid shift.
function season(days, {
  price = stake, daily = credit, premium = 'leisure', policy = 'half',
  millEvery = 0, stress = false, cap = limit,
} = {}) {
  let cash = opening, loan = 0, owed = price, owned, earned = 0, paid = 0, total = 0
  for (let n = 1; n <= seasonLength; n++) {
    const i = (n - 1) % days.length
    const day = days[i]
    const add = (day[premium] ?? 0) + (millEvery && n % millEvery === 0 ? mill : 0)
    // Stress case adds a longer route and one noise complaint and one
    // firm strike per rotation. A fine also forfeits any clean-day bonus.
    const losses = stress ? Math.round((day.fuel + day.service) / 10) +
      (i === 1 ? fines.noise.cents + day.extra : i === 6 ? repairCosts['Hard landing'] : 0) : 0
    const net = day.net + add - losses
    total += net
    cash += net
    if (cash < 0) {
      loan -= cash
      cash = 0
      if (loan >= cap) return { recovery: n }
    }
    const sweep = repayment(loan, day.gross + add, net)
    loan -= sweep
    cash -= sweep
    const share = day.jobs ? Math.min(owed, daily) : 0
    earned += share
    owed -= share
    if (!loan && cash > opening && policy !== 'keep') {
      const contribution = policy === 'max' ? Infinity : policy === 'pace'
        ? Math.max(0, Math.ceil(price * n / seasonLength) - earned - paid)
        : Math.floor(Math.max(0, net - sweep) / 2)
      const payment = Math.min(owed, cash - opening, contribution)
      owed -= payment
      cash -= payment
      paid += payment
    }
    if (!owed) owned ??= n
    assert.equal(earned + paid + owed, price)
    assert.equal(cash - loan + paid, opening + total)
  }
  // The last invoice is optional too. Distinguish cash kept back from
  // a genuine shortfall after a final payment with the reserve intact.
  const gap = Math.max(0, owed - Math.max(0, cash - loan - opening))
  return { owned, owed, earned, paid, total, cash, loan, gap }
}

function outcome(s) {
  if (s.recovery) return 'Recovery ' + s.recovery
  return s.owned ?? (s.gap ? 'Short ' + money(s.gap) : 'Can pay ' + money(s.owed))
}

const fares = mornings.map(number => {
  const { jobs } = startDay({ ...firstMorning(), number }).day
  const fare = j => order(j).fare
  return {
    number, scheduled: sum(jobs.filter(j => !j.call), fare), radio: sum(jobs.filter(j => j.call), fare),
    roadOnBoard: sum(jobs.filter(j => local(j) && !j.call), fare), roadTotal: sum(jobs.filter(local), fare),
  }
})
console.table(fares.map(({ number, ...row }) => ({ number, ...Object.fromEntries(
  Object.entries(row).map(([name, value]) => [name, money(value)]),
) })))
console.log('Fixed costs per cycle', money(mornings.length * fixed))
console.log(simulate ? 'Flying reference routes in calm air' : 'Estimating flight time by distance')
console.log('Max litres between visits to Riverside. Full tank', tankLitres, 'L, reserve', reserveLitres, 'L.')

const choices = { all: () => true, duty, regular, board: j => !j.call, first: (_, i) => i === 0, road: local, none: () => false }
const profiles = [
  ['all', 'quick'], ['all', 'steady'], ['board', 'steady'], ['first', 'steady'],
  ['all', 'slow'], ['board', 'slow'], ['first', 'slow'], ['road', 'steady'], ['none', 'steady'],
  ['duty', 'quick'], ['duty', 'steady'], ['duty', 'slow'],
  ['regular', 'quick'], ['regular', 'steady'], ['regular', 'slow'],
]
const results = profiles.map(([plan, pace]) => ({ plan, pace, days: mornings.map(n => project(n, choices[plan], pace)) }))
console.table(results.map(({ plan, pace, days }) => {
  const total = key => sum(days, d => d[key])
  assert.equal(total('gross') + total('extra') - mornings.length * fixed -
    total('fuel') - total('service') - total('incidents'), total('net'))
  return {
    plan, pace, jobs: total('jobs'), legs: total('legs'), minutes: total('minutes').toFixed(1),
    maxLitres: Math.max(...days.map(d => d.away)),
    gross: money(total('gross')), bonus: money(total('extra')), fuel: money(total('fuel')),
    service: money(total('service')), incidents: money(total('incidents')), net: money(total('net')),
  }
}))
const current = results.filter(r => ['regular', 'all', 'duty'].includes(r.plan))
console.log('90 days at $18,000. Early payoff day or payment possible at settlement. Shortfall after using spare cash.')
console.table(current.map(({ plan, pace, days }) => {
  const options = { millEvery: 6 }
  const s = season(days, options)
  return {
    plan, pace, today: outcome(season(days, { premium: null })), twoTours: outcome(season(days, { premium: 'scenic' })),
    holiday: outcome(season(days)), millEverySixth: outcome(s), moreCosts: outcome(season(days, { ...options, stress: true })),
    max: outcome(season(days, { ...options, policy: 'max' })), net90: money(s.total), cash90: money(s.cash),
  }
}))
const baseline = current.find(r => r.plan === 'regular' && r.pace === 'steady').days
const ordinary = { millEvery: 6 }
// Check the last dollar independently of the current story's job prices.
const even = [{ jobs: 1, gross: 20000, net: 12500 }]
assert.equal(season(even, { price: 1800000, policy: 'max' }).owned, 90)
assert.equal(season(even, { price: 1800001, policy: 'max' }).gap, 1)
assert.equal(season(even, { price: 7500 }).total, 90 * 12500)
console.log('Sensitivity to the first day in the rotation. Regular work at steady pace.')
console.table([false, true].flatMap(stress => [0, 6].map(millEvery => {
  const runs = baseline.map((_, i) => season([...baseline.slice(i), ...baseline.slice(0, i)], { millEvery, stress }))
  const paid = runs.flatMap(r => r.owned ? [r.owned] : [])
  return {
    stress, millEvery, runs: runs.length, paid: paid.length,
    earliest: paid.length ? Math.min(...paid) : '—', latest: paid.length ? Math.max(...paid) : '—',
  }
})))
console.log('Regular, steady with a $72 mill order every sixth day. Half profit unless specified.')
console.table([300000, 1500000, stake, 2000000, 2200000].map(price => {
  const run = options => outcome(season(baseline, { ...ordinary, price, ...options }))
  return {
    price: money(price), cashOnly: run({ daily: 0 }), workOnly: run({ policy: 'keep' }),
    half: run({}), moreCosts: run({ stress: true }), onPace: run({ policy: 'pace' }), max: run({ policy: 'max' }),
  }
}))
const losses = results.find(r => r.plan === 'first' && r.pace === 'slow').days
console.log('First job only at current fares, a stress test outside the proposed duty rules.')
console.table([36000, limit, 180000].map(cap => ({
  limit: money(cap), result: outcome(season(losses, { cap, premium: null })),
})))
if (simulate) {
  const sylvie = project(3, j => j.id === 'tour', 'steady').gross + holidayPremium('tour')
  const late = 100 * Math.round(sylvie / 1000)
  console.table([false, true].flatMap(steady => [false, true].map(detail => {
    const sights = ['Fire lookout', 'Dam works']
    if (detail) sights.push('Mill yard')
    const { ticks, litres, passes } = referenceFlight(['Riverside', ...sights, 'Riverside'], steady)
    const cost = fuelBill({ litres }) + service({ engineTicks: ticks }) - serviceBase
    const pay = photos + (detail ? extra : 0)
    const lastShot = passes.at(-1) * dt
    return {
      steady, shots: sights.length, seconds: Math.round(ticks * dt),
      cost: money(cost), pay: money(pay), afterBills: money(pay - cost - fixed),
      lastShot: Math.round(lastShot), withSylvieWaiting: money(pay - cost - (lastShot >= 150 ? late : 0)),
    }
  })))
}

// Recovery floor for a completed road manifest after any essential
// work. Only calculate the floor, with no extra earnings or arrears.
const shift = 21600
const repay = repayment(limit, shift, shift - fixed)
const retained = shift - fixed - repay
assert.ok(100 > reserveLitres && 100 <= tankLitres && retained > 0 && repay > 0)
for (const tow of [0, recoveryFee]) {
  const shifts = Math.max(Math.ceil((tow + 100 * litrePrice) / retained), Math.ceil(10000 / repay))
  console.log('From the cap with no cash, tow', money(tow), 'shifts', shifts,
    'cash after tow', money(shifts * retained - tow), 'tab', money(limit - shifts * repay))
}
