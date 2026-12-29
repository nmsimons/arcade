import { costsDue, earnedToday, fuelBill, regularWork, workPay, workShare, type Assignment, type Day } from './daybook.ts'
import { purchasePrice, tabLimit } from './savedSeason.ts'
import { charterWindow, seasonLength, workingDaysAfter, type Charter, type OwnerJob } from './summerCalendar.ts'
import { collectKeepsakes, type Keepsakes } from './summerStories.ts'
import { projectOptions, projects, settleTown, type Favor, type Favors, type Project, type Shore, type Town } from './community.ts'
export { seasonLength, regularWork, workShare, purchasePrice, tabLimit }
export { validSeason } from './savedSeason.ts'
export const operatingReserve = 42_000
export const limited = (day: Day) => !!day.morning.season &&
  (day.morning.season.invoices > 0 || day.morning.season.tab > tabLimit - 10000)
export const extras = {
  scarf: { name: 'Orange scarf for Pepper', price: 5000 },
  helicopter: { name: 'Helicopter restored in rescue orange', price: 180000 },
  truck: { name: 'SUV restored in matching orange', price: 60000 },
  gym: { name: 'Outdoor gym · Pull-ups and parallel bars', price: 45000 },
  helipad: { name: 'Home helipad · Fuel pump and windsock', price: 240000 },
}
export type Extra = keyof typeof extras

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
  workPay?: number
  payment: number
  extra?: Extra
  project?: Project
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
export type WinterChoice = 'stay' | 'north'
export type WinterAction = WinterChoice | 'reply' | 'drive' | 'morning'

export type Summer = {
  town?: Town
  hired?: true
  winterWeek?: true
  cabin?: import('./home.ts').Cabin
  version: 1
  seed: number
  owing: number
  owned?: number
  charter?: Charter
  landmarks?: true
  safeStops?: true
  tab: number
  invoices: number
  worked: number
  income: number
  costs: number
  rescued: number
  prints: number
  postcard?: import('./aerial.ts').Exposure & { day: number }
  keepsakes?: Keepsakes
  racks: number
  extras?: Partial<Record<Extra, true>>
  receipt?: Receipt
  plan?: Plan
}

export type Shift = {
  roughFlight?: true
  favors?: Favors
  favor?: Favor
  exercise?: true
  // Keep the original save key when carrying reply turns past the first five days.
  firstWeek?: import('./exchanges.ts').Exchanges
  skywatch?: { start: number; next: number }
  sanding?: number | 'done'
  cabin?: import('./home.ts').Cabin
  landmarks?: true
  // Undefined is the original morning restart. Zero opts in for the
  // next safe stop. Higher counts belong to the last protected handoff.
  savedJobs?: number
  page: number
  title: string
  note: string
  off?: boolean
  service?: { part: string; stage: 'collect' | 'return' | 'fitting' | 'ready'; since?: number }
  homeAt?: number
  late?: boolean
  alarm?: { time: number; clock: string }
  birthday?: import('./passengerView.ts').WindowPrint
  ceremony?: import('./wedding.ts').Ceremony
  eddie?: Keepsakes['eddie']
  mina?: Keepsakes['mina']
  beach?: Keepsakes['beach']
  fernView?: true
  reported?: number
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
  winter?: { choice: WinterChoice; arrived?: true }
  winterReplies?: number
  bread?: { stop: number; paused?: true }
}

export type Settlement = {
  project?: Project
  shore?: Shore
  payment?: number
  extra?: Extra
  charter?: OwnerJob
  clearTab?: boolean
  advance?: boolean
  recover?: boolean
  confirmLoss?: boolean
}

export function newSummer(seed = Math.floor(Math.random() * 0x100000000)): Summer {
  return {
    version: 1, seed, safeStops: true, owing: purchasePrice, tab: 0, invoices: 0, worked: 0,
    income: 0, costs: 0, rescued: 0, prints: 0, racks: 0,
  }
}

export function chapter(day: number) {
  return day > seasonLength ? 'Winter flights' : day === seasonLength ? 'Last watch' :
    day <= 20 ? 'Opening up' : day <= 40 ? 'High summer' : 'Coming home'
}

export function calendar(day: number) {
  return day <= seasonLength ? 'Day ' + day + ' of ' + seasonLength : 'Day ' + day + ' · Winter'
}

