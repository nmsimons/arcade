import { limited, orderBlock } from './extraWork.ts'
import { money, pending, workShare, type Day } from './daybook.ts'
import { operatingReserve, seasonLength, statement, type Settlement, type Summer } from './season.ts'
import { restDates } from './summerCalendar.ts'
import { summerPlan } from './summerSchedule.ts'
import type { WorkingFlight } from './workingDay.ts'

// Kit's estimate starts from an ordinary pilot, who keeps a little over
// half of each fare after fuel, service and rent. A few days of real
// receipts soon outweigh it.
const usualRate = 0.55
const usualFares = 200_000
// One hard landing and a slow week shouldn't turn an all-clear into a miss.
const breathingRoom = 60_000

const calendars = new WeakMap<Summer, number[]>()
function faresByDay(s: Summer) {
  let fares = calendars.get(s)
  if (!fares) {
    fares = [0]
    for (let date = 1; date <= seasonLength; date++)
      fares.push(summerPlan(s, date).jobs.reduce((sum, j) => sum + (typeof j === 'string' ? 0 : j.agreed ?? 0), 0))
    calendars.set(s, fares)
  }
  return fares
}

export type Outlook = { tone: 'behind' | 'close' | 'ahead'; short: number; perDay: number; payoff?: number }

// Carry today's pace through the fares still on the calendar. Extra work
// already done counts toward that pace, as do fines and repairs.
export function seasonOutlook(day: Day, choice: Settlement = {}): Outlook | undefined {
  const s = day.morning.season
  const today = day.morning.number
  if (!s || !s.owing || today >= seasonLength) return
  const fares = faresByDay(s)
  const now = statement(day, choice)
  const { cash, tab, invoices } = now.receipt
  const unfinished = day.jobs.reduce((sum, j) => sum + (pending(j) ? j.agreed ?? 0 : 0), 0)
  const offered = Math.max(0, fares.slice(1, today + 1).reduce((a, b) => a + b, 0) - unfinished)
  const kept = s.income - s.costs + now.net
  const rate = Math.max(0, Math.min(1.2, (kept + usualRate * usualFares) / (offered + usualFares)))
  let owing = now.receipt.owing
  let saved = cash - tab - invoices - operatingReserve + rate * unfinished
  // Tonight counts, for a pilot with enough set aside already.
  let payoff = !owing || saved >= owing ? today : undefined
  for (let date = today + 1; date <= seasonLength; date++) {
    saved += rate * fares[date]
    if (!restDates.includes(date)) owing = Math.max(0, owing - workShare)
    if (payoff === undefined && saved >= owing) payoff = date
  }
  // The reserve can go toward the last payment. There's no tomorrow to fuel.
  const short = Math.max(0, Math.round(owing - saved - operatingReserve))
  const perDay = now.shiftsLeft ? Math.ceil(short / now.shiftsLeft / 100) * 100 : short
  const comfortable = payoff === today || (payoff !== undefined && saved - owing >= breathingRoom)
  return { tone: short ? 'behind' : comfortable ? 'ahead' : 'close', short, perDay, payoff }
}

const round = (cents: number) => money(Math.ceil(cents / 5000) * 5000)

export function kitsAdvice(f: WorkingFlight, choice?: Settlement) {
  const { day } = f
  const view = seasonOutlook(day, choice)
  if (!view) return
  const { tone, short, perDay, payoff } = view
  if (tone === 'ahead') return { tone, title: 'No need for extra work',
    text: payoff === day.morning.number ? 'You’ve got enough put by to own the helicopter tonight.' :
      'You’re on course to own the helicopter around day ' + payoff + '. Get some rest.' }
  if (tone === 'close') return { tone, title: 'Extra work would help',
    text: 'You’re on course, but only just. An order now and then would give you some breathing room.' }
  const open = !limited(day) && (!orderBlock(f, 'photos') || !orderBlock(f, 'angle') || !orderBlock(f, 'rack'))
  return { tone, title: open ? 'Take some extra work today' : 'Take extra work tomorrow',
    text: 'At this rate you’ll finish summer about ' + round(short) + ' short. ' +
      (limited(day) ? 'Start with the SUV deliveries under Dispatch help.' :
        'Another ' + money(perDay) + ' each workday would cover it.') }
}
