import { bonus, costsDue, fuelBill, type Assignment, type Day } from './daybook.ts'

import { seasonLength, workingDaysAfter } from './summerCalendar.ts'
export { seasonLength }
export const purchasePrice = 1_200_000
export const workShare = 7_500
export const tabLimit = 72_000
export const operatingReserve = 42_000
export const limited = (day: Day) => !!day.morning.season &&
  (day.morning.season.invoices > 0 || day.morning.season.tab > tabLimit - 10000)
export const minimumDay = 12 * 60
export const eveningBreak = 120
export const summerDusk = 90

export type Plan = {
  page: number
  title: string
  note: string
  jobs: Assignment[]
  off?: boolean
  part?: string
  clock?: string
}

export type Receipt = {
  day: number
  share: number
  payment: number
  earned: number
  spent: number
  borrowed: number
  repaid: number
  cash: number
  tab: number
  invoices: number
  owing: number
}

// The opening record is immutable throughout the day. The draft payment,
// jobs, detours and after-hours call all belong to this attempt only.
export type Summer = {
  version: 1
  seed: number
  owing: number
  owned?: number
  tab: number
  invoices: number
  worked: number
  income: number
  costs: number
  rescued: number
  prints: number
  postcard?: import('./aerial.ts').Exposure & { day: number }
  racks: number
  receipt?: Receipt
  plan?: Plan
}

export type Shift = {
  page: number
  title: string
  note: string
  off?: boolean
  service?: { part: string; stage: 'collect' | 'return' | 'fitting' | 'ready'; since?: number }
  homeAt?: number
  late?: boolean
  alarm?: { time: number; clock: string }
  orders: import('./extraWork.ts').OrderBook
  recovery?: { stops: number; total: number; retrieved?: boolean; wait?: number }
  towing?: number
  fuelAdvance?: number
  fuelLimit?: number
  fuelPaused?: boolean
  supplied?: number
  suppliedLeft?: number
  returnFuel?: boolean
  draft?: Settlement
  final?: Summer
}

export type Settlement = {
  payment?: number
  clearTab?: boolean
  advance?: boolean
  recover?: boolean
  confirmLoss?: boolean
}

export function newSummer(seed = Math.floor(Math.random() * 0x100000000)): Summer {
  return {
    version: 1, seed, owing: purchasePrice, tab: 0, invoices: 0, worked: 0,
    income: 0, costs: 0, rescued: 0, prints: 0, racks: 0,
  }
}

export function validSeason(s: Summer, day: number) {
  return s.version === 1 && [s.seed, s.owing, s.tab, s.invoices, s.worked, s.income, s.costs, s.rescued, s.prints, s.racks]
    .every(n => Number.isSafeInteger(n) && n >= 0) && s.owing <= purchasePrice && s.tab <= tabLimit &&
    ((s.owing === 0 && s.owned && Number.isInteger(s.owned) && s.owned > 0 && s.owned < day && s.owned <= seasonLength) ||
     (s.owing > 0 && !s.owned && day <= seasonLength))
}

export function chapter(day: number) {
  return day > seasonLength ? 'Owner flights' : day === seasonLength ? 'Last watch' :
    day <= 20 ? 'Opening up' : day <= 40 ? 'High summer' : 'Coming home'
}

export function calendar(day: number) {
  return day <= seasonLength ? 'Day ' + day + ' of ' + seasonLength : 'Day ' + day + ' · Owner'
}

export function regularWork(day: Day) {
  return day.jobs.some(j => j.paid)
}

// All decisions use integer cents. Neither a fresh tab nor an unpaid
// invoice can be converted into a payment on the aircraft.
export function statement(day: Day, choice: Settlement = {}) {
  const s = day.morning.season!
  const worked = regularWork(day)
  const number = day.morning.number
  const share = worked ? Math.min(s.owing, workShare) : 0
  const earned = day.earnings + bonus(day)
  const spent = costsDue(day, choice.recover)
  const net = earned - spent
  const available = day.morning.balance + net - s.invoices
  const short = Math.max(0, -available)
  const room = tabLimit - s.tab
  // Settle authorised fuel against income first. Don't turn a shortfall
  // on rent or a fine into an automatic loan.
  const uncoveredFuel = Math.max(0, fuelBill(day) - day.morning.balance - earned)
  const pumpCredit = Math.min(room, short, uncoveredFuel, day.shift?.fuelAdvance ?? 0)
  const borrowed = choice.advance ? Math.min(room, short) : pumpCredit
  const invoices = short - borrowed
  const automatic = Math.min(s.tab, Math.floor(day.earnings / 4), Math.max(0, net - s.invoices))
  const repaymentLimit = Math.min(s.tab, Math.max(0, available))
  const repaid = choice.clearTab ? repaymentLimit : automatic
  const tab = s.tab + borrowed - repaid
  const cash = Math.max(0, available - repaid)
  const due = s.owing - share
  const maximum = Math.min(cash, due)
  const payment = Number.isSafeInteger(choice.payment) ? Math.max(0, Math.min(maximum, choice.payment!)) : 0
  const owing = due - payment
  const daysLeft = Math.max(0, seasonLength - number)
  const shiftsLeft = workingDaysAfter(number)
  const pace = shiftsLeft ? Math.max(0, Math.ceil(owing / shiftsLeft) - workShare) : owing
  const suggested = Math.min(maximum, Math.max(0, cash - operatingReserve), Math.max(0, Math.floor((net - repaid) * 3 / 5)))
  const receipt: Receipt = {
    day: number, share, payment, earned, spent, borrowed, repaid, cash: cash - payment, tab, invoices, owing,
  }
  return { receipt, worked, short, room, pumpCredit, automatic, repaymentLimit, cash, maximum, suggested, net, daysLeft, shiftsLeft, pace, due }
}

export function settleSummer(day: Day, choice: Settlement): Summer {
  const s = day.morning.season!
  const { receipt, worked } = statement(day, choice)
  const { owing, tab, invoices, earned, spent } = receipt
  const orders = day.shift!.orders
  let postcard = s.postcard
  // Evie puts the commissioned pair in the window. A single proof on
  // an unfinished roll stays with the pilot.
  const delivered = orders.prints.length >= 2 ? orders.prints : []
  for (const print of delivered)
    if (print.image && (!postcard || print.score > postcard.score)) postcard = { ...print, day: day.morning.number }
  return {
    version: 1, seed: s.seed, receipt, owing, tab, invoices,
    ...(owing === 0 && { owned: s.owned ?? day.morning.number }),
    worked: s.worked + Number(worked),
    income: s.income + earned,
    costs: s.costs + spent,
    rescued: s.rescued + day.jobs.filter(j => j.paid && j.priority === 'rescue').length,
    prints: s.prints + delivered.length,
    ...(postcard && { postcard }),
    racks: s.racks + orders.racks,
  }
}