// All decisions use integer cents. Neither a fresh tab nor an unpaid
// invoice can be converted into a payment on the aircraft.
export function statement(day: Day, choice: Settlement = {}) {
  const s = day.morning.season!
  const worked = regularWork(day)
  const number = day.morning.number
  const cashShare = workPay(day)
  const share = worked ? workShare - cashShare : 0
  const earned = earnedToday(day)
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
  // Apply one optional order after bills, tab and aircraft payment.
  // Never alter a payment or borrow against tomorrow to cover it.
  const spare = cash - payment - operatingReserve
  const cabinOrders = !s.hired && day.shift?.cabin?.stage === 'home' && owing === 0
  const canBuy = (id: Extra) => (cabinOrders || (id !== 'gym' && id !== 'helipad')) &&
    !s.extras?.[id] && !invoices && !tab && spare >= extras[id].price
  const id = choice.extra
  const extra = id && Object.hasOwn(extras, id) && canBuy(id) ? id : undefined
  const canFund = (key: Project) => !tab && !invoices && (number !== seasonLength || !owing) &&
    Object.hasOwn(projects, key) && spare >= projects[key].price && projectOptions(day).includes(key)
  const project = !extra && choice.project && canFund(choice.project) ? choice.project : undefined
  const purchase = extra ? extras[extra].price : project ? projects[project].price : 0
  const daysLeft = Math.max(0, seasonLength - number)
  const shiftsLeft = workingDaysAfter(number)
  const pace = shiftsLeft ? Math.max(0, Math.ceil(owing / shiftsLeft) - workShare) : owing
  const suggested = Math.min(maximum, Math.max(0, cash - operatingReserve), Math.max(0, Math.floor((net - repaid) * 3 / 5)))
  const receipt: Receipt = {
    day: number, share, ...(cashShare && { workPay: cashShare }), payment, earned, spent, borrowed, repaid,
    cash: cash - payment - purchase, tab, invoices, owing, ...(extra && { extra }),
    ...(project && { project }),
  }
  return { receipt, canBuy, canFund, worked, short, room, pumpCredit, automatic, repaymentLimit, cash, maximum, suggested, net, daysLeft, shiftsLeft, pace, due }
}

export function settleSummer(day: Day, choice: Settlement): Summer {
  const s = day.morning.season!
  const { receipt, worked } = statement(day, choice)
  const { owing, tab, invoices, earned, spent } = receipt
  const orders = day.shift!.orders
  const date = day.morning.number
  const owned = s.owned ?? date
  let charter = s.charter && s.charter.date > date ? s.charter : undefined
  if (!s.hired && !owing && !charter && choice.charter) {
    const window = charterWindow(s.seed, date, owned)
    if (window && (choice.charter === window.hydro || choice.charter === window.lift))
      charter = { booked: date, date: window.date, id: choice.charter }
  }
  let postcard = s.postcard
  // Evie puts the commissioned pair in the window. A single proof on
  // an unfinished roll stays with the pilot.
  const delivered = orders.prints.length >= 2 ? orders.prints : []
  for (const print of delivered)
    if (print.image && (!postcard || print.score > postcard.score)) postcard = { ...print, day: day.morning.number }
  const result: Summer = {
    version: 1, seed: s.seed, receipt, owing, tab, invoices,
    ...(day.shift?.cabin && { cabin: { ...day.shift.cabin } }),
    keepsakes: collectKeepsakes(day),
    ...(s.extras || receipt.extra ? { extras: { ...s.extras, ...(receipt.extra && { [receipt.extra]: true }) } } : {}),
    ...(day.shift?.landmarks && { landmarks: true }),
    ...(day.shift?.savedJobs !== undefined && { safeStops: true }),
    ...(s.winterWeek && date < seasonLength + 7 && { winterWeek: true as const }),
    ...(s.hired ? { hired: true as const } : owing === 0 && { owned }),
    ...(charter && { charter }),
    worked: s.worked + Number(worked),
    income: s.income + earned,
    costs: s.costs + spent,
    rescued: s.rescued + day.jobs.filter(j => j.paid && j.priority === 'rescue').length,
    prints: s.prints + delivered.length,
    ...(postcard && { postcard }),
    racks: s.racks + orders.racks,
  }
  result.town = settleTown(day, result, choice.shore)
  return result
}
